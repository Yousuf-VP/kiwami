import {
  BufferGeometry,
  DynamicDrawUsage,
  CircleGeometry,
  ConeGeometry,
  Group,
  MeshStandardMaterial,
  Ray,
  Float32BufferAttribute,
  Mesh,
  ShaderMaterial,
  Triangle,
  Vector3,
  DoubleSide,
} from "three";

// Distances in metres, durations in simulated seconds.
export const tuning = Object.freeze({
  bruiseRadius: 0.022,
  bruiseOpacity: 0.47,
  cutChance: 0.12,
  merge: 0.014,
  delayMin: 0.8,
  delayMax: 2.5,
  freshTime: 0.24,
  dryTime: 14,
  trailWidth: 0.00145,
  speed: 0.009,
  length: 0.115,
  contact: 0.0016,
  fabricStart: 0.0018,
  fabricRadius: 0.019,
  fabricSpread: 9,
  maxBruises: 14,
  maxCuts: 3,
  maxStains: 4,
  step: 1 / 40,
});
const V = () => new Vector3();
const down = new Vector3(0, -1, 0);
const clamp = (x) => Math.max(0, Math.min(1, x));
const vertex = (m, i) =>
  m.getVertexPosition(i, V()).applyMatrix4(m.matrixWorld);
const triangle = (m, ids) => new Triangle(...ids.map((i) => vertex(m, i)));
const idsAt = (g, f) =>
  [0, 1, 2].map((i) => (g.index ? g.index.getX(3 * f + i) : 3 * f + i));
const count = (g) => Math.floor((g.index || g.attributes.position).count / 3);
function anchor(mesh, face, point) {
  const ids = idsAt(mesh.geometry, face),
    tri = triangle(mesh, ids);
  if (tri.getArea() < 1e-13) return null;
  const p = tri.closestPointToPoint(point, V());
  return { mesh, face, ids, bary: tri.getBarycoord(p, V()) };
}
function position(a) {
  const { a: x, b: y, c: z } = triangle(a.mesh, a.ids);
  return x
    .multiplyScalar(a.bary.x)
    .addScaledVector(y, a.bary.y)
    .addScaledVector(z, a.bary.z);
}
// Never weld by position: a split seam or non-manifold edge ends a walk.
function adjacency(g) {
  const edges = new Map(),
    links = new Int32Array(count(g) * 3).fill(-1);
  if (!g.index) return links;
  for (let f = 0; f < count(g); f++) {
    const ids = idsAt(g, f);
    for (let k = 0; k < 3; k++) {
      const a = ids[(k + 1) % 3],
        b = ids[(k + 2) % 3],
        key = a < b ? `${a}:${b}` : `${b}:${a}`;
      const prev = edges.get(key),
        i = 3 * f + k;
      if (prev === undefined) edges.set(key, i);
      else if (prev >= 0 && links[prev] === -1) {
        links[i] = prev;
        links[prev] = i;
      } else if (prev >= 0) {
        links[links[prev]] = -1;
        links[prev] = -1;
        edges.set(key, -1);
      }
    }
  }
  return links;
}
const vertexShader = `
 varying vec2 local;
 void main(){local=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const fragmentShader = `
 varying vec2 local;
 uniform float kind, radius, strength, wet, extent;
 void main(){
   vec2 q=local;
   q.y-=clamp(q.y,0.,extent);
   q/=radius;
   if(kind==0.) q.y*=1.32;
   if(kind==1.) q.y*=3.5;
   float n=sin(local.x*720.+sin(local.y*890.))*cos(local.y*510.);
   float d=length(q)*(1.+.105*n+.055*sin(local.y*1940.+local.x*971.));
   if(d>=1.)discard;
   float a=strength*(1.-smoothstep(kind==0.?0.08:0.52,1.,d));
   vec3 c=vec3(.12,.003,.004);
   if(kind==0.)c=mix(vec3(.034,.005,.028),vec3(.23,.027,.017),smoothstep(.2,.92,d));
   else if(kind==3.)c=vec3(.054,.004,.005)*(1.+.18*n);
   else c=mix(vec3(.036,.003,.002),c,wet)+wet*.125*exp(-90.*pow(abs(q.x+.29),2.))*(.65+.35*n);
   gl_FragColor=vec4(c,a);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }`;

// One draw per mark (including an entire trail). The source triangle indices
// are retained, so interpolation follows bones and morphs without atlas writes.
class Patch {
  constructor(system, at, kind, max) {
    this.at = at;
    this.kind = kind;
    this.max = max;
    this.system = system;
    const uniforms = Object.fromEntries(
      Object.entries({
        kind,
        radius: max,
        strength: 0.8,
        wet: 1,
        extent: 0,
      }).map(([k, value]) => [k, { value }]),
    );
    this.u = uniforms;
    const mat = new ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    mat.forceSinglePass = true;
    const geo = new BufferGeometry();
    this.obj = new Mesh(geo, mat);
    this.obj.frustumCulled = false;
    this.obj.renderOrder = 12 + kind;
    this.obj.raycast = () => {};
    this.indices = [];
    this.coords = [];
    this.addSection(at, position(at), 0);
    at.mesh.add(this.obj);
    system.patches.add(this);
  }
  addSection(at, end, len) {
    const { mesh, face, ids } = at,
      start = position(at),
      normal = triangle(mesh, ids).getNormal(V());
    const along = len
      ? end.clone().sub(start).normalize()
      : down.clone().projectOnPlane(normal).normalize();
    if (along.lengthSq() < 0.5)
      along.set(0, 0, 1).projectOnPlane(normal).normalize();
    const right = V().crossVectors(normal, along).normalize();
    const links = this.system.links(mesh),
      pending = [face],
      seen = new Set();
    const middle = start.clone().lerp(end, 0.5);
    while (pending.length && seen.size < this.system.patchBudget) {
      const f = pending.pop();
      if (seen.has(f)) continue;
      seen.add(f);
      const indices = idsAt(mesh.geometry, f),
        t = triangle(mesh, indices);
      if (
        t.getNormal(V()).dot(normal) < 0.45 ||
        t.closestPointToPoint(middle, V()).distanceTo(middle) >
          this.max * 1.6 + len * 0.5
      )
        continue;
      for (let i = 0; i < 3; i++) {
        const v = [t.a, t.b, t.c][i].sub(start);
        this.indices.push(indices[i]);
        this.coords.push(v.dot(right), v.dot(along));
        const link = links[3 * f + i];
        if (link >= 0) pending.push(Math.floor(link / 3));
      }
    }
    if (len) {
      for (let i = this.offset * 2 + 1; i < this.coords.length; i += 2)
        this.coords[i] *= 0.003 / len;
    }
    let g = this.obj.geometry;
    if (
      !g.attributes.position ||
      g.attributes.position.count < this.indices.length
    ) {
      g.dispose();
      g = this.obj.geometry = new BufferGeometry();
      const capacity =
        2 ** Math.ceil(Math.log2(Math.max(6, this.indices.length)));
      g.setAttribute("uv", new Float32BufferAttribute(capacity * 2, 2).setUsage(DynamicDrawUsage));
      g.setAttribute("position", new Float32BufferAttribute(capacity * 3, 3).setUsage(DynamicDrawUsage));
    }
    g.setDrawRange(0, this.indices.length);
    g.attributes.uv.array.set(this.coords);
    g.attributes.uv.needsUpdate = true;
    this.sync();
  }
  sync() {
    const p = this.obj.geometry.attributes.position,
      m = this.at.mesh,
      v = V();
    let changed = false;
    for (let i = 0; i < this.indices.length; i++) {
      this.system.posedVertex(m, this.indices[i], v);
      v.set(Math.fround(v.x), Math.fround(v.y), Math.fround(v.z));
      if (v.x !== p.getX(i) || v.y !== p.getY(i) || v.z !== p.getZ(i)) {
        p.setXYZ(i, v.x, v.y, v.z);
        changed = true;
      }
    }
    if (changed) p.needsUpdate = true;
  }
  dispose() {
    this.obj.removeFromParent();
    this.obj.geometry.dispose();
    this.obj.material.dispose();
    this.system.patches.delete(this);
  }
}

export class SurfaceInjurySystem {
  constructor({
    garments = [],
    floor,
    random = Math.random,
    config = {},
    enabled = false,
    reducedMotion = false,
  } = {}) {
    this.cfg = { ...tuning, ...config };
    if (!Number.isFinite(this.cfg.step) || this.cfg.step <= 0)
      this.cfg.step = tuning.step;
    this.standard = { ...this.cfg };
    this.lowQuality = false;
    this.patchBudget = 300;
    this.random = random;
    this.floor = floor;
    this.effects = new Group();
    floor?.scene.add(this.effects);
    this.dropGeo = new ConeGeometry(1, 1, 5);
    this.markGeo = new CircleGeometry(1, 9).rotateX(-Math.PI / 2);
    this.dropMat = new MeshStandardMaterial({ color: 0x6d1824, roughness: 0.26 });
    this.markMat = new MeshStandardMaterial({ color: 0x4a1b28, roughness: 0.83 });
    this.garments = garments;
    this.poseFrame = 0;
    this.posed = new WeakMap();
    this.cache = new WeakMap();
    this.patches = new Set();
    this.reset();
    this.enabled = enabled;
    this.reducedMotion = reducedMotion;
  }
  posedVertex(mesh, index, out) {
    let cache = this.vertices.get(mesh);
    if (!cache) this.vertices.set(mesh, cache = new Map());
    let entry = cache.get(index);
    if (!entry) cache.set(index, entry = { frame: -1, position: V() });
    if (entry.frame !== this.poseFrame) {
      mesh.getVertexPosition(index, entry.position);
      entry.frame = this.poseFrame;
    }
    return out.copy(entry.position);
  }
  setQuality(low) {
    if (low === this.lowQuality) return;
    this.lowQuality = low;
    this.patchBudget = low ? 140 : 300;
    this.cfg = low ? { ...this.standard, step: Math.max(this.standard.step, 1 / 24),
      maxBruises: Math.min(this.standard.maxBruises, 6), maxCuts: Math.min(this.standard.maxCuts, 1),
      maxStains: Math.min(this.standard.maxStains, 2) } : { ...this.standard };
    if (!low) return;
    while (this.bruises.length > this.cfg.maxBruises) this.bruises.shift().patch.dispose();
    while (this.cuts.length > this.cfg.maxCuts) {
      const cut = this.cuts.shift();
      cut.mark.dispose();
      cut.trail?.dispose();
    }
    while (this.stains.length > this.cfg.maxStains) this.stains.shift().patch.dispose();
    while (this.floorMarks.length > 8) this.floorMarks.shift().removeFromParent();
    while (this.drops.length > 1) this.drops.shift().mesh.removeFromParent();
  }
  links(mesh) {
    const g = mesh.geometry;
    if (!this.cache.has(g)) this.cache.set(g, adjacency(g));
    return this.cache.get(g);
  }
  reset() {
    for (const p of this.patches) p.dispose();
    this.bruises = [];
    this.cuts = [];
    this.stains = [];
    this.acc = 0;
    this.vertices = new WeakMap();
    this.effects.clear();
    this.drops = [];
    this.floorMarks = [];
  }
  dispose() {
    this.reset();
    this.effects.removeFromParent();
    this.dropGeo.dispose();
    this.markGeo.dispose();
    this.dropMat.dispose();
    this.markMat.dispose();
    this.posed = new WeakMap();
    this.cache = new WeakMap();
    this.garments = [];
    this.enabled = false;
  }
  setOptions({ enabled = this.enabled, reducedMotion = this.reducedMotion }) {
    this.enabled = enabled;
    this.reducedMotion = reducedMotion;
    for (const p of this.patches) p.obj.visible = enabled;
    for (const drop of this.drops) drop.mesh.visible = enabled && !reducedMotion;
    this.effects.visible = enabled;
  }
  hit({ object: m, faceIndex: f, point, power = 1 }) {
    if (
      !this.enabled ||
      !m?.geometry?.attributes.position ||
      !Number.isInteger(f) ||
      f < 0 ||
      f >= count(m.geometry) ||
      !point ||
      this.garments.includes(m)
    )
      return;
    this.poseFrame++;
    const at = anchor(m, f, point);
    if (!at) return;
    const c = this.cfg,
      near = (x) =>
        x.at.mesh === m && position(x.at).distanceTo(point) < c.merge;
    let b = this.bruises.find(near);
    if (!b) {
      if (this.bruises.length >= c.maxBruises)
        this.bruises.shift().patch.dispose();
      b = { at, hits: 0, patch: new Patch(this, at, 0, c.bruiseRadius * 1.47) };
      this.bruises.push(b);
    }
    const repeat = Math.min(4, b.hits++);
    b.patch.u.radius.value = c.bruiseRadius * (1 + 0.11 * repeat);
    b.patch.u.strength.value = Math.min(0.84, c.bruiseOpacity + 0.09 * repeat);
    const existing = this.cuts.find(near);
    if (existing) {
      existing.amount = Math.min(1.24, existing.amount + 0.08);
      existing.mark.u.strength.value = 0.76 * existing.amount;
      return;
    }
    if (power < 0.88 || this.cuts.length >= c.maxCuts || this.random() >= c.cutChance) return;
    const mark = new Patch(this, at, 1, 0.005);
    mark.u.radius.value = 0.0028;
    this.cuts.push({
      at,
      tip: at,
      mark,
      age: 0,
      amount: 1,
      delay: c.delayMin + this.random() * (c.delayMax - c.delayMin),
      phase: "fresh",
      distance: 0,
      drying: 0,
      trail: null,
    });
  }
  // World-space closest point, not a projection onto an assumed chest plane.
  garmentPose(m) {
    const g = m.geometry;
    let pose = this.posed.get(m);
    if (
      !pose ||
      pose.geometry !== g ||
      pose.vertices.length !== g.attributes.position.count
    ) {
      pose = {
        frame: -1,
        geometry: g,
        vertices: Array.from({ length: g.attributes.position.count }, V),
      };
      this.posed.set(m, pose);
    }
    if (pose.frame !== this.poseFrame) {
      pose.frame = this.poseFrame;
      for (let i = 0; i < pose.vertices.length; i++)
        m.getVertexPosition(i, pose.vertices[i]).applyMatrix4(m.matrixWorld);
    }
    return pose.vertices;
  }
  contact(point, from) {
    const c = this.cfg;
    const direction = from ? point.clone().sub(from) : null;
    const ray = direction ? new Ray(from, direction.clone().normalize()) : null;
    let best = direction ? direction.length() + 1e-8 : c.contact;
    if (ray && best <= 1e-8) return false;
    let found;
    for (const m of this.garments) {
      if (!m?.visible || !m.geometry?.attributes.position) continue;
      const vertices = this.garmentPose(m),
        index = m.geometry.index;
      const t = new Triangle(),
        q = V(),
        size = count(m.geometry) * 3;
      const { x, y, z } = point;
      for (let i = 0; i < size; i += 3) {
        const a = vertices[index ? index.getX(i) : i],
          b = vertices[index ? index.getX(i + 1) : i + 1],
          d = vertices[index ? index.getX(i + 2) : i + 2];
        if (
          y > Math.max(a.y, b.y, d.y) + best ||
          y < Math.min(a.y, b.y, d.y) - best ||
          x > Math.max(a.x, b.x, d.x) + best ||
          x < Math.min(a.x, b.x, d.x) - best ||
          z > Math.max(a.z, b.z, d.z) + best ||
          z < Math.min(a.z, b.z, d.z) - best
        )
          continue;
        t.set(a, b, d);
        if (t.getArea() < 1e-13) continue;
        if (ray && !ray.intersectTriangle(a, b, d, false, q)) continue;
        const gap = ray ? q.distanceTo(from) : t.closestPointToPoint(point, q).distanceTo(point);
        if (gap < best) {
          best = gap;
          found = anchor(m, i / 3, q);
        }
      }
    }
    if (!found) return false;
    const same = this.stains.find(
      (s) =>
        s.at.mesh === found.mesh &&
        position(s.at).distanceTo(position(found)) < c.fabricRadius,
    );
    if (same)
      same.patch.u.strength.value = Math.min(
        0.93,
        same.patch.u.strength.value + 0.13,
      );
    else if (this.stains.length < c.maxStains) {
      const patch = new Patch(this, found, 3, c.fabricRadius);
      patch.u.radius.value = c.fabricStart;
      patch.u.strength.value = 0.54;
      this.stains.push({ at: found, patch, age: 0 });
    }
    return true;
  }
  releaseDrop(cut) {
    if (!this.floor || this.reducedMotion || cut.transferred || cut.distance < 0.008 || this.drops.length >= (this.lowQuality ? 1 : 4)) return;
    const tip = cut.tip;
    const start = position(tip);
    const normal = triangle(tip.mesh, tip.ids).getNormal(V());
    // Leave a tiny gap from the skin so the detached streak reads separately.
    start.addScaledVector(normal, 0.002);
    if (start.y <= this.floor.y) return;
    const mesh = new Mesh(this.dropGeo, this.dropMat);
    mesh.position.copy(start);
    mesh.scale.set(0.00115, 0.004, 0.00115);
    this.effects.add(mesh);
    this.drops.push({ mesh, speed: 0.06 });
  }
  advanceDrops(dt) {
    if (this.reducedMotion) return;
    const { y, halfSize } = this.floor ?? {};
    this.drops = this.drops.filter(drop => {
      const { mesh } = drop;
      const next = mesh.position.clone();
      next.y = Math.max(y, next.y - drop.speed * dt - 4.905 * dt * dt);
      drop.speed += 9.81 * dt;
      if (this.garments.length && this.contact(next, mesh.position)) {
        mesh.removeFromParent();
        return false;
      }
      mesh.position.copy(next);
      mesh.scale.y = Math.min(0.017, 0.004 + drop.speed * 0.003);
      if (next.y > y) return true;
      mesh.removeFromParent();
      if (Math.abs(next.x) > halfSize || Math.abs(next.z) > halfSize) return false;
      if (this.floorMarks.length >= (this.lowQuality ? 8 : 24)) this.floorMarks.shift().removeFromParent();
      const mark = new Mesh(this.markGeo, this.markMat);
      mark.position.set(next.x, y + 0.0015, next.z);
      mark.rotation.y = this.random() * Math.PI;
      mark.scale.set(0.008, 1, 0.0055);
      this.effects.add(mark);
      this.floorMarks.push(mark);
      return false;
    });
  }
  flow(cut, dt) {
    const c = this.cfg,
      a = cut.tip,
      t = triangle(a.mesh, a.ids),
      p = position(a);
    const dir = down.clone().projectOnPlane(t.getNormal(V()));
    if (dir.lengthSq() < 0.025) return false;
    const stride = Math.min(
      c.speed * dt * (0.9 + 0.12 * Math.sin(cut.age * 4)),
      c.length * cut.amount - cut.distance,
    );
    if (stride <= 0) return false;
    const next = p.clone().addScaledVector(dir.normalize(), stride),
      bary = t.getBarycoord(next, V());
    if (!bary) return false;
    let fraction = 1,
      edge = -1;
    for (let i = 0; i < 3; i++)
      if (bary.getComponent(i) < 0) {
        const v = a.bary.getComponent(i),
          u = v / (v - bary.getComponent(i));
        if (u < fraction) {
          fraction = Math.max(0, u);
          edge = i;
        }
      }
    next.lerp(p, 1 - fraction);
    const dist = next.distanceTo(p);
    if (dist > 1e-8) {
      if (!cut.trail) {
        cut.trail = new Patch(this, a, 2, c.trailWidth);
        cut.trail.u.radius.value = c.trailWidth * 0.5;
      }
      cut.distance += dist;
      this.extend(cut, a, next, dist);
      if (this.garments.length && this.contact(next)) {
        cut.transferred = true;
        return false;
      }
    }
    if (edge < 0) {
      cut.tip = { ...a, bary };
      cut.lastEdge = -1;
      return true;
    }
    const link = this.links(a.mesh)[3 * a.face + edge];
    if (link < 0 || cut.lastEdge === 3 * a.face + edge) return false;
    cut.lastEdge = link;
    const tip = anchor(a.mesh, Math.floor(link / 3), next);
    if (
      !tip ||
      triangle(tip.mesh, tip.ids).getNormal(V()).dot(t.getNormal(V())) < 0.35
    )
      return false;
    cut.tip = tip;
    return true;
  }
  extend(cut, a, end, dist) {
    const patch = cut.trail;
    // Rebuild only the short moving end. Completed sections have a common
    // physical length encoded by normalising the longitudinal coordinate.
    const segment = cut.segment;
    if (!segment || segment.at.face !== a.face || segment.length > 0.003) {
      cut.segment = {
        at: a,
        length: 0,
        offset: segment ? patch.indices.length : 0,
      };
    }
    const s = cut.segment;
    s.length += dist;
    patch.indices.length = s.offset;
    patch.coords.length = s.offset * 2;
    patch.offset = s.offset;
    patch.addSection(s.at, end, s.length);
    patch.u.extent.value = 0.003;
  }
  update(seconds) {
    if (!this.enabled || !(seconds > 0) || !Number.isFinite(seconds) || (!this.patches.size && !this.drops.length)) return;
    this.poseFrame++;
    const c = this.cfg;
    this.acc += seconds;
    while (this.acc + 1e-10 >= c.step) {
      this.acc -= c.step;
      if (this.drops.length) this.advanceDrops(c.step);
      for (const s of this.stains) {
        if (s.age >= c.fabricSpread) continue;
        s.age = Math.min(c.fabricSpread, s.age + c.step);
        s.patch.u.radius.value =
          c.fabricStart +
          (c.fabricRadius - c.fabricStart) * Math.sqrt(s.age / c.fabricSpread);
      }
      for (const x of this.cuts) {
        if (x.phase === "dry") continue;
        x.age += c.step;
        x.mark.u.radius.value = Math.min(
          0.005,
          (0.0028 + 0.0012 * clamp(x.age / x.delay)) * x.amount,
        );
        if (x.phase === "drying") {
          x.drying += c.step;
          const wet = 1 - clamp(x.drying / c.dryTime);
          x.mark.u.wet.value = wet;
          if (x.trail) x.trail.u.wet.value = wet;
          if (!wet) x.phase = "dry";
        } else if (x.age < x.delay)
          x.phase = x.age < c.freshTime ? "fresh" : "pooling";
        else if (!this.reducedMotion && this.flow(x, c.step)) x.phase = "trickle";
        else {
          this.releaseDrop(x);
          x.phase = "drying";
        }
      }
    }
    for (const p of this.patches) {
      const m = p.at.mesh,
        version = m.geometry.attributes.position.version;
      if (
        m.isSkinnedMesh ||
        m.morphTargetInfluences?.length ||
        p.version !== version
      )
        p.sync();
      p.version = version;
    }
  }
}
