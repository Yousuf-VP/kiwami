// HandRenderer.js — procedural glowing landmark hands. No models, no textures.
// Per hand: 3 instanced layers for joints (core / body / halo) and 3 for bones, plus a translucent palm
// surface (dynamic BufferGeometry), a palm-core orb and a pinch glow. Bones are real cylinders (not GL lines)
// so thickness is identical on every browser. Geometry is created once; per frame only instance matrices and
// opacities change (zero allocations in update()).
import { SKELETON_EDGES, PALM_EDGES, clamp } from './utils.js';

const EDGES = [...SKELETON_EDGES, ...PALM_EDGES];
const NB = EDGES.length;               // 24 bones
// Joint radii in metres (before handScale)
const JR = [0.0115, 0.0095, 0.0095, 0.0085, 0.0092,
  0.0100, 0.0088, 0.0078, 0.0086,
  0.0102, 0.0090, 0.0080, 0.0088,
  0.0098, 0.0086, 0.0076, 0.0084,
  0.0092, 0.0080, 0.0072, 0.0080];
const BONE_R = EDGES.map(([a, b], i) => (i < 20 ? Math.min(JR[a], JR[b]) * 0.74 : Math.min(JR[a], JR[b]) * 0.5));
const TIP = new Set([4, 8, 12, 16, 20]);
const PALM_VERTS = [0, 1, 2, 5, 9, 13, 17];
const PALM_INDEX = [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6];

class HandVisual {
  constructor(T, cfg, color, shared) {
    this.T = T; this.cfg = cfg;
    const r = cfg.render;
    this.group = new T.Group(); this.group.visible = false; this.group.frustumCulled = false;
    const base = new T.Color(color);
    const white = new T.Color(0xffffff);
    const coreColor = base.clone().lerp(white, 0.6);
    const mk = (c, op) => new T.MeshBasicMaterial({
      color: c, transparent: true, opacity: op, blending: T.AdditiveBlending,
      depthWrite: false, depthTest: !r.onTop, toneMapped: false, fog: false,
    });
    this.mats = [];
    const layers = (geo, n, withColors) => {
      const defs = [['halo', base, 0.22], ['body', base, 0.78], ['core', coreColor, 1.0]];
      return defs.map(([name, c, op]) => {
        const m = mk(c, op); this.mats.push({ m, op, name });
        const mesh = new T.InstancedMesh(geo, m, n);
        mesh.frustumCulled = false; mesh.renderOrder = r.renderOrder + (name === 'halo' ? 0 : name === 'body' ? 1 : 2);
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
        if (r.layer) mesh.layers.enable(r.layer);
        if (withColors) {
          const col = new T.Color();
          for (let i = 0; i < n; i++) { col.setScalar(TIP.has(i) ? 1.35 : i === 0 ? 0.9 : 1); mesh.setColorAt(i, col); }
          mesh.instanceColor.needsUpdate = true;
        }
        this.group.add(mesh);
        return mesh;
      });
    };
    this.joints = layers(shared.sphere, 21, true);
    this.bones = layers(shared.cyl, NB, false);

    // translucent palm surface
    this.palmGeo = new T.BufferGeometry();
    this.palmPos = new Float32Array(PALM_VERTS.length * 3);
    this.palmGeo.setAttribute('position', new T.BufferAttribute(this.palmPos, 3).setUsage(T.DynamicDrawUsage));
    this.palmGeo.setIndex(PALM_INDEX);
    this.palmMat = mk(base, 0.2); this.palmMat.side = T.DoubleSide; this.mats.push({ m: this.palmMat, op: 0.2, name: 'palm' });
    this.palmMesh = new T.Mesh(this.palmGeo, this.palmMat);
    this.palmMesh.frustumCulled = false; this.palmMesh.renderOrder = r.renderOrder - 1; this.palmMesh.visible = r.palmSurface;
    if (r.layer) this.palmMesh.layers.enable(r.layer);
    this.group.add(this.palmMesh);

    // palm core orb + pinch glow
    this.orbMat = mk(base, 0.18); this.mats.push({ m: this.orbMat, op: 0.18, name: 'orb' });
    this.orb = new T.Mesh(shared.sphere, this.orbMat); this.orb.frustumCulled = false; this.orb.renderOrder = r.renderOrder - 1;
    this.pinchMat = mk(white, 0.0); this.mats.push({ m: this.pinchMat, op: 1.0, name: 'pinch' });
    this.pinchGlow = new T.Mesh(shared.sphere, this.pinchMat); this.pinchGlow.frustumCulled = false; this.pinchGlow.renderOrder = r.renderOrder + 3;
    if (r.layer) { this.orb.layers.enable(r.layer); this.pinchGlow.layers.enable(r.layer); }
    this.group.add(this.orb, this.pinchGlow);
    // Keep the user's requested landmark-only silhouette: no palm-center orb.
    this.orb.visible = false;

    this._v1 = new T.Vector3(); this._v2 = new T.Vector3(); this._mid = new T.Vector3(); this._dir = new T.Vector3();
    this._q = new T.Quaternion(); this._s = new T.Vector3(); this._m = new T.Matrix4(); this._up = new T.Vector3(0, 1, 0);
    this._phase = Math.random() * 6.28;
  }

  update(st, time) {
    const T = this.T, cfg = this.cfg, r = cfg.render, lm = st.lm;
    const g = this.group;
    if (!st.present) { g.visible = false; return; }
    g.visible = true;
    const sc = cfg.mapping.handScale * cfg.mapping.worldScale;
    const halo = r.haloScale, core = r.coreScale;
    const v1 = this._v1, v2 = this._v2, mid = this._mid, dir = this._dir, q = this._q, s = this._s, m = this._m;

    // joints
    for (let i = 0; i < 21; i++) {
      v1.set(lm[3 * i], lm[3 * i + 1], lm[3 * i + 2]);
      const rad = JR[i] * sc;
      for (let L = 0; L < 3; L++) {
        const k = L === 0 ? halo : L === 1 ? 1 : core;
        s.setScalar(rad * k); m.compose(v1, q.identity(), s);
        this.joints[L].setMatrixAt(i, m);
      }
    }
    // bones
    for (let b = 0; b < NB; b++) {
      const a = EDGES[b][0], c = EDGES[b][1];
      v1.set(lm[3 * a], lm[3 * a + 1], lm[3 * a + 2]); v2.set(lm[3 * c], lm[3 * c + 1], lm[3 * c + 2]);
      dir.subVectors(v2, v1); const len = dir.length();
      mid.addVectors(v1, v2).multiplyScalar(0.5);
      if (len > 1e-6) q.setFromUnitVectors(this._up, dir.multiplyScalar(1 / len)); else q.identity();
      const rad = BONE_R[b] * sc;
      for (let L = 0; L < 3; L++) {
        const k = L === 0 ? halo : L === 1 ? 1 : core;
        s.set(rad * k, Math.max(len, 1e-5), rad * k); m.compose(mid, q, s);
        this.bones[L].setMatrixAt(b, m);
      }
    }
    for (let L = 0; L < 3; L++) { this.joints[L].instanceMatrix.needsUpdate = true; this.bones[L].instanceMatrix.needsUpdate = true; }

    // palm surface
    for (let i = 0; i < PALM_VERTS.length; i++) {
      const k = PALM_VERTS[i];
      this.palmPos[3 * i] = lm[3 * k]; this.palmPos[3 * i + 1] = lm[3 * k + 1]; this.palmPos[3 * i + 2] = lm[3 * k + 2];
    }
    this.palmGeo.attributes.position.needsUpdate = true;

    // palm orb (slightly lifted along the palm normal so it floats above the surface)
    if (st.palm.valid) {
      const pl = st.palm.local;
      this.orb.position.set(pl.position.x + pl.normal.x * 0.012 * sc, pl.position.y + pl.normal.y * 0.012 * sc, pl.position.z + pl.normal.z * 0.012 * sc);
      this.orb.scale.setScalar(0.03 * sc);
    }
    // pinch glow
    const ps = st.pinch.strength;
    this.pinchGlow.position.copy(st.pinch.localPoint);
    this.pinchGlow.scale.setScalar((0.010 + 0.014 * ps) * sc);
    this.pinchGlow.visible = ps > 0.15;

    // opacities: visibility × glow × gentle shimmer × gesture emphasis
    const a = Math.min(1.35, Math.max(st.tracking ? 1 : 0.72, st.alpha) * r.glow);
    const shimmer = 0.94 + 0.06 * Math.sin(time * 2.4 + this._phase);
    const boost = 1 + 0.35 * ps + (st.gesture.name === 'fist' ? 0.15 : 0);
    for (const { m: mat, op, name } of this.mats) {
      if (name === 'pinch') mat.opacity = clamp(ps * ps * a, 0, 1);
      else mat.opacity = clamp(op * a * (name === 'halo' || name === 'orb' ? shimmer * boost : boost), 0, 1);
    }
  }

  dispose() {
    this.group.traverse((o) => { if (o.isInstancedMesh && o.dispose) o.dispose(); });
    this.palmGeo.dispose();
    for (const { m } of this.mats) m.dispose();
    if (this.group.parent) this.group.parent.remove(this.group);
  }
}

export class HandRenderer {
  /** @param {object} T THREE namespace  @param {THREE.Object3D} root parent that follows the camera */
  constructor(T, root, cfg) {
    this.T = T; this.cfg = cfg; this.root = root; this.time = 0;
    this.shared = {
      sphere: new T.SphereGeometry(1, cfg.render.jointSegments, Math.max(8, cfg.render.jointSegments * 0.75 | 0)),
      cyl: new T.CylinderGeometry(1, 1, 1, cfg.render.boneSegments, 1, false),
    };
    this.left = new HandVisual(T, cfg, cfg.render.leftColor, this.shared);
    this.right = new HandVisual(T, cfg, cfg.render.rightColor, this.shared);
    root.add(this.left.group, this.right.group);
  }
  update(dt, hands) {
    this.time += dt;
    this.left.update(hands.left, this.time);
    this.right.update(hands.right, this.time);
  }
  setVisible(v) { this.root.visible = !!v; }
  dispose() {
    this.left.dispose(); this.right.dispose();
    this.shared.sphere.dispose(); this.shared.cyl.dispose();
  }
}
