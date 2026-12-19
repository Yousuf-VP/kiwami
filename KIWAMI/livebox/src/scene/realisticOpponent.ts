import * as THREE from "three";
import { loadBoxer } from "../boxer-kit/boxer-model";
import { BoxerDefenseController } from "../boxer-kit/boxer-defense-controller";
import type { BoxerAnimationController, Motion } from "../boxer-kit/boxer-animation-controller";

type ImpactMark = { mesh: THREE.Mesh; life: number; maxLife: number };

export class RealisticOpponent {
  scene: THREE.Object3D | null = null;
  animation: BoxerAnimationController | null = null;
  defense: BoxerDefenseController | null = null;
  ready = false;
  private recoilX = 0;
  private recoilV = 0;
  private twist = 0;
  private twistV = 0;
  private pitch = 0;
  private pitchV = 0;
  private impactMarks: ImpactMark[] = [];
  private impactGeometry = new THREE.TorusGeometry(0.105, 0.012, 6, 24);
  private impactMaterial = new THREE.MeshBasicMaterial({
    color: 0xffb45e, transparent: true, opacity: 0.82,
    depthWrite: false, blending: THREE.AdditiveBlending,
  });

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

  defend(action: "Block" | "Duck" | "Lean") {
    this.defense?.respond(action);
  }

  private showImpact(power: number, hand: "L" | "R") {
    if (!this.scene) return;
    // A temporary, stylized impact ripple communicates contact without graphic injury detail.
    const mark = new THREE.Mesh(this.impactGeometry, this.impactMaterial.clone());
    const side = hand === "L" ? -1 : 1;
    const height = 1.15 + Math.random() * 0.55;
    mark.position.set(side * (0.12 + Math.random() * 0.2), height, 0.39);
    mark.rotation.set(Math.random() * 0.35, 0, (Math.random() - 0.5) * 0.5);
    mark.scale.setScalar(0.65 + Math.min(1, power) * 0.35);
    this.scene.add(mark);
    this.impactMarks.push({ mesh: mark, life: 0.34, maxLife: 0.34 });
    if (this.impactMarks.length > 8) {
      const oldest = this.impactMarks.shift()!;
      oldest.mesh.removeFromParent();
      (oldest.mesh.material as THREE.Material).dispose();
    }
  }

  hit(power = 0.5, hand: "L" | "R" = "L") {
    const force = THREE.MathUtils.clamp(power, 0.2, 1.25);
    const side = hand === "L" ? 1 : -1;
    this.recoilV += side * (0.75 + force * 1.1);
    this.twistV += side * (0.9 + force * 1.15);
    this.pitchV -= 0.45 + force * 0.7;
    this.defense?.respond("Lean");
    this.showImpact(force, hand);
  }

  update(dt: number, x: number, z: number) {
    if (!this.scene || !this.animation) return;
    const baseX = this.scene.position.x - this.recoilX;
    this.scene.position.x = baseX + (x - baseX) * Math.min(1, dt * 8);
    this.scene.position.z += (z - this.scene.position.z) * Math.min(1, dt * 8);
    const spring = 52;
    const damping = Math.exp(-11 * dt);
    this.recoilV += -this.recoilX * spring * dt;
    this.recoilV *= damping;
    this.recoilX += this.recoilV * dt;
    this.twistV += -this.twist * spring * dt;
    this.twistV *= damping;
    this.twist += this.twistV * dt;
    this.pitchV += -this.pitch * spring * dt;
    this.pitchV *= damping;
    this.pitch += this.pitchV * dt;
    this.scene.position.x += this.recoilX;
    this.scene.rotation.z = this.twist;
    this.scene.rotation.x = this.pitch;
    for (let i = this.impactMarks.length - 1; i >= 0; i--) {
      const item = this.impactMarks[i];
      item.life -= dt;
      const progress = Math.max(0, item.life / item.maxLife);
      item.mesh.scale.multiplyScalar(1 + dt * 1.6);
      (item.mesh.material as THREE.MeshBasicMaterial).opacity = 0.82 * progress;
      if (item.life <= 0) {
        item.mesh.removeFromParent();
        (item.mesh.material as THREE.Material).dispose();
        this.impactMarks.splice(i, 1);
      }
    }
    this.animation.update(dt);
  }
}
