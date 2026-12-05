import * as THREE from "three";
import { FBXLoader } from "https://cdn.jsdelivr.net/npm/three@0.160.1/examples/jsm/loaders/FBXLoader.js";
import { FilesetResolver, HandLandmarker } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm";

const $ = id => document.getElementById(id);
const viewport = $("viewport");
const video = $("cameraVideo");
const button = $("cameraToggle");

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x182019);

const camera = new THREE.PerspectiveCamera(58, 1, 0.05, 40);
camera.position.set(0, 0, 0);
camera.lookAt(0, 0, -1);
scene.add(camera); // Required: camera-parented first-person arms render only when camera is in the scene graph.

// Arcane chamber environment: distant portal, floating motes, and a softly lit floor.
const environment = new THREE.Group();
scene.add(environment);
const floor = new THREE.Mesh(new THREE.CircleGeometry(8, 64), new THREE.MeshStandardMaterial({color:0x171a35, roughness:0.82, metalness:0.18}));
floor.rotation.x = -Math.PI / 2; floor.position.set(0, -2.35, -4); environment.add(floor);
const portal = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.035, 12, 96), new THREE.MeshBasicMaterial({color:0x8d69ff}));
portal.position.set(0, 0.05, -7.5); environment.add(portal);
const portalInner = new THREE.Mesh(new THREE.CircleGeometry(1.31, 64), new THREE.MeshBasicMaterial({color:0x17102d, transparent:true, opacity:0.72, side:THREE.DoubleSide}));
portalInner.position.set(0, 0.05, -7.53); environment.add(portalInner);
const moteCount = 150;
const motePositions = new Float32Array(moteCount * 3);
for(let i=0;i<moteCount;i++){motePositions[i*3]=(Math.random()-0.5)*13;motePositions[i*3+1]=(Math.random()-0.35)*7;motePositions[i*3+2]=-1-Math.random()*12;}
const moteGeometry = new THREE.BufferGeometry(); moteGeometry.setAttribute("position",new THREE.BufferAttribute(motePositions,3));
const motes = new THREE.Points(moteGeometry,new THREE.PointsMaterial({color:0xb7a2ff,size:0.035,transparent:true,opacity:0.8})); environment.add(motes);
const portalLight = new THREE.PointLight(0x8060ff, 3.2, 12); portalLight.position.set(0,0.3,-6); environment.add(portalLight);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
viewport.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xf5eee1, 0x40382f, 1.9));
const keyLight = new THREE.DirectionalLight(0xffe5c8, 2.2);
keyLight.position.set(-2.5, 3.5, 5);
scene.add(keyLight);
const fillLight = new THREE.DirectionalLight(0xc8d8ff, 0.75);
fillLight.position.set(3, -1, 3);
scene.add(fillLight);

let rig = null;
let landmarker = null;
let stream = null;
let busy = false;
let lastVideoTime = -1;
const boneMap = new Map();
const handRigs = {};

const proceduralArms = {};
const armMaterial = new THREE.MeshStandardMaterial({ color: 0x292044, roughness: 0.72, metalness: 0.12 });
const skinMaterial = new THREE.MeshStandardMaterial({ color: 0xc58b68, roughness: 0.86, metalness: 0.02 });
const cuffMaterial = new THREE.MeshStandardMaterial({ color: 0x8e72e8, roughness: 0.38, metalness: 0.52, emissive: 0x25105e, emissiveIntensity: 0.45 });
const runeMaterial = new THREE.MeshBasicMaterial({ color: 0x9b7bff });
const smoothLandmarks = { Left: null, Right: null };
const fingerSpecs = [
  { name: "Thumb", ids: [1, 2, 3, 4] },
  { name: "Index", ids: [5, 6, 7, 8] },
  { name: "Middle", ids: [9, 10, 11, 12] },
  { name: "Ring", ids: [13, 14, 15, 16] },
  { name: "Pinky", ids: [17, 18, 19, 20] }
];

function status(message) {
  $("status").textContent = message;
}

function getBone(name) {
  return boneMap.get(name) || null;
}

function angleAt(a, b, c) {
  const ab = new THREE.Vector3(a.x - b.x, a.y - b.y, a.z - b.z);
  const cb = new THREE.Vector3(c.x - b.x, c.y - b.y, c.z - b.z);
  const divisor = Math.max(1e-6, ab.length() * cb.length());
  return Math.acos(THREE.MathUtils.clamp(ab.dot(cb) / divisor, -1, 1));
}

function setupHand(side) {
  const wrist = getBone("J_" + side + "_Hand");
  const chains = {};
  for (const spec of fingerSpecs) {
    const chain = [];
    for (let i = 1; i <= 4; i++) {
      const bone = getBone("J_" + side + "_Hand" + spec.name + i);
      if (bone) {
        chain.push({ bone, rest: bone.quaternion.clone() });
      }
    }
    if (chain.length) chains[spec.name] = chain;
  }
  // The highest side-specific bone carries the complete forearm + hand.
  // Moving this anchor lets the tracked arm follow the webcam hand in view space.
  let anchor = wrist;
  while (anchor?.parent?.isBone && anchor.parent !== rig) anchor = anchor.parent;
  handRigs[side] = {
    wrist,
    wristRest: wrist ? wrist.quaternion.clone() : null,
    anchor,
    anchorRest: anchor ? anchor.position.clone() : null,
    anchorTarget: new THREE.Vector3(),
    chains,
    roll: 0
  };
}


function makeArmPiece(radiusTop, radiusBottom, material) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, 1, 12, 1, false), material);
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makeProceduralArms() {
  for (const side of ["Left", "Right"]) {
    const sign = side === "Left" ? -1 : 1;
    const group = new THREE.Group();
    const sleeve = makeArmPiece(0.115, 0.19, armMaterial);
    const forearm = makeArmPiece(0.075, 0.115, skinMaterial);
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), armMaterial);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.025, 8, 24), cuffMaterial);
    const rune = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.008, 6, 24), runeMaterial);
    cuff.rotation.x = Math.PI / 2;
    rune.rotation.x = Math.PI / 2;
    group.add(sleeve, forearm, elbow, cuff, rune);
    camera.add(group);
    proceduralArms[side] = {
      group, sign, sleeve, forearm, elbow, cuff, rune,
      elbowPoint: new THREE.Vector3(sign * 0.66, -0.62, -0.92),
      wristPoint: new THREE.Vector3(sign * 0.32, -0.36, -1.62)
    };
  }
}

function placeArmPiece(mesh, start, end) {
  const direction = new THREE.Vector3().subVectors(end, start);
  const length = Math.max(0.001, direction.length());
  mesh.position.copy(start).add(end).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  mesh.scale.set(1, length, 1);
}

function updateProceduralArms() {
  if (!rig) return;
  rig.updateMatrixWorld(true);
  for (const side of ["Left", "Right"]) {
    const arm = proceduralArms[side];
    const hand = handRigs[side];
    if (!arm || !hand?.wrist) continue;
    const wristWorld = new THREE.Vector3();
    hand.wrist.getWorldPosition(wristWorld);
    const wrist = camera.worldToLocal(wristWorld);
    arm.wristPoint.copy(wrist);
    const elbow = arm.elbowPoint;
    const sleeveEnd = elbow.clone().lerp(wrist, 0.58);
    const sleeveStart = elbow.clone().lerp(sleeveEnd, 0.02);
    const skinStart = sleeveEnd.clone().lerp(wrist, 0.02);
    placeArmPiece(arm.sleeve, sleeveStart, sleeveEnd);
    placeArmPiece(arm.forearm, skinStart, wrist);
    arm.elbow.position.copy(elbow);
    arm.cuff.position.copy(wrist);
    arm.rune.position.copy(wrist);
    const direction = wrist.clone().sub(elbow).normalize();
    arm.cuff.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction);
    arm.rune.quaternion.copy(arm.cuff.quaternion);
  }
}

function fitRig(object) {
  rig = object;
  rig.traverse(node => {
    if (node.isBone) boneMap.set(node.name, node);
    if (node.isMesh) {
      node.frustumCulled = false;
      node.castShadow = true;
      node.receiveShadow = true;
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      materials.filter(Boolean).forEach(material => {
        material.side = THREE.DoubleSide;
        material.needsUpdate = true;
      });
    }
  });

  // Keep BOTH original skinned hands and the original forearm geometry visible.
  setupHand("Left");
  setupHand("Right");

  const bounds = new THREE.Box3().setFromObject(rig);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const largest = Math.max(size.x, size.y, size.z, 0.001);
  const scale = 2.25 / largest;
  rig.scale.setScalar(scale);
  // Parent the original paired VR arms to the camera for a first-person view.
  rig.position.set(-center.x * scale, -center.y * scale - 0.18, -center.z * scale - 1.75);
  camera.add(rig);
  rig.updateMatrixWorld(true);
  makeProceduralArms();
  updateProceduralArms();
  console.info("HAND WIZARD VR rig loaded", { meshes: rig.getObjectByProperty("type", "SkinnedMesh") ? "skinned mesh found" : "no SkinnedMesh type", bones: [...boneMap.keys()] });

  button.disabled = false;
  button.textContent = "START HAND TRACKING";
  status("Custom first-person arms + VR hands loaded · camera off");
}

function loadRig() {
  status("Building first-person arms and loading hand rig…");
  const modelUrl = new URL("../../assets/Free%2BPack%2B-%2BVR%2BHands%2B(%2BRigged%2B).fbx", import.meta.url);
  new FBXLoader().load(
    modelUrl.href,
    fitRig,
    undefined,
    error => {
      console.error("VR hand FBX failed to load:", error);
      status("VR hand model failed to load · check connection");
    }
  );
}

function applyFingerPose(side, points) {
  const hand = handRigs[side];
  if (!hand) return;

  let filtered = smoothLandmarks[side];
  if (!filtered) {
    filtered = points.map(point => ({ x: point.x, y: point.y, z: point.z }));
    smoothLandmarks[side] = filtered;
  } else {
    points.forEach((point, index) => {
      const target = filtered[index];
      const alpha = 0.28;
      target.x += (point.x - target.x) * alpha;
      target.y += (point.y - target.y) * alpha;
      target.z += (point.z - target.z) * alpha;
    });
  }

  for (const spec of fingerSpecs) {
    const chain = hand.chains[spec.name];
    if (!chain) continue;

    const ids = spec.ids;
    const curls = [
      Math.PI - angleAt(filtered[0], filtered[ids[0]], filtered[ids[1]]),
      Math.PI - angleAt(filtered[ids[0]], filtered[ids[1]], filtered[ids[2]]),
      Math.PI - angleAt(filtered[ids[1]], filtered[ids[2]], filtered[ids[3]])
    ];

    chain.forEach(({ bone, rest }, index) => {
      const curlIndex = Math.min(index, 2);
      const curl = THREE.MathUtils.clamp((curls[curlIndex] - 0.12) * 0.72, 0, 1.0);
      const axis = spec.name === "Thumb"
        ? new THREE.Vector3(0, 1, 0)
        : new THREE.Vector3(1, 0, 0);
      const target = rest.clone().multiply(
        new THREE.Quaternion().setFromAxisAngle(axis, curl)
      );
      bone.quaternion.slerp(target, 0.24);
    });
  }

  // Keep the complete paired arm model fixed in first-person space. Moving a shared
  // skeleton root per hand can translate both arms out of view on some FBX rigs.

  // Apply a small, smoothed wrist roll while leaving the skinned forearm anchored.
  if (hand.wrist && hand.wristRest) {
    const rawRoll = Math.atan2(filtered[5].y - filtered[17].y, filtered[5].x - filtered[17].x);
    let delta = rawRoll - hand.roll;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    hand.roll += delta * 0.12;
    const wristTurn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), hand.roll * 0.22);
    const target = hand.wristRest.clone().multiply(wristTurn);
    hand.wrist.quaternion.slerp(target, 0.18);
  }
}

function resize() {
  const width = viewport.clientWidth || window.innerWidth;
  const height = viewport.clientHeight || window.innerHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}
window.addEventListener("resize", resize);
resize();

async function startTracking() {
  if (busy || !rig) return;
  busy = true;
  button.disabled = true;
  status("Starting camera…");
  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Camera access requires HTTPS or localhost");
    }
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } }
    });
    video.srcObject = stream;
    await video.play();

    status("Preparing two-hand tracking…");
    const vision = await FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
    );
    landmarker = await HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
        delegate: "GPU"
      },
      runningMode: "VIDEO",
      numHands: 2,
      minHandDetectionConfidence: 0.55,
      minHandPresenceConfidence: 0.55,
      minTrackingConfidence: 0.5
    });

    button.textContent = "STOP HAND TRACKING";
    button.disabled = false;
    status("Show both hands to the camera");
  } catch (error) {
    console.error("HAND WIZARD tracking error:", error);
    status(error.message || "Could not start hand tracking");
    if (stream) stream.getTracks().forEach(track => track.stop());
    stream = null;
    button.textContent = "RETRY CAMERA";
    button.disabled = false;
  }
  busy = false;
}

function stopTracking() {
  if (stream) stream.getTracks().forEach(track => track.stop());
  stream = null;
  if (landmarker) landmarker.close();
  landmarker = null;
  video.pause();
  video.srcObject = null;
  smoothLandmarks.Left = null;
  smoothLandmarks.Right = null;

  for (const side of ["Left", "Right"]) {
    const hand = handRigs[side];
    if (!hand) continue;
    for (const chain of Object.values(hand.chains)) {
      chain.forEach(({ bone, rest }) => bone.quaternion.copy(rest));
    }
    if (hand.wrist && hand.wristRest) hand.wrist.quaternion.copy(hand.wristRest);
    if (hand.anchor && hand.anchorRest) hand.anchor.position.copy(hand.anchorRest);
    hand.roll = 0;
  }

  button.textContent = "START HAND TRACKING";
  status("First-person VR hands ready · camera off");
}

button.addEventListener("click", () => {
  if (stream) stopTracking();
  else startTracking();
});

function animate() {
  requestAnimationFrame(animate);
  if (landmarker && video.readyState >= 2 && video.currentTime !== lastVideoTime) {
    lastVideoTime = video.currentTime;
    try {
      const result = landmarker.detectForVideo(video, performance.now());
      const landmarks = result.landmarks || [];
      const handedness = result.handedness || [];
      const detected = new Set();

      landmarks.forEach((points, index) => {
        const label = handedness[index]?.[0]?.categoryName === "Left" ? "Left" : "Right";
        detected.add(label);
        applyFingerPose(label, points);
      });

      if (landmarks.length === 0) status("No hands detected · move into view");
      else if (landmarks.length === 1) status("1 hand tracked · show your other hand");
      else status("Both VR hands tracking");
    } catch (error) {
      console.warn("Hand tracking frame skipped:", error);
    }
  }
  updateProceduralArms();
  motes.rotation.y += 0.00035;
  portal.rotation.z += 0.00018;
  renderer.render(scene, camera);
}
loadRig();
animate();
