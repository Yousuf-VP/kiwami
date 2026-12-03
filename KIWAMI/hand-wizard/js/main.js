import * as THREE from "three";
import { FilesetResolver, HandLandmarker } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm";

const $ = id => document.getElementById(id);
const viewport = $("viewport");
const video = $("cameraVideo");
const button = $("cameraToggle");
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x182019);

const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 30);
camera.position.set(0, 0, 5.2);
camera.lookAt(0, 0, 0);

const renderer = new THREE.WebGLRenderer({antialias:true, alpha:false, powerPreference:"high-performance"});
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.6));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
viewport.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xf5e9d8, 0x4a3c30, 2.0));
const key = new THREE.DirectionalLight(0xffe4c2, 2.5);
key.position.set(-2.5, 3.5, 5);
scene.add(key);
const fill = new THREE.DirectionalLight(0xc4d8ff, 0.85);
fill.position.set(3, -1, 3);
scene.add(fill);

const skin = new THREE.MeshStandardMaterial({color:0xc58d68, roughness:0.78, metalness:0.0});
const skinLight = new THREE.MeshStandardMaterial({color:0xd5a17b, roughness:0.74});
const sleeveMat = new THREE.MeshStandardMaterial({color:0x514536, roughness:0.92});
const cuffMat = new THREE.MeshStandardMaterial({color:0x29251f, roughness:0.85});
const jointGeo = new THREE.SphereGeometry(1, 12, 10);
const segmentGeo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, false);

function makeSegment(parent, material, radiusA, radiusB) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusA, radiusB, 1, 12), material);
  mesh.frustumCulled = false;
  parent.add(mesh);
  return mesh;
}
function placeSegment(mesh, a, b, radiusScale=1) {
  const start = new THREE.Vector3(a.x,a.y,a.z);
  const end = new THREE.Vector3(b.x,b.y,b.z);
  const delta = new THREE.Vector3().subVectors(end,start);
  const length = Math.max(delta.length(),0.001);
  mesh.position.copy(start).add(end).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
  mesh.scale.set(radiusScale,length,radiusScale);
}
function makeLimb(parent, radius, material) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius*0.78,radius,1,16),material);
  parent.add(mesh);
  return mesh;
}

function createHand(side) {
  const group = new THREE.Group();
  scene.add(group);
  const palm = new THREE.Mesh(new THREE.SphereGeometry(1,24,18),skin);
  palm.scale.set(0.205,0.255,0.075);
  group.add(palm);

  const fingerSegments = [];
  const fingerJoints = [];
  for(let i=0;i<20;i++){
    const segment = makeSegment(group,skinLight,0.044,0.052);
    fingerSegments.push(segment);
  }
  for(let i=0;i<21;i++){
    const joint = new THREE.Mesh(jointGeo,skinLight);
    joint.scale.setScalar(i===0?0.055:0.043);
    group.add(joint);
    fingerJoints.push(joint);
  }

  const forearm = makeLimb(group,0.145,sleeveMat);
  const cuff = makeLimb(group,0.155,cuffMat);
  const cuffRing = new THREE.Mesh(new THREE.TorusGeometry(0.151,0.018,8,24),skinLight);
  group.add(cuffRing);
  return {side,group,palm,fingerSegments,fingerJoints,forearm,cuff,cuffRing,seen:false};
}

const hands = {Left:createHand("Left"),Right:createHand("Right")};
const fingerEdges = [
  [0,1],[1,2],[2,3],[3,4],
  [0,5],[5,6],[6,7],[7,8],
  [0,9],[9,10],[10,11],[11,12],
  [0,13],[13,14],[14,15],[15,16],
  [0,17],[17,18],[18,19],[19,20]
];
const smooth = {Left:null,Right:null};
let landmarker = null;
let stream = null;
let lastVideoTime = -1;
let busy = false;

function status(message){ $("status").textContent=message; }
function hideHand(hand){ hand.group.visible=false; hand.seen=false; }
function mapPoint(p, side, wrist) {
  const mirrorX = 1-p.x;
  const spread = (mirrorX-0.5)*3.35;
  const vertical = (0.54-p.y)*2.45;
  const depth = THREE.MathUtils.clamp(-p.z*1.2,-0.38,0.38);
  const sideOffset = side==="Left"?-0.08:0.08;
  return new THREE.Vector3(spread+sideOffset,vertical,depth);
}
function updateHand(hand, raw) {
  const side=hand.side;
  let filtered=smooth[side];
  if(!filtered){ filtered=raw.map(p=>({x:p.x,y:p.y,z:p.z})); smooth[side]=filtered; }
  raw.forEach((p,i)=>{
    const f=filtered[i], a=0.38;
    f.x+=(p.x-f.x)*a; f.y+=(p.y-f.y)*a; f.z+=(p.z-f.z)*a;
  });
  const points=filtered.map(p=>mapPoint(p,side,filtered[0]));
  const wrist=points[0], palmBase=points[9];
  hand.group.visible=true;
  hand.seen=true;
  hand.palm.position.copy(wrist).lerp(palmBase,0.48);
  hand.palm.position.z-=0.025;
  // Orient the palm plane to the tracked hand instead of rotating the entire model.
  const across=new THREE.Vector3().subVectors(points[17],points[5]);
  const up=new THREE.Vector3().subVectors(points[9],points[0]);
  const normal=new THREE.Vector3().crossVectors(across,up).normalize();
  const basis=new THREE.Matrix4().makeBasis(across.clone().normalize(),up.clone().normalize(),normal);
  hand.palm.quaternion.setFromRotationMatrix(basis);

  fingerEdges.forEach(([a,b],i)=>{
    placeSegment(hand.fingerSegments[i],points[a],points[b],1);
  });
  points.forEach((p,i)=>hand.fingerJoints[i].position.copy(p));

  const forearmEnd=new THREE.Vector3(wrist.x*0.72+(side==="Left"?-0.12:0.12),-1.75,Math.max(-0.05,wrist.z-0.08));
  placeSegment(hand.forearm,wrist,forearmEnd,1);
  const cuffStart=wrist.clone().lerp(forearmEnd,0.12);
  const cuffEnd=wrist.clone().lerp(forearmEnd,0.25);
  placeSegment(hand.cuff,cuffStart,cuffEnd,1);
  hand.cuffRing.position.copy(cuffStart);
  hand.cuffRing.quaternion.copy(hand.forearm.quaternion);
}

function resize(){
  const w=viewport.clientWidth||innerWidth,h=viewport.clientHeight||innerHeight;
  camera.aspect=w/h;
  camera.updateProjectionMatrix();
  renderer.setSize(w,h,false);
}
window.addEventListener("resize",resize);
resize();

async function startTracking(){
  if(busy)return;
  busy=true;
  button.disabled=true;
  status("Starting camera…");
  try{
    if(!navigator.mediaDevices?.getUserMedia) throw new Error("Camera access requires HTTPS or localhost");
    stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:"user",width:{ideal:1280},height:{ideal:720}}});
    video.srcObject=stream;
    await video.play();
    status("Loading hand tracking…");
    const vision=await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
    landmarker=await HandLandmarker.createFromOptions(vision,{
      baseOptions:{modelAssetPath:"https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",delegate:"GPU"},
      runningMode:"VIDEO",numHands:2,
      minHandDetectionConfidence:0.55,minHandPresenceConfidence:0.55,minTrackingConfidence:0.5
    });
    button.textContent="STOP TRACKING";
    button.disabled=false;
    status("Show both hands to the camera");
  }catch(error){
    console.error("HAND WIZARD camera/tracking error:",error);
    status(error.message||"Could not start hand tracking");
    if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}
    button.textContent="RETRY CAMERA";
    button.disabled=false;
    busy=false;
    return;
  }
  busy=false;
}
function stopTracking(){
  if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}
  if(landmarker){landmarker.close();landmarker=null;}
  video.pause();video.srcObject=null;
  smooth.Left=null;smooth.Right=null;
  hideHand(hands.Left);hideHand(hands.Right);
  button.textContent="START HAND TRACKING";
  status("3D hands ready · camera off");
}
button.addEventListener("click",()=>{
  if(stream) stopTracking();
  else startTracking();
});

function animate(){
  requestAnimationFrame(animate);
  if(landmarker&&video.readyState>=2&&video.currentTime!==lastVideoTime){
    lastVideoTime=video.currentTime;
    try{
      const result=landmarker.detectForVideo(video,performance.now());
      hideHand(hands.Left);hideHand(hands.Right);
      const landmarks=result.landmarks||[];
      const handedness=result.handedness||[];
      landmarks.forEach((points,index)=>{
        const label=handedness[index]?.[0]?.categoryName;
        const hand=hands[label==="Left"?"Left":"Right"];
        updateHand(hand,points);
      });
      if(landmarks.length===0)status("No hands detected · move into view");
      else if(landmarks.length===1)status("1 hand tracked · show the other");
      else status("Both hands tracked");
    }catch(error){console.warn("Hand tracking frame skipped:",error);}
  }
  renderer.render(scene,camera);
}
animate();
