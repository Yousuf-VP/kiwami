import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { BOWL, rowHeight } from "./crowd";
import { CrowdLoop } from "./crowdLoop";
import { bannerTexture, floorTexture, ledTexture, ScreenPainter, skyTexture } from "./textures";
import { RING } from "./ring";
import { buildHyperRing } from "./hyperRing";

export interface QualityCfg {
  shadow: number;
  crowd: number;
  sweeps: boolean;
  dust: boolean;
}

export class Arena {
  scene: THREE.Scene;
  ring = buildHyperRing();
  crowd: CrowdLoop;
  painter = new ScreenPainter();
  led: THREE.Texture;
  key!: THREE.SpotLight;
  ringSpots: THREE.SpotLight[] = [];
  sweeps: THREE.SpotLight[] = [];
  rims: THREE.DirectionalLight[] = [];
  beams: THREE.Mesh[] = [];
  banners: THREE.Mesh[] = [];
  dust!: THREE.Points;
  flashV = 0;
  hot = 0;
  private screenT = 0;
  private cheerLight = 0;
  private dynamicLighting = true;
  private paintInterval = 0.12;
  private qualitySweeps = true;
  private qualityDust = true;
  private gameplayMode = false;

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    this.scene = scene;
    scene.background = new THREE.Color(0x010207);
    scene.fog = new THREE.FogExp2(0x02040a, 0.024);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.22;

    scene.add(this.ring);
    this.ring.position.y = RING.platY;

    // floor
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(40, 64),
      new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.38, metalness: 0.3, envMapIntensity: 0.65 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // sky/roof dome
    const sky = new THREE.Mesh(new THREE.SphereGeometry(70, 24, 16), new THREE.MeshBasicMaterial({ map: skyTexture(), color: 0x111827, side: THREE.BackSide, fog: false }));
    scene.add(sky);

    // stepped bowl (one lathe)
    const pts: THREE.Vector2[] = [new THREE.Vector2(BOWL.r0 - 0.3, 0)];
    for (let i = 0; i < BOWL.rows; i++) {
      const r = BOWL.r0 + i * BOWL.step;
      const h = rowHeight(i);
      pts.push(new THREE.Vector2(r, i === 0 ? 0 : rowHeight(i - 1)));
      pts.push(new THREE.Vector2(r, h));
      pts.push(new THREE.Vector2(r + BOWL.step, h));
    }
    const rEnd = BOWL.r0 + BOWL.rows * BOWL.step;
    pts.push(new THREE.Vector2(rEnd, rowHeight(BOWL.rows - 1) + 9));
    const bowl = new THREE.Mesh(new THREE.LatheGeometry(pts, 96), new THREE.MeshStandardMaterial({ color: 0x0e1829, roughness: 0.9, side: THREE.DoubleSide }));
    bowl.receiveShadow = false;
    scene.add(bowl);
    // glowing tier strips
    const stripMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, fog: true });
    const stripMat2 = new THREE.MeshBasicMaterial({ color: 0xe8edf5 });
    [[3, stripMat], [7, stripMat2]].forEach(([row, mat]) => {
      const r = BOWL.r0 + (row as number) * BOWL.step + 0.05;
      const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.03, 4, 128), mat as THREE.Material);
      t.rotation.x = Math.PI / 2;
      t.position.y = rowHeight(row as number) - 0.35;
      scene.add(t);
    });
    // upper rim ring + roof lights
    const top = new THREE.Mesh(new THREE.TorusGeometry(rEnd - 0.2, 0.12, 6, 128), new THREE.MeshBasicMaterial({ color: 0xea580c }));
    top.rotation.x = Math.PI / 2;
    top.position.y = rowHeight(BOWL.rows - 1) + 4.5;
    scene.add(top);

    // Enclosed indoor-stadium roof. Repeated structural parts use InstancedMesh
    // to keep the visual detail while minimizing draw calls on mobile GPUs.
    const roofY = 18.2;
    const roofOuter = 29.5;
    const roofInner = 9.8;
    const roofShell = new THREE.Mesh(
      new THREE.RingGeometry(roofInner, roofOuter, 96, 1),
      new THREE.MeshStandardMaterial({
        color: 0x18212d, metalness: 0.72, roughness: 0.52,
        side: THREE.DoubleSide, envMapIntensity: 0.55
      })
    );
    roofShell.rotation.x = -Math.PI / 2;
    roofShell.position.y = roofY;
    scene.add(roofShell);

    const roofRibMat = new THREE.MeshStandardMaterial({
      color: 0x526174, metalness: 0.82, roughness: 0.38
    });
    const roofDarkMat = new THREE.MeshStandardMaterial({
      color: 0x0a111c, metalness: 0.65, roughness: 0.48
    });
    const roofGlowMat = new THREE.MeshBasicMaterial({
      color: 0x8da9c8, transparent: true, opacity: 0.24
    });
    const dummyRoof = new THREE.Object3D();

    // Four concentric roof girders, instanced from one torus geometry.
    const girderGeo = new THREE.TorusGeometry(1, 0.012, 6, 96);
    const girders = new THREE.InstancedMesh(girderGeo, roofRibMat, 4);
    [10.0, 20.0, 25.0, 29.2].forEach((radius, i) => {
      dummyRoof.position.set(0, roofY + 0.08, 0);
      dummyRoof.rotation.set(Math.PI / 2, 0, 0);
      dummyRoof.scale.set(radius, radius, 1);
      dummyRoof.updateMatrix();
      girders.setMatrixAt(i, dummyRoof.matrix);
    });
    scene.add(girders);

    // Radial trusses and their slim highlights share two instanced draw calls.
    const trussCount = 24;
    const trussGeo = new THREE.BoxGeometry(0.15, 0.28, 19.1);
    const trusses = new THREE.InstancedMesh(trussGeo, roofDarkMat, trussCount);
    const accentGeo = new THREE.BoxGeometry(0.028, 0.028, 18.5);
    const accents = new THREE.InstancedMesh(accentGeo, roofGlowMat, trussCount);
    for (let i = 0; i < trussCount; i++) {
      const a = (i / trussCount) * Math.PI * 2;
      const midRadius = (10.0 + 29.1) * 0.5;
      const x = Math.sin(a) * midRadius;
      const z = Math.cos(a) * midRadius;
      dummyRoof.position.set(x, roofY + 0.12, z);
      dummyRoof.rotation.set(0, a, 0);
      dummyRoof.scale.set(1, 1, 1);
      dummyRoof.updateMatrix();
      trusses.setMatrixAt(i, dummyRoof.matrix);

      dummyRoof.position.y = roofY + 0.30;
      dummyRoof.updateMatrix();
      accents.setMatrixAt(i, dummyRoof.matrix);
    }
    scene.add(trusses, accents);

    // Perimeter supports and collars are also instanced.
    const supportCount = 12;
    const supportGeo = new THREE.CylinderGeometry(0.22, 0.32, 9.0, 6);
    const supports = new THREE.InstancedMesh(supportGeo, roofDarkMat, supportCount);
    const collarGeo = new THREE.TorusGeometry(0.3, 0.045, 5, 12);
    const collars = new THREE.InstancedMesh(collarGeo, roofRibMat, supportCount);
    for (let i = 0; i < supportCount; i++) {
      const a = (i / supportCount) * Math.PI * 2;
      const x = Math.sin(a) * 27.8;
      const z = Math.cos(a) * 27.8;
      dummyRoof.position.set(x, roofY - 4.5, z);
      dummyRoof.rotation.set(0, 0, 0);
      dummyRoof.scale.set(1, 1, 1);
      dummyRoof.updateMatrix();
      supports.setMatrixAt(i, dummyRoof.matrix);

      dummyRoof.position.y = roofY - 0.35;
      dummyRoof.rotation.set(Math.PI / 2, 0, 0);
      dummyRoof.updateMatrix();
      collars.setMatrixAt(i, dummyRoof.matrix);
    }
    scene.add(supports, collars);

    // LED boards (scrolling)
    this.led = ledTexture();
    this.led.wrapS = THREE.RepeatWrapping;
    this.led.repeat.set(-2, 1);
    const led = new THREE.Mesh(new THREE.CylinderGeometry(8.6, 8.6, 0.95, 96, 1, true), new THREE.MeshBasicMaterial({ map: this.led, side: THREE.BackSide, toneMapped: false }));
    led.position.y = 0.5;
    scene.add(led);
    const ledFrame = new THREE.Mesh(new THREE.CylinderGeometry(8.62, 8.62, 0.08, 96, 1, true), new THREE.MeshStandardMaterial({ color: 0x9aa5b8, metalness: 0.9, roughness: 0.3, side: THREE.BackSide }));
    ledFrame.position.y = 1.0;
    scene.add(ledFrame);

    // arena screens
    const screenMat = new THREE.MeshBasicMaterial({ map: this.painter.tex, toneMapped: false });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x0a0f1a, metalness: 0.8, roughness: 0.4 });
    const screenGeo = new THREE.PlaneGeometry(7.2, 4.05);
    const screenFrameGeo = new THREE.BoxGeometry(7.5, 4.35, 0.1);
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3 + Math.PI;
      const r = 14.5;
      const pos = new THREE.Vector3(Math.sin(a) * r, 8.2, Math.cos(a) * r);
      const grp = new THREE.Group();
      const scr = new THREE.Mesh(screenGeo, screenMat);
      scr.position.z = 0.06;
      const fr = new THREE.Mesh(screenFrameGeo, frameMat);
      grp.add(fr, scr);
      grp.position.copy(pos);
      grp.rotation.y = Math.atan2(-pos.x, -pos.z);
      scene.add(grp);
    }
    // centre-hung cube
    const cube = new THREE.Group();
    for (let k = 0; k < 4; k++) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.0), screenMat);
      const a = (k * Math.PI) / 2;
      s.position.set(Math.sin(a) * 1.1, 0, Math.cos(a) * 1.1);
      s.rotation.y = a;
      cube.add(s);
    }
    cube.add(new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.2, 2.1), frameMat));
    cube.position.y = 13.5;
    scene.add(cube);

    // banners
    const defs: [string, string, string][] = [["LIVE", "BOX", "#22d3ee"], ["WORLD", "SERIES", "#ef4444"], ["FIGHT", "NIGHT", "#fb923c"], ["FIT", "ARENA", "#22d3ee"]];
    const btex = defs.map((d) => bannerTexture(d[0], d[1], d[2]));
    const bannerGeo = new THREE.PlaneGeometry(1.8, 3.6);
    const bannerMaterials = btex.map((map) => new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, fog: true }));
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 + 0.3;
      const r = 12.4;
      const m = new THREE.Mesh(bannerGeo, bannerMaterials[k % bannerMaterials.length]);
      m.position.set(Math.sin(a) * r, 12.2, Math.cos(a) * r);
      m.rotation.y = Math.atan2(-m.position.x, -m.position.z);
      scene.add(m);
      this.banners.push(m);
    }

    // lighting truss
    const truss = new THREE.MeshStandardMaterial({ color: 0x2a3446, metalness: 0.85, roughness: 0.35 });
    const ty = 9.2;
    const half = 4.2;
    for (const [x, z, w, d] of [[0, half, half * 2, 0.28], [0, -half, half * 2, 0.28], [half, 0, 0.28, half * 2], [-half, 0, 0.28, half * 2]] as number[][]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.28, d), truss);
      b.position.set(x, ty, z);
      scene.add(b);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 12, 4), truss);
      c.position.set(sx * half, ty + 6, sz * half);
      scene.add(c);
    }

    // lights
    scene.add(new THREE.HemisphereLight(0x35415e, 0x010207, 0.16));
    this.key = new THREE.SpotLight(0xfff0dc, 920, 34, 0.58, 0.42, 2);
    this.key.position.set(2.2, ty - 0.3, 3.4);
    this.key.target.position.set(0, RING.platY + 0.6, -0.5);
    this.key.castShadow = true;
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.02;
    this.key.shadow.camera.near = 3;
    this.key.shadow.camera.far = 20;
    scene.add(this.key, this.key.target);
    const spotCols = [0xb9d7ff, 0xffe2c2, 0xc9ddff];
    [[-3.6, -3.6], [3.6, -3.6], [-3.6, 3.6]].forEach(([x, z], i) => {
      const s = new THREE.SpotLight(spotCols[i], 520, 30, 0.52, 0.62, 2);
      s.position.set(x, ty - 0.3, z);
      s.target.position.set(0, RING.platY, 0);
      scene.add(s, s.target);
      this.ringSpots.push(s);
    });
    const rimC = new THREE.DirectionalLight(0x48bfff, 2.6);
    rimC.position.set(-3, 4.5, -8);
    rimC.target.position.set(0, 2.5, -0.5);
    const rimO = new THREE.DirectionalLight(0xffb36b, 1.9);
    rimO.position.set(5, 4.5, -6);
    rimO.target.position.set(0, 2.5, -0.5);
    scene.add(rimC, rimO, rimC.target, rimO.target);
    this.rims.push(rimC, rimO);
    for (const c of [0x22d3ee, 0xfb923c]) {
      const s = new THREE.SpotLight(c, 680, 0, 0.35, 0.8, 1.5);
      s.position.set(0, 10, 0);
      s.target.position.set(10, 2, 0);
      scene.add(s, s.target);
      this.sweeps.push(s);
    }

    // visible fixtures + beams
    const lamp = new THREE.MeshStandardMaterial({ color: 0x10141c, metalness: 0.9, roughness: 0.3 });
    const lens = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    const all = [this.key, ...this.ringSpots];
    const beamGeoBase = new THREE.CylinderGeometry(1.9, 0.12, 8.6, 20, 1, true);
    const col = new Float32Array(beamGeoBase.attributes.position.count * 3);
    for (let i = 0; i < beamGeoBase.attributes.position.count; i++) {
      const y = beamGeoBase.attributes.position.getY(i);
      const f = y < 0 ? 1 : 0.0;
      col[i * 3] = f;
      col[i * 3 + 1] = f;
      col[i * 3 + 2] = f;
    }
    beamGeoBase.setAttribute("color", new THREE.BufferAttribute(col, 3));
    beamGeoBase.rotateX(Math.PI / 2);
    beamGeoBase.translate(0, 0, 4.3);
    all.forEach((l) => {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.6, 12), lamp);
      body.position.copy(l.position);
      body.lookAt(l.target.position);
      body.rotateX(Math.PI / 2);
      const lnz = new THREE.Mesh(new THREE.CircleGeometry(0.22, 12), lens);
      lnz.position.set(0, -0.31, 0);
      lnz.rotation.x = Math.PI / 2;
      body.add(lnz);
      scene.add(body);
      const beam = new THREE.Mesh(
        beamGeoBase,
        new THREE.MeshBasicMaterial({ vertexColors: true, color: 0x9fc4ff, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })
      );
      beam.position.copy(l.position);
      beam.lookAt(l.target.position);
      scene.add(beam);
      this.beams.push(beam);
    });

    // dust
    const dn = 360;
    const dp = new Float32Array(dn * 3);
    for (let i = 0; i < dn; i++) {
      dp[i * 3] = (Math.random() - 0.5) * 16;
      dp[i * 3 + 1] = Math.random() * 10;
      dp[i * 3 + 2] = (Math.random() - 0.5) * 16;
    }
    const dg = new THREE.BufferGeometry();
    dg.setAttribute("position", new THREE.BufferAttribute(dp, 3));
    this.dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xbcd4ff, size: 0.045, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
    scene.add(this.dust);

    // crowd
    // Keep the GIF band just inside the first seating tier; the outer radius is hidden behind the opaque bowl mesh.
    this.crowd = new CrowdLoop(BOWL.r0 - 0.35, 3.15, 2.8);
    scene.add(this.crowd.group);
  }

  setQuality(q: QualityCfg, renderer: THREE.WebGLRenderer) {
    renderer.shadowMap.enabled = q.shadow > 0;
    this.key.castShadow = q.shadow > 0;
    this.qualitySweeps = q.sweeps;
    this.qualityDust = q.dust;
    this.dynamicLighting = q.sweeps && !this.gameplayMode;
    this.paintInterval = this.gameplayMode ? 0.36 : q.sweeps ? 0.12 : 0.24;
    // Volumetric-style beam meshes are decorative and expensive overdraw.
    // Keep the static arena lighting and disable only their animation/rendering.
    this.beams.forEach((beam) => (beam.visible = q.sweeps && !this.gameplayMode));
    if (q.shadow > 0 && this.key.shadow.mapSize.x !== q.shadow) {
      this.key.shadow.mapSize.set(q.shadow, q.shadow);
      this.key.shadow.map?.dispose();
      this.key.shadow.map = null;
    }
    // The low mobile tier keeps the main key and rim lights but removes three
    // extra real-time spotlights; this reduces per-object lighting work.
    this.ringSpots.forEach((light) => (light.visible = q.sweeps));
    this.sweeps.forEach((s) => (s.visible = q.sweeps && !this.gameplayMode));
    this.dust.visible = q.dust && !this.gameplayMode;
  }

  setGameplayMode(enabled: boolean) {
    if (this.gameplayMode === enabled) return;
    this.gameplayMode = enabled;
    this.crowd.setGameplayMode(enabled);
    this.dynamicLighting = this.qualitySweeps && !enabled;
    this.paintInterval = enabled ? 0.36 : this.qualitySweeps ? 0.12 : 0.24;
    this.beams.forEach((beam) => (beam.visible = this.qualitySweeps && !enabled));
    this.sweeps.forEach((light) => (light.visible = this.qualitySweeps && !enabled));
    this.dust.visible = this.qualityDust && !enabled;
  }

  flash(s: number) {
    this.flashV = Math.max(this.flashV, s);
  }

  update(dt: number, time: number, intensity: number, info: { l1: string; l2: string; l3: string }) {
    this.crowd.update(dt, time, intensity);
    this.flashV = Math.max(0, this.flashV - dt * 2.2);
    this.cheerLight = this.crowd.boost;
    this.led.offset.x = (time * 0.02) % 1;
    // On low quality, retain the same static lighting but skip per-frame
    // spotlight target motion and beam updates to reduce CPU/GPU overhead.
    if (this.dynamicLighting) {
      this.ringSpots.forEach((s, i) => {
        s.target.position.x = Math.sin(time * 0.5 + i * 2) * 0.7;
        s.target.position.z = Math.cos(time * 0.4 + i * 1.7) * 0.7;
        s.intensity = 520 * (1 + this.flashV * 0.45);
      });
      this.beams.forEach((b, i) => {
        const l = i === 0 ? this.key : this.ringSpots[i - 1];
        b.lookAt(l.target.position);
        (b.material as THREE.MeshBasicMaterial).opacity = 0.06 + this.flashV * 0.05;
      });
      this.sweeps.forEach((s, i) => {
        const a = time * (0.25 + i * 0.07) + i * 3.1;
        s.target.position.set(Math.sin(a) * 14, 3 + Math.sin(a * 2) * 2, Math.cos(a) * 14);
        s.intensity = 380 + this.cheerLight * 380 + this.flashV * 450;
      });
    }
    this.key.intensity = 920 * (1 + this.flashV * 0.35);
    this.rims[0].intensity = 2.6 + this.flashV * 0.65;
    this.rims[1].intensity = 1.9 + this.flashV * 0.45;
    this.banners.forEach((b, i) => {
      b.rotation.z = Math.sin(time * 0.8 + i) * 0.03;
    });
    // dust drift
    if (this.dust.visible) {
      const p = this.dust.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i += 1) {
        p.setY(i, p.getY(i) + dt * 0.06 * (1 + (i % 3)));
        if (p.getY(i) > 10) p.setY(i, 0);
      }
      p.needsUpdate = true;
    }
    this.screenT -= dt;
    if (this.screenT <= 0) {
      this.screenT = this.paintInterval;
      this.painter.paint(time, { ...info, hot: Math.min(1, this.crowd.boost) });
    }
  }
}
