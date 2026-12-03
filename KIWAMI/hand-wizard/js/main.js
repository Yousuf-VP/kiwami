import * as THREE from "three";
import { FBXLoader } from "https://cdn.jsdelivr.net/npm/three@0.160.1/examples/jsm/loaders/FBXLoader.js";
import { FilesetResolver, HandLandmarker } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm";

const $ = id => document.getElementById(id);
const viewport = $("viewport");
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x182019);

const camera = new THREE.PerspectiveCamera(36, 1, 0.01, 50);
camera.position.set(0, 0, 2.7);
camera.lookAt(0, 0, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
viewport.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xf2f0df, 0x3e4839, 1.8));
const key = new THREE.DirectionalLight(0xffe8c5, 2.1);
key.position.set(-2, 3, 4);
scene.add(key);
const fill = new THREE.DirectionalLight(0xc5d8ff, 0.65);
fill.position.set(3, 0, 2);
scene.add(fill);

let model = null;
let landmarker = null;
let stream = null;
let lastVideoTime = -1;
let lastDetect = 0;
let visibleHandRoot = null;
let hiddenHandRoot = null;
let modelHome = new THREE.Vector3();
let smoothedLandmarks = null;
let smoothedWrist = null;
let smoothedRoll = 0;
const bones = new Map();
const fingerChains = {};
const restPose = new Map();
const fingerSpecs = [
  { name: "Thumb", ids: [1,2,3,4] },
  { name: "Index", ids: [5,6,7,8] },
  { name: "Middle", ids: [9,10,11,12] },
  { name: "Ring", ids: [13,14,15,16] },
  { name: "Pinky", ids: [17,18,19,20] }
];

function status(message) {
  $("status").textContent = message;
}

function getBone(name) {
  return bones.get(name) || null;
}

function configureHand(side, captureFingerChains = false) {
  const root = getBone("J_" + side + "_Hand");
  if (root) {
    for (const spec of fingerSpecs) {
      const chain = [];
      for (let i = 1; i <= 4; i++) {
        const bone = getBone("J_" + side + "_Hand" + spec.name + i);
        if (!bone) continue;
        chain.push(bone);
        restPose.set(bone, bone.quaternion.clone());
      }
      if (chain.length && captureFingerChains) fingerChains[spec.name] = chain;
    }
  }
  return root;
}

function prepareModel(object) {
  model = object;
  model.traverse(node => {
    if (node.isBone) bones.set(node.name, node);
    if (node.isMesh) {
      node.frustumCulled = false;
      node.castShadow = true;
      node.receiveShadow = true;
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      mats.filter(Boolean).forEach(mat => { mat.side = THREE.DoubleSide; mat.needsUpdate = true; });
    }
  });

  visibleHandRoot = configureHand("Right", true);
  hiddenHandRoot = getBone("J_Left_Hand");

  // Hide the unused hand through its wrist bone. The visible hand keeps the FBX's original proportions.
  if (hiddenHandRoot) hiddenHandRoot.scale.setScalar(0.00001);

  const bounds = new THREE.Box3().setFromObject(model);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const largestDimension = Math.max(size.x, size.y, size.z, 0.001);
  const uniformScale = 1.55 / largestDimension;

  model.scale.setScalar(uniformScale);
  model.position.set(-center.x * uniformScale, -center.y * uniformScale, -center.z * uniformScale);
  // The source FBX is authored upside-down relative to this front-facing test camera.
  model.rotation.z = Math.PI;
  modelHome.copy(model.position);
  scene.add(model);
  model.updateMatrixWorld(true);

  $("cameraToggle").disabled = false;
  $("cameraToggle").textContent = "ENABLE HAND TRACKING";
  status("One hand loaded · camera off");
}

function loadModel() {
  const url = new URL("../../assets/Free%2BPack%2B-%2BVR%2BHands%2B(%2BRigged%2B).fbx", import.meta.url);
  new FBXLoader().load(url.href, prepareModel, undefined, error => {
    console.error("HAND WIZARD model error:", error);
    status("Model failed to load · check console");
  });
}

function angleAt(a, b, c) {
  const ab = new THREE.Vector3(a.x-b.x, a.y-b.y, a.z-b.z);
  const cb = new THREE.Vector3(c.x-b.x, c.y-b.y, c.z-b.z);
  const divisor = Math.max(1e-6, ab.length()*cb.length());
  return Math.acos(THREE.MathUtils.clamp(ab.dot(cb)/divisor,-1,1));
}

function applyFingerPose(points, now) {
  // Smooth landmark noise before calculating finger angles.
  if (!smoothedLandmarks) {
    smoothedLandmarks = points.map(point => ({ x: point.x, y: point.y, z: point.z }));
  } else {
    const landmarkAlpha = 0.24;
    points.forEach((point, index) => {
      const smooth = smoothedLandmarks[index];
      smooth.x += (point.x - smooth.x) * landmarkAlpha;
      smooth.y += (point.y - smooth.y) * landmarkAlpha;
      smooth.z += (point.z - smooth.z) * landmarkAlpha;
    });
  }

  const smoothPoints = smoothedLandmarks;
  const wrist = smoothPoints[0];
  if (!smoothedWrist) smoothedWrist = { x: wrist.x, y: wrist.y };
  smoothedWrist.x += (wrist.x - smoothedWrist.x) * 0.20;
  smoothedWrist.y += (wrist.y - smoothedWrist.y) * 0.20;

  // Move the whole hand with the tracked wrist, keeping movement bounded and stable.
  model.position.x = modelHome.x + (0.5 - smoothedWrist.x) * 1.05;
  model.position.y = modelHome.y + (0.5 - smoothedWrist.y) * 0.78;

  // Follow palm roll without abrupt frame-to-frame rotation.
  const rawRoll = Math.atan2(smoothPoints[5].y - smoothPoints[17].y, smoothPoints[5].x - smoothPoints[17].x);
  let rollDelta = rawRoll - smoothedRoll;
  while (rollDelta > Math.PI) rollDelta -= Math.PI * 2;
  while (rollDelta < -Math.PI) rollDelta += Math.PI * 2;
  smoothedRoll += rollDelta * 0.16;
  model.rotation.z = Math.PI - smoothedRoll;

  for (const spec of fingerSpecs) {
    const chain = fingerChains[spec.name];
    if (!chain) continue;
    const ids = spec.ids;
    const curls = [
      Math.PI - angleAt(smoothPoints[0], smoothPoints[ids[0]], smoothPoints[ids[1]]),
      Math.PI - angleAt(smoothPoints[ids[0]], smoothPoints[ids[1]], smoothPoints[ids[2]]),
      Math.PI - angleAt(smoothPoints[ids[1]], smoothPoints[ids[2]], smoothPoints[ids[3]])
    ];
    chain.forEach((bone, index) => {
      const rest = restPose.get(bone);
      if (!rest) return;
      const target = rest.clone();
      if (index < 3) {
        const curl = THREE.MathUtils.clamp((curls[Math.min(index, 2)] - 0.10) * 0.78, 0, 1.05);
        target.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), curl));
      }
      // Interpolate rotations instead of snapping each finger to a new angle.
      bone.quaternion.slerp(target, 0.22);
    });
  }
}
