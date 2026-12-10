// SyntheticHands.js — procedural fake MediaPipe results (normalised image landmarks + metric world landmarks)
// built from a simple anatomical hand model. Used by the Node tests and the demo's "Simulate" button so the
// whole pipeline can be exercised without a webcam. It reproduces MediaPipe's conventions:
//   image x right / y down, world x right / y down / z away from the camera, handedness labels assume a MIRRORED image.
import { webcamFocal } from './HandPose.js';

const MCP = [[-0.030, 0.090], [-0.008, 0.095], [0.014, 0.088], [0.035, 0.077]];            // index..pinky (right hand, palm to camera, fingers up)
const LEN = [[0.043, 0.025, 0.020], [0.048, 0.028, 0.022], [0.044, 0.026, 0.021], [0.034, 0.019, 0.019]];
const SPREAD = [-0.12, 0, 0.1, 0.22];
const CURL = [1.45, 1.7, 1.0];
const THUMB_OPEN = [[-0.015, 0.015, 0], [-0.038, 0.040, -0.006], [-0.052, 0.062, -0.010], [-0.062, 0.082, -0.012]];
const THUMB_FIST = [[-0.015, 0.015, 0], [-0.030, 0.040, -0.020], [-0.010, 0.050, -0.032], [0.008, 0.055, -0.032]];

/** Hand in "player axes" (X right, Y up, Z toward player; palm normal = -Z), wrist at origin. Returns 21 [x,y,z]. */
export function buildHand({ curl = [0, 0, 0, 0, 0], pinch = 0, spread = 1, mirror = false } = {}) {
  const P = new Array(21);
  P[0] = [0, 0, 0];
  const th = THUMB_OPEN.map((o, i) => o.map((v, k) => v + (THUMB_FIST[i][k] - v) * curl[0]));
  for (let i = 0; i < 4; i++) P[1 + i] = th[i];
  const tips = [];
  for (let f = 0; f < 4; f++) {
    let [x, y] = MCP[f], z = 0, phi = 0;
    const sp = SPREAD[f] * spread, c = curl[f + 1];
    const base = 5 + f * 4;
    P[base] = [x, y, z];
    for (let j = 0; j < 3; j++) {
      phi += CURL[j] * c;
      const dx = Math.sin(sp) * Math.cos(phi), dy = Math.cos(sp) * Math.cos(phi), dz = -Math.sin(phi);
      x += dx * LEN[f][j]; y += dy * LEN[f][j]; z += dz * LEN[f][j];
      P[base + 1 + j] = [x, y, z];
    }
    tips.push(P[base + 3]);
  }
  if (pinch > 0) {                                  // length-preserving FABRIK: thumb chain reaches for the index tip
    const chain = [1, 2, 3, 4].map((i) => P[i].slice()), target = tips[0];
    const L = [0, 1, 2].map((i) => Math.hypot(chain[i + 1][0] - chain[i][0], chain[i + 1][1] - chain[i][1], chain[i + 1][2] - chain[i][2]));
    const root = chain[0].slice();
    const place = (a, b, l) => { const d = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], n = Math.hypot(d[0], d[1], d[2]) || 1; return [b[0] + d[0] / n * l, b[1] + d[1] / n * l, b[2] + d[2] / n * l]; };
    for (let it = 0; it < 16; it++) {
      chain[3] = target.slice();
      for (let i = 2; i >= 0; i--) chain[i] = place(chain[i], chain[i + 1], L[i]);
      chain[0] = root.slice();
      for (let i = 1; i < 4; i++) chain[i] = place(chain[i], chain[i - 1], L[i - 1]);
    }
    for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) P[1 + i][k] += (chain[i][k] - P[1 + i][k]) * pinch;
  }
  if (mirror) for (const p of P) p[0] = -p[0];
  return P;
}

const rotY = (p, a) => [p[0] * Math.cos(a) + p[2] * Math.sin(a), p[1], -p[0] * Math.sin(a) + p[2] * Math.cos(a)];
const rotX = (p, a) => [p[0], p[1] * Math.cos(a) - p[2] * Math.sin(a), p[1] * Math.sin(a) + p[2] * Math.cos(a)];
const rotZ = (p, a) => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a), p[2]];

export class SyntheticHandSource {
  constructor({ aspect = 4 / 3, vfovDeg = 50, noise = 0, mirroredLabels = true } = {}) {
    this.aspect = aspect; this.vfov = vfovDeg; this.noise = noise; this._seed = 1234567;
    this.mirroredLabels = mirroredLabels;
  }
  _rnd() { this._seed = (this._seed * 1664525 + 1013904223) >>> 0; return (this._seed / 4294967296) - 0.5; }

  /**
   * @param {Array<{side:'left'|'right', x:number, y:number, d:number, yaw?:number, pitch?:number, roll?:number,
   *                curl?:number[], pinch?:number, spread?:number}>} poses  x,y = wrist position in the image (0..1), d = metres
   * @returns raw HandLandmarker-like result
   */
  generate(poses) {
    const f = webcamFocal(this.vfov), out = { landmarks: [], worldLandmarks: [], handedness: [] };
    for (const p of poses) {
      const isRight = p.side === 'right';
      let H = buildHand({ curl: p.curl, pinch: p.pinch, spread: p.spread, mirror: !isRight });
      H = H.map((q) => rotZ(rotX(rotY(q, p.yaw || 0), p.pitch || 0), p.roll || 0));
      // webcam frame: x image-right, y image-down, z away. Player axes -> webcam axes = (-x, -y, +z)
      const W = [(p.x - 0.5) * this.aspect * p.d / f, (p.y - 0.5) * p.d / f, p.d];
      const pts = H.map((q) => [W[0] - q[0], W[1] - q[1], W[2] + q[2]]);
      const cen = [0, 0, 0]; for (const q of pts) { cen[0] += q[0] / 21; cen[1] += q[1] / 21; cen[2] += q[2] / 21; }
      const n = this.noise;
      out.landmarks.push(pts.map((q) => ({
        x: 0.5 + (q[0] * f) / (this.aspect * q[2]) + n * 0.01 * this._rnd(),
        y: 0.5 + (q[1] * f) / q[2] + n * 0.01 * this._rnd(),
        z: (q[2] - W[2]) * f / (this.aspect * W[2]),
      })));
      out.worldLandmarks.push(pts.map((q) => ({
        x: q[0] - cen[0] + n * 0.002 * this._rnd(), y: q[1] - cen[1] + n * 0.002 * this._rnd(), z: q[2] - cen[2] + n * 0.002 * this._rnd(),
      })));
      // MediaPipe labels assume a mirrored image: for an unmirrored feed the label is the OPPOSITE physical hand.
      const label = this.mirroredLabels ? (isRight ? 'Left' : 'Right') : (isRight ? 'Right' : 'Left');
      out.handedness.push([{ categoryName: label, score: 0.97 }]);
    }
    return out;
  }

  /** Looping demo script (≈16 s): open → point → fist → pinch → hand hidden → open, with motion. */
  demoScript() {
    return (t) => {
      const s = (t / 1000) % 16;
      const sw = Math.sin(t / 1000 * 1.3);
      const mk = (side, ph) => {
        const u = (s + ph) % 16;
        const base = { side, x: side === 'right' ? 0.33 + 0.05 * sw : 0.67 - 0.05 * sw, y: 0.62 + 0.04 * Math.cos(t / 900), d: 0.5 + 0.08 * Math.sin(t / 1700 + ph) };
        base.yaw = (side === 'right' ? 0.25 : -0.25) + 0.2 * Math.sin(t / 1100); base.roll = (side === 'right' ? -0.15 : 0.15); base.pitch = -0.15 + 0.2 * Math.sin(t / 1400);
        if (u < 4) base.curl = [0, 0, 0, 0, 0];
        else if (u < 7) base.curl = [0.9, 0, 1, 1, 1];
        else if (u < 10) base.curl = [1, 1, 1, 1, 1];
        else if (u < 13) { base.curl = [0.2, 0.8, 0.05, 0.05, 0.05]; base.pinch = 1; }
        else if (u < 14.3) return null;                      // hand temporarily hidden
        else base.curl = [0, 0, 0, 0, 0];
        return base;
      };
      const poses = [mk('right', 0), mk('left', 1.5)].filter(Boolean);
      return poses.length ? this.generate(poses) : { landmarks: [], worldLandmarks: [], handedness: [] };
    };
  }
}
