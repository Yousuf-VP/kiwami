// Independent validation: decodes every PNG from disk and checks it against the metadata.
import fs from "node:fs";
import zlib from "node:zlib";

const ROOT = "assets";
const errors = [];
const warn = [];
const fail = (m) => errors.push(m);
const load = (p) => JSON.parse(fs.readFileSync(`${ROOT}/${p}`, "utf8"));

function decode(rel) {
  const file = `${ROOT}/${rel}`;
  if (!fs.existsSync(file)) { fail(`missing file ${rel}`); return null; }
  const b = fs.readFileSync(file);
  if (b.readUInt32BE(0) !== 0x89504e47 || b[25] !== 6) { fail(`${rel}: not an RGBA PNG`); return null; }
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20), idat = [];
  for (let o = 8; o < b.length; ) {
    const len = b.readUInt32BE(o);
    if (b.toString("latin1", o + 4, o + 8) === "IDAT") idat.push(b.subarray(o + 8, o + 8 + len));
    o += len + 12;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const a = (x, y) => raw[y * (w * 4 + 1) + 1 + x * 4 + 3];
  const px = (x, y) => raw.subarray(y * (w * 4 + 1) + 1 + x * 4, y * (w * 4 + 1) + 5 + x * 4).toString("hex");
  return { w, h, a, px };
}

const manifest = load("metadata/manifest.json");
const images = new Map();
const img = (f) => images.get(f) ?? images.set(f, decode(f)).get(f);

for (const t of manifest.textures) {
  const i = img(t.file);
  if (!i) continue;
  if (i.w !== t.width || i.h !== t.height) fail(`${t.file}: size mismatch`);
  if (t.type === "spritesheet" && (i.w % t.frameWidth || i.h % t.frameHeight)) fail(`${t.file}: not a whole frame grid`);
  if (t.type === "atlas") {
    const boxes = Object.entries(load(t.data).frames);
    for (const [n, { frame: f }] of boxes) if (f.x + f.w > i.w || f.y + f.h > i.h) fail(`${t.data}:${n} out of bounds`);
    for (let p = 0; p < boxes.length; p++)
      for (let q = p + 1; q < boxes.length; q++) {
        const a = boxes[p][1].frame, b = boxes[q][1].frame;
        if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) fail(`${t.data}: overlap ${boxes[p][0]}/${boxes[q][0]}`);
      }
  }
}

// every animation frame exists, has pixels, and does not bleed into the neighbouring cell
const byKey = new Map(manifest.textures.map((t) => [t.key, t]));
let frameCount = 0;
const edgeTouch = new Set();
for (const a of load("metadata/animations.json").anims) {
  const t = byKey.get(a.key.slice(0, a.key.lastIndexOf("-", a.key.length - 1))) ?? byKey.get(a.frames[0].key);
  const i = img(t.file);
  const cols = i.w / t.frameWidth;
  const hashes = new Set();
  for (const { frame } of a.frames) {
    frameCount++;
    const fx = (frame % cols) * t.frameWidth, fy = Math.floor(frame / cols) * t.frameHeight;
    if (fy + t.frameHeight > i.h) { fail(`${a.key}: frame ${frame} outside sheet`); continue; }
    let n = 0, sig = "";
    for (let y = 0; y < t.frameHeight; y++)
      for (let x = 0; x < t.frameWidth; x++)
        if (i.a(fx + x, fy + y)) {
          n++;
          sig += `${x},${y},${i.px(fx + x, fy + y)};`;
          if ((t.category === "character" || t.category === "creature") && (x === 0 || y === 0 || x === t.frameWidth - 1 || y === t.frameHeight - 1)) edgeTouch.add(a.key);
        }
    if (!n) fail(`${a.key}: frame ${frame} is empty`);
    hashes.add(sig);
  }
  if (a.frames.length > 1 && hashes.size < 2) fail(`${a.key}: animation is static`);
}
for (const k of edgeTouch) warn.push(`${k}: pixels touch the cell edge`);

// terrain seams: average colour step across every compatible tile boundary vs. inside a tile
const tilesets = load("metadata/tilesets.json").biomes;
for (const [biome, set] of Object.entries(tilesets)) {
  const i = img(set.terrain.file);
  const rgb = (tile, x, y) => Buffer.from(i.px((tile % 8) * 32 + x, Math.floor(tile / 8) * 32 + y), "hex");
  const diff = (a, b) => (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2])) / 3;
  let seam = 0, inner = 0;
  for (let a = 0; a < 8; a++)
    for (let b = 0; b < 8; b++)
      for (let y = 0; y < 32; y++) {
        seam += diff(rgb(a, 31, y), rgb(b, 0, y)) + diff(rgb(a, y, 31), rgb(b, y, 0));
        inner += diff(rgb(a, 15, y), rgb(a, 16, y)) + diff(rgb(a, y, 15), rgb(a, y, 16));
      }
  if (seam > inner * 1.6) fail(`${biome}: ground seam ratio ${(seam / inner).toFixed(2)}`);
}

for (const [group, list] of Object.entries(load("metadata/props.json").groups))
  for (const [id, p] of Object.entries(list)) {
    for (const f of p.file ? [p.file] : Object.values(p.layers)) if (!img(f)) fail(`${group}/${id}`);
    if (!p.anchor) fail(`${group}/${id}: no anchor`);
  }
for (const meta of ["items", "ui", "effects"]) for (const v of Object.values(load(`metadata/${meta}.json`))) img(v.file);

const pngs = fs.readdirSync(ROOT, { recursive: true }).filter((f) => f.endsWith(".png"));
pngs.forEach(img);
const report = { ok: errors.length === 0, pngFiles: pngs.length, animations: load("metadata/animations.json").anims.length, animationFramesChecked: frameCount, errors, warnings: warn };
fs.writeFileSync(`${ROOT}/metadata/validation-report.json`, JSON.stringify(report, null, 1) + "\n");
console.log(JSON.stringify({ ...report, errors: errors.slice(0, 20), warnings: warn.slice(0, 20), warningCount: warn.length }, null, 1));
process.exit(errors.length ? 1 : 0);
