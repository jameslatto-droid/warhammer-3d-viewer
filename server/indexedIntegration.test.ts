import { afterAll, beforeAll, expect, it } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { spawn, type ChildProcess } from "node:child_process";
import yauzl from "yauzl";

let temp: string;
let library: string;
let server: ChildProcess;
let base: string;
let cookie = "";
let logs = "";

async function unusedPort(): Promise<number> {
  const listener = net.createServer();
  await new Promise<void>(resolve => listener.listen(0, "127.0.0.1", resolve));
  const address = listener.address();
  if (!address || typeof address === "string") throw new Error("No test port");
  await new Promise<void>((resolve, reject) => listener.close(error => error ? reject(error) : resolve()));
  return address.port;
}

async function rpc(name: string, input?: unknown, mutation = false) {
  const query = !mutation && input !== undefined ? `?input=${encodeURIComponent(JSON.stringify({ json: input }))}` : "";
  const response = await fetch(`${base}/api/trpc/${name}${query}`, {
    method: mutation ? "POST" : "GET",
    headers: { cookie, ...(mutation ? { "content-type": "application/json" } : {}) },
    body: mutation ? JSON.stringify({ json: input ?? null }) : undefined,
  });
  const result = await response.json();
  if (!response.ok) throw new Error(`${name}: ${JSON.stringify(result)}`);
  return result.result.data.json;
}

beforeAll(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), "my3d-integration-"));
  library = path.join(temp, "library");
  await fs.mkdir(path.join(library, "Admin"), { recursive: true });
  await fs.mkdir(path.join(library, "40k", "Chaos", "Kit #1", "files"), { recursive: true });
  await fs.mkdir(path.join(library, "40k", "Chaos", "Kit 2"));
  await fs.writeFile(path.join(library, "40k", "Chaos", "Kit #1", "files", "model.stl"), "one");
  await fs.writeFile(path.join(library, "40k", "Chaos", "Kit #1", "preview 100%.png"), "preview");
  await fs.writeFile(path.join(library, "40k", "Chaos", "Kit 2", "model.stl"), "two");
  await fs.writeFile(path.join(library, "40k", "Chaos", "loose.stl"), "loose");
  await fs.writeFile(path.join(library, "Admin", "private.stl"), "private");
  await fs.writeFile(
    path.join(library, "Admin", "My3DLibrary Kit Folders.json"),
    JSON.stringify({
      version: 1, verifiedComplete: false, allowProvisional: true,
      kitFolders: ["40k/Chaos/Kit #1", "40k/Chaos/Kit 2"],
      provisionalDirectFolders: ["40k/Chaos"],
    }),
  );
  const appRoot = path.join(temp, "app");
  await fs.mkdir(path.join(appRoot, "dist", "public"), { recursive: true });
  await fs.writeFile(path.join(appRoot, "dist", "public", "index.html"), "<h1>Test</h1>");
  const port = await unusedPort();
  base = `http://127.0.0.1:${port}`;
  const executable = process.env.MY3D_TEST_PORTABLE_NODE ?? process.execPath;
  const args = process.env.MY3D_TEST_PORTABLE_BUNDLE
    ? [process.env.MY3D_TEST_PORTABLE_BUNDLE]
    : ["--import", "tsx", "server/_core/index.ts"];
  server = spawn(executable, args, {
    cwd: process.cwd(),
    env: {
      ...process.env, NODE_ENV: "production", PORT: String(port), PORTABLE_ROOT: appRoot,
      DB_PATH: path.join(temp, "data", "test.db"), DATA_DIR: path.join(temp, "data"),
      LIBRARY_PATH: "", LLM_API_URL: "", LLM_API_KEY: "", LLM_MODEL: "",
      LLM_TEXT_MODEL: "", LLM_VISION_MODEL: "", JWT_SECRET: "isolated-test-only",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stdout?.on("data", data => { logs += String(data); });
  server.stderr?.on("data", data => { logs += String(data); });
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null) throw new Error(`Test server exited: ${logs}`);
    try {
      const response = await fetch(`${base}/api/health`);
      if (response.ok && logs.includes(`127.0.0.1:${port}`)) break;
    } catch {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    if (attempt === 99) throw new Error(`Test server did not start: ${logs}`);
  }
  const login = await fetch(`${base}/api/auth/guest-login`, { method: "POST" });
  if (!login.ok) throw new Error(`Test login failed: ${login.status}`);
  cookie = login.headers.get("set-cookie")?.split(";")[0] ?? "";
  if (!cookie) throw new Error("Test login did not set a cookie");
}, 30000);

afterAll(async () => {
  if (server && server.exitCode === null) {
    const exited = new Promise<void>(resolve => server.once("exit", () => resolve()));
    server.kill();
    await exited;
  }
  if (temp) await fs.rm(temp, { recursive: true });
});

it("imports indexed kits with working image URLs without scanning Admin", async () => {
  await rpc("settings.addLibraryPath", { path: library, label: "Test", scanDepth: 0 }, true);
  expect((await rpc("scan.start", undefined, true)).success).toBe(true);
  let status;
  for (let attempt = 0; attempt < 100; attempt++) {
    status = await rpc("scan.status");
    if (!status.inProgress) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  expect(status?.lastScan?.status, logs).toBe("completed");
  const models = await rpc("models.list");
  expect(models).toHaveLength(3);
  const model = models.find((entry: { name: string }) => entry.name === "Kit #1");
  expect(model.path).toBe("40k/Chaos/Kit #1");
  expect(model.driveId).toContain("::indexed::");
  const detail = await rpc("models.get", { id: model.id });
  expect(detail.localFolderPath).toBe(path.join(library, "40k", "Chaos", "Kit #1"));
  const image = await fetch(`${base}${model.thumbnailUrl}`, { headers: { cookie } });
  expect(image.status).toBe(200);
  expect(await image.text()).toBe("preview");
  const zipResponse = await fetch(`${base}/api/download/zip/${model.id}`, { headers: { cookie } });
  expect(zipResponse.status, logs).toBe(200);
  const zipBuffer = Buffer.from(await zipResponse.arrayBuffer());
  const entries = await new Promise<string[]>((resolve, reject) => {
    yauzl.fromBuffer(zipBuffer, { lazyEntries: true }, (error, zip) => {
      if (error || !zip) return reject(error ?? new Error("Missing ZIP"));
      const names: string[] = [];
      zip.on("entry", entry => { names.push(entry.fileName); zip.readEntry(); });
      zip.on("end", () => resolve(names));
      zip.on("error", reject);
      zip.readEntry();
    });
  });
  expect(entries).toContain("files/model.stl");
  const provisional = models.find((entry: { name: string }) => entry.name === "[Unreviewed] Chaos");
  expect(provisional.modelFiles.map((file: { name: string }) => file.name)).toEqual(["loose.stl"]);
  const looseZip = await fetch(`${base}/api/download/zip/${provisional.id}`, { headers: { cookie } });
  expect(looseZip.status, logs).toBe(200);
  const looseZipBuffer = Buffer.from(await looseZip.arrayBuffer());
  const looseEntries = await new Promise<string[]>((resolve, reject) => {
    yauzl.fromBuffer(looseZipBuffer, { lazyEntries: true }, (error, zip) => {
      if (error || !zip) return reject(error ?? new Error("Missing ZIP"));
      const names: string[] = [];
      zip.on("entry", entry => { names.push(entry.fileName); zip.readEntry(); });
      zip.on("end", () => resolve(names));
      zip.on("error", reject);
      zip.readEntry();
    });
  });
  expect(looseEntries).toEqual(["loose.stl"]);
  const generated = await fetch(`${base}/api/save-thumbnail?modelId=${model.id}`, {
    method: "POST", headers: { cookie, "content-type": "application/octet-stream" },
    body: Buffer.alloc(128, 65),
  });
  expect(generated.status).toBe(200);
  const thumbnail = await generated.json();
  expect(await fs.readFile(path.join(library, "40k", "Chaos", "Kit #1", thumbnail.fileName))).toEqual(Buffer.alloc(128, 65));
  const servedThumbnail = await fetch(`${base}${thumbnail.imageUrl}`, { headers: { cookie } });
  expect(servedThumbnail.status).toBe(200);
  await expect(rpc("models.rescanOne", { id: model.id }, true)).rejects.toThrow("Refresh the full library");
  await expect(rpc("trash.deleteModel", { id: model.id }, true)).rejects.toThrow("disabled");
  expect(await fs.readFile(path.join(library, "Admin", "private.stl"), "utf8")).toBe("private");
}, 30000);

it("blocks API changes in a read-only preview while permitting guest login", async () => {
  const port = await unusedPort();
  const previewBase = `http://127.0.0.1:${port}`;
  const executable = process.env.MY3D_TEST_PORTABLE_NODE ?? process.execPath;
  const args = process.env.MY3D_TEST_PORTABLE_BUNDLE
    ? [process.env.MY3D_TEST_PORTABLE_BUNDLE]
    : ["--import", "tsx", "server/_core/index.ts"];
  const preview = spawn(executable, args, {
    cwd: process.cwd(),
    env: {
      ...process.env, NODE_ENV: "production", HOST: "127.0.0.1", PORT: String(port),
      PORTABLE_ROOT: path.join(temp, "app"), READ_ONLY_PREVIEW: "1",
      DB_PATH: path.join(temp, "preview", "test.db"), DATA_DIR: path.join(temp, "preview"),
      LIBRARY_PATH: "", LLM_API_URL: "", LLM_API_KEY: "", LLM_MODEL: "",
      LLM_TEXT_MODEL: "", LLM_VISION_MODEL: "", JWT_SECRET: "isolated-test-only",
    },
    stdio: "ignore",
  });
  try {
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      if (preview.exitCode !== null) throw new Error("Read-only preview exited before starting");
      try {
        ready = (await fetch(`${previewBase}/api/health`)).ok;
        if (ready) break;
      } catch {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    }
    expect(ready).toBe(true);
    const login = await fetch(`${previewBase}/api/auth/guest-login`, { method: "POST" });
    expect(login.status).toBe(200);
    const blocked = await fetch(`${previewBase}/api/open-file`, {
      method: "POST", headers: { "content-type": "application/json" }, body: "{}",
    });
    expect(blocked.status).toBe(403);
    expect(await blocked.json()).toEqual({ error: "Changes are disabled in this read-only preview." });
    const mutation = await fetch(`${previewBase}/api/trpc/scan.start`, { method: "POST" });
    expect(mutation.status).toBe(403);
  } finally {
    if (preview.exitCode === null) {
      const exited = new Promise<void>(resolve => preview.once("exit", () => resolve()));
      preview.kill();
      await exited;
    }
  }
}, 30000);
