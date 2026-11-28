import { build } from "esbuild";

await build({
  entryPoints: ["server/_core/index.ts"],
  platform: "node",
  bundle: true,
  format: "esm",
  outfile: process.env.SERVER_BUILD_OUTFILE || "dist/index.js",
  external: [
    "better-sqlite3",
    "archiver",
    "lightningcss",
    "@tailwindcss/*",
    "@vitejs/*",
    "vite",
    "@babel/*",
  ],
  banner: {
    js: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);",
  },
  logLevel: "info",
});
