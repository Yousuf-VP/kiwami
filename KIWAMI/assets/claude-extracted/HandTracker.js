// HandTracker.js — MediaPipe Hand Landmarker inference loop. Knows nothing about Three.js or the game.
// Runs on the main thread (tasks-vision' VIDEO mode is synchronous); it is scheduled from
// requestVideoFrameCallback so it only runs when the camera has a NEW frame, and is skipped while the tab is hidden.
export class HandTracker {
  constructor(cfg, log) {
    this.cfg = cfg; this.log = log;
    this.landmarker = null; this.running = false; this.video = null; this.onResult = null; this.onFatal = null;
    this.stats = { fps: 0, inferMs: 0, frames: 0, errors: 0 };
    this._lastTs = 0; this._lastStart = 0; this._consec = 0; this._handle = 0; this._fpsT = 0; this._fpsN = 0; this._token = 0;
    this._mp = null; this._fileset = null;
    this._onVisibility = () => {
      if (typeof document === 'undefined') return;
      if (document.hidden) {
        const v = this.video;
        if (v && this._handle) {
          try { if (v.cancelVideoFrameCallback) v.cancelVideoFrameCallback(this._handle); else cancelAnimationFrame(this._handle); } catch (_) {}
        }
        this._handle = 0;
        return;
      }
      if (this.running) {
        this._lastVideoTime = undefined;
        this._lastTs = 0;
        this._schedule(this._token);
        this.log.info('Camera frames resumed after tab became visible');
      }
    };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this._onVisibility);
  }

  async init() {
    if (this.landmarker) return;
    const m = this.cfg.mediapipe;
    let mp = m.module;
    if (!mp) mp = await import(/* @vite-ignore */ m.bundleUrl);
    if (!mp || !mp.HandLandmarker || !mp.FilesetResolver) throw new Error('MediaPipe tasks-vision module missing HandLandmarker/FilesetResolver');
    this._mp = mp;
    this._fileset = await mp.FilesetResolver.forVisionTasks(m.wasmRoot);
    await this._create(m.delegate);
  }

  async _create(delegate) {
    const m = this.cfg.mediapipe, mp = this._mp;
    const opts = (d) => ({
      baseOptions: { modelAssetPath: m.modelUrl, delegate: d },
      runningMode: 'VIDEO', numHands: m.numHands,
      minHandDetectionConfidence: m.minHandDetectionConfidence,
      minHandPresenceConfidence: m.minHandPresenceConfidence,
      minTrackingConfidence: m.minTrackingConfidence,
    });
    try { this.landmarker = await mp.HandLandmarker.createFromOptions(this._fileset, opts(delegate)); }
    catch (e) {
      if (delegate === 'GPU') {
        this.log.warn('GPU delegate failed, falling back to CPU:', e && e.message ? e.message : e);
        this.landmarker = await mp.HandLandmarker.createFromOptions(this._fileset, opts('CPU'));
      } else throw e;
    }
    this._lastTs = 0; // timestamps must restart monotonic for a fresh landmarker
  }

  start(video, onResult, onFatal) {
    if (!this.landmarker) throw new Error('HandTracker.init() has not completed');
    this.stop();
    this.video = video; this.onResult = onResult; this.onFatal = onFatal; this.running = true;
    this._consec = 0; this._lastVideoTime = undefined; const token = ++this._token;
    this._schedule(token);
  }

  stop() {
    this.running = false; this._token++;
    const v = this.video;
    if (v && this._handle) { try { if (v.cancelVideoFrameCallback) v.cancelVideoFrameCallback(this._handle); else cancelAnimationFrame(this._handle); } catch (_) {} }
    this._handle = 0; this.video = null;
  }

  _schedule(token) {
    const v = this.video;
    if (!v || !this.running || token !== this._token) return;
    const cb = () => this._tick(token);
    this._handle = v.requestVideoFrameCallback ? v.requestVideoFrameCallback(cb) : requestAnimationFrame(cb);
  }

  _tick(token) {
    if (!this.running || token !== this._token) return;
    this._schedule(token);                         // schedule first so an exception can't stop the loop
    const v = this.video;
    if (!v || v.readyState < 2 || document.hidden) return;
    const now = performance.now();
    const maxFps = this.cfg.mediapipe.maxInferenceFps;
    if (maxFps > 0 && now - this._lastStart < 1000 / maxFps - 1) return;
    if (!v.requestVideoFrameCallback && v.currentTime === this._lastVideoTime) return;
    this._lastVideoTime = v.currentTime;
    this._lastStart = now;
    const ts = now > this._lastTs ? now : this._lastTs + 0.01;
    this._lastTs = ts;
    let res = null;
    try {
      res = this.landmarker.detectForVideo(v, ts);
      this._consec = 0;
    } catch (e) {
      this.stats.errors++; this._consec++;
      this.log.limited('infer-error', 2000, 'warn', 'Inference error:', e && e.message ? e.message : e);
      if (this._consec >= this.cfg.mediapipe.maxConsecutiveErrors) this._recover(token);
      return;
    }
    const t1 = performance.now();
    this.stats.inferMs += ((t1 - now) - this.stats.inferMs) * 0.1;
    this.stats.frames++; this._fpsN++;
    if (t1 - this._fpsT >= 1000) { this.stats.fps = (this._fpsN * 1000) / (t1 - this._fpsT); this._fpsN = 0; this._fpsT = t1; }
    try { this.onResult({ timestamp: now, result: res, inferMs: t1 - now }); }
    catch (e) { this.log.limited('result-error', 2000, 'error', 'Result handler threw:', e); }
  }

  async _recover(token) {
    this.running = false;                           // pause the loop while we rebuild
    this.log.warn('Too many inference errors — recreating the landmarker');
    for (let attempt = 1; attempt <= 5; attempt++) {
      try {
        try { this.landmarker.close(); } catch (_) {}
        this.landmarker = null;
        await new Promise((r) => setTimeout(r, Math.min(1200, 350 * attempt)));
        if (token !== this._token) return;          // stop()/start() happened meanwhile
        await this._create('CPU');
        this._consec = 0; this._lastVideoTime = undefined; this.running = true; this._schedule(token);
        this.log.info('MediaPipe recovered on CPU delegate');
        return;
      } catch (e) { this.log.warn('Recovery attempt ' + attempt + ' failed:', e && e.message ? e.message : e); }
    }
    if (this.onFatal) this.onFatal(new Error('MediaPipe could not recover'));
  }

  dispose() {
    this.stop();
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this._onVisibility);
    if (this.landmarker) { try { this.landmarker.close(); } catch (_) {} this.landmarker = null; }
  }
}
