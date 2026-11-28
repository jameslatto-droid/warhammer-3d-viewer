"""Import local recognition suggestions and suppress unchanged exact duplicates."""
import argparse
import csv
import json
import os
import sqlite3
from collections import defaultdict
from datetime import datetime
from pathlib import Path, PureWindowsPath


ROOT: Path
INVENTORY: Path
RESULTS: Path
DATABASE: Path


def read_csv(path):
    with path.open(encoding="utf-8-sig", newline="") as file:
        return list(csv.DictReader(file))


def normalize(path):
    return str(PureWindowsPath(path)).casefold()


def local_path(relative):
    parts = PureWindowsPath(relative)
    if parts.is_absolute() or parts.drive or any(part in ("..", ".") for part in parts.parts):
        raise ValueError(f"Unsafe inventory path: {relative}")
    return ROOT.joinpath(*parts.parts)


def unchanged_kit(folder, records, direct):
    expected = {}
    for row in records:
        p = local_path(row["Relative path"])
        expected[normalize(str(p))] = row
    seen = set()
    path = local_path(folder)
    for current, dirs, files in os.walk(path, followlinks=False):
        for name in dirs + files:
            if (Path(current) / name).is_symlink():
                return False
        if direct:
            dirs.clear()
        for name in files:
            p = Path(current) / name
            key = normalize(str(p))
            if key not in expected:
                return False
            row = expected[key]
            stat = p.stat()
            if stat.st_size != int(row["Size bytes"]) or datetime.fromtimestamp(stat.st_mtime).strftime("%Y-%m-%dT%H:%M:%S") != row["Modified local time"]:
                return False
            seen.add(key)
    return seen == set(expected) and bool(seen)


def image_mime(header):
    if header.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if header.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if header.startswith((b"GIF87a", b"GIF89a")):
        return "image/gif"
    if header[:4] == b"RIFF" and header[8:12] == b"WEBP":
        return "image/webp"
    if header.startswith(b"BM"):
        return "image/bmp"
    if header.startswith((b"II*\x00", b"MM\x00*")):
        return "image/tiff"
    return None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, required=True, help="Library root folder")
    parser.add_argument("--inventory", type=Path, required=True, help="Folder containing the inventory CSVs")
    parser.add_argument("--results", type=Path, required=True, help="Recognition results CSV")
    parser.add_argument("--database", type=Path, required=True, help="My3DLibrary SQLite database")
    parser.add_argument("--apply", action="store_true", help="Make a backup and commit changes")
    args = parser.parse_args()
    global ROOT, INVENTORY, RESULTS, DATABASE
    ROOT, INVENTORY, RESULTS, DATABASE = args.root, args.inventory, args.results, args.database
    results = read_csv(RESULTS)
    duplicates = read_csv(INVENTORY / "Identical Full Kits.csv")
    files = read_csv(INVENTORY / "All Files.csv")
    misnamed = read_csv(INVENTORY / "Misnamed Images.csv")
    grouped_files = defaultdict(list)
    for row in files:
        grouped_files[normalize(row["Kit folder"])].append(row)
    grouped_dups = defaultdict(list)
    for row in duplicates:
        grouped_dups[row["Group"]].append(row)

    with sqlite3.connect(DATABASE) as db:
        db.row_factory = sqlite3.Row
        if db.execute("PRAGMA quick_check").fetchone()[0] != "ok":
            raise RuntimeError("Database integrity check failed")
        models = {str(row["id"]): row for row in db.execute("SELECT * FROM models")}
        tag_ids = {row[0] for row in db.execute("SELECT DISTINCT modelId FROM model_tags")}
        info = {}
        extras = 0
        for row in results:
            if row["Archive within inventory group"]:
                continue
            model_id = row["My3DLibrary ID"]
            if not model_id:
                extras += 1
                continue
            model = models.get(model_id)
            if not model or normalize(model["path"]) != normalize(row["Relative folder"]):
                raise ValueError(f"Model ID/path mismatch: {model_id} {row['Relative folder']}")
            if model_id in info:
                raise ValueError(f"Duplicate recognition result for model {model_id}")
            fields = {
                "candidate": row["Canonical candidate"],
                "faction": row["Faction suggestion"],
                "family": row["Family suggestion"],
                "relationship": row["Relationship suggestion"],
                "evidence": row["Diagnostic evidence"],
                "status": row["Result status"],
                "aliases": [],
            }
            info[model_id] = fields
        if set(info) != set(models):
            raise ValueError(f"Recognition results do not cover all models: {len(info)}/{len(models)}")

        aliases = {}
        skipped = defaultdict(int)
        for group, rows in grouped_dups.items():
            if len(rows) < 2 or any(int(r["Number of matching kits"]) != len(rows) for r in rows):
                raise ValueError(f"Incomplete duplicate group: {group}")
            signatures = []
            safe = True
            for row in rows:
                model_id = row["My3DLibrary ID"]
                model = models.get(model_id)
                if not model or normalize(model["path"]) != normalize(row["Kit folder"]):
                    raise ValueError(f"Duplicate ID/path mismatch: {group}, {model_id}")
                records = grouped_files[normalize(row["Kit folder"])]
                if not records or any(not entry["SHA-256 if compared"] for entry in records):
                    safe = False
                    break
                signatures.append(sorted((entry["Size bytes"], entry["SHA-256 if compared"]) for entry in records))
                if not unchanged_kit(row["Kit folder"], records, row["Grouping"] == "Provisional direct-file group"):
                    safe = False
                    break
                if any(model[field] for field in ("customNotes", "isFavorite", "heroImage", "printSettings", "sourceUrl", "tagsLockedAt")) or int(model_id) in tag_ids:
                    safe = False
                    break
            if not safe:
                skipped["changed or has user metadata"] += 1
                continue
            if len({tuple(signature) for signature in signatures}) != 1:
                raise ValueError(f"Duplicate content hashes do not match: {group}")
            ordered = sorted(rows, key=lambda row: (len(PureWindowsPath(row["Kit folder"]).parts), row["Kit folder"].casefold()))
            representative = ordered[0]["My3DLibrary ID"]
            for row in ordered[1:]:
                model_id = row["My3DLibrary ID"]
                aliases[int(model_id)] = int(representative)
                info[representative]["aliases"].append(f"{row['Kit name']} ({row['Kit folder']})")

        bad_paths = {normalize(row["Relative path"]): row for row in misnamed}
        updates = {}
        for model_id, model in models.items():
            model_files = json.loads(model["modelFiles"] or "[]")
            changed = False
            for entry in model_files:
                row = bad_paths.get(normalize(entry.get("fileId", "")))
                if not row:
                    continue
                p = local_path(row["Relative path"])
                with p.open("rb") as file:
                    mime = image_mime(file.read(12))
                if not mime:
                    raise ValueError(f"Inventoried image is no longer an image: {p}")
                if entry.get("mimeType") != mime:
                    entry["mimeType"] = mime
                    changed = True
            if changed:
                updates[int(model_id)] = json.dumps(model_files, ensure_ascii=False)

        print(f"Suggestions: {len(info)} indexed groups; unindexed groups not imported: {extras}")
        print(f"Unchanged full-kit duplicates to hide: {len(aliases)}; skipped groups: {dict(skipped)}")
        print(f"Models with disguised image file types corrected: {len(updates)}")
        if not args.apply:
            print("Dry run only; no changes made.")
            return

        backup = DATABASE.with_name(f"library-warhammer-before-recognition-{datetime.now():%Y%m%d-%H%M%S}.db")
        if backup.exists():
            raise FileExistsError(backup)
        with sqlite3.connect(backup) as target:
            db.backup(target)
            if target.execute("PRAGMA quick_check").fetchone()[0] != "ok":
                raise RuntimeError("Database backup failed integrity check")
        with db:
            db.execute("CREATE TABLE IF NOT EXISTS recognition_info (modelId INTEGER PRIMARY KEY, searchText TEXT NOT NULL, details TEXT NOT NULL)")
            db.execute("CREATE TABLE IF NOT EXISTS duplicate_aliases (modelId INTEGER PRIMARY KEY, representativeId INTEGER NOT NULL)")
            db.execute("DELETE FROM recognition_info")
            db.execute("DELETE FROM duplicate_aliases")
            for model_id, details in info.items():
                terms = [details[key] for key in ("candidate", "faction", "family", "relationship")] + details["aliases"]
                db.execute("INSERT INTO recognition_info VALUES (?,?,?)", (int(model_id), " ".join(terms), json.dumps(details, ensure_ascii=False)))
            db.executemany("INSERT INTO duplicate_aliases VALUES (?,?)", aliases.items())
            db.executemany("UPDATE models SET modelFiles=? WHERE id=?", ((value, key) for key, value in updates.items()))
        print(f"Applied. Backup: {backup}")


if __name__ == "__main__":
    main()
