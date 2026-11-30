import * as THREE from "three";
import RAPIER from "@dimforge/rapier3d-compat";
import { FilesetResolver, HandLandmarker } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm";

const $ = id => document.getElementById(id), viewport = $("viewport");
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x111b2a);
scene.fog = new THREE.Fog(0x111b2a, 24, 78);
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, .1, 140);
camera.position.set(0, 5.2, 13.5);
camera.lookAt(0, 2.1, 0);

const renderer = new THREE.WebGLRenderer({ antialias:true, powerPreference:"high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
viewport.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xd7edff, 0x283344, 2.05));
const keyLight = new THREE.DirectionalLight(0xfff3df, 3.2);
keyLight.position.set(-7, 13, 8);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1536, 1536);
scene.add(keyLight);
const rimLight = new THREE.PointLight(0x55dfff, 85, 35);
rimLight.position.set(7, 7, -7);
scene.add(rimLight);
const warmLight = new THREE.PointLight(0xffa66b, 35, 24);
warmLight.position.set(-8, 4, 3);
scene.add(warmLight);

const floor = new THREE.Mesh(new THREE.PlaneGeometry(100,100), new THREE.MeshStandardMaterial({color:0x344252,roughness:.88,metalness:.08}));
floor.rotation.x = -Math.PI/2;
floor.position.y = -.16;
floor.receiveShadow = true;
scene.add(floor);
const grid = new THREE.GridHelper(100,100,0x68859b,0x43576b);
grid.position.y = -.145;
scene.add(grid);
for(let i=-4;i<=4;i++){
 const p=new THREE.Mesh(new THREE.BoxGeometry(.16,3.5,.16),new THREE.MeshStandardMaterial({color:0x536779,metalness:.58,roughness:.34}));
 p.position.set(i*4,1.6,-12);p.castShadow=true;scene.add(p);
}
for(let i=-3;i<=3;i++){
 const beam=new THREE.Mesh(new THREE.BoxGeometry(.12,.12,15),new THREE.MeshStandardMaterial({color:0x536779,metalness:.45,roughness:.4}));
 beam.position.set(i*5,3.5,-5);scene.add(beam);
}

let world, handLandmarker, stream=null, lastVideoTime=-1, paused=false;
let fpsWindow=performance.now(), frameCount=0, selected=null, serial=0;
const objects=[];
const hands={Left:null,Right:null};
const grabs={Left:null,Right:null,Mouse:null};
const raycaster=new THREE.Raycaster(), pointer=new THREE.Vector2();
const up=new THREE.Vector3(0,1,0);
const v3=(x,y,z)=>new THREE.Vector3(x,y,z);
const clamp=(v,a,b)=>THREE.MathUtils.clamp(v,a,b);
const fingerChains=[[1,2,3,4],[5,6,7,8],[9,10,11,12],[13,14,15,16],[17,18,19,20]];
const palmBoundary=[0,5,9,13,17];
const handMaterial=new THREE.MeshStandardMaterial({
 color:0xb8c0c8,roughness:.48,metalness:.08,side:THREE.DoubleSide
});
const handAccentMaterial=new THREE.MeshStandardMaterial({
 color:0x9faab5,roughness:.52,metalness:.06,side:THREE.DoubleSide
});

function cameraBasis(){
 const forward=camera.getWorldDirection(new THREE.Vector3()).normalize();
 const right=new THREE.Vector3().crossVectors(forward,camera.up).normalize();
 const cameraUp=new THREE.Vector3().crossVectors(right,forward).normalize();
 return {forward,right,cameraUp};
}

// Estimate camera-to-hand distance from apparent palm width. MediaPipe's Z
// supplies local finger depth; neither is treated as true sensor depth.
function estimateHandDepth(landmarks){
 const dx=landmarks[5].x-landmarks[17].x;
 const dy=landmarks[5].y-landmarks[17].y;
 const palmWidth=Math.max(.035,Math.hypot(dx,dy));
 // NORMAL depth: a larger palm image means the real hand is closer,
 // so the virtual hand moves toward the virtual camera (smaller depth).
 return clamp((.17/palmWidth)*12,8.5,14.5);
}
function mapLandmark(p,depth,basis){
 const localDepth=clamp(depth+p.z*9.5,7.8,15.2);
 const halfHeight=localDepth*Math.tan(THREE.MathUtils.degToRad(camera.fov*.5));
 const halfWidth=halfHeight*camera.aspect;
 // Match the mirrored selfie preview so virtual motion follows the user's view.
 const x=(p.x-.5)*2*halfWidth;
 const y=(.5-p.y)*2*halfHeight;
 return camera.position.clone()
  .addScaledVector(basis.forward,localDepth)
  .addScaledVector(basis.right,x)
  .addScaledVector(basis.cameraUp,y);
}

function makeCapsule(radius=.04){
 const geometry=new THREE.CylinderGeometry(.82,1,1,12,1);
 const mesh=new THREE.Mesh(geometry,handMaterial);
 mesh.castShadow=true;
 mesh.receiveShadow=true;
 mesh.userData.radius=radius;
 return mesh;
}
function placeCapsule(mesh,a,b,radius){
 const delta=b.clone().sub(a),length=delta.length();
 if(length<.0001){mesh.visible=false;return}
 mesh.visible=true;
 mesh.position.copy(a).add(b).multiplyScalar(.5);
 mesh.quaternion.setFromUnitVectors(up,delta.normalize());
 // The tapered cylinder meets the rounded landmark joints at both ends.
 mesh.scale.set(radius,length,radius);
}
function makePalmGeometry(){
 const geometry=new THREE.BufferGeometry();
 const count=palmBoundary.length;
 const positions=new Float32Array((count*2+2)*3);
 const indices=[];
 const centerFront=count*2,centerBack=centerFront+1;
 for(let i=0;i<count;i++){
  const next=(i+1)%count;
  indices.push(centerFront,i,next);
  indices.push(centerBack,count+next,count+i);
  indices.push(i,count+i,count+next,i,count+next,next);
 }
 geometry.setAttribute("position",new THREE.BufferAttribute(positions,3));
 geometry.setIndex(indices);
 return geometry;
}
function updatePalmGeometry(hand,points){
 const count=palmBoundary.length;
 const boundary=palmBoundary.map(i=>points[i]);
 const center=boundary.reduce((a,p)=>a.add(p.clone()),new THREE.Vector3()).multiplyScalar(1/count);
 const normal=new THREE.Vector3().crossVectors(boundary[1].clone().sub(boundary[0]),boundary[2].clone().sub(boundary[0])).normalize();
 if(normal.lengthSq()<.1)normal.set(0,0,1);
 const frontOffset=normal.clone().multiplyScalar(.045);
 const backOffset=normal.clone().multiplyScalar(-.045);
 const attr=hand.palmGeometry.attributes.position;
 for(let i=0;i<count;i++){
  attr.setXYZ(i,boundary[i].x+frontOffset.x,boundary[i].y+frontOffset.y,boundary[i].z+frontOffset.z);
  attr.setXYZ(count+i,boundary[i].x+backOffset.x,boundary[i].y+backOffset.y,boundary[i].z+backOffset.z);
 }
 attr.setXYZ(count*2,center.x+frontOffset.x,center.y+frontOffset.y,center.z+frontOffset.z);
 attr.setXYZ(count*2+1,center.x+backOffset.x,center.y+backOffset.y,center.z+backOffset.z);
 attr.needsUpdate=true;
 hand.palmGeometry.computeVertexNormals();
 hand.palmGeometry.computeBoundingSphere();
}
function makeHand(function makeHand(label){
 const group=new THREE.Group();
 const palmGeometry=makePalmGeometry();
 const palm=new THREE.Mesh(palmGeometry,handMaterial);
 palm.castShadow=true;palm.receiveShadow=true;group.add(palm);
 // A softly rounded dorsal shell restores the complete VR-style hand silhouette.
 const palmShell=new THREE.Mesh(new THREE.SphereGeometry(1,32,24),handAccentMaterial);
 palmShell.castShadow=true;palmShell.receiveShadow=true;group.add(palmShell);

 const bones=[];
 for(const chain of fingerChains){
  for(let i=0;i<chain.length-1;i++){
   const radius=i===0?.052:.038;
   const bone=makeCapsule(radius);
   group.add(bone);bones.push({mesh:bone,a:chain[i],b:chain[i+1],radius});
  }
 }
 const thumbBase=makeCapsule(.043);group.add(thumbBase);
 bones.push({mesh:thumbBase,a:0,b:1,radius:.043});
 const joints=Array.from({length:21},(_,i)=>{
  const joint=new THREE.Mesh(new THREE.SphereGeometry(i===0?.055:.038,16,12),handMaterial);
  joint.castShadow=true;joint.receiveShadow=true;group.add(joint);return joint;
 });
 const forearm=makeCapsule(.105);group.add(forearm);
 scene.add(group);
 return {
  label,group,palm,palmGeometry,palmShell,bones,joints,forearm,
  points:Array.from({length:21},()=>v3(0,0,0)),
  rawPoints:Array.from({length:21},()=>v3(0,0,0)),
  filterStates:Array.from({length:21},()=>({derivative:v3(0,0,0)})),
  palmCenter:v3(0,0,0),interactionPoint:v3(0,0,0),
  velocity:v3(0,0,0),depth:11.5,lastTime:0,
  pinchMetric:1,pinching:false,open:false,visible:false
 };
}
function drawHand(hand,landmarks,now){
 const basis=cameraBasis();
 const normalizedPalmWidth=Math.max(.035,Math.hypot(landmarks[5].x-landmarks[17].x,landmarks[5].y-landmarks[17].y));
 const targetDepth=estimateHandDepth(landmarks);
 const dt=hand.lastTime?clamp((now-hand.lastTime)/1000,.001,.08):1/30;
 const depthAlpha=1-Math.exp(-dt*2*Math.PI*1.05);
 hand.depth=hand.lastTime?THREE.MathUtils.lerp(hand.depth,targetDepth,depthAlpha):targetDepth;
 const raw=landmarks.map(p=>mapLandmark(p,hand.depth,basis));
 for(let i=0;i<21;i++){
  const state=hand.filterStates[i];
  if(!hand.lastTime){
   hand.points[i].copy(raw[i]);
   state.derivative.set(0,0,0);
  }else{
   const rawVelocity=raw[i].clone().sub(hand.rawPoints[i]).multiplyScalar(1/dt);
   const derivativeAlpha=1-Math.exp(-dt*2*Math.PI*1.0);
   state.derivative.lerp(rawVelocity,derivativeAlpha);
   const cutoff=1.35+.045*state.derivative.length();
   const pointAlpha=1-Math.exp(-dt*2*Math.PI*cutoff);
   hand.points[i].lerp(raw[i],pointAlpha);
  }
  hand.rawPoints[i].copy(raw[i]);
 }
 // During a recognized pinch, make the two virtual fingertips meet exactly.
 // The distal bone segments and tip joints share this midpoint.
 if(hand.pinching){
  const tipMidpoint=hand.points[4].clone().add(hand.points[8]).multiplyScalar(.5);
  hand.points[4].copy(tipMidpoint);
  hand.points[8].copy(tipMidpoint);
 }

 // Keep the full tracked hand and forearm above the physical floor plane.
 const preliminaryWrist=hand.points[0];
 const preliminaryPalm=hand.points[5].clone().add(hand.points[9]).add(hand.points[13]).add(hand.points[17]).multiplyScalar(.25);
 const preliminaryArm=preliminaryPalm.clone().sub(preliminaryWrist).normalize();
 const preliminaryForearmEnd=preliminaryWrist.clone().addScaledVector(preliminaryArm,-.95);
 let lowestY=preliminaryForearmEnd.y;
 for(const point of hand.points)lowestY=Math.min(lowestY,point.y);
 const floorClearance=.16;
 if(lowestY<floorClearance){
  const lift=floorClearance-lowestY;
  for(const point of hand.points)point.y+=lift;
 }
 for(let i=0;i<21;i++)hand.joints[i].position.copy(hand.points[i]);
 for(const bone of hand.bones)placeCapsule(bone.mesh,hand.points[bone.a],hand.points[bone.b],bone.radius);
 updatePalmGeometry(hand,hand.points);

 const wrist=hand.points[0];
 const palmCenter=hand.points[5].clone().add(hand.points[9]).add(hand.points[13]).add(hand.points[17]).multiplyScalar(.25);
 const armDirection=palmCenter.clone().sub(wrist).normalize();
 const forearmEnd=wrist.clone().addScaledVector(armDirection,-.95);
 placeCapsule(hand.forearm,forearmEnd,wrist,.105);

 // Fit a softly rounded palm volume to the tracked palm landmarks.
 const across=hand.points[5].clone().sub(hand.points[17]);
 const along=hand.points[9].clone().sub(hand.points[0]);
 const palmNormal=new THREE.Vector3().crossVectors(across,along).normalize();
 if(palmNormal.lengthSq()<.1)palmNormal.set(0,0,1);
 const palmBasis=new THREE.Matrix4().makeBasis(across.clone().normalize(),along.clone().normalize(),palmNormal);
 hand.palmShell.position.copy(palmCenter);
 hand.palmShell.quaternion.setFromRotationMatrix(palmBasis);
 const palmWidth=Math.max(.16,across.length());
 const palmLength=Math.max(.2,along.length());
 hand.palmShell.scale.set(palmWidth*.57,palmLength*.53,.105);

 const oldCenter=hand.palmCenter.clone();
 hand.palmCenter.copy(palmCenter);
 if(hand.lastTime){
  const measured=palmCenter.sub(oldCenter).multiplyScalar(1/dt);
  hand.velocity.lerp(measured,.5);
  hand.velocity.clampLength(0,9);
 }
 hand.interactionPoint=hand.points[4].clone().add(hand.points[8]).multiplyScalar(.5);

 // NORMAL size response: a larger real hand image (closer to camera)
 // produces a larger virtual hand; a smaller image produces a smaller hand.
 const visualScale=clamp(Math.pow(normalizedPalmWidth/.17,1.35),.55,1.55);
 hand.group.scale.setScalar(visualScale);
 hand.group.position.copy(palmCenter).multiplyScalar(1-visualScale);
 // Preserve floor clearance after scaling the complete hand around its palm.
 let scaledLowest=Infinity;
 for(const point of hand.points){
  const y=palmCenter.y+(point.y-palmCenter.y)*visualScale;
  scaledLowest=Math.min(scaledLowest,y);
 }
 const scaledForearmEndY=palmCenter.y+(forearmEnd.y-palmCenter.y)*visualScale;
 scaledLowest=Math.min(scaledLowest,scaledForearmEndY);
 if(scaledLowest<floorClearance)hand.group.position.y+=floorClearance-scaledLowest;
 hand.interactionPoint.multiplyScalar(visualScale).add(hand.group.position);

 hand.lastTime=now;
 hand.visible=true;
 hand.group.visible=true;
}

function setStatus(label,message,active){
 $(label==="Left"?"leftStatus":"rightStatus").textContent=message;
 $(label==="Left"?"leftDot":"rightDot").classList.toggle("active",active);
}
function selectObject(item){
 selected=item;
 $("inspectorEmpty").hidden=!!item;
 $("inspectorContent").hidden=!item;
 if(!item)return;
 $("selectedName").textContent=item.type.toUpperCase()+" #"+item.id;
 $("massRange").value=item.mass;
 $("massValue").textContent=item.mass.toFixed(1)+" kg";
 $("bounceRange").value=item.bounce;
 $("bounceValue").textContent=item.bounce.toFixed(2);
}
function countObjects(){$("objectCount").textContent=String(objects.length).padStart(2,"0")+" OBJECTS"}
function buildGeometry(type){
 let geometry,material,half;
 if(type==="sphere"||type==="ball"){
  geometry=new THREE.SphereGeometry(.48,32,24);
  material=new THREE.MeshStandardMaterial({color:type==="ball"?0x4b8fff:0xa4cbdc,roughness:type==="ball"?.24:.42,metalness:.16});
  half=[.48,.48,.48];
 }else if(type==="plank"){
  geometry=new THREE.BoxGeometry(1.8,.22,.38);
  material=new THREE.MeshStandardMaterial({color:0xb18b67,roughness:.62});
  half=[.9,.11,.19];
 }else{
  geometry=new THREE.BoxGeometry(1,1,1);
  material=new THREE.MeshStandardMaterial({color:0x819bad,roughness:.5,metalness:.2});
  half=[.5,.5,.5];
 }
 return{geometry,material,half};
}
function spawn(type="box",position){
 if(!world)return;
 const{geometry,material,half}=buildGeometry(type);
 const mesh=new THREE.Mesh(geometry,material);
 const p=position||v3((Math.random()-.5)*4,4.2+Math.random()*1.8,(Math.random()-.5)*2);
 mesh.position.copy(p);mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);
 const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x,p.y,p.z).setLinearDamping(.12).setAngularDamping(.16));
 const desc=(type==="sphere"||type==="ball"?RAPIER.ColliderDesc.ball(.48):RAPIER.ColliderDesc.cuboid(...half))
  .setMass(1).setRestitution(type==="ball"?.82:.35).setFriction(.72);
 const collider=world.createCollider(desc,body);
 const item={id:++serial,type,mesh,body,collider,geometry,material,mass:1,bounce:type==="ball"?.82:.35};
 objects.push(item);selectObject(item);countObjects();return item;
}
function nearest(point,max=1.8){
 let result=null,best=max;
 for(const item of objects){
  const d=item.mesh.position.distanceTo(point);
  if(d<best){best=d;result=item}
 }
 return result;
}
function updateHandGesture(label,landmarks,now){
 const hand=hands[label]||(hands[label]=makeHand(label));
 const palmWidth=Math.max(.035,Math.hypot(landmarks[5].x-landmarks[17].x,landmarks[5].y-landmarks[17].y));
 const pinchDistance=Math.hypot(landmarks[4].x-landmarks[8].x,landmarks[4].y-landmarks[8].y);
 const rawMetric=pinchDistance/palmWidth;
 const wasPinching=hand.pinching;
 hand.pinchMetric=THREE.MathUtils.lerp(hand.pinchMetric,rawMetric,.65);
 const pinch=wasPinching?hand.pinchMetric<.54:hand.pinchMetric<.39;
 hand.pinching=pinch;
 drawHand(hand,landmarks,now);
 const extended=[8,12,16,20].filter((tip,i)=>landmarks[tip].y<landmarks[[6,10,14,18][i]].y-.025).length;
 hand.open=extended>=3;
 if(pinch&&!wasPinching){
  const target=nearest(hand.interactionPoint);
  if(target){grabs[label]=target;selectObject(target)}
 }
 if(!pinch&&wasPinching&&grabs[label]){
  const held=grabs[label];
  held.body.setLinvel({x:hand.velocity.x*.78,y:hand.velocity.y*.78,z:hand.velocity.z*.78},true);
  grabs[label]=null;
 }
 setStatus(label,pinch?(grabs[label]?"Pinching · holding":"Pinch detected"):hand.open?"Open palm · push":"Tracking active",true);
}
function updateHeldObjects(){
 const processed=new Set();
 for(const label of ["Left","Right"]){
  const item=grabs[label],hand=hands[label];
  if(!item||!hand?.visible||processed.has(item))continue;
  processed.add(item);
  const otherLabel=label==="Left"?"Right":"Left";
  const other=hands[otherLabel];
  const bothHolding=grabs[otherLabel]===item&&other?.visible;
  let target;
  if(bothHolding){
   target=hand.interactionPoint.clone().add(other.interactionPoint).multiplyScalar(.5);
   // Both hands share one target calculation; object scale and collider stay consistent.
  }else target=hand.interactionPoint.clone();
  target.z+=.12;
  item.body.setTranslation({x:target.x,y:target.y,z:target.z},true);
  item.body.setLinvel({x:0,y:0,z:0},true);
  item.body.setAngvel({x:0,y:0,z:0},true);
 }
 for(const label of ["Left","Right"]){
  const hand=hands[label];
  if(!hand?.visible||!hand.open||hand.pinching)continue;
  for(const item of objects){
   const offset=item.mesh.position.clone().sub(hand.palmCenter);
   const distance=offset.length();
   if(distance<1.25&&distance>.01){
    const impulse=offset.normalize().multiplyScalar((1.25-distance)*.13);
    item.body.applyImpulse({x:impulse.x,y:impulse.y+.018,z:impulse.z},true);
   }
  }
 }
}
function hideHand(label){
 const hand=hands[label];
 if(hand){hand.group.visible=false;hand.visible=false;hand.lastTime=0;hand.velocity.set(0,0,0)}
 const held=grabs[label];
 if(held)held.body.setLinvel({x:0,y:0,z:0},true);
 grabs[label]=null;
 setStatus(label,"Not detected",false);
}
async function initPhysics(){
 await RAPIER.init();
 world=new RAPIER.World({x:0,y:-9.81,z:0});
 const floorBody=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,-.16,0));
 world.createCollider(RAPIER.ColliderDesc.cuboid(50,.16,50).setFriction(.92),floorBody);
 spawn("box",v3(-1.15,2.1,0));
 spawn("sphere",v3(1.1,3.05,0));
 spawn("plank",v3(0,4.1,-1));
 selectObject(null);
}
async function enableCamera(){
 if(!navigator.mediaDevices?.getUserMedia){toast("Camera access unavailable. Use a supported browser over HTTPS.");return}
 $("cameraToggle").disabled=true;
 $("cameraToggle").textContent="STARTING TRACKING…";
 try{
  if(!handLandmarker){
   const vision=await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
   handLandmarker=await HandLandmarker.createFromOptions(vision,{
    baseOptions:{modelAssetPath:"https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",delegate:"GPU"},
    runningMode:"VIDEO",numHands:2,minHandDetectionConfidence:.62,minHandPresenceConfidence:.58,minTrackingConfidence:.62
   });
  }
  stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:"user",width:{ideal:640},height:{ideal:480},frameRate:{ideal:30,max:30}}});
  const video=$("cameraVideo");
  video.srcObject=stream;
  await video.play();
  $("cameraPreview").hidden=false;
  $("cameraToggle").textContent="DISABLE CAMERA";
  $("trackingBadge").textContent="SEARCHING";
  $("centerHint").innerHTML="<strong>SHOW YOUR HANDS.</strong><span>Move one hand at a time to calibrate depth. Pinch to grab and release to throw.</span>";
  toast("Camera ready. Independent 3D hand tracking enabled.");
 }catch(error){
  console.error("HAND-LABS camera:",error);
  toast(error.name==="NotAllowedError"?"Camera permission was denied.":"Could not start tracking. Check camera access and connection.");
  $("cameraToggle").textContent="ENABLE TWO-HAND TRACKING";
 }finally{$("cameraToggle").disabled=false}
}
function disableCamera(){
 if(stream)stream.getTracks().forEach(track=>track.stop());
 stream=null;$("cameraVideo").srcObject=null;$("cameraPreview").hidden=true;
 $("cameraToggle").textContent="ENABLE TWO-HAND TRACKING";
 $("trackingBadge").textContent="OFFLINE";
 hideHand("Left");hideHand("Right");
 $("centerHint").style.opacity="1";
 toast("Camera disconnected. Mouse controls remain available.");
}
function detectHands(){
 const video=$("cameraVideo");
 if(!stream||!handLandmarker||video.readyState<2||video.currentTime===lastVideoTime)return;
 lastVideoTime=video.currentTime;
 const now=performance.now();
 const result=handLandmarker.detectForVideo(video,now);
 const seen=new Set();
 for(let i=0;i<result.landmarks.length;i++){
  const category=result.handedness[i]?.[0]?.categoryName;
  // MediaPipe handedness assumes a mirrored selfie input; camera frames here
  // are processed unmirrored, so swap the anatomical labels for the UI.
  const label=category==="Left"?"Right":category==="Right"?"Left":null;
  if(!label)continue;
  seen.add(label);
  updateHandGesture(label,result.landmarks[i],now);
 }
 for(const label of ["Left","Right"])if(!seen.has(label))hideHand(label);
 updateHeldObjects();
 $("centerHint").style.opacity=seen.size?"0":"1";
 $("trackingBadge").textContent=seen.size+"/2 ACTIVE";
 if(seen.size===2){
  $("centerHint").innerHTML="<strong>BOTH HANDS TRACKED.</strong><span>Hands have independent 3D positions. Pinch the same object with both hands to move it together.</span>";
 }
}
function toast(message){
 const el=$("toast");el.textContent=message;el.classList.add("show");
 clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove("show"),2600);
}
function removeObject(item){
 const i=objects.indexOf(item);if(i>=0)objects.splice(i,1);
 world.removeRigidBody(item.body);scene.remove(item.mesh);item.geometry.dispose();item.material.dispose();
 for(const key of ["Left","Right","Mouse"])if(grabs[key]===item)grabs[key]=null;
 if(selected===item)selectObject(null);
 countObjects();
}

document.querySelectorAll("[data-spawn]").forEach(btn=>btn.addEventListener("click",()=>{
 document.querySelectorAll("[data-spawn]").forEach(b=>b.classList.remove("selected"));
 btn.classList.add("selected");spawn(btn.dataset.spawn);toast(btn.dataset.spawn.toUpperCase()+" added");
}));
$("cameraToggle").addEventListener("click",()=>stream?disableCamera():enableCamera());
$("resetScene").addEventListener("click",()=>{
 for(const item of [...objects])removeObject(item);
 spawn("box",v3(-1.15,2.1,0));spawn("sphere",v3(1.1,3.05,0));spawn("plank",v3(0,4.1,-1));
 selectObject(null);toast("Playground reset.");
});
$("pausePhysics").addEventListener("click",()=>{
 paused=!paused;$("pausePhysics").textContent=paused?"▶ RESUME PHYSICS":"Ⅱ PAUSE PHYSICS";
});
$("deleteObject").addEventListener("click",()=>{if(selected){removeObject(selected);toast("Selected object deleted.")}});
$("massRange").addEventListener("input",e=>{
 if(!selected)return;selected.mass=Number(e.target.value);selected.collider.setMass(selected.mass);
 $("massValue").textContent=selected.mass.toFixed(1)+" kg";
});
$("bounceRange").addEventListener("input",e=>{
 if(!selected)return;selected.bounce=Number(e.target.value);selected.collider.setRestitution(selected.bounce);
 $("bounceValue").textContent=selected.bounce.toFixed(2);
});
renderer.domElement.addEventListener("pointerdown",e=>{
 pointer.set(e.clientX/innerWidth*2-1,-(e.clientY/innerHeight)*2+1);
 raycaster.setFromCamera(pointer,camera);
 const hits=raycaster.intersectObjects(objects.map(o=>o.mesh),false);
 if(!hits.length)return;
 const item=objects.find(o=>o.mesh===hits[0].object);
 selectObject(item);grabs.Mouse=item;
 item.body.setTranslation({x:hits[0].point.x,y:hits[0].point.y,z:hits[0].point.z},true);
});
renderer.domElement.addEventListener("pointermove",e=>{
 const item=grabs.Mouse;if(!item)return;
 pointer.set(e.clientX/innerWidth*2-1,-(e.clientY/innerHeight)*2+1);
 raycaster.setFromCamera(pointer,camera);
 const plane=new THREE.Plane(new THREE.Vector3(0,0,1),0),point=new THREE.Vector3();
 if(raycaster.ray.intersectPlane(plane,point))item.body.setTranslation({x:point.x,y:Math.max(.55,point.y),z:0},true);
});
addEventListener("pointerup",()=>{grabs.Mouse=null});

function animate(now){
 requestAnimationFrame(animate);
 frameCount++;
 if(now-fpsWindow>600){
  $("fpsReadout").textContent=Math.round(frameCount*1000/(now-fpsWindow))+" FPS";
  frameCount=0;fpsWindow=now;
 }
 detectHands();
 if(world&&!paused){
  world.timestep=1/60;world.step();
  for(const item of objects){
   const p=item.body.translation(),q=item.body.rotation();
   item.mesh.position.set(p.x,p.y,p.z);item.mesh.quaternion.set(q.x,q.y,q.z,q.w);
  }
 }
 renderer.render(scene,camera);
}
addEventListener("resize",()=>{
 camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
 renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));
});
await initPhysics();
requestAnimationFrame(animate);
