import * as THREE from 'three';

const clamp = THREE.MathUtils.clamp;
const GRAVITY = new THREE.Vector3(0, -1, 0);

function surface(size, fill, image, colorSpace = THREE.NoColorSpace) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, size, size);
  if (image) ctx.drawImage(image, 0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = colorSpace;
  return { ctx, texture, dirty: false };
}

/** Project world gravity onto a surface and convert its tangent motion into UV units. */
export function gravityInUV(dp1, dp2, duv1, duv2) {
  const a = dp1.lengthSq(), b = dp1.dot(dp2), c = dp2.lengthSq();
  const determinant = a * c - b * b;
  if (determinant <= 1e-10 * a * c || !determinant) return new THREE.Vector2();
  const x = dp1.dot(GRAVITY), y = dp2.dot(GRAVITY);
  return duv1.clone().multiplyScalar((c * x - b * y) / determinant)
    .addScaledVector(duv2, (a * y - b * x) / determinant);
}

function radial(ctx, x, y, radius, stops, opacity = 1) {
  ctx.globalAlpha = opacity;
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  for (const [at, color] of stops) gradient.addColorStop(at, color);
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  ctx.globalAlpha = 1;
}

function stroke(ctx, points, width, color, offset = 0) {
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y + offset) : ctx.moveTo(x, y + offset));
  ctx.lineWidth = width;
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.stroke();
}

/** Owns one skin material and bounded particle pools. Supply a world-aligned effects parent. */
export class BoxerInjurySystem {
  constructor({ mesh, scene, size = 1024, skinColor = '#c78d6e', baseImage,
    floorY = 0, wrapU = false, flipY = true, brushScale = 1, bumpScale = 0.022,
    zones = [], flowAtUV, maxDrops = 96, maxDecals = 128 }) {
    this.mesh = mesh;
    this.size = size;
    this.floorY = floorY;
    this.wrapU = wrapU;
    this.flipY = flipY;
    this.brushScale = brushScale;
    this.zones = zones.map(zone => ({ ...zone, damage: 0 }));
    this.flowAtUV = flowAtUV;
    this.uv = mesh.geometry.getAttribute('uv');
    if (!this.uv || Array.isArray(mesh.material) || !mesh.material?.isMeshStandardMaterial) {
      throw new Error('BoxerInjurySystem needs UVs and one standard or physical skin material.');
    }
    this.original = mesh.material;
    this.color = surface(size, skinColor, baseImage, THREE.SRGBColorSpace);
    this.rough = surface(size, '#8c8c8c');
    this.bump = surface(size, '#808080');
    for (const map of [this.color, this.rough, this.bump]) {
      map.texture.flipY = flipY;
      if (wrapU) map.texture.wrapS = THREE.RepeatWrapping;
    }
    this.material = this.original.clone();
    Object.assign(this.material, { map: this.color.texture, roughnessMap: this.rough.texture,
      bumpMap: this.bump.texture, normalMap: null, bumpScale, roughness: 1, metalness: 0 });
    // A textured GLTF skin may also use a material tint.
    if (!baseImage) this.material.color.set(0xffffff);
    mesh.material = this.material;
    this.damage = new Map();
    this.drips = [];
    this.drops = [];
    this.decalCursor = 0;
    this.effects = new THREE.Group();
    scene.add(this.effects);
    this.splat = this.pool(new THREE.SphereGeometry(1, 6, 4), maxDrops, '#670f20', 0.23);
    const disk = new THREE.CircleGeometry(1, 9);
    disk.rotateX(-Math.PI / 2);
    this.decals = this.pool(disk, maxDecals, '#531628', 0.75);
    this.pose = new THREE.Object3D();
  }

  pool(geometry, capacity, color, roughness) {
    const pool = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ color, roughness }), capacity);
    pool.count = 0;
    pool.frustumCulled = false;
    pool.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.effects.add(pool);
    return pool;
  }

  /** Use Three.js's interpolated intersection UV, plus the deformed triangle for gravity. */
  applyRaycastHit(hit, force, hitType = 'blunt') {
    if (hit.object !== this.mesh || !hit.uv) return false;
    const face = hit.face;
    const sample = face ? [face.a, face.b, face.c] : null;
    return this.applyImpact(hit.uv, force, hitType, { point: hit.point, sample });
  }

  triangleFlow(indices) {
    const points = indices.map(i => this.mesh.localToWorld(this.mesh.getVertexPosition(i, new THREE.Vector3())));
    const uvs = indices.map(i => new THREE.Vector2().fromBufferAttribute(this.uv, i));
    return gravityInUV(points[1].sub(points[0]), points[2].sub(points[0]),
      uvs[1].sub(uvs[0]), uvs[2].sub(uvs[0]));
  }

  // Paint the matching edge of a continuous cylindrical UV seam when needed.
  paintAt(u, v, extent, paint) {
    const x = u * this.size, y = (this.flipY ? 1 - v : v) * this.size;
    paint(x, y);
    if (this.wrapU && x < extent) paint(x + this.size, y);
    if (this.wrapU && x > this.size - extent) paint(x - this.size, y);
  }

  /** UVs in [0,1], force normalized to [0,1]. Optional world point enables droplets. */
  applyImpact(uvCoords, force, hitType = 'blunt', { point, sample } = {}) {
    if (!uvCoords || ![uvCoords.x, uvCoords.y, force].every(Number.isFinite) || force <= 0) return false;
    force = clamp(force, 0, 1);
    const uv = new THREE.Vector2(clamp(uvCoords.x, 0, 1), clamp(uvCoords.y, 0, 1));
    if (this.wrapU && uv.x === 1) uv.x = 0;
    const distance = (u, v) => {
      const dx = Math.abs(uv.x - u);
      return Math.hypot(this.wrapU ? Math.min(dx, 1 - dx) : dx, uv.y - v);
    };
    let bin = [...this.damage.values()].find(cell => distance(cell.x, cell.y) < 0.033 * this.brushScale);
    if (!bin) {
      bin = { x: uv.x, y: uv.y, severity: 0 };
      this.damage.set(bin, bin);
    }
    const severity = bin.severity = Math.min(1, bin.severity + force * 0.32);
    const radius = this.size * this.brushScale * (0.018 + 0.019 * force + 0.018 * severity);
    const cut = hitType === 'sharp' && force >= 0.65;
    const slant = Math.random() - 0.5;
    this.paintAt(uv.x, uv.y, radius * 1.5, (x, y) => {
      radial(this.color.ctx, x, y, radius, [[0, '#652035'], [0.55, '#913444'], [1, '#91344400']], 0.49 + 0.43 * severity);
      radial(this.color.ctx, x - radius * 0.12, y, radius * 0.74,
        [[0, '#352343'], [0.55, '#513354b0'], [1, '#51335400']], 0.18 + 0.76 * severity);
      radial(this.rough.ctx, x, y, radius, [[0, '#383838'], [0.42, '#404040'], [1, '#40404000']]);
      if (!cut) return;
      const points = [[-0.67, 0.13], [-0.3, -0.08], [0, 0], [0.22, -0.17], [0.62, -0.06]]
        .map(([a, b]) => [x + a * radius, y + (b + a * slant) * radius]);
      stroke(this.color.ctx, points, radius * 0.18, '#a73d49', radius * 0.065);
      stroke(this.color.ctx, points, radius * 0.13, '#490b1c');
      stroke(this.bump.ctx, points, radius * 0.19, '#a2a2a2');
      stroke(this.bump.ctx, points, radius * 0.10, '#353535');
      stroke(this.rough.ctx, points, radius * 0.14, '#303030');
    });
    this.color.dirty = this.rough.dirty = true;
    if (cut) {
      this.bump.dirty = true;
      if ((sample || this.flowAtUV) && this.drips.length < 32) {
        this.drips.push({ uv, sample, age: 0, life: 2.8 + force * 2, width: radius * 0.12 });
      }
    }
    for (const zone of this.zones) {
      const d = distance(zone.u, zone.v);
      if (d >= zone.radius) continue;
      const index = this.mesh.morphTargetDictionary?.[zone.name];
      zone.damage = clamp(zone.damage + force * 0.36 * (1 - d / zone.radius), 0, 1);
      if (index !== undefined) this.mesh.morphTargetInfluences[index] = zone.damage;
    }
    if (point && force >= 0.78) this.emit(point, force);
    return true;
  }

  emit(point, force) {
    for (let i = 0; i < Math.ceil(force * 16) && this.drops.length < this.splat.instanceMatrix.count; i++) {
      this.drops.push({ position: point.clone(), velocity: new THREE.Vector3(
        (Math.random() - 0.5) * 2.6, Math.random() * 1.7 + 0.15, (Math.random() - 0.5) * 2.6),
      radius: 0.008 + Math.random() * 0.014 });
    }
  }

  stampFloor(position, radius) {
    const capacity = this.decals.instanceMatrix.count;
    this.pose.position.set(position.x, this.floorY + 0.001 + (this.decalCursor % 8) * 0.00012, position.z);
    this.pose.rotation.set(0, this.decalCursor * 2.4, 0);
    this.pose.scale.set(radius * 2.2, 1, radius * 1.45);
    this.pose.updateMatrix();
    this.decals.setMatrixAt(this.decalCursor, this.pose.matrix);
    this.decalCursor = (this.decalCursor + 1) % capacity;
    this.decals.count = Math.min(capacity, this.decals.count + 1);
    this.decals.instanceMatrix.needsUpdate = true;
  }

  update(deltaTime) {
    const dt = Number.isFinite(deltaTime) ? clamp(deltaTime, 0, 0.05) : 0;
    if (dt > 0) {
      this.drips = this.drips.filter(drip => {
        drip.age += dt;
        const wet = 1 - drip.age / drip.life;
        if (wet <= 0) return false;
        const direction = this.flowAtUV ? this.flowAtUV(drip.uv, this.mesh) : this.triangleFlow(drip.sample);
        if (!direction || direction.lengthSq() < 1e-10) return false;
        const next = drip.uv.clone().addScaledVector(direction.clone().clampLength(0, 0.5), dt * 0.24 * wet);
        if ((!this.wrapU && (next.x < 0 || next.x > 1)) || next.y < 0 || next.y > 1) return false;
        const width = Math.max(0.7, drip.width * wet);
        const dryChannel = Math.round(55 + (1 - wet) * 60);
        this.paintAt(drip.uv.x, drip.uv.y, width + Math.abs(next.x - drip.uv.x) * this.size, (x, y) => {
          const path = [[x, y], [x + (next.x - drip.uv.x) * this.size, y + (next.y - drip.uv.y) * this.size * (this.flipY ? -1 : 1)]];
          stroke(this.color.ctx, path, width, wet > 0.45 ? '#650e22' : '#542634');
          stroke(this.rough.ctx, path, width, `rgb(${dryChannel},${dryChannel},${dryChannel})`);
        });
        if (this.wrapU) next.x = THREE.MathUtils.euclideanModulo(next.x, 1);
        drip.uv = next;
        this.color.dirty = this.rough.dirty = true;
        return true;
      });
      if (this.drops.length) {
        this.drops = this.drops.filter(drop => {
          drop.position.addScaledVector(drop.velocity, dt).addScaledVector(GRAVITY, 4.9 * dt * dt);
          drop.velocity.addScaledVector(GRAVITY, 9.8 * dt);
          if (drop.position.y > this.floorY) return true;
          this.stampFloor(drop.position, drop.radius);
          return false;
        });
        this.pose.rotation.set(0, 0, 0);
        this.drops.forEach(({ position, radius }, i) => {
          this.pose.position.copy(position);
          this.pose.scale.set(radius, radius * 1.5, radius);
          this.pose.updateMatrix();
          this.splat.setMatrixAt(i, this.pose.matrix);
        });
        this.splat.count = this.drops.length;
        if (this.drops.length) this.splat.instanceMatrix.needsUpdate = true;
      }
    }
    for (const map of [this.color, this.rough, this.bump]) {
      if (map.dirty) { map.texture.needsUpdate = true; map.dirty = false; }
    }
  }

  dispose() {
    if (this.mesh.material === this.material) this.mesh.material = this.original;
    for (const { texture } of [this.color, this.rough, this.bump]) texture.dispose();
    this.material.dispose();
    this.effects.removeFromParent();
    for (const pool of [this.splat, this.decals]) {
      pool.dispose();
      pool.geometry.dispose();
      pool.material.dispose();
    }
  }
}
