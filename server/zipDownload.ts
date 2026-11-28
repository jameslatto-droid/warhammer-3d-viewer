import type { Request, Response } from "express";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ZipArchive } = require("archiver") as {
  ZipArchive: new (options: { zlib: { level: number } }) => import("archiver").Archiver;
};
import { getDb } from "./db";
import { requireModelFolder } from "./modelFolder";
import { models } from "../drizzle/schema";
import { eq } from "drizzle-orm";
import { authenticateRequest } from "./_core/auth";
import fs from "node:fs/promises";
import path from "node:path";

/**
 * GET /api/download/zip/:modelId
 * Streams all model files from the local library folder as a .zip archive.
 * Requires the user to be authenticated.
 */
export async function zipDownloadHandler(req: Request, res: Response) {
  try {
    // --- Auth check ---
    const user = await authenticateRequest(req);
    if (!user) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const modelId = parseInt(req.params.modelId, 10);
    if (isNaN(modelId)) {
      res.status(400).json({ error: "Invalid model ID" });
      return;
    }

    const db = await getDb();
    if (!db) {
      res.status(503).json({ error: "Database unavailable" });
      return;
    }

    const [model] = await db.select().from(models).where(eq(models.id, modelId)).limit(1);
    if (!model) {
      res.status(404).json({ error: "Model not found" });
      return;
    }

    const modelFolderPath = requireModelFolder(model.rootPath, model.path);

    const safeName = model.name.replace(/[^a-zA-Z0-9_\- ]/g, "_").trim();
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", `attachment; filename="${safeName}.zip"`);

    const archive = new ZipArchive({ zlib: { level: 5 } });
    archive.on("error", (err: Error) => {
      console.error("[ZIP] Archive error:", err);
      if (!res.headersSent) res.status(500).json({ error: "Archive failed" });
    });

    archive.pipe(res);

    if (model.driveId?.endsWith("::provisional-direct")) {
      const entries = await fs.readdir(modelFolderPath, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.isSymbolicLink()) throw new Error(`Linked file in provisional folder: ${entry.name}`);
        if (entry.isFile()) archive.file(path.join(modelFolderPath, entry.name), { name: entry.name });
      }
    } else {
      archive.directory(modelFolderPath, false);
    }

    await archive.finalize();
  } catch (err) {
    console.error("[ZIP] Unexpected error:", err);
    if (!res.headersSent) res.status(500).json({ error: "Internal server error" });
  }
}
