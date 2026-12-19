import * as THREE from "three";

/** Lightweight 360-degree 3D spectator bowl.
 * Instanced geometry guarantees the audience is visible immediately; no external
 * image/GIF request is required. A few hundred spectators render in three draw calls. */
export class CrowdLoop {
  group = new THREE.Group();
  boost = 0;
  private bodies: THREE.InstancedMesh;
  private heads: THREE.InstancedMesh;
  private arms: THREE.InstancedMesh;
  private bodyBase: THREE.Matrix4[] = [];
  private armBase: THREE.Matrix4[] = [];
  private clock = 0;

  constructor(radius = 18.7, centerY = 3.45, height = 4.6) {
    const rows = 7;
    const around = 88;
    const count = rows * around;
    const bodyGeo = new THREE.CapsuleGeometry(0.17, 0.48, 2, 7);
    const headGeo = new THREE.SphereGeometry(0.145, 8, 6);
    const armGeo = new THREE.CapsuleGeometry(0.055, 0.34, 2, 5);
    const bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.86, metalness: 0.02 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xd1a17f, roughness: 0.92 });
    const armMat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
    this.bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, count);
    this.heads = new THREE.InstancedMesh(headGeo, headMat, count);
    this.arms = new THREE.InstancedMesh(armGeo, armMat, count * 2);
    this.bodies.frustumCulled = this.heads.frustumCulled = this.arms.frustumCulled = false;

    const palette = [0x172b49, 0xe5e7eb, 0x9f2636, 0x087e8b, 0xc56b24, 0x64748b, 0x111827, 0x176b59, 0xb99a54, 0x284b9b, 0x713b4b, 0x475569];
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let index = 0;
    for (let row = 0; row < rows; row++) {
      const y = centerY - height * 0.5 + 0.45 + row * (height / rows);
      const ringRadius = radius - row * 0.045;
      for (let j = 0; j < around; j++) {
        const angle = (j / around) * Math.PI * 2;
        const x = Math.sin(angle) * ringRadius;
        const z = Math.cos(angle) * ringRadius;
        const yaw = Math.atan2(-x, -z);
        const scale = 0.82 + Math.random() * 0.32;

        dummy.position.set(x, y + 0.48 * scale, z);
        dummy.rotation.set(0, yaw, (Math.random() - 0.5) * 0.08);
        dummy.scale.set(scale, scale, scale);
        dummy.updateMatrix();
        this.bodies.setMatrixAt(index, dummy.matrix);
        this.bodies.setColorAt(index, color.setHex(palette[Math.floor(Math.random() * palette.length)]));

        dummy.position.set(x, y + 1.12 * scale, z);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.setScalar(scale);
        dummy.updateMatrix();
        this.heads.setMatrixAt(index, dummy.matrix);

        // Alternate a few raised-arm silhouettes through the stands.
        for (let side = 0; side < 2; side++) {
          const armIndex = index * 2 + side;
          const raised = Math.random() < 0.24;
          const sideX = side === 0 ? -0.23 : 0.23;
          dummy.position.set(
            x + Math.cos(yaw) * sideX * scale,
            y + (raised ? 1.02 : 0.58) * scale,
            z - Math.sin(yaw) * sideX * scale
          );
          dummy.rotation.set(raised ? -0.35 : 0.15, yaw, raised ? (side === 0 ? -0.48 : 0.48) : (side === 0 ? -0.28 : 0.28));
          dummy.scale.setScalar(scale);
          dummy.updateMatrix();
          this.arms.setMatrixAt(armIndex, dummy.matrix);
          this.arms.setColorAt(armIndex, color.setHex(palette[Math.floor(Math.random() * palette.length)]));
        }
        index++;
      }
    }
    this.bodies.instanceMatrix.needsUpdate = true;
    this.heads.instanceMatrix.needsUpdate = true;
    this.arms.instanceMatrix.needsUpdate = true;
    if (this.bodies.instanceColor) this.bodies.instanceColor.needsUpdate = true;
    if (this.arms.instanceColor) this.arms.instanceColor.needsUpdate = true;
    this.group.add(this.bodies, this.heads, this.arms);
  }

  react(amount: number) {
    this.boost = Math.min(2, Math.max(this.boost, amount));
  }

  update(dt: number, _time: number, _intensity: number) {
    this.clock += dt;
    this.boost = Math.max(0, this.boost - dt * 0.55);
  }
}
