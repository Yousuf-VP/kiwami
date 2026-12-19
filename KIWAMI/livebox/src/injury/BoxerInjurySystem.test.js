import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BoxerInjurySystem, gravityInUV } from './BoxerInjurySystem.js';

function fixture() {
  const strokes = [];
  const context = {
    fillRect() {}, createRadialGradient: () => ({ addColorStop() {} }),
    beginPath() {}, moveTo() {}, lineTo() {}, stroke() { strokes.push(this.strokeStyle); },
  };
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  const scene = new THREE.Scene();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshStandardMaterial());
  mesh.position.y = 1;
  scene.add(mesh);
  mesh.morphTargetDictionary = { bustedLip: 0 };
  mesh.morphTargetInfluences = [0];
  const system = new BoxerInjurySystem({ mesh, scene, size: 128,
    zones: [{ name: 'bustedLip', u: 0.5, v: 0.5, radius: 0.1 }] });
  scene.updateMatrixWorld(true);
  const hit = new THREE.Raycaster(new THREE.Vector3(0, 1, 2), new THREE.Vector3(0, 0, -1))
    .intersectObject(mesh)[0];
  return { mesh, scene, system, hit, strokes };
}

test('world gravity respects a rotated UV basis and a horizontal surface', () => {
  const u = new THREE.Vector2(1, 0), v = new THREE.Vector2(0, 1);
  assert.deepEqual(gravityInUV(new THREE.Vector3(0, -1, 0), new THREE.Vector3(1, 0, 0), u, v).toArray(), [1, 0]);
  assert.equal(gravityInUV(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), u, v).length(), 0);
});

test('hits batch uploads; cuts drip, land, dry, and stop uploading', () => {
  const { mesh, scene, system, hit, strokes } = fixture();
  const original = system.original;
  const versions = () => [system.color, system.rough, system.bump].map(map => map.texture.version);
  const initial = versions();
  system.update(1 / 60);
  assert.deepEqual(versions(), initial);
  assert.equal(system.applyRaycastHit(hit, 0.64, 'sharp'), true);
  assert.equal(system.drips.length, 0);
  assert.equal(strokes.length, 0);
  const swelling = mesh.morphTargetInfluences[0];
  system.applyRaycastHit(hit, 0.9, 'sharp');
  assert.equal(system.damage.size, 1);
  assert.ok(mesh.morphTargetInfluences[0] > swelling);
  assert.deepEqual(versions(), initial);
  system.update(1 / 60);
  assert.deepEqual(versions(), initial.map(n => n + 1));
  assert.ok(system.drips[0].uv.y < hit.uv.y);
  assert.ok(system.splat.count > 0);
  for (let i = 0; i < 360; i++) system.update(1 / 60);
  assert.equal(system.drips.length, 0);
  assert.equal(system.splat.count, 0);
  assert.ok(system.decals.count > 0);
  const dry = versions();
  system.update(1 / 60);
  assert.deepEqual(versions(), dry);
  system.dispose();
  assert.equal(mesh.material, original);
  assert.equal(scene.children.length, 1);
});
