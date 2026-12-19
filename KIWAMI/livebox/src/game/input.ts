import { settingsStore } from "./store";
import { tracker, type PunchEvent } from "./tracking";

export interface Glove {
  present: boolean;
  x: number; // camera-space target
  y: number;
  z: number;
  fist: number;
  ext: number;
  up: boolean;
  speed: number;
}
export interface InputFrame {
  left: Glove;
  right: Glove;
  lean: number;
  duck: number;
  leanState: -1 | 0 | 1;
  duckState: boolean;
  guard: boolean;
  moveDir: number;
  bodyOk: boolean;
  source: "camera" | "keyboard";
}

const mkGlove = (): Glove => ({ present: false, x: 0, y: -0.12, z: -0.52, fist: 0, ext: 1, up: false, speed: 0 });

class Input {
  source: "camera" | "keyboard" = "camera";
  frame: InputFrame = {
    left: mkGlove(),
    right: mkGlove(),
    lean: 0,
    duck: 0,
    leanState: 0,
    duckState: false,
    guard: false,
    moveDir: 0,
    bodyOk: false,
    source: "camera",
  };
  punches: PunchEvent[] = [];
  private keys = new Set<string>();
  private kExt = [0, 0];
  private kLean = 0;
  private kDuck = 0;
  private attached = false;

  attachKeys() {
    if (this.attached) return;
    this.attached = true;
    window.addEventListener("keydown", (e) => {
      if (this.source !== "keyboard") return;
      const k = e.key.toLowerCase();
      if (e.repeat) {
        this.keys.add(k);
        return;
      }
      this.keys.add(k);
      if (k === "f" || k === "q") this.kPunch(0);
      if (k === "j" || k === "e") this.kPunch(1);
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener("blur", () => this.keys.clear());
  }
  private kPunch(i: number) {
    this.kExt[i] = 1;
    this.punches.push({ hand: i === 0 ? "L" : "R", power: 0.9, t: performance.now() });
  }

  setSource(s: "camera" | "keyboard") {
    this.source = s;
    this.frame.source = s;
    this.keys.clear();
  }

  update(dt: number) {
    const set = settingsStore.get();
    const f = this.frame;
    const sc = 0.62 * set.camSens;
    if (this.source === "camera") {
      const ft = tracker.feat;
      const apply = (g: Glove, h: typeof ft.left, side: -1 | 1) => {
        g.present = h.present;
        if (h.present) {
          g.x = Math.max(-0.68, Math.min(0.68, h.rx * sc));
          g.y = Math.max(-0.42, Math.min(0.18, -0.25 - h.ry * sc));
          g.z = Math.max(-0.9, Math.min(-0.38, -0.52 - (h.ext - 1) * 0.35));
        } else {
          // Keep the visible hands up near the chin when tracking briefly drops.
          g.x = side * 0.25;
          g.y = -0.1;
          g.z = -0.52;
        }
        g.fist = h.fist;
        g.ext = h.ext;
        g.up = h.up;
        g.speed = h.speed;
      };
      apply(f.left, ft.left, -1);
      apply(f.right, ft.right, 1);
      f.lean = ft.lean;
      f.duck = ft.duck;
      f.guard = ft.guard;
      f.moveDir = ft.moveDir;
      f.bodyOk = ft.body;
      const p = tracker.drain();
      if (p.length) this.punches.push(...p);
      if (this.punches.length > 30) this.punches.splice(0, this.punches.length - 30);
    } else {
      const k = this.keys;
      for (let i = 0; i < 2; i++) this.kExt[i] = Math.max(0, this.kExt[i] - dt * 4.5);
      const tl = (k.has("a") || k.has("arrowleft") ? -1 : 0) + (k.has("d") || k.has("arrowright") ? 1 : 0);
      this.kLean += (tl - this.kLean) * Math.min(1, dt * 10);
      const td = k.has("s") || k.has("arrowdown") ? 1 : 0;
      this.kDuck += (td - this.kDuck) * Math.min(1, dt * 10);
      f.lean = this.kLean;
      f.duck = this.kDuck;
      f.guard = k.has(" ");
      f.moveDir = tl;
      f.bodyOk = true;
      const up = k.has(" ");
      [f.left, f.right].forEach((g, i) => {
        const e = Math.sin(Math.min(1, this.kExt[i]) * Math.PI * 0.5);
        g.present = true;
        g.x = (i === 0 ? -0.55 : 0.55) * sc + (i === 0 ? 0.25 : -0.25) * e * sc;
        g.y = -0.12 + (up ? 0.04 : 0) * sc + e * 0.025;
        g.z = -0.52 - e * 0.45;
        g.ext = 1 + e;
        g.fist = 0.9;
        g.up = up;
        g.speed = e * 6;
      });
      f.left.y += 0.0;
    }
    // hysteresis states
    // More forgiving thresholds: ordinary webcam lean/crouch movements should register.
    const lt = this.source === "camera" ? 0.30 : 0.55;
    if (f.leanState === 0) f.leanState = f.lean < -lt ? -1 : f.lean > lt ? 1 : 0;
    else if (Math.abs(f.lean) < (this.source === "camera" ? 0.16 : 0.32) || Math.sign(f.lean) !== f.leanState) f.leanState = f.lean < -lt ? -1 : f.lean > lt ? 1 : 0;
    // Webcam crouches are subtle in a 2D camera; use a lower engage threshold with hysteresis.
    f.duckState = f.duckState ? f.duck > (this.source === "camera" ? 0.22 : 0.34) : f.duck > (this.source === "camera" ? 0.34 : 0.34);
  }
  drainPunches(): PunchEvent[] {
    if (!this.punches.length) return this.punches;
    const p = this.punches;
    this.punches = [];
    return p;
  }
}
export const input = new Input();
