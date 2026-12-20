import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { Glove } from "../game/input";
import { settingsStore } from "../game/store";
import { LiveboxArmSystem } from "../livebox/arms";

type Side = "left" | "right";
type MoveStyle = "straight" | "hook" | "uppercut";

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

  constructor() {
    this.group.name = "LIVEBOX_Player_Realistic_Arms";
    this.group.add(this.system.group);
  }

  async load() {
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(new URL("Models/player-arms.glb", document.baseURI).href);
    const model = gltf.scene;
    model.name = "LIVEBOX_Player_Arms_PBR";
    // The source GLB is authored around its own origin. Move it below the
    // camera centre and slightly forward so it reads as the player's forearms.
    model.position.set(0, -0.43, -0.88);
    model.scale.setScalar(0.58);
    model.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        node.frustumCulled = false;
        node.castShadow = false;
        node.receiveShadow = false;
      }
    });
    this.group.add(model);
    this.model = model;
    const chains = [
      { side: "left" as const, upper: "L_UpperArm", forearm: "L_Forearm", shoulder: "L_Shoulder", elbow: "L_Elbow", hand: "L_Hand" },
      { side: "right" as const, upper: "R_UpperArm", forearm: "R_Forearm", shoulder: "R_Shoulder", elbow: "R_Elbow", hand: "R_Hand" },
    ];
    for (const chain of chains) {
      const upper = model.getObjectByName(chain.upper);
      const forearm = model.getObjectByName(chain.forearm);
      const shoulder = model.getObjectByName(chain.shoulder);
      const elbow = model.getObjectByName(chain.elbow);
      const hand = model.getObjectByName(chain.hand);
      if (upper && forearm && shoulder && elbow && hand) {
        this.armChains.set(chain.side, { upper, forearm, shoulder, elbow, hand });
      }
    }
    this.mixer = new THREE.AnimationMixer(model);
    for (const clip of gltf.animations) this.actions.set(clip.name, this.mixer.clipAction(clip));
    this.idle = this.actions.get("Idle Guard") ?? null;
    this.idle?.reset().fadeIn(0.18).play();
    const useExperimental = settingsStore.get().experimentalGloves;
    this.system.group.visible = !useExperimental;
    model.visible = useExperimental;
    model.updateMatrixWorld(true);
    console.info("[LIVEBOX] PBR player arms loaded", {
      animationClips: gltf.animations.map((clip) => clip.name),
      trackedArmChains: this.armChains.size,
      cameraOffset: model.position.toArray(),
    });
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
    // Reuse the original LIVEBOX arm motion controller for the new PBR mesh.
    // Its smooth guard/punch/recovery trajectory becomes the IK target.
    const motion = hand === "L" ? "jab" : "cross";
    this.system.punch(side, motion, { power: style === "straight" ? 1 : 1.08 });
  }

  update(dt: number, left: Glove, right: Glove, _camSens: number, _trails: boolean) {
    this.feed("left", left);
    this.feed("right", right);
    this.system.update(dt);
    const useExperimental = settingsStore.get().experimentalGloves;
    this.system.group.visible = !useExperimental;
    if (this.model) this.model.visible = useExperimental;
    // Restore the animation pose from before the previous frame's IK so the
    // solver never accumulates rotations or slowly twists the wrists over time.
    for (const [bone, rotation] of this.preIkRotations) bone.quaternion.copy(rotation);
    this.mixer?.update(dt);
    // Animation clips provide natural hand shape and punch timing. CCD then
    // steers the authored shoulder/elbow chain to the live webcam wrist target.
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
    // Follow the legacy arm controller's smoothed fist trajectory rather than
    // raw webcam coordinates. This restores the old guard/punch/recovery feel
    // while the new GLB supplies the realistic skin and glove appearance.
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

    // Two-link cyclic-coordinate descent. Apply rotations in world space but
    // convert them back into each bone's parent-local coordinate system.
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
