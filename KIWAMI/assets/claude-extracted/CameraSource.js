// CameraSource.js — webcam capture only. Knows nothing about MediaPipe or Three.js.
export class CameraSource {
  constructor(cfg, log) { this.cfg = cfg; this.log = log; this.video = null; this.stream = null; this.onEnded = null; this._token = 0; }
  get aspect() { return this.video && this.video.videoWidth ? this.video.videoWidth / this.video.videoHeight : 4 / 3; }

  /** @returns {Promise<HTMLVideoElement>} rejects with an Error whose `.code` is one of: insecure, unsupported, denied, notfound, busy, failed */
  async start() {
    const token = ++this._token;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw Object.assign(new Error('Camera API unavailable in this browser'), { code: 'unsupported' });
    }
    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      throw Object.assign(new Error('Camera needs HTTPS or localhost'), { code: 'insecure' });
    }
    const c = this.cfg.camera;
    const video = {
      width: { ideal: c.width }, height: { ideal: c.height }, frameRate: { ideal: c.frameRate },
      facingMode: c.deviceId ? undefined : c.facingMode,
      deviceId: c.deviceId ? { exact: c.deviceId } : undefined,
    };
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video, audio: false }); }
    catch (e) {
      const n = e && e.name;
      const code = n === 'NotAllowedError' || n === 'SecurityError' ? 'denied'
        : n === 'NotFoundError' || n === 'OverconstrainedError' ? 'notfound'
        : n === 'NotReadableError' || n === 'AbortError' ? 'busy' : 'failed';
      throw Object.assign(new Error(e && e.message ? e.message : 'getUserMedia failed'), { code, cause: e });
    }
    if (token !== this._token) { stream.getTracks().forEach((t) => t.stop()); throw Object.assign(new Error('Cancelled'), { code: 'cancelled' }); }
    this.stream = stream;
    const v = document.createElement('video');
    v.setAttribute('playsinline', ''); v.muted = true; v.autoplay = true; v.srcObject = stream;
    // Must be in the DOM for some browsers to keep decoding; kept invisible unless the preview is enabled.
    v.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:0;pointer-events:none;z-index:-1';
    document.body.appendChild(v);
    this.video = v;
    const track = stream.getVideoTracks()[0];
    if (track) track.addEventListener('ended', () => { if (this.onEnded) this.onEnded(); });
    await new Promise((res, rej) => {
      const t = setTimeout(() => rej(Object.assign(new Error('Camera timed out'), { code: 'failed' })), 8000);
      v.onloadedmetadata = () => { clearTimeout(t); res(); };
    }).catch((e) => { this.stop(); throw e; });
    try { await v.play(); } catch (e) { this.stop(); throw Object.assign(new Error('Video could not start: ' + e.message), { code: 'failed' }); }
    if (token !== this._token) { this.stop(); throw Object.assign(new Error('Cancelled'), { code: 'cancelled' }); }
    return v;
  }

  setPreview(on) {
    if (!this.video) return;
    this.video.style.cssText = on
      ? 'position:fixed;right:12px;bottom:12px;width:200px;height:auto;opacity:.65;transform:scaleX(-1);border-radius:8px;pointer-events:none;z-index:9998'
      : 'position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:0;pointer-events:none;z-index:-1';
  }

  stop() {
    this._token++;
    if (this.stream) { this.stream.getTracks().forEach((t) => { try { t.stop(); } catch (_) {} }); this.stream = null; }
    if (this.video) { try { this.video.pause(); } catch (_) {} this.video.srcObject = null; if (this.video.parentNode) this.video.parentNode.removeChild(this.video); this.video = null; }
  }
}
