import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { Glove } from "../game/input";
import { LiveboxArmSystem } from "../livebox/arms";

type Side = "left" | "right";
type MoveStyle = "straight" | "hook" | "uppercut";

const COSMETIC_GLOVES = new Set([
  "dragonfire", "phantom", "frostbite", "inferno",
  "venom", "golden-titan", "cyber-strike", "blood-moon",
]);
const cosmeticLoader = new GLTFLoader();

class FistWorldProxy extends THREE.Object3D {
  constructor(private readWorldPosition: (target: THREE.Vector3) => THREE.Vector3) {
    super();
    this.name = "LIVEBOX_FistWorldProxy";
  }
  override getWorldPosition(target: THREE.Vector3): THREE.Vector3 {
    return this.readWorldPosition(target);
  }
}

/** First-person arms with camera-space wrist tracking and an animated fallback. */
export class PlayerArms {
  readonly system = new LiveboxArmSystem({
    mode: "tracked",
    glove: { primary: "#087fa8", label: "LIVEBOX" },
  });
  readonly group = new THREE.Group();
  readonly trails = new THREE.Group();
  readonly left = { glove: new FistWorldProxy((p) => this.system.getFistWorldPosition("left", p)) };
  readonly right = { glove: new FistWorldProxy((p) => this.system.getFistWorldPosition("right", p)) };
  private readonly wrist = new THREE.Vector3();
  private readonly target = new THREE.Vector3();
  private readonly current = new THREE.Vector3();
  private readonly desired = new THREE.Vector3();
  private readonly deltaWorld = new THREE.Quaternion();
  private readonly parentWorld = new THREE.Quaternion();
  private readonly inverseParentWorld = new THREE.Quaternion();
  private mixer: THREE.AnimationMixer | null = null;
  private model: THREE.Object3D | null = null;
  private actions = new Map<string, THREE.AnimationAction>();
  private idle: THREE.AnimationAction | null = null;
  private activeMove: THREE.AnimationAction | null = null;
  private armChains = new Map<Side, { upper: THREE.Object3D; forearm: THREE.Object3D; shoulder: THREE.Object3D; elbow: THREE.Object3D; hand: THREE.Object3D }>();
  private readonly preIkRotations = new Map<THREE.Object3D, THREE.Quaternion>();
  private cosmeticReady = false;
  private cosmeticRequest = 0;
  private equippedCosmetics = new Map<Side, THREE.Object3D>();
  private readonly onCosmeticEquip = (event: Event) => {
    const id = (event as CustomEvent<{ id?: string }>).detail?.id;
    if (id) void this.equipCosmeticGlove(id);
  };

  constructor() {
    this.group.name = "LIVEBOX_Player_Realistic_Arms";
    this.group.add(this.system.group);
  }

  async load() {
    // Replace only the procedural glove shells with the selected cosmetic GLBs.
    // The tracked arm rig, wrist targets and animation controller remain unchanged.
    if (!this.cosmeticReady) {
      this.system.rebuild({ glove: { enabled: false } });
      this.cosmeticReady = true;
    }
    this.system.group.visible = true;
    window.removeEventListener("livebox:glove-equipped", this.onCosmeticEquip);
    window.addEventListener("livebox:glove-equipped", this.onCosmeticEquip);
    let equipped = "dragonfire";
    try { equipped = localStorage.getItem("livebox.equippedGlove") || equipped; } catch { /* optional */ }
    await this.equipCosmeticGlove(equipped);
    console.info("[LIVEBOX] Equipped cosmetic glove:", equipped);
  }

  private async equipCosmeticGlove(id: string) {
    if (!COSMETIC_GLOVES.has(id)) return;
    const request = ++this.cosmeticRequest;
    try {
      const gltf = await cosmeticLoader.loadAsync("/Gloves/" + id + ".glb");
      if (request !== this.cosmeticRequest) return;
      const next = new Map<Side, THREE.Object3D>();
      for (const side of ["left", "right"] as const) {
        const source = gltf.scene.getObjectByName(side === "right" ? "Glove_Right" : "Glove_Left");
        if (!source) continue;

        // Preserve the authored GLB world orientation, but express it in the
        // LIVEBOX hand-bone's local space. Cloning only the named child drops
        // its parent transforms, which is what made the glove roll sideways.
        gltf.scene.updateMatrixWorld(true);
        const hand = this.system.getRig(side).hand;
        hand.updateWorldMatrix(true, false);
        const sourceWorldQ = source.getWorldQuaternion(new THREE.Quaternion());
        const handWorldQ = hand.getWorldQuaternion(new THREE.Quaternion());
        const sourceWorldScale = source.getWorldScale(new THREE.Vector3());
        const handWorldScale = hand.getWorldScale(new THREE.Vector3());
        const glove = source.clone(true);
        glove.matrixAutoUpdate = true;
        glove.position.set(0, 0, 0);
        glove.quaternion.copy(handWorldQ.invert().multiply(sourceWorldQ));
        glove.scale.set(
          sourceWorldScale.x / Math.max(handWorldScale.x, 1e-5),
          sourceWorldScale.y / Math.max(handWorldScale.y, 1e-5),
          sourceWorldScale.z / Math.max(handWorldScale.z, 1e-5),
        );
        glove.updateMatrix();
        glove.traverse((node) => {
          if (node instanceof THREE.Mesh) {
            node.castShadow = true;
            node.receiveShadow = true;
          }
        });
        next.set(side, glove);
      }
      if (next.size !== 2) {
        console.warn("[LIVEBOX] Cosmetic glove model is missing a left/right node:", id);
        return;
      }
      for (const side of ["left", "right"] as const) {
        const previous = this.equippedCosmetics.get(side);
        if (previous) previous.removeFromParent();
        this.system.getRig(side).hand.add(next.get(side)!);
        this.equippedCosmetics.set(side, next.get(side)!);
      }
      console.info("[LIVEBOX] Cosmetic glove equipped on both player hands:", id);
    } catch (error) {
      console.error("[LIVEBOX] Could not load cosmetic glove:", id, error);
    }
  }

  setVisible(visible: boolean) {
    this.group.visible = visible;
    this.trails.visible = visible;
  }

  triggerPunch(_hand: "L" | "R", _power: number) {
    // The old tracked arm controller starts the movement on the attack event.
    // Hit confirmation must not restart the same animation a second time.
  }

  triggerMove(hand: "L" | "R", style: MoveStyle) {
    const side = hand === "L" ? "left" : "right";
    const motion = hand === "L" ? "jab" : "cross";
    this.system.punch(side, motion, { power: style === "straight" ? 1 : 1.08 });
  }

  update(dt: number, left: Glove, right: Glove, _camSens: number, _trails: boolean) {
    this.feed("left", left);
    this.feed("right", right);
    this.system.update(dt);
    for (const [bone, rotation] of this.preIkRotations) bone.quaternion.copy(rotation);
    this.mixer?.update(dt);
    if (this.model) {
      this.model.updateMatrixWorld(true);
      this.preIkRotations.clear();
      for (const chain of this.armChains.values()) {
        this.preIkRotations.set(chain.upper, chain.upper.quaternion.clone());
        this.preIkRotations.set(chain.forearm, chain.forearm.quaternion.clone());
      }
      if (left.present) this.solveArm("left", left);
      if (right.present) this.solveArm("right", right);
      this.model.updateMatrixWorld(true);
    }
  }

  private solveArm(side: Side, glove: Glove) {
    const chain = this.armChains.get(side);
    if (!chain || !this.model) return;
    const fist = side === "left" ? this.left.glove : this.right.glove;
    fist.getWorldPosition(this.target);
    this.model.worldToLocal(this.target);
    this.model.updateMatrixWorld(true);
    chain.shoulder.getWorldPosition(this.current);
    const upperLength = chain.shoulder.getWorldPosition(this.desired).distanceTo(chain.elbow.getWorldPosition(this.wrist));
    chain.elbow.getWorldPosition(this.desired);
    chain.hand.getWorldPosition(this.wrist);
    const forearmLength = this.desired.distanceTo(this.wrist);
    const maxReach = Math.max(0.08, (upperLength + forearmLength) * 0.97);
    const offset = this.target.clone().sub(this.current);
    if (offset.length() > maxReach) this.target.copy(this.current).add(offset.setLength(maxReach));
    for (let iteration = 0; iteration < 3; iteration++) {
      this.rotateJointToward(chain.forearm, chain.elbow, chain.hand);
      this.rotateJointToward(chain.upper, chain.shoulder, chain.hand);
    }
  }

  private rotateJointToward(bone: THREE.Object3D, joint: THREE.Object3D, end: THREE.Object3D) {
    joint.getWorldPosition(this.current);
    end.getWorldPosition(this.desired);
    const from = this.desired.sub(this.current);
    const to = this.target.clone().applyMatrix4(this.model!.matrixWorld).sub(this.current);
    if (from.lengthSq() < 1e-6 || to.lengthSq() < 1e-6) return;
    from.normalize();
    to.normalize();
    this.deltaWorld.setFromUnitVectors(from, to);
    bone.parent?.getWorldQuaternion(this.parentWorld);
    this.inverseParentWorld.copy(this.parentWorld).invert();
    const localDelta = this.inverseParentWorld.multiply(this.deltaWorld).multiply(this.parentWorld);
    bone.quaternion.premultiply(localDelta);
    this.model!.updateMatrixWorld(true);
  }

  private play(name: string, power: number) {
    const next = this.actions.get(name);
    if (!next || !this.mixer) return;
    if (this.activeMove && this.activeMove !== next) this.activeMove.fadeOut(0.08);
    this.idle?.fadeOut(0.08);
    next.reset().setLoop(THREE.LoopOnce, 1);
    next.clampWhenFinished = true;
    next.timeScale = THREE.MathUtils.clamp(0.85 + power * 0.18, 0.85, 1.12);
    next.fadeIn(0.07).play();
    this.activeMove = next;
    const finish = (event: { action: THREE.AnimationAction }) => {
      if (event.action !== next) return;
      this.mixer?.removeEventListener("finished", finish);
      if (this.activeMove === next) this.activeMove = null;
      this.idle?.reset().fadeIn(0.12).play();
    };
    this.mixer.addEventListener("finished", finish);
  }

  private feed(side: Side, glove: Glove) {
    if (!glove?.present) return;
    this.wrist.set(glove.x, glove.y, glove.z);
    this.system.feedWrist(side, this.wrist, 1);
  }
}
