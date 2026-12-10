// utils.js — shared constants, math helpers, logger and a tiny event emitter.
// No dependencies (no THREE) so every math-only module stays testable in Node.

export const LM = Object.freeze({
  WRIST: 0,
  THUMB_CMC: 1, THUMB_MCP: 2, THUMB_IP: 3, THUMB_TIP: 4,
  INDEX_MCP: 5, INDEX_PIP: 6, INDEX_DIP: 7, INDEX_TIP: 8,
  MIDDLE_MCP: 9, MIDDLE_PIP: 10, MIDDLE_DIP: 11, MIDDLE_TIP: 12,
  RING_MCP: 13, RING_PIP: 14, RING_DIP: 15, RING_TIP: 16,
  PINKY_MCP: 17, PINKY_PIP: 18, PINKY_DIP: 19, PINKY_TIP: 20,
});

// Parent of every landmark in the kinematic tree (parent index is always < child index).
export const PARENT = Object.freeze([-1, 0, 1, 2, 3, 0, 5, 6, 7, 0, 9, 10, 11, 0, 13, 14, 15, 0, 17, 18, 19]);

export const FINGER_NAMES = Object.freeze(['thumb', 'index', 'middle', 'ring', 'pinky']);
export const FINGER_JOINTS = Object.freeze([
  Object.freeze([1, 2, 3, 4]),
  Object.freeze([5, 6, 7, 8]),
  Object.freeze([9, 10, 11, 12]),
  Object.freeze([13, 14, 15, 16]),
  Object.freeze([17, 18, 19, 20]),
]);

// 20 skeleton edges (parent -> child) + 4 palm "web" edges that give the hand a solid palm.
export const SKELETON_EDGES = Object.freeze((() => {
  const e = [];
  for (let k = 1; k < 21; k++) e.push([PARENT[k], k]);
  return e;
})());
export const PALM_EDGES = Object.freeze([[2, 5], [5, 9], [9, 13], [13, 17]]);

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (lo, hi, x) => {
  const t = clamp((x - lo) / (hi - lo), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Distance between landmarks i and j in a flat Float32Array(63). */
export function dist(P, i, j) {
  const dx = P[3 * i] - P[3 * j], dy = P[3 * i + 1] - P[3 * j + 1], dz = P[3 * i + 2] - P[3 * j + 2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/** cos of the angle between vector (a->b) and vector (c->d). */
export function cosBetween(P, a, b, c, d) {
  const ux = P[3 * b] - P[3 * a], uy = P[3 * b + 1] - P[3 * a + 1], uz = P[3 * b + 2] - P[3 * a + 2];
  const vx = P[3 * d] - P[3 * c], vy = P[3 * d + 1] - P[3 * c + 1], vz = P[3 * d + 2] - P[3 * c + 2];
  const lu = Math.sqrt(ux * ux + uy * uy + uz * uz), lv = Math.sqrt(vx * vx + vy * vy + vz * vz);
  if (lu < 1e-9 || lv < 1e-9) return 1;
  return (ux * vx + uy * vy + uz * vz) / (lu * lv);
}

export function deepMerge(base, over) {
  if (over == null) return base;
  const out = Array.isArray(base) ? base.slice() : { ...base };
  for (const k of Object.keys(over)) {
    const v = over[k];
    if (v && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype &&
        base && typeof base[k] === 'object' && base[k] !== null && !Array.isArray(base[k]) &&
        Object.getPrototypeOf(base[k]) === Object.prototype) {
      out[k] = deepMerge(base[k], v);
    } else if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

export class Emitter {
  constructor() { this._h = new Map(); }
  on(type, fn) {
    if (typeof fn !== 'function') return () => {};
    let s = this._h.get(type);
    if (!s) this._h.set(type, (s = new Set()));
    s.add(fn);
    return () => this.off(type, fn);
  }
  off(type, fn) { const s = this._h.get(type); if (s) s.delete(fn); }
  emit(type, payload) {
    const s = this._h.get(type);
    if (!s) return;
    for (const fn of Array.from(s)) {
      try { fn(payload); } catch (e) { console.error('[SPELL-REALM HANDS] listener for "' + type + '" threw', e); }
    }
  }
  clear() { this._h.clear(); }
}

const PREFIX = '[SPELL-REALM HANDS]';
/** Logger with a "once per key" and a rate-limited variant so nothing spams per frame. */
export function makeLogger(getDebug) {
  const seen = new Map();
  return {
    info: (...a) => console.log(PREFIX, ...a),
    warn: (...a) => console.warn(PREFIX, ...a),
    error: (...a) => console.error(PREFIX, ...a),
    debug: (...a) => { if (getDebug()) console.debug(PREFIX, ...a); },
    /** Logs at most once per `everyMs` for the given key. */
    limited(key, everyMs, level, ...a) {
      const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
      const last = seen.get(key) || -1e12;
      if (now - last < everyMs) return;
      seen.set(key, now);
      (console[level] || console.log)(PREFIX, ...a);
    },
  };
}
