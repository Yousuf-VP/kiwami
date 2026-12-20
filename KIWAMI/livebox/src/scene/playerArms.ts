import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { Glove } from "../game/input";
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

/** Authored first-person arms with a procedural tracking fallback. */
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
  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<string, THREE.AnimationAction>();
  private idle: THREE.AnimationAction | null = null;
  private activeMove: THREE.AnimationAction | null = null;

  constructor() {
    this.group.name = "LIVEBOX_Player_Realistic_Arms";
    this.group.add(this.system.group);
  }

  async load() {
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(new URL("Models/player-arms.glb", document.baseURI).href);
    const model = gltf.scene;
    model.name = "LIVEBOX_Player_Arms_PBR";
    model.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        node.frustumCulled = false;
        node.castShadow = false;
        node.receiveShadow = false;
      }
    });
    this.group.add(model);
    this.mixer = new THREE.AnimationMixer(model);
    for (const clip of gltf.animations) this.actions.set(clip.name, this.mixer.clipAction(clip));
    this.idle = this.actions.get("Idle Guard") ?? null;
    this.idle?.reset().fadeIn(0.18).play();
    this.system.group.visible = false;
    console.info("[LIVEBOX] PBR player arms loaded", { animationClips: gltf.animations.map((clip) => clip.name) });
  }

  setVisible(visible: boolean) {
    this.group.visible = visible;
    this.trails.visible = visible;
  }

  triggerPunch(hand: "L" | "R", power: number) {
    this.system.punch(hand === "L" ? "left" : "right", hand === "L" ? "jab" : "cross", {
      power: THREE.MathUtils.clamp(power, 0.25, 1.25),
    });
    this.play(hand === "L" ? "Left Jab" : "Right Cross", power);
  }

  triggerMove(hand: "L" | "R", style: MoveStyle) {
    const side = hand === "L" ? "Left" : "Right";
    const name = style === "straight"
      ? (hand === "L" ? "Left Jab" : "Right Cross")
      : style === "hook" ? side + " Hook" : side + " Uppercut";
    this.play(name, 1);
  }

  update(dt: number, left: Glove, right: Glove, _camSens: number, _trails: boolean) {
    this.feed("left", left);
    this.feed("right", right);
    this.system.update(dt);
    this.mixer?.update(dt);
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
