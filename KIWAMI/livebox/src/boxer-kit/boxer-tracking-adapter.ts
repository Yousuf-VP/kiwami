import { Matrix4, Vector3 } from "three";
import type { Side } from "./boxer-rig";
export type Sample = { x: number; y: number; z: number; confidence?: number };
export type Hands = Partial<Record<Side, Sample | null>>;
export interface TrackingConfig {
  toWorld: Matrix4 | ((sample: Sample, side: Side) => Vector3);
  /** Offset from mapped tracker point to padded fist center in world metres. */
  offset?: Partial<Record<Side, Vector3>>;
  minConfidence?: number;
  smoothingSeconds?: number;
}
export class BoxerTrackingAdapter {
  private state: Partial<Record<Side, Vector3>> = {};
  constructor(readonly config: TrackingConfig) {}
  reset() {
    this.state = {};
  }
  sample(
    side: Side,
    raw: Sample | null | undefined,
    guard: Vector3,
    dt: number,
  ) {
    const c = this.config;
    const valid =
      raw &&
      [raw.x, raw.y, raw.z].every(Number.isFinite) &&
      (raw.confidence ?? 1) >= (c.minConfidence ?? 0.5);
    let target = guard.clone();
    if (valid) {
      target =
        typeof c.toWorld === "function"
          ? c.toWorld(raw, side).clone()
          : new Vector3(raw.x, raw.y, raw.z).applyMatrix4(c.toWorld);
      const offset = c.offset?.[side];
      if (offset) target.add(offset);
    }
    const tracked = !!valid && target.toArray().every(Number.isFinite);
    if (!tracked) target.copy(guard);
    const current = (this.state[side] ??= tracked
      ? target.clone()
      : guard.clone());
    const tau = tracked
      ? (c.smoothingSeconds ?? 0.035) /
        (1 + Math.min(4, current.distanceTo(target) * 15))
      : 0.095;
    current.lerp(target, tau <= 0 ? 1 : 1 - Math.exp(-dt / tau));
    return {
      tracked,
      position: current.clone(),
      rawDistance: target.distanceTo(guard),
    };
  }
}
