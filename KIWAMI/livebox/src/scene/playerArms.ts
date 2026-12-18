import * as THREE from "three";
import type { Glove } from "../game/input";
import { LiveboxArmSystem } from "../livebox/arms";

type Side = "left" | "right";

class FistWorldProxy extends THREE.Object3D {
  constructor(private readWorldPosition: (target: THREE.Vector3) => THREE.Vector3) {
    super();
    this.name = "LIVEBOX_FistWorldProxy";
  }
  override getWorldPosition(target: THREE.Vector3): THREE.Vector3 {
    return this.readWorldPosition(target);
  }
}

/** Player adapter: keeps the engine API while using the realistic tracked rig. */
export class PlayerArms {
  readonly system = new LiveboxArmSystem({
    mode: "tracked",
    glove: { primary: "#087fa8", label: "LIVEBOX" },
  });
  readonly group = this.system.group;
  readonly trails = new THREE.Group();
  readonly left = { glove: new FistWorldProxy((p) => this.system.getFistWorldPosition("left", p)) };
  readonly right = { glove: new FistWorldProxy((p) => this.system.getFistWorldPosition("right", p)) };
  private readonly wrist = new THREE.Vector3();

  constructor() {
    this.group.name = "LIVEBOX_Player_Realistic_Arms";
  }

  setVisible(visible: boolean) {
    this.group.visible = visible;
    this.trails.visible = visible;
  }

  triggerPunch(hand: "L" | "R", power: number) {
    this.system.punch(hand === "L" ? "left" : "right", hand === "L" ? "jab" : "cross", {
      power: THREE.MathUtils.clamp(power, 0.25, 1.25),
    });
  }

  update(dt: number, left: Glove, right: Glove, _camSens: number, _trails: boolean) {
    this.feed("left", left);
    this.feed("right", right);
    this.system.update(dt);
  }

  private feed(side: Side, glove: Glove) {
    if (!glove?.present) return;
    this.wrist.set(glove.x, glove.y, glove.z);
    this.system.feedWrist(side, this.wrist, 1);
  }
}
