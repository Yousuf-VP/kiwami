import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createServer } from 'vite';

// Exercise the shipped skinned mesh and UV atlas without requiring a WebGL context.
test('Livebox skin keeps its GLTF orientation, swells, drops blood on the ring, and resets', async () => {
  const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, ws: false } });
  try {
    const { OpponentInjuries } = await server.ssrLoadModule('/src/scene/opponentInjuries.ts');
    globalThis.self = globalThis;
    globalThis.createImageBitmap = async () => ({ width: 1024, height: 1024 });
    globalThis.ProgressEvent ??= class { constructor(_type, props) { Object.assign(this, props); } };
    const bytes = await readFile(new URL('../../public/Models/boxer-red.glb', import.meta.url));
    const { scene: fighter } = await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
    const scene = new THREE.Scene();
    fighter.position.set(0.2, 1.2, -0.4);
    scene.add(fighter);
    let skin;
    fighter.traverse(object => { if (object.material?.name === 'Skin') skin = object; });
    assert.ok(skin?.isSkinnedMesh);
    const original = skin.material;
    const strokes = [];
    const ctx = {
      fillRect() {}, drawImage() {}, moveTo(x, y) { strokes.push([x, y]); }, lineTo() {},
      beginPath() {}, stroke() {}, createRadialGradient: () => ({ addColorStop() {} }),
    };
    globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
    const actor = new OpponentInjuries(skin, scene, true);
    actor.hit(0.9, 'L', false);
    actor.update(1 / 60);
    assert.equal(skin.material.map.flipY, false);
    assert.ok(strokes[0][1] > 400 && strokes[0][1] < 550);
    assert.ok(skin.morphTargetInfluences[skin.morphTargetDictionary.swollenLeftEye] > 0);
    const [drops, decals] = scene.children[1].children;
    assert.ok(drops.count > 0);
    for (let i = 0; i < 240; i++) actor.update(1 / 60);
    assert.equal(drops.count, 0);
    assert.ok(decals.count > 0);
    actor.reset();
    assert.equal(skin.material, original);
    assert.ok(skin.morphTargetInfluences.every(value => value === 0));
    assert.equal(scene.children.length, 1);
    actor.hit(0.9, 'R', true);
    actor.update(1 / 60);
    assert.equal(scene.children[1].children[0].count, 0);
    actor.reset();
  } finally {
    await server.close();
  }
});
