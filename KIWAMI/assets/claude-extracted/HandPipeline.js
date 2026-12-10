// HandPipeline.js — landmark processing + pose filtering + per-hand state.
//   ingest(result, now)   : called at INFERENCE rate with a raw MediaPipe result (cheap math only)
//   step(now, dt, camera) : called every ANIMATION FRAME; smooths/predicts, maps into the game camera,
//                           computes palm frames and world-space data.
import { PARENT, FINGER_NAMES, clamp, makeLogger } from './utils.js';
import { OneEuroVec, updateBoneLengths, lockBoneLengths } from './HandFilter.js';
import { measureChannels, mapToCamera, palmFrame, makePalmFrameBuffer } from './HandPose.js';

export class HandState {
  constructor(T, side) {
    this.side = side; this.isRight = side === 'right';
    this.present = false;      // visible (tracked now, or still inside hold/fade)
    this.tracking = false;     // a fresh detection arrived within tracking.holdMs
    this.alpha = 0;            // 0..1 visibility
    this.lostMs = 0;           // ms since last detection (0 while tracking)
    this.score = 0;            // MediaPipe handedness confidence
    this.distance = 0;         // estimated webcam→hand distance (m)
    this.lm = new Float32Array(63);        // landmark positions, camera space (X right, Y up, -Z forward)
    this.lmWorld = new Float32Array(63);   // landmark positions, world space
    const v = () => new T.Vector3(), q = () => new T.Quaternion();
    this.palm = {
      valid: false,
      local: { position: v(), forward: v(), normal: v(), side: v(), quaternion: q(), size: 0 }, // camera space
      position: v(), forward: v(), normal: v(), side: v(), quaternion: q(),                    // world space
      velocity: v(), size: 0,
    };
    this.pinch = { strength: 0, ratio: 1, active: false, point: v(), localPoint: v() };
    this.gesture = { name: 'none', confidence: 0, since: 0, scores: { fist: 0, open: 0, point: 0, pinch: 0 } };
    this.fingers = {};
    for (const n of FINGER_NAMES) this.fingers[n] = { extension: 0, extended: false };
  }
}

class HandSlot {
  constructor(T, side, cfg) {
    this.T = T; this.cfg = cfg; this.side = side; this.isRight = side === 'right';
    this.state = new HandState(T, side);
    this.buildFilter();
    this.meas = new Float32Array(63); this.disp = new Float32Array(63);
    this.tgt = new Float32Array(63); this.locked = new Float32Array(63);
    this.boneLen = new Float32Array(21);
    this.frame = makePalmFrameBuffer();
    this.everSeen = false; this.lastMeasMs = -1e9; this.imgX = 0; this.imgY = 0; this.prevD = 0;
    this._m = new T.Matrix4(); this._v = new T.Vector3(); this._x = new T.Vector3(); this._y = new T.Vector3(); this._z = new T.Vector3();
    this._prevPalm = new T.Vector3(); this._hasPrev = false;
  }
  buildFilter() {
    const f = this.cfg.tracking.filter;
    const minC = new Float32Array(63), beta = new Float32Array(63);
    for (let i = 0; i < 63; i++) {
      if (i < 2) { minC[i] = f.posMinCutoff; beta[i] = f.posBeta; }
      else if (i === 2) { minC[i] = f.depthMinCutoff; beta[i] = f.depthBeta; }
      else { minC[i] = f.shapeMinCutoff; beta[i] = f.shapeBeta; }
    }
    this.filter = new OneEuroVec(63, { minCutoff: minC, beta, dCutoff: f.dCutoff });
  }
  /** Fresh detection at inference rate. */
  measure(ch, score, now, events, log) {
    const trk = this.cfg.tracking, st = this.state;
    const gap = now - this.lastMeasMs;
    if (this.everSeen && gap < 250 && this.prevD > 0) {
      const r = this.cfg.mapping.depth.maxJumpRatio;
      ch[2] = clamp(ch[2], this.prevD * (1 - r), this.prevD * (1 + r));
    }
    this.prevD = ch[2];
    updateBoneLengths(ch, this.boneLen, trk.boneLengthAlpha);
    const wasLost = this.everSeen && gap > trk.reacquireResetMs;
    if (!this.everSeen || wasLost) { this.filter.reset(); this._hasPrev = false; }
    this.filter.filter(ch, now / 1000);
    if (!this.everSeen || wasLost) this.disp.set(this.filter.x);
    if (!this.everSeen) log.info((this.isRight ? 'Right' : 'Left') + ' hand detected');
    else if (wasLost) { log.info('Tracking recovered (' + this.side + ' hand)'); events.emit('trackingrecovered', { side: this.side }); }
    if (!st.present || !this.everSeen) events.emit('handdetected', { side: this.side });
    this.everSeen = true; this.lastMeasMs = now; this.imgX = ch[0]; this.imgY = ch[1];
    st.score = score;
  }
  /** Every render frame. Returns false if the hand is fully hidden. */
  update(now, dt, ctx, camMatrix, camQuat, events) {
    const cfg = this.cfg, trk = cfg.tracking, st = this.state;
    if (!this.everSeen) return false;
    const since = now - this.lastMeasMs;
    const tracking = since <= trk.holdMs;
    if (tracking !== st.tracking) {
      st.tracking = tracking;
      if (!tracking) events.emit('handlost', { side: this.side });
    }
    st.lostMs = tracking ? 0 : since;
    if (tracking) st.alpha = Math.min(1, st.alpha + (dt * 1000) / trk.fadeInMs);
    else st.alpha = Math.max(0, st.alpha - (dt * 1000) / trk.fadeMs);
    if (st.alpha <= 0 && !tracking) {
      if (st.present) { st.present = false; events.emit('handhidden', { side: this.side }); }
      return false;
    }
    st.present = true;

    // prediction from the filter's derivative, bounded, then render-side smoothing
    const horizon = tracking ? clamp((since + trk.latencyCompMs) / 1000, 0, trk.maxPredictMs / 1000) * trk.predictGain : 0;
    const fx = this.filter.x, fdx = this.filter.dx, disp = this.disp, tgt = this.tgt;
    const k = 1 - Math.exp(-(dt * 1000) / Math.max(trk.renderTauMs, 0.1));
    for (let i = 0; i < 63; i++) {
      tgt[i] = fx[i] + fdx[i] * horizon;
      disp[i] += (tgt[i] - disp[i]) * k;
    }
    st.distance = disp[2];

    if (trk.lockBoneLengths) lockBoneLengths(disp, this.boneLen, this.locked);
    else { this.locked.set(disp); this.locked[0] = this.locked[1] = this.locked[2] = 0; }
    this.locked[0] = disp[0]; this.locked[1] = disp[1]; this.locked[2] = disp[2];
    mapToCamera(this.locked, cfg.mapping, ctx, st.lm);

    // world-space landmarks
    const m = camMatrix, v = this._v, lw = st.lmWorld, lm = st.lm;
    for (let i = 0; i < 21; i++) {
      v.set(lm[3 * i], lm[3 * i + 1], lm[3 * i + 2]).applyMatrix4(m);
      lw[3 * i] = v.x; lw[3 * i + 1] = v.y; lw[3 * i + 2] = v.z;
    }

    // palm frame
    const pf = this.frame, palm = st.palm;
    palm.valid = palmFrame(lm, this.isRight, pf);
    if (palm.valid) {
      const L = palm.local;
      L.position.set(pf.center[0], pf.center[1], pf.center[2]);
      L.forward.set(pf.forward[0], pf.forward[1], pf.forward[2]);
      L.normal.set(pf.normal[0], pf.normal[1], pf.normal[2]);
      L.side.set(pf.x[0], pf.x[1], pf.x[2]);
      this._x.set(pf.x[0], pf.x[1], pf.x[2]); this._y.set(pf.y[0], pf.y[1], pf.y[2]); this._z.set(pf.z[0], pf.z[1], pf.z[2]);
      this._m.makeBasis(this._x, this._y, this._z);
      L.quaternion.setFromRotationMatrix(this._m);
      L.size = pf.size;
      palm.size = pf.size;
      // world
      palm.position.copy(L.position).applyMatrix4(m);
      palm.forward.copy(L.forward).transformDirection(m);
      palm.normal.copy(L.normal).transformDirection(m);
      palm.side.copy(L.side).transformDirection(m);
      palm.quaternion.copy(camQuat).multiply(L.quaternion);
      if (this._hasPrev && dt > 1e-4) {
        const a = 1 - Math.exp(-dt / 0.06);
        palm.velocity.x += ((palm.position.x - this._prevPalm.x) / dt - palm.velocity.x) * a;
        palm.velocity.y += ((palm.position.y - this._prevPalm.y) / dt - palm.velocity.y) * a;
        palm.velocity.z += ((palm.position.z - this._prevPalm.z) / dt - palm.velocity.z) * a;
      } else palm.velocity.set(0, 0, 0);
      this._prevPalm.copy(palm.position); this._hasPrev = true;
    }
    // pinch point = midpoint between thumb tip (4) and index tip (8)
    const pp = st.pinch;
    pp.localPoint.set((lm[12] + lm[24]) / 2, (lm[13] + lm[25]) / 2, (lm[14] + lm[26]) / 2);
    pp.point.copy(pp.localPoint).applyMatrix4(m);
    return true;
  }
}

export class HandPipeline {
  constructor(T, cfg, events, log) {
    this.T = T; this.cfg = cfg; this.events = events; this.log = log || makeLogger(() => false);
    this.left = new HandSlot(T, 'left', cfg);
    this.right = new HandSlot(T, 'right', cfg);
    const m = cfg.mapping;
    this.ctx = { webcamAspect: 4 / 3, camVFovDeg: 60, camAspect: 16 / 9,
      d0: m.depth.neutralDistance, cx: m.lateral.neutralImageX, cy: m.lateral.neutralImageY };
    this.stats = { detections: 0, rejected: 0 };
    this._cm = new T.Matrix4(); this._cq = new T.Quaternion(); this._cp = new T.Vector3(); this._cs = new T.Vector3();
    this._scratch = [new Float32Array(63), new Float32Array(63)];
  }
  get states() { return { left: this.left.state, right: this.right.state }; }
  rebuildFilters() { this.left.buildFilter(); this.right.buildFilter(); this.left.filter.reset(); this.right.filter.reset(); }
  setWebcamAspect(a) { if (a > 0.2 && a < 5) this.ctx.webcamAspect = a; }

  /** Raw MediaPipe HandLandmarkerResult → slots. Never throws. */
  ingest(result, now) {
    if (!result) return;
    const lms = result.landmarks || [], wls = result.worldLandmarks || [], hs = result.handedness || result.handednesses || [];
    const cfg = this.cfg, dets = [];
    for (let i = 0; i < lms.length && i < 2; i++) {
      const ch = this._scratch[i];
      if (!measureChannels(lms[i], wls[i], this.ctx.webcamAspect, cfg.mapping.webcamVFovDeg, ch)) { this.stats.rejected++; continue; }
      const cat = hs[i] && hs[i][0];
      const label = cat ? cat.categoryName || cat.displayName : null;
      const score = cat && typeof cat.score === 'number' ? cat.score : 0.5;
      if (score < cfg.tracking.minHandednessScore) { this.stats.rejected++; continue; }
      // MediaPipe labels assume a MIRRORED (selfie) image. We feed the raw, unmirrored frame, so the label
      // names the opposite physical hand. mirroredInput:true / swapHandedness flip that.
      let right = label === 'Right';
      if (!cfg.camera.mirroredInput) right = !right;
      if (cfg.mediapipe.swapHandedness) right = !right;
      dets.push({ ch, score, right, x: ch[0], y: ch[1] });
    }
    this.stats.detections += dets.length;
    if (dets.length === 2) this._assignTwo(dets, now);
    else if (dets.length === 1) this._assignOne(dets[0], now);
    for (const d of dets) (d.right ? this.right : this.left).measure(d.ch, d.score, now, this.events, this.log);
  }

  _recent(slot, now) { return slot.everSeen && now - slot.lastMeasMs < 500; }
  _d(slot, det) { return Math.hypot(slot.imgX - det.x, slot.imgY - det.y); }

  _assignOne(det, now) {
    const own = det.right ? this.right : this.left, other = det.right ? this.left : this.right;
    const cd = this.cfg.tracking.continuityDist;
    const dOwn = this._recent(own, now) ? this._d(own, det) : Infinity;
    const dOther = this._recent(other, now) ? this._d(other, det) : Infinity;
    // Single detection that the label puts on a slot far away, but which sits right where the other hand just was.
    if (dOwn >= cd && dOther < cd) det.right = !det.right;
  }
  _assignTwo(dets, now) {
    const [a, b] = dets;
    if (a.right === b.right) {
      // Conflicting labels: use geometry. Unmirrored webcam: the player's RIGHT hand is on the image LEFT.
      const rightHasSmallX = !this.cfg.camera.mirroredInput;
      const aIsRight = rightHasSmallX ? a.x < b.x : a.x > b.x;
      a.right = aIsRight; b.right = !aIsRight;
      return;
    }
    // Both slots recently active: swap if continuity says the labels flipped.
    if (this._recent(this.left, now) && this._recent(this.right, now)) {
      const slotOf = (d) => (d.right ? this.right : this.left);
      const costLabel = this._d(slotOf(a), a) + this._d(slotOf(b), b);
      const costSwap = this._d(slotOf(b), a) + this._d(slotOf(a), b);
      if (costSwap + 0.15 < costLabel) { a.right = !a.right; b.right = !b.right; }
    }
  }

  step(now, dt, camera) {
    camera.updateWorldMatrix(true, false);
    const m = this._cm.copy(camera.matrixWorld);
    m.decompose(this._cp, this._cq, this._cs);
    this.ctx.camVFovDeg = camera.fov || 60;
    this.ctx.camAspect = camera.aspect || 16 / 9;
    this.left.update(now, dt, this.ctx, m, this._cq, this.events);
    this.right.update(now, dt, this.ctx, m, this._cq, this.events);
  }

  /** Use the current hand distance / image position as the neutral reference. Returns false if no hand is tracked. */
  calibrate() {
    const live = [this.left, this.right].filter((s) => s.state.tracking);
    if (!live.length) return false;
    let d = 0, x = 0, y = 0;
    for (const s of live) { d += s.filter.x[2]; x += s.filter.x[0]; y += s.filter.x[1]; }
    this.ctx.d0 = d / live.length; this.ctx.cx = x / live.length; this.ctx.cy = y / live.length;
    return true;
  }
  getCalibration() { const c = this.ctx; return { d0: c.d0, cx: c.cx, cy: c.cy }; }
  setCalibration(c) { if (c && c.d0 > 0.1 && c.d0 < 2) { this.ctx.d0 = c.d0; this.ctx.cx = c.cx; this.ctx.cy = c.cy; } }
  reset() {
    for (const s of [this.left, this.right]) {
      s.everSeen = false; s.lastMeasMs = -1e9; s.boneLen.fill(0); s.filter.reset();
      s.state.present = false; s.state.tracking = false; s.state.alpha = 0;
    }
  }
}
