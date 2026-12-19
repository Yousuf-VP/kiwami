import * as THREE from "three";
import { loadBoxer } from "../boxer-kit/boxer-model";
import { BoxerDefenseController } from "../boxer-kit/boxer-defense-controller";
import type { BoxerAnimationController, Motion } from "../boxer-kit/boxer-animation-controller";

export class RealisticOpponent {
  scene: THREE.Object3D | null = null;
  animation: BoxerAnimationController | null = null;
  defense: BoxerDefenseController | null = null;
  ready = false;

  async load(parent: THREE.Scene, y: number, z: number) {
    const fighter = await loadBoxer(new URL("Models/boxer-red.glb", document.baseURI).href);
    this.scene = fighter.scene;
    this.animation = fighter.animation;
    this.defense = new BoxerDefenseController(fighter.rig, fighter.animation);
    fighter.scene.position.set(0, y, z);
    fighter.scene.rotation.y = 0;
    fighter.scene.scale.setScalar(1);
    parent.add(fighter.scene);
    this.ready = true;
  }

  play(motion: Motion) {
    if (!this.animation) return;
    try { this.animation.play(motion); } catch { /* retain guard if an optional clip is absent */ }
  }

  hit() {
    this.defense?.respond("Lean");
  }

  update(dt: number, x: number, z: number) {
    if (!this.scene || !this.animation) return;
    this.scene.position.x += (x - this.scene.position.x) * Math.min(1, dt * 8);
    this.scene.position.z += (z - this.scene.position.z) * Math.min(1, dt * 8);
    this.animation.update(dt);
  }
}
