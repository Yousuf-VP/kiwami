import * as THREE from "three";
import { loadBoxer } from "../boxer-kit/boxer-model";
import { BoxerDefenseController } from "../boxer-kit/boxer-defense-controller";
import { OpponentInjuries } from "./opponentInjuries";
import type { BoxerAnimationController, Motion } from "../boxer-kit/boxer-animation-controller";

// Exact critically damped response: the same recovery at low or high FPS.
class ImpactSpring {
  offset = 0;
  private velocity = 0;

  constructor(private readonly frequency: number, private readonly limit: number) {}

  kick(velocity: number) {
    const cap = this.limit * this.frequency * 2;
    this.velocity = THREE.MathUtils.clamp(this.velocity + velocity, -cap, cap);
  }

  update(dt: number) {
    const w = this.frequency;
    const decay = Math.exp(-w * dt);
    const blend = (this.velocity + w * this.offset) * dt;
    const next = (this.offset + blend) * decay;
    this.velocity = (this.velocity - w * blend) * decay;
    this.offset = THREE.MathUtils.clamp(next, -this.limit, this.limit);
    if (next !== this.offset) this.velocity = 0;
  }
}

export class RealisticOpponent {
  scene: THREE.Object3D | null = null;
  animation: BoxerAnimationController | null = null;
  defense: BoxerDefenseController | null = null;
  ready = false;
  injuries: OpponentInjuries | null = null;
  private lateral = new ImpactSpring(15, 0.085);
  private back = new ImpactSpring(17, 0.065);
  private twist = new ImpactSpring(16, 0.14);
  private pitch = new ImpactSpring(17, 0.12);

  async load(parent: THREE.Scene, y: number, z: number) {
    const fighter = await loadBoxer(new URL("Models/boxer-red.glb", document.baseURI).href);
    this.scene = fighter.scene;
    this.animation = fighter.animation;
    this.defense = new BoxerDefenseController(fighter.rig, fighter.animation);
    fighter.scene.position.set(0, y, z);
    fighter.scene.rotation.y = 0;
    fighter.scene.scale.setScalar(1);
    let skin: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | undefined;
    const garments: THREE.Mesh[] = [];
    fighter.scene.traverse(object => {
      if (!(object instanceof THREE.Mesh) || !(object.material instanceof THREE.MeshStandardMaterial)) return;
      if (object.material.name === "Skin") skin ??= object;
      if (object.material.name === "Jersey") garments.push(object);
    });
    if (skin) this.injuries = new OpponentInjuries(skin, garments, true, Math.random, parent);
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

  hit(power = 0.5, hand: "L" | "R" = "L") {
    const force = THREE.MathUtils.clamp(power, 0.2, 1.25);
    const side = hand === "L" ? 1 : -1;
    this.lateral.kick(side * (0.35 + force * 0.95));
    this.back.kick(-(0.32 + force * 0.85));
    this.twist.kick(side * (0.7 + force * 1.55));
    this.pitch.kick(-(0.5 + force * 1.4));
    // Keep the current animation; a landed punch shouldn't play the evade clip.
  }

  update(dt: number, x: number, z: number) {
    if (!this.scene || !this.animation) return;
    const restX = this.scene.position.x - this.lateral.offset;
    const restZ = this.scene.position.z - this.back.offset;
    const movement = 1 - Math.exp(-8 * dt);
    this.lateral.update(dt);
    this.back.update(dt);
    this.twist.update(dt);
    this.pitch.update(dt);
    this.scene.position.x = THREE.MathUtils.lerp(restX, x, movement) + this.lateral.offset;
    this.scene.position.z = THREE.MathUtils.lerp(restZ, z, movement) + this.back.offset;
    this.scene.rotation.z = this.twist.offset;
    this.scene.rotation.x = this.pitch.offset;
    this.animation.update(dt);
  }
}
