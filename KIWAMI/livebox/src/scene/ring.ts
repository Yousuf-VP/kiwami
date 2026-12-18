import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { apronTexture, bumpTexture, ringCanvasTexture } from "./textures";

export const RING = { platY: 1.2, rope: 2.7, canvas: 3.1 };

export function buildRing() {
  const g = new THREE.Group();
  const { platY, rope, canvas } = RING;

  // canvas surface
  const ct = ringCanvasTexture();
  const bump = bumpTexture("fabric");
  const top = new THREE.Mesh(
    new THREE.BoxGeometry(canvas * 2, 0.12, canvas * 2),
    [
      new THREE.MeshStandardMaterial({ color: 0x0a1428, roughness: 0.8 }),
      new THREE.MeshStandardMaterial({ color: 0x0a1428, roughness: 0.8 }),
      new THREE.MeshStandardMaterial({ map: ct, bumpMap: bump, bumpScale: 0.6, roughness: 0.72, metalness: 0.0, envMapIntensity: 0.3 }),
      new THREE.MeshStandardMaterial({ color: 0x0a1428 }),
      new THREE.MeshStandardMaterial({ color: 0x0a1428, roughness: 0.8 }),
      new THREE.MeshStandardMaterial({ color: 0x0a1428, roughness: 0.8 }),
    ]
  );
  top.position.y = platY - 0.06;
  top.receiveShadow = true;
  g.add(top);

  // platform body + apron with branding
  const apT = apronTexture();
  const apMat = new THREE.MeshStandardMaterial({ map: apT, roughness: 0.6, metalness: 0.15 });
  const apH = platY - 0.12;
  const side = (rotY: number, x: number, z: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(canvas * 2 - 0.1, apH), apMat);
    m.position.set(x, apH / 2 + 0.1, z);
    m.rotation.y = rotY;
    g.add(m);
  };
  side(0, 0, canvas - 0.05);
  side(Math.PI, 0, -canvas + 0.05);
  side(Math.PI / 2, canvas - 0.05, 0);
  side(-Math.PI / 2, -canvas + 0.05, 0);
  const core = new THREE.Mesh(new THREE.BoxGeometry(canvas * 2 - 0.2, apH, canvas * 2 - 0.2), new THREE.MeshStandardMaterial({ color: 0x04070d }));
  core.position.y = apH / 2 + 0.1;
  g.add(core);

  // steel base frame + trim
  const steel = new THREE.MeshStandardMaterial({ color: 0xaab4c4, metalness: 0.9, roughness: 0.28 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b2230, metalness: 0.7, roughness: 0.5 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(canvas * 2 + 0.25, 0.12, canvas * 2 + 0.25), dark);
  base.position.y = 0.06;
  g.add(base);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(canvas * 2 + 0.08, 0.05, canvas * 2 + 0.08), steel);
  trim.position.y = platY - 0.145;
  g.add(trim);
  // support legs (visible frame details)
  const legGeo = new THREE.BoxGeometry(0.16, apH, 0.16);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const l = new THREE.Mesh(legGeo, steel);
    l.position.set(sx * (canvas + 0.03), apH / 2 + 0.1, sz * (canvas + 0.03));
    g.add(l);
  }
  for (let i = -2; i <= 2; i++) {
    for (const s of [-1, 1]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.05, apH, 0.05), dark);
      rib.position.set(i * 1.2, apH / 2 + 0.1, s * (canvas + 0.03));
      const rib2 = rib.clone();
      rib2.position.set(s * (canvas + 0.03), apH / 2 + 0.1, i * 1.2);
      g.add(rib, rib2);
    }
  }

  // posts, pads, turnbuckles
  const padRed = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.55, bumpMap: bumpTexture("leather"), bumpScale: 0.4 });
  const padBlue = new THREE.MeshStandardMaterial({ color: 0x0e5fa8, roughness: 0.55, bumpMap: bumpTexture("leather"), bumpScale: 0.4 });
  const padWhite = new THREE.MeshStandardMaterial({ color: 0xe8edf5, roughness: 0.5 });
  const corners: [number, number, THREE.Material][] = [[-1, -1, padRed], [1, -1, padRed], [-1, 1, padBlue], [1, 1, padBlue]];
  for (const [sx, sz, mat] of corners) {
    const x = sx * rope;
    const z = sz * rope;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 1.55, 16), steel);
    post.position.set(x, platY + 0.775, z);
    post.castShadow = true;
    g.add(post);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.05, 20), steel);
    plate.position.set(x, platY + 0.03, z);
    g.add(plate);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), steel);
    cap.position.set(x, platY + 1.56, z);
    g.add(cap);
    // pad: wrap inward-facing corner padding
    const pad = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.82, 6, 14), mat);
    pad.position.set(x, platY + 0.88, z);
    pad.scale.set(1, 1, 1);
    pad.castShadow = true;
    g.add(pad);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.02, 8, 20), padWhite);
    band.rotation.x = Math.PI / 2;
    band.position.set(x, platY + 0.88 + 0.18, z);
    const band2 = band.clone();
    band2.position.y = platY + 0.88 - 0.2;
    g.add(band, band2);
    // turnbuckle pads on each rope height
    for (const h of [0.45, 0.8, 1.15]) {
      const tb = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 10), steel);
      tb.rotation.z = Math.PI / 2;
      tb.position.set(x - sx * 0.1, platY + h, z);
      const tb2 = tb.clone();
      tb2.rotation.set(Math.PI / 2, 0, 0);
      tb2.position.set(x, platY + h, z - sz * 0.1);
      g.add(tb, tb2);
    }
  }

  // ropes: merged by level (3 draw calls), slight sag for tension
  const levels = [0.45, 0.8, 1.15];
  const colors = [0xe8edf5, 0xdc2626, 0xe8edf5];
  const sides: [THREE.Vector3, THREE.Vector3][] = [
    [new THREE.Vector3(-rope, 0, -rope), new THREE.Vector3(rope, 0, -rope)],
    [new THREE.Vector3(rope, 0, -rope), new THREE.Vector3(rope, 0, rope)],
    [new THREE.Vector3(rope, 0, rope), new THREE.Vector3(-rope, 0, rope)],
    [new THREE.Vector3(-rope, 0, rope), new THREE.Vector3(-rope, 0, -rope)],
  ];
  const ropeBump = bumpTexture("fabric");
  levels.forEach((h, li) => {
    const geos: THREE.BufferGeometry[] = [];
    for (const [a, b] of sides) {
      const mid = a.clone().lerp(b, 0.5);
      mid.y = -0.035 - li * 0.004;
      const curve = new THREE.CatmullRomCurve3([a.clone().setY(h + platY), mid.clone().setY(h + platY - 0.035), b.clone().setY(h + platY)]);
      geos.push(new THREE.TubeGeometry(curve, 24, 0.03, 10, false));
    }
    const m = new THREE.Mesh(
      mergeGeometries(geos)!,
      new THREE.MeshStandardMaterial({ color: colors[li], roughness: 0.55, metalness: 0.05, bumpMap: ropeBump, bumpScale: 1.2 })
    );
    m.castShadow = true;
    g.add(m);
  });
  // rope ties (straps)
  const strapGeos: THREE.BufferGeometry[] = [];
  for (const [a, b] of sides) {
    for (const f of [0.33, 0.67]) {
      const p = a.clone().lerp(b, f);
      const dir = b.clone().sub(a).normalize();
      const geo = new THREE.BoxGeometry(0.05, 0.74, 0.07);
      const rotY = Math.atan2(dir.x, dir.z) + Math.PI / 2;
      geo.rotateY(rotY);
      geo.translate(p.x, platY + 0.8 - 0.03, p.z);
      strapGeos.push(geo);
    }
  }
  const straps = new THREE.Mesh(mergeGeometries(strapGeos)!, new THREE.MeshStandardMaterial({ color: 0x0b1a33, roughness: 0.6 }));
  g.add(straps);

  // entrance steps (left side) with rails
  const stepMat = new THREE.MeshStandardMaterial({ color: 0x151c2a, metalness: 0.6, roughness: 0.45 });
  const grip = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x0a5a66, roughness: 0.5 });
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.14, 1.2), stepMat);
    s.position.set(-canvas - 0.3 - (2 - i) * 0.55, 0.28 + i * 0.36, 0.9);
    g.add(s);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.02, 0.06), grip);
    strip.position.set(s.position.x, s.position.y + 0.08, s.position.z + 0.57);
    g.add(strip);
    const riser = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 1.2), stepMat);
    riser.position.set(s.position.x + 0.32, s.position.y - 0.12, s.position.z);
    g.add(riser);
  }
  for (const dz of [0.3, 1.5]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.2, 8), steel);
    rail.rotation.z = Math.PI / 2 - 0.5;
    rail.position.set(-canvas - 0.95, 1.1, dz);
    const post1 = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.9, 8), steel);
    post1.position.set(-canvas - 0.1, 0.9 + 0.2, dz);
    const post2 = post1.clone();
    post2.position.set(-canvas - 1.7, 0.7, dz);
    post2.scale.y = 0.8;
    g.add(rail, post1, post2);
  }
  return g;
}
