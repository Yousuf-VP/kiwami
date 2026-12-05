import * as THREE from "three";
import { FilesetResolver, HandLandmarker } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm";

const viewport=document.querySelector("#viewport");
const video=document.querySelector("#cameraVideo");
const button=document.querySelector("#cameraButton");
const status=document.querySelector("#status");
const stateText=document.querySelector("#stateText");
const modeText=document.querySelector("#modeText");
const jointCount=document.querySelector("#jointCount");

const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(42,1,.1,50);
camera.position.set(0,0,8);
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});
renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.7));
renderer.setSize(viewport.clientWidth,viewport.clientHeight);
renderer.outputColorSpace=THREE.SRGBColorSpace;
viewport.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xded7ff,0x21182f,2.2));
const key=new THREE.DirectionalLight(0xffffff,2.4);key.position.set(-3,5,7);scene.add(key);
const rim=new THREE.PointLight(0x9b72ff,22,14);rim.position.set(0,1,2);scene.add(rim);

const connections=[
 [0,1],[1,2],[2,3],[3,4],
 [0,5],[5,6],[6,7],[7,8],
 [5,9],[9,10],[10,11],[11,12],
 [9,13],[13,14],[14,15],[15,16],
 [13,17],[17,18],[18,19],[19,20],[0,17]
];
const handVisuals=[];
const boneMaterial=new THREE.MeshStandardMaterial({color:0x9d83ff,emissive:0x34205f,emissiveIntensity:.8,metalness:.48,roughness:.3});
const jointMaterial=new THREE.MeshStandardMaterial({color:0xc9f4ff,emissive:0x397b9b,emissiveIntensity:.8,metalness:.35,roughness:.24});

function createHand(){
 const group=new THREE.Group();scene.add(group);
 const joints=[];
 for(let i=0;i<21;i++){
  const mesh=new THREE.Mesh(new THREE.IcosahedronGeometry(i===0?.075:.052,2),jointMaterial);
  group.add(mesh);joints.push(mesh);
 }
 const bones=[];
 for(const [a,b] of connections){
  const mesh=new THREE.Mesh(new THREE.CylinderGeometry(.022,.022,1,8),boneMaterial);
  group.add(mesh);bones.push({mesh,a,b});
 }
 handVisuals.push({group,joints,bones});
 return handVisuals[handVisuals.length-1];
}

function setHandPose(hand,points){
 const v=points.map(p=>new THREE.Vector3(p.x,p.y,p.z));
 hand.joints.forEach((joint,i)=>joint.position.copy(v[i]));
 hand.bones.forEach(({mesh,a,b})=>{
  const start=v[a],end=v[b],delta=end.clone().sub(start);
  mesh.position.copy(start).add(end).multiplyScalar(.5);
  mesh.scale.set(1,Math.max(.001,delta.length()),1);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
 });
}

function demoHand(offset){
 const p=Array.from({length:21},()=>({x:0,y:0,z:0}));
 const wrist={x:offset,y:-.72,z:0};p[0]=wrist;
 const fingers=[
  {ids:[1,2,3,4],x:-.48,y:-.36,dx:-.13,dy:.17},
  {ids:[5,6,7,8],x:-.30,y:-.05,dx:-.045,dy:.22},
  {ids:[9,10,11,12],x:-.10,y:0,dx:-.015,dy:.25},
  {ids:[13,14,15,16],x:.12,y:-.02,dx:.025,dy:.22},
  {ids:[17,18,19,20],x:.32,y:-.12,dx:.045,dy:.18}
 ];
 for(const f of fingers){
  f.ids.forEach((id,i)=>p[id]={x:offset+f.x+f.dx*i,y:f.y+f.dy*i-.2,z:0});
 }
 p[1]={x:offset-.36,y:-.42,z:0};
 p[2]={x:offset-.43,y:-.30,z:0};
 p[3]={x:offset-.50,y:-.20,z:0};
 p[4]={x:offset-.56,y:-.11,z:0};
 return p;
}

function landmarkPoints(landmarks){
 return landmarks.map(p=>({
  x:(p.x-.5)*4.6,
  y:(.5-p.y)*3.15,
  z:-p.z*1.2
 }));
}

const left=createHand(),right=createHand();
left.group.position.x=-1.2;right.group.position.x=1.2;
setHandPose(left,demoHand(-1.15));
setHandPose(right,demoHand(1.15));
left.group.rotation.z=.12;right.group.rotation.z=-.12;

let landmarker=null,stream=null,lastVideoTime=-1,detecting=false;
async function enableCamera(){
 if(detecting)return;
 detecting=true;button.disabled=true;status.textContent="Requesting camera permission…";
 try{
  stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:"user",width:{ideal:1280},height:{ideal:720}}});
  video.srcObject=stream;await video.play();
  status.textContent="Loading hand landmark detector…";
  const files=await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
  landmarker=await HandLandmarker.createFromOptions(files,{
   baseOptions:{modelAssetPath:"https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",delegate:"GPU"},
   runningMode:"VIDEO",numHands:2,minHandDetectionConfidence:.55,minHandPresenceConfidence:.55,minTrackingConfidence:.5
  });
  button.textContent="STOP CAMERA";status.textContent="Camera active — show one or both hands.";
  stateText.textContent="CAMERA ACTIVE";modeText.textContent="LIVE TRACKING";
 }catch(error){
  console.error("Hand Wizard camera:",error);
  status.textContent=error.message||"Camera could not start.";
  if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;
  button.textContent="RETRY CAMERA";
 }finally{detecting=false;button.disabled=false;}
}
function disableCamera(){
 if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;
 if(landmarker)landmarker.close();landmarker=null;
 video.pause();video.srcObject=null;
 setHandPose(left,demoHand(-1.15));setHandPose(right,demoHand(1.15));
 button.textContent="ENABLE CAMERA";status.textContent="Static skeleton preview — camera is off.";
 stateText.textContent="DEMO SKELETON";modeText.textContent="STATIC PREVIEW";
}
button.addEventListener("click",()=>{if(stream)disableCamera();else enableCamera();});

function resize(){
 const w=viewport.clientWidth||innerWidth,h=viewport.clientHeight||innerHeight;
 camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h);
}
addEventListener("resize",resize);

function animate(){
 requestAnimationFrame(animate);
 if(landmarker&&video.readyState>=2&&video.currentTime!==lastVideoTime){
  lastVideoTime=video.currentTime;
  const result=landmarker.detectForVideo(video,performance.now());
  const found=result.landmarks||[];
  if(found.length){
   const visuals=[left,right];
   found.slice(0,2).forEach((landmarks,i)=>{
    visuals[i].group.visible=true;
    setHandPose(visuals[i],landmarkPoints(landmarks));
    visuals[i].group.position.x=0;
   });
   if(found.length===1)right.group.visible=false;
   status.textContent=found.length===2?"Both hands tracked.":"One hand tracked.";
   jointCount.textContent=found.length+" × 21";
  }else{
   left.group.visible=false;right.group.visible=false;
   status.textContent="No hands detected — move your hands into camera view.";
   jointCount.textContent="0";
  }
 }
 renderer.render(scene,camera);
}
resize();animate();
