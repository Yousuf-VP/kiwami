// Trees (two layers), vegetation, rocks, resource nodes, structures and buildings.
import { Cv, hex, ramp, part, rng, hash, alpha, mix } from "./lib.mjs";

const WOOD = "#8a5f3c", STONE = "#8d9096", DARKWOOD = "#5e4230";

/** Every prop: { cv, anchor:{x,y}, collision?:{x,y,w,h} (relative to anchor), interact?:{x,y}, layer? } */
const prop = (cv, { anchor, collision = null, interact = null, ...rest } = {}) => ({
  cv,
  anchor: anchor || { x: Math.floor(cv.w / 2), y: cv.h - 2 },
  collision,
  interact,
  ...rest,
});
const box = (w, h) => ({ x: -Math.floor(w / 2), y: -h, w, h });

const shadow = (c, cx, cy, rx, ry) => c.ellipse(cx, cy, rx, ry, [18, 14, 36, 70]);

// ---------- foliage helpers ----------
function leafBlob(c, x, y, r, rmp, seed) {
  part(c, rmp, (m, col) => {
    m.ellipse(x, y, r, r * 0.82, col);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + seed;
      m.ellipse(x + Math.cos(a) * r * 0.85, y + Math.sin(a) * r * 0.68, r * 0.28, r * 0.25, col);
    }
  }, { depth: 3, outline: false });
  const rr = rng(seed * 991 + 3);
  for (let i = 0; i < r * r * 0.28; i++) {
    const a = rr() * Math.PI * 2, d = Math.sqrt(rr()) * r * 0.85;
    const px = Math.round(x + Math.cos(a) * d), py = Math.round(y + Math.sin(a) * d * 0.8);
    const lit = Math.cos(a) * d + Math.sin(a) * d < -r * 0.15;
    const col = lit ? rmp[3] : rmp[1];
    if (c.a(px, py)) { c.px(px, py, col); c.px(px + 1, py, col); c.px(px + 1, py - 1, lit ? rmp[3] : rmp[2]); }
  }
}

function canopy(c, cx, cy, rx, ry, colorHex, seed, extra = {}) {
  const r = rng(seed);
  const base = ramp(colorHex);
  const darker = base.map((k) => mix(k, hex("#1b1a48"), 0.24));
  const lighter = base.map((k, i) => (i ? mix(k, hex("#f4f0a0"), 0.14) : k));
  const blobs = [];
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    blobs.push([cx + Math.cos(a) * rx * 0.68, cy + Math.sin(a) * ry * 0.62, rx * 0.32 + r() * 3]);
  }
  for (let i = 0; i < 9; i++) blobs.push([cx + (r() - 0.5) * rx, cy + (r() - 0.6) * ry, rx * 0.3 + r() * 3]);
  blobs.sort((a, b) => b[1] - a[1]);
  c.ellipse(cx, cy, rx * 0.75, ry * 0.7, darker[2]);
  // bottom (shadowed) first, top (lit) last
  blobs.forEach(([x, y, br], i) => leafBlob(c, x, y, br, y > cy + ry * 0.2 ? darker : y < cy - ry * 0.2 ? lighter : base, seed + i));
  if (extra.fruit)
    for (let i = 0; i < 14; i++) {
      const x = Math.round(cx + (r() - 0.5) * rx * 1.5), y = Math.round(cy + (r() - 0.5) * ry * 1.4);
      if (c.a(x, y)) c.rect(x, y, 2, 2, hex(extra.fruit)).px(x, y, hex("#ffffff", 140));
    }
  c.outline(base[0]);
}

function trunk(c, cx, base, top, w, colorHex, { lean = 0, branches = true, birch = false } = {}) {
  const rm = ramp(colorHex);
  shadow(c, cx + 3, base, w * 1.9, 5);
  part(c, rm, (m, col) => {
    m.poly([[cx - w / 2 + lean, top], [cx + w / 2 + lean, top], [cx + w * 0.55, base - 8], [cx + w * 1.1, base + 1], [cx + 2, base - 2], [cx - 1, base + 2], [cx - 3, base - 2], [cx - w * 1.1, base + 1], [cx - w * 0.55, base - 8]], col);
    if (branches) {
      m.line(cx + lean, top + 14, cx - w * 1.6 + lean, top - 2, col, 4);
      m.line(cx + lean, top + 8, cx + w * 1.6 + lean, top - 6, col, 3);
    }
  }, { depth: 3 });
  for (let y = top; y < base - 3; y++)
    for (let x = cx - w; x <= cx + w + lean; x++) {
      if (!c.a(Math.round(x), y) || c.get(Math.round(x), y)[3] < 255) continue;
      if (birch) { if (hash(x >> 2, y, 4) > 0.86 && hash(y, 1) > 0.5) c.px(x, y, hex("#3d3440")); }
      else if (hash(Math.round(x), y >> 2, 3) > 0.8) c.px(x, y, rm[1]);
      else if (hash(Math.round(x), y >> 2, 8) > 0.93) c.px(x, y, rm[3]);
    }
}

export const TREE_W = 96, TREE_H = 128, TREE_ANCHOR = { x: 48, y: 120 };
const tree = (trunkCv, canopyCv, w = 12) => ({
  layers: { trunk: trunkCv, canopy: canopyCv },
  anchor: TREE_ANCHOR,
  collision: box(w + 4, 10),
  interact: { x: 0, y: 6 },
});
const blank = () => new Cv(TREE_W, TREE_H);

function broadleaf(color, bark, seed, o = {}) {
  const t = blank(), k = blank();
  trunk(t, 48, 120, 66, o.w || 12, bark, { birch: o.birch });
  canopy(k, 48, o.cy || 48, o.rx || 38, o.ry || 32, color, seed, o);
  return tree(t, k, o.w || 12);
}

function pine(color, seed, snow) {
  const t = blank(), k = blank();
  trunk(t, 48, 120, 84, 10, "#6a4a36", { branches: false });
  const rm = ramp(color), r = rng(seed);
  const tiers = 5;
  for (let i = 0; i < tiers; i++) {
    const bottom = 102 - i * 17, half = 37 - i * 6, topY = bottom - 28 + (i === tiers - 1 ? -2 : 0);
    const pts = [[48, topY], [48 + half * 0.55, bottom - 9]];
    for (let j = 0; j <= 8; j++) {
      const x = 48 + half - (j * half * 2) / 8;
      pts.push([x, bottom + (j % 2 ? -5 : 0) + r.int(-1, 2)]);
    }
    pts.push([48 - half * 0.55, bottom - 9]);
    part(k, rm, (m, col) => m.poly(pts, col), { depth: 4, grain: 0.14, seed: seed + i });
    if (snow) {
      const s = ramp("#e4eef8");
      part(k, [s[0], s[1], s[2], hex("#ffffff")], (m, col) => {
        m.poly([[48, topY], [48 + half * 0.45, bottom - 13], [48 + half * 0.2, bottom - 11], [48 + 2, bottom - 14], [48 - half * 0.22, bottom - 9], [48 - half * 0.5, bottom - 11]], col);
        m.ellipse(48 - half * 0.72, bottom - 3, 4, 2, col);
        m.ellipse(48 + half * 0.6, bottom - 4, 3, 1.6, col);
      }, { outline: false, depth: 2 });
    }
  }
  return tree(t, k, 10);
}

function palm(seed, lean) {
  const t = blank(), k = blank();
  shadow(t, 54, 120, 20, 5);
  const bark = ramp("#a8774a");
  for (let i = 0; i < 15; i++) {
    const u = i / 14, x = 48 + lean * u * u, y = 117 - u * 70, w = 11 - u * 4;
    part(t, bark, (m, col) => m.poly([[x - w / 2 - 1, y - 5], [x + w / 2 + 1, y - 5], [x + w / 2 - 1, y + 3], [x - w / 2 + 1, y + 3]], col), { depth: 2 });
  }
  const tx = 48 + lean, ty = 44, rm = ramp("#3f8f52"), r = rng(seed);
  const fronds = [[-38, 10], [-34, -12], [-12, -26], [16, -25], [36, -10], [38, 14], [-20, 22], [22, 24]];
  fronds.forEach(([dx, dy], i) => {
    part(k, i > 5 ? ramp("#347547") : rm, (m, col) => {
      for (let u = 0; u <= 1; u += 0.025) {
        const x = tx + dx * u, y = ty + dy * u * u - Math.sin(u * Math.PI) * 10;
        const s = Math.sin(Math.min(1, u * 1.2) * Math.PI) * 6 + 1;
        m.line(x, y, x - dx * 0.07, y + s + (Math.round(u * 40) % 2) * 2, col, 2);
        m.line(x, y, x - dx * 0.07, y - s * 0.4, col, 2);
      }
    }, { depth: 2 });
    for (let u = 0.1; u < 0.95; u += 0.03) k.px(tx + dx * u, ty + dy * u * u - Math.sin(u * Math.PI) * 10, rm[3]);
  });
  for (let i = 0; i < 3; i++) part(k, ramp("#8a5a30"), (m, col) => m.ellipse(tx - 6 + i * 6, ty + 5 + r.int(0, 3), 3.5, 3.5, col));
  return tree(t, k, 10);
}

function willow(color, seed) {
  const t = blank(), k = blank();
  trunk(t, 48, 120, 58, 15, "#57473c", { lean: 5 });
  canopy(k, 52, 42, 34, 24, color, seed);
  const rm = ramp(color), r = rng(seed + 5);
  for (let i = 0; i < 34; i++) {
    const x = 18 + i * 2 + r.int(-1, 1), y0 = 44 + Math.abs(i - 17) * 0.3 + r.int(-4, 8), len = 16 + r.int(0, 28);
    for (let y = 0; y < len; y++) {
      const sx = x + Math.round(Math.sin(y / 7 + i) * 1.4);
      k.px(sx, y0 + y, i % 3 === 0 ? rm[3] : i % 3 === 1 ? rm[2] : rm[1]);
      if (y % 4 === 0) k.px(sx + 1, y0 + y, rm[1]);
    }
  }
  return tree(t, k, 15);
}

function deadTree(bark, seed, extra) {
  const t = blank(), k = blank();
  trunk(t, 48, 120, 72, 11, bark, { branches: false });
  const r = rng(seed), rm = ramp(bark);
  const limbs = [], tips = [];
  const branch = (x, y, a, len, w, depth) => {
    const x1 = x + Math.cos(a) * len, y1 = y - Math.sin(a) * len;
    limbs.push([x, y, x1, y1, w]);
    if (depth > 0) {
      branch(x1, y1, a + 0.5 + r() * 0.4, len * 0.68, Math.max(2, w - 2), depth - 1);
      branch(x1, y1, a - 0.4 - r() * 0.4, len * 0.72, Math.max(2, w - 2), depth - 1);
    } else if (extra) tips.push([x1, y1]);
  };
  branch(48, 76, 1.75, 24, 8, 2);
  branch(48, 90, 2.6, 18, 5, 1);
  branch(48, 84, 0.55, 20, 5, 1);
  part(k, rm, (m, col) => {
    for (const [x0, y0, x1, y1, w] of limbs)
      for (let u = 0; u <= 1; u += 0.03) { const rad = (w / 2) * (1 - u * 0.3); m.ellipse(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, rad, rad, col); }
  }, { depth: 2, grain: 0.08 });
  for (const [x, y] of tips) k.ellipse(x, y + 3, 1.5, 4, hex(extra));
  return tree(t, k, 11);
}

function giantShroom(capHex, seed) {
  const t = blank(), k = blank();
  shadow(t, 51, 120, 22, 5);
  part(t, ramp("#d8c9ae"), (m, col) => m.poly([[42, 62], [55, 62], [53, 98], [60, 120], [37, 120], [44, 98]], col), { depth: 4, grain: 0.05 });
  part(t, ramp("#bba98e"), (m, col) => m.ellipse(48.5, 86, 11, 3.5, col));
  const rm = ramp(capHex), r = rng(seed);
  part(k, ramp("#8d7a86"), (m, col) => m.ellipse(48, 66, 36, 8, col));
  for (let x = 16; x < 80; x += 4) k.line(x, 66, 48 + (x - 48) * 0.3, 71, hex("#6d5a70"));
  part(k, rm, (m, col) => {
    for (let y = 30; y <= 66; y++) {
      const u = (66 - y) / 36, w = 40 * Math.sqrt(Math.max(0, 1 - u * u));
      m.rect(Math.round(48 - w), y, Math.round(w * 2), 1, col);
    }
  }, { depth: 6, grain: 0.04 });
  for (let i = 0; i < 12; i++) {
    const x = 20 + r() * 56, y = 36 + r() * 24, s = 1.5 + r() * 3;
    if (k.a(Math.round(x - s), Math.round(y)) && k.a(Math.round(x + s), Math.round(y))) k.ellipse(x, y, s, s * 0.65, hex("#f0e8d0"));
  }
  return tree(t, k, 16);
}

export const TREES = {
  greenwood: {
    "tree-oak": () => broadleaf("#4b8a3c", WOOD, 3, { w: 14 }),
    "tree-birch": () => broadleaf("#82ab45", "#d9d6cc", 9, { w: 9, birch: true, rx: 29, ry: 31 }),
    "tree-pine": () => pine("#2f6e4a", 4),
    "tree-apple": () => broadleaf("#3f8448", WOOD, 17, { rx: 35, ry: 29, cy: 52, fruit: "#d94448" }),
    "tree-autumn": () => broadleaf("#c9822f", DARKWOOD, 23, { rx: 34, ry: 30, cy: 50 }),
  },
  frostpeak: {
    "tree-snowpine": () => pine("#2e5f62", 5, true),
    "tree-snowpine-blue": () => pine("#3b5f80", 12, true),
    "tree-frostpine": () => pine("#5c8f98", 31, true),
    "tree-frozen": () => deadTree("#7c8294", 6, "#cfeeff"),
  },
  "sunken-sands": {
    "tree-palm": () => palm(2, 12),
    "tree-palm-bent": () => palm(8, -16),
    "tree-acacia": () => broadleaf("#8c9a44", "#8f6038", 41, { rx: 42, ry: 19, cy: 50, w: 10 }),
    "tree-scorched": () => deadTree("#8b6a4c", 13),
  },
  "hollow-marsh": {
    "tree-willow": () => willow("#66803c", 7),
    "tree-twisted": () => deadTree("#55484c", 21, "#7f9a52"),
    "tree-giant-mushroom": () => giantShroom("#a4495c", 3),
    "tree-glowcap": () => giantShroom("#3f8f8c", 11),
  },
  "forgotten-kingdom": {
    "tree-ancient-oak": () => broadleaf("#5d7a44", "#6f5848", 51, { w: 18, rx: 42, ry: 32 }),
    "tree-blossom": () => broadleaf("#c9789c", "#6a4a48", 33, { rx: 34, ry: 28, cy: 50 }),
    "tree-cypress": () => pine("#3d5c46", 44),
    "tree-withered": () => deadTree("#66586a", 37),
  },
};

// ---------- rocks, plants ----------
function rock(w, h, colorHex, seed, cap) {
  const c = new Cv(w + 8, h + 8), r = rng(seed), rm = ramp(colorHex);
  const cx = c.w / 2, base = h + 4;
  shadow(c, cx + 2, base, w * 0.55, Math.max(3, h * 0.18));
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI + (i / 8) * Math.PI;
    pts.push([cx + Math.cos(a) * (w / 2) * (0.85 + r() * 0.18), base - 3 + Math.sin(a) * (h - 3) * (0.8 + r() * 0.2)]);
  }
  pts.push([cx + w * 0.4, base], [cx - w * 0.4, base]);
  part(c, rm, (m, col) => m.poly(pts, col), { depth: 3, grain: 0.07, seed });
  // facets: lit upper-left plane + shadow crack
  const facet = new Cv(c.w, c.h);
  facet.poly([pts[1], pts[3], [cx - w * 0.05, base - h * 0.45], [cx - w * 0.3, base - h * 0.25]], rm[3]);
  facet.poly([pts[6], pts[8], [cx + w * 0.3, base - 1], [cx + w * 0.08, base - h * 0.4]], rm[1]);
  for (let i = 0; i < facet.d.length; i += 4) if (facet.d[i + 3] && c.d[i + 3] === 255) c.d.set(facet.d.slice(i, i + 4), i);
  c.line(cx - w * 0.05, base - h * 0.45, cx + w * 0.12, base - h * 0.15, rm[0]);
  if (cap)
    for (let x = 0; x < c.w; x++) {
      let n = 0;
      for (let y = 0; y < c.h && n < 3 + Math.round(hash(x >> 1, seed) * 3); y++)
        if (c.a(x, y) === 255) { c.px(x, y + (n ? 0 : 1), hex(cap)); if (!n) c.px(x, y + 1, mix(hex(cap), hex("#ffffff"), 0.25)); n++; }
    }
  return prop(c, { anchor: { x: cx, y: base }, collision: w > 14 ? box(w - 4, Math.round(h * 0.45)) : null });
}

function bush(colorHex, seed, fruit) {
  const c = new Cv(44, 36);
  shadow(c, 23, 31, 18, 4);
  const k = new Cv(44, 36), rm = ramp(colorHex);
  [[13, 24, 9], [31, 24, 9], [22, 26, 9], [17, 16, 9], [28, 17, 9], [22, 12, 8]].forEach(([x, y, r], i) => leafBlob(k, x, y, r, rm, seed + i));
  k.outline(rm[0]);
  if (fruit) {
    const r = rng(seed);
    for (let i = 0; i < 11; i++) {
      const x = r.int(8, 34), y = r.int(9, 27);
      if (k.a(x, y)) k.rect(x, y, 3, 3, hex(fruit)).px(x, y, hex("#ffffff", 170)).px(x + 2, y + 2, hex("#241030", 140));
    }
  }
  c.blit(k, 0, 0);
  return prop(c, { anchor: { x: 22, y: 32 }, collision: box(24, 8), interact: fruit ? { x: 0, y: 4 } : null });
}

function flower(petal, seed, n = 5) {
  const c = new Cv(24, 22), r = rng(seed), p = hex(petal);
  for (let i = 0; i < n; i++) {
    const x = 4 + r.int(0, 15), y = 4 + r.int(0, 8);
    c.line(x, y + 2, x + r.int(-1, 1), 19, hex("#3f7036"));
    c.px(x + 1, y + 6 + r.int(0, 3), hex("#68a84c")).px(x + 2, y + 5 + r.int(0, 3), hex("#68a84c"));
    c.rect(x - 1, y - 1, 3, 3, p).px(x - 2, y, p).px(x + 2, y, p).px(x, y - 2, mix(p, hex("#ffffff"), 0.4)).px(x, y + 2, mix(p, hex("#30205a"), 0.3)).px(x, y, hex("#f5b83c"));
  }
  return prop(c, { anchor: { x: 12, y: 20 } });
}

/** 4-frame swaying grass/reed strip */
function tuft(colorHex, h, seed, head) {
  const W = 28, c = new Cv(W * 4, h + 6), rm = ramp(colorHex);
  for (let f = 0; f < 4; f++) {
    const r = rng(seed), sway = [0, 1, 0, -1][f];
    for (let i = 0; i < 13; i++) {
      const x = 6 + i + r.int(-1, 2), hh = h * (0.5 + r() * 0.5), lean = (i - 6) * 0.7 + r.int(-1, 1);
      for (let y = 0; y < hh; y++) {
        const u = y / hh;
        c.px(f * W + x + Math.round(lean * u * u + sway * u * u * 2), h + 3 - y, u > 0.7 ? rm[3] : u > 0.3 ? rm[2] : rm[1]);
      }
      if (head && i % 3 === 0) c.rect(f * W + x + Math.round(lean + sway * 2) - 1, h + 3 - Math.round(hh), 3, 7, hex(head));
    }
  }
  return prop(c, { anchor: { x: W / 2, y: h + 4 }, frameWidth: W, frameHeight: h + 6, frames: 4, fps: 4 });
}

function shrooms(cap, seed) {
  const c = new Cv(28, 24), r = rng(seed);
  shadow(c, 15, 20, 11, 3);
  [[8, 14, 5], [19, 10, 7], [15, 18, 3.5]].forEach(([x, y, s]) => {
    part(c, ramp("#e2d3b8"), (m, col) => m.rect(x - 2, y, 4, Math.round(21 - y), col));
    part(c, ramp(cap), (m, col) => { for (let j = 0; j <= s * 0.8; j++) { const w = s * Math.sqrt(1 - (j / (s * 0.9)) ** 2); m.rect(Math.round(x - w), y - j + 1, Math.round(w * 2), 1, col); } });
    c.px(x - 2, y - Math.round(s / 2) + r.int(0, 1), hex("#fff6dd")).px(x + 1, y - 1, hex("#fff6dd"));
  });
  return prop(c, { anchor: { x: 14, y: 21 }, interact: { x: 0, y: 3 } });
}

function logProp(bark, moss) {
  const c = new Cv(52, 26);
  shadow(c, 27, 21, 24, 4);
  part(c, ramp(bark), (m, col) => m.poly([[7, 8], [42, 8], [46, 12], [46, 18], [42, 21], [7, 21]], col), { depth: 3, grain: 0.12 });
  part(c, ramp("#d3a870"), (m, col) => m.ellipse(8.5, 14.5, 5, 6.8, col));
  c.ellipse(8.5, 14.5, 3, 4.2, hex("#a9764a")).ellipse(8.5, 14.5, 1.3, 2, hex("#d3a870"));
  if (moss) for (let x = 16; x < 40; x++) if (hash(x >> 2, 3) > 0.35) c.rect(x, 7, 1, 2 + Math.round(hash(x, 1) * 2), hex(moss));
  return prop(c, { anchor: { x: 26, y: 22 }, collision: box(40, 10), interact: { x: 0, y: 4 } });
}

function stump(bark) {
  const c = new Cv(32, 28);
  shadow(c, 18, 23, 14, 4);
  part(c, ramp(bark), (m, col) => m.poly([[8, 10], [24, 10], [24, 19], [29, 24], [20, 22], [16, 25], [12, 22], [3, 24], [8, 19]], col), { depth: 3, grain: 0.1 });
  part(c, ramp("#d3a870"), (m, col) => m.ellipse(16, 10, 8, 4.5, col));
  c.ellipse(16, 10, 5, 2.6, hex("#a9764a")).ellipse(16, 10, 2.5, 1.2, hex("#d3a870"));
  return prop(c, { anchor: { x: 16, y: 23 }, collision: box(18, 8) });
}

function cactus(seed, two) {
  const c = new Cv(40, 56), rm = ramp("#4f8c50");
  shadow(c, 23, 51, 13, 4);
  const cap = (m, col, x0, y0, x1, y1, w) => { m.line(x0, y0, x1, y1, col, w); m.ellipse(x1, y1, w / 2, w / 2, col); };
  part(c, rm, (m, col) => cap(m, col, 20, 46, 20, 10, 10), { depth: 4 });
  part(c, rm, (m, col) => { m.line(18, 32, 9, 32, col, 6); cap(m, col, 9, 32, 9, 20, 6); }, { depth: 2 });
  if (two) part(c, rm, (m, col) => { m.line(22, 26, 31, 26, col, 6); cap(m, col, 31, 26, 31, 14, 6); }, { depth: 2 });
  for (let y = 8; y < 48; y += 4) { c.px(17, y, rm[3]); c.px(22, y + 2, hex("#f0e6b0")); }
  c.rect(19, 4, 4, 3, hex("#e8637a")).px(20, 3, hex("#ffc0cc"));
  return prop(c, { anchor: { x: 20, y: 52 }, collision: box(12, 8) });
}

function crystalCluster(colorHex, seed, big = true) {
  const c = new Cv(40, 40), rm = ramp(colorHex);
  shadow(c, 21, 35, 16, 4);
  const shards = [[12, 33, 7, 16, -3], [28, 34, 7, 14, 4], [20, 34, 10, big ? 28 : 18, 0], [16, 36, 5, 9, -2], [26, 36, 5, 8, 2]];
  for (const [x, y, w, h, l] of shards) {
    part(c, rm, (m, col) => m.poly([[x - w / 2, y], [x - w / 2 + l, y - h * 0.7], [x + l * 1.3, y - h], [x + w / 2 + l, y - h * 0.7], [x + w / 2, y]], col), { depth: 2 });
    c.line(x + l * 1.2, y - h + 3, x, y - 3, rm[3]);
    c.px(x + l, y - h + 4, hex("#ffffff"));
  }
  return prop(c, { anchor: { x: 20, y: 36 }, collision: box(24, 9), interact: { x: 0, y: 4 } });
}

function oreNode(ore, stone, seed) {
  const p = rock(30, 24, stone, seed);
  const r = rng(seed + 2), o = ramp(ore);
  for (let i = 0; i < 8; i++) {
    const x = r.int(9, 27), y = r.int(9, 23);
    if (p.cv.a(x, y) === 255 && p.cv.a(x + 4, y + 3) === 255) p.cv.poly([[x, y + 2], [x + 2, y], [x + 4, y + 2], [x + 2, y + 4]], o[2]).px(x + 1, y + 1, o[3]).px(x + 2, y + 1, hex("#ffffff")).px(x + 3, y + 3, o[1]);
  }
  p.interact = { x: 0, y: 4 };
  return p;
}

function rubble(stone, seed) {
  const c = new Cv(40, 22), r = rng(seed), rm = ramp(stone);
  shadow(c, 21, 17, 17, 3);
  for (let i = 0; i < 9; i++) {
    const x = 7 + r.int(0, 26), y = 10 + r.int(0, 7), s = 2 + r() * 3;
    part(c, rm, (m, col) => m.poly([[x - s, y + 1], [x - s / 2, y - s], [x + s, y - s / 2], [x + s * 0.7, y + 2]], col), { depth: 1 });
  }
  return prop(c, { anchor: { x: 20, y: 19 } });
}

function lily(seed, flowerHex) {
  const c = new Cv(30, 20);
  part(c, ramp("#4f8f4a"), (m, col) => { m.ellipse(10, 11, 8, 4.5, col); m.ellipse(22, 7, 5, 3, col); });
  c.line(10, 11, 17, 9, hex("#2a5a40"));
  if (flowerHex) c.rect(9, 7, 4, 3, hex(flowerHex)).px(10, 6, hex("#ffffff")).px(11, 8, hex("#f5b83c"));
  return prop(c, { anchor: { x: 15, y: 11 } });
}

function bones() {
  const c = new Cv(44, 28), b = ramp("#e4dcc4");
  shadow(c, 23, 22, 18, 3);
  for (let i = 0; i < 4; i++) part(c, b, (m, col) => { for (let a = 0; a <= Math.PI; a += 0.08) m.rect(Math.round(16 + i * 7 + Math.cos(a) * 3), Math.round(21 - Math.sin(a) * (12 - i * 1.5)), 2, 2, col); }, { depth: 1 });
  part(c, b, (m, col) => { m.ellipse(9, 17, 6, 5, col); m.rect(5, 19, 6, 4, col); });
  c.rect(6, 16, 2, 2, hex("#3a2c3c")).rect(10, 16, 2, 2, hex("#3a2c3c"));
  return prop(c, { anchor: { x: 22, y: 23 } });
}

function column(broken, seed) {
  const h = broken ? 34 : 60, c = new Cv(32, h + 8), st = ramp("#c8b490");
  shadow(c, 19, h + 3, 14, 4);
  part(c, st, (m, col) => m.poly(broken ? [[9, 12], [13, 6], [17, 10], [22, 3], [23, h], [9, h]] : [[10, 10], [22, 10], [23, h], [9, h]], col), { depth: 3, grain: 0.08 });
  for (const x of [13, 17]) c.line(x, 14, x, h - 4, st[1]).line(x + 1, 14, x + 1, h - 4, st[3]);
  part(c, st, (m, col) => m.rect(6, h - 2, 20, 6, col));
  if (!broken) part(c, st, (m, col) => { m.rect(6, 3, 20, 4, col); m.rect(8, 7, 16, 4, col); });
  return prop(c, { anchor: { x: 16, y: h + 3 }, collision: box(18, 9) });
}

function statue() {
  const c = new Cv(40, 64), st = ramp("#9a97a6");
  shadow(c, 23, 59, 17, 4);
  part(c, st, (m, col) => m.rect(8, 46, 24, 13, col), { depth: 3, grain: 0.1 });
  part(c, st, (m, col) => m.rect(6, 43, 28, 4, col));
  part(c, st, (m, col) => m.poly([[15, 22], [25, 22], [29, 43], [11, 43]], col), { depth: 3, grain: 0.08 });
  part(c, st, (m, col) => m.ellipse(20, 16, 6, 7, col), { depth: 3 });
  part(c, st, (m, col) => { m.rect(19, 8, 2, 36, col); m.rect(15, 26, 10, 3, col); });
  c.rect(17, 16, 2, 2, st[0]).rect(21, 16, 2, 2, st[0]);
  for (let x = 8; x < 32; x++) if (hash(x >> 1, 9) > 0.5) c.rect(x, 46, 1, 2 + Math.round(hash(x, 2) * 4), hex("#617a48"));
  return prop(c, { anchor: { x: 20, y: 59 }, collision: box(24, 12), interact: { x: 0, y: 5 } });
}

// ---------- structures ----------
function fence(kind, wood = WOOD) {
  const c = new Cv(32, 32), rm = ramp(wood);
  const post = (x, y) => part(c, rm, (m, col) => m.poly([[x, y + 3], [x + 3, y], [x + 6, y + 3], [x + 6, y + 18], [x, y + 18]], col), { depth: 2 });
  if (kind === "h") {
    shadow(c, 16, 28, 16, 2);
    part(c, rm, (m, col) => { m.rect(0, 15, 32, 3, col); m.rect(0, 22, 32, 3, col); }, { depth: 1, outline: false });
    c.rect(0, 14, 32, 1, rm[0]).rect(0, 18, 32, 1, rm[0]).rect(0, 21, 32, 1, rm[0]).rect(0, 25, 32, 1, rm[0]);
    post(5, 10); post(21, 10);
  } else if (kind === "v") {
    part(c, rm, (m, col) => m.rect(14, 0, 4, 32, col), { depth: 1 });
    post(13, 6); 
  } else post(13, 10);
  return prop(c, { anchor: { x: 16, y: 28 }, collision: kind === "h" ? box(32, 8) : kind === "v" ? { x: -3, y: -28, w: 6, h: 32 } : box(8, 8) });
}

function bricks(c, x0, y0, w, h, colorHex, bw = 10, bh = 6, seed = 1) {
  const rm = ramp(colorHex);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const row = Math.floor(y / bh), ox = x + (row % 2) * Math.floor(bw / 2);
      let col = rm[2];
      if (y % bh === bh - 1 || ox % bw === bw - 1) col = rm[1];
      else if (y % bh === 0) col = rm[3];
      else if (hash(Math.floor(ox / bw), row, seed) > 0.72) col = mix(rm[2], rm[1], 0.45);
      c.px(x0 + x, y0 + y, col);
    }
}

function wall(kind, colorHex, broken) {
  const c = new Cv(32, 48), rm = ramp(colorHex);
  const front = (top) => {
    bricks(c, 0, top + 8, 32, 44 - top - 8, colorHex);
    c.rect(0, top, 32, 8, rm[3]).rect(0, top + 7, 32, 1, rm[1]);
    for (let x = 0; x < 32; x += 8) c.rect(x, top, 1, 7, rm[2]);
    c.rect(0, top - 1, 32, 1, rm[0]).rect(0, 44, 32, 1, rm[0]);
  };
  if (kind === "h") {
    front(14);
    if (broken) {
      for (let x = 0; x < 32; x++) {
        const cut = 13 + Math.round(Math.max(0, Math.sin((x / 32) * Math.PI)) * 14 + hash(x >> 2, 4) * 4);
        for (let y = 0; y < cut; y++) c.clear(x, y);
        c.px(x, cut, rm[3]).px(x, cut - 1, rm[0]);
      }
    }
  } else {
    c.rect(9, 0, 14, 40, rm[3]);
    for (let y = 0; y < 40; y += 8) { c.rect(9, y + 7, 14, 1, rm[1]); c.rect(9 + ((y / 8) % 2 ? 9 : 5), y, 1, 7, rm[2]); }
    bricks(c, 9, 40, 14, 4, colorHex, 8, 6);
    c.rect(8, 0, 1, 44, rm[0]).rect(23, 0, 1, 44, rm[0]).rect(21, 0, 2, 40, rm[2]);
  }
  return prop(c, { anchor: { x: 16, y: 44 }, collision: kind === "h" ? box(32, 12) : { x: -7, y: -44, w: 14, h: 44 } });
}

function gate(open) {
  const c = new Cv(64, 56), rm = ramp(WOOD), st = ramp(STONE);
  shadow(c, 33, 50, 31, 3);
  for (const x of [0, 52]) {
    bricks(c, x + 1, 12, 10, 39, STONE, 7, 6, x);
    part(c, st, (m, col) => m.rect(x, 7, 12, 6, col));
  }
  if (open) {
    for (const x of [12, 46]) part(c, rm, (m, col) => m.poly([[x, 16], [x + 6, 22], [x + 6, 54], [x, 48]], col), { depth: 2, grain: 0.1 });
  } else {
    part(c, rm, (m, col) => m.poly([[12, 20], [32, 14], [52, 20], [52, 50], [12, 50]], col), { depth: 2 });
    for (let x = 16; x < 52; x += 5) c.line(x, 20, x, 49, rm[1]);
    for (const y of [24, 42]) c.rect(12, y, 40, 3, hex("#4a4656")).rect(12, y, 40, 1, hex("#8c889c"));
    c.rect(29, 33, 6, 5, hex("#d9a83c")).px(31, 35, hex("#4a3010"));
  }
  return prop(c, { anchor: { x: 32, y: 50 }, collision: open ? null : box(64, 12), interact: { x: 0, y: 6 }, state: open ? "open" : "closed" });
}

/** Bridges are seamless along their running axis. */
function bridge(axis) {
  const c = new Cv(32, 32), rm = ramp("#9a7148");
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 32; x++) {
      const along = axis === "h" ? x : y, across = axis === "h" ? y : x;
      if (across < 3 || across > 28) continue;
      let col = rm[2];
      if (along % 8 === 7) col = rm[0];
      else if (along % 8 === 0) col = rm[3];
      else if (hash(along >> 3, across >> 2, 7) > 0.8) col = rm[1];
      if (across < 7 || across > 24) col = across === 3 || across === 25 ? ramp(DARKWOOD)[3] : across === 6 || across === 28 ? ramp(DARKWOOD)[0] : ramp(DARKWOOD)[2];
      if ((across === 5 || across === 26) && along % 16 === 4) col = hex("#c9c6d0");
      c.px(x, y, col);
    }
  return prop(c, { anchor: { x: 16, y: 16 }, layer: "ground", walkable: true });
}

function campfire() {
  const c = new Cv(40, 28), st = ramp("#8a8590");
  shadow(c, 20, 18, 19, 8);
  c.ellipse(20, 17, 14, 6, hex("#2c2028"));
  for (let i = 0; i < 6; i++) { const a = Math.PI + (i + 0.5) * (Math.PI / 6); part(c, st, (m, col) => m.ellipse(20 + Math.cos(a) * 15, 17 + Math.sin(a) * 7, 4, 3, col), { depth: 1 }); }
  part(c, ramp(DARKWOOD), (m, col) => m.line(10, 20, 28, 13, col, 4));
  part(c, ramp(WOOD), (m, col) => m.line(12, 13, 29, 20, col, 4));
  for (let i = 0; i < 7; i++) { const a = (i + 0.5) * (Math.PI / 7); part(c, st, (m, col) => m.ellipse(20 + Math.cos(a) * 15, 18 + Math.sin(a) * 7, 4, 3, col), { depth: 1 }); }
  c.px(17, 17, hex("#ff9a3c")).px(21, 18, hex("#ffd166")).px(23, 15, hex("#ff6a2a"));
  return prop(c, { anchor: { x: 20, y: 18 }, collision: { x: -15, y: -7, w: 30, h: 14 }, interact: { x: 0, y: 12 }, fireAnchor: { x: 0, y: 0 } });
}

function chest(open) {
  const c = new Cv(32, 32), w = ramp("#8d5b34"), g = ramp("#d0a23c");
  shadow(c, 18, 27, 15, 4);
  part(c, w, (m, col) => m.rect(4, 15, 24, 12, col), { depth: 2, grain: 0.06 });
  if (open) {
    part(c, w, (m, col) => m.rect(4, 4, 24, 8, col));
    c.rect(5, 13, 22, 4, hex("#2a1a20"));
    for (let i = 0; i < 9; i++) c.rect(7 + i * 2, 13 + (i % 3), 2, 2, hex(i % 2 ? "#ffd45c" : "#fff0a8"));
  } else part(c, w, (m, col) => m.poly([[4, 15], [6, 8], [10, 6], [22, 6], [26, 8], [28, 15]], col), { depth: 2 });
  for (const x of [7, 23]) part(c, g, (m, col) => m.rect(x, open ? 15 : 7, 3, open ? 12 : 20, col), { outline: false, depth: 1 });
  part(c, g, (m, col) => m.rect(14, 16, 4, 5, col));
  return prop(c, { anchor: { x: 16, y: 28 }, collision: box(24, 10), interact: { x: 0, y: 4 }, state: open ? "open" : "closed" });
}

function workbench() {
  const c = new Cv(48, 40), w = ramp(WOOD);
  shadow(c, 26, 35, 22, 4);
  part(c, ramp(DARKWOOD), (m, col) => { m.rect(7, 22, 4, 14, col); m.rect(37, 22, 4, 14, col); m.rect(9, 29, 30, 3, col); });
  part(c, w, (m, col) => m.rect(3, 15, 42, 8, col), { depth: 2, grain: 0.08 });
  part(c, ramp("#a9b4be"), (m, col) => { m.rect(9, 9, 9, 4, col); });
  part(c, w, (m, col) => m.line(13, 12, 20, 16, col, 2));
  part(c, ramp("#8f98a6"), (m, col) => m.poly([[27, 15], [29, 9], [39, 9], [37, 15]], col));
  c.line(22, 14, 26, 14, hex("#d9b77a"));
  return prop(c, { anchor: { x: 24, y: 36 }, collision: box(40, 14), interact: { x: 0, y: 5 } });
}

function tent(cloth, trim) {
  const c = new Cv(64, 56), rm = ramp(cloth);
  shadow(c, 35, 49, 31, 6);
  part(c, rm, (m, col) => m.poly([[24, 6], [46, 10], [61, 46], [38, 50]], col), { depth: 4, grain: 0.05 });
  part(c, rm, (m, col) => m.poly([[24, 6], [42, 50], [4, 50]], col), { depth: 3, grain: 0.05 });
  c.poly([[24, 18], [34, 49], [13, 49]], hex("#2a1c2c"));
  part(c, ramp(trim), (m, col) => { m.line(24, 18, 16, 49, col, 2); m.line(24, 18, 31, 49, col, 2); m.line(24, 6, 46, 10, col, 2); });
  c.line(24, 6, 24, 1, hex("#5e4230"), 1).poly([[25, 1], [33, 3], [25, 6]], hex("#d8545a"));
  c.line(4, 50, 0, 54, hex("#b9a988")).line(61, 46, 63, 52, hex("#b9a988"));
  return prop(c, { anchor: { x: 32, y: 50 }, collision: box(54, 18), interact: { x: -8, y: 6 } });
}

function watchtower() {
  const c = new Cv(64, 112), w = ramp(WOOD), d = ramp(DARKWOOD);
  shadow(c, 36, 105, 28, 6);
  part(c, d, (m, col) => { m.line(16, 46, 10, 104, col, 5); m.line(48, 46, 54, 104, col, 5); });
  part(c, w, (m, col) => { m.line(14, 62, 50, 96, col, 3); m.line(50, 62, 14, 96, col, 3); m.line(12, 80, 52, 80, col, 3); }, { depth: 1 });
  part(c, w, (m, col) => m.rect(8, 46, 48, 8, col), { depth: 2, grain: 0.1 });
  part(c, w, (m, col) => { m.rect(9, 36, 46, 3, col); for (let x = 10; x < 56; x += 11) m.rect(x, 36, 3, 11, col); }, { depth: 1 });
  part(c, d, (m, col) => { m.rect(13, 20, 3, 18, col); m.rect(48, 20, 3, 18, col); });
  part(c, ramp("#8c4a40"), (m, col) => m.poly([[32, 2], [60, 24], [4, 24]], col), { depth: 3 });
  for (let y = 10; y < 23; y += 4) c.line(32 - y * 1.2 + 6, y, 32 + y * 1.2 - 6, y, hex("#63303a"));
  part(c, d, (m, col) => { m.line(29, 54, 29, 104, col, 2); m.line(36, 54, 36, 104, col, 2); for (let y = 60; y < 104; y += 7) m.rect(29, y, 8, 2, col); }, { depth: 1 });
  return prop(c, { anchor: { x: 32, y: 104 }, collision: box(48, 20), interact: { x: 0, y: 6 } });
}

function well() {
  const c = new Cv(48, 56);
  shadow(c, 27, 50, 20, 5);
  part(c, ramp(DARKWOOD), (m, col) => { m.rect(10, 14, 3, 28, col); m.rect(35, 14, 3, 28, col); m.rect(10, 22, 28, 2, col); });
  c.ellipse(24, 36, 15, 6, hex("#3b3a44")).ellipse(24, 37, 12, 4, hex("#24445c"));
  bricks(c, 10, 39, 28, 11, STONE, 8, 5);
  part(c, ramp(STONE), (m, col) => m.rect(8, 36, 32, 4, col));
  part(c, ramp("#8c4a40"), (m, col) => m.poly([[24, 2], [44, 17], [4, 17]], col), { depth: 3 });
  part(c, ramp(WOOD), (m, col) => m.rect(21, 26, 7, 7, col));
  c.line(24, 23, 24, 26, hex("#d9c9a0"));
  return prop(c, { anchor: { x: 24, y: 50 }, collision: box(32, 14), interact: { x: 0, y: 6 } });
}

function banner(colorHex) {
  const c = new Cv(24, 56);
  shadow(c, 13, 52, 8, 3);
  part(c, ramp(DARKWOOD), (m, col) => { m.rect(3, 4, 3, 49, col); m.rect(3, 6, 18, 2, col); });
  part(c, ramp(colorHex), (m, col) => m.poly([[7, 9], [20, 9], [20, 34], [13.5, 29], [7, 34]], col), { depth: 2 });
  c.poly([[13, 14], [17, 19], [13, 24], [10, 19]], hex("#e8c45a"));
  return prop(c, { anchor: { x: 5, y: 52 }, collision: box(5, 5) });
}

/** Parametric house: roof styles gable | snow | flat | reed | slate */
export function house({ w = 96, wall: wallHex, wallStyle, roof: roofHex, roofStyle, stilts = false, chimney = true, ruined = false, seed = 1 }) {
  const H = 112, c = new Cv(w + 16, H), x0 = 8, x1 = 8 + w;
  const base = H - 8 - (stilts ? 12 : 0), wallTop = base - 40;
  shadow(c, c.w / 2 + 4, H - 6, w * 0.56, 7);
  if (stilts) part(c, ramp(DARKWOOD), (m, col) => { for (let x = x0 + 6; x < x1 - 4; x += Math.floor((w - 16) / 3)) m.rect(x, base - 2, 5, 16, col); });
  const wm = ramp(wallHex);
  if (wallStyle === "brick") bricks(c, x0 + 3, wallTop, w - 6, base - wallTop, wallHex, 12, 7, seed);
  else
    for (let y = wallTop; y < base; y++)
      for (let x = x0 + 3; x < x1 - 3; x++) {
        const k = y - wallTop;
        c.px(x, y, wallStyle === "log" ? (k % 8 === 7 ? wm[0] : k % 8 < 2 ? wm[3] : k % 8 > 4 ? wm[1] : wm[2]) : hash(x >> 1, y >> 1, seed) > 0.82 ? mix(wm[2], wm[1], 0.5) : wm[2]);
      }
  c.rect(x0 + 2, wallTop, 1, base - wallTop, wm[0]).rect(x1 - 3, wallTop, 1, base - wallTop, wm[0]).rect(x0 + 2, base, w - 4, 1, wm[0]);
  if (wallStyle === "log") for (const x of [x0, x1 - 6]) part(c, ramp(DARKWOOD), (m, col) => m.rect(x, wallTop - 2, 6, base - wallTop + 2, col));
  // door
  const dx = c.w / 2 - 9;
  part(c, ramp(DARKWOOD), (m, col) => m.rect(dx, base - 30, 18, 30, col), { depth: 2 });
  if (ruined) c.rect(dx + 2, base - 28, 14, 28, hex("#1c1424"));
  else {
    for (let x = dx + 4; x < dx + 17; x += 4) c.line(x, base - 28, x, base - 1, ramp(DARKWOOD)[1]);
    c.rect(dx + 13, base - 15, 2, 3, hex("#e8c45a"));
  }
  // windows
  for (const wx of [x0 + 12, x1 - 28]) {
    part(c, ramp(WOOD), (m, col) => m.rect(wx, base - 29, 16, 15, col));
    c.rect(wx + 2, base - 27, 12, 11, hex(ruined ? "#1c1424" : "#ffcf6a"));
    if (!ruined) c.rect(wx + 2, base - 27, 12, 3, hex("#fff0b0")).rect(wx + 7, base - 27, 2, 11, hex("#6a432c")).rect(wx + 2, base - 22, 12, 1, hex("#6a432c"));
    part(c, ramp(WOOD), (m, col) => m.rect(wx - 1, base - 14, 18, 3, col), { depth: 1 });
  }
  // roof
  const rm = ramp(roofHex), top = roofStyle === "flat" ? wallTop - 12 : wallTop - 46;
  if (roofStyle === "flat") {
    bricks(c, x0, top, w, 14, roofHex, 14, 6, seed);
    part(c, rm, (m, col) => { for (let x = x0; x < x1; x += 16) m.rect(x, top - 6, 9, 7, col); });
    part(c, ramp(DARKWOOD), (m, col) => { for (let x = x0 + 6; x < x1 - 4; x += 14) m.rect(x, wallTop + 2, 4, 4, col); });
  } else {
    const roof = new Cv(c.w, c.h);
    part(roof, rm, (m, col) => m.poly([[x0 + 18, top], [x1 - 18, top], [x1 + 7, wallTop + 5], [x0 - 7, wallTop + 5]], col), { depth: 3 });
    for (let y = top + 3; y < wallTop + 3; y++)
      for (let x = 0; x < c.w; x++) {
        if (roof.a(x, y) < 255 || !roof.a(x + 3, y) || !roof.a(x - 3, y)) continue;
        const row = (y - top) % 8, off = Math.floor((y - top) / 8) % 2;
        if (roofStyle === "reed") {
          if (hash(x, (y + (x % 3)) >> 2, seed) > 0.7) roof.px(x, y, rm[1]);
          else if (hash(x, y >> 2, seed + 1) > 0.85) roof.px(x, y, rm[3]);
          if (row === 7) roof.px(x, y, rm[1]);
        } else if (row === 7 || (x + off * 5) % 10 === 0) roof.px(x, y, rm[1]);
        else if (row === 0) roof.px(x, y, rm[3]);
      }
    part(roof, ramp(roofStyle === "snow" ? "#eaf3fb" : DARKWOOD), (m, col) => {
      m.rect(x0 + 16, top - 2, w - 32, 5, col);
      if (roofStyle === "snow") {
        for (let x = x0 + 14; x < x1 - 14; x += 9) m.ellipse(x, top + 4 + hash(x, 2) * 5, 8, 5, col);
        for (let x = x0 - 3; x < x1 + 5; x += 7) m.ellipse(x, wallTop + 3, 5, 3 + hash(x, 3) * 3, col);
      }
    }, { depth: 2 });
    if (ruined) {
      const r = rng(seed);
      for (let i = 0; i < 5; i++) {
        const hx = r.int(x0 + 14, x1 - 14), hy = r.int(top + 4, wallTop - 8), s = r.int(5, 11);
        for (let y = -s; y <= s; y++) for (let x = -s; x <= s; x++) if (x * x + y * y * 2 < s * s && roof.a(hx + x, hy + y)) roof.px(hx + x, hy + y, x * x + y * y * 2 < s * s * 0.6 ? hex("#241a2c") : rm[0]);
        roof.line(hx - s, hy, hx + s, hy - 2, ramp(DARKWOOD)[2], 2);
      }
    }
    c.blit(roof, 0, 0);
    c.rect(x0 + 3, wallTop + 6, w - 6, 3, [20, 10, 36, 90]);
  }
  if (chimney && roofStyle !== "flat") {
    bricks(c, x1 - 30, top - 8, 11, 22, "#98766a", 6, 5, 2);
    part(c, ramp("#98766a"), (m, col) => m.rect(x1 - 32, top - 11, 15, 4, col));
  }
  return prop(c, { anchor: { x: c.w / 2, y: base + (stilts ? 12 : 0) }, collision: box(w - 6, 40), interact: { x: 0, y: 6 }, chimneyAnchor: chimney && roofStyle !== "flat" ? { x: Math.round(w / 2 - 24), y: top - 12 - (base + (stilts ? 12 : 0)) } : null });
}

function castleTower() {
  const c = new Cv(80, 144), st = "#96919f";
  shadow(c, 44, 137, 36, 7);
  bricks(c, 14, 44, 52, 93, st, 13, 8, 4);
  c.rect(13, 44, 1, 93, ramp(st)[0]).rect(66, 44, 1, 93, ramp(st)[0]).rect(14, 137, 52, 1, ramp(st)[0]);
  c.rect(54, 44, 12, 93, [30, 20, 60, 70]).rect(14, 44, 6, 93, [255, 240, 200, 45]);
  part(c, ramp(st), (m, col) => m.rect(9, 36, 62, 10, col), { depth: 3 });
  part(c, ramp(st), (m, col) => { for (let x = 9; x < 70; x += 17) m.rect(x, 24, 11, 14, col); }, { depth: 2 });
  for (const [x, y] of [[36, 60], [36, 90]]) { c.rect(x, y, 8, 15, hex("#1c1428")).rect(x + 1, y - 2, 6, 2, hex("#1c1428")); c.rect(x - 1, y + 15, 10, 3, ramp(st)[3]); }
  c.ellipse(40, 122, 11, 11, hex("#2a1c28")).rect(29, 122, 22, 15, hex("#2a1c28"));
  for (let x = 32; x < 50; x += 5) c.line(x, 114, x, 136, hex("#4a3a40"));
  for (let i = 0; i < 120; i++) { const x = 14 + Math.floor(hash(i, 1) * 20), y = 137 - Math.floor(hash(i, 2) ** 2 * 60); c.rect(x, y, 2, 2, hex(i % 3 ? "#5a7444" : "#7a9452")); }
  part(c, ramp("#7a3a4c"), (m, col) => m.poly([[46, 46], [60, 46], [60, 78], [53, 72], [46, 78]], col));
  return prop(c, { anchor: { x: 40, y: 137 }, collision: box(52, 28), interact: { x: 0, y: 6 } });
}

export const SHARED = {
  "fence-h": () => fence("h"),
  "fence-v": () => fence("v"),
  "fence-post": () => fence("post"),
  "wall-stone-h": () => wall("h", STONE),
  "wall-stone-v": () => wall("v", STONE),
  "gate-closed": () => gate(false),
  "gate-open": () => gate(true),
  "bridge-h": () => bridge("h"),
  "bridge-v": () => bridge("v"),
  campfire,
  "chest-closed": () => chest(false),
  "chest-open": () => chest(true),
  workbench,
  "outpost-tent": () => tent("#c9b68c", "#8a5a34"),
  "outpost-tent-green": () => tent("#5f8a5a", "#d9c28a"),
  "outpost-watchtower": watchtower,
  "outpost-well": well,
  "outpost-banner": () => banner("#3f6f9a"),
};

export const BIOME_PROPS = {
  greenwood: {
    "rocks/rock-small": () => rock(12, 9, STONE, 1), "rocks/rock-medium": () => rock(22, 17, STONE, 2, "#6a9a48"), "rocks/rock-large": () => rock(34, 27, STONE, 3, "#6a9a48"), "rocks/boulder": () => rock(52, 40, "#84878c", 4, "#5c8c40"),
    "vegetation/bush-leafy": () => bush("#4f8f3f", 2), "vegetation/bush-dark": () => bush("#2f6e46", 5), "vegetation/bush-berry": () => bush("#458240", 8, "#d43c58"),
    "vegetation/flower-daisy": () => flower("#f4f1e8", 1), "vegetation/flower-buttercup": () => flower("#f4cf3f", 2), "vegetation/flower-rose": () => flower("#e06a8a", 3), "vegetation/flower-bluebell": () => flower("#6f8ae0", 4),
    "vegetation/grass-tuft": () => tuft("#66a44a", 14, 1), "vegetation/grass-tall": () => tuft("#5a9642", 22, 2), "vegetation/mushrooms": () => shrooms("#c9503f", 2), "vegetation/log-mossy": () => logProp("#7a5236", "#679a46"), "vegetation/stump": () => stump("#7a5236"), "vegetation/lilypad": () => lily(1, "#f2b4cc"),
    "buildings/house-cabin": () => house({ wall: "#9a6c42", wallStyle: "log", roof: "#4f7a4a", roofStyle: "gable", seed: 2 }),
    "buildings/house-cottage": () => house({ w: 88, wall: "#d8c9a4", wallStyle: "plaster", roof: "#a4523c", roofStyle: "gable", seed: 5 }),
  },
  frostpeak: {
    "rocks/rock-small": () => rock(12, 9, "#8797b0", 11, "#f0f6fc"), "rocks/rock-medium": () => rock(22, 17, "#8797b0", 12, "#f0f6fc"), "rocks/rock-large": () => rock(34, 27, "#7b8aa6", 13, "#f0f6fc"), "rocks/boulder": () => rock(52, 40, "#74839f", 14, "#f0f6fc"),
    "rocks/ice-spikes": () => crystalCluster("#8fd0ee", 2), "vegetation/bush-snowy": () => bush("#8fb0b8", 14), "vegetation/bush-winterberry": () => bush("#3f6a68", 18, "#d8404c"),
    "vegetation/grass-frozen": () => tuft("#a9c4c8", 12, 6), "vegetation/flower-snowdrop": () => flower("#eef8ff", 12), "vegetation/flower-frostbloom": () => flower("#8ccaf0", 15, 4), "vegetation/log-snowy": () => logProp("#6c5348", "#eef6fc"), "vegetation/stump": () => stump("#6c5348"),
    "buildings/house-lodge": () => house({ wall: "#7e5a44", wallStyle: "log", roof: "#5a6a8c", roofStyle: "snow", seed: 8 }),
    "buildings/house-stone": () => house({ w: 84, wall: "#8d99ae", wallStyle: "brick", roof: "#6a4e5c", roofStyle: "snow", seed: 9 }),
  },
  "sunken-sands": {
    "rocks/rock-small": () => rock(12, 9, "#c08a58", 21), "rocks/rock-medium": () => rock(22, 17, "#c08a58", 22), "rocks/rock-large": () => rock(34, 27, "#b47c50", 23), "rocks/boulder": () => rock(52, 40, "#aa7048", 24),
    "rocks/column": () => column(false, 1), "rocks/column-broken": () => column(true, 2), "rocks/ruin-rubble": () => rubble("#c8b490", 4),
    "vegetation/cactus-saguaro": () => cactus(1, true), "vegetation/cactus-small": () => cactus(2, false), "vegetation/bush-dry": () => bush("#a3924c", 22), "vegetation/grass-dry": () => tuft("#c3a455", 14, 9), "vegetation/flower-desert": () => flower("#f0743c", 22, 4), "vegetation/ribcage": bones,
    "buildings/house-sandstone": () => house({ wall: "#d8ac72", wallStyle: "brick", roof: "#c4945c", roofStyle: "flat", seed: 3 }),
    "buildings/ruin-hall": () => house({ w: 104, wall: "#c89a66", wallStyle: "brick", roof: "#b08054", roofStyle: "flat", ruined: true, seed: 4 }),
  },
  "hollow-marsh": {
    "rocks/rock-small": () => rock(12, 9, "#6c6c66", 31, "#72884a"), "rocks/rock-medium": () => rock(22, 17, "#6c6c66", 32, "#72884a"), "rocks/rock-large": () => rock(34, 27, "#62625e", 33, "#687e42"),
    "vegetation/reeds": () => tuft("#8a9a50", 28, 12, "#8a5434"), "vegetation/grass-bog": () => tuft("#738a44", 15, 13), "vegetation/mushrooms-violet": () => shrooms("#9a5cb8", 6), "vegetation/mushrooms-glow": () => shrooms("#45b8a8", 7),
    "vegetation/bush-bog": () => bush("#566e3a", 32), "vegetation/bush-nightberry": () => bush("#45603f", 35, "#9a5cd0"), "vegetation/flower-bogbell": () => flower("#b98ae0", 31, 4), "vegetation/flower-wisp": () => flower("#a8f0d0", 33, 3), "vegetation/lilypad": () => lily(2), "vegetation/lilypad-bloom": () => lily(3, "#d8a0f0"), "vegetation/log-rotten": () => logProp("#5a4a40", "#5e7a40"),
    "buildings/house-stilt": () => house({ w: 84, wall: "#6e5844", wallStyle: "log", roof: "#96844c", roofStyle: "reed", stilts: true, chimney: false, seed: 6 }),
    "buildings/hut-witch": () => house({ w: 72, wall: "#6c7260", wallStyle: "plaster", roof: "#66506a", roofStyle: "reed", stilts: true, seed: 7 }),
  },
  "forgotten-kingdom": {
    "rocks/rock-small": () => rock(12, 9, "#8a8696", 41), "rocks/rock-medium": () => rock(22, 17, "#8a8696", 42, "#67824a"), "rocks/rubble": () => rubble("#9a97a6", 8),
    "rocks/statue-knight": statue, "rocks/column": () => column(false, 5), "rocks/column-broken": () => column(true, 6),
    "rocks/wall-ruined": () => wall("h", "#96919f", true), "rocks/wall-castle-h": () => wall("h", "#96919f"), "rocks/wall-castle-v": () => wall("v", "#96919f"),
    "vegetation/bush-ivy": () => bush("#4c6e44", 42), "vegetation/bush-rose": () => bush("#44603e", 45, "#b8304c"), "vegetation/flower-lavender": () => flower("#a890e0", 41, 6), "vegetation/flower-marigold": () => flower("#f0a030", 42), "vegetation/grass-wild": () => tuft("#8a9c5c", 16, 15),
    "buildings/castle-tower": castleTower,
    "buildings/house-abandoned": () => house({ wall: "#b4a890", wallStyle: "plaster", roof: "#5e5874", roofStyle: "gable", ruined: true, seed: 11 }),
    "buildings/house-manor": () => house({ w: 108, wall: "#a09aa8", wallStyle: "brick", roof: "#525a7c", roofStyle: "gable", seed: 12 }),
  },
};

// ---------- resource nodes (full + depleted) ----------
export const RESOURCES = {
  "node-stone": () => ({ ...rock(30, 22, "#9a9ca0", 71), interact: { x: 0, y: 4 }, drops: "stone" }),
  "node-iron": () => ({ ...oreNode("#c2785a", "#74727e", 72), drops: "iron-ore" }),
  "node-copper": () => ({ ...oreNode("#e88a3c", "#6e6a68", 73), drops: "copper-ore" }),
  "node-gold": () => ({ ...oreNode("#f2c83c", "#6c6874", 74), drops: "gold-ore" }),
  "node-coal": () => ({ ...oreNode("#3a3648", "#86848c", 75), drops: "coal" }),
  "node-crystal": () => ({ ...crystalCluster("#a878e8", 3), drops: "crystal" }),
  "node-wood": () => ({ ...logProp("#8a5f3c"), drops: "wood" }),
  "node-herb": () => ({ ...flower("#7fe0a0", 77, 7), interact: { x: 0, y: 4 }, drops: "herb-green" }),
  "node-berries": () => ({ ...bush("#4a8840", 78, "#c83c68"), drops: "berries" }),
  "node-fiber": () => ({ ...tuft("#9ab85a", 20, 19), interact: { x: 0, y: 4 }, drops: "fiber" }),
  "node-depleted-rock": () => rubble("#8c8c92", 79),
  "node-depleted-plant": () => stump("#8a5f3c"),
};
