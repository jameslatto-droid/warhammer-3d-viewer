import fs from "node:fs";
import path from "node:path";

export function requireModelFolder(rootPath: string | null, relativePath: string | null): string {
  if (!rootPath || !relativePath || !path.isAbsolute(rootPath)) {
    throw new Error("Model has no valid library root and kit path");
  }
  const parts = relativePath.split(/[\\/]/);
  if (
    path.isAbsolute(relativePath) || path.win32.isAbsolute(relativePath) ||
    parts.some(part => !part || part === "." || part === ".." || part.includes(":"))
  ) {
    throw new Error("Model kit path is not a safe relative folder");
  }
  let folder = path.resolve(rootPath);
  const rootStat = fs.lstatSync(folder);
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
    throw new Error("Library root is not a regular directory");
  }
  for (const part of parts) {
    folder = path.join(folder, part);
    const stat = fs.lstatSync(folder);
    if (stat.isSymbolicLink() || !stat.isDirectory()) {
      throw new Error(`Model kit path is not a regular directory: ${folder}`);
    }
  }
  return folder;
}
