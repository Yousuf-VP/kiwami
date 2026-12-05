import * as THREE from "three";
import { createProceduralArmPair } from "./procedural-arms.js";
import { FilesetResolver, HandLandmarker } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm";

const $ = id => document.getElementById(id);
const viewport = $("viewport");
const video = $("cameraVideo");
const button = $("cameraToggle");

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x10131f);
const camera = new THREE.PerspectiveCamera(58, 1, 0.05, 40);
camera.position.set(0, 0, 0);
camera.lookAt(0, 0, -1);
scene.add(camera);

// Arcane chamber
const environment = new THREE.Group();
scene.add(environment);
const floor = new THREE.Mesh(new THREE.CircleGeometry(8, 64), new THREE.MeshStandardMaterial({color:0x171a35, roughness:0.82, metalness:0.18}));
floor.rotation.x = -Math.PI / 2;
floor.position.set(0, -2.35, -4);
environment.add(floor);
const portal = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.035, 12, 96), new THREE.MeshBasicMaterial({color:0x8d69ff}));
portal.position.set(0, 0.05, -7.5);
environment.add(portal);
const portalInner = new THREE.Mesh(new THREE.CircleGeometry(1.31, 64), new THREE.MeshBasicMaterial({color:0x17102d, transparent:true, opacity:0.72, side:THREE.DoubleSide}));
portalInner.position.set(0, 0.05, -7.53);
environment.add(portalInner);
const motePositions = new Float32Array(150 * 3);
for(let i=0;i<150;i++){
  motePositions[i*3]=(Math.random()-0.5)*13;
  motePositions[i*3+1]=(Math.random()-0.35)*7;
  motePositions[i*3+2]=-1-Math.random()*12;
}
const moteGeometry = new THREE.BufferGeometry();
moteGeometry.setAttribute("position",new THREE.BufferAttribute(motePositions,3));
const motes = new THREE.Points(moteGeometry,new THREE.PointsMaterial({color:0xb7a2ff,size:0.035,transparent:true,opacity:0.8}));
environment.add(motes);
const portalLight = new THREE.PointLight(0x8060ff, 3.2, 12);
portalLight.position.set(0,0.3,-6);
environment.add(portalLight);

const renderer = new THREE.WebGLRenderer({antialias:true, alpha:false, powerPreference:"high-performance"});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
viewport.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xf5eee1,0x40382f,1.9));
const keyLight = new THREE.DirectionalLight(0xffe5c8,2.2);
keyLight.position.set(-2.5,3.5,5);
scene.add(keyLight);
const fillLight = new THREE.DirectionalLight(0xc8d8ff,0.75);
fillLight.position.set(3,-1,3);
scene.add(fillLight);

// Everything below is generated geometry. No FBX, GLTF, hand model, or external arm asset.
const sleeveMaterial = new THREE.MeshStandardMaterial({color:0x292044, roughness:0.68, metalness:0.16});
const skinMaterial = new THREE.MeshStandardMaterial({color:0xc58b68, roughness:0.82});
const gloveMaterial = new THREE.MeshStandardMaterial({color:0x33264e, roughness:0.58, metalness:0.12});
const cuffMaterial = new THREE.MeshStandardMaterial({color:0x9a7aff, roughness:0.32, metalness:0.55, emissive:0x321477, emissiveIntensity:0.5});
const runeMaterial = new THREE.MeshBasicMaterial({color:0xb7a0ff});
let armSystem = null;
const smoothed = {Left:null, Right:null};
let landmarker = null;
let stream = null;
let busy = false;
let lastVideoTime = -1;

const fingerChains = [
  [1,2,3,4], [5,6,7,8], [9,10,11,12], [13,14,15,16], [17,18,19,20]
];

function status(message){ $("status").textContent = message; }

function defaultLandmarks(side){
  const sign = side === "Left" ? -1 : 1;
  const points = Array.from({length:21},()=>({x:0.5-sign*0.2,y:0.65,z:0}));
  const baseX = 0.5 + sign*0.18;
  points[0]={x:baseX,y:0.78,z:0};
  const fingerBases=[[-0.105,0.04],[-0.075,-0.02],[-0.025,-0.04],[0.03,-0.02],[0.08,0.015]];
  fingerChains.forEach((ids,index)=>{
    const [dx,dy]=fingerBases[index];
    const lengths=index===0?[-0.04,-0.08,-0.12,-0.15]:[0.04,0.10,0.16,0.21];
    ids.forEach((id,j)=>{points[id]={x:baseX+sign*(dx+(index===0?lengths[j]:dx*0.2)),y:0.65-dy-lengths[j],z:0};});
  });
  return points;
}

function landmarkToView(point){
  return new THREE.Vector3((point.x-0.5)*2.45,(0.5-point.y)*1.85,-1.35-point.z*0.7);
}

function updateHand(side, rawPoints){
  let points=smoothed[side];
  if(!points){
    points=rawPoints.map(p=>({x:p.x,y:p.y,z:p.z}));
    smoothed[side]=points;
  }else{
    rawPoints.forEach((p,i)=>{
      points[i].x+=(p.x-points[i].x)*0.38;
      points[i].y+=(p.y-points[i].y)*0.38;
      points[i].z+=(p.z-points[i].z)*0.38;
    });
  }
  const wrist=points[0];
  const sign=side==="Left"?-1:1;
  const arm=armSystem?.arms[side];
  if(arm){
    // Translate the complete skinned arm in first-person camera space from the tracked wrist.
    arm.root.position.x=THREE.MathUtils.damp(arm.root.position.x, (wrist.x-.5)*1.5+sign*.22, 10, 1/60);
    arm.root.position.y=THREE.MathUtils.damp(arm.root.position.y, (0.5-wrist.y)*1.0+.374, 10, 1/60);
    arm.root.position.z=-.82-wrist.z*.25;
  }
  // Estimate finger flex from landmark joint angles; use it to drive the custom skeleton.
  const flex=[];
  for(let f=0;f<5;f++){
    const ids=fingerChains[f];
    const a=points[ids[0]], b=points[ids[1]], c=points[ids[2]], d=points[ids[3]];
    const v1={x:a.x-b.x,y:a.y-b.y,z:a.z-b.z};
    const v2={x:c.x-b.x,y:c.y-b.y,z:c.z-b.z};
    const dot=v1.x*v2.x+v1.y*v2.y+v1.z*v2.z;
    const mag=Math.max(1e-5,Math.hypot(v1.x,v1.y,v1.z)*Math.hypot(v2.x,v2.y,v2.z));
    const angle=Math.acos(THREE.MathUtils.clamp(dot/mag,-1,1));
    flex.push(THREE.MathUtils.clamp((Math.PI-angle)/2.2,0,1));
  }
  const grip=flex.slice(1).reduce((a,b)=>a+b,0)/4;
  armSystem?.updateHandPose(side,grip,flex[1],flex[0]);
}

function initializeHands(){
  armSystem=createProceduralArmPair(camera);
  updateHand("Left",defaultLandmarks("Left"));
  updateHand("Right",defaultLandmarks("Right"));
  button.disabled=false;
  button.textContent="START HAND TRACKING";
  status("Custom skinned arms ready · no hand model assets");
}

function resize(){
  const width=viewport.clientWidth||window.innerWidth;
  const height=viewport.clientHeight||window.innerHeight;
  camera.aspect=width/height;
  camera.updateProjectionMatrix();
  renderer.setSize(width,height,false);
}
window.addEventListener("resize",resize);
resize();

async function startTracking(){
  if(busy||!armSystem?.arms?.Left||!armSystem?.arms?.Right) return;
  busy=true;
  button.disabled=true;
  status("Starting camera…");
  try{
    if(!navigator.mediaDevices?.getUserMedia) throw new Error("Camera access requires HTTPS or localhost");
    stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:"user",width:{ideal:1280},height:{ideal:720}}});
    video.srcObject=stream;
    await video.play();
    status("Preparing two-hand tracking…");
    const vision=await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
    landmarker=await HandLandmarker.createFromOptions(vision,{
      baseOptions:{
        modelAssetPath:"https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
        delegate:"GPU"
      },
      runningMode:"VIDEO",
      numHands:2,
      minHandDetectionConfidence:0.55,
      minHandPresenceConfidence:0.55,
      minTrackingConfidence:0.5
    });
    button.textContent="STOP HAND TRACKING";
    button.disabled=false;
    status("Show both hands to the camera");
  }catch(error){
    console.error("HAND WIZARD tracking error:",error);
    status(error.message||"Could not start hand tracking");
    if(stream) stream.getTracks().forEach(track=>track.stop());
    stream=null;
    button.textContent="RETRY CAMERA";
    button.disabled=false;
  }
  busy=false;
}

function stopTracking(){
  if(stream) stream.getTracks().forEach(track=>track.stop());
  stream=null;
  if(landmarker) landmarker.close();
  landmarker=null;
  video.pause();
  video.srcObject=null;
  smoothed.Left=null;
  smoothed.Right=null;
  updateHand("Left",defaultLandmarks("Left"));
  updateHand("Right",defaultLandmarks("Right"));
  button.textContent="START HAND TRACKING";
  status("Custom-built hands ready · camera off");
}

button.addEventListener("click",()=>{if(stream)stopTracking();else startTracking();});

function animate(){
  requestAnimationFrame(animate);
  if(landmarker&&video.readyState>=2&&video.currentTime!==lastVideoTime){
    lastVideoTime=video.currentTime;
    try{
      const result=landmarker.detectForVideo(video,performance.now());
      const landmarks=result.landmarks||[];
      const handedness=result.handedness||[];
      const seen=new Set();
      landmarks.forEach((points,index)=>{
        const label=handedness[index]?.[0]?.categoryName==="Left"?"Left":"Right";
        seen.add(label);
        updateHand(label,points);
      });
      if(landmarks.length===0) status("No hands detected · move into view");
      else if(landmarks.length===1) status("1 hand tracked · show your other hand");
      else status("Both custom hands tracking");
    }catch(error){console.warn("Hand tracking frame skipped:",error);}
  }
  motes.rotation.y+=0.00035;
  portal.rotation.z+=0.00018;
  renderer.render(scene,camera);
}

initializeHands();
animate();
