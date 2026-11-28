import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { spawn, type ChildProcess } from "node:child_process";
import { afterAll, beforeAll, expect, it } from "vitest";

let tempDirectory: string;
let appRoot: string;
let server: ChildProcess;
let base: string;
let cookie = "";
let logs = "";

async function unusedPort() {
  const listener = net.createServer();
  await new Promise<void>((resolve) =>
    listener.listen(0, "127.0.0.1", resolve),
  );
  const address = listener.address();
  if (!address || typeof address === "string") throw new Error("No test port");
  await new Promise<void>((resolve, reject) =>
    listener.close((error) => (error ? reject(error) : resolve())),
  );
  return address.port;
}

async function rpc(name: string, input?: unknown, mutation = false) {
  const query =
    !mutation && input !== undefined
      ? `?input=${encodeURIComponent(JSON.stringify({ json: input }))}`
      : "";
  const response = await fetch(`${base}/api/trpc/${name}${query}`, {
    method: mutation ? "POST" : "GET",
    headers: {
      cookie,
      ...(mutation ? { "content-type": "application/json" } : {}),
    },
    body: mutation ? JSON.stringify({ json: input ?? null }) : undefined,
  });
  const result = await response.json();
  if (!response.ok) throw new Error(`${name}: ${JSON.stringify(result)}`);
  return result.result.data.json;
}

beforeAll(async () => {
  tempDirectory = await fs.mkdtemp(
    path.join(os.tmpdir(), "my3d-demo-integration-"),
  );
  appRoot = path.join(tempDirectory, "app");
  const publicDirectory = path.join(appRoot, "dist", "public");
  await fs.mkdir(publicDirectory, { recursive: true });
  await fs.writeFile(
    path.join(publicDirectory, "index.html"),
    "<h1>Isolated demo test</h1>",
  );
  await fs.cp(
    path.resolve("client/public/demo-library"),
    path.join(publicDirectory, "demo-library"),
    { recursive: true },
  );

  const port = await unusedPort();
  base = `http://127.0.0.1:${port}`;
  const executable = process.env.MY3D_TEST_PORTABLE_NODE ?? process.execPath;
  const args = process.env.MY3D_TEST_PORTABLE_BUNDLE
    ? [process.env.MY3D_TEST_PORTABLE_BUNDLE]
    : ["--import", "tsx", "server/_core/index.ts"];
  server = spawn(executable, args, {
    cwd: process.cwd(),
    env: {
      ...process.env,
      NODE_ENV: "production",
      HOST: "127.0.0.1",
      PORT: String(port),
      PORTABLE_ROOT: appRoot,
      DB_PATH: path.join(tempDirectory, "data", "test.db"),
      DATA_DIR: path.join(tempDirectory, "data"),
      LIBRARY_PATH: "",
      LLM_API_URL: "",
      LLM_API_KEY: "",
      LLM_MODEL: "",
      LLM_TEXT_MODEL: "",
      LLM_VISION_MODEL: "",
      JWT_SECRET: "isolated-demo-test-only",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stdout?.on("data", (data) => {
    logs += String(data);
  });
  server.stderr?.on("data", (data) => {
    logs += String(data);
  });

  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null)
      throw new Error(`Test server exited: ${logs}`);
    try {
      if ((await fetch(`${base}/api/health`)).ok) break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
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
    const exited = new Promise<void>((resolve) =>
      server.once("exit", () => resolve()),
    );
    server.kill();
    await exited;
  }
  if (tempDirectory)
    await fs.rm(tempDirectory, { recursive: true, force: true });
});

it("installs and indexes all 25 bundled models without overwriting an existing library", async () => {
  expect(await rpc("settings.libraryPaths")).toHaveLength(0);
  expect((await rpc("settings.loadDemo", undefined, true)).success).toBe(true);

  const paths = await rpc("settings.libraryPaths");
  expect(paths).toHaveLength(1);
  expect(paths[0].label).toBe("Demo Models");
  expect(paths[0].path).toBe(path.join(tempDirectory, "data", "demo-library"));
  expect(
    await fs.readFile(path.join(paths[0].path, "LICENSE.txt"), "utf8"),
  ).toContain("CC0 1.0");

  expect((await rpc("scan.start", undefined, true)).success).toBe(true);
  let status;
  for (let attempt = 0; attempt < 100; attempt++) {
    status = await rpc("scan.status");
    if (!status.inProgress) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  expect(status?.lastScan?.status, logs).toBe("completed");
  const models = await rpc("models.list");
  expect(models).toHaveLength(25);
  const model = models.find(
    (entry: { name: string }) =>
      entry.name === "Asterion League - Line Sentinel",
  );
  expect(model?.modelFiles.map((file: { name: string }) => file.name)).toEqual([
    "model.stl",
  ]);
  const mesh = await fetch(`${base}${model.modelFiles[0].webContentLink}`, {
    headers: { cookie },
  });
  expect(mesh.status).toBe(200);
  expect(Number(mesh.headers.get("content-length"))).toBeGreaterThan(84);
  await expect(rpc("settings.loadDemo", undefined, true)).rejects.toThrow(
    "before adding a library",
  );
  expect(
    await fs.readdir(path.join(tempDirectory, "data", "demo-library")),
  ).toHaveLength(27);
});
