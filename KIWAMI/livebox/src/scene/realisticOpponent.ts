import * as THREE from "three";
import { loadBoxer } from "../boxer-kit/boxer-model";
import { BoxerDefenseController } from "../boxer-kit/boxer-defense-controller";
import type { BoxerAnimationController, Motion } from "../boxer-kit/boxer-animation-controller";

type ImpactMarker = {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  parent: THREE.Object3D | null;
  life: number;
  maxLife: number;
};

export class RealisticOpponent {
  scene: THREE.Object3D | null = null;
  animation: BoxerAnimationController | null = null;
  defense: BoxerDefenseController | null = null;
  ready = false;
  private markerGeometry = new THREE.RingGeometry(0.045, 0.075, 28);
  private markers: ImpactMarker[] = [];
  private impactCounts = new Map<string, number>();
  private markerCursor = 0;
  private box = new THREE.Box3();
  private localHit = new THREE.Vector3();
  private worldHit = new THREE.Vector3();
  private rootBox = new THREE.Box3();
  private markerNormal = new THREE.Vector3();

  async load(parent: THREE.Scene, y: number, z: number) {
    const fighter = await loadBoxer(new URL("Models/boxer-red.glb", document.baseURI).href);
    this.scene = fighter.scene;
    this.animation = fighter.animation;
    this.defense = new BoxerDefenseController(fighter.rig, fighter.animation);
    fighter.scene.position.set(0, y, z);
    fighter.scene.rotation.y = 0;
    fighter.scene.scale.setScalar(1);
    parent.add(fighter.scene);
    this.ready = true;
  }

  play(motion: Motion) {
    if (!this.animation) return;
    try { this.animation.play(motion); } catch { /* retain guard if an optional clip is absent */ }
  }

  hit() {
    this.defense?.respond("Lean");
  }

  /** Brief, localized impact pulse attached to the loaded GLB mesh. */
  impactAt(worldPoint: THREE.Vector3, power = 1, hand: "L" | "R" = "L") {
    if (!this.scene || !this.ready) return;
    this.scene.updateWorldMatrix(true, true);
    this.rootBox.setFromObject(this.scene);
    if (this.rootBox.isEmpty()) return;

    // Project the first-person glove position onto the opponent's visible bounds.
    this.localHit.copy(worldPoint);
    this.scene.worldToLocal(this.localHit);
    const localBox = this.rootBox.clone();
    const rootInverse = new THREE.Matrix4().copy(this.scene.matrixWorld).invert();
    localBox.applyMatrix4(rootInverse);
    this.localHit.x = THREE.MathUtils.clamp(this.localHit.x, localBox.min.x, localBox.max.x);
    this.localHit.y = THREE.MathUtils.clamp(this.localHit.y, localBox.min.y, localBox.max.y);
    this.localHit.z = localBox.max.z - 0.012;
    this.worldHit.copy(this.localHit);
    this.scene.localToWorld(this.worldHit);

    let target: THREE.Mesh | null = null;
    let best = Infinity;
    this.scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh || !mesh.geometry) return;
      this.box.setFromObject(mesh);
      const closest = this.box.clampPoint(this.worldHit, this.markerNormal);
      const distance = closest.distanceToSquared(this.worldHit);
      if (distance < best) {
        best = distance;
        target = mesh;
      }
    });
    if (!target) return;

    const zone = this.localHit.y > localBox.min.y + (localBox.max.y - localBox.min.y) * 0.72
      ? "head"
      : this.localHit.y > localBox.min.y + (localBox.max.y - localBox.min.y) * 0.48 ? "upper-body" : "lower-body";
    const count = (this.impactCounts.get(zone) ?? 0) + 1;
    this.impactCounts.set(zone, count);

    const marker = this.markers[this.markerCursor] ?? this.createMarker();
    this.markerCursor = (this.markerCursor + 1) % 12;
    if (marker.parent) marker.parent.remove(marker.mesh);
    target!.updateWorldMatrix(true, false);
    this.box.setFromObject(target!);
    const surface = this.box.clampPoint(this.worldHit, this.markerNormal);
    target!.worldToLocal(surface);
    marker.mesh.position.copy(surface);
    const normalWorld = this.markerNormal.clone().sub(target!.getWorldPosition(new THREE.Vector3())).normalize();
    const normalLocal = normalWorld.transformDirection(new THREE.Matrix4().copy(target!.matrixWorld).invert());
    marker.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normalLocal);
    marker.mesh.position.addScaledVector(normalLocal, 0.006);
    marker.mesh.scale.setScalar(0.75 + Math.min(count, 6) * 0.075 + Math.min(0.35, power * 0.08));
    marker.material.color.set(hand === "L" ? 0x22d3ee : 0xfb923c);
    marker.material.opacity = 0.82;
    marker.life = marker.maxLife = 0.42 + Math.min(0.12, power * 0.04);
    target!.add(marker.mesh);
    marker.parent = target!;
  }

  private createMarker(): ImpactMarker {
    const material = new THREE.MeshBasicMaterial({
      color: 0x22d3ee, transparent: true, opacity: 0,
      depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, toneMapped: false
    });
    const mesh = new THREE.Mesh(this.markerGeometry, material);
    mesh.renderOrder = 30;
    const marker = { mesh, material, parent: null, life: 0, maxLife: 1 };
    this.markers.push(marker);
    return marker;
  }

  resetImpactFeedback() {
    this.impactCounts.clear();
    for (const marker of this.markers) {
      if (marker.parent) marker.parent.remove(marker.mesh);
      marker.parent = null;
      marker.life = 0;
      marker.material.opacity = 0;
    }
  }

  update(dt: number, x: number, z: number) {
    if (!this.scene || !this.animation) return;
    this.scene.position.x += (x - this.scene.position.x) * Math.min(1, dt * 8);
    this.scene.position.z += (z - this.scene.position.z) * Math.min(1, dt * 8);
    this.animation.update(dt);
    for (const marker of this.markers) {
      if (marker.life <= 0) continue;
      marker.life = Math.max(0, marker.life - dt);
      marker.material.opacity = 0.82 * (marker.life / marker.maxLife);
      if (marker.life === 0) {
        if (marker.parent) marker.parent.remove(marker.mesh);
        marker.parent = null;
      }
    }
  }
}
