/* Keep the production LIVEBOX bundle in sync with the tracking loader. */
import type { HandLandmarker, PoseLandmarker } from "@mediapipe/tasks-vision";
import DepthWorker from "./depth.worker?worker&inline";
import { createStore, settingsStore } from "./store";

export interface V3 {
  x: number;
  y: number;
  z: number;
}
export interface HandFeat {
  present: boolean;
  source: "hand" | "pose" | "none";
  /** position relative to neutral shoulder centre, in shoulder-widths (x right, y down) */
  rx: number;
  ry: number;
  ext: number; // apparent size relative to neutral (1 = guard distance)
  fist: number; // 0 open .. 1 closed
  open: boolean;
  up: boolean; // wrist above shoulder line
  speed: number; // shoulder-widths per second
  wristRoll: number; // visual palm roll around the camera axis, radians
  lostMs: number;
}
export interface Feat {
  left: HandFeat;
  right: HandFeat;
  body: boolean;
  lean: number; // -1..1 (negative = user's left)
  leanRaw: number;
  duck: number; // 0..1
  duckRaw: number;
  guard: boolean;
  moveDir: -1 | 0 | 1;
  calibrated: boolean;
}
export interface PunchEvent {
  hand: "L" | "R";
  power: number;
  t: number;
}
export interface TrackStatus {
  camera: "off" | "requesting" | "live" | "denied" | "notfound" | "error";
  models: "idle" | "loading" | "ready" | "error";
  error: string;
  delegate: string;
  fps: number;
  latency: number;
  quality: number;
  left: boolean;
  right: boolean;
  body: boolean;
  neutral: number; // calibration progress 0..1
  calibrated: boolean;
  w: number;
  h: number;
  deviceLabel: string;
}

const isMobileTrackingDevice = () => matchMedia("(pointer: coarse)").matches || innerWidth < 720;

const EMPTY_HAND = (): HandFeat => ({ present: false, source: "none", rx: 0, ry: 1.5, ext: 1, fist: 0, open: true, up: false, speed: 0, wristRoll: 0, lostMs: 9999 });

class OneEuro {
  x: number | undefined;
  dx = 0;
  t = 0;
  constructor(public minCut = 1.4, public beta = 9, public dCut = 1.2) {}
  private a(cut: number, dt: number) {
    const tau = 1 / (2 * Math.PI * cut);
    return 1 / (1 + tau / dt);
  }
  f(v: number, t: number) {
    if (this.x === undefined) {
      this.x = v;
      this.t = t;
      return v;
    }
    const dt = Math.max(1e-3, t - this.t);
    this.t = t;
    this.dx += this.a(this.dCut, dt) * ((v - this.x) / dt - this.dx);
    const cut = this.minCut + this.beta * Math.abs(this.dx);
    this.x += this.a(cut, dt) * (v - this.x);
    return this.x;
  }
  reset() {
    this.x = undefined;
    this.dx = 0;
  }
}

interface Slot {
  filters: OneEuro[];
  lm: V3[];
  lastSeen: number; // ms
  wrist: V3;
  prevWrist: V3;
  rawWrist: V3;
  prevRawWrist: V3;
  size: number;
  prevExt: number;
  extVel: number;
  fist: number;
  lastPunch: number;
  speed: number;
  conf: number;
  lastT: number;
  prevRelDepth: number | null;
  depthExt: number;
  depthFrameAt: number;
  depthForward: number;
  maxExtSinceDepth: number;
  punchArmed: boolean;
}
const newSlot = (): Slot => ({
  filters: Array.from({ length: 63 }, () => new OneEuro(1.6, 24)),
  lm: Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 })),
  lastSeen: -1e9,
  wrist: { x: 0.5, y: 0.8, z: 0 },
  prevWrist: { x: 0.5, y: 0.8, z: 0 },
  rawWrist: { x: 0.5, y: 0.8, z: 0 },
  prevRawWrist: { x: 0.5, y: 0.8, z: 0 },
  size: 0.1,
  prevExt: 1,
  extVel: 0,
  fist: 0,
  lastPunch: 0,
  speed: 0,
  conf: 0,
  lastT: 0,
  prevRelDepth: null,
  depthExt: 1,
  depthFrameAt: 0,
  depthForward: 0,
  maxExtSinceDepth: 1,
  punchArmed: true,
});

interface Neutral {
  midX: number;
  headX: number;
  headY: number;
  shY: number;
  sw: number;
  sizeL: number;
  sizeR: number;
}

const HAND_LINES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
const POSE_LINES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 29], [28, 30], [27, 31], [28, 32]];
const POSE_IDX = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32];

export const trackStore = createStore<TrackStatus>({
  camera: "off",
  models: "idle",
  error: "",
  delegate: "-",
  fps: 0,
  latency: 0,
  quality: 0,
  left: false,
  right: false,
  body: false,
  neutral: 0,
  calibrated: false,
  w: 0,
  h: 0,
  deviceLabel: "",
});

class Tracker {
  video: HTMLVideoElement | null = null;
  stream: MediaStream | null = null;
  hands: HandLandmarker | null = null;
  pose: PoseLandmarker | null = null;
  running = false;
  canvases = new Set<HTMLCanvasElement>();
  feat: Feat = { left: EMPTY_HAND(), right: EMPTY_HAND(), body: false, lean: 0, leanRaw: 0, duck: 0, duckRaw: 0, guard: false, moveDir: 0, calibrated: false };
  punches: PunchEvent[] = [];
  private slots: [Slot, Slot] = [newSlot(), newSlot()];
  private poseFilters = new Map<number, [OneEuro, OneEuro]>();
  private poseLm: V3[] = [];
  private poseVis: number[] = [];
  private poseSeen = -1e9;
  private poseConf = 0;
  private neutral: Neutral | null = null;
  private acc: { n: number; midX: number; headX: number; headY: number; shY: number; sw: number; sL: number; sR: number; cL: number; cR: number } | null = null;
  private frame = 0;
  private lastTs = 0;
  private lastVideoTime = -1;
  private fpsCount = 0;
  private fpsT = 0;
  private lat = 0;
  private lastStatus = 0;
  private lastLean = 0;
  private lastLeanT = 0;
  private errors = 0;
  private loading: Promise<void> | null = null;
  private aspect = 4 / 3;
  private depthWorker: Worker | null = null;
  private depthBusy = false;
  private lastDepthCapture = 0;
  private depthFrame: { data: Float32Array; width: number; height: number; at: number } | null = null;
  private depthPolarity = 1;
  private depthPolarityVotes = 0;
  private labelFlip = false;
  private labelFlipScore = 0;
  private poseEvery = isMobileTrackingDevice() ? 3 : 2;
  private handsEvery = 1;
  private inferenceCostEma = 8;
  private neutralLast: { headX: number; headY: number; midX: number; midY: number; at: number } | null = null;

  /* ---------- devices ---------- */
  async listDevices(): Promise<MediaDeviceInfo[]> {
    try {
      const d = await navigator.mediaDevices.enumerateDevices();
      return d.filter((x) => x.kind === "videoinput");
    } catch {
      return [];
    }
  }

  /* ---------- lifecycle ---------- */
  async start(deviceId?: string): Promise<boolean> {
    if (this.running && this.stream && !deviceId) return true;
    if (this.running) this.stop(true);
    if (!navigator.mediaDevices?.getUserMedia) {
      trackStore.set({ camera: "error", error: "This browser does not expose camera access (needs HTTPS or localhost)." });
      return false;
    }
    trackStore.set({ camera: "requesting", error: "" });
    try {
      const constraints: MediaStreamConstraints = {
        audio: false,
        video: {
          width: { ideal: isMobileTrackingDevice() ? 480 : 640 },
          height: { ideal: isMobileTrackingDevice() ? 360 : 480 },
          frameRate: { ideal: isMobileTrackingDevice() ? 30 : 60, max: isMobileTrackingDevice() ? 30 : 60 },
          ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: "user" }),
        },
      };
      this.stream = await navigator.mediaDevices.getUserMedia(constraints);
    } catch (e) {
      const err = e as DOMException;
      const name = err?.name || "Error";
      if (name === "NotAllowedError" || name === "SecurityError") trackStore.set({ camera: "denied", error: "Camera permission was denied. Allow camera access in your browser's site settings, then retry." });
      else if (name === "NotFoundError" || name === "OverconstrainedError" || name === "DevicesNotFoundError") trackStore.set({ camera: "notfound", error: "No usable camera was found. Connect a webcam or choose another camera in Settings." });
      else if (name === "NotReadableError") trackStore.set({ camera: "error", error: "The camera is in use by another application. Close it and retry." });
      else trackStore.set({ camera: "error", error: `Camera error: ${err?.message || name}` });
      return false;
    }
    const v = document.createElement("video");    v.playsInline = true;
    v.muted = true;
    v.srcObject = this.stream;
    this.video = v;
    try {
      await v.play();
    } catch {
      /* autoplay may need gesture; continue */
    }
    const track = this.stream.getVideoTracks()[0];
    const st = track?.getSettings?.() || {};
    this.aspect = (st.width || 640) / (st.height || 480);
    trackStore.set({ camera: "live", w: st.width || 640, h: st.height || 480, deviceLabel: track?.label || "Camera" });
    this.lastVideoTime = -1;
    this.running = true;
    // Depth Anything V2 is a large secondary inference workload. Keep it off on
    // phones; MediaPipe hand landmarks and apparent hand expansion remain the
    // primary punch signals, so mobile punch recognition stays available.
    if (!isMobileTrackingDevice()) this.initDepthModel();
    void this.ensureModels();
    this.schedule();
    return true;
  }

  stop(keepModels = false) {
    this.running = false;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    if (this.video) this.video.srcObject = null;
    this.video = null;
    if (!keepModels) trackStore.set({ camera: "off", left: false, right: false, body: false, fps: 0, quality: 0 });
    this.punches = [];
  }

  private async ensureModels() {
    if (this.hands && this.pose) return;
    if (this.loading) return this.loading;
    trackStore.set({ models: "loading", error: "" });
    this.loading = (async () => {
      try {
        const mod = await import("@mediapipe/tasks-vision");
        const wasmBases = ["https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm", "https://unpkg.com/@mediapipe/tasks-vision@1.4.0/wasm"];
        const modelUrl = async (file: string, remote: string) => {
          const u = new URL("models/" + file, document.baseURI).href;
          try { const r = await fetch(u, { method: "HEAD" }); const ct = r.headers.get("content-type") || ""; if (r.ok && !ct.includes("text/html")) return u; } catch { /* use hosted model */ }
          return remote;
        };
        const handUrl = await modelUrl("hand_landmarker.task", "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task");
        const poseUrl = await modelUrl("pose_landmarker_lite.task", "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task");
        const failures: string[] = []; let handDelegate = "-"; let poseDelegate = "-";
        for (const base of wasmBases) {
          let fileset;
          try { fileset = await mod.FilesetResolver.forVisionTasks(base); } catch (error) { failures.push(String(error)); continue; }
          for (const delegate of ["GPU", "CPU"] as const) {
            if (!this.hands) {
              try { this.hands = await mod.HandLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetPath: handUrl, delegate }, runningMode: "VIDEO", numHands: 2, minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5 }); handDelegate = delegate; }
              catch (error) { failures.push("hand " + delegate + ": " + String(error)); }
            }
            if (!this.pose) {
              try { this.pose = await mod.PoseLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetPath: poseUrl, delegate }, runningMode: "VIDEO", numPoses: 1, minPoseDetectionConfidence: 0.45, minPosePresenceConfidence: 0.45, minTrackingConfidence: 0.45 }); poseDelegate = delegate; }
              catch (error) { failures.push("pose " + delegate + ": " + String(error)); }
            }
            if (this.hands && this.pose) break;
          }
          if (this.hands && this.pose) break;
        }
        if (!this.hands) throw new Error("Hand model unavailable. " + failures.join(" | "));
        if (!this.pose) console.warn("LIVEBOX: pose model unavailable; continuing with hand-only tracking.", failures);
        trackStore.set({ models: "ready", delegate: this.pose ? "hands:" + handDelegate + " / pose:" + poseDelegate : "hands:" + handDelegate + " (hands only)", error: "" });
      } catch (e) { trackStore.set({ models: "error", error: "Tracking models failed to load: " + (e as Error)?.message + ". Check your network connection and retry." }); }
      finally { this.loading = null; }
    })();
    return this.loading;
  }
  retryModels() {
    if (trackStore.get().models === "error") void this.ensureModels();
  }

  /* ---------- preview ---------- */
  attach(c: HTMLCanvasElement) {
    this.canvases.add(c);
  }
  detach(c: HTMLCanvasElement) {
    this.canvases.delete(c);
  }

  /* ---------- calibration ---------- */
  beginNeutral() {
    this.acc = { n: 0, midX: 0, headX: 0, headY: 0, shY: 0, sw: 0, sL: 0, sR: 0, cL: 0, cR: 0 };
    this.neutralLast = null;
    trackStore.set({ neutral: 0 });
  }
  cancelNeutral() {
    this.acc = null;
    this.neutralLast = null;
  }
  resetCalibration() {
    this.neutral = null;
    this.acc = null;
    this.neutralLast = null;
    trackStore.set({ calibrated: false, neutral: 0 });
  }
  get isCalibrated() {
    return !!this.neutral;
  }

  /* ---------- loop ---------- */
  private schedule() {
    const v = this.video;
    if (!v || !this.running) return;
    const cb = () => this.onFrame();
    if ("requestVideoFrameCallback" in v) (v as HTMLVideoElement & { requestVideoFrameCallback: (f: () => void) => void }).requestVideoFrameCallback(cb);
    else requestAnimationFrame(cb);
  }
  private onFrame() {
    if (!this.running) return;
    try {
      if (!document.hidden && this.video && this.video.readyState >= 2 && this.hands) this.process();
      else if (this.video && this.video.readyState >= 2) this.drawPreview();
    } catch (e) {
      this.errors++;
      if (this.errors > 8) {
        trackStore.set({ models: "error", error: `Tracking stopped after repeated errors: ${(e as Error)?.message || e}` });
        this.running = false;
        return;
      }
    }
    this.schedule();
  }

  private process() {
    const video = this.video!;
    // The RAF fallback can run faster than the camera. Process each decoded frame once.
    const videoTime = video.currentTime;
    if (!Number.isFinite(videoTime) || videoTime <= this.lastVideoTime) return;
    this.lastVideoTime = videoTime;
    const t0 = performance.now();
    let ts = t0;
    if (ts <= this.lastTs) ts = this.lastTs + 1;
    this.lastTs = ts;
    const now = t0;
    this.requestDepthFrame(video, now);
    this.frame++;
    if (this.pose && (this.frame % this.poseEvery === 0 || now - this.poseSeen > 600)) {
      const pr = this.pose.detectForVideo(video, ts + 0.5);
      this.updatePose(pr.landmarks?.[0], now);
    }
    if (this.hands && this.frame % this.handsEvery === 0) {
      const hr = this.hands.detectForVideo(video, ts);
      this.updateHands(hr.landmarks || [], hr.handedness || [], now);
    }
    this.derive(now);
    const cost = performance.now() - t0;
    this.inferenceCostEma += (cost - this.inferenceCostEma) * 0.08;
    if (this.frame % 30 === 0) {
      if (this.inferenceCostEma > 45) { this.poseEvery = 4; this.handsEvery = 2; }
      else if (this.inferenceCostEma > 30) { this.poseEvery = 4; this.handsEvery = 1; }
      else if (this.inferenceCostEma > 20) { this.poseEvery = 3; this.handsEvery = 1; }
      else if (this.inferenceCostEma < 14) { this.poseEvery = isMobileTrackingDevice() ? 3 : 2; this.handsEvery = 1; }
    }
    this.lat = this.lat * 0.8 + (performance.now() - t0) * 0.2;
    this.fpsCount++;
    if (now - this.fpsT > 1000) {
      const fps = (this.fpsCount * 1000) / (now - this.fpsT);
      this.fpsCount = 0;
      this.fpsT = now;
      trackStore.set({ fps: Math.round(fps), latency: Math.round(this.lat) });
    }
    if (now - this.lastStatus > 200) {
      this.lastStatus = now;
      const f = this.feat;
      const q = (f.left.present ? 0.3 * (f.left.source === "hand" ? this.slots[0].conf : 0.5) : 0) + (f.right.present ? 0.3 * (f.right.source === "hand" ? this.slots[1].conf : 0.5) : 0) + (f.body ? 0.4 * this.poseConf : 0);
      trackStore.set({ left: f.left.present, right: f.right.present, body: f.body, quality: Math.min(1, q / 0.95), calibrated: !!this.neutral });
    }
    this.drawPreview();
  }

  private updatePose(lm: { x: number; y: number; z: number; visibility?: number }[] | undefined, now: number) {
    if (!lm || lm.length < 25) return;
    const t = now / 1000;
    const need = [0, 11, 12];
    const vis = need.reduce((a, i) => a + (lm[i].visibility ?? 0), 0) / need.length;
    this.poseConf = vis;
    for (let i = 0; i < 33; i++) {
      const L = lm[i];
      let x = 1 - L.x;
      let y = L.y;
      if (POSE_IDX.includes(i)) {
        let f = this.poseFilters.get(i);
        if (!f) {
          f = [new OneEuro(1.8, 9), new OneEuro(1.8, 9)];
          this.poseFilters.set(i, f);
        }
        if (now - this.poseSeen > 700) {
          f[0].reset();
          f[1].reset();
        }
        x = f[0].f(x, t);
        y = f[1].f(y, t);
      }
      this.poseLm[i] = { x, y, z: L.z };
      this.poseVis[i] = L.visibility ?? 0;
    }
    if (vis > 0.5) this.poseSeen = now;
  }

  private updateHands(lms: { x: number; y: number; z: number }[][], hand: { categoryName: string; score: number }[][], now: number) {
    const t = now / 1000;
    const poseFresh = now - this.poseSeen < 500;
    const refs: (V3 | null)[] = [null, null];
    for (let s = 0; s < 2; s++) {
      const wi = s === 0 ? 15 : 16;
      if (poseFresh && (this.poseVis[wi] ?? 0) > 0.35) refs[s] = this.poseLm[wi];
      else if (now - this.slots[s].lastSeen < 700) refs[s] = this.slots[s].wrist;
    }
    const n = Math.min(2, lms.length);
    if (n === 2) {
      const separation = Math.abs(lms[0][0].x - lms[1][0].x) * this.aspect;
      const leftmost = lms[0][0].x > lms[1][0].x ? 0 : 1;
      const label0 = hand[0]?.[0]?.categoryName;
      const label1 = hand[1]?.[0]?.categoryName;
      if (separation > 0.12 && label0 && label1 && label0 !== label1 && (hand[leftmost]?.[0]?.score ?? 0) > 0.45) {
        const leftmostIsLabelLeft = hand[leftmost]?.[0]?.categoryName === "Left";
        const evidence = leftmostIsLabelLeft ? -1 : 1;
        this.labelFlipScore += (evidence - this.labelFlipScore) * 0.08;
        if (Math.abs(this.labelFlipScore) > 0.12) this.labelFlip = this.labelFlipScore > 0;
      }
    }
    const cost = (i: number, s: number) => {
      const w = lms[i][0];
      const mx = 1 - w.x;
      const label = hand[i]?.[0]?.categoryName;
      const labelSlot = label === "Left" || label === "Right"
        ? ((label === "Left") !== this.labelFlip ? 0 : 1)
        : -1;
      let c = labelSlot < 0 || labelSlot === s ? 0 : 0.12;
      const r = refs[s];
      if (r) c += Math.hypot((mx - r.x) * this.aspect, w.y - r.y);
      else c += s === 0 ? Math.max(0, mx - 0.55) : Math.max(0, 0.45 - mx);
      const midX = poseFresh ? (this.poseLm[11].x + this.poseLm[12].x) * 0.5 : (this.neutral?.midX ?? 0.5);
      const shoulderWidth = poseFresh ? Math.max(0.08, Math.hypot((this.poseLm[11].x - this.poseLm[12].x) * this.aspect, this.poseLm[11].y - this.poseLm[12].y)) : Math.max(0.08, this.neutral?.sw ?? 0.3);
      const rel = ((mx - midX) * this.aspect) / shoulderWidth;
      const expected = s === 0 ? -1 : 1;
      if (rel * expected < -0.1) c += Math.min(0.55, -rel * expected * 0.16);
      return c;
    };
    const assign: number[] = [-1, -1]; // slot -> hand idx
    if (n === 1) {
      const c0 = cost(0, 0);
      const c1 = cost(0, 1);
      assign[c0 <= c1 ? 0 : 1] = 0;
    } else if (n === 2) {
      const a = cost(0, 0) + cost(1, 1);
      const b = cost(0, 1) + cost(1, 0);
      if (a <= b) {
        assign[0] = 0;
        assign[1] = 1;
      } else {        assign[0] = 1;
        assign[1] = 0;
      }
    }
    for (let s = 0; s < 2; s++) {
      const slot = this.slots[s];
      const idx = assign[s];
      if (idx >= 0) {
        const raw = lms[idx];
        const detectionScore = hand[idx]?.[0]?.score ?? 0.7;
        // Reject incomplete, non-finite, or low-confidence detections before they
        // can contaminate the filtered landmark history.
        const validLandmarks = raw.length >= 21 && raw.every((point) =>
          Number.isFinite(point.x) && Number.isFinite(point.y) && Number.isFinite(point.z) &&
          point.x >= -0.25 && point.x <= 1.25 && point.y >= -0.25 && point.y <= 1.25
        );
        if (detectionScore < 0.5 || !validLandmarks) continue;
        if (now - slot.lastSeen > 400) slot.filters.forEach((f) => f.reset());
        for (let k = 0; k < 21; k++) {
          const p = raw[k];
          slot.lm[k].x = slot.filters[k * 3].f(1 - p.x, t);
          slot.lm[k].y = slot.filters[k * 3 + 1].f(p.y, t);
          slot.lm[k].z = slot.filters[k * 3 + 2].f(p.z, t);
        }
        slot.prevWrist = { ...slot.wrist };
        slot.wrist = { ...slot.lm[0] };
        slot.prevRawWrist = { ...slot.rawWrist };
        slot.rawWrist = { x: 1 - raw[0].x, y: raw[0].y, z: raw[0].z };
        slot.conf = hand[idx]?.[0]?.score ?? 0.7;
        const a = this.aspect;
        const d = (i: number, j: number) => Math.hypot((slot.lm[i].x - slot.lm[j].x) * a, slot.lm[i].y - slot.lm[j].y);
        const size = (d(0, 9) + d(5, 17) * 1.4) / 2;
        slot.size = slot.size * 0.35 + size * 0.65;
        // fist detection from finger curl
        let curl = 0;
        for (const [mcp, tip] of [[5, 8], [9, 12], [13, 16], [17, 20]]) {
          const ratio = d(tip, 0) / Math.max(1e-4, d(mcp, 0));
          curl += Math.min(1, Math.max(0, (1.85 - ratio) / 0.8));
        }
        slot.fist = slot.fist * 0.5 + (curl / 4) * 0.5;
        slot.lastSeen = now;
      }
    }
    // Accumulate neutral only while the player is still. Moving frames reset
    // the sample window so the baseline cannot be captured mid-motion.
    if (this.acc && this.feat.body) {
      const p = this.poseLm;
      const a = this.acc;
      const midX = (p[11].x + p[12].x) / 2;
      const midY = (p[11].y + p[12].y) / 2;
      const swNow = Math.max(0.08, Math.hypot((p[11].x - p[12].x) * this.aspect, p[11].y - p[12].y));
      const prev = this.neutralLast;
      const calDt = prev ? Math.max(0.001, (now - prev.at) / 1000) : 0;
      const headSpeed = prev ? Math.hypot((p[0].x - prev.headX) * this.aspect, p[0].y - prev.headY) / swNow / calDt : 0;
      const bodySpeed = prev ? Math.hypot((midX - prev.midX) * this.aspect, midY - prev.midY) / swNow / calDt : 0;
      const handMoving = this.slots.some((slot) => now - slot.lastSeen < 180 && slot.speed > 0.55);
      this.neutralLast = { headX: p[0].x, headY: p[0].y, midX, midY, at: now };
      if (calDt > 0 && (headSpeed > 0.42 || bodySpeed > 0.3 || handMoving)) {
        Object.assign(a, { n: 0, midX: 0, headX: 0, headY: 0, shY: 0, sw: 0, sL: 0, sR: 0, cL: 0, cR: 0 });
        trackStore.set({ neutral: 0 });
      } else {
        a.n++;
        a.midX += midX;
        a.headX += p[0].x;
        a.headY += p[0].y;
        a.shY += midY;
        a.sw += swNow;
        if (now - this.slots[0].lastSeen < 200) { a.sL += this.slots[0].size; a.cL++; }
        if (now - this.slots[1].lastSeen < 200) { a.sR += this.slots[1].size; a.cR++; }
        trackStore.set({ neutral: Math.min(1, a.n / 36) });
        if (a.n >= 36) {
          const n = a.n;
          this.neutral = { midX: a.midX / n, headX: a.headX / n, headY: a.headY / n, shY: a.shY / n, sw: a.sw / n, sizeL: a.cL ? a.sL / a.cL : 0.1, sizeR: a.cR ? a.sR / a.cR : 0.1 };
          this.acc = null;
          this.neutralLast = null;
          trackStore.set({ calibrated: true, neutral: 1 });
        }
      }
    }
  }

  private sampleDepth(frame: { data: Float32Array; width: number; height: number }, x: number, y: number): number | null {
    const cx = Math.max(0, Math.min(frame.width - 1, Math.round(x * (frame.width - 1))));
    const cy = Math.max(0, Math.min(frame.height - 1, Math.round(y * (frame.height - 1))));
    let sum = 0, count = 0;
    for (let oy = -2; oy <= 2; oy++) for (let ox = -2; ox <= 2; ox++) {
      const xx = cx + ox, yy = cy + oy;
      if (xx < 0 || yy < 0 || xx >= frame.width || yy >= frame.height) continue;
      const v = frame.data[yy * frame.width + xx];
      if (Number.isFinite(v)) { sum += v; count++; }
    }
    return count ? sum / count : null;
  }

  private initDepthModel() {
    if (this.depthWorker) return;
    try {
      const worker = new DepthWorker();
      this.depthWorker = worker;
      worker.onmessage = (event: MessageEvent) => {
        const data = event.data;
        if (data?.type === "depth" && data.buffer) {
          this.depthFrame = { data: new Float32Array(data.buffer), width: data.width, height: data.height, at: data.at };
          this.depthBusy = false;
        } else if (data?.type === "error") {
          this.depthBusy = false;
          console.warn("LIVEBOX depth model:", data.message);
        }
      };
      worker.onerror = () => { this.depthBusy = false; };
    } catch (error) {
      console.warn("LIVEBOX depth worker unavailable:", error);
    }
  }

  private requestDepthFrame(video: HTMLVideoElement, now: number) {
    if (!this.depthWorker || this.depthBusy || now - this.lastDepthCapture < 320) return;
    this.depthBusy = true;
    this.lastDepthCapture = now;
    void createImageBitmap(video).then((bitmap) => {
      if (!this.running || !this.depthWorker) { bitmap.close(); this.depthBusy = false; return; }
      this.depthWorker.postMessage({ type: "frame", bitmap, at: now }, [bitmap]);
    }).catch(() => { this.depthBusy = false; });
  }

  private derive(now: number) {
    const poseFresh = now - this.poseSeen < 500;
    const sset = settingsStore.get();
    const sens = sset.moveSens;
    const body = poseFresh && this.poseLm.length >= 25 && (this.poseVis[11] ?? 0) > 0.45 && (this.poseVis[12] ?? 0) > 0.45;
    const f = this.feat;
    f.body = body;
    const p = this.poseLm;
    if (!this.neutral && body && !this.acc && this.poseConf > 0.8) {
      // auto-neutral from first stable view (uncalibrated fallback)
      const sw = Math.hypot((p[11].x - p[12].x) * this.aspect, p[11].y - p[12].y);
      this.neutral = { midX: (p[11].x + p[12].x) / 2, headX: p[0].x, headY: p[0].y, shY: (p[11].y + p[12].y) / 2, sw, sizeL: 0.1, sizeR: 0.1 };
      this.autoNeutral = true;
    }
    const n = this.neutral;
    f.calibrated = !!n && !this.autoNeutral;
    // body
    if (body && n) {
      const midX = (p[11].x + p[12].x) / 2;
      const shY = (p[11].y + p[12].y) / 2;
      // Prioritize nose/head displacement so the camera follows actual head movement,
      // while retaining a small torso contribution to reject noisy face landmarks.
      const headLean = ((p[0].x - n.headX) * this.aspect) / n.sw;
      const torsoLean = ((midX - n.midX) * this.aspect) / n.sw;
      const leanRaw = headLean * 0.82 + torsoLean * 0.18;
      // Keep lateral movement and ducking independent. A sideways lean can
      // move the nose vertically in the image; measure ducking as the nose
      // dropping relative to the shoulder line instead of absolute image Y.
      const headToShoulder = p[0].y - shY;
      const neutralHeadToShoulder = n.headY - n.shY;
      // A real crouch lowers the shoulders and head together. The old
      // head-to-shoulder-only signal cancelled that movement out.
      const shoulderDrop = (shY - n.shY) / n.sw;
      const headDrop = (p[0].y - n.headY) / n.sw;
      const relativeHeadDrop = (headToShoulder - neutralHeadToShoulder) / n.sw;
      // Ducking is a whole-upper-body drop, not a head nod. Ignore the old
      // head-to-shoulder-only signal, which falsely triggered while standing.
      const duckRaw = Math.max(0, shoulderDrop * 0.82 + headDrop * 0.18);
      const lt = 0.34 / sens;
      const duckDeadzone = 0.075;
      const dt = 0.30 / sens;
      const cleanLean = Math.abs(leanRaw) < 0.045 ? 0 : Math.sign(leanRaw) * (Math.abs(leanRaw) - 0.045);
      const cleanDuck = Math.max(0, duckRaw - duckDeadzone);
      f.leanRaw = leanRaw;
      f.duckRaw = duckRaw;
      f.lean = Math.max(-1, Math.min(1, cleanLean / (lt * 1.25)));
      const duckTarget = Math.max(0, Math.min(1, cleanDuck / (dt * 1.25)));
      f.duck = f.duck * 0.58 + duckTarget * 0.42;
      const tNow = now / 1000;
      if (this.lastLeanT) {
        const v = (leanRaw - this.lastLean) / Math.max(0.01, tNow - this.lastLeanT);
        f.moveDir = v > 0.9 ? 1 : v < -0.9 ? -1 : 0;
      }
      this.lastLean = leanRaw;
      this.lastLeanT = tNow;
    } else {
      f.lean *= 0.9;
      f.duck *= 0.9;
      f.moveDir = 0;
    }
    // hands
    for (let s = 0; s < 2; s++) {
      const h = s === 0 ? f.left : f.right;
      const slot = this.slots[s];
      const lost = now - slot.lastSeen;
      const hasHand = lost < 260;
      const poseWi = s === 0 ? 15 : 16;
      const poseOk = poseFresh && (this.poseVis[poseWi] ?? 0) > 0.5;
      h.lostMs = lost;
      if (hasHand) {
        h.present = true;
        h.source = "hand";
      } else if (poseOk) {
        h.present = true;
        h.source = "pose";
      } else {
        h.present = false;
        h.source = "none";
      }
      const w = h.source === "pose" ? p[poseWi] : slot.wrist;
      if (h.present && w) {
        if (h.source === "hand") {
          const indexBase = slot.lm[5];
          const pinkyBase = slot.lm[17];
          // Palm-line angle is used only to animate the avatar wrist visually.
          h.wristRoll = Math.atan2(indexBase.y - pinkyBase.y, indexBase.x - pinkyBase.x);
        } else {
          h.wristRoll *= 0.85;
        }
        const nn = n ?? { midX: 0.5, shY: 0.55, sw: 0.3, sizeL: 0.1, sizeR: 0.1, headX: 0.5, headY: 0.3 };
        const rxT = ((w.x - nn.midX) * this.aspect) / nn.sw;
        const ryT = (w.y - nn.shY) / nn.sw;
        h.rx = h.rx * 0.2 + rxT * 0.8;
        h.ry = h.ry * 0.2 + ryT * 0.8;
        if (h.source === "hand") {
          const base = (s === 0 ? nn.sizeL : nn.sizeR) || 0.1;
          const shoulderScale = body && n ? Math.hypot((p[11].x - p[12].x) * this.aspect, p[11].y - p[12].y) / Math.max(0.001, n.sw) : 1;
          const ext = slot.size / base / Math.max(0.72, shoulderScale);
          h.ext = Math.max(0.6, Math.min(3, ext));
          h.fist = slot.fist;
          h.open = slot.fist < 0.28;
        } else {
          h.ext += (1 - h.ext) * 0.1;
        }
        h.up = ryT < 0.15;
      } else {
        h.ry += (2 - h.ry) * 0.05; // drift down when lost
        h.ext += (1 - h.ext) * 0.1;
        h.up = false;
      }
      // Responsive punch detection. MediaPipe hand landmarks stay the primary
      // signal; scene depth is supplemental and must never disable a valid punch.
      const dt = slot.lastT ? Math.max(0.01, (now - slot.lastT) / 1000) : 0.033;
      slot.lastT = now;
      if (h.source === "hand" && lost < 100) {
        // Use the unsmoothed wrist delta for fast-motion recognition. The
        // rendered landmarks remain filtered, but smoothing can otherwise
        // flatten a quick punch into a slow reach.
        const dx = (slot.rawWrist.x - slot.prevRawWrist.x) * this.aspect;
        const dy = slot.rawWrist.y - slot.prevRawWrist.y;
        const rawSpeed = Math.hypot(dx, dy) / Math.max(0.001, n?.sw || 0.3) / dt;
        slot.speed = slot.speed * 0.18 + rawSpeed * 0.82;
        h.speed = slot.speed;

        const extDelta = h.ext - slot.prevExt;
        slot.extVel = slot.extVel * 0.25 + (extDelta / dt) * 0.75;
        slot.prevExt = h.ext;
        slot.maxExtSinceDepth = Math.max(slot.maxExtSinceDepth, h.ext);

        const df = this.depthFrame;
        if (df && now - df.at < 850 && df.at > slot.depthFrameAt && body) {
          const handX = (slot.lm[0].x + slot.lm[5].x + slot.lm[9].x + slot.lm[13].x + slot.lm[17].x) / 5;
          const handY = (slot.lm[0].y + slot.lm[5].y + slot.lm[9].y + slot.lm[13].y + slot.lm[17].y) / 5;          const shoulderX = (p[11].x + p[12].x) / 2;
          const shoulderY = (p[11].y + p[12].y) / 2;
          const handDepth = this.sampleDepth(df, 1 - handX, handY);
          const bodyDepth = this.sampleDepth(df, 1 - shoulderX, shoulderY);
          if (handDepth !== null && bodyDepth !== null) {
            const relativeDepth = handDepth - bodyDepth;
            if (slot.prevRelDepth !== null) {
              const dDepth = relativeDepth - slot.prevRelDepth;
              const dExt = slot.maxExtSinceDepth - slot.depthExt;
              if (Math.abs(dExt) > 0.018 && Math.abs(dDepth) > 0.008) {
                const vote = Math.sign(dExt * dDepth);
                this.depthPolarityVotes = Math.max(-9, Math.min(9, this.depthPolarityVotes + vote));
                if (Math.abs(this.depthPolarityVotes) >= 3) this.depthPolarity = Math.sign(this.depthPolarityVotes);
              }
              slot.depthForward = dDepth * this.depthPolarity;
            }
            slot.prevRelDepth = relativeDepth;
            slot.depthExt = slot.maxExtSinceDepth;
            slot.depthFrameAt = df.at;
            slot.maxExtSinceDepth = h.ext;
          }
        }

        const mpForward = slot.prevRawWrist.z - slot.rawWrist.z;
        const depthFresh = !!df && now - df.at < 650;
        const modelForward = depthFresh && slot.depthForward > 0.014;
        const landmarkForward = mpForward > 0.012;

        // Multi-signal punch recognition: apparent hand expansion, forward
        // landmark/depth movement, and a fast wrist snap are independent cues.
        // The wrist-snap fallback keeps punches detectable on webcams where
        // MediaPipe depth is noisy or the hand-size baseline is imperfect.
        const wristMotion = slot.speed > 0.82 / sens && Math.hypot(dx, dy) > 0.012;
        const reaching = h.ext >= 1.005 && (slot.extVel > 0.018 / sens || extDelta > 0.0022);
        const fastReach = slot.speed > 0.42 / sens && (extDelta > 0.0012 || h.ext >= 1.0);
        const forwardConfirmed = landmarkForward || modelForward || fastReach || wristMotion;

        // Re-arm after the hand settles, even if its apparent size never
        // returns below the old fixed threshold (common with auto-calibration).
        if (!slot.punchArmed && (h.ext < 1.01 || (now - slot.lastPunch > 360 && slot.speed < 0.32))) slot.punchArmed = true;
        if (slot.punchArmed && (reaching || fastReach || wristMotion || landmarkForward || modelForward) && forwardConfirmed && now - slot.lastPunch > 260 && dt < 0.35) {
          slot.lastPunch = now;
          slot.punchArmed = false;
          const depthPower = Math.max(modelForward ? slot.depthForward / 0.045 : 0, landmarkForward ? mpForward / 0.07 : 0);
          const punchSpeed = Math.max(0.65, Math.min(1.5, slot.extVel / 0.85 + slot.speed * 0.12 + depthPower * 0.2));
          const power = Math.min(1.5, Math.max(0.5, punchSpeed));
          this.punches.push({ hand: s === 0 ? "L" : "R", power: power * (0.85 + 0.3 * h.fist), t: now });
          if (this.punches.length > 20) this.punches.shift();
        }
      } else {
        slot.speed *= 0.8;
        h.speed = slot.speed;
        slot.extVel = 0;
        slot.prevExt = h.ext;
        slot.maxExtSinceDepth = h.ext;
        if (h.ext < 1.025) slot.punchArmed = true;
      }
    }
    f.guard = f.left.present && f.right.present && f.left.up && f.right.up && Math.abs(f.left.rx) < 1.6 && Math.abs(f.right.rx) < 1.6;
  }
  autoNeutral = false;
  get elbowsVisible() {
    return performance.now() - this.poseSeen < 500 && (this.poseVis[13] ?? 0) > 0.4 && (this.poseVis[14] ?? 0) > 0.4;
  }
  get leanNow() {
    return this.feat.lean;
  }

  /** Clear auto-neutral flag after explicit calibration */
  markCalibrated() {
    this.autoNeutral = false;
  }
  drain(): PunchEvent[] {
    if (!this.punches.length) return this.punches;
    const p = this.punches;
    this.punches = [];
    return p;
  }

  /* ---------- drawing ---------- */
  private drawPreview() {
    const video = this.video;
    if (!video || !this.canvases.size) return;
    const mirror = settingsStore.get().mirror;
    for (const c of this.canvases) {
      const ctx = c.getContext("2d");
      if (!ctx) continue;
      // Match the canvas backing dimensions to the real camera frame.
      // This keeps the video and all MediaPipe landmarks in one undistorted
      // coordinate space on desktop webcams with non-4:3 aspect ratios.
      const sourceW = video.videoWidth || 640;
      const sourceH = video.videoHeight || 480;
      if (c.width !== sourceW) c.width = sourceW;
      if (c.height !== sourceH) c.height = sourceH;
      const w = c.width;
      const h = c.height;
      ctx.save();
      ctx.clearRect(0, 0, w, h);
      if (mirror) {
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, 0, 0, w, h);
      ctx.restore();
      // landmarks stored mirrored => when mirror display, x*w; else (1-x)*w
      const X = (x: number) => (mirror ? x : 1 - x) * w;
      const Y = (y: number) => y * h;
      const now = performance.now();
      const lw = Math.max(2, w / 160);
      if (now - this.poseSeen < 500 && this.poseLm.length > 24) {
        ctx.strokeStyle = "rgba(255,255,255,0.75)";
        ctx.lineWidth = lw;
        ctx.beginPath();
        for (const [a, b] of POSE_LINES) {
          if ((this.poseVis[a] ?? 0) < 0.4 || (this.poseVis[b] ?? 0) < 0.4) continue;
          ctx.moveTo(X(this.poseLm[a].x), Y(this.poseLm[a].y));
          ctx.lineTo(X(this.poseLm[b].x), Y(this.poseLm[b].y));
        }
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        for (const i of [0, 11, 12, 13, 14, 15, 16]) {
          if ((this.poseVis[i] ?? 0) < 0.4) continue;
          ctx.beginPath();
          ctx.arc(X(this.poseLm[i].x), Y(this.poseLm[i].y), lw * 1.4, 0, 7);
          ctx.fill();
        }
      }
      for (let s = 0; s < 2; s++) {
        const slot = this.slots[s];
        if (now - slot.lastSeen > 260) continue;
        const col = s === 0 ? "#22d3ee" : "#fb923c";
        ctx.strokeStyle = col;
        ctx.fillStyle = col;
        ctx.lineWidth = lw * 0.8;
        ctx.beginPath();
        for (const [a, b] of HAND_LINES) {
          ctx.moveTo(X(slot.lm[a].x), Y(slot.lm[a].y));
          ctx.lineTo(X(slot.lm[b].x), Y(slot.lm[b].y));
        }
        ctx.stroke();
        for (let k = 0; k < 21; k++) {
          ctx.beginPath();
          ctx.arc(X(slot.lm[k].x), Y(slot.lm[k].y), lw * (k === 0 ? 1.8 : 1), 0, 7);
          ctx.fill();
        }
        ctx.font = `bold ${Math.round(w / 22)}px sans-serif`;
        ctx.fillText(s === 0 ? "LEFT" : "RIGHT", X(slot.lm[0].x) - w * 0.04, Y(slot.lm[0].y) + w * 0.05);
      }
    }
  }
}

export const tracker = new Tracker();