// HandPose.js — 3D reconstruction. Pure math (no THREE).
//
// Channel layout of a "measurement" (Float32Array(63)):
//   [0] wrist x in the image (0..1)   [1] wrist y in the image (0..1)   [2] estimated webcam→hand distance (m)
//   [3k..3k+2] for k=1..20: offset of landmark k from the wrist in metres, already rotated into the
//              player's frame: X right, Y up, Z toward the player (so "forward" is -Z).
//
// Axis derivation (webcam faces the player, image is NOT flipped):
//   MediaPipe world axes: x → image right, y → image down, z → away from the webcam, metres.
//   Player's right = image LEFT, up = image UP, forward (toward the screen) = toward the webcam.
//   => player frame = (-x, -y, +z): a proper 180° rotation about the optical axis (determinant +1, so no
//   mirroring of the hand and left/right chirality is preserved).
import { PARENT, clamp } from './utils.js';

export const webcamFocal = (vfovDeg) => 0.5 / Math.tan((vfovDeg * Math.PI) / 360); // focal length in image-heights

/**
 * Fill `out` from a raw MediaPipe detection.
 * Distance uses similar triangles over all bones: d = f · Σ(true bone length in the image plane) / Σ(imaged length).
 * Using the in-plane part of the world-space bone keeps it valid when the palm is foreshortened.
 * @returns {boolean} false if the detection is unusable
 */
export function measureChannels(lm, wl, aspect, vfovDeg, out) {
  if (!lm || !wl || lm.length < 21 || wl.length < 21) return false;
  const f = webcamFocal(vfovDeg);
  let num = 0, den = 0;
  for (let k = 1; k < 21; k++) {
    const p = PARENT[k];
    const wlen = Math.hypot(wl[k].x - wl[p].x, wl[k].y - wl[p].y);
    const il = Math.hypot((lm[k].x - lm[p].x) * aspect, lm[k].y - lm[p].y);
    if (wlen > 0.012 && il > 1e-4) { num += wlen; den += il; }
  }
  if (den < 1e-4) return false;
  const d = (f * num) / den;
  out[0] = lm[0].x; out[1] = lm[0].y; out[2] = d;
  for (let k = 1; k < 21; k++) {
    out[3 * k] = -(wl[k].x - wl[0].x);
    out[3 * k + 1] = -(wl[k].y - wl[0].y);
    out[3 * k + 2] = wl[k].z - wl[0].z;
  }
  for (let i = 0; i < 63; i++) if (!Number.isFinite(out[i])) return false;
  return true;
}

/**
 * Map a (smoothed, bone-locked) tracker-space hand into the camera space of the game camera
 * (X right, Y up, -Z forward). Everything here is configurable through `map`.
 * @param {Float32Array} ch  channels, `ch[0..2]` = wrist (img x, img y, distance), rest = offsets
 * @param {object} ctx       {webcamAspect, camVFovDeg, camAspect, d0, cx, cy}
 * @param {Float32Array} out landmark positions (21 × 3) in camera space
 */
export function mapToCamera(ch, map, ctx, out) {
  const f = webcamFocal(map.webcamVFovDeg);
  const s = map.worldScale, dd = map.depth, lat = map.lateral;
  const d = clamp(ch[2], dd.minTracked, dd.maxTracked);

  // Metric position of the wrist relative to the webcam axis (X image-right, Y up) at its real distance.
  const Xm = (ch[0] - 0.5) * ctx.webcamAspect * d / f;
  const Ym = -(ch[1] - 0.5) * d / f;
  const Xm0 = (ctx.cx - 0.5) * ctx.webcamAspect * ctx.d0 / f;
  const Ym0 = -(ctx.cy - 0.5) * ctx.d0 / f;

  // Depth: nearer to the webcam == further into the scene.
  const zFwd = clamp(dd.restZ + (ctx.d0 - d) * dd.gain, dd.minZ, dd.maxZ) * s;
  let gx = -(Xm - Xm0) * lat.gain * s;              // image-right is the player's left
  let gy = (lat.restY + (Ym - Ym0) * lat.gain) * s;
  const gz = -zFwd;

  // Keep the wrist inside the visible frustum at its depth.
  const halfH = Math.tan((ctx.camVFovDeg * Math.PI) / 360) * zFwd;
  const halfW = halfH * ctx.camAspect;
  gx = clamp(gx, -halfW * map.frustumMargin, halfW * map.frustumMargin);
  gy = clamp(gy, -halfH * map.frustumMargin, halfH * map.frustumMargin * 0.7);

  const th = -(map.tiltDeg * Math.PI) / 180, c = Math.cos(th), sn = Math.sin(th);
  const sc = map.handScale * s;
  out[0] = gx; out[1] = gy; out[2] = gz;
  let maxZ = gz;
  for (let k = 1; k < 21; k++) {
    const x = ch[3 * k], y = ch[3 * k + 1], z = ch[3 * k + 2];
    const ry = y * c - z * sn, rz = y * sn + z * c;     // pitch about X
    out[3 * k] = gx + x * sc;
    out[3 * k + 1] = gy + ry * sc;
    const oz = gz + rz * sc;
    out[3 * k + 2] = oz;
    if (oz > maxZ) maxZ = oz;
  }
  // Never let any landmark end up at/behind the camera plane.
  const lim = -map.nearGuard * s;
  if (maxZ > lim) { const sh = maxZ - lim; for (let k = 0; k < 21; k++) out[3 * k + 2] -= sh; }
}

/**
 * Palm frame from landmarks (camera space). Output basis follows the "identity = right hand, palm down,
 * fingers forward" convention for both hands:   +X = across the palm (right-hand-like), +Y = back of the hand,
 * -Z = fingers.   `normal` points OUT of the palm.
 * @returns {boolean} false when degenerate
 */
export function palmFrame(P, isRight, o) {
  // forward: wrist → mean(index, middle, ring MCP)
  let fx = (P[15] + P[27] + P[39]) / 3 - P[0];
  let fy = (P[16] + P[28] + P[40]) / 3 - P[1];
  let fz = (P[17] + P[29] + P[41]) / 3 - P[2];
  let l = Math.hypot(fx, fy, fz); if (l < 1e-6) return false;
  fx /= l; fy /= l; fz /= l;
  // side: index MCP → pinky MCP
  const sx = P[51] - P[15], sy = P[52] - P[16], sz = P[53] - P[17];
  // normal = f × s (right hand) or s × f (left hand)
  let nx, ny, nz;
  if (isRight) { nx = fy * sz - fz * sy; ny = fz * sx - fx * sz; nz = fx * sy - fy * sx; }
  else { nx = sy * fz - sz * fy; ny = sz * fx - sx * fz; nz = sx * fy - sy * fx; }
  l = Math.hypot(nx, ny, nz); if (l < 1e-8) return false;
  nx /= l; ny /= l; nz /= l;
  // basis: Z = -f, Y = -n, X = Y × Z = n × f
  o.forward[0] = fx; o.forward[1] = fy; o.forward[2] = fz;
  o.normal[0] = nx; o.normal[1] = ny; o.normal[2] = nz;
  o.x[0] = ny * fz - nz * fy; o.x[1] = nz * fx - nx * fz; o.x[2] = nx * fy - ny * fx;
  o.y[0] = -nx; o.y[1] = -ny; o.y[2] = -nz;
  o.z[0] = -fx; o.z[1] = -fy; o.z[2] = -fz;
  // palm centre
  o.center[0] = (P[0] + P[15] + P[27] + P[39] + P[51]) / 5;
  o.center[1] = (P[1] + P[16] + P[28] + P[40] + P[52]) / 5;
  o.center[2] = (P[2] + P[17] + P[29] + P[41] + P[53]) / 5;
  o.size = Math.hypot(P[27] - P[0], P[28] - P[1], P[29] - P[2]);
  return true;
}

export function makePalmFrameBuffer() {
  return { forward: [0, 0, 0], normal: [0, 0, 0], x: [0, 0, 0], y: [0, 0, 0], z: [0, 0, 0], center: [0, 0, 0], size: 0 };
}
