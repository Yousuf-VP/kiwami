import { Vector3 } from "three";
import type { BoxerAnimationController } from "./boxer-animation-controller";
import type { BoxerRig } from "./boxer-rig";
import type { Hit } from "./boxer-hit-detection";
export type Response = "Block" | "Duck" | "Lean";
export class BoxerDefenseController {
  private wait = 0;
  constructor(
    readonly rig: BoxerRig,
    readonly animation: BoxerAnimationController,
    readonly decide: (height: number) => Response = (h) =>
      h > 0.025 ? "Duck" : h < -0.18 ? "Lean" : "Block",
  ) {}
  respond(action: Response) {
    this.animation.play(action);
    this.wait = this.animation.active.getClip().duration + 0.08;
  }
  incoming(position: Vector3, velocity: Vector3) {
    if (this.wait > 0 || velocity.lengthSq() < 0.64) return false;
    const head = this.rig.point("Head"),
      delta = head.clone().sub(position);
    const time = delta.dot(velocity) / velocity.lengthSq();
    if (time <= 0 || time > 0.38 || delta.length() > 1.1) return false;
    const closest = position.clone().addScaledVector(velocity, time).sub(head);
    if (closest.length() > 0.48) return false;
    this.respond(this.decide(closest.y));
    return true;
  }
  onHit(hit: Hit) {
    if (!hit.blocked) this.respond(hit.zone === "head" ? "Lean" : "Block");
    else if (!this.wait) this.respond("Block");
  }
  guard() {
    this.wait = 0;
    this.animation.play("Guard");
  }
  update(dt: number) {
    this.wait = Math.max(0, this.wait - dt);
    this.animation.update(dt);
  }
}
