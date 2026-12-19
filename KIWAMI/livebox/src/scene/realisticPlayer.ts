import * as THREE from "three";
import { loadBoxer } from "../boxer-kit/boxer-model";
import { BoxerRig } from "../boxer-kit/boxer-rig";
import { BoxerTrackingAdapter } from "../boxer-kit/boxer-tracking-adapter";
import { driveArm } from "../boxer-kit/boxer-punch-controller";
import type { BoxerAnimationController } from "../boxer-kit/boxer-animation-controller";
import type { HandFeat } from "../game/tracking";

/**
 * Full-body blue player boxer. MediaPipe's shoulder-relative hand features
 * are mapped into approximate world metres, then the supplied rig IK follows
 * both tracked wrists. Lost hands smoothly return to the authored guard pose.
 */
export class RealisticPlayer {
  scene: THREE.Object3D | null = null;
  rig: BoxerRig | null = null;
  animation: BoxerAnimationController | null = null;
  ready = false;
  private floorY = 1.2;
  private tracker = new BoxerTrackingAdapter({
    minConfidence: 0.5,
    smoothingSeconds: 0.035,
    toWorld: (sample) => new THREE.Vector3(
      THREE.MathUtils.clamp(-sample.x * 0.43, -0.78, 0.78),
      THREE.MathUtils.clamp(this.floorY + 1.48 - sample.y * 0.45, this.floorY + 0.62, this.floorY + 2.05),
      THREE.MathUtils.clamp(0.74 - (sample.z - 1) * 0.52, -0.15, 1.12),
    ),
  });

  async load(parent: THREE.Scene, floorY: number, z: number) {
    this.floorY = floorY;
    const fighter = await loadBoxer(new URL("Models/boxer-blue.glb", document.baseURI).href);
    this.scene = fighter.scene;
    this.rig = fighter.rig;
    this.animation = fighter.animation;
    fighter.scene.position.set(0, floorY, z);
    fighter.scene.rotation.y = Math.PI;
    fighter.scene.scale.setScalar(1);
    parent.add(fighter.scene);
    this.ready = true;
  }

  update(dt: number, left: HandFeat, right: HandFeat) {
    if (!this.rig || !this.animation) return;
    this.animation.update(dt);
    for (const [side, hand] of [["L", left], ["R", right]] as const) {
      const guard = this.rig.glove(side);
      const sample = this.tracker.sample(
        side,
        hand?.present ? { x: hand.rx, y: hand.ry, z: hand.ext, confidence: 1 } : null,
        guard,
        dt,
      );
      driveArm(this.rig, side, sample.position);
    }
    this.scene?.updateMatrixWorld(true);
  }

  gloveWorld(side: "L" | "R", target = new THREE.Vector3()) {
    if (!this.rig) return target.set(0, 0, 0);
    return target.copy(this.rig.glove(side));
  }
}
