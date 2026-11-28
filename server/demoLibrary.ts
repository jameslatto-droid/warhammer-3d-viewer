import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

export async function installDemoLibrary(
  sourceDirectory: string,
  dataDirectory: string,
): Promise<string> {
  const source = path.resolve(sourceDirectory);
  const destination = path.join(path.resolve(dataDirectory), "demo-library");
  const staging = `${destination}.tmp-${randomUUID()}`;
  const sourceStat = await fs.stat(source);
  if (!sourceStat.isDirectory())
    throw new Error("Bundled demo library is not a directory");

  try {
    await fs.access(destination);
    throw new Error("A demo library is already installed");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      // The first-run destination does not exist yet.
    } else {
      throw error;
    }
  }

  await fs.mkdir(path.dirname(destination), { recursive: true });
  try {
    await fs.cp(source, staging, {
      recursive: true,
      errorOnExist: true,
      force: false,
    });
    await fs.rename(staging, destination);
  } catch (error) {
    await fs.rm(staging, { recursive: true, force: true });
    throw error;
  }
  return destination;
}
