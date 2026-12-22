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

  reset() { this.offset = this.velocity = 0; }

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

export type OpponentDifficulty = "easy" | "normal" | "hard" | "impossible";

const MODEL_BY_DIFFICULTY: Record<OpponentDifficulty, string> = {
  easy: "boxer1.glb",
  normal: "boxer2.glb",
  hard: "boxer3.glb",
  impossible: "boxer4.glb",
};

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
  loadedDifficulty: OpponentDifficulty | null = null;
  loadedModel: string | null = null;
  private loadingModel: string | null = null;
  private loadToken = 0;
  private disposeFighter: (() => void) | null = null;
  private baseY = 0;
  private duckDrop = 0;
  private headBone: THREE.Bone | null = null;
  private chestBone: THREE.Bone | null = null;
  private headKick = 0;
  private headKickV = 0;
  private chestKick = 0;
  private chestKickV = 0;
  private appliedHeadKick = 0;
  private appliedChestKick = 0;

  async load(parent: THREE.Scene, y: number, z: number, difficulty: OpponentDifficulty = "normal", model = MODEL_BY_DIFFICULTY[difficulty]) {
    if (this.loadedModel === model || this.loadingModel === model) return;
    const token = ++this.loadToken;
    this.loadingModel = model;
    try {
      const fighter = await loadBoxer(new URL(`Models/${model}`, document.baseURI).href);
      if (token !== this.loadToken) {
        fighter.dispose();
        return;
      }

      this.injuries?.reset();
      if (this.scene) parent.remove(this.scene);
      this.disposeFighter?.();
      this.injuries = null;

      this.scene = fighter.scene;
      this.animation = fighter.animation;
      this.defense = new BoxerDefenseController(fighter.rig, fighter.animation);
      this.headBone = fighter.rig.bone("Head");
      this.chestBone = fighter.rig.bone("Chest");
      this.headKick = this.headKickV = this.chestKick = this.chestKickV = 0;
      this.appliedHeadKick = this.appliedChestKick = 0;
      this.lateral.reset(); this.back.reset(); this.twist.reset(); this.pitch.reset();
      fighter.scene.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(fighter.scene);
      const floorOffset = Number.isFinite(bounds.min.y) ? bounds.min.y : 0;
      fighter.scene.position.set(0, y - floorOffset, z);
      this.baseY = y - floorOffset;
      fighter.scene.rotation.y = 0;
      fighter.scene.scale.setScalar(1);
      let skin: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | undefined;
      const garments: THREE.Mesh[] = [];
      fighter.scene.traverse(object => {
        if (!(object instanceof THREE.Mesh) || !(object.material instanceof THREE.MeshStandardMaterial)) return;
        if (object.material.name === "Skin") skin ??= object as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
        if (object.material.name === "Satin" || object.material.name === "Leather") garments.push(object);
      });
      if (skin) this.injuries = new OpponentInjuries(skin, garments, true, Math.random, parent);
      parent.add(fighter.scene);
      this.disposeFighter = fighter.dispose;
      this.loadedDifficulty = difficulty;
      this.loadedModel = model;
      this.ready = true;
      console.info(`[LIVEBOX] Loaded ${model} (${difficulty}) with ${fighter.animation.clips.length} animation clips.`);
    } finally {
      if (token === this.loadToken) this.loadingModel = null;
    }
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
    this.headKickV -= 0.9 + force * 0.75;
    this.chestKickV -= 0.28 + force * 0.22;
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
    const duckTarget = this.animation.motion === "Duck" || this.animation.motion === "Crouch" ? 0.24 : 0;
    this.duckDrop += (duckTarget - this.duckDrop) * Math.min(1, dt * 12);
    this.scene.position.y = this.baseY - this.duckDrop;
    // Remove last frame's additive offsets before the mixer evaluates the pose.
    // This prevents visual recoil from accumulating permanently on the bones.
    if (this.headBone) this.headBone.rotation.x -= this.appliedHeadKick;
    if (this.chestBone) this.chestBone.rotation.x -= this.appliedChestKick;
    this.appliedHeadKick = this.appliedChestKick = 0;
    this.animation.update(dt);

    // Apply additive bone offsets after the GLB animation mixer so the
    // reaction layers over the current guard/idle clip without replacing it.
    const hitSpring = 64;
    const hitDamping = Math.exp(-13 * dt);
    this.headKickV += -this.headKick * hitSpring * dt;
    this.headKickV *= hitDamping;
    this.headKick += this.headKickV * dt;
    this.chestKickV += -this.chestKick * hitSpring * dt;
    this.chestKickV *= hitDamping;
    this.chestKick += this.chestKickV * dt;
    if (this.headBone) {
      this.headBone.rotation.x += this.headKick;
      this.appliedHeadKick = this.headKick;
    }
    if (this.chestBone) {
      this.chestBone.rotation.x += this.chestKick;
      this.appliedChestKick = this.chestKick;
    }
  }
}
