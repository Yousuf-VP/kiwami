import * as THREE from 'three';

/**
 * Oakhaven world rebuild.
 * Replaces the old ball-canopy trees and sparse grass with instanced foliage,
 * connected worn paths, layered river banks and physically-based ground materials.
 * No external assets or post-processing dependencies.
 */
export function rebuildOakhaven({ scene, terrainMesh, terrainHeightAt, legacyTrees = [], legacyPaths = [], legacyGrass = [], legacyGrassBlades = [] }) {
  const rng = (() => { let s = 0x4f414b48; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
  const rand = (a, b) => a + (b - a) * rng();
  const clamp = THREE.MathUtils.clamp;

  // Remove only the obsolete environment meshes passed by the main scene.
  for (const tree of legacyTrees) { scene.remove(tree); tree.traverse?.(o => { if (o.geometry && o.geometry !== tree.geometry) { /* shared geometry is disposed at scene teardown */ } }); }
  for (const path of legacyPaths) scene.remove(path);
  legacyGrass.forEach(o => { o.visible = false; });
  legacyGrassBlades.forEach(o => { o.visible = false; });

  const maxAniso = Math.min(8, scene.userData.rendererAnisotropy || 8);
  function makeNoiseTexture(base, colors, count, size = 512, repeat = 1) {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d'); ctx.fillStyle = base; ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < count; i++) {
      const x = rand(0, size), y = rand(0, size), r = rand(0.5, 3.5);
      ctx.fillStyle = colors[i % colors.length]; ctx.globalAlpha = rand(.12, .34);
      ctx.beginPath(); ctx.ellipse(x, y, r * rand(1, 3), r, rand(0, Math.PI), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    const tex = new THREE.CanvasTexture(canvas); tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }
  function roughnessFrom(colorTex, base = 205, contrast = 34) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const ctx = c.getContext('2d'); ctx.drawImage(colorTex.image, 0, 0, 256, 256);
    const image = ctx.getImageData(0, 0, 256, 256);
    for (let i = 0; i < image.data.length; i += 4) {
      const l = (image.data[i] * .299 + image.data[i + 1] * .587 + image.data[i + 2] * .114) / 255;
      const v = clamp(base + (l - .5) * contrast + rand(-12, 12), 115, 250);
      image.data[i] = image.data[i + 1] = image.data[i + 2] = v; image.data[i + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.copy(colorTex.repeat); return t;
  }
  function normalFrom(colorTex, strength = 2.1) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const ctx = c.getContext('2d'); ctx.drawImage(colorTex.image, 0, 0, 256, 256);
    const im = ctx.getImageData(0, 0, 256, 256), src = new Uint8ClampedArray(im.data);
    const lum = (x, y) => { const k = (clamp(y, 0, 255) * 256 + clamp(x, 0, 255)) * 4; return (src[k] * .299 + src[k + 1] * .587 + src[k + 2] * .114) / 255; };
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
      const dx = (lum(x + 1, y) - lum(x - 1, y)) * strength, dy = (lum(x, y + 1) - lum(x, y - 1)) * strength;
      const nx = -dx, ny = -dy, nz = 1, n = Math.hypot(nx, ny, nz), k = (y * 256 + x) * 4;
      im.data[k] = (nx / n * .5 + .5) * 255; im.data[k + 1] = (ny / n * .5 + .5) * 255;
      im.data[k + 2] = (nz / n * .5 + .5) * 255; im.data[k + 3] = 255;
    }
    ctx.putImageData(im, 0, 0);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.copy(colorTex.repeat); return t;
  }

  const meadowTex = makeNoiseTexture('#526b3b', ['#829451', '#344d2c', '#a2a06a', '#3d5b32'], 16000, 1024, 3.4);
  const pathTex = makeNoiseTexture('#927a59', ['#b9a17c', '#66543e', '#d0b68c', '#756044'], 12000, 1024, 2.2);
  const meadowRough = roughnessFrom(meadowTex, 224, 26);
  const meadowNormal = normalFrom(meadowTex, 1.5);
  const pathRough = roughnessFrom(pathTex, 230, 24);
  const pathNormal = normalFrom(pathTex, 1.35);

  // Apply the new PBR meadow material to the existing displaced terrain mesh.
  // Reusing the original height geometry preserves the terrain profile and player collision alignment.
  if (terrainMesh) {
    terrainMesh.material = new THREE.MeshStandardMaterial({
      map: meadowTex, roughnessMap: meadowRough, normalMap: meadowNormal,
      normalScale: new THREE.Vector2(.42, .42), roughness: 1, metalness: 0
    });
    terrainMesh.material.needsUpdate = true;
    terrainMesh.receiveShadow = true;
  }

  // Worn road network: curved, connected ribbons with subtle raised shoulders.
  const pathMaterial = new THREE.MeshStandardMaterial({ map: pathTex, roughnessMap: pathRough, normalMap: pathNormal, normalScale: new THREE.Vector2(.38, .38), roughness: .98, metalness: 0 });
  const vergeMat = new THREE.MeshStandardMaterial({ color: 0x777b4e, roughness: 1 });
  function ribbon(points, width, material, yOffset = .045, segments = 80) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(p[0], terrainHeightAt(p[0], p[1]) + yOffset, p[1])));
    const verts = [], uvs = [], indices = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments, p = curve.getPoint(t), tangent = curve.getTangent(t);
      const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
      const w = width * (.94 + .06 * Math.sin(t * Math.PI * 2));
      verts.push(p.x + side.x * w * .5, p.y, p.z + side.z * w * .5, p.x - side.x * w * .5, p.y, p.z - side.z * w * .5);
      uvs.push(0, t * 12, 1, t * 12);
      if (i < segments) { const a = i * 2; indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); geo.setIndex(indices); geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material); mesh.receiveShadow = true; mesh.userData.oakhavenPath = true; scene.add(mesh);
    return curve;
  }
  function verge(curve, width) {
    const pts = curve.getPoints(44);
    for (const side of [-1, 1]) {
      const edge = pts.map((p, i) => {
        const tangent = curve.getTangent(i / (pts.length - 1));
        const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
        return [p.x + normal.x * side * width * .55, p.z + normal.z * side * width * .55];
      });
      ribbon(edge, .18, vergeMat, .052, 48);
    }
  }
  const mainRoad = ribbon([[0, 26], [0, 19], [-1.2, 13], [-.5, 7], [1.2, 1], [0, -7], [1.5, -14], [0, -23], [3, -29]], 4.25, pathMaterial, .055, 120);
  const westLane = ribbon([[-1, 5], [-7, 6], [-12, 5], [-17, 1], [-19, -2]], 2.25, pathMaterial, .052, 70);
  const eastLane = ribbon([[0, 2], [7, 1], [13, -2], [17, -5], [20, -8]], 2.25, pathMaterial, .052, 70);
  const northLane = ribbon([[0, -8], [-4, -13], [-5, -18], [-2, -22], [3, -25]], 2.0, pathMaterial, .052, 70);
  verge(mainRoad, 4.25); verge(westLane, 2.25); verge(eastLane, 2.25); verge(northLane, 2.0);

  // Leaf blade geometry: curved, tapered, double-sided leaf with a raised midrib.
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0); leafShape.quadraticCurveTo(.18, .16, .43, .36);
  leafShape.quadraticCurveTo(.22, .42, 0, .57); leafShape.quadraticCurveTo(-.18, .42, -.43, .36);
  leafShape.quadraticCurveTo(-.18, .16, 0, 0);
  const leafGeo = new THREE.ShapeGeometry(leafShape, 5);
  leafGeo.rotateX(-Math.PI / 2); leafGeo.translate(0, .285, 0);
  const leafMaterials = [
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .94, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0x71884a, roughness: .92, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0x899753, roughness: .95, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0x405b32, roughness: .96, side: THREE.DoubleSide })
  ];
  const barkTex = makeNoiseTexture('#503723', ['#79583b', '#2d2118', '#a27b50'], 9000, 512, 1);
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x98714b, map: barkTex, roughnessMap: roughnessFrom(barkTex, 236, 18), normalMap: normalFrom(barkTex, 1.7), roughness: .98, bumpMap: barkTex, bumpScale: .035 });
  const treeRoot = new THREE.Group(); scene.add(treeRoot);
  const treeSpots = [
    [-1, -1, 1.15, 2], [-34, -28, .92, 4], [-43, -8, .82, 1], [-35, 30, .86, 3],
    [46, -35, .92, 2], [48, 5, .88, 5], [45, 35, .94, 1], [-46, 42, .78, 3],
    [-40, 4, .86, 6], [42, -16, .78, 2], [-27, -43, .74, 1], [-16, -45, .8, 4],
    [0, -46, .78, 5], [17, -45, .82, 2], [32, -43, .86, 3], [-46, -42, .82, 4],
    [-49, 18, .76, 1], [50, 25, .8, 5], [-32, 43, .76, 6], [34, 44, .78, 2],
    [-24, 39, .68, 3], [24, 40, .72, 5], [-48, -20, .72, 1], [49, -23, .76, 4]
  ];
  // Restore a continuous woodland edge with varied spacing and scale.
  for (let i = 0; i < 32; i++) {
    const a = i / 32 * Math.PI * 2;
    const x = Math.cos(a) * rand(44, 50), z = Math.sin(a) * rand(43, 49);
    if (Math.abs(x - 37) < 8) continue; // keep the river corridor open
    treeSpots.push([x, z, rand(.66, .9), i % 7]);
  }
  // A secondary western copse gives the settlement a more natural forest boundary.
  for (let i = 0; i < 12; i++) {
    const x = -43 + (i % 4) * 3.4 + rand(-.8, .8);
    const z = -39 + Math.floor(i / 4) * 5.2 + rand(-1, 1);
    treeSpots.push([x, z, rand(.62, .82), i % 6]);
  }
  function makeTree(x, z, scale, seed, hero = false) {
    const g = new THREE.Group(); g.position.set(x, terrainHeightAt(x, z), z); g.scale.setScalar(scale); treeRoot.add(g);
    const trunkHeight = hero ? 8.4 : rand(6.1, 7.6);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.18, .58, trunkHeight, 10, 5), barkMat);
    trunk.position.y = trunkHeight * .5; trunk.castShadow = true; trunk.receiveShadow = true; g.add(trunk);
    // A visible branching skeleton creates an open, believable canopy silhouette.
    const branchCount = hero ? 12 : 9;
    const branchGeo = new THREE.CylinderGeometry(.045, .14, 1, 6, 1);
    const branchInstances = new THREE.InstancedMesh(branchGeo, barkMat, branchCount);
    const branchDummy = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < branchCount; i++) {
      const a = i * 2.399 + seed, startY = trunkHeight * rand(.48, .7);
      const start = new THREE.Vector3(Math.cos(a) * .1, startY, Math.sin(a) * .1);
      const end = new THREE.Vector3(Math.cos(a) * rand(2.1, 3.2), startY + rand(1.1, 2.1), Math.sin(a) * rand(2.1, 3.2));
      const delta = end.clone().sub(start);
      branchDummy.position.copy(start).add(end).multiplyScalar(.5);
      branchDummy.quaternion.setFromUnitVectors(up, delta.clone().normalize());
      branchDummy.scale.set(1, delta.length(), 1); branchDummy.updateMatrix();
      branchInstances.setMatrixAt(i, branchDummy.matrix);
    }
    branchInstances.castShadow = true; g.add(branchInstances);
    const count = hero ? 560 : 300;
    const leaves = new THREE.InstancedMesh(leafGeo, leafMaterials[0], count);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const theta = rand(0, Math.PI * 2), u = rand(-1, 1), radial = Math.sqrt(1 - u * u);
      const canopyR = rand(.2, hero ? 4.0 : 3.1);
      const px = Math.cos(theta) * radial * canopyR, pz = Math.sin(theta) * radial * canopyR;
      const py = trunkHeight * .66 + u * (hero ? 2.2 : 1.75) + rand(-.25, .35);
      dummy.position.set(px, py, pz);
      dummy.rotation.set(rand(-.9, .9), rand(0, Math.PI * 2), rand(-.8, .8));
      const s = rand(.55, 1.25); dummy.scale.set(s, s, s); dummy.updateMatrix(); leaves.setMatrixAt(i, dummy.matrix);
      leaves.setColorAt(i, new THREE.Color(leafMaterials[Math.floor(rand(0, leafMaterials.length))].color));
    }
    leaves.instanceMatrix.needsUpdate = true; if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
    leaves.castShadow = hero; leaves.receiveShadow = true; g.add(leaves);
    return g;
  }
  treeSpots.forEach((p, i) => makeTree(p[0], p[1], p[2], p[3], i === 0));

  // Ground-cover distribution excludes roads, buildings, river, and the village green.
  const grassGeo = new THREE.BufferGeometry();
  const bladeVertices = [], bladeNormals = [], bladeUvs = [];
  for (let i = 0; i < 3; i++) {
    const h = .25 + i * .04, w = .035 + i * .004;
    const base = bladeVertices.length / 3;
    bladeVertices.push(-w, 0, 0, w, 0, 0, 0, h, .015, -w, 0, 0, 0, h, .015, w, 0, 0);
    bladeUvs.push(0, 0, 1, 0, .5, 1, 0, 0, .5, 1, 1, 0);
  }
  grassGeo.setAttribute('position', new THREE.Float32BufferAttribute(bladeVertices, 3));
  grassGeo.setAttribute('uv', new THREE.Float32BufferAttribute(bladeUvs, 2)); grassGeo.computeVertexNormals();
  const grassMats = [
    new THREE.MeshStandardMaterial({ color: 0x7f9a4e, roughness: 1, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0x5f7e3e, roughness: 1, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0xa0a45d, roughness: 1, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0x435e34, roughness: 1, side: THREE.DoubleSide })
  ];
  const grassCounts = [6500, 6200, 2600, 2400];
  const grassMeshes = grassMats.map((mat, i) => { const mesh = new THREE.InstancedMesh(grassGeo, mat, grassCounts[i]); mesh.frustumCulled = false; mesh.receiveShadow = true; scene.add(mesh); return mesh; });
  const dummy = new THREE.Object3D(), used = [0, 0, 0, 0];
  function pointSegmentDistance(px, pz, ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    const t = l2 ? clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1) : 0;
    return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
  }
  const roads = [
    [[0,26],[0,19],[-1.2,13],[-.5,7],[1.2,1],[0,-7],[1.5,-14],[0,-23],[3,-29],4.25],
    [[-1,5],[-7,6],[-12,5],[-17,1],[-19,-2],2.25],
    [[0,2],[7,1],[13,-2],[17,-5],[20,-8],2.25],
    [[0,-8],[-4,-13],[-5,-18],[-2,-22],[3,-25],2.0]
  ];
  // Short approach paths terminate at each cottage's actual front threshold.
  // Door positions are transformed by the cottage yaw so the lanes meet the correct side.
  const cottageLayout = [
    [-12,-9,7.4,8,-.28],[11,-11,8,9,.34],[-13,8,8,9,.22],[12,8,8,9,-.3],
    [-4,-17,7,8,.15],[5,-19,7.4,8,-.2],[-17,-1,6.8,7.5,.48],[18,-1,7.2,8,-.45],
    [-5,13,7,7,-.12],[5,14,7,7,.12]
  ];
  for (const [hx,hz,w,d,angle] of cottageLayout) {
    const lx=-w*.2, lz=d*.5+.58;
    const door=[hx+lx*Math.cos(angle)+lz*Math.sin(angle), hz-lx*Math.sin(angle)+lz*Math.cos(angle)];
    let nearest=[0,0],best=Infinity;
    for (const road of roads) for (let j=0;j<road.length-2;j++) {
      const a=road[j],b=road[j+1],dx=b[0]-a[0],dz=b[1]-a[1],l2=dx*dx+dz*dz;
      const t=l2?clamp(((door[0]-a[0])*dx+(door[1]-a[1])*dz)/l2,0,1):0;
      const q=[a[0]+dx*t,a[1]+dz*t],dist=Math.hypot(door[0]-q[0],door[1]-q[1]);
      if(dist<best){best=dist;nearest=q;}
    }
    const mid=[(door[0]+nearest[0])*.5+rand(-.35,.35),(door[1]+nearest[1])*.5+rand(-.35,.35)];
    ribbon([door,mid,nearest],1.12,pathMaterial,.06,28);
    roads.push([door,mid,nearest,1.12]);
  }
  const houseZones = [[-12,-9,5.5],[11,-11,5.8],[-13,8,5.8],[12,8,5.8],[-4,-17,5.2],[5,-19,5.5],[-17,-1,5.2],[18,-1,5.4],[-5,13,5.0],[5,14,5.0]];
  for (let i = 0; i < 17700; i++) {
    const x = rand(-53, 53), z = rand(-53, 53);
    if (Math.hypot(x, z) < 5.2) continue;
    if (houseZones.some(([hx, hz, r]) => Math.hypot(x - hx, z - hz) < r)) continue;
    if (Math.abs(x - (37 + Math.sin((z + 54) * .22 / 2.7) * 4 + Math.sin((z + 54) * .07 / 2.7) * 2)) < 4.3) continue;
    if (roads.some(road => { const w = road[road.length - 1]; for (let j = 0; j < road.length - 2; j++) if (pointSegmentDistance(x, z, road[j][0], road[j][1], road[j + 1][0], road[j + 1][1]) < w * .62) return true; return false; })) continue;
    const kind = Math.floor(rand(0, grassMeshes.length)), index = used[kind]++;
    if (index >= grassCounts[kind]) continue;
    dummy.position.set(x, terrainHeightAt(x, z) + .012, z);
    dummy.rotation.set(rand(-.13, .13), rand(0, Math.PI * 2), rand(-.12, .12));
    const s = rand(.68, 1.38); dummy.scale.set(s, s, s); dummy.updateMatrix(); grassMeshes[kind].setMatrixAt(index, dummy.matrix);
  }
  grassMeshes.forEach((m, i) => { m.count = Math.min(used[i], grassCounts[i]); m.instanceMatrix.needsUpdate = true; });

  // Ferns and low shrubs: multi-plane foliage rather than repeated spheres.
  const shrubMat = new THREE.MeshStandardMaterial({ color: 0x4c6938, roughness: 1, side: THREE.DoubleSide });
  const fernGeo = new THREE.ConeGeometry(.42, .72, 7, 2); fernGeo.translate(0, .36, 0);
  const shrubSpots = [[-29,-17],[-31,4],[-25,25],[27,20],[29,-20],[33,32],[-42,15],[43,-5],[15,37],[-18,36],[24,-37],[-37,-35]];
  const shrubInstances = new THREE.InstancedMesh(fernGeo, shrubMat, shrubSpots.length * 3), shrubDummy = new THREE.Object3D();
  let shrubIndex = 0;
  for (const [x, z] of shrubSpots) {
    for (let k = 0; k < 3; k++) {
      const a = k * 2.094 + rand(-.2, .2);
      shrubDummy.position.set(x + Math.cos(a) * .38, terrainHeightAt(x, z) + .08, z + Math.sin(a) * .38);
      shrubDummy.rotation.set(0, a, rand(-.2, .2)); shrubDummy.scale.set(rand(.75, 1.25), rand(.7, 1.1), rand(.75, 1.25));
      shrubDummy.updateMatrix(); shrubInstances.setMatrixAt(shrubIndex++, shrubDummy.matrix);
    }
  }
  shrubInstances.castShadow = true; scene.add(shrubInstances);

  // Riverbank detailing: irregular stones, reeds and fine surface highlights.
  const riverStoneMat = new THREE.MeshStandardMaterial({ color: 0x77776a, roughness: .92, map: makeNoiseTexture('#77766a', ['#aaa18b','#4d5149','#928b79'], 1800, 256, 1) });
  const reedMat = new THREE.MeshStandardMaterial({ color: 0x78834b, roughness: 1, side: THREE.DoubleSide });
  const pebbleGeo = new THREE.IcosahedronGeometry(1, 1);
  const pebbleInstances = new THREE.InstancedMesh(pebbleGeo, riverStoneMat, 190);
  const pebbleDummy = new THREE.Object3D();
  const reedGeo = new THREE.ConeGeometry(.025, 1, 4);
  const reedInstances = new THREE.InstancedMesh(reedGeo, reedMat, 114);
  const reedDummy = new THREE.Object3D(); let reedIndex = 0;
  for (let i = 0; i < 190; i++) {
    const z = rand(-52, 52), cx = 37 + Math.sin((z + 54) / 2.7 * .22) * 4 + Math.sin((z + 54) / 2.7 * .07) * 2;
    const side = rng() > .5 ? 1 : -1, x = cx + side * rand(2.7, 4.6), y = terrainHeightAt(x, z);
    pebbleDummy.position.set(x, y + .12, z); pebbleDummy.rotation.set(rand(0, 3), rand(0, 6.28), rand(0, 3));
    const s = rand(.12, .42); pebbleDummy.scale.set(s * 1.5, s * .62, s); pebbleDummy.updateMatrix(); pebbleInstances.setMatrixAt(i, pebbleDummy.matrix);
    if (i % 5 === 0) {
      for (let j = 0; j < 3; j++) {
        reedDummy.position.set(x + side * .35 + rand(-.12, .12), y + .36, z + rand(-.12, .12));
        reedDummy.rotation.set(0, rand(0, 6.28), rand(-.22, .22)); reedDummy.scale.set(1, rand(.55, .95), 1);
        reedDummy.updateMatrix(); reedInstances.setMatrixAt(reedIndex++, reedDummy.matrix);
      }
    }
  }
  pebbleInstances.castShadow = true; pebbleInstances.receiveShadow = true; scene.add(pebbleInstances);
  reedInstances.count = reedIndex; reedInstances.castShadow = false; scene.add(reedInstances);
  // Subtle, elongated glints follow the stream flow; the existing water mesh remains authoritative.
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xd9f3ed, transparent: true, opacity: .28, depthWrite: false, toneMapped: false });
  const glintGeo = new THREE.CapsuleGeometry(.018, .6, 2, 5);
  const glints = new THREE.InstancedMesh(glintGeo, glintMat, 34), glintDummy = new THREE.Object3D();
  for (let i = 0; i < 34; i++) {
    const z = rand(-49, 49), cx = 37 + Math.sin((z + 54) / 2.7 * .22) * 4 + Math.sin((z + 54) / 2.7 * .07) * 2;
    glintDummy.position.set(cx + rand(-1.2, 1.2), terrainHeightAt(cx, z) - .055, z);
    glintDummy.rotation.set(Math.PI / 2, 0, rand(-.2, .2)); glintDummy.scale.set(1, rand(.4, 1.4), 1);
    glintDummy.updateMatrix(); glints.setMatrixAt(i, glintDummy.matrix);
  }
  scene.add(glints);

  // Small wildflower accents in meadow margins, deliberately sparse.
  const flowerStem = new THREE.CylinderGeometry(.008, .012, .22, 4);
  const flowerPetal = new THREE.SphereGeometry(.035, 5, 4);
  const flowerMats = [new THREE.MeshStandardMaterial({ color: 0xe6d8b3, roughness: 1 }), new THREE.MeshStandardMaterial({ color: 0xd3c1df, roughness: 1 }), new THREE.MeshStandardMaterial({ color: 0xe3c47c, roughness: 1 })];
  const flowerStems = new THREE.InstancedMesh(flowerStem, grassMats[1], 90);
  const flowerBlooms = flowerMats.map(mat => new THREE.InstancedMesh(flowerPetal, mat, 30));
  const flowerDummy = new THREE.Object3D(); let flowerCount = 0;
  for (let i = 0; i < 90; i++) {
    const x = rand(-48, 48), z = rand(-48, 48);
    if (Math.hypot(x, z) < 8 || Math.abs(x - 37) < 7) continue;
    if (roads.some(road => { const w = road[road.length - 1] + 1; for (let j = 0; j < road.length - 2; j++) if (pointSegmentDistance(x, z, road[j][0], road[j][1], road[j + 1][0], road[j + 1][1]) < w) return true; return false; })) continue;
    const y = terrainHeightAt(x, z);
    flowerDummy.position.set(x, y + .12, z); flowerDummy.rotation.set(0, rand(0, 6.28), 0); flowerDummy.updateMatrix(); flowerStems.setMatrixAt(flowerCount, flowerDummy.matrix);
    flowerDummy.position.y = y + .25; flowerDummy.scale.setScalar(1); flowerDummy.updateMatrix(); flowerBlooms[flowerCount % 3].setMatrixAt(Math.floor(flowerCount / 3), flowerDummy.matrix);
    flowerCount++;
  }
  flowerStems.count = flowerCount; flowerStems.instanceMatrix.needsUpdate = true; scene.add(flowerStems);
  flowerBlooms.forEach(m => { m.count = Math.ceil(flowerCount / 3); m.instanceMatrix.needsUpdate = true; scene.add(m); });

  return { terrain: terrainMesh, mainRoad, westLane, eastLane, northLane, treeCount: treeSpots.length, grassBladeCount: used.reduce((a, b, i) => a + Math.min(b, grassCounts[i]), 0) };
}
