// Effect sprite sheets (horizontal strips) and UI elements.
import { Cv, hex, ramp, part, alpha, hash, pnoise } from "./lib.mjs";
import { CHARACTERS, renderCharacter } from "./characters.mjs";

/** name -> { fw, fh, frames, fps, repeat, draw(cv, frameIndex, offsetX, t) } */
const fx = (fw, fh, frames, fps, repeat, draw, extra = {}) => ({ fw, fh, frames, fps, repeat, draw, ...extra });
const W = (c) => hex(c);

const ring = (c, cx, cy, rx, ry, col) => {
  for (let a = 0; a < Math.PI * 2; a += 0.5 / Math.max(rx, 1)) c.px(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, col);
};
const star = (c, x, y, s, col) => {
  c.px(x, y, W("#ffffff"));
  for (let k = 1; k <= s; k++) c.px(x + k, y, col).px(x - k, y, col).px(x, y + k, col).px(x, y - k, col);
};
const debris = (colors) => (c, i, ox) => {
  for (let n = 0; n < 10; n++) {
    const vx = (hash(n, 1) - 0.5) * 26, vy = -6 - hash(n, 2) * 14, t = (i + 1) / 6;
    const x = 16 + vx * t, y = 24 + vy * t + 20 * t * t, s = hash(n, 3) > 0.5 ? 3 : 2;
    const z = i === 5 ? 1 : s;
    if (y < 30 || i === 5) c.rect(Math.round(ox + Math.max(1, Math.min(28, x))), Math.round(Math.max(1, Math.min(28, y))), z, i === 5 ? 1 : s - 1, W(colors[n % colors.length]));
  }
};
const leaf = (color) => (c, i, ox) => {
  const rm = ramp(color);
  const shapes = [[6, 3, 0], [5, 4, 1], [3, 5, 2], [1.5, 5, 0], [3, 5, -2], [5, 4, -1], [6, 3, 0], [4, 2, 1]];
  const [w, h, sk] = shapes[i];
  part(c, rm, (m, col) => m.poly([[ox + 8 - w, 8 - sk], [ox + 8, 8 - h * 0.7], [ox + 8 + w, 8 + sk], [ox + 8, 8 + h * 0.7]], col), { depth: 1 });
  c.line(ox + 8 - w, 8 - sk, ox + 8 + w, 8 + sk, rm[1]);
};

export const EFFECTS = {
  "water-ripple": fx(32, 32, 6, 8, -1, (c, i, ox) => {
    for (let k = 0; k < 2; k++) {
      const p = ((i + k * 3) % 6) / 6, r = 2 + p * 13;
      ring(c, ox + 16, 16, r, r * 0.5, alpha(W("#e4f8ff"), Math.round(230 * (1 - p))));
    }
  }),
  "water-splash": fx(32, 32, 6, 14, 0, debris(["#e4f8ff", "#8cc8e8", "#b8e4f4"])),
  "leaf-green": fx(16, 16, 8, 9, -1, leaf("#66a842")),
  "leaf-autumn": fx(16, 16, 8, 9, -1, leaf("#d8862c")),
  "leaf-blossom": fx(16, 16, 8, 9, -1, leaf("#e89cbc")),
  "leaf-dead": fx(16, 16, 8, 9, -1, leaf("#98764c")),
  wind: fx(64, 32, 6, 12, -1, (c, i, ox) => {
    for (const [y, off, len] of [[8, 0, 30], [17, 3, 40], [25, 1, 22]]) {
      const head = ((i + off) % 6) * 13;
      for (let k = 0; k < len; k++) {
        const x = head - k;
        if (x >= 0 && x < 63) c.px(ox + x, y + Math.round(Math.sin((x + y) / 7) * 2), alpha(W("#eef8ff"), Math.round(190 * (1 - k / len))));
      }
    }
  }),
  rain: fx(64, 64, 4, 14, -1, (c, i, ox) => {
    for (let n = 0; n < 22; n++) {
      const x = Math.floor(hash(n, 4) * 64), y = (Math.floor(hash(n, 5) * 64) + i * 16) % 64;
      for (let k = 0; k < 8; k++) c.px(ox + ((x - Math.floor(k / 3) + 64) % 64), (y + k) % 64, alpha(W("#b8d8f8"), 50 + k * 20));
    }
  }, { tileable: true }),
  "rain-splash": fx(16, 16, 4, 14, 0, (c, i, ox) => {
    const col = alpha(W("#cce8ff"), 230 - i * 45);
    ring(c, ox + 8, 11, 1 + i * 2, 0.6 + i * 0.8, col);
    if (i < 3) c.px(ox + 6 - i, 9 - i, col).px(ox + 10 + i, 9 - i, col).px(ox + 8, 8 - i * 2, col);
  }),
  snow: fx(64, 64, 8, 8, -1, (c, i, ox) => {
    for (let n = 0; n < 26; n++) {
      const x = (Math.floor(hash(n, 6) * 64) + Math.round(Math.sin((i / 8) * Math.PI * 2 + n) * 3) + 64) % 64;
      const y = (Math.floor(hash(n, 7) * 64) + i * 8) % 64;
      c.px(ox + x, y, W("#ffffff"));
      if (n % 3 === 0) c.px(ox + ((x + 1) % 64), y, W("#e4f0ff")).px(ox + x, (y + 1) % 64, W("#e4f0ff")).px(ox + ((x + 1) % 64), (y + 1) % 64, W("#c4d8f0"));
    }
  }, { tileable: true }),
  fog: fx(128, 64, 4, 3, -1, (c, i, ox) => {
    for (let y = 0; y < 64; y++)
      for (let x = 0; x < 128; x++) {
        const sx = (x + i * 32) % 128;
        const n = pnoise(sx, y * 2, 32, 128, 61) * 0.65 + pnoise(sx, y * 2, 16, 128, 62) * 0.35;
        const fade = Math.sin(((y + 0.5) / 64) * Math.PI);
        const a = Math.round(Math.max(0, n - 0.35) * 260 * fade / 18) * 18;
        if (a > 0) c.px(ox + x, y, alpha(W("#dce4f0"), Math.min(170, a)));
      }
  }),
  fire: fx(32, 48, 8, 12, -1, (c, i, ox) => {
    const ph = (i / 8) * Math.PI * 2;
    const flame = (h, w, col, off) => {
      for (let y = 0; y < h; y++) {
        const u = y / h;
        const half = w * Math.sin((1 - u) * Math.PI * 0.62) * (1 + 0.16 * Math.sin(u * 9 - ph * 2 + off));
        const cx = 16 + Math.sin(u * 5 - ph + off) * u * 4;
        c.rect(Math.round(ox + cx - half), 42 - y, Math.max(1, Math.round(half * 2)), 1, W(col));
      }
    };
    flame(27 + Math.round(Math.sin(ph) * 4), 9, "#c8352c", 0);
    flame(22 + Math.round(Math.sin(ph + 2) * 3), 7, "#f47a2a", 1.3);
    flame(15 + Math.round(Math.sin(ph + 4) * 2), 5, "#ffc83c", 2.6);
    flame(8, 3, "#fff6c0", 4);
    for (let n = 0; n < 4; n++) {
      const p = ((i + n * 2) % 8) / 8;
      c.px(ox + 16 + (hash(n, 9) - 0.5) * 18 + Math.sin(p * 6 + n) * 2, 30 - p * 28, W(p > 0.5 ? "#f47a2a" : "#ffd860"));
    }
  }, { anchor: { x: 16, y: 41 } }),
  "campfire-light": fx(160, 160, 4, 8, -1, (c, i, ox) => {
    const R = [76, 79, 74, 78][i];
    for (let y = 0; y < 160; y++)
      for (let x = 0; x < 160; x++) {
        const d = Math.hypot(x - 80, (y - 80) * 1.15) / R;
        if (d >= 1) continue;
        const dither = (((x & 1) * 2 + (y & 1)) / 4 - 0.375) * 0.12;
        const band = Math.ceil(Math.max(0, 1 - d + dither) * 6) / 6;
        if (band > 0) c.px(ox + x, y, [255, 150 + Math.round(band * 80), 60 + Math.round(band * 80), Math.round(band * 120)]);
      }
  }, { blendMode: "ADD" }),
  smoke: fx(32, 48, 8, 8, -1, (c, i, ox) => {
    for (let k = 0; k < 4; k++) {
      const p = ((i + k * 2) % 8) / 8;
      c.ellipse(ox + 16 + Math.sin(p * 5 + k) * 4, 40 - p * 30, 3 + p * 5, 3 + p * 4, alpha(W("#b8b4c8"), Math.round(170 * (1 - p))));
    }
  }),
  embers: fx(32, 32, 6, 9, -1, (c, i, ox) => {
    for (let n = 0; n < 8; n++) {
      const p = ((i + n) % 6) / 6;
      c.px(ox + 6 + hash(n, 11) * 20 + Math.sin(p * 6 + n) * 2, 28 - p * 24, W(["#ffe070", "#ff9a3c", "#e84c28"][n % 3]));
    }
  }),
  dust: fx(32, 32, 6, 14, 0, (c, i, ox) => {
    for (let n = 0; n < 6; n++) {
      const dir = n < 3 ? -1 : 1, p = i / 6;
      c.ellipse(ox + 16 + dir * (2 + p * 9 + (n % 3) * 2), 25 - (n % 3) * p * 6, Math.max(1, 3.5 - p * 3), Math.max(1, 3 - p * 2.5), alpha(W("#d8c4a0"), Math.round(230 * (1 - p))));
    }
  }),
  "sand-gust": fx(64, 32, 6, 12, -1, (c, i, ox) => {
    for (let n = 0; n < 45; n++) {
      const x = (Math.floor(hash(n, 12) * 64) + i * 11) % 62, y = 6 + Math.floor(hash(n, 13) * 20 + Math.sin(x / 9 + n) * 3);
      c.rect(ox + x, y, n % 4 ? 2 : 3, 1, alpha(W(n % 2 ? "#f0d498" : "#c89c60"), 90 + (n % 5) * 30));
    }
  }),
  fireflies: fx(48, 48, 8, 7, -1, (c, i, ox) => {
    for (let n = 0; n < 6; n++) {
      const a = (i / 8) * Math.PI * 2 + n * 1.9;
      const x = Math.round(ox + 8 + hash(n, 14) * 32 + Math.cos(a) * 4), y = Math.round(8 + hash(n, 15) * 32 + Math.sin(a) * 3);
      const on = (i + n * 3) % 8 < 5;
      if (on) c.ellipse(x + 0.5, y + 0.5, 3, 3, alpha(W("#d8f860"), 70));
      c.px(x, y, W(on ? "#fcffc0" : "#7c9440"));
    }
  }),
  "swamp-bubbles": fx(16, 16, 6, 7, -1, (c, i, ox) => {
    if (i < 4) { const r = 1.5 + i; ring(c, ox + 8, 12 - i, r, r, W("#a8d4a0")); c.px(ox + 7, 11 - i, W("#e8ffe0")); }
    else for (let n = 0; n < 6; n++) c.px(ox + 8 + Math.cos(n) * (i + 1), 9 + Math.sin(n) * (i - 1), W("#a8d4a0"));
  }),
  "collect-sparkle": fx(32, 32, 6, 14, 0, (c, i, ox) => {
    for (let n = 0; n < 7; n++) {
      const a = n * 0.9, r = 3 + i * 2.2;
      if (i < 5 || n % 2) star(c, Math.round(ox + 16 + Math.cos(a) * r), Math.round(16 + Math.sin(a) * r * 0.8), i < 3 ? 2 : 1, W(n % 2 ? "#ffe070" : "#aef0ff"));
    }
  }),
  "wood-chips": fx(32, 32, 6, 14, 0, debris(["#e6c58a", "#a9754a", "#7a5236"])),
  "stone-shards": fx(32, 32, 6, 14, 0, debris(["#c4c4cc", "#8d9096", "#64626e"])),
  "leaf-burst": fx(32, 32, 6, 14, 0, debris(["#8cc456", "#4f8f3f", "#c8e078"])),
  "slash-arc": fx(48, 48, 4, 18, 0, (c, i, ox) => {
    for (let a = -100 + i * 25; a <= -10 + i * 40; a += 2) {
      const r = (a * Math.PI) / 180;
      const th = Math.round(5 * Math.sin(((a + 100 - i * 25) / (90 + i * 15)) * Math.PI)) - i;
      for (let t = 0; t < th; t++) c.px(ox + 24 + Math.cos(r) * (21 - t), 24 + Math.sin(r) * (21 - t), alpha(W(t > 1 ? "#a8d8ff" : "#ffffff"), 255 - i * 50));
    }
  }),
  "hit-spark": fx(32, 32, 4, 16, 0, (c, i, ox) => {
    for (let n = 0; n < 8; n++) {
      const a = (n / 8) * Math.PI * 2, r0 = i * 3 + 1, r1 = r0 + (n % 2 ? 4 : 7) - i;
      c.line(ox + 16 + Math.cos(a) * r0, 16 + Math.sin(a) * r0, ox + 16 + Math.cos(a) * r1, 16 + Math.sin(a) * r1, W(i < 2 ? "#ffffff" : "#ffc050"), i < 2 ? 2 : 1);
    }
  }),
  "heal-rise": fx(32, 48, 6, 10, 0, (c, i, ox) => {
    for (let n = 0; n < 5; n++) {
      const y = 42 - i * 5 - hash(n, 16) * 12, x = ox + 6 + n * 5;
      if (i < 5 || n % 2) c.rect(x - 2, Math.round(y), 5, 1, W("#8cf0a0")).rect(x, Math.round(y) - 2, 1, 5, W("#8cf0a0")).px(x, Math.round(y), W("#ffffff"));
    }
  }),
};

export function effectSheet(e) {
  const c = new Cv(e.fw * e.frames, e.fh);
  for (let i = 0; i < e.frames; i++) {
    const cell = new Cv(e.fw, e.fh);
    e.draw(cell, i, 0);
    c.blit(cell, i * e.fw, 0);
  }
  return c;
}

// ---------- UI ----------
function panel(w, h, fill, edge) {
  const c = new Cv(w, h);
  c.rect(2, 0, w - 4, h, W("#1a1226")).rect(0, 2, w, h - 4, W("#1a1226")).rect(1, 1, w - 2, h - 2, W("#1a1226"));
  c.rect(2, 2, w - 4, h - 4, W(edge)).rect(2, 2, w - 4, 1, W("#f8e4ac")).rect(2, h - 3, w - 4, 1, W("#7c5430"));
  c.rect(5, 5, w - 10, h - 10, W("#1a1226")).rect(6, 6, w - 12, h - 12, W(fill));
  for (const [x, y] of [[2, 2], [w - 5, 2], [2, h - 5], [w - 5, h - 5]]) c.rect(x, y, 3, 3, W("#f8e4ac")).px(x + 1, y + 1, W("#7c5430"));
  return c;
}
function bar(color) {
  const c = new Cv(64, 8);
  const rm = ramp(color);
  c.rect(0, 1, 64, 6, rm[2]).rect(0, 1, 64, 2, rm[3]).rect(0, 5, 64, 2, rm[1]);
  return c;
}
const glyph = (rows, pal) => {
  const c = new Cv(rows[0].length, rows.length);
  rows.forEach((r, y) => [...r].forEach((k, x) => pal[k] && c.px(x, y, W(pal[k]))));
  return c;
};
const HEART = [".kk...kk.", "kRRk.kRRk", "kRwRkRRrk", "kRRRRRRrk", ".kRRRRrk.", "..kRRrk..", "...krk...", "....k...."];

export function uiAssets() {
  const out = {
    "panel-9slice": panel(48, 48, "#3a2c44", "#c4944c"),
    slot: panel(40, 40, "#2c2238", "#8c7458"),
    "slot-selected": panel(40, 40, "#4a3a54", "#f0c860"),
    "button-9slice": panel(48, 24, "#5a3c48", "#c4944c"),
    "bar-frame": panel(76, 20, "#2c2238", "#c4944c"),
    "bar-health": bar("#d84454"),
    "bar-stamina": bar("#58b850"),
    "bar-mana": bar("#4c8ce0"),
    "heart-full": glyph(HEART, { k: "#1a1226", R: "#e04458", r: "#a02c4c", w: "#ffc8c8" }),
    "heart-empty": glyph(HEART, { k: "#1a1226", R: "#4a3a54", r: "#3a2c44", w: "#4a3a54" }),
    "prompt-key": panel(24, 24, "#e8dcc0", "#8c7458"),
    "cursor": glyph(["kk........", "kWk.......", "kWWk......", "kWWWk.....", "kWWWWk....", "kWWWWWk...", "kWWWkkkk..", "kWkWWk....", "kk.kWWk...", "....kk...."], { k: "#1a1226", W: "#fff4d8" }),
    "marker-p1": glyph(["kkkkkkkkk", "kYYYYYYYk", ".kYYYYYk.", "..kYYYk..", "...kYk...", "....k...."], { k: "#1a1226", Y: "#ffd24c" }),
    "marker-p2": glyph(["kkkkkkkkk", "kBBBBBBBk", ".kBBBBBk.", "..kBBBk..", "...kBk...", "....k...."], { k: "#1a1226", B: "#5cd0ff" }),
  };
  for (const ch of CHARACTERS) {
    const src = renderCharacter(ch, "idle", 0, "down");
    const c = panel(40, 40, "#4a5c70", "#c4944c");
    for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) { const p = src.get(18 + x, 13 + y); if (p[3]) c.px(6 + x, 6 + y, p); }
    out[`portrait-${ch.id}`] = c;
  }
  return out;
}
