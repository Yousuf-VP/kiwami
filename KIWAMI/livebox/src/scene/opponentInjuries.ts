import * as THREE from "three";
import { BoxerInjurySystem, type InjuryZone } from "../injury/BoxerInjurySystem.js";
import { RING } from "./ring";

type FaceAnchor = {
  uv: THREE.Vector2;
  point: THREE.Vector3;
  weights: THREE.Vector3;
  sample: [number, number, number];
};

const ZONE_NAMES = ["swollenLeftEye", "swollenRightEye", "swollenLeftCheek", "swollenRightCheek", "bustedLip"];

/** Bridge from accepted gameplay hits (hand + power, no collision ray) to posed skin UVs. */
export class OpponentInjuries {
  private effect?: BoxerInjurySystem;
  private readonly anchors: (FaceAnchor | null)[];
  private readonly zones: InjuryZone[] = [];
  private readonly previousMorphs: number[];

  constructor(private readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>,
    private readonly scene: THREE.Scene, private readonly imported: boolean) {
    // Sample the bundled opponent's authored rest geometry, not the gloves or
    // changing guard pose. Store triangle barycentrics so contacts follow skinning.
    const proxy = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    const targets = imported
      ? [[0.053, 1.758], [-0.053, 1.758], [0.049, 1.722], [-0.049, 1.722], [0, 1.684]]
      : [[0.046, 0.152], [-0.046, 0.152], [0.052, 0.112], [-0.052, 0.112], [0, 0.080]];
    this.anchors = targets.map(([x, y]) => {
      const ray = new THREE.Raycaster(new THREE.Vector3(x, y, 1), new THREE.Vector3(0, 0, -1));
      const hit = ray.intersectObject(proxy, false)[0];
      if (!hit?.face || !hit.uv || !hit.barycoord) return null;
      const { a, b, c } = hit.face;
      return { uv: hit.uv, point: hit.point, weights: hit.barycoord, sample: [a, b, c] };
    });
    proxy.material.dispose();
    this.installSwellingMorphs();
    this.previousMorphs = [...(mesh.morphTargetInfluences ?? [])];
    this.anchors.forEach((anchor, i) => {
      if (anchor) this.zones.push({ name: ZONE_NAMES[i], u: anchor.uv.x, v: anchor.uv.y, radius: imported ? 0.037 : 0.075 });
    });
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
    if (!this.effect) {
      const material = mesh.material;
      this.effect = new BoxerInjurySystem({ mesh, scene: this.scene, floorY: RING.platY,
        baseImage: material.map?.image as CanvasImageSource | undefined, skinColor: `#${material.color.getHexString()}`,
        size: this.imported ? 1024 : 512, flipY: material.map?.flipY ?? true,
        brushScale: this.imported ? 0.70 : 1.05, bumpScale: 0.006,
        zones: this.zones, maxDrops: 48, maxDecals: 64 });
    }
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
    this.effect.applyImpact(anchor.uv, force, force >= 0.9 ? "sharp" : "blunt",
      reducedMotion ? {} : { point, sample: anchor.sample });
  }

  update(dt: number) {
    this.effect?.update(dt);
  }

  reset() {
    if (!this.effect) return;
    this.effect.dispose();
    this.effect = undefined;
    this.previousMorphs.forEach((value, i) => { this.mesh.morphTargetInfluences![i] = value; });
  }
}
