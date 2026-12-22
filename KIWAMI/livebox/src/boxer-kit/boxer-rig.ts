import { Bone, Object3D, Vector3 } from "three";
export type Side = "L" | "R";

const BONE_ALIASES: Record<string, string[]> = {
  // The original slim boxer uses the legacy names; the new generated
  // characters use the canonical names documented in KIWAMI/assets/rig.txt.
  Hips: ["root"],
  Chest: ["spine01"],
  Spine: ["spine03", "spine02"],
  Head: ["head"],
  Hand_L: ["wrist_L"],
  Hand_R: ["wrist_R"],
  UpperArm_L: ["upperarm01_L"],
  UpperArm_R: ["upperarm01_R"],
  Elbow_L: ["lowerarm01_L"],
  Elbow_R: ["lowerarm01_R"],
};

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
    const direct = this.bones.get(name);
    if (direct) return direct;

    for (const alias of BONE_ALIASES[name] ?? []) {
      const found = this.bones.get(alias);
      if (found) return found;
    }

    const compact = name.endsWith("_L")
      ? name.slice(0, -2) + "L"
      : name.endsWith("_R")
        ? name.slice(0, -2) + "R"
        : name;
    const aliased = this.bones.get(compact);
    if (!aliased) throw Error(`Missing bone: ${name} (also checked ${compact})`);
    return aliased;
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
