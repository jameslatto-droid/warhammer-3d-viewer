import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { requireModelFolder } from "./modelFolder";

let temp: string;
let library: string;
let database: typeof import("./db");

beforeAll(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), "my3d-model-test-"));
  library = path.join(temp, "library");
  await fs.mkdir(path.join(library, "40k", "Kit A"), { recursive: true });
  await fs.mkdir(path.join(library, "40k", "Kit B"));
  await fs.writeFile(path.join(library, "40k", "Kit A", "model.stl"), "kit A");
  await fs.writeFile(path.join(library, "40k", "Kit B", "model.stl"), "kit B");
  process.env.DB_PATH = path.join(temp, "data", "test.db");
  process.env.DATA_DIR = path.join(temp, "data");
  database = await import("./db");
  await database.initDbIfNeeded();
});

afterAll(async () => {
  const connection = await database.getDb();
  connection?.$client.close();
  delete process.env.DB_PATH;
  delete process.env.DATA_DIR;
  await fs.rm(temp, { recursive: true });
});

describe("model kit paths", () => {
  it("rejects library-root, missing, and escaping paths", () => {
    expect(() => requireModelFolder(library, "")).toThrow();
    expect(() => requireModelFolder(library, "../outside")).toThrow();
    expect(() => requireModelFolder(library, path.join(library, "40k"))).toThrow();
    expect(() => requireModelFolder(library, "40k/missing")).toThrow();
    expect(requireModelFolder(library, "40k/Kit B")).toBe(path.join(library, "40k", "Kit B"));
  });

  it("deletes only the selected kit, never its library root or sibling", async () => {
    await database.upsertModel({
      driveId: "root::40k/Kit A", name: "Kit A", categoryId: null,
      path: "40k/Kit A", rootPath: library, images: [], modelFiles: [], thumbnailUrl: "",
    });
    const model = (await database.getAllModels()).find(item => item.name === "Kit A");
    if (!model) throw new Error("Test model was not saved");
    const result = await database.deleteModel(model.id);
    expect(result.success).toBe(true);
    expect(await fs.readFile(path.join(library, "40k", "Kit B", "model.stl"), "utf8")).toBe("kit B");
    const trashed = await database.listTrashedModels();
    expect(trashed).toHaveLength(1);
    expect(trashed[0].originalFolderPath).toBe(path.join(library, "40k", "Kit A"));
    expect(await fs.readFile(path.join(trashed[0].trashFolderPath, "model.stl"), "utf8")).toBe("kit A");
  });

  it("does not delete an indexed kit without updating its reviewed index", async () => {
    await database.upsertModel({
      driveId: "root::indexed::40k/Kit B", name: "Kit B", categoryId: null,
      path: "40k/Kit B", rootPath: library, images: [], modelFiles: [], thumbnailUrl: "",
    });
    const model = (await database.getAllModels()).find(item => item.name === "Kit B");
    if (!model) throw new Error("Test model was not saved");
    const result = await database.deleteModel(model.id);
    expect(result.success).toBe(false);
    expect(result.message).toContain("disabled");
    expect(await fs.readFile(path.join(library, "40k", "Kit B", "model.stl"), "utf8")).toBe("kit B");
  });

  it("searches unconfirmed suggestions and hides only mapped duplicate records", async () => {
    await database.upsertModel({
      driveId: "root::indexed::40k/Kit C", name: "Kit C", categoryId: null,
      path: "40k/Kit C", rootPath: library, images: [], modelFiles: [], thumbnailUrl: "",
    });
    const rows = await database.getAllModels();
    const representative = rows.find(item => item.name === "Kit B");
    const duplicate = rows.find(item => item.name === "Kit C");
    if (!representative || !duplicate) throw new Error("Missing test models");
    const db = await database.getDb();
    if (!db) throw new Error("Missing test database");
    db.$client.prepare("INSERT INTO recognition_info VALUES (?,?,?)").run(
      duplicate.id, "unusual candidate", JSON.stringify({
        candidate: "unusual candidate", faction: "", family: "", relationship: "",
        evidence: "", status: "visual_candidate_for_review", aliases: [],
      }),
    );
    db.$client.prepare("INSERT INTO duplicate_aliases VALUES (?,?)").run(duplicate.id, representative.id);
    expect((await database.getAllModels({ search: "unusual candidate" })).map(row => row.id)).toEqual([representative.id]);
    expect((await database.getAllModels()).some(row => row.id === duplicate.id)).toBe(false);
    expect((await database.getRecentModels()).some(row => row.id === duplicate.id)).toBe(false);
    expect((await database.getModelById(duplicate.id))?.name).toBe("Kit C");
    expect((await database.getRecognitionInfo(duplicate.id))?.candidate).toBe("unusual candidate");
    expect(await database.getModelCount()).toBe(1);
    await database.upsertModel({
      driveId: "root::indexed::40k/Kit C", name: "Kit C", categoryId: null,
      path: "40k/Kit C", rootPath: library, images: [], thumbnailUrl: "",
      modelFiles: [{ fileId: "new.stl", name: "new.stl", mimeType: "model/stl", webContentLink: "/new.stl" }],
    });
    expect((await database.getAllModels()).some(row => row.id === duplicate.id)).toBe(true);
  });
});
