import { afterEach, describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { scanIndexedLibrary, scanMultipleLibraries } from "./localScanner";

const tempRoots: string[] = [];

async function fixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "my3d-index-test-"));
  tempRoots.push(root);
  await fs.mkdir(path.join(root, "Admin"));
  return root;
}

async function writeIndex(root: string, kitFolders: string[]) {
  await fs.writeFile(
    path.join(root, "Admin", "My3DLibrary Kit Folders.json"),
    JSON.stringify({ version: 1, verifiedComplete: true, kitFolders }),
  );
}

afterEach(async () => {
  for (const root of tempRoots.splice(0)) await fs.rm(root, { recursive: true });
});

describe("indexed nested kit scanning", () => {
  it("recognizes image contents disguised as model files without treating them as previews", async () => {
    const root = await fixture();
    const kit = path.join(root, "40k", "Kit");
    await fs.mkdir(kit, { recursive: true });
    await fs.writeFile(path.join(kit, "image.stl"), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    await fs.writeFile(path.join(kit, "model.stl"), "solid model");
    await writeIndex(root, ["40k/Kit"]);
    const model = (await scanIndexedLibrary(root))[0].models[0];
    expect(model.files.find(file => file.name === "image.stl")?.mimeType).toBe("image/png");
    expect(model.files.find(file => file.name === "model.stl")?.mimeType).toBe("model/stl");
    expect(model.images).toHaveLength(0);
  });

  it("uses only reviewed kit boundaries and collects nested kit files", async () => {
    const root = await fixture();
    const first = path.join(root, "40k", "Chaos", "HQ", "Kit A");
    const second = path.join(root, "40k", "Chaos", "HQ", "Kit B");
    await fs.mkdir(path.join(first, "files"), { recursive: true });
    await fs.mkdir(second, { recursive: true });
    await fs.writeFile(path.join(first, "files", "model.stl"), "model");
    await fs.writeFile(path.join(first, "preview#100%.png"), "image");
    await fs.writeFile(path.join(second, "model.stl"), "model");
    await fs.writeFile(path.join(root, "40k", "Chaos", "HQ", "loose.stl"), "loose");
    await fs.writeFile(path.join(root, "Admin", "private.stl"), "private");
    await writeIndex(root, ["40k/Chaos/HQ/Kit A", "40k/Chaos/HQ/Kit B"]);

    const categories = await scanMultipleLibraries([{ path: root, scanDepth: 0 }]);
    expect(categories).toHaveLength(1);
    expect(categories[0].models.map(model => model.name)).toEqual(["Kit A", "Kit B"]);
    expect(categories[0].models[0].localId).toContain("::indexed::40k/Chaos/HQ/Kit A");
    expect(categories[0].models[0].files.map(file => file.relativePath)).toEqual(
      expect.arrayContaining(["40k/Chaos/HQ/Kit A/files/model.stl", "40k/Chaos/HQ/Kit A/preview#100%.png"]),
    );
    expect(categories[0].models[0].images).toHaveLength(1);
    expect(await fs.readdir(path.join(first, "files"))).toEqual(["model.stl"]);
  });

  it.each([
    ["Admin", "40k/kit"],
    ["../outside"],
    ["40k/kit", "40k/kit"],
    ["40k/kit", "40k/kit-other", "40k/kit/files"],
  ])("rejects unsafe or overlapping paths: %s", async (...kitFolders) => {
    const root = await fixture();
    await writeIndex(root, kitFolders);
    await expect(scanIndexedLibrary(root)).rejects.toThrow();
  });

  it("fails rather than silently omitting an unavailable indexed kit", async () => {
    const root = await fixture();
    await writeIndex(root, ["40k/missing"]);
    await expect(scanIndexedLibrary(root)).rejects.toThrow();
  });

  it("refuses an index that has unresolved kit boundaries", async () => {
    const root = await fixture();
    await fs.writeFile(
      path.join(root, "Admin", "My3DLibrary Kit Folders.json"),
      JSON.stringify({ version: 1, verifiedComplete: false, kitFolders: ["40k/kit"] }),
    );
    await expect(scanIndexedLibrary(root)).rejects.toThrow("requires review");
  });

  it("imports explicitly provisional direct files without absorbing nested kits", async () => {
    const root = await fixture();
    const category = path.join(root, "40k", "Chaos");
    const kit = path.join(category, "Kit A");
    const subfolder = path.join(category, "Unreviewed");
    await fs.mkdir(kit, { recursive: true });
    await fs.mkdir(subfolder);
    await fs.writeFile(path.join(category, "loose.stl"), "loose");
    await fs.writeFile(path.join(kit, "model.stl"), "kit");
    await fs.writeFile(path.join(subfolder, "other.stl"), "other");
    const indexPath = path.join(root, "Admin", "My3DLibrary Kit Folders.json");
    await fs.writeFile(indexPath, JSON.stringify({
      version: 1, verifiedComplete: false, allowProvisional: true,
      kitFolders: ["40k/Chaos/Kit A"],
      provisionalDirectFolders: ["40k/Chaos", "40k/Chaos/Unreviewed"],
    }));
    const models = (await scanIndexedLibrary(root)).flatMap(category => category.models);
    const loose = models.find(model => model.name === "[Unreviewed] Chaos");
    expect(loose?.localId).toBe("indexed::40k/Chaos::provisional-direct");
    expect(loose?.files.map(file => file.name)).toEqual(["loose.stl"]);
    expect(models.find(model => model.name === "Kit A")?.files.map(file => file.name)).toEqual(["model.stl"]);
    expect(models.find(model => model.name === "[Unreviewed] Unreviewed")?.files.map(file => file.name)).toEqual(["other.stl"]);

    await fs.writeFile(indexPath, JSON.stringify({
      version: 1, verifiedComplete: false, allowProvisional: true,
      kitFolders: ["40k/Chaos/Kit A"], provisionalDirectFolders: ["40k/Chaos/Kit A"],
    }));
    await expect(scanIndexedLibrary(root)).rejects.toThrow("already covered");
  });

  it("rejects provisional folders in a verified index", async () => {
    const root = await fixture();
    await fs.writeFile(
      path.join(root, "Admin", "My3DLibrary Kit Folders.json"),
      JSON.stringify({
        version: 1, verifiedComplete: true, allowProvisional: true,
        kitFolders: ["40k/kit"], provisionalDirectFolders: ["40k"],
      }),
    );
    await expect(scanIndexedLibrary(root)).rejects.toThrow("cannot contain provisional");
  });

  it("preserves the existing fixed-depth scan modes", async () => {
    const root = await fixture();
    const folder = path.join(root, "Collection", "Kit");
    await fs.mkdir(folder, { recursive: true });
    await fs.writeFile(path.join(folder, "model.stl"), "model");
    const depthTwo = await scanMultipleLibraries([{ path: path.join(root, "Collection"), scanDepth: 2 }]);
    const depthThree = await scanMultipleLibraries([{ path: root, scanDepth: 3 }]);
    expect(depthTwo.flatMap(category => category.models.map(model => model.name))).toEqual(["Kit"]);
    expect(depthThree.flatMap(category => category.models.map(model => model.name))).toEqual(["Kit"]);
  });
});
