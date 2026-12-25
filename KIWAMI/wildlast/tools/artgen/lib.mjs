// Core pixel-art toolkit: canvas, shading, outlines, seeded/periodic noise, PNG encoder.
import zlib from "node:zlib";
import fs from "node:fs";
import path from "node:path";

export const hex = (h, a = 255) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), a];
export const alpha = (c, a) => [c[0], c[1], c[2], a];
export const mix = (a, b, t) => [0, 1, 2, 3].map((i) => Math.round(a[i] + (b[i] - a[i]) * t));

/** Build a hue-shifted 4-step ramp: [outline, shadow, mid, light] from a mid colour. */
export function ramp(midHex) {
  const m = hex(midHex);
  return [
    mix(m, hex("#160f26"), 0.7),
    mix(m, hex("#2a1f52"), 0.34),
    m,
    mix(m, hex("#fff1c4"), 0.3),
  ];
}

export function rng(seed) {
  let s = seed >>> 0 || 1;
  const f = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.int = (a, b) => a + Math.floor(f() * (b - a + 1));
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  return f;
}

export const hash = (x, y, s = 0) => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Value noise that repeats exactly every `period` pixels (for seamless tiles). */
export function pnoise(x, y, cell, period, seed) {
  const n = period / cell;
  const gx = x / cell, gy = y / cell;
  const x0 = Math.floor(gx), y0 = Math.floor(gy);
  const sm = (t) => t * t * (3 - 2 * t);
  const tx = sm(gx - x0), ty = sm(gy - y0);
  const v = (i, j) => hash(((i % n) + n) % n, ((j % n) + n) % n, seed);
  const a = v(x0, y0) + (v(x0 + 1, y0) - v(x0, y0)) * tx;
  const b = v(x0, y0 + 1) + (v(x0 + 1, y0 + 1) - v(x0, y0 + 1)) * tx;
  return a + (b - a) * ty;
}

export class Cv {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.d = new Uint8Array(w * h * 4);
  }
  in(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  a(x, y) { return this.in(x, y) ? this.d[(y * this.w + x) * 4 + 3] : 0; }
  get(x, y) { const i = (y * this.w + x) * 4; return [this.d[i], this.d[i + 1], this.d[i + 2], this.d[i + 3]]; }
  /** Alpha-composited pixel. */
  px(x, y, c) {
    x = Math.round(x); y = Math.round(y);
    if (!c || !this.in(x, y)) return this;
    const i = (y * this.w + x) * 4;
    const sa = (c[3] ?? 255) / 255;
    if (sa >= 1) { this.d[i] = c[0]; this.d[i + 1] = c[1]; this.d[i + 2] = c[2]; this.d[i + 3] = 255; return this; }
    const da = this.d[i + 3] / 255, oa = sa + da * (1 - sa);
    if (oa <= 0) return this;
    for (let k = 0; k < 3; k++) this.d[i + k] = Math.round((c[k] * sa + this.d[i + k] * da * (1 - sa)) / oa);
    this.d[i + 3] = Math.round(oa * 255);
    return this;
  }
  clear(x, y) { if (this.in(x, y)) this.d.fill(0, (y * this.w + x) * 4, (y * this.w + x) * 4 + 4); }
  rect(x, y, w, h, c) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c);
    return this;
  }
  ellipse(cx, cy, rx, ry, c) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.px(x, y, c);
      }
    return this;
  }
  line(x0, y0, x1, y1, c, t = 1) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n;
      if (t <= 1) this.px(x, y, c);
      else this.rect(Math.round(x - t / 2), Math.round(y - t / 2), t, t, c);
    }
    return this;
  }
  poly(pts, c) {
    const ys = pts.map((p) => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
      const xs = [];
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
        const yy = y + 0.5;
        if ((ay <= yy && by > yy) || (by <= yy && ay > yy)) xs.push(ax + ((yy - ay) / (by - ay)) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2)
        for (let x = Math.round(xs[i]); x < Math.round(xs[i + 1]); x++) this.px(x, y, c);
    }
    return this;
  }
  blit(src, dx, dy, opt = {}) {
    for (let y = 0; y < src.h; y++)
      for (let x = 0; x < src.w; x++) {
        const c = src.get(opt.flip ? src.w - 1 - x : x, y);
        if (!c[3]) continue;
        if (opt.opacity !== undefined) c[3] = Math.round(c[3] * opt.opacity);
        this.px(dx + x, dy + y, c);
      }
    return this;
  }
  flipped() { return new Cv(this.w, this.h).blit(this, 0, 0, { flip: true }); }
  /** Lossless 90° rotation (dir 1 = clockwise, -1 = counter-clockwise). Square canvases only. */
  rot90(dir = 1) {
    const o = new Cv(this.h, this.w);
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const c = this.get(x, y);
        if (c[3]) dir > 0 ? o.px(this.h - 1 - y, x, c) : o.px(y, this.w - 1 - x, c);
      }
    return o;
  }
  outline(c) {
    const add = [];
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++)
        if (!this.a(x, y) && (this.a(x - 1, y) > 180 || this.a(x + 1, y) > 180 || this.a(x, y - 1) > 180 || this.a(x, y + 1) > 180)) add.push([x, y]);
    for (const [x, y] of add) this.px(x, y, c);
    return this;
  }
  bounds() {
    let x0 = this.w, y0 = this.h, x1 = -1, y1 = -1;
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++)
        if (this.a(x, y)) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }
}

/**
 * Paint one "part": draw a flat mask with fn, then apply directional light (from upper-left),
 * a selective outline, and composite onto dst. This keeps lighting consistent even when mirrored.
 */
export function part(dst, rmp, fn, { outline = true, depth = 2, grain = 0, seed = 1, flip = false } = {}) {
  let m = new Cv(dst.w, dst.h);
  fn(m, [255, 255, 255, 255]);
  if (flip) m = m.flipped();
  const out = new Cv(dst.w, dst.h);
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; x++) {
      if (!m.a(x, y)) continue;
      let c = rmp[2];
      let shade = false;
      for (let k = 1; k <= depth; k++) if (!m.a(x + k, y) || !m.a(x, y + k)) shade = true;
      if (shade) c = rmp[1];
      else if (!m.a(x - 1, y) || !m.a(x, y - 1)) c = rmp[3];
      if (grain) {
        const r = hash(x, y, seed);
        if (r < grain) c = rmp[1];
        else if (r > 1 - grain / 2) c = rmp[3];
      }
      out.px(x, y, c);
    }
  if (outline) out.outline(rmp[0]);
  dst.blit(out, 0, 0);
  return dst;
}

// ---------- PNG ----------
const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
const crc = (buf) => {
  let c = -1;
  for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const sum = Buffer.alloc(4);
  sum.writeUInt32BE(crc(body));
  return Buffer.concat([len, body, sum]);
};
export function encodePNG(cv) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(cv.w, 0);
  ihdr.writeUInt32BE(cv.h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((cv.w * 4 + 1) * cv.h);
  for (let y = 0; y < cv.h; y++) Buffer.from(cv.d.buffer, y * cv.w * 4, cv.w * 4).copy(raw, y * (cv.w * 4 + 1) + 1);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
export function write(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data instanceof Cv ? encodePNG(data) : data);
}

/** Scaled contact sheet on a checker/solid background for visual QA. */
export function contact(cells, cols, scale, bg = [74, 92, 78, 255]) {
  const cw = Math.max(...cells.map((c) => c.w)), ch = Math.max(...cells.map((c) => c.h));
  const out = new Cv(cols * cw * scale, Math.ceil(cells.length / cols) * ch * scale);
  out.rect(0, 0, out.w, out.h, bg);
  cells.forEach((c, i) => {
    const ox = (i % cols) * cw * scale + Math.floor((cw - c.w) / 2) * scale;
    const oy = Math.floor(i / cols) * ch * scale + (ch - c.h) * scale;
    for (let y = 0; y < c.h; y++)
      for (let x = 0; x < c.w; x++) if (c.a(x, y)) out.rect(ox + x * scale, oy + y * scale, scale, scale, c.get(x, y));
  });
  return out;
}
