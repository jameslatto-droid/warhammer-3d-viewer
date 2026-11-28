/**
 * Local filesystem scanner — replaces driveScanner.ts for the self-hosted version.
 *
 * Adaptive depth scanning: instead of requiring a fixed 2-level hierarchy, this
 * scanner walks the tree and treats any folder that directly contains at least one
 * model file (.stl, .3mf, .obj, etc.) OR at least one image as a "model folder".
 * The parent folder (one level up from the model folder) becomes the collection.
 *
 * Example structures that all work:
 *   root/Collection/Model/file.stl          ← classic 2-level
 *   root/Category/SubCat/Model/file.stl     ← 3-level (SubCat becomes collection)
 *   root/Model/file.stl                     ← flat (root itself is the collection)
 */
import fs from "fs/promises";
import fsSync from "fs";
import path from "path";
import { z } from "zod";
import { extract3mfThumbnail, save3mfThumbnail } from "./3mfThumbnail";

const IMAGE_EXTS = new Set([".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".tiff", ".jfif"]);
const MODEL_EXTS = new Set([".stl", ".3mf", ".obj", ".step", ".stp", ".iges", ".igs", ".fcstd", ".blend", ".f3d", ".amf"]);
const DOC_EXTS = new Set([".pdf", ".txt", ".md", ".docx"]);

export type ScannedFile = {
  name: string;
  /** Relative path from the library root */
  relativePath: string;
  size: number;
  mimeType: string;
  isImage: boolean;
  isModel: boolean;
};

export type ScannedModel = {
  /** Unique ID — relative path from library root, e.g. "Beasts/Dragon" */
  localId: string;
  name: string;
  /** Absolute path to the model folder */
  folderPath: string;
  /** Relative path from library root */
  relativePath: string;
  /** Absolute path to the library root this model belongs to */
  rootPath: string;
  files: ScannedFile[];
  images: ScannedFile[];
  thumbnailPath: string | null;
};

export type ScannedCategory = {
  /** Unique ID — folder name, e.g. "Beasts and Minis" */
  localId: string;
  name: string;
  /** Absolute path to the collection folder */
  folderPath: string;
  models: ScannedModel[];
};

export type ScanProgressCallback = (progress: {
  phase: string;
  currentFolder: string;
  collectionsScanned: number;
  totalCollections: number;
  modelsFound: number;
}) => void;

/**
 * Returns true if the folder name looks like a date rather than a meaningful category.
 * Detected patterns:
 *   - 4-digit year alone: 2024
 *   - Year-month: 2024-01, 2024_01, 2024.01
 *   - Month-year: 01-2024, 01_2024, Jan-2024, January-2024
 *   - Month year (space): Jan 2024, January 2024
 *   - Full date: 2024-01-15, 2024_01_15
 */
function isDateFolder(name: string): boolean {
  const n = name.trim();
  const MONTHS = /^(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|jun(e)?|jul(y)?|aug(ust)?|sep(tember)?|oct(ober)?|nov(ember)?|dec(ember)?)$/i;
  // 4-digit year alone
  if (/^\d{4}$/.test(n)) return true;
  // YYYY-MM or YYYY_MM or YYYY.MM
  if (/^\d{4}[-_.](0?\d|1[0-2])$/.test(n)) return true;
  // MM-YYYY or MM_YYYY
  if (/^(0?\d|1[0-2])[-_]\d{4}$/.test(n)) return true;
  // YYYY-MM-DD variants
  if (/^\d{4}[-_.](0?\d|1[0-2])[-_.](\d{1,2})$/.test(n)) return true;
  // Month YYYY or Month-YYYY (e.g. "Jan 2024", "January-2024")
  const monthYear = n.match(/^([A-Za-z]+)[-_ ]?(\d{4})$/);
  if (monthYear && MONTHS.test(monthYear[1])) return true;
  // Month alone (e.g. "January", "Jan")
  if (MONTHS.test(n)) return true;
  return false;
}

function getMimeType(ext: string): string {
  const map: Record<string, string> = {
    ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".jfif": "image/jpeg", ".png": "image/png",
    ".gif": "image/gif", ".webp": "image/webp", ".bmp": "image/bmp", ".tiff": "image/tiff",
    ".stl": "model/stl", ".3mf": "model/3mf", ".obj": "model/obj",
    ".pdf": "application/pdf", ".txt": "text/plain", ".md": "text/markdown",
  };
  return map[ext.toLowerCase()] ?? "application/octet-stream";
}

async function getModelFileMimeType(filePath: string, ext: string): Promise<string> {
  if (ext !== ".stl" && ext !== ".3mf") return getMimeType(ext);
  const file = await fs.open(filePath, "r");
  try {
    const header = Buffer.alloc(12);
    const { bytesRead } = await file.read(header, 0, header.length, 0);
    const bytes = header.subarray(0, bytesRead);
    if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
    if (bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) return "image/jpeg";
    if (bytes.subarray(0, 6).toString("ascii") === "GIF87a" || bytes.subarray(0, 6).toString("ascii") === "GIF89a") return "image/gif";
    if (bytes.length >= 12 && bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
    if (bytes.subarray(0, 2).toString("ascii") === "BM") return "image/bmp";
    if (bytes.length >= 4 && (bytes.subarray(0, 4).equals(Buffer.from([73, 73, 42, 0])) || bytes.subarray(0, 4).equals(Buffer.from([77, 77, 0, 42])))) return "image/tiff";
    return getMimeType(ext);
  } finally {
    await file.close();
  }
}

/**
 * Collect all direct files in a folder (non-recursive — just the immediate files).
 * We do a recursive walk only to collect all files inside a model folder.
 */
async function collectFilesInFolder(
  folderPath: string,
  libraryRoot: string,
  strict: boolean = false,
  recursive: boolean = true,
): Promise<ScannedFile[]> {
  const files: ScannedFile[] = [];

  async function walk(dir: string) {
    let entries: import('node:fs').Dirent<string>[];
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch (error) {
      if (strict) throw error;
      return;
    }
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (recursive) await walk(fullPath);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        const stat = strict ? await fs.stat(fullPath) : await fs.stat(fullPath).catch(() => null);
        const relativePath = path.relative(libraryRoot, fullPath).replace(/\\/g, "/");
        files.push({
          name: entry.name,
          relativePath,
          size: stat?.size ?? 0,
          mimeType: await getModelFileMimeType(fullPath, ext),
          isImage: IMAGE_EXTS.has(ext),
          isModel: MODEL_EXTS.has(ext),
        });
      } else if (strict && entry.isSymbolicLink()) {
        throw new Error(`Linked file or folder in indexed kit: ${fullPath}`);
      }
    }
  }

  await walk(folderPath);
  return files;
}

const kitIndexSchema = z.object({
  version: z.literal(1),
  verifiedComplete: z.boolean(),
  kitFolders: z.array(z.string().min(1)).min(1),
  allowProvisional: z.boolean().default(false),
  provisionalDirectFolders: z.array(z.string().min(1)).default([]),
});

/**
 * Import explicitly reviewed kit boundaries without guessing which nested
 * folders are kits or writing generated thumbnails into the library.
 */
export async function scanIndexedLibrary(
  libraryRoot: string,
  onProgress?: ScanProgressCallback,
): Promise<ScannedCategory[]> {
  const indexPath = path.join(libraryRoot, "Admin", "My3DLibrary Kit Folders.json");
  const index = kitIndexSchema.parse(JSON.parse(await fs.readFile(indexPath, "utf8")));
  if (!index.verifiedComplete && !index.allowProvisional) {
    throw new Error(`Kit folder index is incomplete and requires review: ${indexPath}`);
  }
  if (index.verifiedComplete && (index.allowProvisional || index.provisionalDirectFolders.length)) {
    throw new Error(`A verified index cannot contain provisional folders: ${indexPath}`);
  }
  const root = path.resolve(libraryRoot);
  if ((await fs.lstat(root)).isSymbolicLink()) {
    throw new Error(`Indexed library root cannot be a link: ${root}`);
  }
  const parseFolder = (folder: string, direct: boolean) => {
    const relative = folder.replace(/\\/g, "/");
    const segments = relative.split("/");
    if (
      path.posix.isAbsolute(relative) || path.win32.isAbsolute(folder) ||
      segments.some(segment => !segment || segment === "." || segment === ".." || segment.includes(":")) ||
      segments[0].toLowerCase() === "admin"
    ) {
      throw new Error(`Invalid indexed kit path: ${folder}`);
    }
    return { relative, segments, direct, key: process.platform === "win32" ? relative.toLowerCase() : relative };
  };
  const paths = index.kitFolders.map(folder => parseFolder(folder, false))
    .sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0);

  const kitKeys = new Set<string>();
  for (const kit of paths) {
    const parts = kit.key.split("/");
    for (let i = 1; i <= parts.length; i++) {
      if (kitKeys.has(parts.slice(0, i).join("/"))) {
        throw new Error(`Duplicate or overlapping indexed kit: ${kit.relative}`);
      }
    }
    kitKeys.add(kit.key);
  }
  const directKeys = new Set<string>();
  for (const folder of index.provisionalDirectFolders) {
    const kit = parseFolder(folder, true);
    const parts = kit.key.split("/");
    if (directKeys.has(kit.key) ||
        parts.some((_, i) => kitKeys.has(parts.slice(0, i + 1).join("/")))) {
      throw new Error(`Duplicate or already covered provisional folder: ${kit.relative}`);
    }
    directKeys.add(kit.key);
    paths.push(kit);
  }

  const checked = new Set<string>();
  const collectionMap = new Map<string, ScannedCategory>();
  let modelsFound = 0;
  for (const kit of paths) {
    let folderPath = root;
    for (const segment of kit.segments) {
      folderPath = path.join(folderPath, segment);
      if (!checked.has(folderPath)) {
        const stat = await fs.lstat(folderPath);
        if (stat.isSymbolicLink() || !stat.isDirectory()) {
          throw new Error(`Indexed kit path is not a regular directory: ${folderPath}`);
        }
        checked.add(folderPath);
      }
    }
    onProgress?.({
      phase: "Scanning indexed kits",
      currentFolder: kit.relative,
      collectionsScanned: collectionMap.size,
      totalCollections: paths.length,
      modelsFound,
    });
    const files = await collectFilesInFolder(folderPath, root, true, !kit.direct);
    if (files.length === 0) throw new Error(`Indexed kit is empty: ${folderPath}`);
    const images = files.filter(file => file.isImage);
    const parentPath = path.dirname(folderPath);
    const parentRelative = kit.segments.slice(0, -1).join("/");
    let category = collectionMap.get(parentRelative);
    if (!category) {
      category = {
        localId: `indexed-category::${parentRelative}`,
        name: path.basename(parentPath),
        folderPath: parentPath,
        models: [],
      };
      collectionMap.set(parentRelative, category);
    }
    category.models.push({
      localId: `indexed::${kit.relative}${kit.direct ? "::provisional-direct" : ""}`,
      name: `${kit.direct ? "[Unreviewed] " : ""}${kit.segments[kit.segments.length - 1]}`,
      folderPath,
      relativePath: kit.relative,
      rootPath: root,
      files,
      images,
      thumbnailPath: images[0]?.relativePath ?? null,
    });
    modelsFound++;
  }
  onProgress?.({
    phase: "Saving to database",
    currentFolder: "",
    collectionsScanned: collectionMap.size,
    totalCollections: collectionMap.size,
    modelsFound,
  });
  return Array.from(collectionMap.values()).sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Check if a folder directly contains any model or image files (not recursive).
 * A folder qualifies as a "model folder" if it has at least one model file,
 * or at least one image file alongside any other content.
 */
async function isModelFolder(folderPath: string): Promise<boolean> {
  let entries: import('node:fs').Dirent<string>[];
  try {
    entries = await fs.readdir(folderPath, { withFileTypes: true });
  } catch {
    return false;
  }
  const fileExts = entries
    .filter(e => e.isFile())
    .map(e => path.extname(e.name).toLowerCase());

  const hasModel = fileExts.some(ext => MODEL_EXTS.has(ext));
  const hasImage = fileExts.some(ext => IMAGE_EXTS.has(ext));
  const hasDoc = fileExts.some(ext => DOC_EXTS.has(ext));

  // A model folder must have at least a model file, OR an image + doc/any file
  return hasModel || (hasImage && (hasDoc || fileExts.length > 1));
}

/**
 * Recursively find all "model folders" under a given directory.
 * Returns them as { folderPath, depth } sorted by depth ascending.
 * A folder that is itself a model folder is NOT descended into further
 * (its subfolders are treated as part of the model, not separate models).
 */
async function findModelFolders(
  dir: string,
  depth: number = 0,
  maxDepth: number = 8
): Promise<Array<{ folderPath: string; depth: number }>> {
  if (depth > maxDepth) return [];

  const isModel = await isModelFolder(dir);
  if (isModel) {
    return [{ folderPath: dir, depth }];
  }

  let entries: import('node:fs').Dirent<string>[];
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }

  const results: Array<{ folderPath: string; depth: number }> = [];
  const subDirs = entries.filter(e => e.isDirectory() && !e.name.startsWith(".") && !e.name.startsWith("$"));

  for (const subDir of subDirs) {
    const subPath = path.join(dir, subDir.name);
    const sub = await findModelFolders(subPath, depth + 1, maxDepth);
    results.push(...sub);
  }

  return results;
}

/**
 * Scan using fixed depth:
 *   depth=2: root/Collection/Model/  (each direct subfolder of root = collection, its subfolders = models)
 *   depth=3: root/Group/Collection/Model/  (2 levels of grouping, 3rd level = models)
 */
export async function scanLocalLibrary(
  libraryRoot: string,
  scanDepth: 0 | 2 | 3 = 2,
  onProgress?: ScanProgressCallback
): Promise<ScannedCategory[]> {
  if (!fsSync.existsSync(libraryRoot)) {
    throw new Error(`Library path does not exist: ${libraryRoot}`);
  }
  if (scanDepth === 0) return scanIndexedLibrary(libraryRoot, onProgress);

  onProgress?.({
    phase: "Discovering collections",
    currentFolder: "",
    collectionsScanned: 0,
    totalCollections: 0,
    modelsFound: 0,
  });

  const collectionMap = new Map<string, { name: string; folderPath: string; models: ScannedModel[] }>();
  let modelsFound = 0;

  // Read level-1 folders (always = collections for depth=2, or groups for depth=3)
  let level1Entries: import('node:fs').Dirent<string>[];
  try {
    level1Entries = await fs.readdir(libraryRoot, { withFileTypes: true });
  } catch {
    return [];
  }
  const level1Dirs = level1Entries.filter(e => e.isDirectory() && !e.name.startsWith(".") && !e.name.startsWith("$"));

  if (scanDepth === 2) {
    // 2-level: root folder itself = the single collection (named after the root folder).
    // Each DIRECT subfolder of root = one model tile.
    // Everything inside each model subfolder (files AND sub-subfolders like STLs\, Renders\)
    // is collected recursively as files belonging to that model — NOT as separate model tiles.
    const collName = path.basename(libraryRoot);
    const collPath = libraryRoot;
    collectionMap.set(collPath, { name: collName, folderPath: collPath, models: [] });

    for (const modelDir of level1Dirs) {
      const modelFolderPath = path.join(libraryRoot, modelDir.name);
      const modelName = modelDir.name;
      const relativePath = modelDir.name; // relative to libraryRoot
      onProgress?.({
        phase: `Scanning "${modelName}"`,
        currentFolder: modelName,
        collectionsScanned: 1,
        totalCollections: 1,
        modelsFound,
      });
      const files = await collectFilesInFolder(modelFolderPath, libraryRoot);
      let images = files.filter(f => f.isImage);
      // If no images, try to extract embedded thumbnail from a .3mf file
      if (images.length === 0) {
        const threemfFile = files.find(f => f.name.toLowerCase().endsWith(".3mf"));
        if (threemfFile) {
          try {
            const absPath = path.join(libraryRoot, threemfFile.relativePath);
            const thumb = await extract3mfThumbnail(absPath);
            if (thumb) {
              const savedPath = await save3mfThumbnail(absPath, thumb);
              if (savedPath) {
                const relSaved = path.relative(libraryRoot, savedPath).replace(/\\/g, "/");
                const thumbExt = path.extname(savedPath).toLowerCase();
                const newFile: ScannedFile = { name: path.basename(savedPath), relativePath: relSaved, size: thumb.buffer.length, mimeType: thumb.mimeType, isImage: true, isModel: false };
                files.push(newFile);
                images = [newFile];
              }
            }
          } catch { /* ignore extraction errors */ }
        }
      }
      collectionMap.get(collPath)!.models.push({
        localId: relativePath,
        name: modelName,
        folderPath: modelFolderPath,
        relativePath,
        rootPath: libraryRoot,
        files,
        images,
        thumbnailPath: images.length > 0 ? images[0].relativePath : null,
      });
      modelsFound++;
    }
  } else {
    // depth=3:
    //   Level 1 (libraryRoot subfolders) = the root folder itself is the library root,
    //     its direct subfolders are date/category folders → become the collection label.
    //   Level 2 (subfolders of level-1) = the actual model folders.
    //     Everything inside a model folder (including Renders/, STLs/, etc.) is collected
    //     recursively as files belonging to that model — NOT treated as separate model tiles.
    //
    // Date detection: if the level-1 folder name looks like a date (e.g. "April 2026",
    //   "2024-01"), it is still used as the collection label (it IS the meaningful grouping).
    //   The isDateFolder check was previously used to skip dates — but for this use case
    //   the date IS the collection name the user wants to see.
    for (const collDir of level1Dirs) {
      // level1Dir = date/category folder (e.g. "April 2026", "Armor")
      const collPath = path.join(libraryRoot, collDir.name);
      const collName = collDir.name; // use as-is — date or category, it's the collection label
      let modelEntries: import('node:fs').Dirent<string>[];
      try {
        modelEntries = await fs.readdir(collPath, { withFileTypes: true });
      } catch { continue; }
      const modelDirs = modelEntries.filter(e => e.isDirectory() && !e.name.startsWith("."));
      if (modelDirs.length === 0) continue;

      if (!collectionMap.has(collPath)) {
        collectionMap.set(collPath, { name: collName, folderPath: collPath, models: [] });
      }

      for (const modelDir of modelDirs) {
        // level2Dir = the actual model (e.g. "Arc Raiders Abyss Armor")
        // Collect ALL files recursively inside it (Renders/, STLs/, etc. are just files)
        const modelFolderPath = path.join(collPath, modelDir.name);
        const modelName = modelDir.name;
        const relativePath = path.relative(libraryRoot, modelFolderPath).replace(/\\/g, "/");
        onProgress?.({
          phase: `Scanning "${modelName}"`,
          currentFolder: modelName,
          collectionsScanned: collectionMap.size,
          totalCollections: level1Dirs.length,
          modelsFound,
        });
        const files = await collectFilesInFolder(modelFolderPath, libraryRoot);
        let images = files.filter(f => f.isImage);
        // If no images, try to extract embedded thumbnail from a .3mf file
        if (images.length === 0) {
          const threemfFile = files.find(f => f.name.toLowerCase().endsWith(".3mf"));
          if (threemfFile) {
            try {
              const absPath = path.join(libraryRoot, threemfFile.relativePath);
              const thumb = await extract3mfThumbnail(absPath);
              if (thumb) {
                const savedPath = await save3mfThumbnail(absPath, thumb);
                if (savedPath) {
                  const relSaved = path.relative(libraryRoot, savedPath).replace(/\\/g, "/");
                  const newFile: ScannedFile = { name: path.basename(savedPath), relativePath: relSaved, size: thumb.buffer.length, mimeType: thumb.mimeType, isImage: true, isModel: false };
                  files.push(newFile);
                  images = [newFile];
                }
              }
            } catch { /* ignore extraction errors */ }
          }
        }
        collectionMap.get(collPath)!.models.push({
          localId: relativePath,
          name: modelName,
          folderPath: modelFolderPath,
          relativePath,
          rootPath: libraryRoot,
          files,
          images,
          thumbnailPath: images.length > 0 ? images[0].relativePath : null,
        });
        modelsFound++;
      }
    }
  }

  onProgress?.({
    phase: "Saving to database",
    currentFolder: "",
    collectionsScanned: collectionMap.size,
    totalCollections: collectionMap.size,
    modelsFound,
  });

  const categories: ScannedCategory[] = Array.from(collectionMap.entries()).map(([, v], i) => ({
    localId: `${path.relative(libraryRoot, v.folderPath).replace(/\\/g, "/") || path.basename(libraryRoot)}_${i}`,
    name: v.name,
    folderPath: v.folderPath,
    models: v.models,
  }));

  categories.sort((a, b) => a.name.localeCompare(b.name));
  return categories;
}

/**
 * Scan multiple library root paths and merge results.
 * Models are tagged with their rootPath for offline detection.
 */
export async function scanMultipleLibraries(
  rootPaths: { path: string; scanDepth: number }[],
  onProgress?: ScanProgressCallback
): Promise<ScannedCategory[]> {
  const allCategories: ScannedCategory[] = [];
  for (const { path: rootPath, scanDepth } of rootPaths) {
    if (!fsSync.existsSync(rootPath)) {
      if (rootPaths.some(root => root.scanDepth === 0)) {
        throw new Error(`Library path is unavailable: ${rootPath}`);
      }
      console.warn(`[localScanner] Skipping missing path: ${rootPath}`);
      continue;
    }
    if (scanDepth !== 0 && scanDepth !== 2 && scanDepth !== 3) {
      throw new Error(`Unsupported scan mode: ${scanDepth}`);
    }
    const depth = scanDepth;
    const cats = await scanLocalLibrary(rootPath, depth, onProgress);
    // Prefix localId with a hash of rootPath to avoid collisions across different roots
    const prefix = rootPath.replace(/[^a-zA-Z0-9]/g, "_").slice(-20);
    const prefixed = cats.map(cat => ({
      ...cat,
      localId: `${prefix}::${cat.localId}`,
      models: cat.models.map(m => ({
        ...m,
        localId: `${prefix}::${m.localId}`,
        rootPath,
      })),
    }));
    allCategories.push(...prefixed);
  }
  return allCategories;
}

/**
 * Check whether a given rootPath is currently accessible (drive mounted).
 */
export function isPathAccessible(rootPath: string): boolean {
  try {
    return fsSync.existsSync(rootPath);
  } catch {
    return false;
  }
}
