import { Vector3 } from "three";
import type { BoxerRig, Side } from "./boxer-rig";
export type Zone = "head" | "chest" | "midsection" | "guard_L" | "guard_R";
export interface Volume {
  id: Zone;
  center: Vector3;
  radius: number;
}
export interface Hit {
  side: Side;
  zone: Zone;
  blocked: boolean;
  point: Vector3;
  direction: Vector3;
  speed: number;
  strength: number;
  fraction: number;
}
export function volumes(rig: BoxerRig): Volume[] {
  return [
    { id: "guard_L", center: rig.glove("L"), radius: 0.088 },
    { id: "guard_R", center: rig.glove("R"), radius: 0.088 },
    {
      id: "head",
      center: rig.point("Head", new Vector3(0, 0.016, 0.033)),
      radius: 0.103,
    },
    {
      id: "chest",
      center: rig.point("Chest", new Vector3(0, 0.14, 0.057)),
      radius: 0.168,
    },
    {
      id: "midsection",
      center: rig.point("Spine", new Vector3(0, 0.054, 0.061)),
      radius: 0.144,
    },
  ];
}
// First root of |relativeStart + t * relativeTravel|² = combinedRadius².
export function sweep(
  a: Vector3,
  b: Vector3,
  oldCenter: Vector3,
  center: Vector3,
  radius: number,
) {
  const s = a.clone().sub(oldCenter),
    v = b.clone().sub(center).sub(s);
  const c = s.lengthSq() - radius * radius;
  if (c <= 0) return 0;
  const d = s.dot(v),
    l = v.lengthSq(),
    disc = d * d - l * c;
  if (l < 1e-12 || d >= 0 || disc < 0) return null;
  const t = (-d - Math.sqrt(disc)) / l;
  return t >= 0 && t <= 1 ? t : null;
}
interface State {
  previous: Vector3;
  centers: Map<Zone, Vector3>;
  armed: boolean;
  wait: number;
  peak: number;
  inside: boolean;
}
export class BoxerHitDetection {
  private states: Partial<Record<Side, State>> = {};
  constructor(
    readonly radius = 0.081,
    readonly cooldown = 0.22,
    readonly minSpeed = 0.65,
  ) {}
  reset(side?: Side) {
    if (side) delete this.states[side];
    else this.states = {};
  }
  /** Call once per hand per frame. Extension = distance from the reference guard. */
  update(
    side: Side,
    center: Vector3,
    extension: number,
    targets: Volume[],
    dt: number,
  ): Hit | null {
    const prior = this.states[side];
    const centers = new Map(targets.map((z) => [z.id, z.center.clone()]));
    const inside = targets.some(
      (z) => z.center.distanceTo(center) <= z.radius + this.radius,
    );
    if (!prior || dt <= 0 || dt > 0.15) {
      this.states[side] = {
        previous: center.clone(),
        centers,
        armed: !inside && extension < 0.16,
        wait: 0,
        peak: extension,
        inside,
      };
      return null;
    }
    const delta = center.clone().sub(prior.previous),
      speed = delta.length() / dt;
    prior.wait = Math.max(0, prior.wait - dt);
    prior.peak = Math.max(prior.peak, extension);
    let result: Hit | null = null;
    if (prior.armed && !prior.inside && speed >= this.minSpeed) {
      for (const z of targets) {
        const old = prior.centers.get(z.id) ?? z.center;
        const t = sweep(
          prior.previous,
          center,
          old,
          z.center,
          this.radius + z.radius,
        );
        if (t === null || (result && t >= result.fraction)) continue;
        const glove = prior.previous.clone().lerp(center, t),
          normal = old.clone().lerp(z.center, t).sub(glove).normalize();
        if (delta.dot(normal) <= 0) continue;
        result = {
          zone: z.id,
          side,
          blocked: z.id.startsWith("guard"),
          fraction: t,
          point: glove.addScaledVector(normal, this.radius),
          direction: delta.clone().normalize(),
          speed,
          strength:
            Math.min(1, speed / 8) *
            Math.max(0, delta.clone().normalize().dot(normal)),
        };
      }
    }
    if (result || inside) {
      prior.armed = false;
      if (result) prior.wait = this.cooldown;
    } else if (
      !prior.armed &&
      prior.wait === 0 &&
      extension < 0.16 &&
      prior.peak - extension >= 0.065
    ) {
      prior.armed = true;
      prior.peak = extension;
    }
    prior.previous.copy(center);
    prior.inside = inside;
    prior.centers = centers;
    return result;
  }
}
