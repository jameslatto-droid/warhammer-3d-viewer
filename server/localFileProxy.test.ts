import { afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { Server } from "node:http";

const roots = vi.hoisted(() => ({ paths: [] as { path: string; scanDepth: number }[] }));
vi.mock("./db", () => ({ getEnabledLibraryPaths: async () => roots.paths }));
import { localFileHandler, localFileUrl } from "./localFileProxy";

const temporary: string[] = [];
const servers: Server[] = [];
afterEach(async () => {
  for (const server of servers.splice(0)) await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
  for (const dir of temporary.splice(0)) await fs.rm(dir, { recursive: true });
});

describe("local file URLs", () => {
  it("serves filenames containing URL-reserved characters without double decoding", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "my3d-file-test-"));
    temporary.push(root);
    const relative = "Kit #1/preview 100%.png";
    await fs.mkdir(path.join(root, "Kit #1"));
    await fs.writeFile(path.join(root, ...relative.split("/")), "image contents");
    roots.paths = [{ path: root, scanDepth: 0 }];
    const app = express();
    app.get("/local-files/*", localFileHandler);
    const server = app.listen(0, "127.0.0.1");
    servers.push(server);
    await new Promise<void>(resolve => server.once("listening", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Missing test server address");
    const response = await fetch(`http://127.0.0.1:${address.port}${localFileUrl(relative)}`);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("image contents");
  });
});
