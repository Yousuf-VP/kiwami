// SpellRealmHands.js — public facade. Owns the pipeline:
//   CameraSource → HandTracker (inference) → HandPipeline (landmark processing + filtering)
//   → GestureRecognizer → InteractionSystem → HandRenderer (Three.js)
// Three.js is INJECTED (init({ THREE, ... })) so this module never imports a second copy of it.
import { DEFAULT_CONFIG } from './config.js';
import { deepMerge, Emitter, makeLogger } from './utils.js';
import { CameraSource } from './CameraSource.js';
import { HandTracker } from './HandTracker.js';
import { HandPipeline } from './HandPipeline.js';
import { HandGestureTracker, TwoHandGestureTracker } from './GestureRecognizer.js';
import { InteractionSystem } from './InteractionSystem.js';
import { HandRenderer } from './HandRenderer.js';

const CAL_KEY = 'spellrealm.hands.calibration.v1';

export class SpellRealmHands {
  constructor(options = {}) {
    this.config = deepMerge(DEFAULT_CONFIG, options);
    this.events = new Emitter();
    this.log = makeLogger(() => this.config.debug);
    this.status = 'idle';      // idle | starting | tracking | camera-denied | camera-unavailable | error | stopped
    this.statusDetail = '';
    this.T = null; this.root = null; this.camera = null;
    this.camSource = null; this.tracker = null; this.pipeline = null; this.renderer = null; this.interaction = null;
    this.gestures = {}; this.twoHand = null; this.hands = null;
    this._startToken = 0; this._lastUpdate = 0; this._errCount = 0; this._disposed = false; this._synthetic = null;
    this._overlay = null; this._overlayT = 0; this._lastTwo = 'none';
  }

  // ------------------------------------------------------------------ lifecycle
  /** Create renderer/pipeline objects. Does NOT touch the camera. @param {{THREE:object, scene:object, camera:object}} p */
  async init({ THREE, scene, camera }) {
    if (this.pipeline) return this;
    if (!THREE || !scene || !camera) throw new Error('SpellRealmHands.init requires { THREE, scene, camera }');
    this.log.info('Initializing');
    this.T = THREE; this.camera = camera; this.scene = scene;
    this.root = new THREE.Group(); this.root.name = 'SpellRealmHandsRoot';
    this.root.matrixAutoUpdate = false; this.root.frustumCulled = false;
    scene.add(this.root);
    this.pipeline = new HandPipeline(THREE, this.config, this.events, this.log);
    this.hands = this.pipeline.states;
    const emit = (t, p) => this.events.emit(t, p);
    for (const side of ['left', 'right']) this.gestures[side] = new HandGestureTracker(this.hands[side], this.config.gestures, (t, p) => {
      if (t === 'gesture') this.log.limited('g-' + side, 300, 'log', 'Gesture detected: ' + p.side + ' ' + p.name);
      emit(t, p);
    });
    this.twoHand = new TwoHandGestureTracker(this.config.gestures, (t, p) => { this.log.info('Gesture detected: ' + p.name); emit(t, p); });
    this.interaction = new InteractionSystem(THREE, this.config.interaction, this.events, this.log);
    try { this.renderer = new HandRenderer(THREE, this.root, this.config); }
    catch (e) { this.log.error('Hand renderer failed to build (WebGL?):', e); this._setStatus('error', 'renderer: ' + e.message); }
    try { const c = JSON.parse(localStorage.getItem(CAL_KEY) || 'null'); if (c) this.pipeline.setCalibration(c); } catch (_) {}
    this.camSource = new CameraSource(this.config, this.log);
    this.tracker = new HandTracker(this.config, this.log);
    this._lastUpdate = performance.now();
    if (this.config.debugOverlay) this._makeOverlay();
    return this;
  }

  /**
   * Open the webcam and start MediaPipe. Never throws: returns { ok, status, error? }.
   * The game keeps running (keyboard/mouse) whatever the outcome.
   */
  async startTracking(opts = {}) {
    if (!this.pipeline || this._disposed) return { ok: false, status: 'error', error: 'init() first' };
    const token = ++this._startToken;
    this.stopTracking(true);
    this._setStatus('starting', '');
    try {
      if (opts.simulate) { this._startSynthetic(opts.simulate); this._setStatus('tracking', 'simulated'); return { ok: true, status: 'tracking' }; }
      const video = await this.camSource.start();
      if (token !== this._startToken) { this.camSource.stop(); return { ok: false, status: 'stopped', error: 'cancelled' }; }
      this.log.info('Camera ready');
      this.camSource.onEnded = () => { this.log.warn('Camera stream ended'); this.stopTracking(); this._setStatus('camera-unavailable', 'stream ended'); };
      this.pipeline.setWebcamAspect(this.camSource.aspect);
      this.camSource.setPreview(!!this.config.cameraPreview);
      await this.tracker.init();
      if (token !== this._startToken) { this.camSource.stop(); return { ok: false, status: 'stopped', error: 'cancelled' }; }
      this.log.info('MediaPipe ready');
      this.tracker.start(video, (r) => this._onInference(r), (err) => {
        this.log.error('Tracking stopped:', err.message); this.stopTracking(); this._setStatus('error', err.message);
      });
      this._setStatus('tracking', '');
      return { ok: true, status: 'tracking' };
    } catch (e) {
      if (e && e.code === 'cancelled') return { ok: false, status: 'stopped', error: 'cancelled' };
      this.camSource.stop();
      const code = e && e.code;
      const st = code === 'denied' || code === 'insecure' ? 'camera-denied' : code ? 'camera-unavailable' : 'error';
      this.log.warn('Tracking unavailable (' + (code || 'error') + '): ' + (e && e.message ? e.message : e) + ' — keyboard/mouse still work');
      this._setStatus(st, e && e.message ? e.message : String(e));
      return { ok: false, status: st, error: e && e.message ? e.message : String(e), code };
    }
  }

  stopTracking(keepStatus = false) {
    this._startToken += keepStatus ? 0 : 1;
    if (this.tracker) this.tracker.stop();
    if (this.camSource) this.camSource.stop();
    this._synthetic = null;
    if (!keepStatus && this.status !== 'camera-denied' && this.status !== 'camera-unavailable') this._setStatus('stopped', '');
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this.stopTracking();
    if (this.tracker) this.tracker.dispose();
    if (this.interaction) this.interaction.dispose();
    if (this.renderer) this.renderer.dispose();
    if (this.root && this.root.parent) this.root.parent.remove(this.root);
    if (this._overlay && this._overlay.parentNode) this._overlay.parentNode.removeChild(this._overlay);
    this.events.clear();
    this.log.info('Disposed');
  }

  // ------------------------------------------------------------------ per-frame
  /** Call once per animation frame, BEFORE renderer.render(). Never throws. */
  update(dtSeconds) {
    if (!this.pipeline || this._disposed) return;
    try {
      const now = performance.now();
      let dt = dtSeconds != null ? dtSeconds : (now - this._lastUpdate) / 1000;
      this._lastUpdate = now;
      dt = Math.min(Math.max(dt, 0.0005), 0.1);
      if (this._synthetic) this._pumpSynthetic(now);
      this.camera.updateMatrixWorld(true);
      this.root.matrix.copy(this.camera.matrixWorld); this.root.matrixWorldNeedsUpdate = true;
      this.pipeline.step(now, dt, this.camera);
      const L = this.hands.left, R = this.hands.right;
      this.gestures.left.update(now, L.tracking); this.gestures.right.update(now, R.tracking);
      this.twoHand.update(L, R, now);
      this.interaction.update(dt, now, this.hands);
      if (this.renderer) this.renderer.update(dt, this.hands);
      if (this._overlay && now - this._overlayT > 200) { this._overlayT = now; this._drawOverlay(); }
    } catch (e) {
      this._errCount++;
      this.log.limited('update-error', 3000, 'error', 'update() error (game continues):', e);
    }
  }

  // ------------------------------------------------------------------ queries / API
  getHands() { return this.hands; }
  /** @param {'left'|'right'} side */
  getGesture(side) { return this.hands ? this.hands[side].gesture : null; }
  getTwoHandGesture() { return this.twoHand ? this.twoHand.result : null; }
  getStatus() { return { status: this.status, detail: this.statusDetail }; }
  getStats() {
    const t = this.tracker ? this.tracker.stats : { fps: 0, inferMs: 0, frames: 0, errors: 0 };
    return { inferenceFps: t.fps, inferenceMs: t.inferMs, frames: t.frames, inferenceErrors: t.errors, updateErrors: this._errCount };
  }

  registerInteractive(object, opts) { return this.interaction.register(object, opts); }
  unregisterInteractive(objectOrHandle) { this.interaction.unregister(objectOrHandle); }
  getHeld(side) { return this.interaction.getHeld(side); }
  releaseAll() { this.interaction.releaseAll('api'); }

  on(type, fn) { return this.events.on(type, fn); }
  off(type, fn) { this.events.off(type, fn); }
  onGrab(fn) { return this.events.on('grab', fn); }
  onRelease(fn) { return this.events.on('release', fn); }
  onGesture(fn) { return this.events.on('gesture', fn); }

  /** Capture the current hand distance / position as the neutral reference (hold hands comfortably, call this). */
  calibrate() {
    const ok = this.pipeline.calibrate();
    if (ok) { try { localStorage.setItem(CAL_KEY, JSON.stringify(this.pipeline.getCalibration())); } catch (_) {} this.log.info('Calibrated', this.pipeline.getCalibration()); }
    return ok;
  }
  resetCalibration() {
    const m = this.config.mapping; this.pipeline.setCalibration({ d0: m.depth.neutralDistance, cx: m.lateral.neutralImageX, cy: m.lateral.neutralImageY });
    try { localStorage.removeItem(CAL_KEY); } catch (_) {}
  }

  /** Merge a partial config at runtime. Filter and render-geometry changes are applied immediately. */
  setConfig(partial) {
    const merged = deepMerge(this.config, partial);
    // keep the same object identity because every subsystem holds a reference to it
    for (const k of Object.keys(merged)) {
      if (merged[k] && typeof merged[k] === 'object' && !Array.isArray(merged[k]) && this.config[k] && typeof this.config[k] === 'object') Object.assign(this.config[k], merged[k]);
      else this.config[k] = merged[k];
    }
    if (partial && partial.tracking && partial.tracking.filter) this.pipeline.rebuildFilters();
    if (partial && partial.cameraPreview !== undefined && this.camSource) this.camSource.setPreview(!!partial.cameraPreview);
    if (partial && partial.debugOverlay !== undefined) { if (partial.debugOverlay) this._makeOverlay(); else if (this._overlay) { this._overlay.remove(); this._overlay = null; } }
  }
  setVisible(v) { if (this.renderer) this.renderer.setVisible(v); }

  // ------------------------------------------------------------------ internals
  _onInference({ timestamp, result }) { this.pipeline.ingest(result, timestamp); }

  _setStatus(s, detail) {
    if (this.status === s && this.statusDetail === detail) return;
    this.status = s; this.statusDetail = detail;
    this.events.emit('status', { status: s, detail });
  }

  // Synthetic source (testing without a webcam): opts = { script(tMs)=>rawResult } or true for the demo script
  _startSynthetic(opts) {
    this._synthetic = { gen: typeof opts === 'object' && opts.generate ? opts.generate : null, t0: performance.now(), last: 0 };
    if (!this._synthetic.gen) throw new Error('simulate needs { generate(tMs) } (see SyntheticHands.js)');
  }
  _pumpSynthetic(now) {
    const s = this._synthetic;
    if (now - s.last < 1000 / 30) return;     // emulate a 30 fps camera
    s.last = now;
    const raw = s.gen(now - s.t0);
    if (raw) this.pipeline.ingest(raw, now);
  }

  _makeOverlay() {
    if (this._overlay || typeof document === 'undefined') return;
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;left:10px;top:10px;padding:8px 10px;font:12px/1.35 ui-monospace,Menlo,monospace;color:#bff;background:rgba(5,10,20,.6);border:1px solid rgba(120,200,255,.25);border-radius:6px;pointer-events:none;z-index:9999;white-space:pre';
    document.body.appendChild(d); this._overlay = d;
  }
  _drawOverlay() {
    const st = this.getStats(), h = this.hands, f = (x) => x.toFixed(1);
    const line = (s) => `${s.side[0].toUpperCase()}: ${s.present ? (s.tracking ? 'tracked' : 'hold') : 'none '} ${s.gesture.name.padEnd(9)} ${(s.gesture.confidence * 100 | 0).toString().padStart(3)}%  d=${s.distance.toFixed(2)}m`;
    this._overlay.textContent = `hands: ${this.status}${this.statusDetail ? ' (' + this.statusDetail + ')' : ''}\ninference ${f(st.inferenceFps)} fps  ${f(st.inferenceMs)} ms\n${line(h.left)}\n${line(h.right)}\ntwo-hand: ${this.twoHand.result.name}`;
  }
}
