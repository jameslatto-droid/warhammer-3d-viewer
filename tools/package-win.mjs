import { createWriteStream, lstatSync, readdirSync, existsSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { finished } from "node:stream/promises";
import { ZipArchive } from "archiver";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
if (args.length !== 5) {
  throw new Error(
    "Usage: node tools/package-win.mjs <built-dist> <node-runtime-dir> <runtime-node_modules> <launcher.exe> <output.zip>",
  );
}
const [dist, runtime, dependencies, launcher, output] = args.map(arg => resolve(arg));
if (existsSync(output)) throw new Error(`Refusing to overwrite ${output}`);
if (!existsSync(join(runtime, "node.exe")) || !existsSync(join(runtime, "LICENSE"))) {
  throw new Error("Runtime must contain node.exe and its LICENSE.");
}
if (!existsSync(join(dist, "index.js")) || !existsSync(join(dist, "public", "index.html"))) {
  throw new Error("The frontend and server must be built before packaging.");
}
for (const name of ["better-sqlite3", "archiver"]) {
  if (!existsSync(join(dependencies, name, "package.json"))) {
    throw new Error(`Missing portable dependency: ${name}`);
  }
}

const files = [];

function addFile(source, target) {
  const stat = lstatSync(source);
  if (!stat.isFile() || stat.isSymbolicLink()) throw new Error(`Expected regular file: ${source}`);
  files.push({ source, name: target.replaceAll("\\", "/") });
}

function addTree(source, target, dependencyTree = false) {
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) {
      if (dependencyTree && entry.name === ".bin") continue;
      throw new Error(`Symlinks are not allowed in package inputs: ${join(source, entry.name)}`);
    }
    const name = entry.name.toLowerCase();
    if (dependencyTree && entry.isDirectory() &&
        [".bin", "test", "tests", "fixture", "fixtures", "example", "examples", "doc", "docs", "benchmark"].includes(name)) continue;
    if (name === ".env" || name.startsWith(".env.") || name === ".git" ||
        name === "admin" || /\.(db|sqlite|sqlite3|pem|key|log|bak)$/i.test(name)) {
      throw new Error(`Forbidden package input: ${join(source, entry.name)}`);
    }
    const from = join(source, entry.name);
    const to = `${target}/${entry.name}`;
    if (entry.isDirectory()) addTree(from, to, dependencyTree);
    else addFile(from, to);
  }
}

const portable = "My3DLibrary-Portable";
addFile(launcher, "My3DLibrary.exe");
addFile(join(root, "client", "public", "favicon.ico"), `${portable}/kenny-logo.ico`);
for (const file of ["Start.bat", "Start.vbs", "Stop.bat", "launcher.ps1", "stop-library.ps1", "Download-AI-Model.bat", "README.txt"]) {
  addFile(join(root, "tools", "portable-assets", "windows", file), `${portable}/${file}`);
}
for (const file of ["README-PORTABLE.md", "LICENSE", "NOTICE.txt"]) {
  addFile(join(root, file), `${portable}/${file}`);
}
addFile(join(root, "THIRD-PARTY-NOTICES.txt"), `${portable}/THIRD-PARTY-NOTICES.txt`);
addFile(join(runtime, "node.exe"), `${portable}/runtime/node.exe`);
addFile(join(runtime, "LICENSE"), `${portable}/runtime/LICENSE`);
addFile(join(dist, "index.js"), `${portable}/dist/index.js`);
addTree(join(dist, "public"), `${portable}/dist/public`);
addTree(dependencies, `${portable}/node_modules`, true);

const archive = new ZipArchive({ zlib: { level: 8 } });
const stream = createWriteStream(output, { flags: "wx" });
archive.on("error", (error) => stream.destroy(error));
archive.on("warning", (error) => stream.destroy(error));
archive.pipe(stream);
for (const file of files) archive.file(file.source, { name: file.name });
await Promise.all([archive.finalize(), finished(stream)]);
console.log(`Created ${basename(output)} from audited inputs.`);
