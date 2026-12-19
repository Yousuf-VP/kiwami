import { Bone, Quaternion, Vector3 } from "three";
import {
  BoxerHitDetection,
  type Hit,
  type Volume,
} from "./boxer-hit-detection";
import { BoxerTrackingAdapter, type Hands } from "./boxer-tracking-adapter";
import type { BoxerRig, Side } from "./boxer-rig";
import type {
  BoxerAnimationController,
  Punch,
} from "./boxer-animation-controller";
export interface ImpactHooks {
  onHit?: (event: Hit) => void;
  sound?: (cue: "block" | "impact", event: Hit) => void;
  camera?: (impulse: Vector3) => void;
  flash?: (point: Vector3, strength: number) => void;
}
const vec = () => new Vector3();
function aim(bone: Bone, current: Vector3, goal: Vector3) {
  const turn = new Quaternion().setFromUnitVectors(
    current.normalize(),
    goal.normalize(),
  );
  const parent = bone.parent!.getWorldQuaternion(new Quaternion());
  bone.quaternion
    .premultiply(parent.clone().invert().multiply(turn).multiply(parent))
    .normalize();
}
/** Post-animation two-link solve. The distal link includes the wrist-aligned glove. */
export function driveArm(rig: BoxerRig, s: Side, goal: Vector3) {
  const upper = rig.bone("UpperArm_" + s),
    elbow = rig.bone("Elbow_" + s);
  const a = upper.getWorldPosition(vec()),
    b = elbow.getWorldPosition(vec()),
    c = rig.glove(s);
  const u = a.distanceTo(b),
    v = b.distanceTo(c),
    axis = goal.clone().sub(a);
  if (axis.lengthSq() < 1e-9) return c;
  const length = Math.max(
    Math.abs(u - v) + 0.003,
    Math.min(u + v - 0.001, axis.length()),
  );
  axis.normalize();
  const along = (u * u - v * v + length * length) / (2 * length);
  const pole = b.clone().sub(a);
  pole.addScaledVector(axis, -pole.dot(axis));
  if (pole.lengthSq() < 1e-6) {
    pole
      .set(s === "L" ? 1 : -1, -1, 0)
      .transformDirection(rig.root.matrixWorld);
    pole.addScaledVector(axis, -pole.dot(axis));
  }
  const newElbow = axis
    .clone()
    .multiplyScalar(along)
    .addScaledVector(
      pole.normalize(),
      Math.sqrt(Math.max(0, u * u - along * along)),
    );
  aim(upper, b.sub(a), newElbow.clone());
  aim(
    elbow,
    rig.glove(s).sub(elbow.getWorldPosition(vec())),
    axis.multiplyScalar(length).sub(newElbow),
  );
  return rig.glove(s);
}
export class BoxerPunchController {
  private ready = { L: false, R: false };
  private restore = new Map<Bone, Quaternion>();
  constructor(
    readonly rig: BoxerRig,
    readonly animation: BoxerAnimationController,
    readonly tracker: BoxerTrackingAdapter,
    readonly hits = new BoxerHitDetection(),
    readonly hooks: ImpactHooks = {},
  ) {}
  private clearPose() {
    this.restore.forEach((q, b) => b.quaternion.copy(q));
    this.restore.clear();
  }
  reset() {
    this.ready = { L: false, R: false };
    this.clearPose();
    this.hits.reset();
    this.tracker.reset();
  }
  punch(type: Punch) {
    this.reset();
    this.animation.play(type);
  }
  /** Omit hands for authored playback. Pass {} when the camera has lost both hands. */
  update(dt: number, targets: Volume[], hands?: Hands) {
    this.clearPose();
    this.animation.update(dt);
    const events: Hit[] = [];
    for (const side of ["L", "R"] as const) {
      const guard = this.rig.glove(side);
      let center = guard,
        extension = 0;
      if (hands) {
        const sample = this.tracker.sample(side, hands[side], guard, dt);
        for (const name of ["UpperArm_", "Elbow_"]) {
          const b = this.rig.bone(name + side);
          this.restore.set(b, b.quaternion.clone());
        }
        center = driveArm(this.rig, side, sample.position);
        extension = center.distanceTo(guard);
        if (!sample.tracked || dt > 0.15) this.ready[side] = false;
        if (sample.tracked && sample.rawDistance < 0.16 && extension < 0.16)
          this.ready[side] = true;
        if (!this.ready[side]) {
          this.hits.reset(side);
          continue;
        }
      } else {
        this.ready[side] = false;
        const { motion, active } = this.animation;
        const phase = active.time / active.getClip().duration;
        if (
          !motion.endsWith(side) ||
          phase > (motion.startsWith("Uppercut") ? 0.59 : 0.5)
        ) {
          this.hits.reset(side);
          continue;
        }
        // Monotonic progress prevents rearming within the same authored strike.
        extension = phase * 0.5;
      }
      const event = this.hits.update(side, center, extension, targets, dt);
      if (!event) continue;
      events.push(event);
      this.hooks.onHit?.(event);
      this.hooks.sound?.(event.blocked ? "block" : "impact", event);
      this.hooks.camera?.(
        event.direction
          .clone()
          .multiplyScalar(event.strength * (event.blocked ? 0.003 : 0.009)),
      );
      this.hooks.flash?.(event.point.clone(), event.strength);
    }
    return events;
  }
}
