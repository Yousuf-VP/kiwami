import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { bumpTexture } from "./textures";
import { LiveboxArmSystem } from "../livebox/arms";

type R3 = [number, number, number];
type V3t = [number, number, number];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const ease = (x: number) => x * x * (3 - 2 * x);
const easeOut = (x: number) => 1 - (1 - x) * (1 - x) * (1 - x);

const ANKLE_H = 0.084;
const LEG = 0.45;

/* ---------- pose data (rotations in radians, XYZ euler) ---------- */
const GUARD: Record<string, R3> = {
  hips: [0, -0.32, 0],
  spine: [0.12, 0, 0],
  chest: [0.08, -0.08, 0],
  neck: [0.08, 0.2, 0],
  head: [0.1, 0.2, 0],
  shL: [0, 0, 0.04],
  shR: [0, 0, -0.04],
  uaL: [-0.75, 0, -0.06],
  uaR: [-0.9, 0, 0.14],
  faL: [-1.9, 0, 0],
  faR: [-2.0, 0, 0],
  wrL: [0.5, 0, 0],
  wrR: [0.5, 0, 0],
};
const D: Record<string, Record<string, R3>> = {
  jabL: { uaL: [-0.78, 0, 0.1], faL: [1.78, 0, 0], wrL: [-0.5, 0, 0], chest: [0, -0.3, 0], hips: [0, -0.15, 0], head: [-0.06, 0.1, 0], shL: [0, -0.1, 0] },
  crossR: { uaR: [-0.7, 0, -0.1], faR: [1.9, 0, 0], wrR: [-0.5, 0, 0], chest: [0, 0.8, 0], hips: [0, 0.55, 0], head: [-0.06, -0.2, 0], shR: [0, 0.1, 0] },
  hookL: { uaL: [0.75, -1.0, 1.4], faL: [0.45, 0, 0], wrL: [-0.5, 0, 0], chest: [0, -0.7, 0], hips: [0, -0.2, 0] },
  hookR: { uaR: [0.85, 1.0, -1.45], faR: [0.55, 0, 0], wrR: [-0.5, 0, 0], chest: [0, 0.8, 0], hips: [0, 0.5, 0] },
  open: { uaL: [0.5, 0, 0.12], uaR: [0.55, 0, -0.12], faL: [0.5, 0, 0], faR: [0.5, 0, 0], wrL: [-0.25, 0, 0], wrR: [-0.25, 0, 0], head: [-0.06, 0, 0], chest: [-0.05, 0, 0] },
  flinch: { head: [-0.42, 0.1, 0.12], neck: [-0.15, 0, 0.05], chest: [-0.22, 0.12, 0], spine: [-0.15, 0, 0] },
  duck: { spine: [0.45, 0, 0], chest: [0.25, 0, 0], head: [-0.4, 0, 0], neck: [-0.1, 0, 0], uaL: [-0.15, 0, 0], uaR: [-0.15, 0, 0] },
  stagger: { spine: [0.35, 0, 0], chest: [0.2, 0, 0.1], head: [0.25, 0, 0], uaL: [0.55, 0, 0.35], uaR: [0.6, 0, -0.35], faL: [0.9, 0, 0], faR: [0.9, 0, 0] },
  victory: { uaL: [-2.1, 0, 0.7], uaR: [-2.2, 0, -0.7], faL: [1.7, 0, 0], faR: [1.7, 0, 0], wrL: [-0.5, 0, 0], wrR: [-0.5, 0, 0], chest: [-0.22, 0.25, 0], spine: [-0.1, 0, 0], head: [-0.3, -0.2, 0], hips: [0, 0.3, 0], neck: [-0.1, 0, 0] },
};

type Style = "straight" | "hook";
interface Attack {
  hand: "L" | "R";
  style: Style;
  t: number;
  windup: number;
  strike: number;
  hold: number;
  recover: number;
  amp: number;
}

export class Boxer {
  root = new THREE.Group();
  private readonly armSystem = new LiveboxArmSystem({ mode: "procedural", glove: { primary: "#b3131b", label: "LIVEBOX" } });
  j: Record<string, THREE.Object3D> = {};
  chestMesh: THREE.Object3D | null = null;
  speed = 1;
  autoIdle = true;
  // targets & smoothed params
  moveT = 0;
  duckT = 0;
  leanT = 0;
  openT = 0;
  victoryT = 0;
  staggerT = 0;
  private duck = 0;
  private lean = 0;
  private open = 0;
  private vict = 0;
  private stag = 0;
  private flinchV = 0;
  private flinchD = 0;
  private lunge = 0;
  private vx = 0;
  private attacks: Attack[] = [];
  private behT = 1.5;
  private phase = 0;
  private lastSlip = 0;
  private timer = { slip: 0, duck: 0, stag: 0 };

  constructor() {
    this.build();
    for (const key of ["shL", "shR", "uaL", "uaR", "faL", "faR", "wrL", "wrR"]) {
      if (this.j[key]) this.j[key].visible = false;
    }
    this.armSystem.group.name = "LIVEBOX_Opponent_Realistic_Arms";
    // Parent the replacement rig to the animated chest so it follows duck, lean,
    // slip and torso rotation instead of floating at a fixed world-space height.
    // The extra local lift brings the gloves from the waist into the shoulder guard.
    this.armSystem.group.position.set(0, 0.65, 0.1);
    this.armSystem.group.rotation.y = Math.PI;
    this.j.chest.add(this.armSystem.group);
  }

  /* ---------- model ---------- */
  private build() {
    const skinBump = bumpTexture("skin");
    const fabBump = bumpTexture("fabric");
    const leatherBump = bumpTexture("leather");
    const M = {
      skin: new THREE.MeshStandardMaterial({ color: 0xa8694a, roughness: 0.52, metalness: 0, bumpMap: skinBump, bumpScale: 0.35, envMapIntensity: 0.5 }),
      shirt: new THREE.MeshStandardMaterial({ color: 0xe6eaf1, roughness: 0.82, bumpMap: fabBump, bumpScale: 0.8 }),
      trunk: new THREE.MeshStandardMaterial({ color: 0x0c0e15, roughness: 0.32, metalness: 0.15, bumpMap: fabBump, bumpScale: 0.3, envMapIntensity: 0.9 }),
      gold: new THREE.MeshStandardMaterial({ color: 0xd9a93a, roughness: 0.35, metalness: 0.75 }),
      white: new THREE.MeshStandardMaterial({ color: 0xf2f4f8, roughness: 0.55, bumpMap: fabBump, bumpScale: 0.5 }),
      red: new THREE.MeshStandardMaterial({ color: 0xc81d25, roughness: 0.36, metalness: 0.02, bumpMap: leatherBump, bumpScale: 0.5, envMapIntensity: 1.1 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x14161d, roughness: 0.6 }),
      hair: new THREE.MeshStandardMaterial({ color: 0x15100d, roughness: 0.7 }),
      eye: new THREE.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 0.3 }),
      mouth: new THREE.MeshStandardMaterial({ color: 0x6b2a2a, roughness: 0.5 }),
      beard: new THREE.MeshStandardMaterial({ color: 0x1b120d, roughness: 0.9, transparent: true, opacity: 0.55, depthWrite: false }),
    };
    const root = this.root;
    const mk = (name: string, parent: THREE.Object3D, p: V3t) => {
      const o = new THREE.Object3D();
      o.position.set(...p);
      parent.add(o);
      this.j[name] = o;
      return o;
    };
    const hips = mk("hips", root, [0, 0.92, 0]);
    const spine = mk("spine", hips, [0, 0.08, 0]);
    const chest = mk("chest", spine, [0, 0.2, 0]);
    const neck = mk("neck", chest, [0, 0.32, 0]);
    mk("head", neck, [0, 0.09, 0]);
    for (const [s, n] of [[1, "L"], [-1, "R"]] as [number, string][]) {
      const sh = mk("sh" + n, chest, [s * 0.205, 0.27, 0]);
      const ua = mk("ua" + n, sh, [0, 0, 0]);
      const fa = mk("fa" + n, ua, [0, -0.31, 0]);
      mk("wr" + n, fa, [0, -0.27, 0]);
      const th = mk("th" + n, hips, [s * 0.1, -0.03, 0]);
      const kn = mk("kn" + n, th, [0, -LEG, 0]);
      mk("ft" + n, kn, [0, -LEG, 0]);
    }

    const buckets = new Map<string, { joint: string; mat: THREE.Material; geos: THREE.BufferGeometry[] }>();
    const put = (joint: string, mk: keyof typeof M, geo: THREE.BufferGeometry, p: V3t = [0, 0, 0], r: R3 = [0, 0, 0], s: V3t = [1, 1, 1]) => {
      geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s)));
      const key = joint + "|" + mk;
      if (!buckets.has(key)) buckets.set(key, { joint, mat: M[mk], geos: [] });
      buckets.get(key)!.geos.push(geo);
    };
    const cap = (r: number, l: number) => new THREE.CapsuleGeometry(r, l, 4, 12);
    const sph = (r: number, w = 16, h = 12) => new THREE.SphereGeometry(r, w, h);
    const cyl = (a: number, b: number, h: number, s = 18) => new THREE.CylinderGeometry(a, b, h, s);

    // pelvis / trunks
    put("hips", "trunk", cyl(0.185, 0.205, 0.27, 24), [0, -0.05, 0], [0, 0, 0], [1.08, 1, 0.8]);
    put("hips", "white", cyl(0.19, 0.19, 0.065, 24), [0, 0.09, 0], [0, 0, 0], [1.08, 1, 0.82]);
    put("hips", "gold", cyl(0.193, 0.193, 0.012, 24), [0, 0.052, 0], [0, 0, 0], [1.08, 1, 0.82]);
    put("hips", "gold", cyl(0.2, 0.2, 0.012, 24), [0, -0.12, 0], [0, 0, 0], [1.08, 1, 0.82]);
    // torso
    put("spine", "shirt", cap(0.15, 0.1), [0, 0.1, 0], [0, 0, 0], [1.2, 1, 0.82]);
    put("chest", "shirt", cap(0.17, 0.2), [0, 0.15, 0], [0, 0, 0], [1.3, 1, 0.9]);
    put("chest", "red", new THREE.TorusGeometry(0.085, 0.013, 8, 22), [0, 0.37, 0.025], [Math.PI / 2 - 0.35, 0, 0]);
    put("chest", "red", new THREE.BoxGeometry(0.05, 0.3, 0.005), [-0.1, 0.17, 0.158], [0, 0.1, 0.05]);
    put("chest", "red", new THREE.BoxGeometry(0.05, 0.3, 0.005), [0.1, 0.17, 0.158], [0, -0.1, -0.05]);
    put("chest", "skin", cap(0.045, 0.1), [0.09, 0.36, -0.005], [0, 0, 1.15]);
    put("chest", "skin", cap(0.045, 0.1), [-0.09, 0.36, -0.005], [0, 0, -1.15]);
    put("neck", "skin", cyl(0.053, 0.064, 0.16, 14), [0, 0.04, 0]);
    // head
    put("head", "skin", sph(0.1, 24, 18), [0, 0.12, 0], [0, 0, 0], [0.9, 1.15, 1]);
    put("head", "skin", sph(0.075, 18, 12), [0, 0.06, 0.028], [0, 0, 0], [1, 0.85, 1]);
    put("head", "skin", sph(0.04, 12, 8), [0, 0.035, 0.066]);
    put("head", "skin", cap(0.014, 0.034), [0, 0.1, 0.098], [-0.35, 0, 0]);
    put("head", "skin", sph(0.026, 10, 8), [0.092, 0.112, -0.005], [0, 0, 0], [0.5, 1, 0.85]);
    put("head", "skin", sph(0.026, 10, 8), [-0.092, 0.112, -0.005], [0, 0, 0], [0.5, 1, 0.85]);
    for (const s of [-1, 1]) {
      put("head", "eye", sph(0.0125, 10, 8), [s * 0.036, 0.138, 0.087], [0, 0, 0], [1.2, 0.85, 0.6]);
      put("head", "dark", sph(0.0072, 8, 6), [s * 0.036, 0.138, 0.0945]);
      put("head", "hair", new THREE.BoxGeometry(0.042, 0.009, 0.012), [s * 0.037, 0.158, 0.092], [0, 0, -s * 0.18]);
    }
    put("head", "mouth", new THREE.BoxGeometry(0.042, 0.006, 0.01), [0, 0.072, 0.097]);
    put("head", "hair", new THREE.SphereGeometry(0.104, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), [0, 0.127, -0.012], [0, 0, 0], [0.93, 1.1, 0.97]);
    put("head", "beard", new THREE.SphereGeometry(0.0765, 16, 8, 0, Math.PI * 2, Math.PI * 0.6, Math.PI * 0.4), [0, 0.06, 0.028], [0, 0, 0], [1.02, 0.87, 1.03]);
    // limbs
    for (const [s, n] of [[1, "L"], [-1, "R"]] as [number, string][]) {
      put("sh" + n, "skin", sph(0.07, 14, 10), [s * 0.02, 0, 0], [0, 0, 0], [1, 1.1, 1]);
      put("ua" + n, "skin", cap(0.047, 0.2), [0, -0.15, 0]);
      put("ua" + n, "skin", sph(0.05, 12, 10), [0, -0.1, 0.018], [0, 0, 0], [1, 1.35, 1]);
      put("fa" + n, "skin", sph(0.043, 12, 10));
      put("fa" + n, "skin", cap(0.04, 0.17), [0, -0.14, 0], [0, 0, 0], [1, 1, 1.05]);
      put("fa" + n, "skin", sph(0.045, 10, 8), [0, -0.07, 0], [0, 0, 0], [1, 1.3, 1]);
      put("fa" + n, "white", cyl(0.043, 0.046, 0.08, 12), [0, -0.23, 0]);
      // glove (red leather + cuff)
      put("wr" + n, "white", cyl(0.064, 0.068, 0.1, 16), [0, -0.035, 0]);
      put("wr" + n, "dark", cyl(0.07, 0.07, 0.02, 16), [0, -0.085, 0]);
      put("wr" + n, "red", sph(0.1, 20, 14), [0, -0.17, 0.012], [0, 0, 0], [0.95, 1.05, 1.12]);
      put("wr" + n, "red", cap(0.034, 0.07), [-s * 0.082, -0.12, 0.05], [0.9, 0, -s * 0.25]);
      put("wr" + n, "white", new THREE.BoxGeometry(0.07, 0.012, 0.012), [0, -0.1, 0.095]);
      put("wr" + n, "dark", new THREE.TorusGeometry(0.1, 0.004, 6, 24, Math.PI), [0, -0.17, 0.012], [0, 0, Math.PI / 2 * 0], [0.95, 1, 1]);
      // leg
      put("th" + n, "trunk", cyl(0.105, 0.128, 0.32, 18), [0, -0.15, 0]);
      put("th" + n, "white", cyl(0.129, 0.129, 0.03, 18), [0, -0.3, 0]);
      put("th" + n, "gold", new THREE.BoxGeometry(0.01, 0.3, 0.05), [s * 0.115, -0.15, 0]);
      put("th" + n, "skin", cap(0.072, 0.28), [0, -0.24, 0]);
      put("kn" + n, "skin", sph(0.058, 12, 10));
      put("kn" + n, "skin", cap(0.05, 0.22), [0, -0.2, 0.0], [0, 0, 0], [1, 1, 1.1]);
      put("kn" + n, "skin", sph(0.058, 10, 8), [0, -0.11, -0.025], [0, 0, 0], [1, 1.3, 1]);
      // boots
      put("kn" + n, "white", cyl(0.064, 0.057, 0.2, 14), [0, -0.35, 0]);
      put("kn" + n, "red", cyl(0.066, 0.066, 0.02, 14), [0, -0.255, 0]);
      put("ft" + n, "white", cap(0.052, 0.13), [0, -0.04, 0.075], [Math.PI / 2, 0, 0], [1.05, 1, 1.05]);
      put("ft" + n, "red", sph(0.05, 10, 8), [0, -0.04, 0.17], [0, 0, 0], [1, 0.85, 1]);
      put("ft" + n, "dark", new THREE.BoxGeometry(0.115, 0.028, 0.31), [0, -0.07, 0.075]);
      put("ft" + n, "white", new THREE.BoxGeometry(0.05, 0.01, 0.1), [0, 0.012, 0.09], [-0.5, 0, 0]);
    }
    for (const b of buckets.values()) {
      const merged = mergeGeometries(b.geos)!;
      const m = new THREE.Mesh(merged, b.mat);
      m.castShadow = true;
      m.receiveShadow = true;
      this.j[b.joint].add(m);
      if (b.joint === "chest") this.chestMesh = m;
    }
    // shoes sit within ft joint; waist etc fine
    this.root.traverse((o) => (o.frustumCulled = false));
  }

  /* ---------- body-attached, non-graphic impact marks ---------- */
  private bruiseMarks: THREE.Mesh[] = [];
  private bruiseTexture: THREE.CanvasTexture | null = null;

  private getBruiseTexture() {
    if (this.bruiseTexture) return this.bruiseTexture;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext("2d")!;
    const g = ctx.createRadialGradient(64, 64, 5, 64, 64, 62);
    g.addColorStop(0, "rgba(48, 18, 42, 0.72)");
    g.addColorStop(0.34, "rgba(82, 35, 66, 0.58)");
    g.addColorStop(0.68, "rgba(111, 65, 83, 0.30)");
    g.addColorStop(1, "rgba(111, 65, 83, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 9; i++) {
      const angle = (i / 9) * Math.PI * 2;
      const x = 64 + Math.cos(angle) * (15 + (i % 3) * 5);
      const y = 64 + Math.sin(angle) * (12 + (i % 4) * 4);
      const r = 7 + (i % 3) * 3;
      const patch = ctx.createRadialGradient(x, y, 1, x, y, r);
      patch.addColorStop(0, "rgba(35, 13, 39, 0.22)");
      patch.addColorStop(1, "rgba(35, 13, 39, 0)");
      ctx.fillStyle = patch;
      ctx.fillRect(x-r, y-r, r*2, r*2);
    }
    this.bruiseTexture = new THREE.CanvasTexture(canvas);
    this.bruiseTexture.colorSpace = THREE.SRGBColorSpace;
    return this.bruiseTexture;
  }

  addDamageAt(worldPoint: THREE.Vector3, power = 1): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    const rootPoint = this.root.worldToLocal(worldPoint.clone());
    const jointName = rootPoint.y > 1.48 ? "head" : "chest";
    const joint = this.j[jointName];
    joint.updateMatrixWorld(true);
    const local = joint.worldToLocal(worldPoint.clone());

    if (jointName === "head") {
      local.x = clamp(local.x, -0.066, 0.066);
      local.y = clamp(local.y, 0.035, 0.19);
      const nx = local.x / 0.09;
      const ny = (local.y - 0.12) / 0.115;
      local.z = 0.1 * Math.sqrt(Math.max(0.12, 1 - nx * nx - ny * ny)) + 0.002;
    } else {
      local.x = clamp(local.x, -0.145, 0.145);
      local.y = clamp(local.y, -0.005, 0.31);
      const nx = local.x / 0.22;
      const ny = (local.y - 0.15) / 0.31;
      local.z = 0.16 * Math.sqrt(Math.max(0.12, 1 - nx * nx - ny * ny)) + 0.003;
    }

    const intensity = clamp(power, 0.35, 1.5);
    const radius = 0.024 + Math.min(0.012, this.bruiseMarks.length * 0.00035);
    const material = new THREE.MeshBasicMaterial({
      map: this.getBruiseTexture(),
      color: new THREE.Color().setHSL(0.88, 0.28, 0.62),
      transparent: true,
      opacity: 0.58 + Math.min(0.12, intensity * 0.07),
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      side: THREE.DoubleSide,
    });
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
    mark.position.copy(local);
    mark.rotation.z = (this.bruiseMarks.length % 5 - 2) * 0.19;
    mark.scale.set(radius * (1.25 + (this.bruiseMarks.length % 3) * 0.12), radius * (0.82 + (this.bruiseMarks.length % 4) * 0.08), 1);
    mark.renderOrder = 4;
    joint.add(mark);
    this.bruiseMarks.push(mark);
    return joint.localToWorld(local.clone());
  }

  resetDamage() {
    for (const mark of this.bruiseMarks) {
      mark.parent?.remove(mark);
      mark.geometry.dispose();
      (mark.material as THREE.Material).dispose();
    }
    this.bruiseMarks = [];
    this.bruiseTexture?.dispose();
    this.bruiseTexture = null;
  }

  /* ---------- commands ---------- */
  punch(hand: "L" | "R", style: Style = "straight", windup = 0.25, strike = 0.18, amp = 1) {
    const sp = this.speed;
    this.attacks.push({ hand, style, t: 0, windup, strike, hold: 0.1, recover: 0.35 / sp, amp });
    const side = hand === "L" ? "left" : "right";
    const punchStyle = style === "hook" ? "hook" : hand === "L" ? "jab" : "cross";
    this.armSystem.punch(side, punchStyle, { power: THREE.MathUtils.clamp(amp, 0.25, 1.2) });
    if (this.attacks.length > 3) this.attacks.shift();
  }
  flinch(power = 1) {
    this.flinchV = Math.max(this.flinchV, power);
  }
  slip(dir: -1 | 1, dur = 0.5) {
    this.leanT = dir;
    this.timer.slip = dur;
  }
  duckFor(dur = 0.6) {
    this.duckT = 1;
    this.timer.duck = dur;
  }
  stagger(dur = 1.1) {
    this.staggerT = 1;
    this.timer.stag = dur;
    this.flinchV = 1.3;
  }
  headWorld(out: THREE.Vector3) {
    return this.j.head.localToWorld(out.set(0, 0.12, 0.1));
  }
  gloveWorld(hand: "L" | "R", out: THREE.Vector3) {
    return this.j["wr" + hand].localToWorld(out.set(0, -0.17, 0.02));
  }

  /* ---------- update ---------- */
  update(dt: number, t: number) {
    this.armSystem.update(dt);
    const sp = this.speed;
    const k = (r: number) => 1 - Math.exp(-r * dt * sp);
    // timers
    this.timer.slip -= dt;
    if (this.timer.slip < 0 && this.leanT !== 0) this.leanT = 0;
    this.timer.duck -= dt;
    if (this.timer.duck < 0 && this.duckT === 1) this.duckT = 0;
    this.timer.stag -= dt;
    if (this.timer.stag < 0 && this.staggerT === 1) this.staggerT = 0;
    if (this.autoIdle) this.behave(dt);
    this.duck += (this.duckT - this.duck) * k(10);
    this.lean += (this.leanT - this.lean) * k(11);
    this.open += (this.openT - this.open) * k(7);
    this.vict += (this.victoryT - this.vict) * k(4);
    this.stag += (this.staggerT - this.stag) * k(8);
    // flinch spring
    this.flinchD += (this.flinchV - this.flinchD) * Math.min(1, dt * 28);
    this.flinchV = Math.max(0, this.flinchV - dt * 3.2);

    // attacks timeline
    const w = { jabL: 0, crossR: 0, hookL: 0, hookR: 0 };
    let lunge = 0;
    for (let i = this.attacks.length - 1; i >= 0; i--) {
      const a = this.attacks[i];
      a.t += dt;
      const { windup, strike, hold, recover } = a;
      let v: number;
      if (a.t < windup) v = -0.2 * ease(a.t / windup);
      else if (a.t < windup + strike) v = -0.2 + 1.2 * easeOut((a.t - windup) / strike);
      else if (a.t < windup + strike + hold) v = 1;
      else if (a.t < windup + strike + hold + recover) v = 1 - ease((a.t - windup - strike - hold) / recover);
      else {
        this.attacks.splice(i, 1);
        continue;
      }
      v *= a.amp;
      const key = a.style === "hook" ? (a.hand === "L" ? "hookL" : "hookR") : a.hand === "L" ? "jabL" : "crossR";
      w[key as keyof typeof w] = Math.max(w[key as keyof typeof w], v);
      lunge = Math.max(lunge, v);
    }
    this.lunge += (lunge - this.lunge) * Math.min(1, dt * 22);

    // movement
    const dx = this.moveT - this.root.position.x;
    const tv = clamp(dx * 5, -1.1, 1.1) * sp;
    this.vx += (tv - this.vx) * Math.min(1, dt * 9);
    this.root.position.x += this.vx * dt;
    const moving = clamp(Math.abs(this.vx) / 0.6, 0, 1);

    // compose pose
    const pose: Record<string, R3> = {};
    for (const n in GUARD) pose[n] = [...GUARD[n]] as R3;
    const add = (name: string, wgt: number) => {
      if (Math.abs(wgt) < 1e-4) return;
      const d = D[name];
      for (const jn in d) {
        const p = pose[jn];
        p[0] += d[jn][0] * wgt;
        p[1] += d[jn][1] * wgt;
        p[2] += d[jn][2] * wgt;
      }
    };
    add("jabL", w.jabL);
    add("crossR", w.crossR);
    add("hookL", w.hookL);
    add("hookR", w.hookR);
    add("open", this.open);
    add("flinch", this.flinchD);
    add("duck", this.duck);
    add("stagger", this.stag);
    add("victory", this.vict);
    // lean / slip
    pose.spine[2] += -0.28 * this.lean;
    pose.chest[2] += -0.22 * this.lean;
    pose.head[2] += 0.32 * this.lean;
    pose.hips[2] += -0.04 * this.lean;
    // breathing + idle motion
    this.phase += dt * sp * (3.0 + moving * 1.5);
    const br = Math.sin(t * 1.9 * sp);
    pose.chest[0] += br * 0.018;
    pose.spine[0] += br * 0.01;
    pose.shL[2] += br * 0.012;
    pose.shR[2] -= br * 0.012;
    const sway = Math.sin(t * 2.3 * sp);
    pose.uaL[0] += sway * 0.03;
    pose.uaR[0] += Math.sin(t * 2.3 * sp + 1) * 0.03;
    pose.faL[0] += Math.sin(t * 2.1 * sp + 0.5) * 0.04;
    pose.hips[1] += Math.sin(t * 0.8) * 0.03;
    pose.head[1] += Math.sin(t * 0.6 + 1) * 0.04;
    // victory bounce
    const vb = this.vict * Math.abs(Math.sin(t * 4.5)) * 0.07;

    for (const n in pose) this.j[n].rotation.set(pose[n][0], pose[n][1], pose[n][2]);

    // hips height & legs (analytic IK keeps feet planted)
    const H = 0.93 - this.duck * 0.21 - this.stag * 0.05 + Math.sin(this.phase * 2) * 0.008 * (1 + moving) + vb;
    this.j.hips.position.y = H;
    this.root.position.z = this.baseZ + this.lunge * 0.32 + this.stag * 0.25 + Math.sin(t * 0.45) * 0.04;
    this.j.hips.position.x = this.lean * 0.1;
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? "L" : "R";
      const side = i === 0 ? 1 : -1;
      const shuffle = Math.sin(t * 0.7 + i * 2.1) * 0.035;
      let a = (i === 0 ? 0.36 : -0.2) + shuffle + (i === 0 ? this.lunge * 0.18 : 0);
      a += Math.sin(this.phase + i * Math.PI) * 0.1 * moving;
      const lift = Math.max(0, Math.sin(this.phase + i * Math.PI)) * (0.012 + 0.05 * moving) + (this.vict > 0.5 ? Math.max(0, Math.sin(t * 9 + i * Math.PI)) * 0.03 * this.vict : 0);
      const need = (H - lift - ANKLE_H) / LEG - Math.cos(a);
      const b = a + Math.acos(clamp(need, -1, 1));
      const th = this.j["th" + s];
      th.rotation.set(-a, 0, side * (0.1 + moving * 0.05 + this.duck * 0.12));
      this.j["kn" + s].rotation.set(b, 0, 0);
      this.j["ft" + s].rotation.set(a - b, 0, -side * 0.05);
    }
    this.root.rotation.y = this.faceY;
    if (this.chestMesh) this.chestMesh.scale.set(1 + br * 0.006, 1 + br * 0.012, 1 + br * 0.01);
  }
  baseZ = -0.7;
  faceY = 0;

  /* ---------- autonomous behaviour (menu / results) ---------- */
  private behave(dt: number) {
    this.behT -= dt;
    if (this.behT > 0) return;
    this.behT = 1.4 + Math.random() * 2.2;
    const r = Math.random();
    if (r < 0.2) this.slip(Math.random() < 0.5 ? -1 : 1, 0.5);
    else if (r < 0.34) this.duckFor(0.55);
    else if (r < 0.58) {
      this.punch("L", "straight", 0.18, 0.14, 0.7);
      if (Math.random() < 0.6) setTimeout(() => this.punch("R", "straight", 0.16, 0.14, 0.7), 330);
    } else if (r < 0.78) {
      this.moveT = (Math.random() - 0.5) * 1.0;
    } else if (r < 0.88) this.flinch(0.6);
    else this.moveT = 0;
    this.lastSlip = r;
  }
  get lastBehavior() {
    return this.lastSlip;
  }
}
