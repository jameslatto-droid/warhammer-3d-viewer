import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, expect, it } from "vitest";
import { installDemoLibrary } from "./demoLibrary";
import { scanLocalLibrary } from "./localScanner";

let tempDirectory: string | undefined;

afterEach(async () => {
  if (tempDirectory)
    await fs.rm(tempDirectory, { recursive: true, force: true });
  tempDirectory = undefined;
});

it("copies the bundled demo into user data without overwriting an installed demo", async () => {
  tempDirectory = await fs.mkdtemp(path.join(os.tmpdir(), "my3d-demo-"));
  const source = path.join(tempDirectory, "bundled");
  const data = path.join(tempDirectory, "data");
  await fs.mkdir(path.join(source, "Asterion Line Sentinel"), {
    recursive: true,
  });
  await fs.writeFile(
    path.join(source, "Asterion Line Sentinel", "model.stl"),
    "original demo mesh",
  );

  const installed = await installDemoLibrary(source, data);
  expect(
    await fs.readFile(
      path.join(installed, "Asterion Line Sentinel", "model.stl"),
      "utf8",
    ),
  ).toBe("original demo mesh");
  await expect(installDemoLibrary(source, data)).rejects.toThrow(
    "already installed",
  );
});

it("indexes all 25 bundled models with their static thumbnails", async () => {
  const source = path.resolve("client/public/demo-library");
  const categories = await scanLocalLibrary(source, 2);
  expect(categories).toHaveLength(1);
  expect(categories[0]?.models).toHaveLength(25);
  for (const model of categories[0]!.models) {
    const stl = model.files.find((file) => file.name === "model.stl");
    expect(stl).toBeDefined();
    const data = await fs.readFile(path.join(source, stl!.relativePath));
    expect(data.length).toBeGreaterThan(84);
    expect(data.length).toBe(84 + data.readUInt32LE(80) * 50);
    expect(model.images.map((image) => image.name)).toContain(
      "thumbnail_generated_demo.png",
    );
    expect(model.thumbnailPath).toMatch(/thumbnail_generated_demo\.png$/);
  }
});
