import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const output = path.join(root, "client", "public", "demo-library");
const models = [
  "Asterion League - Line Sentinel",
  "Asterion League - Signal Warden",
  "Asterion League - Shieldbearer",
  "Asterion League - Arc Ranger",
  "Asterion League - Field Medic",
  "Mireborn Clans - Marsh Runner",
  "Mireborn Clans - Root Sapper",
  "Mireborn Clans - Bog Guardian",
  "Mireborn Clans - Reed Scout",
  "Mireborn Clans - Spore Keeper",
  "Duskward Coalition - Dusk Lancer",
  "Duskward Coalition - Beacon Adept",
  "Duskward Coalition - Gloom Stalker",
  "Duskward Coalition - Relay Smith",
  "Duskward Coalition - Night Marshal",
  "Terrain - Modular Cargo Crate",
  "Terrain - Field Barricade",
  "Terrain - Signal Relay Pylon",
  "Terrain - Supply Canister",
  "Terrain - Watch Beacon",
  "Terrain - Ruined Wall",
  "Terrain - Survey Marker",
  "Terrain - Power Coupler",
  "Terrain - Command Plinth",
  "Terrain - Landing Pad",
];

const triangles = [];
const triangle = (a, b, c) => triangles.push([a, b, c]);

function box(cx, cy, cz, sx, sy, sz) {
  const x0 = cx - sx / 2,
    x1 = cx + sx / 2;
  const y0 = cy - sy / 2,
    y1 = cy + sy / 2;
  const z0 = cz - sz / 2,
    z1 = cz + sz / 2;
  const v = [
    [x0, y0, z0],
    [x1, y0, z0],
    [x1, y1, z0],
    [x0, y1, z0],
    [x0, y0, z1],
    [x1, y0, z1],
    [x1, y1, z1],
    [x0, y1, z1],
  ];
  for (const [a, b, c, d] of [
    [0, 3, 2, 1],
    [4, 5, 6, 7],
    [0, 1, 5, 4],
    [1, 2, 6, 5],
    [2, 3, 7, 6],
    [3, 0, 4, 7],
  ]) {
    triangle(v[a], v[b], v[c]);
    triangle(v[a], v[c], v[d]);
  }
}

function cylinder(cx, cy, z, bottomRadius, topRadius, height, segments = 20) {
  const lower = [],
    upper = [];
  for (let i = 0; i < segments; i++) {
    const angle = (i / segments) * Math.PI * 2;
    lower.push([
      cx + Math.cos(angle) * bottomRadius,
      cy + Math.sin(angle) * bottomRadius,
      z,
    ]);
    upper.push([
      cx + Math.cos(angle) * topRadius,
      cy + Math.sin(angle) * topRadius,
      z + height,
    ]);
  }
  const bottomCenter = [cx, cy, z],
    topCenter = [cx, cy, z + height];
  for (let i = 0; i < segments; i++) {
    const next = (i + 1) % segments;
    triangle(bottomCenter, lower[next], lower[i]);
    triangle(topCenter, upper[i], upper[next]);
    triangle(lower[i], lower[next], upper[next]);
    triangle(lower[i], upper[next], upper[i]);
  }
}

function sphere(cx, cy, cz, radius, segments = 12, rings = 8) {
  const points = [];
  for (let ring = 0; ring <= rings; ring++) {
    const phi = (Math.PI * ring) / rings;
    const row = [];
    for (let segment = 0; segment <= segments; segment++) {
      const theta = (2 * Math.PI * segment) / segments;
      row.push([
        cx + radius * Math.sin(phi) * Math.cos(theta),
        cy + radius * Math.sin(phi) * Math.sin(theta),
        cz + radius * Math.cos(phi),
      ]);
    }
    points.push(row);
  }
  for (let ring = 0; ring < rings; ring++) {
    for (let segment = 0; segment < segments; segment++) {
      const a = points[ring][segment],
        b = points[ring][segment + 1];
      const c = points[ring + 1][segment + 1],
        d = points[ring + 1][segment];
      triangle(a, b, c);
      triangle(a, c, d);
    }
  }
}

function miniature(index) {
  cylinder(0, 0, 0, 12.5, 12.5, 2.4);
  const style = index % 3;
  if (style === 0) box(0, 0, 6.1, 7.5, 5.2, 7.4);
  else if (style === 1) cylinder(0, 0, 2.4, 4.5, 3.2, 7.4);
  else cylinder(0, 0, 2.4, 4.4, 2.8, 7.4);
  sphere(0, 0, 10.1, 2.8);
  box(-4.3, 0, 6.4, 2.7, 3.1, 5.2);
  box(4.3, 0, 6.4, 2.7, 3.1, 5.2);
  box(-4.5, 0, 3.5, 2.8, 3.5, 3.2);
  box(4.5, 0, 3.5, 2.8, 3.5, 3.2);
  if (index % 5 === 0) {
    cylinder(0, 0, 12.5, 0.8, 0.8, 5.5, 10);
    box(0, 0, 16.4, 5.5, 0.8, 2.2);
  } else if (index % 5 === 1) {
    box(7.5, 0, 6.5, 8, 1.8, 1.8);
    box(11, 0, 6.5, 2, 2.8, 2.6);
  } else if (index % 5 === 2) {
    box(-7, 0, 6.2, 2, 5.6, 7.8);
  } else if (index % 5 === 3) {
    box(0, 2.8, 6.5, 5.2, 2.4, 5.2);
    cylinder(0, 0, 12.5, 0.7, 0.7, 2.4, 10);
  } else {
    box(0, 0, 7.4, 5.2, 5.6, 2.4);
    sphere(0, 0, 12.8, 1.5, 10, 6);
  }
}

function terrain(index) {
  const styles = [
    () => {
      box(0, 0, 4, 18, 18, 8);
      box(0, 0, 8.5, 15, 15, 1);
    },
    () => {
      box(0, 0, 3.5, 23, 5, 7);
      box(-7.5, 0, 8.5, 5, 5, 3);
      box(7.5, 0, 8.5, 5, 5, 3);
    },
    () => {
      cylinder(0, 0, 2, 7, 5, 13);
      cylinder(0, 0, 15, 1.5, 1.5, 5);
      box(0, 0, 18, 12, 1.2, 2);
    },
    () => {
      cylinder(0, 0, 2, 7, 6, 11);
      cylinder(0, 0, 13, 6, 4.5, 2);
    },
    () => {
      cylinder(0, 0, 2, 8, 6, 10);
      cylinder(0, 0, 12, 1.2, 1.2, 8);
      sphere(0, 0, 21, 3);
    },
    () => {
      box(0, 0, 3, 23, 4, 6);
      box(-7, 0, 7.5, 5, 4, 3);
      box(2, 0, 8, 8, 4, 4);
    },
    () => {
      cylinder(0, 0, 2, 8, 6, 7);
      box(0, 0, 11, 4, 4, 3);
      cylinder(0, 0, 12.5, 1, 1, 5);
    },
    () => {
      cylinder(0, 0, 2, 8, 5, 10);
      cylinder(0, 0, 12, 4, 4, 5);
      box(0, 0, 18, 11, 2, 2);
    },
    () => {
      cylinder(0, 0, 2, 12, 12, 2);
      box(0, 0, 4.5, 18, 18, 3);
      box(0, 0, 7, 12, 12, 2);
    },
    () => {
      box(0, 0, 2.5, 24, 24, 3);
      cylinder(0, 0, 3.5, 8, 7, 4);
      box(0, 0, 6, 8, 8, 2);
    },
  ];
  styles[index % styles.length]();
}

function writeBinaryStl(name) {
  const data = Buffer.alloc(84 + triangles.length * 50);
  data.write(`Original CC0 tabletop demo: ${name}`.slice(0, 80), 0, "ascii");
  data.writeUInt32LE(triangles.length, 80);
  let offset = 84;
  for (const [a, b, c] of triangles) {
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2];
    const vx = c[0] - a[0],
      vy = c[1] - a[1],
      vz = c[2] - a[2];
    let nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz) || 1;
    nx /= length;
    ny /= length;
    nz /= length;
    for (const value of [nx, ny, nz, ...a, ...b, ...c]) {
      data.writeFloatLE(value, offset);
      offset += 4;
    }
    data.writeUInt16LE(0, offset);
    offset += 2;
  }
  return data;
}

mkdirSync(output, { recursive: true });
for (let index = 0; index < models.length; index++) {
  const name = models[index];
  triangles.length = 0;
  if (index < 15) miniature(index);
  else terrain(index - 15);
  const modelDirectory = path.join(output, name);
  mkdirSync(modelDirectory, { recursive: true });
  writeFileSync(path.join(modelDirectory, "model.stl"), writeBinaryStl(name));
}
console.log(`Generated ${models.length} original demo models in ${output}`);
