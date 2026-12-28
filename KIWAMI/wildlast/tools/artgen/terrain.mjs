// Seamless 32px terrain: ground variants, corner-based (Wang) autotiles and animated water.
import { Cv, hex, mix, hash, pnoise, rng, alpha } from "./lib.mjs";

export const TILE = 32;

export const THEMES = {
  greenwood: { ground: "#5c9246", path: "#a9835a", water: "#3b86ad", road: "#96968c", cliff: "#7d7568", cliffTop: "#629c49", deco: ["#f2e27a", "#f5f1e6", "#e58aa8"], style: "grass", roadStyle: "cobble" },
  frostpeak: { ground: "#dbe7f1", path: "#adc0d3", water: "#6db4d4", road: "#8a9ab0", cliff: "#7f8fac", cliffTop: "#eef5fb", deco: ["#ffffff", "#bcd9ee", "#8fb6d8"], style: "snow", roadStyle: "cobble" },
  "sunken-sands": { ground: "#dcb470", path: "#b98d58", water: "#2e9ca2", road: "#cfa066", cliff: "#b0764c", cliffTop: "#d09a62", deco: ["#f6dea4", "#9c7a50", "#e8e0c8"], style: "sand", roadStyle: "slab" },
  "hollow-marsh": { ground: "#56663f", path: "#705b45", water: "#3f6152", road: "#6e705f", cliff: "#57504c", cliffTop: "#465634", deco: ["#c6e06a", "#b98ad0", "#8fd8c0"], style: "marsh", roadStyle: "plank" },
  "forgotten-kingdom": { ground: "#71845a", path: "#8c765e", water: "#426a8a", road: "#918c98", cliff: "#6f6a7c", cliffTop: "#8a8694", deco: ["#d8c8f0", "#e8d9a0", "#b8b4c4"], style: "grass", roadStyle: "slab" },
};

const wrap = (v) => ((v % TILE) + TILE) % TILE;
const shade = (c, t) => (t > 0 ? mix(c, hex("#fff3cf"), t) : mix(c, hex("#1c1640"), -t));

/** Periodic ground texture. `variant` only changes interior decoration, so all variants tile together. */
export function groundTile(th, variant = 0) {
  const c = new Cv(TILE, TILE);
  const base = hex(th.ground);
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const n = pnoise(x, y, 8, TILE, 11) * 0.6 + pnoise(x, y, 4, TILE, 12) * 0.4;
      let t = (n > 0.62 ? 0.07 : n < 0.38 ? -0.07 : 0) * (th.style === "snow" ? 0.45 : 1);
      const g = hash(x, y, 5);
      if (g < 0.035) t -= 0.08;
      else if (g > 0.97) t += 0.09;
      if (th.style === "sand") {
        const w = (y + Math.round(Math.sin((x / TILE) * Math.PI * 4) * 2 + pnoise(x, y, 8, TILE, 3) * 3)) % 8;
        if (w === 0) t += 0.12;
        else if (w === 1) t -= 0.07;
      }
      c.px(x, y, shade(base, t));
    }
  const r = rng(1000 + variant * 77);
  const put = (x, y, col) => c.px(wrap(x), wrap(y), col);
  // tufts / sparkles / pebbles, kept away from the edges
  const count = th.style === "grass" || th.style === "marsh" ? 9 : 3;
  for (let i = 0; i < count; i++) {
    const x = r.int(3, 27), y = r.int(5, 28);
    if (th.style === "grass" || th.style === "marsh") {
      const d = shade(base, -0.22), l = shade(base, 0.2);
      put(x, y, d); put(x + 1, y + 1, d); put(x + 2, y, d); put(x + 2, y - 1, l); put(x, y - 1, l); put(x + 4, y + 1, d); put(x + 4, y, l);
    } else if (th.style === "snow") {
      put(x, y, hex("#ffffff")); put(x + 1, y, hex("#ffffff")); put(x, y + 1, shade(base, -0.1)); put(x + 1, y + 1, shade(base, -0.1));
    } else {
      put(x, y, shade(base, -0.25)); put(x + 1, y, shade(base, 0.2));
    }
  }
  if (variant >= 4) {
    for (let i = 0; i < 3 + (variant % 3); i++) {
      const x = r.int(4, 26), y = r.int(4, 26), col = hex(th.deco[(variant + i) % 3]);
      if (variant % 2 === 0) { // flowers / glints
        put(x, y, col); put(x - 1, y + 1, col); put(x + 1, y + 1, col); put(x, y + 2, col); put(x, y + 1, hex("#e8a33c")); put(x, y + 3, shade(base, -0.25));
      } else { // pebbles
        const s = hex(th.cliff);
        put(x, y, shade(s, 0.3)); put(x + 1, y, s); put(x + 2, y, s); put(x, y + 1, s); put(x + 1, y + 1, shade(s, -0.2)); put(x + 2, y + 1, shade(s, -0.3)); put(x + 1, y + 2, shade(base, -0.25)); put(x + 2, y + 2, shade(base, -0.25));
      }
    }
  }
  return c;
}

/** Corner field. mask bits: 1=TL 2=TR 4=BL 8=BR. Seamless because noise is periodic. */
function field(mask, x, y, seed, rough = 0.42) {
  const cl = (v) => Math.max(0, Math.min(1, v));
  const sm = (t) => t * t * (3 - 2 * t);
  const tx = sm(cl((x + 0.5) / TILE)), ty = sm(cl((y + 0.5) / TILE));
  const b = (n) => (mask & n ? 1 : 0);
  const v = (b(1) * (1 - tx) + b(2) * tx) * (1 - ty) + (b(4) * (1 - tx) + b(8) * tx) * ty;
  return v + (pnoise(wrap(x), wrap(y), 8, TILE, seed) - 0.5) * rough + (pnoise(wrap(x), wrap(y), 4, TILE, seed + 1) - 0.5) * rough * 0.4;
}

function roadPixel(th, x, y) {
  const base = hex(th.road);
  if (th.roadStyle === "plank") {
    const wood = hex("#8a6a48");
    const row = Math.floor(y / 8), seam = y % 8 === 7 || (x + row * 11) % 32 === 0;
    return seam ? shade(wood, -0.45) : y % 8 === 0 ? shade(wood, 0.18) : shade(wood, hash(x >> 2, y, 9) > 0.75 ? -0.12 : 0);
  }
  const sz = th.roadStyle === "slab" ? 16 : 8;
  const row = Math.floor(y / sz), ox = wrap(x + (row % 2) * (sz / 2));
  const lx = ox % sz, ly = y % sz;
  const corner = th.roadStyle === "cobble" && (lx === 0 || lx === sz - 2) && (ly === 0 || ly === sz - 2);
  if (lx === sz - 1 || ly === sz - 1 || corner) return shade(base, -0.4);
  const tone = (hash(Math.floor(ox / sz), row, 3) - 0.5) * 0.2;
  if (lx === 0 || ly === 0) return shade(base, tone + 0.2);
  if (lx === sz - 2 || ly === sz - 2) return shade(base, tone - 0.18);
  return shade(base, tone + (hash(x, y, 4) > 0.93 ? -0.14 : 0));
}

export function pathTile(th, mask, kind = "path") {
  const c = groundTile(th, 0);
  const base = hex(th.path);
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const f = field(mask, x, y, 21, kind === "road" ? 0.22 : 0.45);
      if (f > 0.5) {
        let col;
        if (kind === "road") col = roadPixel(th, x, y);
        else {
          const n = pnoise(x, y, 4, TILE, 31);
          const g = hash(x, y, 32);
          col = shade(base, g > 0.95 ? 0.2 : g < 0.06 ? -0.2 : n > 0.65 ? 0.06 : n < 0.35 ? -0.06 : 0);
          if (f < 0.6) col = shade(col, -0.14);
        }
        c.px(x, y, col);
      } else if (f > 0.43) c.px(x, y, shade(hex(th.ground), -0.18));
    }
  return c;
}

export function cliffTile(th, mask) {
  const c = groundTile(th, 0);
  const rock = hex(th.cliff), top = hex(th.cliffTop);
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const f = field(mask, x, y, 41, 0.3);
      if (f <= 0.5) {
        if (field(mask, x, y - 5, 41, 0.3) > 0.5) c.px(x, y, alpha(hex("#171232"), 90));
        continue;
      }
      let col;
      const face = field(mask, x, y + 9, 41, 0.3) <= 0.5; // south-facing wall
      if (face) {
        const streak = pnoise(x * 2, y / 2, 4, TILE, 43);
        col = shade(rock, streak > 0.62 ? 0.14 : streak < 0.36 ? -0.28 : -0.1);
        if (field(mask, x, y + 2, 41, 0.3) <= 0.5) col = shade(rock, -0.45);
        if (field(mask, x, y + 10, 41, 0.3) > 0.5) col = shade(top, 0.25);
      } else {
        const n = pnoise(x, y, 8, TILE, 44);
        const g = hash(x, y, 45);
        col = shade(top, (n > 0.6 ? 0.08 : n < 0.4 ? -0.08 : 0) + (g > 0.94 ? 0.14 : g < 0.06 ? -0.12 : 0));
        if (field(mask, x, y - 2, 41, 0.3) <= 0.5 || field(mask, x - 2, y, 41, 0.3) <= 0.5) col = shade(top, 0.28);
        else if (field(mask, x + 2, y, 41, 0.3) <= 0.5) col = shade(rock, -0.3);
      }
      c.px(x, y, col);
    }
  return c;
}

/** mask bits mark WATER corners. 4 animation frames; frostpeak renders as frozen ice with glints. */
export function waterTile(th, mask, frame) {
  const c = groundTile(th, 0);
  const water = hex(th.water);
  const ice = th.style === "snow";
  const ph = (frame / 4) * Math.PI * 2;
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const f = field(mask, x, y, 51, 0.36);
      if (f > 0.56) {
        const deep = f > 0.86 ? -0.1 : f < 0.68 ? 0.14 : 0;
        const n = pnoise(x, y, 8, TILE, 52);
        let col = shade(water, deep + (n > 0.6 ? 0.04 : n < 0.4 ? -0.05 : 0));
        if (ice) {
          if (Math.abs(pnoise(x, y, 8, TILE, 55) - 0.5) < 0.018) col = shade(water, 0.55);
          else if (wrap(x + y) % 16 < 2 && n > 0.55) col = shade(water, 0.35);
          if (hash(x >> 1, y >> 1, 56 + frame) > 0.992) col = hex("#ffffff");
        } else {
          const wave = wrap(y + Math.round(Math.sin((x / TILE) * Math.PI * 4 + ph) * 2)) % 11;
          const seg = pnoise(wrap(x + frame * 8), y - wave, 8, TILE, 53);
          if (wave === 0 && seg > 0.55) col = shade(water, 0.34 + deep);
          else if (wave === 1 && seg > 0.55) col = shade(water, -0.14);
          if (hash(wrap(x + frame * 3), y, 54 + frame) > 0.994) col = shade(water, 0.7);
        }
        c.px(x, y, col);
      } else if (f > 0.5) c.px(x, y, ice ? hex("#f4fbff") : shade(water, 0.55 + 0.12 * Math.sin(ph + (x + y) / 5)));
      else if (f > 0.4) c.px(x, y, shade(hex(th.path), f > 0.45 ? -0.18 : 0.12));
      else if (f > 0.36) c.px(x, y, shade(hex(th.ground), -0.2));
    }
  return c;
}

/** terrain sheet: 8 cols. rows: 0 ground(8) | 1-2 path | 3-4 road | 5-6 cliff */
export function terrainSheet(th) {
  const s = new Cv(TILE * 8, TILE * 7);
  for (let i = 0; i < 8; i++) s.blit(groundTile(th, i), i * TILE, 0);
  for (let m = 0; m < 16; m++) {
    const x = (m % 8) * TILE, y = Math.floor(m / 8) * TILE;
    s.blit(pathTile(th, m), x, TILE + y);
    s.blit(pathTile(th, m, "road"), x, TILE * 3 + y);
    s.blit(cliffTile(th, m), x, TILE * 5 + y);
  }
  return s;
}

/** water sheet: 16 cols (mask) x 4 rows (frames) */
export function waterSheet(th) {
  const s = new Cv(TILE * 16, TILE * 4);
  for (let f = 0; f < 4; f++) for (let m = 0; m < 16; m++) s.blit(waterTile(th, m, f), m * TILE, f * TILE);
  return s;
}
