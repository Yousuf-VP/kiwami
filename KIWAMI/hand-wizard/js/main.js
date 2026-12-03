import * as THREE from "three";
import { FBXLoader } from "https://cdn.jsdelivr.net/npm/three@0.160.1/examples/jsm/loaders/FBXLoader.js";
import { FilesetResolver, HandLandmarker } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm";

const $ = id => document.getElementById(id);
const viewport = $("viewport");
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x17251b);
scene.fog = new THREE.Fog(0x17251b, 5, 18);

const camera = new THREE.PerspectiveCamera(43, 1, 0.01, 80);
camera.position.set(0, 0, 0);
camera.lookAt(0, 0, -1);
scene.add(camera);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.setSize(viewport.clientWidth, viewport.clientHeight);
viewport.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xe7f2d8, 0x4b5b3f, 1.65));
const keyLight = new THREE.DirectionalLight(0xffe2b8, 2.4);
keyLight.position.set(-2.5, 4, 3);
scene.add(keyLight);
const fillLight = new THREE.DirectionalLight(0xb9d7ff, 1.0);
fillLight.position.set(3, 1, -2);
scene.add(fillLight);
const warmRim = new THREE.PointLight(0xe4b978, 4, 5);
warmRim.position.set(0.2, 0.5, -1.2);
camera.add(warmRim);

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(30, 30),
  new THREE.MeshStandardMaterial({ color: 0x253c2a, roughness: 0.98 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.set(0, -1.35, -3.5);
scene.add(floor);

const $status = $("modelStatus");
const toast = message => {
  $("toast").textContent = message;
  $("toast").classList.add("show");
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => $("toast").classList.remove("show"), 2600);
};

let model = null;
let handLandmarker = null;
let cameraStream = null;
let lastVideoTime = -1;
let lastInferenceAt = 0;
let fpsFrames = 0;
let fpsStarted = performance.now();
let fps = 0;
const bones = new Map();
const roots = {};
const fingerBones = { Left: {}, Right: {} };
const rootRest = {};
const fingerRest = { Left: {}, Right: {} };
const activeSides = new Set();
const fingerSpecs = [
  { name: "Thumb", landmarks: [1, 2, 3, 4] },
  { name: "Index", landmarks: [5, 6, 7, 8] },
  { name: "Middle", landmarks: [9, 10, 11, 12] },
  { name: "Ring", landmarks: [13, 14, 15, 16] },
  { name: "Pinky", landmarks: [17, 18, 19, 20] }
];

function setModelStatus(message, ready = false) {
  $status.innerHTML = "<i></i> " + message;
  $status.classList.toggle("ready", ready);
  $("assetState").textContent = ready ? "READY" : "LOADING";
  $("assetState").style.color = ready ? "#9bb98a" : "#d8b77a";
}

function updateRigReadout() {
  const left = Object.keys(fingerBones.Left).length;
  const right = Object.keys(fingerBones.Right).length;
  const lines = [
    "Skeleton nodes: " + bones.size,
    "Left finger chains: " + left + " / 5",
    "Right finger chains: " + right + " / 5",
    "Hand roots: " + Object.keys(roots).filter(k => roots[k]).length + " / 2",
    "Animation clips: " + (model?.animations?.length || 0),
    "",
    "Rig source: uploaded FBX",
    "Retargeting: webcam landmark prototype"
  ];
  $("rigReadout").textContent = lines.join("\n");
  $("boneCount").textContent = bones.size || "—";
  $("fingerCount").textContent = (left + right) * 4 || "—";
}

function findBone(name) {
  return bones.get(name) || [...bones.values()].find(b => b.name.toLowerCase() === name.toLowerCase()) || null;
}

function configureFingerRig(side) {
  for (const spec of fingerSpecs) {
    const chain = [];
    for (let segment = 1; segment <= 4; segment++) {
      const bone = findBone("J_" + side + "_Hand" + spec.name + segment);
      if (bone) {
        chain.push(bone);
        fingerRest[side][bone.name] = {
          quaternion: bone.quaternion.clone(),
          rotation: bone.rotation.clone()
        };
      }
    }
    if (chain.length) fingerBones[side][spec.name] = { bones: chain, landmarks: spec.landmarks };
  }
}

function configureRoot(side) {
  const root = findBone("J_" + side + "_Hand");
  if (!root) return;
  roots[side] = root;
  rootRest[side] = {
    position: root.position.clone(),
    quaternion: root.quaternion.clone(),
    scale: root.scale.clone()
  };
}

function prepareModel(object) {
  model = object;
  model.name = "HAND_WIZARD_VR_HANDS";
  model.traverse(child => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      child.frustumCulled = false;
      if (child.material) {
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        materials.forEach(material => {
          material.side = THREE.DoubleSide;
          material.needsUpdate = true;
        });
      }
      $("meshCount").textContent = Number($("meshCount").textContent === "—" ? 0 : $("meshCount").textContent) + 1;
    }
    if (child.isBone) bones.set(child.name, child);
  });

  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxSpan = Math.max(size.x, size.y * 0.8, size.z * 0.45, 0.001);
  const scale = 1.08 / maxSpan;
  model.scale.setScalar(scale);
  model.position.set(-center.x * scale, -center.y * scale - 0.11, -center.z * scale - 0.92);
  camera.add(model);
  model.updateMatrixWorld(true);

  configureRoot("Left");
  configureRoot("Right");
  configureFingerRig("Left");
  configureFingerRig("Right");

  $("cameraToggle").disabled = false;
  $("cameraToggle").textContent = "ENABLE TWO-HAND TRACKING";
  updateRigReadout();
  setModelStatus("FBX MODEL READY", true);
  toast("Your VR hands are loaded into HAND WIZARD.");
}

function loadHands() {
  const url = new URL("../../assets/Free%2BPack%2B-%2BVR%2BHands%2B(%2BRigged%2B).fbx", import.meta.url);
  new FBXLoader().load(
    url.href,
    prepareModel,
    event => {
      if (event.total) setModelStatus("LOADING FBX " + Math.round(event.loaded / event.total * 100) + "%");
    },
    error => {
      console.error("HAND WIZARD FBX load failed:", error);
      setModelStatus("FBX LOAD FAILED");
      $("assetState").textContent = "ERROR";
      $("rigReadout").textContent = "Could not load the FBX. Check that the file is available at KIWAMI/assets and that the deployed path preserves the encoded filename.\n\n" + (error?.message || "Unknown loading error.");
      toast("The hand model could not load. Check the browser console.");
    }
  );
}

function palmRoll(landmarks) {
  return Math.atan2(landmarks[5].y - landmarks[17].y, landmarks[5].x - landmarks[17].x);
}

function jointCurl(points, previousIndex, jointIndex, nextIndex) {
  const a = new THREE.Vector3(
    points[previousIndex].x - points[jointIndex].x,
    points[previousIndex].y - points[jointIndex].y,
    points[previousIndex].z - points[jointIndex].z
  );
  const b = new THREE.Vector3(
    points[nextIndex].x - points[jointIndex].x,
    points[nextIndex].y - points[jointIndex].y,
    points[nextIndex].z - points[jointIndex].z
  );
  const denominator = Math.max(1e-6, a.length() * b.length());
  const angle = Math.acos(THREE.MathUtils.clamp(a.dot(b) / denominator, -1, 1));
  return THREE.MathUtils.clamp(Math.PI - angle, 0, 1.65);
}

function updateRoot(side, landmarks) {
  const root = roots[side];
  if (!root || !rootRest[side]) return;
  const wrist = landmarks[0];
  const desiredCameraPosition = new THREE.Vector3(
    (0.5 - wrist.x) * 0.92,
    (0.5 - wrist.y) * 0.66 - 0.06,
    -0.88
  );
  root.parent?.updateWorldMatrix(true, false);
  const local = desiredCameraPosition.clone();
  root.parent?.worldToLocal(local);
  root.position.copy(local);
  root.quaternion.copy(rootRest[side].quaternion);
  const roll = THREE.MathUtils.clamp(-palmRoll(landmarks) * 0.55, -0.55, 0.55);
  root.rotateZ(roll);
}

function updateFingerPose(side, landmarks) {
  const wrist = landmarks[0];
  for (const spec of fingerSpecs) {
    const rig = fingerBones[side][spec.name];
    if (!rig) continue;
    const ids = spec.landmarks;
    const curls = [
      jointCurl(landmarks, spec.name === "Thumb" ? 0 : 0, ids[0], ids[1]),
      jointCurl(landmarks, ids[0], ids[1], ids[2]),
      jointCurl(landmarks, ids[1], ids[2], ids[3])
    ];
    rig.bones.forEach((bone, index) => {
      const rest = fingerRest[side][bone.name];
      if (!rest) return;
      const amount = curls[Math.min(index, 2)] * (side === "Left" ? -0.72 : 0.72);
      bone.quaternion.copy(rest.quaternion);
      if (index < 3) bone.rotateX(amount);
    });
  }
}

function resetSide(side) {
  if (roots[side] && rootRest[side]) {
    roots[side].position.copy(rootRest[side].position);
    roots[side].quaternion.copy(rootRest[side].quaternion);
    roots[side].scale.copy(rootRest[side].scale);
  }
  for (const rig of Object.values(fingerBones[side])) {
    rig.bones.forEach(bone => {
      const rest = fingerRest[side][bone.name];
      if (rest) bone.quaternion.copy(rest.quaternion);
    });
  }
  activeSides.delete(side);
  $(side === "Left" ? "leftDot" : "rightDot").classList.remove("active");
  $(side === "Left" ? "leftState" : "rightState").textContent = "Not detected";
}

function setHandActive(side, landmarks) {
  activeSides.add(side);
  $(side === "Left" ? "leftDot" : "rightDot").classList.add("active");
  $(side === "Left" ? "leftState" : "rightState").textContent = "Tracking live";
  updateRoot(side, landmarks);
  updateFingerPose(side, landmarks);
}

async function enableCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    toast("Camera access requires HTTPS or localhost in a supported browser.");
    return;
  }
  $("cameraToggle").disabled = true;
  $("cameraToggle").textContent = "STARTING CAMERA…";
  try {
    if (!handLandmarker) {
      const vision = await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
      const modelAssetPath = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
      const options = {
        baseOptions: { modelAssetPath, delegate: "GPU" },
        runningMode: "VIDEO",
        numHands: 2,
        minHandDetectionConfidence: 0.58,
        minHandPresenceConfidence: 0.58,
        minTrackingConfidence: 0.52
      };
      try {
        handLandmarker = await HandLandmarker.createFromOptions(vision, options);
      } catch (gpuError) {
        console.warn("HAND WIZARD GPU delegate unavailable; trying CPU.", gpuError);
        options.baseOptions.delegate = "CPU";
        handLandmarker = await HandLandmarker.createFromOptions(vision, options);
      }
    }

    cameraStream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: "user" }, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30, max: 30 } }
    });
    const video = $("cameraVideo");
    video.srcObject = cameraStream;
    await video.play();
    $("previewVideo").srcObject = cameraStream;
    await $("previewVideo").play();
    $("cameraPreview").hidden = false;
    $("cameraToggle").textContent = "DISABLE TRACKING";
    $("trackingStatus").textContent = "DETECTING HANDS";
    toast("Camera connected. Show both hands to the webcam.");
  } catch (error) {
    console.error("HAND WIZARD camera setup failed:", error);
    toast(error.name === "NotAllowedError" ? "Camera permission was denied." : "Could not start the camera: " + error.message);
    $("cameraToggle").textContent = "ENABLE TWO-HAND TRACKING";
  } finally {
    $("cameraToggle").disabled = false;
  }
}

function disableCamera() {
  cameraStream?.getTracks().forEach(track => track.stop());
  cameraStream = null;
  $("cameraVideo").srcObject = null;
  $("previewVideo").srcObject = null;
  $("cameraPreview").hidden = true;
  for (const side of ["Left", "Right"]) resetSide(side);
  $("trackingStatus").textContent = "CAMERA OFFLINE";
  $("cameraToggle").textContent = "ENABLE TWO-HAND TRACKING";
}

function detectHands() {
  const video = $("cameraVideo");
  if (!cameraStream || !handLandmarker || video.readyState < 2 || video.currentTime === lastVideoTime) return;
  const now = performance.now();
  if (now - lastInferenceAt < 1000 / 30) return;
  lastInferenceAt = now;
  lastVideoTime = video.currentTime;

  let result;
  try {
    result = handLandmarker.detectForVideo(video, now);
  } catch (error) {
    console.warn("HAND WIZARD tracking frame skipped:", error);
    return;
  }

  const seen = new Set();
  for (let i = 0; i < result.landmarks.length; i++) {
    const category = result.handedness[i]?.[0]?.categoryName;
    const side = category === "Left" ? "Right" : category === "Right" ? "Left" : null;
    if (!side) continue;
    seen.add(side);
    setHandActive(side, result.landmarks[i]);
  }

  for (const side of ["Left", "Right"]) {
    if (!seen.has(side) && activeSides.has(side)) resetSide(side);
  }
  $("trackingStatus").textContent = seen.size ? seen.size + " / 2 HANDS TRACKED" : "SHOW YOUR HANDS TO CAMERA";
}

$("cameraToggle").addEventListener("click", () => {
  if (cameraStream) disableCamera();
  else enableCamera();
});
$("recenterButton").addEventListener("click", () => {
  for (const side of ["Left", "Right"]) resetSide(side);
  toast("Hand rig returned to its original pose.");
});
$("poseButton").addEventListener("click", () => {
  for (const side of ["Left", "Right"]) {
    for (const rig of Object.values(fingerBones[side])) {
      rig.bones.forEach(bone => {
        const rest = fingerRest[side][bone.name];
        if (rest) bone.quaternion.copy(rest.quaternion);
      });
    }
  }
  toast("Finger pose reset.");
});

function animate(now) {
  requestAnimationFrame(animate);
  detectHands();
  fpsFrames++;
  if (now - fpsStarted >= 700) {
    fps = Math.round(fpsFrames * 1000 / (now - fpsStarted));
    $("fpsReadout").textContent = fps + " FPS";
    fpsFrames = 0;
    fpsStarted = now;
  }
  renderer.render(scene, camera);
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (cameraStream) disableCamera();
  } else {
    lastVideoTime = -1;
  }
});

window.addEventListener("resize", () => {
  const width = Math.max(1, viewport.clientWidth);
  const height = Math.max(1, viewport.clientHeight);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
});

loadHands();
requestAnimationFrame(animate);
