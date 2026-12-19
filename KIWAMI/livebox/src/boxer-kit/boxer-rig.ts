import { Bone, Object3D, Vector3 } from "three";
export type Side = "L" | "R";
export class BoxerRig {
  readonly bones = new Map<string, Bone>();
  constructor(readonly root: Object3D) {
    root.traverse((o) => {
      if (o instanceof Bone) this.bones.set(o.name, o);
    });
    for (const name of ["Hips", "Chest", "Head", "Hand_L", "Hand_R"])
      this.bone(name);
  }
  bone(name: string) {
    const b = this.bones.get(name);
    if (!b) throw Error(`Missing bone: ${name}`);
    return b;
  }
  point(name: string, offset = new Vector3()) {
    return this.bone(name).localToWorld(offset.clone());
  }
  glove(side: Side) {
    return this.point(
      `Hand_${side}`,
      new Vector3(side === "L" ? 0.044 : -0.044, -0.05, 0.081),
    );
  }
}
