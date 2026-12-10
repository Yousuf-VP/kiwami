// HandFilter.js — timestamp-aware One-Euro filter over a vector of channels.
// Reference: Casiez, Roussel, Vogel, "1€ Filter" (CHI 2012). Smooth when slow, responsive when fast.
import { PARENT } from './utils.js';

const TWO_PI = Math.PI * 2;
const alphaFor = (cutoff, dt) => {
  const tau = 1 / (TWO_PI * Math.max(cutoff, 1e-4));
  return 1 / (1 + tau / dt);
};

export class OneEuroVec {
  /**
   * @param {number} n channel count
   * @param {{minCutoff:number|Float32Array, beta:number|Float32Array, dCutoff:number}} p
   */
  constructor(n, p) {
    this.n = n;
    this.minCutoff = p.minCutoff; this.beta = p.beta; this.dCutoff = p.dCutoff;
    this.x = new Float32Array(n);   // filtered value
    this.dx = new Float32Array(n);  // filtered derivative (units / second)
    this.t = -1; this.ready = false;
  }
  reset() { this.ready = false; this.dx.fill(0); }
  /** @param {Float32Array} v raw values  @param {number} tSec monotonic time in seconds */
  filter(v, tSec) {
    const n = this.n, x = this.x, dx = this.dx;
    if (!this.ready) {
      for (let i = 0; i < n; i++) { x[i] = v[i]; dx[i] = 0; }
      this.t = tSec; this.ready = true; return x;
    }
    let dt = tSec - this.t;
    if (dt <= 1e-4) return x;           // duplicate / out-of-order timestamp: ignore
    if (dt > 0.25) dt = 0.25;           // long gap: behave as a fresh-ish sample, avoid huge derivatives
    this.t = tSec;
    const aD = alphaFor(this.dCutoff, dt);
    const mc = this.minCutoff, bt = this.beta;
    const mcArr = typeof mc !== 'number', btArr = typeof bt !== 'number';
    for (let i = 0; i < n; i++) {
      const raw = (v[i] - x[i]) / dt;
      dx[i] += (raw - dx[i]) * aD;
      const cutoff = (mcArr ? mc[i] : mc) + (btArr ? bt[i] : bt) * Math.abs(dx[i]);
      x[i] += (v[i] - x[i]) * alphaFor(cutoff, dt);
    }
    return x;
  }
}

/** Running estimate of the player's real bone lengths (metres, tracker space). */
export function updateBoneLengths(ch, L, alpha) {
  for (let k = 1; k < 21; k++) {
    const p = PARENT[k];
    const px = p === 0 ? 0 : ch[3 * p], py = p === 0 ? 0 : ch[3 * p + 1], pz = p === 0 ? 0 : ch[3 * p + 2];
    const dx = ch[3 * k] - px, dy = ch[3 * k + 1] - py, dz = ch[3 * k + 2] - pz;
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (!(len > 1e-4)) continue;
    if (L[k] === 0) L[k] = len;
    else if (len > L[k] * 0.5 && len < L[k] * 1.7) L[k] += (len - L[k]) * alpha; // ignore wild outliers
  }
}

/**
 * Rebuild offsets from the wrist outward keeping the measured DIRECTION of every bone
 * but replacing its LENGTH by the stable running estimate. Prevents stretched/tiny fingers.
 */
export function lockBoneLengths(ch, L, out) {
  out[0] = 0; out[1] = 0; out[2] = 0;
  for (let k = 1; k < 21; k++) {
    const p = PARENT[k];
    const rpx = p === 0 ? 0 : ch[3 * p], rpy = p === 0 ? 0 : ch[3 * p + 1], rpz = p === 0 ? 0 : ch[3 * p + 2];
    let dx = ch[3 * k] - rpx, dy = ch[3 * k + 1] - rpy, dz = ch[3 * k + 2] - rpz;
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (len > 1e-6) { dx /= len; dy /= len; dz /= len; } else { dx = 0; dy = 1; dz = 0; }
    const l = L[k] > 0 ? L[k] : len;
    out[3 * k] = out[3 * p] + dx * l;
    out[3 * k + 1] = out[3 * p + 1] + dy * l;
    out[3 * k + 2] = out[3 * p + 2] + dz * l;
  }
}
