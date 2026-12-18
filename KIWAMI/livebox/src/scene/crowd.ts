import * as THREE from "three";

export const BOWL = { r0: 9.6, step: 0.95, rise: 0.5, rows: 10, base: 0.5 };
export const rowHeight = (i: number) => BOWL.base + (i + 1) * BOWL.rise;

const CLOTHES = [0x13294b, 0xe8edf5, 0xb91c1c, 0x0e7490, 0xea580c, 0x9aa5b8, 0x111827, 0x0f766e, 0xc9b458, 0x1d4ed8, 0x7f1d1d, 0x475569, 0x22d3ee, 0xf97316];
const SKIN = [0xf1c9a5, 0xe0ac82, 0xc68642, 0x8d5524, 0x6b4226, 0xffdbb4, 0x4a2f1b];
const HAIR = [0x0b0b0e, 0x2b1a10, 0x5a3a1e, 0xb98a4a, 0x9a9a9a, 0xd64a2a, 0x1a1a2e];

const VERT_DECL = /* glsl */ `
attribute vec4 aAnim;
uniform float uTime;
uniform float uExcite;
uniform vec3 uPivot;
uniform float uSide;
uniform float uIsArm;
`;
const VERT_BODY = /* glsl */ `
{
  float t = uTime * aAnim.y + aAnim.x;
  float e = clamp(uExcite * aAnim.w, 0.0, 2.2);
  float st = aAnim.z;
  float jump = 0.0; float sway = 0.0; float leanF = 0.0;
  float raiseZ = 0.12; float fwdX = 0.0;
  if (st < 0.5) {
    jump = abs(sin(t)) * (0.05 + 0.3 * e);
    raiseZ = 0.9 + 1.7 * e * (0.5 + 0.5 * sin(t * 2.0 + 1.0));
  } else if (st < 1.5) {
    jump = abs(sin(t * 0.9)) * (0.03 + 0.14 * e);
    raiseZ = 2.45 + 0.4 * sin(t * 2.0 + uSide);
  } else if (st < 2.5) {
    jump = abs(sin(t * 0.5)) * 0.03 * e;
    raiseZ = uSide > 0.0 ? 2.5 + 0.6 * sin(t * 2.6) : 0.12;
  } else if (st < 3.5) {
    jump = abs(sin(t * 0.5)) * 0.04 * e;
    fwdX = 1.3;
    raiseZ = -0.45 + 0.45 * sin(t * 3.2);
  } else if (st < 4.5) {
    sway = sin(t * 0.55) * (0.06 + 0.1 * e);
    jump = abs(sin(t * 0.55)) * 0.05 * e;
    raiseZ = 2.2 + 0.45 * sin(t * 1.1 + uSide);
  } else {
    leanF = 0.14 + 0.12 * sin(t * 1.4) * e;
    jump = abs(sin(t * 0.7)) * 0.1 * e;
    raiseZ = 1.2 + 0.7 * sin(t * 2.0 + uSide) * e;
  }
  if (uIsArm > 0.5) {
    vec3 p = transformed - uPivot;
    float az = raiseZ * uSide;
    float c = cos(az); float s = sin(az);
    p = vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z);
    float cx = cos(-fwdX); float sx = sin(-fwdX);
    p = vec3(p.x, p.y * cx - p.z * sx, p.y * sx + p.z * cx);
    transformed = p + uPivot;
  }
  float cl = cos(leanF); float sl = sin(leanF);
  transformed = vec3(transformed.x, transformed.y * cl - transformed.z * sl, transformed.y * sl + transformed.z * cl);
  transformed.x += sway;
  transformed.y += jump;
}
`;

export class Crowd {
  group = new THREE.Group();
  meshes: THREE.InstancedMesh[] = [];
  uniforms = { uTime: { value: 0 }, uExcite: { value: 0.5 } };
  boost = 0;
  max = 0;
  base = 0.5;

  constructor(positions: THREE.Vector3[]) {
    this.max = positions.length;
    const n = this.max;
    const anim = new Float32Array(n * 4);
    const bodyC: THREE.Color[] = [];
    const rng = Math.random;
    const dummy = new THREE.Object3D();
    const mats: THREE.Matrix4[] = [];
    for (let i = 0; i < n; i++) {
      const p = positions[i];
      dummy.position.copy(p);
      dummy.rotation.set(0, Math.atan2(-p.x, -p.z), 0);
      const h = 0.82 + rng() * 0.4;
      const w = 0.88 + rng() * 0.35;
      dummy.scale.set(w, h, w);
      dummy.updateMatrix();
      mats.push(dummy.matrix.clone());
      anim[i * 4] = rng() * 100;
      anim[i * 4 + 1] = 4.2 + rng() * 4.2;
      const r = rng();
      anim[i * 4 + 2] = r < 0.3 ? 0 : r < 0.5 ? 1 : r < 0.62 ? 2 : r < 0.74 ? 3 : r < 0.87 ? 4 : 5;
      anim[i * 4 + 3] = 0.55 + rng() * 0.7;
      bodyC.push(new THREE.Color(CLOTHES[Math.floor(rng() * CLOTHES.length)]));
    }
    const animAttr = new THREE.InstancedBufferAttribute(anim, 4);

    const mk = (geo: THREE.BufferGeometry, pivot: THREE.Vector3, side: number, isArm: boolean, key: string, colors: (i: number) => THREE.Color) => {
      geo.setAttribute("aAnim", animAttr);
      const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.uTime = this.uniforms.uTime;
        sh.uniforms.uExcite = this.uniforms.uExcite;
        sh.uniforms.uPivot = { value: pivot };
        sh.uniforms.uSide = { value: side };
        sh.uniforms.uIsArm = { value: isArm ? 1 : 0 };
        sh.vertexShader = VERT_DECL + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n" + VERT_BODY);
      };
      mat.customProgramCacheKey = () => "crowd" + key;
      const m = new THREE.InstancedMesh(geo, mat, n);
      for (let i = 0; i < n; i++) {
        m.setMatrixAt(i, mats[i]);
        m.setColorAt(i, colors(i));
      }
      m.instanceMatrix.needsUpdate = true;
      m.frustumCulled = false;
      this.group.add(m);
      this.meshes.push(m);
    };
    const body = new THREE.CapsuleGeometry(0.2, 0.55, 3, 10);
    body.translate(0, 0.56, 0);
    const head = new THREE.SphereGeometry(0.15, 12, 9);
    head.translate(0, 1.19, 0.01);
    const hair = new THREE.SphereGeometry(0.162, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.56);
    hair.translate(0, 1.21, -0.005);
    const arm = new THREE.CapsuleGeometry(0.052, 0.3, 2, 6);
    const shoulderY = 0.98;
    const armL = arm.clone();
    armL.translate(-0.235, shoulderY - 0.2, 0);
    const armR = arm.clone();
    armR.translate(0.235, shoulderY - 0.2, 0);
    const skin = SKIN.map((c) => new THREE.Color(c));
    const skinOf: THREE.Color[] = [];
    const hairOf: THREE.Color[] = [];
    for (let i = 0; i < n; i++) {
      skinOf.push(skin[Math.floor(rng() * skin.length)]);
      hairOf.push(new THREE.Color(rng() < 0.2 ? CLOTHES[Math.floor(rng() * CLOTHES.length)] : HAIR[Math.floor(rng() * HAIR.length)]));
    }
    mk(body, new THREE.Vector3(), 0, false, "body", (i) => bodyC[i]);
    mk(head, new THREE.Vector3(), 0, false, "head", (i) => skinOf[i]);
    mk(hair, new THREE.Vector3(), 0, false, "hair", (i) => hairOf[i]);
    mk(armL, new THREE.Vector3(-0.235, shoulderY, 0), -1, true, "armL", (i) => bodyC[i]);
    mk(armR, new THREE.Vector3(0.235, shoulderY, 0), 1, true, "armR", (i) => bodyC[i]);
  }

  setCount(n: number) {
    const c = Math.min(this.max, Math.max(0, Math.floor(n)));
    this.meshes.forEach((m) => (m.count = c));
  }
  react(s: number) {
    this.boost = Math.min(2, Math.max(this.boost, s));
  }
  update(dt: number, time: number, intensity: number) {
    this.boost = Math.max(0, this.boost - dt * 0.55);
    this.base += (intensity - this.base) * Math.min(1, dt * 1.5);
    this.uniforms.uTime.value = time;
    this.uniforms.uExcite.value = this.base + this.boost;
  }
}

/** Build seat positions for the stadium bowl (shuffled so that reducing `count` thins evenly). */
export function crowdPositions(): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < BOWL.rows; i++) {
    const r = BOWL.r0 + i * BOWL.step + BOWL.step * 0.55;
    const n = Math.floor((2 * Math.PI * r) / 0.78);
    const off = Math.random();
    for (let k = 0; k < n; k++) {
      if (Math.random() < 0.1) continue;
      const a = ((k + off) / n) * Math.PI * 2;
      const jr = (Math.random() - 0.5) * 0.12;
      out.push(new THREE.Vector3(Math.sin(a) * (r + jr), rowHeight(i), Math.cos(a) * (r + jr)));
    }
  }
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
