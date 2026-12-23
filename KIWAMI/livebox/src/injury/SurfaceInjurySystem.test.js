import test from "node:test";
import assert from "node:assert/strict";
import { Mesh, PlaneGeometry, Raycaster, Vector3, Texture } from "three";
import { SurfaceInjurySystem } from "./SurfaceInjurySystem.js";
function opponentInjuries(skin, options) {
  const system = new SurfaceInjurySystem(options);
  let paused = false;
  const visuals = p => system.setOptions({enabled: p.optIn && !p.clean, reducedMotion: p.reducedMotion});
  return {system, visuals, pause(value) {paused = value;}, newMatch(p) {paused = false; system.reset(); visuals(p);},
    acceptedPunch(hit) {if (!paused && hit && skin.includes(hit.object)) system.hit(hit);},
    update(dt) {if (!paused) system.update(dt);}, dispose() {system.dispose();}};
}

const preferences = { optIn: true, clean: false, reducedMotion: false };
function setup(z = 0.1) {
  const skin = new Mesh(new PlaneGeometry(0.25, 0.25, 7, 8));
  const cloth = new Mesh(new PlaneGeometry(0.18, 0.08, 4, 5));
  cloth.geometry.deleteAttribute("uv");
  cloth.position.set(0, -0.04, z);
  cloth.updateMatrixWorld();
  const game = opponentInjuries([skin], { garments: [cloth], random: () => 0 });
  game.newMatch(preferences);
  const hit = new Raycaster(
    new Vector3(0.012, 0.012, 1),
    new Vector3(0, 0, -1),
  ).intersectObject(skin)[0];
  game.acceptedPunch(hit);
  return { skin, cloth, game, s: game.system, hit, cut: game.system.cuts[0] };
}
test("pool is stationary before delay; a repeat does not restart it", () => {
  const { s, game, cut, hit } = setup();
  assert.equal(cut.phase, "fresh");
  assert.equal(cut.trail, null);
  game.update(0.6);
  game.acceptedPunch(hit);
  game.update(0.15);
  assert.equal(cut.phase, "pooling");
  assert.equal(cut.distance, 0);
  assert.equal(s.cuts.length, 1);
  assert.equal(s.bruises[0].hits, 2);
  game.update(0.15);
  assert.equal(cut.phase, "trickle");
  assert.ok(cut.distance > 0);
});
test("pause freezes both delay and motion and rejects hits", () => {
  const { game, cut, hit, s } = setup();
  game.pause(true);
  game.update(10);
  game.acceptedPunch(hit);
  assert.equal(cut.age, 0);
  assert.equal(s.bruises[0].hits, 1);
  game.pause(false);
  game.update(1);
  const x = cut.distance;
  game.pause(true);
  game.update(7);
  assert.equal(cut.distance, x);
  game.pause(false);
  game.update(0.5);
  assert.ok(cut.distance > x);
});
test("separated garment never stains; flow crosses connected edges and dries", () => {
  const { game, s, cut } = setup();
  game.update(36);
  assert.equal(s.stains.length, 0);
  assert.equal(cut.phase, "dry");
  assert.ok(cut.distance > 0.09);
});
test("only posed garment contact starts gradual capped growth without UVs", () => {
  const { game, s } = setup(0);
  game.update(1);
  assert.equal(s.stains.length, 0);
  while (!s.stains.length && s.cuts[0].age < 4) game.update(0.025);
  assert.equal(s.stains.length, 1);
  const r = s.stains[0].patch.u.radius;
  const start = r.value;
  game.update(1);
  assert.ok(r.value > start && r.value < s.cfg.fabricRadius);
  game.update(10);
  assert.equal(r.value, s.cfg.fabricRadius);
});
test("clean hides marks and prevents new injuries; opt-in required", () => {
  const { skin, game, s, hit } = setup();
  game.visuals({ ...preferences, clean: true });
  assert.ok(skin.children.every((m) => !m.visible));
  game.acceptedPunch(hit);
  assert.equal(s.bruises[0].hits, 1);
  game.newMatch({ ...preferences, optIn: false });
  game.acceptedPunch(hit);
  assert.equal(skin.children.length, 0);
});
test("reduced motion suppresses trail and contact", () => {
  const { s, game, cut } = setup(0);
  game.visuals({ ...preferences, reducedMotion: true });
  game.update(20);
  assert.equal(cut.distance, 0);
  assert.equal(cut.trail, null);
  assert.equal(s.stains.length, 0);
});
test("new match clears skin and garment, disposing owned materials", () => {
  const { skin, cloth, s, game } = setup(0);
  game.update(4);
  let disposed = 0;
  const n = s.patches.size;
  for (const p of s.patches)
    p.obj.material.addEventListener("dispose", () => disposed++);
  game.newMatch(preferences);
  assert.equal(disposed, n);
  assert.equal(s.cuts.length + s.stains.length + s.bruises.length, 0);
  assert.equal(skin.children.length + cloth.children.length, 0);
});
test("dry and empty updates do not dirty buffers or textures", () => {
  const { game, skin } = setup();
  const tex = (skin.material.map = new Texture());
  game.update(40);
  const versions = () => [
    tex.version,
    ...skin.children.flatMap((m) =>
      Object.values(m.geometry.attributes).map((a) => a.version),
    ),
  ];
  const old = versions();
  game.update(2);
  assert.deepEqual(versions(), old);
  game.newMatch(preferences);
  game.update(1);
  assert.deepEqual(versions(), [0]);
});

test("gravity stays vertical on a rotated mesh with no UVs", () => {
  const { skin, game, cut } = setup();
  skin.rotation.z = Math.PI / 2;
  skin.updateMatrixWorld();
  skin.geometry.deleteAttribute("uv");
  const point = (a) =>
    a.ids
      .reduce(
        (p, id, i) =>
          p.addScaledVector(
            skin.getVertexPosition(id, new Vector3()),
            a.bary.getComponent(i),
          ),
        new Vector3(),
      )
      .applyMatrix4(skin.matrixWorld);
  const start = point(cut.tip);
  game.update(3);
  const end = point(cut.tip);
  assert.ok(end.y < start.y - 0.01);
  assert.ok(Math.abs(end.x - start.x) < 1e-6);
});
test("a split edge stops flow rather than jumping to an unrelated triangle", () => {
  const skin = new Mesh(new PlaneGeometry(0.1, 0.1, 1, 2).toNonIndexed());
  const game = opponentInjuries([skin], { random: () => 0 });
  game.newMatch(preferences);
  const hit = new Raycaster(
    new Vector3(0.01, 0.005, 1),
    new Vector3(0, 0, -1),
  ).intersectObject(skin)[0];
  game.acceptedPunch(hit);
  game.update(6);
  const cut = game.system.cuts[0];
  assert.ok(cut.distance <= 0.00501 && cut.distance > 0);
  assert.equal(cut.tip.face, hit.faceIndex);
  assert.equal(cut.phase, "drying");
});
test("contact uses the current garment transform", () => {
  const { game, s, cloth } = setup();
  game.update(3);
  assert.equal(s.stains.length, 0);
  cloth.position.z = 0;
  cloth.updateMatrixWorld();
  game.update(0.1);
  assert.equal(s.stains.length, 1);
});

test("a delayed trail sheds a narrow falling drop and marks only the ring canvas", () => {
  const floor = new Mesh();
  const skin = new Mesh(new PlaneGeometry(0.3, 0.3, 8, 8));
  skin.position.y = 1.5;
  skin.updateMatrixWorld();
  const hit = new Raycaster(new Vector3(0.012, 1.52, 1), new Vector3(0, 0, -1)).intersectObject(skin)[0];
  const system = new SurfaceInjurySystem({ enabled: true, random: () => 0,
    config: { length: 0.04, speed: 0.025 }, floor: { scene: floor, y: 0, halfSize: 2 } });
  system.hit(hit);
  system.update(0.7);
  assert.equal(system.drops.length, 0);
  assert.equal(system.floorMarks.length, 0);
  for (let i = 0; i < 130 && !system.drops.length; i++) system.update(0.025);
  assert.equal(system.drops.length, 1);
  const drop = system.drops[0];
  const height = drop.mesh.position.y;
  system.update(0.1);
  assert.ok(drop.mesh.position.y < height);
  assert.ok(drop.mesh.scale.y > drop.mesh.scale.x * 4);
  system.update(0.6);
  assert.equal(system.drops.length, 0);
  assert.equal(system.floorMarks.length, 1);
  assert.ok(system.floorMarks[0].position.y < 0.002);
  system.reset();
  assert.equal(system.effects.children.length, 0);
  system.dispose();
});

test("low graphics trims existing marks but still allows delayed bleeding", () => {
  const skin = new Mesh(new PlaneGeometry(1, 1, 20, 20));
  const system = new SurfaceInjurySystem({ enabled: true, random: () => 0 });
  const ray = new Raycaster(new Vector3(), new Vector3(0, 0, -1));
  for (let i = 0; i < 10; i++) {
    ray.ray.origin.set(-0.4 + i * 0.07, 0.03, 1);
    system.hit(ray.intersectObject(skin)[0]);
  }
  assert.equal(system.bruises.length, 10);
  assert.equal(system.cuts.length, 3);
  system.setQuality(true);
  assert.equal(system.bruises.length, 6);
  assert.equal(system.cuts.length, 1);
  system.update(1);
  assert.ok(system.cuts[0].distance > 0);
  system.dispose();
});
