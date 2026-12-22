import * as THREE from "three";

const N = 360;

/** Pooled spark / confetti particles rendered as one Points draw call. */
export class Particles {
  points: THREE.Points;
  private pos = new Float32Array(N * 3);
  private col = new Float32Array(N * 3);
  private vel = new Float32Array(N * 3);
  private life = new Float32Array(N);
  private max = new Float32Array(N);
  private base = new Float32Array(N * 3);
  private grav = new Float32Array(N);
  private head = 0;
  private active = new Set<number>();
  limit = N;
  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.06, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
    this.points.frustumCulled = false;
    for (let i = 0; i < N; i++) this.pos[i * 3 + 1] = -100;
  }
  burst(p: THREE.Vector3, count: number, color: number, speed: number, gravity = 3, life = 0.7, spread = 1) {
    const c = new THREE.Color(color);
    const n = Math.min(count, this.limit);
    for (let k = 0; k < n; k++) {
      const i = this.head;
      this.head = (this.head + 1) % this.limit;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      const s = speed * (0.3 + Math.random() * 0.7);
      this.pos[i * 3] = p.x;
      this.pos[i * 3 + 1] = p.y;
      this.pos[i * 3 + 2] = p.z;
      this.vel[i * 3] = Math.sin(ph) * Math.cos(th) * s * spread;
      this.vel[i * 3 + 1] = Math.abs(Math.cos(ph)) * s + speed * 0.2;
      this.vel[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * s * spread;
      if (this.life[i] <= 0) this.active.add(i);
      this.life[i] = this.max[i] = life * (0.6 + Math.random() * 0.6);
      this.base[i * 3] = c.r;
      this.base[i * 3 + 1] = c.g;
      this.base[i * 3 + 2] = c.b;
      this.grav[i] = gravity;
    }
  }
  update(dt: number) {
    if (this.active.size === 0) return;
    for (const i of this.active) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.life[i] = 0;
        this.col[i * 3] = this.col[i * 3 + 1] = this.col[i * 3 + 2] = 0;
        this.active.delete(i);
        continue;
      }
      this.vel[i * 3 + 1] -= this.grav[i] * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const f = this.life[i] / this.max[i];
      this.col[i * 3] = this.base[i * 3] * f;
      this.col[i * 3 + 1] = this.base[i * 3 + 1] * f;
      this.col[i * 3 + 2] = this.base[i * 3 + 2] * f;
    }
    (this.points.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.points.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }
}

/** Glowing target markers shown on the opponent when an opening appears. */
export class TargetMarkers {
  group = new THREE.Group();
  l: THREE.Group;
  r: THREE.Group;
  constructor() {
    const mk = (color: number) => {
      const g = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.125, 40), mat);
      const ring2 = new THREE.Mesh(new THREE.RingGeometry(0.045, 0.058, 32), mat);
      const dot = new THREE.Mesh(new THREE.CircleGeometry(0.02, 16), mat);
      g.add(ring, ring2, dot);
      g.renderOrder = 20;
      g.children.forEach((c) => (c.renderOrder = 20));
      g.visible = false;
      return g;
    };
    this.l = mk(0x22d3ee);
    this.r = mk(0xfb923c);
    this.group.add(this.l, this.r);
  }
  update(time: number, target: "L" | "R" | null, head: THREE.Vector3, camera: THREE.Camera) {
    for (const [g, side] of [[this.l, "L"], [this.r, "R"]] as [THREE.Group, string][]) {
      g.visible = target === side;
      if (!g.visible) continue;
      // "L" is the player's left hand => target on the player's left side of the opponent (-x)
      // Put the active target on the opponent's midsection so the player
      // can clearly aim body shots instead of being forced to target the head.
      g.position.set(head.x + (side === "L" ? -0.1 : 0.1), head.y - 0.48, head.z + 0.1);
      g.quaternion.copy(camera.quaternion);
      const s = 1 + Math.sin(time * 12) * 0.12;
      g.scale.setScalar(s);
      g.children[0].rotation.z = time * 2;
    }
  }
}
