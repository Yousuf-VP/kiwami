import * as THREE from "three";
import { RING } from "./ring";
import { SurfaceInjurySystem } from "../injury/SurfaceInjurySystem.js";

type FaceAnchor = {
  faceIndex: number;
  point: THREE.Vector3;
  weights: THREE.Vector3;
  sample: [number, number, number];
};

const ZONE_NAMES = ["swollenLeftEye", "swollenRightEye", "swollenLeftCheek", "swollenRightCheek", "bustedLip"];

/** Bridge from accepted gameplay hits (hand + power, no collision ray) to posed skin UVs. */
export class OpponentInjuries {
  private readonly effect: SurfaceInjurySystem;
  private readonly anchors: (FaceAnchor | null)[];
  private readonly previousMorphs: number[];

  constructor(private readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>,
    garments: THREE.Mesh[], imported: boolean, random = Math.random, scene?: THREE.Scene) {
    this.effect = new SurfaceInjurySystem({ garments, random, enabled: true, config: { speed: 0.020, length: 0.075 },
      floor: scene ? { scene, y: RING.platY, halfSize: RING.canvas } : undefined });
    // Sample the bundled opponent's authored rest geometry, not the gloves or
    // changing guard pose. Store triangle barycentrics so contacts follow skinning.
    const proxy = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    const targets = imported
      ? [[0.053, 1.758], [-0.053, 1.758], [0.049, 1.722], [-0.049, 1.722], [0, 1.684]]
      : [[0.046, 0.152], [-0.046, 0.152], [0.052, 0.112], [-0.052, 0.112], [0, 0.080]];
    this.anchors = targets.map(([x, y]) => {
      const ray = new THREE.Raycaster(new THREE.Vector3(x, y, 1), new THREE.Vector3(0, 0, -1));
      const hit = ray.intersectObject(proxy, false)[0];
      if (!hit?.face || hit.faceIndex == null || !hit.barycoord) return null;
      const { a, b, c } = hit.face;
      return { faceIndex: hit.faceIndex, point: hit.point, weights: hit.barycoord, sample: [a, b, c] };
    });
    proxy.material.dispose();
    this.installSwellingMorphs();
    this.previousMorphs = [...(mesh.morphTargetInfluences ?? [])];

  }

  private installSwellingMorphs() {
    const mesh = this.mesh;
    // The shipped GLB has no morphs. Do not replace artist-authored morphs
    // if a future model already has them (named swelling targets are reused).
    if (mesh.morphTargetInfluences?.length) return;
    const position = mesh.geometry.getAttribute("position");
    const normal = mesh.geometry.getAttribute("normal");
    if (!normal) return;
    mesh.geometry.morphTargetsRelative = true;
    mesh.geometry.morphAttributes.position = this.anchors.flatMap((anchor, index) => {
      if (!anchor) return [];
      const delta = new Float32Array(position.count * 3);
      const radius = index === 4 ? 0.030 : 0.045;
      for (let i = 0; i < position.count; i++) {
        const distance = Math.hypot(position.getX(i) - anchor.point.x, position.getY(i) - anchor.point.y,
          position.getZ(i) - anchor.point.z);
        if (distance >= radius) continue;
        const amount = 0.009 * (1 - (distance / radius) ** 2) ** 2;
        delta[i * 3] = normal.getX(i) * amount;
        delta[i * 3 + 1] = normal.getY(i) * amount;
        delta[i * 3 + 2] = normal.getZ(i) * amount;
      }
      const target = new THREE.BufferAttribute(delta, 3);
      target.name = ZONE_NAMES[index];
      return [target];
    });
    mesh.updateMorphTargets();
  }

  hit(power: number, hand: "L" | "R", reducedMotion: boolean) {
    const force = THREE.MathUtils.clamp(power, 0, 1);
    const side = hand === "L" ? 0 : 1;
    const index = force >= 0.9 ? side : force >= 0.65 ? side + 2 : 4;
    const anchor = this.anchors[index];
    if (!anchor || !force) return;
    const mesh = this.mesh;
    // Sync parent bones before sampling vertices, even when multiple hits are
    // accepted before the next renderer update.
    mesh.updateWorldMatrix(true, false);
    if (mesh instanceof THREE.SkinnedMesh) {
      mesh.skeleton.bones.forEach(bone => bone.updateWorldMatrix(true, false));
      mesh.updateMatrixWorld(true); // updates the attached skin bind inverse
    }
    const point = new THREE.Vector3();
    const vertex = new THREE.Vector3();
    anchor.sample.forEach((index, i) => point.addScaledVector(mesh.getVertexPosition(index, vertex), anchor.weights.getComponent(i)));
    mesh.localToWorld(point);
    this.effect.setOptions({ reducedMotion });
    this.effect.hit({ object: mesh, faceIndex: anchor.faceIndex, point, power: force });
    const morph = mesh.morphTargetDictionary?.[ZONE_NAMES[index]];
    if (morph !== undefined && mesh.morphTargetInfluences) {
      mesh.morphTargetInfluences[morph] = Math.min(1, mesh.morphTargetInfluences[morph] + force * 0.24);
    }
  }

  setQuality(low: boolean) { this.effect.setQuality(low); }

  update(dt: number) {
    this.effect.update(dt);
  }

  reset() {
    this.effect.reset();
    this.previousMorphs.forEach((value, i) => { this.mesh.morphTargetInfluences![i] = value; });
  }
}
