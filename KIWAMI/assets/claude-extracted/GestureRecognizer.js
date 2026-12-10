// GestureRecognizer.js — landmark-geometry gestures. Works on camera-space landmarks (Float32Array(63));
// every measure is normalised by palm length so it is independent of hand size and distance.
//
// Single hand: open palm, fist, pinch, pointing, per-finger extension.
// Two hands:   Namaste (prayer) and finger-lock (interlaced fingers).
import { FINGER_NAMES, FINGER_JOINTS, clamp, smoothstep, dist, cosBetween } from './utils.js';

function fingerExtension(P, j, palmLen) {
  const [mcp, pip, dip, tip] = j;
  const c1 = cosBetween(P, 0, mcp, mcp, pip);
  const c2 = cosBetween(P, mcp, pip, pip, dip);
  const c3 = cosBetween(P, pip, dip, dip, tip);
  const straight = clamp(((c1 * 0.3 + c2 * 0.4 + c3 * 0.3) - 0.25) / 0.7, 0, 1);
  const reach = dist(P, 0, tip) / Math.max(dist(P, 0, mcp), 1e-6);
  const reachScore = clamp((reach - 1.05) / 0.7, 0, 1);
  return 0.6 * straight + 0.4 * reachScore;
}

function thumbExtension(P, palmLen) {
  const c1 = cosBetween(P, 1, 2, 2, 3);
  const c2 = cosBetween(P, 2, 3, 3, 4);
  const straight = clamp(((c1 + c2) / 2 - 0.35) / 0.6, 0, 1);
  const open = clamp((dist(P, 4, 5) / palmLen - 0.5) / 0.5, 0, 1);
  return 0.5 * straight + 0.5 * open;
}

export class HandGestureTracker {
  /** @param {object} state HandState (its gesture / pinch / fingers objects are written to) */
  constructor(state, cfg, emit) {
    this.s = state; this.cfg = cfg; this.emit = emit;
    this.candidate = 'none'; this.candSince = 0;
    this.pinchEnterT = null; this.pinchExitT = null;
    this.ext = new Float32Array(5);
  }
  reset(now) {
    const g = this.s.gesture;
    if (g.name !== 'none') this._switch('none', 0, now);
    this.s.pinch.active = false; this.s.pinch.strength = 0;
    this.pinchEnterT = this.pinchExitT = null; this.candidate = 'none';
  }

  update(now, tracking) {
    const s = this.s;
    if (!s.present) { this.reset(now); return; }
    if (!tracking) return;                       // hold last gesture state while briefly lost
    const P = s.lm, cfg = this.cfg;
    const palmLen = Math.max(dist(P, 0, 9), 1e-6);

    // --- finger extension (with hysteresis on the boolean) ---
    for (let i = 0; i < 5; i++) {
      const e = i === 0 ? thumbExtension(P, palmLen) : fingerExtension(P, FINGER_JOINTS[i], palmLen);
      this.ext[i] = e;
      const f = s.fingers[FINGER_NAMES[i]];
      f.extension = e;
      const was = f.extended;
      if (!was && e > 0.62) f.extended = true; else if (was && e < 0.42) f.extended = false;
      if (f.extended !== was) this.emit('finger', { side: s.side, finger: FINGER_NAMES[i], extended: f.extended, extension: e });
    }
    const e = this.ext;
    const max4 = Math.max(e[1], e[2], e[3], e[4]), min4 = Math.min(e[1], e[2], e[3], e[4]);

    // --- pinch (thumb tip ↔ index tip) with time-based hysteresis ---
    const ratio = dist(P, 4, 8) / palmLen;
    const p = s.pinch;
    p.ratio = ratio;
    p.strength = 1 - clamp((ratio - 0.22) / 0.48, 0, 1);
    if (!p.active) {
      if (ratio < cfg.pinchEnterRatio && e[1] > 0.05) {
        if (this.pinchEnterT === null) this.pinchEnterT = now;
        if (now - this.pinchEnterT >= cfg.pinchEnterMs) { p.active = true; this.pinchEnterT = null; this.pinchExitT = null; }
      } else this.pinchEnterT = null;
    } else if (ratio > cfg.pinchExitRatio) {
      if (this.pinchExitT === null) this.pinchExitT = now;
      if (now - this.pinchExitT >= cfg.pinchExitMs) { p.active = false; this.pinchExitT = null; }
    } else this.pinchExitT = null;

    // --- candidate scores ---
    const sc = s.gesture.scores;
    sc.fist = 1 - smoothstep(0.1, 0.45, max4);
    sc.open = smoothstep(0.45, 0.8, min4) * (0.6 + 0.4 * smoothstep(0.2, 0.6, e[0]));
    sc.point = smoothstep(0.55, 0.85, e[1]) * (1 - smoothstep(0.25, 0.55, Math.max(e[2], e[3], e[4])));
    sc.pinch = p.active ? Math.max(p.strength, 0.6) : p.strength * 0.5;

    let cand = 'none', conf = 0;
    if (p.active) { cand = 'pinch'; conf = sc.pinch; }
    else {
      const m = cfg.minConfidence;
      if (sc.point >= m && sc.point >= sc.fist && sc.point >= sc.open) { cand = 'point'; conf = sc.point; }
      else if (sc.fist >= m && sc.fist >= sc.open) { cand = 'fist'; conf = sc.fist; }
      else if (sc.open >= m) { cand = 'open_palm'; conf = sc.open; }
    }

    // --- debounce: a new gesture must persist enterMs; dropping to none must persist exitMs ---
    const g = s.gesture;
    if (cand !== this.candidate) { this.candidate = cand; this.candSince = now; }
    const need = cand === 'none' ? cfg.exitMs : cfg.enterMs;
    if (cand !== g.name && now - this.candSince >= need) this._switch(cand, conf, now);
    else if (cand === g.name) g.confidence = conf;
  }

  _switch(name, conf, now) {
    const g = this.s.gesture, prev = g.name;
    g.name = name; g.confidence = conf; g.since = now;
    this.emit('gesture', { side: this.s.side, name, previous: prev, confidence: conf });
  }
}

const sstep = smoothstep;
export class TwoHandGestureTracker {
  constructor(cfg, emit) {
    this.cfg = cfg; this.emit = emit;
    this.result = { name: 'none', confidence: 0, since: 0, scores: { namaste: 0, fingerlock: 0 } };
    this.cand = 'none'; this.candSince = 0;
  }
  update(L, R, now) {
    const sc = this.result.scores; sc.namaste = 0; sc.fingerlock = 0;
    if (L.present && R.present && L.tracking && R.tracking && L.palm.valid && R.palm.valid) {
      const A = L.lm, B = R.lm;
      const palmLen = Math.max((L.palm.local.size + R.palm.local.size) * 0.5, 1e-6);
      const lc = L.palm.local, rc = R.palm.local;
      const dCenter = Math.hypot(lc.position.x - rc.position.x, lc.position.y - rc.position.y, lc.position.z - rc.position.z) / palmLen;
      const facing = -(lc.normal.x * rc.normal.x + lc.normal.y * rc.normal.y + lc.normal.z * rc.normal.z);
      const parallel = lc.forward.x * rc.forward.x + lc.forward.y * rc.forward.y + lc.forward.z * rc.forward.z;
      const tipD = dist2(A, 12, B, 12) / palmLen;
      const extL = (L.fingers.index.extension + L.fingers.middle.extension + L.fingers.ring.extension + L.fingers.pinky.extension) / 4;
      const extR = (R.fingers.index.extension + R.fingers.middle.extension + R.fingers.ring.extension + R.fingers.pinky.extension) / 4;

      // Namaste: flat palms touching, facing each other, fingers parallel and straight.
      sc.namaste = sstep(0.55, 0.85, facing) * sstep(0.6, 0.9, parallel) * (1 - sstep(0.9, 2.2, dCenter)) *
                   (1 - sstep(0.7, 1.8, tipD)) * sstep(0.45, 0.75, Math.min(extL, extR));

      // Finger-lock: hands close together, fingers curled around each other, fingertips sitting among the
      // other hand's finger joints.
      const TIPS = [8, 12, 16, 20], JOINTS = [5, 6, 7, 9, 10, 11, 13, 14, 15, 17, 18, 19];
      let sum = 0;
      for (let a = 0; a < 2; a++) {
        const X = a === 0 ? A : B, Y = a === 0 ? B : A;
        for (const t of TIPS) {
          let best = 1e9;
          for (const j of JOINTS) { const d = dist2(X, t, Y, j); if (d < best) best = d; }
          sum += best / palmLen;
        }
      }
      const meanTip = sum / 8;
      sc.fingerlock = (1 - sstep(1.3, 2.4, dCenter)) * (1 - sstep(0.25, 0.7, meanTip)) *
                      (1 - sstep(0.6, 0.9, Math.max(extL, extR))) * (1 - sc.namaste);
    }
    const m = this.cfg.minConfidence;
    let cand = 'none', conf = 0;
    if (sc.namaste >= m && sc.namaste >= sc.fingerlock) { cand = 'namaste'; conf = sc.namaste; }
    else if (sc.fingerlock >= m) { cand = 'fingerlock'; conf = sc.fingerlock; }
    const r = this.result;
    if (cand !== this.cand) { this.cand = cand; this.candSince = now; }
    const need = cand === 'none' ? this.cfg.twoHandExitMs : this.cfg.twoHandEnterMs;
    if (cand !== r.name && now - this.candSince >= need) {
      const prev = r.name; r.name = cand; r.confidence = conf; r.since = now;
      this.emit('twohandgesture', { name: cand, previous: prev, confidence: conf });
    } else if (cand === r.name) r.confidence = conf;
  }
}

function dist2(A, i, B, j) {
  const dx = A[3 * i] - B[3 * j], dy = A[3 * i + 1] - B[3 * j + 1], dz = A[3 * i + 2] - B[3 * j + 2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}
