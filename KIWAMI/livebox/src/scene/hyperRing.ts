import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { paint, surfaces, soft } from "./ringMaterials";
export const ringSize = { platform: 7.32, ropes: 6.1, height: 1.05 };
type P = [number, number, number];
const V = (p: P) => new T.Vector3(...p);
function builder() {
  const root = new T.Group();
  function mesh(parent: T.Object3D, g: T.BufferGeometry, m: T.Material, p: P) {
    const o = new T.Mesh(g, m); o.position.set(...p); parent.add(o); return o;
  }
  function group(parent: T.Object3D = root, y = 0, p: P = [0, 0, 0]) {
    const o = new T.Group(); parent.add(o); o.rotation.y = y; o.position.set(...p); return o;
  }
  function box(parent: T.Object3D, m: T.Material, p: P, w: number, h: number, d: number, r = 0) {
    return mesh(parent, r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d), m, p);
  }
  function rod(parent: T.Object3D, m: T.Material, a: P, b: P, r: number, n = 16) {
    const v = V(b).sub(V(a));
    const o = mesh(parent, new T.CylinderGeometry(r, r, v.length(), n), m, V(a).lerp(V(b), .5).toArray() as P);
    o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize()); return o;
  }
  function batch() {
    root.updateMatrixWorld();
    const buckets = new Map<T.Material, T.BufferGeometry[]>();
    root.traverse(o => {
      if (!(o instanceof T.Mesh)) return;
      const material = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!material) return;
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      g.applyMatrix4(o.matrixWorld);
      const list = buckets.get(material) ?? [];
      list.push(g); buckets.set(material, list);
    });
    root.clear();
    buckets.forEach((arr, material) => {
      const merged = mergeGeometries(arr);
      if (!merged) return;
      const o = mesh(root, merged, material, [0, 0, 0]);
      o.castShadow = !material.transparent; o.receiveShadow = true;
      arr.forEach(g => g.dispose());
    });
    return root;
  }
  return { root, mesh, box, rod, batch, group };
}
export function buildHyperRing() {
  const { root, box, group, mesh, rod, batch } = builder();
  const { steel, dark, chrome, black, vinyl, canvas, apron, rope, mat } = surfaces();
  const half = ringSize.platform / 2, R = ringSize.ropes / 2, F = -ringSize.height;
  const red = 0xd30c21, blue = 0x1049bd, white = 0xe8e9ef;
  const wrap = vinyl(0x151820), tape = vinyl(white);
  const ropes = [rope(blue), rope(white), rope(white), rope(red)];
  const shade = new T.MeshBasicMaterial({ map: paint(128, 128, c => soft(c, 64, 64, 64, "#000000dd")), transparent: true, depthWrite: false });
  function ao(g: T.Object3D, p: P, w: number, d: number) { mesh(g, new T.PlaneGeometry(w, d), shade, p).rotation.x = -Math.PI / 2; }
  function bolt(g: T.Object3D, x: number, y: number, z: number, r = .017) {
    rod(g, dark, [x, y, z], [x, y, z + .006], r * 1.4);
    rod(g, chrome, [x, y, z + .006], [x, y, z + .018], r, 6);
  }
  box(root, black, [0, -.108, 0], half * 2, .18, half * 2, .018);
  mesh(root, new T.PlaneGeometry(2 * half, 2 * half, 96, 96), canvas, [0, 0, 0]).rotation.x = -Math.PI / 2;
  for (let x = -3; x <= 3; x++) box(root, dark, [x, -.25, 0], .1, .22, 7.2);
  const weld = mat({ color: 0x838891, metalness: .87, roughness: .47 });
  const label = (colored: boolean) => new T.MeshBasicMaterial({
    map: paint(256, 1024, c => {
      c.fillStyle = colored ? "#fff" : "#161822"; c.font = 'italic 900 155px "Barlow Condensed"'; c.textAlign = "center";
      "LIVEBOX".split("").forEach((l, i) => c.fillText(l, 125, 196 + i * 116));
    }), transparent: true, depthWrite: false
  });
  const labels = [label(false), label(true)];
  for (let i = 0; i < 4; i++) {
    const side = group(root, i * Math.PI / 2), s = group(side, 0, [0, 0, half]);
    box(s, dark, [0, -.33, -.13], 7.25, .46, .18, .01);
    box(s, steel, [0, -.807, -.072], 7.3, .073, .09, .005);
    for (const x of [-3.47, -1.73, 0, 1.73, 3.47]) {
      box(s, dark, [x, -.7, -.19], .15, .66, .15, .008);
      box(s, steel, [x, F + .023, -.19], .25, .045, .25, .006);
      ao(s, [x, F + .002, -.19], 1, .85);
      for (const j of [-1, 1]) if (Math.abs(x + j * .51) < half) rod(s, dark, [x, -.96, -.2], [x + j * .51, -.45, -.2], .04, 8);
      box(s, steel, [x, -.925, -.108], .122, .085, .016, .005); bolt(s, x, -.925, -.097, .023);
      box(s, dark, [x, -.803, -.021], .195, .126, .017, .005);
      for (const j of [-1, 1]) bolt(s, x + j * .061, -.808, -.012);
    }
    const cloth = new T.PlaneGeometry(half * 2, .757, 260, 24), pos = cloth.attributes.position;
    for (let j = 0; j < pos.count; j++) {
      const x = pos.getX(j), v = pos.getY(j);
      pos.setZ(j, .007 * Math.sin(x * 17 + v * 3) + .004 * Math.cos(x * 39 - v * 4) + .003 * Math.sin(x * 62 + v * 13) + .015 * Math.cos(v * 4));
      pos.setY(j, v + .005 * Math.sin(x * 12));
    }
    cloth.computeVertexNormals(); mesh(s, cloth, apron, [0, -.4, .006]);
    rod(s, wrap, [-half, -.02, 0], [half, -.02, 0], .027);
    rod(s, black, [-half, -.777, 0], [half, -.777, 0], .013);
    for (let j = -8; j <= 8; j++) bolt(s, j * .428, -.754, .019, .009);
    const corner = group(side, -Math.PI / 4, [-3.43, 0, 3.43]), color = [red, white, blue, white][i], pad = vinyl(color);
    rod(corner, dark, [0, F, 0], [0, 1.53, 0], .102, 48);
    rod(corner, steel, [0, .008, 0], [0, .12, 0], .122, 48);
    box(corner, dark, [0, .013, 0], .315, .026, .315, .016);
    for (const x of [-.117, .117]) for (const z of [-.117, .117]) rod(corner, chrome, [x, .023, z], [x, .049, z], .021, 6);
    for (const h of [.044, .098]) mesh(corner, new T.TorusGeometry(.121, .006, 8, 48), weld, [0, h, 0]).rotation.x = Math.PI / 2;
    for (let j = 0; j < 32; j++) {
      const a = j * Math.PI / 16;
      rod(corner, steel, [.119 * Math.cos(a), .048, .119 * Math.sin(a)], [.126 * Math.cos(a + .15), .044, .126 * Math.sin(a + .15)], .004, 6);
    }
    box(corner, pad, [0, .833, 0], .263, 1.45, .263, .06);
    box(corner, pad, [0, 1.564, 0], .26, .036, .26, .017);
    for (const x of [-.087, .087]) rod(corner, pad, [x, .16, .128], [x, 1.508, .128], .005);
    for (const y of [.18, 1.492]) { box(corner, pad, [0, y, 0], .27, .018, .27, .009); rod(corner, pad, [-.079, y, .135], [.079, y, .135], .004); }
    const inner = group(corner, 0, [0, .843, -.532]);
    box(inner, pad, [0, 0, 0], .37, 1.32, .205, .078);
    for (const y of [-.45, .45]) {
      box(inner, pad, [0, y, .092], .32, .072, .035, .01);
      box(inner, steel, [0, y, .109], .085, .078, .014, .005);
      box(inner, pad, [0, y, .117], .058, .054, .014, .005);
    }
    for (const x of [-.147, .147]) rod(inner, pad, [x, -.588, -.088], [x, .588, -.088], .006);
    for (const [g, z, w, h] of [[corner, .133, .208, 1.27], [inner, -.104, .27, 1.25]] as const) {
      const decal = mesh(g, new T.PlaneGeometry(w, h), labels[i % 2 ? 0 : 1], [0, g === corner ? .84 : 0, z]);
      if (z < 0) decal.rotation.y = Math.PI;
    }
    ao(corner, [0, .003, -.29], .72, 1.49);
    for (let k = 0; k < 4; k++) {
      const y = .39 + .307 * k;
      const path = new T.QuadraticBezierCurve3(new T.Vector3(-R, y, R), new T.Vector3(0, y - .036, R), new T.Vector3(R, y, R));
      mesh(side, new T.TubeGeometry(path, 48, .023, 20), ropes[k], [0, 0, 0]);
      for (const sign of [-1, 1]) {
        const joint = group(side, sign * Math.PI / 4, [sign * R, y, R]);
        rod(joint, chrome, [0, 0, 0], [0, 0, .429], .015);
        rod(joint, steel, [0, 0, .136], [0, 0, .318], .032, 8);
        for (let b = 0; b < 8; b++) rod(joint, chrome, [0, 0, .323 + b * .006], [0, 0, .326 + b * .006], .019, 12);
        for (const z of [.121, .318, .39]) rod(joint, chrome, [0, 0, z], [0, 0, z + .023], .034, 6);
        mesh(joint, new T.TorusGeometry(.044, .011, 10, 28), steel, [0, 0, .39]).rotation.y = Math.PI / 2;
        const x = sign * (R - .015);
        rod(side, wrap, [x, y, R], [x - sign * .125, y, R], .03);
        rod(side, ropes[k], [x - sign * .116, y, R], [x - sign * .162, y, R], .027);
      }
    }
    for (const x of [-1.12, 1.12]) {
      box(side, tape, [x, .837, R], .047, .991, .06, .012);
      for (let k = 0; k < 4; k++) box(side, tape, [x, .383 + k * .307, R], .051, .058, .065, .013);
    }
  }
  const stair = group(root, 0, [2.42, F, half + .018]); ao(stair, [0, .003, .64], 2.65, 2.75);
  const tread = mat({ color: 0x858e98, metalness: .76, roughness: .46, bumpScale: .003,
    bumpMap: paint(512, 128, c => {
      c.fillStyle = "#555"; c.fillRect(0, 0, 512, 128);
      for (let x = 0; x <= 32; x++) for (let y = 0; y <= 8; y++) {
        c.beginPath(); c.ellipse(x * 16, y * 16, 7, 2, (x + y) % 2 ? -.73 : .73, 0, 7);
        c.fillStyle = "#eee"; c.fill();
      }
    }, true)
  });
  for (let j = 0; j < 4; j++) {
    const h = (4 - j) * .21, z = .174 + j * .321;
    box(stair, tread, [0, h, z], 1.17, .06, .34, .009);
    box(stair, chrome, [0, h - .021, z + .167], 1.18, .054, .018, .004);
    for (const x of [-.53, .53]) bolt(stair, x, h - .018, z + .172, .011);
    for (let k = 0; k < 3; k++) box(stair, dark, [0, h + .03, z + .069 + k * .029], 1.13, .005, .011);
    for (const sign of [-1, 1]) {
      const x = sign * .506;
      box(stair, dark, [x, h - .066, z], .094, .12, .323, .006);
      bolt(stair, x, h - .083, z + .162);
      box(stair, dark, [x, h / 2, z - .108], .067, h, .067, .005);
    }
  }
  for (const x of [-.52, .52]) {
    box(stair, steel, [x, .396, .66], .104, .118, 1.485, .007).rotation.x = .58;
    box(stair, dark, [x, .037, .65], .125, .07, 1.32, .006);
  }
  return batch();
}
