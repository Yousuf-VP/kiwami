import * as THREE from "three";
import type { Glove } from "../game/input";
import { bumpTexture } from "./textures";

const L1 = 0.31;
const L2 = 0.28;
const UP = new THREE.Vector3(0, 1, 0);
const TRAIL = 16;

class Arm {
  group = new THREE.Group();
  side: number; // -1 left, +1 right (camera space)
  shoulder: THREE.Vector3;
  upper: THREE.Mesh;
  fore: THREE.Mesh;
  elbow: THREE.Mesh;
  wrap: THREE.Mesh;
  glove = new THREE.Group();
  gloveBody: THREE.Mesh;
  pos = new THREE.Vector3(0, -1, -0.4);
  vel = 0;
  trailPts: Float32Array;
  trailCol: Float32Array;
  trail: THREE.Points;
  hist: THREE.Vector3[] = [];
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();
  private c = new THREE.Vector3();
  private e = new THREE.Vector3();
  private d = new THREE.Vector3();
  private q = new THREE.Quaternion();
  private punchTime = 0;
  private punchStrength = 0;

  constructor(side: number, mats: { skin: THREE.Material; sleeve: THREE.Material; glove: THREE.Material; white: THREE.Material; trim: THREE.Material; dark: THREE.Material }, trailColor: number) {
    this.side = side;
    this.shoulder = new THREE.Vector3(side * 0.2, -0.3, 0.06);
    this.upper = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.057, 1, 14), mats.sleeve);
    this.fore = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.047, 1, 14), mats.skin);
    this.elbow = new THREE.Mesh(new THREE.SphereGeometry(0.049, 12, 10), mats.skin);
    this.wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.05, 0.09, 14), mats.white);
    const sh = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), mats.sleeve);
    sh.position.copy(this.shoulder);
    // sleeve hem stripe on upper arm
    this.group.add(this.upper, this.fore, this.elbow, this.wrap, sh, this.glove);
    // glove modelled along +z (fist forward)
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.105, 24, 18), mats.glove);
    body.scale.set(0.95, 1.08, 1.12);
    body.position.set(0, 0, 0.14);
    this.gloveBody = body;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.066, 0.07, 18), mats.white);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.z = 0.0;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.074, 0.022, 18), mats.trim);
    band.rotation.x = Math.PI / 2;
    band.position.z = 0.06;
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.07, 4, 10), mats.glove);
    thumb.position.set(-side * 0.082, 0.015, 0.12);
    thumb.rotation.set(Math.PI / 2 + 0.1, 0, -side * 0.15);
    const knuck = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.006, 6, 24, Math.PI), mats.dark);
    knuck.position.set(0, 0.01, 0.2);
    knuck.rotation.set(0, 0, 0);
    const patch = new THREE.Mesh(new THREE.CircleGeometry(0.03, 16), mats.white);
    patch.position.set(0, 0.098, 0.15);
    patch.rotation.x = -Math.PI / 2;
    // Fine molded-leather creases: shallow curved ridges catch the arena lights.
    const creaseDark = new THREE.MeshStandardMaterial({ color: 0x07516b, roughness: 0.52, metalness: 0.02 });
    const creaseLight = new THREE.MeshStandardMaterial({ color: 0x38b9d5, roughness: 0.38, metalness: 0.02 });
    const creasePaths = [
      { pts: [[-0.066, 0.036, 0.218], [-0.045, 0.052, 0.232], [-0.018, 0.057, 0.238], [0.012, 0.052, 0.238]], mat: creaseDark },
      { pts: [[-0.052, -0.025, 0.229], [-0.025, -0.035, 0.244], [0.008, -0.032, 0.246], [0.04, -0.018, 0.232]], mat: creaseDark },
      { pts: [[-0.045, 0.064, 0.208], [-0.018, 0.071, 0.222], [0.012, 0.067, 0.225]], mat: creaseLight },
      { pts: [[0.018, -0.052, 0.224], [0.039, -0.043, 0.232], [0.056, -0.025, 0.219]], mat: creaseLight },
    ];
    for (const crease of creasePaths) {
      const curve = new THREE.CatmullRomCurve3(crease.pts.map((p) => new THREE.Vector3(...p as [number, number, number])));
      this.glove.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.0024, 5, false), crease.mat));
    }
    this.glove.add(body, cuff, band, thumb, knuck, patch);
    this.glove.scale.setScalar(0.8);
    this.group.traverse((o) => {
      o.frustumCulled = false;
    });
    // trail (world-space points, added to the scene by PlayerArms)
    this.trailPts = new Float32Array(TRAIL * 3);
    this.trailCol = new Float32Array(TRAIL * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.trailPts, 3));
    g.setAttribute("color", new THREE.BufferAttribute(this.trailCol, 3));
    this.trail = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.07, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, opacity: 0.9 }));
    this.trail.frustumCulled = false;
    this.trail.userData.color = new THREE.Color(trailColor);
    for (let i = 0; i < TRAIL; i++) this.hist.push(new THREE.Vector3());
  }

  private limb(mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3) {
    this.d.subVectors(to, from);
    const len = this.d.length();
    mesh.position.copy(from).addScaledVector(this.d, 0.5);
    this.q.setFromUnitVectors(UP, this.d.normalize());
    mesh.quaternion.copy(this.q);
    mesh.scale.set(1, Math.max(0.01, len), 1);
  }

  triggerPunch(power: number) {
    this.punchTime = 0.22;
    this.punchStrength = Math.max(this.punchStrength, Math.min(1, 0.55 + power * 0.3));
  }

  update(dt: number, g: Glove, camSens: number) {
    // The tracked wrist position drives the arm directly. Punch events add
    // only a small impact-compression/recovery cue, never a fake extra reach.
    const target = this.c.set(g.x, g.y, g.z);
    if (this.punchTime > 0) {
      const progress = 1 - this.punchTime / 0.22;
      target.z += Math.sin(progress * Math.PI) * 0.045 * this.punchStrength;
      this.punchTime = Math.max(0, this.punchTime - dt);
      if (this.punchTime === 0) this.punchStrength = 0;
    }
    const k = 1 - Math.exp(-dt * 52);
    const prev = this.a.copy(this.pos);
    this.pos.lerp(target, k);
    this.vel = this.pos.distanceTo(prev) / Math.max(dt, 1e-3);
    // IK
    const S = this.shoulder;
    const T = this.b.copy(this.pos);
    const dir = this.e.subVectors(T, S);
    let dist = dir.length();
    const maxR = L1 + L2 - 0.01;
    if (dist > maxR) {
      T.copy(S).addScaledVector(dir, maxR / dist);
      dist = maxR;
      dir.subVectors(T, S);
    }
    dist = Math.max(dist, 0.12);
    dir.normalize();
    const aa = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist);
    const h = Math.sqrt(Math.max(0, L1 * L1 - aa * aa));
    const pole = new THREE.Vector3(this.side * 0.55, -1, 0.25).normalize();
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const elbow = new THREE.Vector3().copy(S).addScaledVector(dir, aa).addScaledVector(pole, h);
    this.upper.visible = this.fore.visible = true;
    this.limb(this.upper, S, elbow);
    this.limb(this.fore, elbow, T);
    this.elbow.position.copy(elbow);
    // wrist wrap + glove orientation
    const fd = new THREE.Vector3().subVectors(T, elbow).normalize();
    // Keep the glove face aimed toward the opponent; wrist/forearm tracking must not tilt the fist upward.
    const gd = new THREE.Vector3(0, 0.025, -1);
    this.wrap.position.copy(T).addScaledVector(fd, -0.02);
    this.wrap.quaternion.setFromUnitVectors(UP, fd);
    this.glove.position.copy(T).addScaledVector(fd, 0.025);
    const m = new THREE.Matrix4().lookAt(gd, new THREE.Vector3(), new THREE.Vector3(0, 1, 0));
    this.glove.quaternion.setFromRotationMatrix(m);
    const fist = g.present ? g.fist : 0.8;
    this.gloveBody.scale.set(0.95 + (1 - fist) * 0.02, 1.08 + (1 - fist) * 0.06, 1.12 - (1 - fist) * 0.04);
    void camSens;
  }

  updateTrail(show: boolean) {
    const wp = this.glove.getWorldPosition(this.a);
    // shift history
    for (let i = TRAIL - 1; i > 0; i--) this.hist[i].copy(this.hist[i - 1]);
    this.hist[0].copy(wp);
    const col = this.trail.userData.color as THREE.Color;
    const inten = show ? Math.min(1, Math.max(0, (this.vel - 0.8) / 2.2)) : 0;
    for (let i = 0; i < TRAIL; i++) {
      this.trailPts[i * 3] = this.hist[i].x;
      this.trailPts[i * 3 + 1] = this.hist[i].y;
      this.trailPts[i * 3 + 2] = this.hist[i].z;
      const f = (1 - i / TRAIL) * inten;
      this.trailCol[i * 3] = col.r * f;
      this.trailCol[i * 3 + 1] = col.g * f;
      this.trailCol[i * 3 + 2] = col.b * f;
    }
    (this.trail.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.trail.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }
}

export class PlayerArms {
  group = new THREE.Group();
  trails = new THREE.Group();
  left: Arm;
  right: Arm;
  constructor() {
    const leather = bumpTexture("leather");
    const fabric = bumpTexture("fabric");
    const mats = {
      skin: new THREE.MeshStandardMaterial({ color: 0xd8a07c, roughness: 0.55, bumpMap: bumpTexture("skin"), bumpScale: 0.3 }),
      sleeve: new THREE.MeshStandardMaterial({ color: 0x10244a, roughness: 0.8, bumpMap: fabric, bumpScale: 0.6 }),
      glove: new THREE.MeshStandardMaterial({ color: 0x0a86b0, roughness: 0.34, metalness: 0.03, bumpMap: leather, bumpScale: 0.5, envMapIntensity: 1.3 }),
      white: new THREE.MeshStandardMaterial({ color: 0xf0f3f8, roughness: 0.55, bumpMap: fabric, bumpScale: 0.5 }),
      trim: new THREE.MeshStandardMaterial({ color: 0xc0c8d6, roughness: 0.25, metalness: 0.9 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x0b1424, roughness: 0.6 }),
    };
    this.left = new Arm(-1, mats, 0x22d3ee);
    this.right = new Arm(1, mats, 0xfb923c);
    this.group.add(this.left.group, this.right.group);
    this.trails.add(this.left.trail, this.right.trail);
  }
  setVisible(v: boolean) {
    this.group.visible = v;
    this.trails.visible = v;
  }
  triggerPunch(hand: "L" | "R", power: number) {
    (hand === "L" ? this.left : this.right).triggerPunch(power);
  }
  update(dt: number, l: Glove, r: Glove, camSens: number, trails: boolean) {
    this.left.update(dt, l, camSens);
    this.right.update(dt, r, camSens);
    this.left.updateTrail(trails);
    this.right.updateTrail(trails);
  }
}
