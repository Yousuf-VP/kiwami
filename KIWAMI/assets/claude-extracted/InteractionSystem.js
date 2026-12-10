// InteractionSystem.js — pinch/fist grabbing, holding, two-hand manipulation, release, throw and drop.
// Register any THREE.Object3D with register(); the system moves it while held and simulates a simple fall
// after release. Held objects are speed-limited and dropped if they lag too far behind (no teleporting).

export class InteractionSystem {
  constructor(T, cfg, emitter, log) {
    this.T = T; this.cfg = cfg; this.emitter = emitter; this.log = log;
    this.entries = new Map();
    this.hold = { left: null, right: null };
    this.info = {
      left: { prevGrab: false, armedUntil: 0, hover: null, hist: [], farSince: 0 },
      right: { prevGrab: false, armedUntil: 0, hover: null, hist: [], farSince: 0 },
    };
    this._started = false;
    const V = () => new T.Vector3();
    this._a = V(); this._b = V(); this._c = V(); this._d = V(); this._e = V();
    this._q1 = new T.Quaternion(); this._q2 = new T.Quaternion(); this._q3 = new T.Quaternion();
    this._box = new T.Box3(); this._s = V(); this._tsv = V();
  }

  /**
   * @param {THREE.Object3D} object
   * @param {{radius?:number, physics?:boolean, twoHand?:boolean, scalable?:boolean, grabbable?:boolean,
   *          onGrab?:Function, onRelease?:Function, onHover?:Function,
   *          collide?:(pos:THREE.Vector3, radius:number, vel:THREE.Vector3|null, entry:object)=>void}} [opts]
   */
  register(object, opts = {}) {
    const T = this.T;
    object.updateWorldMatrix(true, true);
    this._box.setFromObject(object);
    const center = this._box.getCenter(new T.Vector3());
    const wp = object.getWorldPosition(new T.Vector3());
    const size = this._box.getSize(new T.Vector3());
    const ws = object.getWorldScale(new T.Vector3());
    const entry = {
      object, grabbable: opts.grabbable !== false, physics: opts.physics !== false,
      twoHand: opts.twoHand !== false, scalable: !!opts.scalable,
      radius: opts.radius || Math.max(size.length() * 0.5, 0.02),
      baseScale: Math.max(ws.x, 1e-6),
      localCenter: object.worldToLocal(center.clone()),
      bottom: this._box.min.y - wp.y,
      onGrab: opts.onGrab, onRelease: opts.onRelease, onHover: opts.onHover, collide: opts.collide,
      velocity: new T.Vector3(), state: 'free', holders: { left: false, right: false }, two: null,
      handle: null,
    };
    entry.handle = {
      object, options: entry,
      setEnabled: (v) => { entry.grabbable = !!v; if (!v) this._releaseAllOf(entry, 'disabled'); },
      unregister: () => this.unregister(object),
    };
    this.entries.set(object.uuid, entry);
    return entry.handle;
  }

  unregister(objectOrHandle) {
    const obj = objectOrHandle && objectOrHandle.object ? objectOrHandle.object : objectOrHandle;
    if (!obj) return;
    const e = this.entries.get(obj.uuid);
    if (!e) return;
    this._releaseAllOf(e, 'unregistered');
    for (const s of ['left', 'right']) if (this.info[s].hover === e) this.info[s].hover = null;
    this.entries.delete(obj.uuid);
  }

  getHeld(side) { const h = this.hold[side]; return h ? h.entry.object : null; }
  getHover(side) { const h = this.info[side].hover; return h ? h.object : null; }

  releaseAll(reason = 'api') { for (const s of ['left', 'right']) if (this.hold[s]) this._release(s, reason); }
  dispose() { this.releaseAll('dispose'); this.entries.clear(); }

  // ------------------------------------------------------------------ frame update
  update(dt, now, hands) {
    for (const side of ['left', 'right']) this._updateHand(side, hands[side], dt, now);
    for (const e of this.entries.values()) {
      if (e.holders.left || e.holders.right) this._updateHeld(e, hands, dt, now);
      else if (e.state === 'falling') this._updateFalling(e, dt);
    }
  }

  _radiusNow(e) { return e.radius * (e.object.getWorldScale(this._s).x / e.baseScale); }
  _centerWorld(e, out) { return out.copy(e.localCenter).applyMatrix4(e.object.matrixWorld); }

  _nearest(point, extra, filterFn) {
    let best = null, bestD = Infinity;
    for (const e of this.entries.values()) {
      if (!e.grabbable || (filterFn && !filterFn(e))) continue;
      this._centerWorld(e, this._a);
      const d = this._a.distanceTo(point) - this._radiusNow(e);
      if (d < extra && d < bestD) { bestD = d; best = e; }
    }
    return best;
  }

  _updateHand(side, hand, dt, now) {
    const info = this.info[side], cfg = this.cfg, held = this.hold[side];
    const have = hand.present && hand.palm.valid;

    // history of the palm anchor (for throw velocity)
    if (have && hand.tracking) {
      info.hist.push(now, hand.palm.position.x, hand.palm.position.y, hand.palm.position.z);
      while (info.hist.length > 4 * 14) info.hist.splice(0, 4);
    }

    if (held) {
      if (!hand.tracking && hand.lostMs > cfg.releaseGraceMs) return this._release(side, 'tracking-lost');
      if (!hand.present) return this._release(side, 'tracking-lost');
    }

    const wantGrab = have && hand.tracking && (hand.pinch.active || hand.gesture.name === 'fist');
    if (hand.tracking) {
      if (wantGrab && !info.prevGrab) info.armedUntil = now + cfg.armMs;
      info.prevGrab = wantGrab;
    }

    if (held) {
      if (hand.tracking && !wantGrab) this._release(side, 'released');
      return;
    }

    // hover highlight (pinch point), only while nothing is held by this hand
    if (have && hand.tracking) {
      const he = this._nearest(hand.pinch.point, cfg.hoverTolerance, null);
      if (he !== info.hover) {
        if (info.hover && info.hover.onHover) this._safe(info.hover.onHover, { side, hovering: false, object: info.hover.object });
        info.hover = he;
        if (he) { this.emitter.emit('hover', { side, object: he.object }); if (he.onHover) this._safe(he.onHover, { side, hovering: true, object: he.object }); }
      }
    }

    if (wantGrab && now < info.armedUntil) {
      let mode = 'pinch', e = null;
      if (hand.pinch.active) e = this._nearest(hand.pinch.point, cfg.grabTolerance, (x) => this._grabbableBy(x, side));
      if (!e && hand.gesture.name === 'fist') { e = this._nearest(hand.palm.position, cfg.fistGrabRadius, (x) => this._grabbableBy(x, side)); mode = 'fist'; }
      if (e) this._grab(side, hand, e, mode, now);
    }
  }

  _grabbableBy(e, side) {
    const other = side === 'left' ? 'right' : 'left';
    if (e.holders[side]) return false;
    if (e.holders[other]) return e.twoHand;          // second hand may join only if the object allows two-hand use
    return true;
  }

  _grab(side, hand, e, mode, now) {
    const other = side === 'left' ? 'right' : 'left';
    const T = this.T, obj = e.object;
    if (!this._started) { this._started = true; this.log.info('Interaction started'); }
    const h = { entry: e, mode, offsetPos: new T.Vector3(), offsetQuat: new T.Quaternion(), startMs: now };
    this.hold[side] = h; e.holders[side] = true; e.state = 'held'; e.velocity.set(0, 0, 0);
    this.info[side].farSince = 0;
    if (e.holders[other]) this._beginTwoHand(e);
    else this._capture(e, side, hand);
    this.info[side].armedUntil = 0;
    const payload = { side, object: obj, mode: e.two ? 'two-hand' : mode, twoHand: !!e.two, position: obj.getWorldPosition(new T.Vector3()) };
    this.emitter.emit('grab', payload);
    if (e.onGrab) this._safe(e.onGrab, payload);
  }

  /** Remember the object's pose relative to the palm so it stays rigidly attached. */
  _capture(e, side, hand) {
    const h = this.hold[side], obj = e.object;
    obj.getWorldPosition(this._a); obj.getWorldQuaternion(this._q1);
    this._q2.copy(hand.palm.quaternion).invert();
    h.offsetPos.copy(this._a).sub(hand.palm.position).applyQuaternion(this._q2);
    h.offsetQuat.copy(this._q2).multiply(this._q1);
  }

  _beginTwoHand(e) {
    const T = this.T, obj = e.object;
    e.two = { mid0: new T.Vector3(), vec0: new T.Vector3(), len0: 0.1, off0: new T.Vector3(), q0: new T.Quaternion(), s0: obj.scale.clone(), ready: false };
  }

  _updateHeld(e, hands, dt, now) {
    const T = this.T, obj = e.object, cfg = this.cfg;
    const nL = e.holders.left && hands.left.present, nR = e.holders.right && hands.right.present;
    let tp = this._c, tq = this._q3, ts = null;

    if (e.two && nL && nR) {
      const A = hands.left.palm.position, B = hands.right.palm.position, tw = e.two;
      const mid = this._d.addVectors(A, B).multiplyScalar(0.5);
      const vec = this._e.subVectors(B, A); const len = Math.max(vec.length(), 0.03);
      if (!tw.ready) {
        tw.mid0.copy(mid); tw.len0 = len; tw.vec0.copy(vec).normalize();
        obj.getWorldPosition(this._a); tw.off0.copy(this._a).sub(mid);
        obj.getWorldQuaternion(tw.q0); tw.s0.copy(obj.scale); tw.ready = true;
      }
      this._q1.setFromUnitVectors(tw.vec0, vec.normalize());
      const sr = e.scalable ? Math.min(3, Math.max(0.3, len / tw.len0)) : 1;
      tp.copy(tw.off0).multiplyScalar(sr).applyQuaternion(this._q1).add(mid);
      tq.copy(this._q1).multiply(tw.q0);
      if (e.scalable) ts = this._tsv.copy(tw.s0).multiplyScalar(sr);
    } else {
      // single-hand (or one hand of a two-hand hold dropped out): follow whichever hand holds it
      const side = nL ? 'left' : nR ? 'right' : (e.holders.left ? 'left' : 'right');
      const hand = hands[side], h = this.hold[side];
      if (!h) return;
      if (e.two || h.needsCapture) { e.two = null; h.needsCapture = false; this._capture(e, side, hand); }
      tp.copy(h.offsetPos).applyQuaternion(hand.palm.quaternion).add(hand.palm.position);
      tq.copy(hand.palm.quaternion).multiply(h.offsetQuat);
    }

    obj.getWorldPosition(this._a);
    const cur = this._a;
    const gap = cur.distanceTo(tp);
    // Break-away guard (hand teleported / object stuck): drop instead of flying across the map.
    const side0 = e.holders.left ? 'left' : 'right';
    const inf = this.info[side0];
    if (gap > cfg.breakDistance) { if (!inf.farSince) inf.farSince = now; else if (now - inf.farSince > 250) { this._releaseAllOf(e, 'too-far'); return; } }
    else inf.farSince = 0;

    const k = 1 - Math.exp(-(dt * 1000) / Math.max(cfg.followTauMs, 1));
    const step = Math.min(gap * k, cfg.maxSpeed * dt);
    const np = this._b.copy(tp).sub(cur);
    if (gap > 1e-6) np.multiplyScalar(step / gap); else np.set(0, 0, 0);
    np.add(cur);
    this._resolve(e, np, null);
    obj.getWorldQuaternion(this._q1);
    this._q1.slerp(tq, k);
    this._setWorld(obj, np, this._q1);
    if (ts) obj.scale.lerp(ts, k);
  }

  _updateFalling(e, dt) {
    const cfg = this.cfg, obj = e.object, v = e.velocity;
    obj.getWorldPosition(this._a);
    const p = this._a;
    v.y += cfg.gravity * dt;
    const damp = Math.max(0, 1 - cfg.drag * dt); v.multiplyScalar(damp);
    p.addScaledVector(v, dt);
    const sr = obj.getWorldScale(this._s).x / e.baseScale;
    const floor = cfg.floorY - e.bottom * sr;
    let onFloor = false;
    if (p.y < floor) {
      p.y = floor; onFloor = true;
      if (v.y < 0) v.y = -v.y * cfg.restitution;
      v.x *= 0.85; v.z *= 0.85;
    }
    this._resolve(e, p, v);
    this._setWorld(obj, p, null);
    if (onFloor && v.lengthSq() < 0.04) { v.set(0, 0, 0); e.state = 'free'; }
  }

  _resolve(e, pos, vel) {
    const r = this._radiusNow(e);
    if (this.cfg.collisionResolver) this._safe(this.cfg.collisionResolver, pos, r, vel, e);
    if (e.collide) this._safe(e.collide, pos, r, vel, e);
    const sr = e.object.getWorldScale(this._s).x / e.baseScale;
    const floor = this.cfg.floorY - e.bottom * sr;
    if (pos.y < floor) { pos.y = floor; if (vel && vel.y < 0) vel.y = 0; }   // held objects can't be pushed through the floor
  }

  _setWorld(obj, pos, quat) {
    const parent = obj.parent;
    if (parent) {
      parent.updateWorldMatrix(true, false);
      obj.position.copy(pos); parent.worldToLocal(obj.position);
      if (quat) { parent.getWorldQuaternion(this._q2).invert(); obj.quaternion.copy(this._q2).multiply(quat); }
    } else { obj.position.copy(pos); if (quat) obj.quaternion.copy(quat); }
    obj.updateMatrixWorld(true);
  }

  _releaseAllOf(e, reason) { for (const s of ['left', 'right']) if (e.holders[s]) this._release(s, reason); }

  _throwVelocity(side, out) {
    const h = this.info[side].hist, n = h.length / 4;
    out.set(0, 0, 0);
    if (n < 2 || !this.cfg.throwEnabled) return out;
    const tN = h[(n - 1) * 4];
    let i0 = n - 1;
    while (i0 > 0 && tN - h[(i0 - 1) * 4] <= 120) i0--;
    const dtS = (tN - h[i0 * 4]) / 1000;
    if (dtS < 0.03) return out;
    out.set((h[(n - 1) * 4 + 1] - h[i0 * 4 + 1]) / dtS, (h[(n - 1) * 4 + 2] - h[i0 * 4 + 2]) / dtS, (h[(n - 1) * 4 + 3] - h[i0 * 4 + 3]) / dtS);
    const sp = out.length();
    if (sp > this.cfg.maxThrowSpeed) out.multiplyScalar(this.cfg.maxThrowSpeed / sp);
    return out;
  }

  _release(side, reason) {
    const h = this.hold[side]; if (!h) return;
    const e = h.entry, T = this.T, obj = e.object;
    this.hold[side] = null; e.holders[side] = false;
    const other = side === 'left' ? 'right' : 'left';
    const stillHeld = e.holders[other];
    const vel = this._throwVelocity(side, new T.Vector3());
    if (stillHeld) { e.two = null; /* remaining hand re-captures next frame */ const ho = this.hold[other]; if (ho) ho.needsCapture = true; }
    else {
      e.state = e.physics ? 'falling' : 'free';
      e.velocity.copy(e.physics ? vel : this._a.set(0, 0, 0));
    }
    const payload = { side, object: obj, reason, velocity: vel, stillHeld, position: obj.getWorldPosition(new T.Vector3()) };
    this.emitter.emit('release', payload);
    if (e.onRelease) this._safe(e.onRelease, payload);
    this.info[side].armedUntil = 0;
  }

  _safe(fn, ...a) { try { return fn(...a); } catch (err) { this.log.limited('cb-error', 2000, 'error', 'Callback threw:', err); } }
}
