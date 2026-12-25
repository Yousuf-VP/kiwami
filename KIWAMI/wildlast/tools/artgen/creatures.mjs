// Wildlife & fantasy creatures. 64x64 frames, anchor (32,56). Side views authored facing LEFT.
import { Cv, hex, ramp, part, alpha, hash } from "./lib.mjs";
import { renderCharacter, SENTINEL, DIRS } from "./characters.mjs";

export const CFRAME = 64;
export const CANCHOR = { x: 32, y: 56 };
export const CANIMS = [
  { name: "idle", frames: 4, fps: 4, repeat: -1 },
  { name: "walk", frames: 6, fps: 8, repeat: -1 },
  { name: "run", frames: 6, fps: 13, repeat: -1 },
  { name: "interact", frames: 4, fps: 5, repeat: 0 },
];

const blank = () => new Cv(64, 64);
const eye = (c, x, y, col = "#221428") => c.rect(Math.round(x), Math.round(y), 2, 2, hex(col)).px(x, y, hex("#ffffff"));
const shadow = (c, rx, ry = 4, x = 32) => c.ellipse(x, 56, rx, ry, [18, 14, 36, 70]);
const dim = (r) => [r[0], r[0], r[1], r[2]];

function quadruped(q, anim, i, dir) {
  const view = dir === "down" || dir === "up" ? dir : "side";
  const flip = dir === "right";
  const c = blank();
  const body = ramp(q.body), belly = ramp(q.belly || q.body), leg = ramp(q.leg || q.body), extra = ramp(q.extra || "#d9c9a0");
  const pt = (rm, fn, o = {}) => part(c, rm, fn, { flip, grain: q.fur ? 0.06 : 0, ...o });
  const ph = (i / 6) * Math.PI * 2;
  const moving = anim === "walk" || anim === "run";
  const run = anim === "run";
  let bob = anim === "idle" ? [0, 0, 1, 1][i] : moving ? Math.round(Math.sin(ph * 2) * (run ? 1.6 : 0.7)) : 0;
  let hop = 0;
  if (q.hop && moving) { hop = Math.round(Math.max(0, Math.sin(ph)) * (run ? 10 : 6)); bob = 0; }
  const graze = anim === "interact" ? [0.55, 1, 1, 0.45][i] : 0;
  const { len, ht, legLen, legW, neck, head } = q;
  const by = 56 - legLen - ht / 2 + 1 + bob - hop;
  shadow(c, view === "side" ? len * 0.62 : ht * 0.75);

  const swing = (phase) => {
    if (!moving) return { dx: 0, lift: 0 };
    const amp = run ? Math.max(4, legLen * 0.55) : Math.max(2, legLen * 0.3);
    return { dx: Math.sin(ph + phase) * amp, lift: Math.max(0, Math.cos(ph + phase)) * (run ? 5 : 3) };
  };
  const paw = ramp(q.paw || q.leg || q.body);

  if (view === "side") {
    const cx = 33, front = cx - len / 2 + legW / 2 + 1, back = cx + len / 2 - legW / 2 - 1;
    const drawLeg = (x, phase, far) => {
      const s = swing(phase), fy = 55 - s.lift - hop, fx = x - s.dx;
      const rm = far ? dim(leg) : leg;
      pt(rm, (m, col) => { m.line(x, by + ht * 0.2, (x + fx) / 2 + (x > cx ? 2 : 0), (by + ht * 0.2 + fy) / 2, col, legW); m.line((x + fx) / 2 + (x > cx ? 2 : 0), (by + ht * 0.2 + fy) / 2, fx, fy - 1, col, Math.max(2, legW - 1)); });
      pt(far ? dim(paw) : paw, (m, col) => m.rect(Math.round(fx - legW / 2 - 1), Math.round(fy - 1), legW + 1, 2, col), { depth: 1 });
    };
    // gait: walk = diagonal pairs, run = gallop pairs
    const P = run ? [0, Math.PI * 0.85, 0.5, Math.PI * 0.85 + 0.5] : [0, Math.PI, Math.PI, 0];
    drawLeg(front + 3, P[2], true);
    drawLeg(back - 3, P[3], true);
    const tx = cx + len / 2 - 2, ty = by - ht * 0.2;
    const wag = anim === "idle" ? [0, 1, 0, -1][i] : run ? -3 : 0;
    if (q.tail === "bushy") {
      pt(body, (m, col) => { m.ellipse(tx + 5, ty + 2 + wag, 7, 4.5, col); m.ellipse(tx + 10, ty + 1 + wag * 1.5, 5, 3.6, col); });
      pt(belly, (m, col) => m.ellipse(tx + 13, ty + wag * 1.5, 3, 2.4, col));
    } else if (q.tail === "long") pt(body, (m, col) => { m.line(tx, ty + 2, tx + 7, ty + 6 + wag, col, 4); m.line(tx + 7, ty + 6 + wag, tx + 13, ty + 4 + wag * 2, col, 2); });
    else if (q.tail === "short") pt(belly, (m, col) => m.ellipse(tx + 2, ty + wag, 3, 3, col));
    else if (q.tail === "tuft") pt(leg, (m, col) => { m.line(tx, ty, tx + 4, ty + 10 + wag, col, 2); m.ellipse(tx + 4, ty + 11 + wag, 2, 3, col); });
    // neck + head placement (neck is merged into the body silhouette)
    const nbx = cx - len / 2 + 6, nby = by - ht * 0.08;
    let hx = nbx - 1 - neck * 0.55, hy = by - ht * 0.2 - neck * 0.8 + (anim === "idle" && i === 2 ? 1 : 0);
    hx += (nbx - 1 - neck * 0.55 - head * 0.2 - hx) * graze;
    hy += (52 - head * 0.6 - hy) * graze;
    if (run) { hx -= 2; hy += 3; }
    pt(body, (m, col) => {
      m.ellipse(cx, by, len / 2, ht / 2, col);
      m.ellipse(cx - len * 0.2, by - ht * 0.06, len * 0.3, ht * 0.52, col);
      if (q.hump) m.ellipse(cx + 2, by - ht * 0.45, len * 0.22, ht * 0.38, col);
      for (let k = 0; k <= 12; k++) {
        const u = k / 12, r = ht * 0.4 + (head * 0.34 - ht * 0.4) * u;
        m.ellipse(nbx + (hx + 1 - nbx) * u, nby + (hy + 1 - nby) * u, r, r, col);
      }
    }, { depth: 3 });
    if (q.belly) pt(belly, (m, col) => m.ellipse(cx - 2, by + ht * 0.27, len * 0.34, ht * 0.18, col), { outline: false });
    if (q.spots) for (let n = 0; n < 9; n++) { const x = cx - len * 0.25 + hash(n, 5) * len * 0.55, y = by - ht * 0.35 + hash(n, 6) * ht * 0.35; c.px(flip ? 63 - x : x, y, hex(q.spots)); }
    drawLeg(front, P[0], false);
    drawLeg(back, P[1], false);
    if (q.mane) pt(extra, (m, col) => m.line(nbx + 2, nby - 3, hx + 4, hy - 1, col, 4));
    const antler = (ox, far) => pt(far ? dim(extra) : extra, (m, col) => {
      m.line(hx + 1 + ox, hy - 4, hx + 4 + ox, hy - 11, col, 2); m.line(hx + 4 + ox, hy - 11, hx + 2 + ox, hy - 15, col, 1);
      m.line(hx + 3 + ox, hy - 9, hx - 2 + ox, hy - 13, col, 1); m.line(hx + 4 + ox, hy - 11, hx + 9 + ox, hy - 14, col, 1);
    }, { depth: 1 });
    const horn = (ox, far) => pt(far ? dim(extra) : extra, (m, col) => { m.line(hx + 1 + ox, hy - 4, hx + 4 + ox, hy - 9, col, 3); m.line(hx + 4 + ox, hy - 9, hx + 9 + ox, hy - 7, col, 2); }, { depth: 1 });
    const ear = (ox, far) => {
      const rm = far ? dim(body) : body;
      if (q.ears === "long") pt(rm, (m, col) => m.line(hx + 1 + ox, hy - 3, hx + 5 + ox + (moving ? 3 : 0), hy - 12 + (moving ? 4 : i === 3 && anim === "idle" ? 2 : 0), col, 3), { depth: 1 });
      else if (q.ears === "pointed") pt(rm, (m, col) => m.poly([[hx - 2 + ox, hy - head * 0.35], [hx + 2 + ox, hy - head * 0.95], [hx + 4 + ox, hy - head * 0.25]], col), { depth: 1 });
      else if (q.ears === "round") pt(rm, (m, col) => m.ellipse(hx + 2 + ox, hy - head * 0.5, 2.8, 2.8, col), { depth: 1 });
    };
    if (q.antlers) antler(4, true);
    if (q.horns) horn(3, true);
    ear(3, true);
    pt(body, (m, col) => {
      m.ellipse(hx, hy, head / 2 + 1, head / 2, col);
      m.poly([[hx - 1, hy - head * 0.25], [hx - head * 0.5 - q.snout, hy + head * 0.05], [hx - head * 0.5 - q.snout, hy + head * 0.35], [hx, hy + head * 0.48]], col);
    });
    if (q.muzzle) pt(ramp(q.muzzle), (m, col) => m.ellipse(hx - head * 0.4 - q.snout * 0.6, hy + head * 0.25, q.snout * 0.6 + 1.5, head * 0.18 + 0.5, col), { outline: false, depth: 1 });
    ear(0, false);
    if (q.antlers) antler(0, false);
    if (q.horns) horn(0, false);
    const X = (x) => (flip ? 62 - x : x);
    eye(c, X(Math.round(hx - 2)), Math.round(hy - 2), q.eye);
    c.rect(X(Math.round(hx - head * 0.5 - q.snout)), Math.round(hy + 1), 2, 2, hex("#2a1a28"));
    if (q.tusks) pt(ramp("#f0e8d0"), (m, col) => { const tx0 = hx - head * 0.35 - q.snout * 0.5; m.line(tx0, hy + head * 0.38, tx0 - 3, hy + head * 0.3 - 2, col, 2); }, { depth: 1 });
  } else {
    const front = view === "down";
    const w = ht * 1.05;
    const legs = (dxs, phase, far, yo) => dxs.forEach((dx, k) => {
      const s = swing(phase + k * Math.PI), fy = 55 - yo - s.lift - hop, x = 32 + dx;
      pt(far ? dim(leg) : leg, (m, col) => m.line(x, by + ht * 0.1, x, fy - 1, col, legW));
      pt(far ? dim(paw) : paw, (m, col) => m.rect(Math.round(x - legW / 2 - 0.5), Math.round(fy - 1), legW + 1, 2, col), { depth: 1 });
    });
    legs([-w * 0.25, w * 0.25], Math.PI, true, 4);
    const headY = front
      ? by - neck * 0.35 - head * 0.2 + graze * Math.max(6, legLen * 0.7)
      : by - ht * 0.5 - neck * 0.45 + graze * 6;
    const headX = 32 + (anim === "idle" ? [0, 0, 1, 0][i] : 0);
    const antlers = () => q.antlers && [-1, 1].forEach((s) => pt(extra, (m, col) => {
      m.line(headX + s * 3, headY - 4, headX + s * 8, headY - 10, col, 2); m.line(headX + s * 8, headY - 10, headX + s * 8, headY - 15, col, 1); m.line(headX + s * 7, headY - 9, headX + s * 12, headY - 11, col, 1); m.line(headX + s * 6, headY - 8, headX + s * 3, headY - 13, col, 1);
    }, { depth: 1 }));
    const horns = () => q.horns && [-1, 1].forEach((s) => pt(extra, (m, col) => { m.line(headX + s * 3, headY - 4, headX + s * 8, headY - 9, col, 3); m.line(headX + s * 8, headY - 9, headX + s * 10, headY - 4, col, 2); }, { depth: 1 }));
    const ears = () => [-1, 1].forEach((s) => {
      if (q.ears === "long") pt(body, (m, col) => m.line(headX + s * 2, headY - 3, headX + s * 4, headY - 12 + (moving ? 3 : 0), col, 3), { depth: 1 });
      else if (q.ears === "pointed") pt(body, (m, col) => m.poly([[headX + s * head * 0.55, headY - head * 0.1], [headX + s * head * 0.5, headY - head * 0.9], [headX + s * head * 0.1, headY - head * 0.4]], col), { depth: 1 });
      else if (q.ears === "round") pt(body, (m, col) => m.ellipse(headX + s * head * 0.45, headY - head * 0.45, 2.8, 2.8, col), { depth: 1 });
    });
    const headShape = () => pt(body, (m, col) => m.ellipse(headX, headY, head * 0.55 + 1, head * 0.52 + 0.5, col), { depth: 3 });
    const bodyShape = () => pt(body, (m, col) => { m.ellipse(32, by, w / 2, ht / 2 + 1, col); if (q.hump) m.ellipse(32, by - ht * 0.45, w * 0.32, ht * 0.35, col); }, { depth: 3 });
    if (!front) { antlers(); horns(); ears(); headShape(); bodyShape(); legs([-w * 0.3, w * 0.3], 0, false, 0); }
    else {
      bodyShape();
      if (q.belly) pt(belly, (m, col) => m.ellipse(32, by + ht * 0.15, w * 0.28, ht * 0.32, col), { outline: false });
      legs([-w * 0.3, w * 0.3], 0, false, 0);
      antlers(); horns(); ears(); headShape();
      if (q.muzzle) pt(ramp(q.muzzle), (m, col) => m.ellipse(headX, headY + head * 0.25, head * 0.28 + 1, head * 0.22 + 0.5, col), { depth: 1 });
      eye(c, headX - head * 0.33 - 1, headY - 2, q.eye);
      eye(c, headX + head * 0.33 - 1, headY - 2, q.eye);
      c.rect(headX - 1, Math.round(headY + head * 0.2), 3, 2, hex("#2a1a28"));
      if (q.tusks) [-1, 1].forEach((s) => pt(ramp("#f0e8d0"), (m, col) => m.line(headX + s * 3, headY + head * 0.4, headX + s * 6, headY + head * 0.2, col, 2), { depth: 1 }));
    }
    if (!front) {
      if (q.tail === "bushy") { pt(body, (m, col) => m.ellipse(32 + (run ? Math.sin(ph) * 2 : 0), by + 4, 5, 9, col)); pt(belly, (m, col) => m.ellipse(32, by + 10, 3, 3, col)); }
      else if (q.tail === "long" || q.tail === "tuft") pt(body, (m, col) => m.line(32, by - 2, 32 + [0, 2, 0, -2][i % 4], by + ht * 0.6 + 4, col, 3));
      else if (q.tail === "short") pt(belly, (m, col) => m.ellipse(32, by - 1, 3.5, 4, col));
    }
  }
  return c;
}

const movePhase = (anim, i, n = 6) => (anim === "walk" || anim === "run" ? (i / n) * Math.PI * 2 : 0);

function scorpion(s, anim, i, dir) {
  const c = blank(), rm = ramp(s.body), ph = movePhase(anim, i);
  const moving = anim === "walk" || anim === "run";
  // authored facing down, rotated losslessly for other directions
  const t = blank(), pt = (r, fn, o) => part(t, r, fn, o);
  const snap = anim === "interact" ? [0, 4, 7, 2][i] : 0;
  for (let k = 0; k < 3; k++)
    for (const sd of [-1, 1]) {
      const w = moving ? Math.sin(ph + k * 2 + (sd > 0 ? Math.PI : 0)) * (anim === "run" ? 3 : 2) : 0;
      const y = 26 + k * 6;
      pt(dim(rm), (m, col) => { m.line(32 + sd * 6, y, 32 + sd * 14, y - 2 + w, col, 2); m.line(32 + sd * 14, y - 2 + w, 32 + sd * 18, y + 3 + w, col, 2); }, { depth: 1 });
    }
  pt(rm, (m, col) => { m.ellipse(32, 30, 9, 11, col); }, { depth: 3 });
  for (const y of [25, 30, 35]) t.line(26, y, 38, y, rm[1]);
  for (const sd of [-1, 1]) {
    const open = anim === "idle" ? [0, 1, 1, 0][i] : snap > 3 ? -1 : 0;
    pt(rm, (m, col) => m.line(32 + sd * 6, 38, 32 + sd * (13 - snap / 2), 43 + snap, col, 3), { depth: 1 });
    pt(rm, (m, col) => { const x = 32 + sd * (13 - snap / 2), y = 46 + snap; m.ellipse(x, y, 4.5, 4, col); m.line(x + sd * 2, y + 2, x + sd * (1 + open), y + 7, col, 2); m.line(x - sd * 2, y + 2, x - sd * (1 + open), y + 7, col, 2); }, { depth: 2 });
  }
  const curl = anim === "interact" ? [0, 6, 12, 3][i] : anim === "idle" ? [0, 0, 1, 1][i] : 0;
  [[32, 20, 4.5], [32, 14, 4], [32, 10 + curl * 0.3, 3.6], [32, 12 + curl, 3.6], [32, 18 + curl, 3.2]].forEach(([x, y, r]) => pt(ramp(s.tail), (m, col) => m.ellipse(x, y, r, r, col), { depth: 2 }));
  pt(ramp("#e8e0c0"), (m, col) => m.poly([[30, 20 + curl], [34, 20 + curl], [32, 27 + curl]], col), { depth: 1 });
  eye(t, 28, 36, "#c02830"); eye(t, 34, 36, "#c02830");
  c.ellipse(32, 46, 18, 10, [18, 14, 36, 60]);
  const rot = dir === "down" ? t : dir === "left" ? t.rot90(1) : dir === "up" ? t.rot90(1).rot90(1) : t.rot90(-1);
  c.blit(rot, 0, dir === "left" || dir === "right" ? 6 : dir === "up" ? 4 : 1);
  return c;
}

function toad(s, anim, i, dir) {
  const c = blank(), rm = ramp(s.body), view = dir === "down" || dir === "up" ? dir : "side", flip = dir === "right";
  const pt = (r, fn, o = {}) => part(c, r, fn, { flip, ...o });
  const moving = anim === "walk" || anim === "run";
  const hop = moving ? Math.round(Math.max(0, Math.sin(movePhase(anim, i))) * (anim === "run" ? 13 : 7)) : 0;
  const puff = anim === "idle" ? [0, 1, 2, 1][i] : anim === "interact" ? [0, 2, 3, 1][i] : 0;
  shadow(c, 16 - hop / 3, 4);
  const y = 46 - hop;
  if (view === "side") {
    pt(rm, (m, col) => { m.ellipse(42, y + 5, 8, 5, col); m.line(44, y + 7, hop ? 52 : 38, 54 - hop / 2, col, 4); m.ellipse(hop ? 52 : 36, 54 - hop / 2, 5, 2, col); });
    pt(rm, (m, col) => { m.ellipse(33, y, 14, 10, col); m.ellipse(23, y - 2, 9, 7.5, col); }, { depth: 4, grain: 0.08 });
    pt(ramp(s.belly), (m, col) => m.ellipse(23, y + 4, 8 + puff, 4 + puff, col), { depth: 2 });
    pt(rm, (m, col) => m.ellipse(23, y - 9, 4, 3.6, col), { depth: 1 });
    pt(rm, (m, col) => { m.line(27, y + 4, 24, 54 - hop, col, 3); m.ellipse(22, 54 - hop, 4, 1.8, col); }, { depth: 1 });
    eye(c, flip ? 40 : 22, y - 10, "#2a1a10");
    c.line(flip ? 48 : 15, y + 1, flip ? 40 : 23, y + 2, rm[0]);
    if (anim === "interact" && (i === 1 || i === 2)) pt(ramp("#e06a80"), (m, col) => { const e = i === 2 ? 4 : 10; m.line(15, y + 1, e, y - 2, col, 2); m.ellipse(e, y - 2, 2, 2, col); }, { depth: 1 });
  } else {
    for (const s2 of [-1, 1]) pt(dim(rm), (m, col) => { m.ellipse(32 + s2 * 14, y + 4, 6, 5, col); m.ellipse(32 + s2 * 17, 53 - hop / 2, 5, 2, col); });
    pt(rm, (m, col) => m.ellipse(32, y, 13 + puff / 2, 11, col), { depth: 4, grain: 0.08 });
    for (const s2 of [-1, 1]) pt(rm, (m, col) => m.ellipse(32 + s2 * 7, y - 10, 4.5, 4, col), { depth: 1 });
    if (view === "down") {
      pt(ramp(s.belly), (m, col) => m.ellipse(32, y + 4, 8 + puff, 5 + puff / 2, col));
      eye(c, 24, y - 11, "#2a1a10"); eye(c, 38, y - 11, "#2a1a10");
      c.line(23, y - 2, 41, y - 2, rm[0]);
      if (anim === "interact" && (i === 1 || i === 2)) pt(ramp("#e06a80"), (m, col) => { m.line(32, y - 1, 32, i === 2 ? 60 : 54, col, 2); m.ellipse(32, i === 2 ? 60 : 54, 2.4, 2, col); }, { depth: 1 });
    } else for (let n = 0; n < 9; n++) c.rect(24 + hash(n, 1) * 15, y - 6 + hash(n, 2) * 11, 2, 2, rm[1]);
    for (const s2 of [-1, 1]) pt(rm, (m, col) => { m.line(32 + s2 * 7, y + 5, 32 + s2 * 9, 54 - hop, col, 3); m.ellipse(32 + s2 * 10, 54 - hop, 4, 1.8, col); }, { depth: 1 });
  }
  return c;
}

function wisp(s, anim, i, dir) {
  const c = blank(), n = anim === "walk" || anim === "run" ? 6 : 4;
  const ph = (i / n) * Math.PI * 2;
  const trail = anim === "run" ? 2.6 : anim === "walk" ? 2 : 0.5;
  const v = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] }[dir];
  const x = 32, y = 32 + Math.round(Math.sin(ph) * 3);
  const flare = anim === "interact" ? [2, 5, 8, 3][i] : 0;
  shadow(c, 8, 3);
  c.ellipse(x, y, 16 + flare, 16 + flare, alpha(hex(s.body), 30)).ellipse(x, y, 11 + flare / 2, 11 + flare / 2, alpha(hex(s.body), 65));
  for (let k = 6; k >= 1; k--) c.ellipse(x - v[0] * k * trail * 1.3 + Math.sin(ph + k) * 2, y - v[1] * k * trail * 1.1 + k * (2.4 - trail * 0.4), Math.max(1, 6 - k * 0.8), Math.max(1, 6 - k * 0.8), alpha(hex(s.body), 210 - k * 25));
  c.ellipse(x, y, 7, 7, hex(s.body)).ellipse(x - 1, y - 1, 4.5, 4.5, hex(s.core));
  if (dir !== "up") {
    const ex = v[0] * 2;
    if (v[0] >= 0) c.rect(x + ex + 1, y - 2, 2, 3, hex("#103038"));
    if (v[0] <= 0) c.rect(x + ex - 3, y - 2, 2, 3, hex("#103038"));
  }
  for (let k = 0; k < 4; k++) { const a = ph + (k * Math.PI) / 2; c.rect(x + Math.cos(a) * (13 + flare), y + Math.sin(a) * (8 + flare / 2), 2, 2, hex(s.core)); }
  return c;
}

/** Hulking biped: stone golem, yeti, mire lurker */
function golem(s, anim, i, dir) {
  const c = blank(), rm = ramp(s.body), dark = dim(rm), view = dir === "down" || dir === "up" ? dir : "side", flip = dir === "right";
  const pt = (r, fn, o = {}) => part(c, r, fn, { flip, grain: s.grain, ...o });
  const ph = movePhase(anim, i), moving = anim === "walk" || anim === "run", run = anim === "run";
  const bob = anim === "idle" ? [0, 0, 1, 1][i] : moving ? Math.round(Math.abs(Math.sin(ph)) * (run ? 3 : 1.5)) : 0;
  const slam = anim === "interact" ? [-12, -16, 8, 4][i] : 0;
  shadow(c, 20, 5);
  const sw = moving ? Math.sin(ph) * (run ? 7 : 4) : 0;
  const lift = (p) => (moving ? Math.max(0, Math.cos(ph + p)) * (run ? 5 : 3) : 0);
  const rock = (m, col, x, y, rx, ry) => (s.angular ? m.poly([[x - rx, y - ry * 0.4], [x - rx * 0.4, y - ry], [x + rx * 0.6, y - ry], [x + rx, y - ry * 0.2], [x + rx * 0.7, y + ry], [x - rx * 0.6, y + ry]], col) : m.ellipse(x, y, rx, ry, col));
  if (view === "side") {
    pt(dark, (m, col) => rock(m, col, 37 + sw, 50 - lift(Math.PI), 5, 6));
    pt(dark, (m, col) => { rock(m, col, 36 + sw, 36 + bob + slam * 0.5, 4, 6); rock(m, col, 35 + sw * 1.6, 45 + bob + slam, 5, 5); });
    pt(rm, (m, col) => rock(m, col, 31 - sw, 50 - lift(0), 5, 6));
    pt(rm, (m, col) => rock(m, col, 33, 32 + bob, 12, 13), { depth: 4 });
    pt(rm, (m, col) => rock(m, col, 24 - (slam > 0 ? 2 : 0), 20 + bob, 8, 7), { depth: 3 });
    pt(rm, (m, col) => rock(m, col, 34 - sw, 34 + bob + slam * 0.5, 5, 7));
    pt(rm, (m, col) => rock(m, col, 31 - sw * 1.6 - Math.abs(slam), 45 + bob + slam * 0.9, 6, 6), { depth: 3 });
    eye(c, flip ? 43 : 19, 19 + bob, s.eye);
  } else {
    for (const sd of [-1, 1]) pt(rm, (m, col) => rock(m, col, 32 + sd * 7, 50 - lift(sd > 0 ? Math.PI : 0), 5, 6));
    const arms = () => { for (const sd of [-1, 1]) {
      const a = sd * sw, up = slam;
      pt(rm, (m, col) => rock(m, col, 32 + sd * 15, 33 + bob + up * 0.4 + a * 0.3, 5, 8));
      pt(rm, (m, col) => rock(m, col, 32 + sd * (17 - (up > 0 ? 6 : 0)), 45 + bob + up + a * 0.6, 6, 6), { depth: 3 });
    } };
    if (view === "up") arms();
    pt(rm, (m, col) => rock(m, col, 32, 33 + bob, 13, 13), { depth: 4 });
    pt(rm, (m, col) => rock(m, col, 32, 19 + bob, 8, 7), { depth: 3 });
    if (view === "down") { arms(); eye(c, 27, 18 + bob, s.eye); eye(c, 35, 18 + bob, s.eye); c.rect(29, 23 + bob, 7, 1, rm[0]); }
  }
  if (s.moss) for (let n = 0; n < 40; n++) { const x = 16 + Math.floor(hash(n, 7) * 32), y = 13 + bob + Math.floor(hash(n, 8) * 16); if (c.a(x, y) === 255) c.rect(x, y, 2, 1, hex(s.moss)); }
  if (s.rune && view !== "up") { const x = view === "down" ? 30 : flip ? 34 : 26, col = alpha(hex(s.rune), i % 2 ? 255 : 190); c.rect(x, 30 + bob, 5, 1, col).rect(x + 2, 28 + bob, 1, 8, col).rect(x, 34 + bob, 5, 1, col); }
  if (anim === "interact" && i === 2) for (let n = 0; n < 10; n++) c.rect(10 + n * 5, 55 - hash(n, 3) * 6, 3, 2, hex("#cbbba0"));
  return c;
}

function crow(s, anim, i, dir) {
  const c = blank(), rm = ramp(s.body), view = dir === "down" || dir === "up" ? dir : "side", flip = dir === "right";
  const pt = (r, fn, o = {}) => part(c, r, fn, { flip, ...o });
  const fly = anim === "run";
  const hop = anim === "walk" ? [0, 2, 3, 0, 2, 3][i] : fly ? 16 + [0, 1, 2, 2, 1, 0][i] : 0;
  const peck = anim === "interact" ? [3, 8, 8, 3][i] : anim === "idle" ? [0, 0, 1, 0][i] : 0;
  const flap = fly ? [-10, -6, 0, 7, 2, -6][i] : 0;
  shadow(c, fly ? 7 : 10, 3);
  const y = 47 - hop;
  if (view === "side") {
    if (!fly) for (const x of [31, 36]) c.line(flip ? 63 - x : x, y + 4, flip ? 64 - x : x - 1, 55 - hop, hex("#c89040"));
    pt(rm, (m, col) => m.poly([[38, y - 3], [51, y + 1], [49, y + 6], [37, y + 4]], col));
    if (fly) pt(dim(rm), (m, col) => m.poly([[30, y - 3], [40, y - 3], [42, y - 3 + flap * 1.2]], col));
    pt(rm, (m, col) => { m.ellipse(33, y, 9, 6.5, col); });
    pt(rm, (m, col) => m.ellipse(25 - peck * 0.3, y - 6 + peck, 5, 4.6, col));
    pt(ramp("#d89a3c"), (m, col) => m.poly([[21 - peck * 0.3, y - 8 + peck], [14 - peck * 0.3, y - 5 + peck * 1.2], [21 - peck * 0.3, y - 3 + peck]], col), { depth: 1 });
    pt(rm, (m, col) => m.poly(fly ? [[27, y - 2], [39, y - 1], [44, y + flap], [33, y + flap * 1.3]] : [[28, y - 4], [38, y - 3], [46, y + 3], [34, y + 3]], col), { depth: 2 });
    eye(c, flip ? 38 : 24 - Math.round(peck * 0.3), y - 8 + peck, s.eye);
  } else {
    if (!fly) for (const x of [29, 35]) c.line(x, y + 5, x, 55 - hop, hex("#c89040"));
    if (view === "up") pt(rm, (m, col) => m.poly([[28, y + 2], [36, y + 2], [37, y + 11], [27, y + 11]], col));
    for (const sd of [-1, 1]) pt(rm, (m, col) => m.poly(fly ? [[32 + sd * 5, y - 4], [32 + sd * 21, y + flap], [32 + sd * 14, y + 4 + flap * 0.5], [32 + sd * 5, y + 3]] : [[32 + sd * 4, y - 3], [32 + sd * 10, y + 1], [32 + sd * 7, y + 7], [32 + sd * 4, y + 4]], col));
    pt(rm, (m, col) => m.ellipse(32, y, 7, 7, col), { depth: 3 });
    pt(rm, (m, col) => m.ellipse(32, y - 8 + (view === "down" ? peck : peck / 2), 5.5, 5, col));
    if (view === "down") {
      pt(ramp("#d89a3c"), (m, col) => m.poly([[29, y - 7 + peck], [35, y - 7 + peck], [32, y - 1 + peck]], col), { depth: 1 });
      eye(c, 28, y - 10 + peck, s.eye); eye(c, 34, y - 10 + peck, s.eye);
    }
  }
  return c;
}

const Q = (o) => ({ len: 28, ht: 15, legLen: 12, legW: 3, neck: 10, head: 10, snout: 3, ears: "pointed", tail: "short", fur: true, ...o });
const make = (fn, spec) => (anim, i, dir) => fn(spec, anim, i, dir);
const sentinel = (anim, i, dir) => renderCharacter(SENTINEL, anim === "interact" ? "attack" : anim, anim === "interact" ? i + 1 : i, dir);

export const CREATURES = [
  { id: "deer", name: "Greenwood Stag", biome: "greenwood", behaviour: "passive", render: make(quadruped, Q({ body: "#b5793f", belly: "#ecd9b4", leg: "#96602f", paw: "#3d2a28", extra: "#d9c49a", antlers: true, len: 27, ht: 14, legLen: 15, neck: 13, spots: "#f4e4c0", muzzle: "#e8d4b0" })) },
  { id: "rabbit", name: "Meadow Rabbit", biome: "greenwood", behaviour: "passive", render: make(quadruped, Q({ body: "#b89c7c", belly: "#f2e9dc", len: 16, ht: 11, legLen: 5, neck: 4, head: 9, snout: 1, ears: "long", hop: true })) },
  { id: "fox", name: "Red Fox", biome: "greenwood", behaviour: "passive", render: make(quadruped, Q({ body: "#d8702c", belly: "#f6ead8", leg: "#5a3430", len: 23, ht: 11, legLen: 9, neck: 7, head: 10, snout: 4, tail: "bushy", muzzle: "#f6ead8" })) },
  { id: "boar", name: "Bristle Boar", biome: "greenwood", behaviour: "hostile", render: make(quadruped, Q({ body: "#7a5848", extra: "#3f2c30", leg: "#54383a", len: 30, ht: 18, legLen: 8, legW: 4, neck: 4, head: 13, snout: 4, tail: "tuft", mane: true, tusks: true, muzzle: "#b08478" })) },
  { id: "frost-wolf", name: "Frost Wolf", biome: "frostpeak", behaviour: "hostile", render: make(quadruped, Q({ body: "#9fb4cc", belly: "#eef6fc", leg: "#8098b4", len: 29, ht: 14, legLen: 12, neck: 8, head: 12, snout: 5, tail: "bushy", muzzle: "#eef6fc", eye: "#2a78c0" })) },
  { id: "snow-goat", name: "Snow Goat", biome: "frostpeak", behaviour: "passive", render: make(quadruped, Q({ body: "#e4e6ee", leg: "#b8bccc", paw: "#4a4658", extra: "#8a7460", len: 25, ht: 15, legLen: 11, neck: 9, head: 11, snout: 3, horns: true })) },
  { id: "snow-bear", name: "Snow Bear", biome: "frostpeak", behaviour: "hostile", render: make(quadruped, Q({ body: "#eae6dc", leg: "#d0ccc4", len: 34, ht: 21, legLen: 10, legW: 6, neck: 6, head: 14, snout: 4, ears: "round", muzzle: "#c8b8a8" })) },
  { id: "yeti", name: "Frostpeak Yeti", biome: "frostpeak", behaviour: "hostile", render: make(golem, { body: "#d4e2ee", eye: "#d83848", grain: 0.14, moss: "#ffffff" }) },
  { id: "camel", name: "Dune Camel", biome: "sunken-sands", behaviour: "passive", render: make(quadruped, Q({ body: "#cf9a5c", leg: "#b07c48", paw: "#6c4c38", len: 28, ht: 15, legLen: 16, neck: 14, head: 10, snout: 4, ears: "round", tail: "tuft", hump: true, muzzle: "#e4c08c" })) },
  { id: "sand-lizard", name: "Sand Lizard", biome: "sunken-sands", behaviour: "passive", render: make(quadruped, Q({ body: "#a8a04c", belly: "#e8dc98", len: 24, ht: 9, legLen: 5, neck: 4, head: 9, snout: 4, ears: "none", tail: "long", fur: false, spots: "#d8602c" })) },
  { id: "scorpion", name: "Dune Scorpion", biome: "sunken-sands", behaviour: "hostile", render: make(scorpion, { body: "#b4603c", tail: "#8c4438" }) },
  { id: "bog-toad", name: "Bog Toad", biome: "hollow-marsh", behaviour: "passive", render: make(toad, { body: "#6c8a42", belly: "#d8cc84" }) },
  { id: "marsh-wisp", name: "Marsh Wisp", biome: "hollow-marsh", behaviour: "spirit", render: make(wisp, { body: "#5ce0c0", core: "#e8fff4" }) },
  { id: "mire-lurker", name: "Mire Lurker", biome: "hollow-marsh", behaviour: "hostile", render: make(golem, { body: "#5c5440", eye: "#d8f040", grain: 0.12, moss: "#7c9c40" }) },
  { id: "stone-golem", name: "Ruin Golem", biome: "forgotten-kingdom", behaviour: "hostile", render: make(golem, { body: "#8a8694", eye: "#58e8d0", grain: 0.07, angular: true, moss: "#6c8848", rune: "#7cf8e0" }) },
  { id: "sentinel", name: "Hollow Sentinel", biome: "forgotten-kingdom", behaviour: "hostile", render: sentinel },
  { id: "shadow-hound", name: "Shadow Hound", biome: "forgotten-kingdom", behaviour: "hostile", render: make(quadruped, Q({ body: "#4a3e60", leg: "#362c48", len: 28, ht: 14, legLen: 12, neck: 8, head: 12, snout: 5, tail: "long", eye: "#e8404c" })) },
  { id: "crow", name: "Keep Crow", biome: "forgotten-kingdom", behaviour: "passive", render: make(crow, { body: "#3a3854", eye: "#c02830" }) },
];

export function creatureSheet(cr) {
  const sheet = new Cv(6 * CFRAME, CANIMS.length * 4 * CFRAME);
  const anims = {};
  CANIMS.forEach((a, ai) =>
    DIRS.forEach((dir, di) => {
      const row = ai * 4 + di;
      const frames = [];
      for (let i = 0; i < a.frames; i++) {
        sheet.blit(cr.render(a.name, i, dir), i * CFRAME, row * CFRAME);
        frames.push(row * 6 + i);
      }
      anims[`${a.name}-${dir}`] = { frames, frameRate: a.fps, repeat: a.repeat };
    }),
  );
  return { sheet, anims };
}
