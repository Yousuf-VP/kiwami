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
const palmBoundary=[0,1,2,5,9,13,17];
// HAND-LABS 2.0 — neutral VR-style hand materials.
// A restrained matte-grey finish keeps the hands readable without looking metallic.
const handMaterial=new THREE.MeshPhysicalMaterial({
 color:0xc5cbd1,roughness:.62,metalness:0,clearcoat:.12,clearcoatRoughness:.72,
 side:THREE.DoubleSide
});
const handAccentMaterial=new THREE.MeshPhysicalMaterial({
 color:0xb4bcc5,roughness:.68,metalness:0,clearcoat:.08,clearcoatRoughness:.8,
 side:THREE.DoubleSide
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

function mapHandLandmarks(imageLandmarks,worldLandmarks,depth,basis){
 const wrist=mapLandmark(imageLandmarks[0],depth,basis);
 if(!worldLandmarks||worldLandmarks.length!==21)return imageLandmarks.map(p=>mapLandmark(p,depth,basis));
 const wristWorld=worldLandmarks[0];
 const palmWidthWorld=Math.max(.025,Math.hypot(worldLandmarks[5].x-worldLandmarks[17].x,worldLandmarks[5].y-worldLandmarks[17].y,worldLandmarks[5].z-worldLandmarks[17].z));
 const normalizedPalmWidth=Math.max(.035,Math.hypot(imageLandmarks[5].x-imageLandmarks[17].x,imageLandmarks[5].y-imageLandmarks[17].y));
 const halfWidth=depth*Math.tan(THREE.MathUtils.degToRad(camera.fov*.5))*camera.aspect;
 const projectedPalmWidth=normalizedPalmWidth*2*halfWidth;
 const worldScale=clamp(projectedPalmWidth/palmWidthWorld,2,60);
 return worldLandmarks.map(p=>wrist.clone()
  .addScaledVector(basis.right,(p.x-wristWorld.x)*worldScale)
  .addScaledVector(basis.cameraUp,(p.y-wristWorld.y)*worldScale)
  .addScaledVector(basis.forward,-(p.z-wristWorld.z)*worldScale));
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
 const across=points[5].clone().sub(points[17]);
 const along=points[9].clone().sub(points[0]);
 const normal=new THREE.Vector3().crossVectors(across,along).normalize();
 if(normal.lengthSq()<.1)normal.set(0,0,1);
 const frontOffset=normal.clone().multiplyScalar(.055);
 const backOffset=normal.clone().multiplyScalar(-.055);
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
 hand.palmNormal.copy(normal);
}
function makeFingerTubeGeometry(tubular=14,radial=10){
 const geometry=new THREE.BufferGeometry();
 const positions=new Float32Array((tubular+1)*(radial+1)*3);
 const indices=[];
 for(let i=0;i<tubular;i++){
  for(let j=0;j<radial;j++){
   const a=i*(radial+1)+j,b=a+radial+1;
   indices.push(a,b,a+1,b,b+1,a+1);
  }
 }
 geometry.setAttribute("position",new THREE.BufferAttribute(positions,3));
 geometry.setIndex(indices);
 geometry.userData={tubular,radial};
 return geometry;
}
function updateFingerTube(finger,points){
 const {tubular,radial}=finger.mesh.geometry.userData;
 const curve=new THREE.CatmullRomCurve3(points,false,"centripetal");
 const frames=curve.computeFrenetFrames(tubular,false);
 const attr=finger.mesh.geometry.attributes.position;
 for(let i=0;i<=tubular;i++){
  const t=i/tubular,center=curve.getPointAt(t);
  const radius=THREE.MathUtils.lerp(finger.baseRadius,finger.tipRadius,t)+Math.sin(Math.PI*t)*.006;
  for(let j=0;j<=radial;j++){
   const angle=j/radial*Math.PI*2;
   const normal=frames.normals[i].clone().multiplyScalar(Math.cos(angle)).addScaledVector(frames.binormals[i],Math.sin(angle));
   const p=center.clone().addScaledVector(normal,radius);
   attr.setXYZ(i*(radial+1)+j,p.x,p.y,p.z);
  }
 }
 attr.needsUpdate=true;
 finger.mesh.geometry.computeVertexNormals();
 finger.mesh.geometry.computeBoundingSphere();
}

function makeHand(label){
 const group=new THREE.Group();
 const palmGeometry=makePalmGeometry();
 const palm=new THREE.Mesh(palmGeometry,handMaterial);
 palm.castShadow=true;palm.receiveShadow=true;group.add(palm);
 const palmShell=new THREE.Mesh(new THREE.SphereGeometry(1,32,24),handAccentMaterial);
 palmShell.castShadow=true;palmShell.receiveShadow=true;group.add(palmShell);
 const fingerTubes=fingerChains.map((chain,index)=>{
  const mesh=new THREE.Mesh(makeFingerTubeGeometry(),handMaterial);
  mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
  return{chain,mesh,baseRadius:index===0?.068:.074,tipRadius:index===0?.041:.045};
 });
 const joints=Array.from({length:21},(_,i)=>{
  const radius=i===0?.056:([4,8,12,16,20].includes(i)?.043:.036);
  const joint=new THREE.Mesh(new THREE.SphereGeometry(radius,20,16),handMaterial);
  joint.castShadow=true;joint.receiveShadow=true;group.add(joint);return joint;
 });
 const nailMaterial=new THREE.MeshStandardMaterial({color:0xb8c0c8,roughness:.72,metalness:0});
 const nails=[4,8,12,16,20].map(()=>{
  const nail=new THREE.Mesh(new THREE.SphereGeometry(1,20,14),nailMaterial);
  nail.scale.set(.047,.075,.012);nail.castShadow=true;group.add(nail);return nail;
 });
 const forearm=makeCapsule(.105);group.add(forearm);scene.add(group);
 return {
  label,group,palm,palmGeometry,palmShell,fingerTubes,joints,nails,forearm,
  points:Array.from({length:21},()=>v3(0,0,0)),
  rawPoints:Array.from({length:21},()=>v3(0,0,0)),
  filterStates:Array.from({length:21},()=>({derivative:v3(0,0,0)})),
  palmCenter:v3(0,0,0),palmNormal:v3(0,0,1),interactionPoint:v3(0,0,0),
  velocity:v3(0,0,0),depth:11.5,lastTime:0,lastSeenAt:0,
  pinchMetric:1,pinching:false,open:false,visible:false
 };
}
function drawHand(hand,imageLandmarks,worldLandmarks,now){
 const basis=cameraBasis();
 const targetDepth=estimateHandDepth(imageLandmarks);
 const dt=hand.lastTime?clamp((now-hand.lastTime)/1000,.001,.08):1/30;
 const depthAlpha=1-Math.exp(-dt*2*Math.PI*.9);
 hand.depth=hand.lastTime?THREE.MathUtils.lerp(hand.depth,targetDepth,depthAlpha):targetDepth;
 const raw=mapHandLandmarks(imageLandmarks,worldLandmarks,hand.depth,basis);
 for(let i=0;i<21;i++){
  const state=hand.filterStates[i];
  if(!hand.lastTime){hand.points[i].copy(raw[i]);state.derivative.set(0,0,0)}
  else{
   const rawVelocity=raw[i].clone().sub(hand.rawPoints[i]).multiplyScalar(1/dt);
   state.derivative.lerp(rawVelocity,1-Math.exp(-dt*2*Math.PI*1.25));
   const cutoff=1.0+Math.min(5,state.derivative.length())*.12;
   hand.points[i].lerp(raw[i],1-Math.exp(-dt*2*Math.PI*cutoff));
  }
  hand.rawPoints[i].copy(raw[i]);
 }
 if(hand.pinching){
  const midpoint=hand.points[4].clone().add(hand.points[8]).multiplyScalar(.5);
  hand.points[4].lerp(midpoint,.88);hand.points[8].lerp(midpoint,.88);
 }
 const wrist=hand.points[0];
 const palmCenter=hand.points[5].clone().add(hand.points[9]).add(hand.points[13]).add(hand.points[17]).multiplyScalar(.25);
 const armDirection=palmCenter.clone().sub(wrist).normalize();
 const forearmEnd=wrist.clone().addScaledVector(armDirection,-.95);
 let lowestY=forearmEnd.y;
 for(const point of hand.points)lowestY=Math.min(lowestY,point.y);
 if(lowestY<.16){
  const lift=.16-lowestY;
  for(const point of hand.points)point.y+=lift;
 }
 for(let i=0;i<21;i++)hand.joints[i].position.copy(hand.points[i]);
 for(const finger of hand.fingerTubes)updateFingerTube(finger,finger.chain.map(index=>hand.points[index]));
 updatePalmGeometry(hand,hand.points);
 const across=hand.points[5].clone().sub(hand.points[17]);
 const along=hand.points[9].clone().sub(hand.points[0]);
 hand.palmShell.position.copy(palmCenter);
 hand.palmShell.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(across.clone().normalize(),along.clone().normalize(),hand.palmNormal));
 hand.palmShell.scale.set(Math.max(.16,across.length())*.54,Math.max(.2,along.length())*.48,.085);
 for(let i=0;i<5;i++){
  const tipIndex=[4,8,12,16,20][i],previousIndex=[3,7,11,15,19][i];
  const tip=hand.points[tipIndex],direction=tip.clone().sub(hand.points[previousIndex]).normalize();
  const axisX=new THREE.Vector3().crossVectors(direction,hand.palmNormal).normalize();
  if(axisX.lengthSq()<.1)axisX.set(1,0,0);
  const nail=hand.nails[i];
  nail.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(axisX,direction,hand.palmNormal));
  nail.position.copy(tip).addScaledVector(direction,-.105).addScaledVector(hand.palmNormal,.043);
 }
 placeCapsule(hand.forearm,forearmEnd,wrist,.105);
 const oldCenter=hand.palmCenter.clone();hand.palmCenter.copy(palmCenter);
 if(hand.lastTime){
  const measured=palmCenter.sub(oldCenter).multiplyScalar(1/dt);
  hand.velocity.lerp(measured,.42);hand.velocity.clampLength(0,7);
 }
 hand.interactionPoint=hand.points[4].clone().add(hand.points[8]).multiplyScalar(.5);
 hand.group.position.set(0,0,0);hand.group.scale.setScalar(1);
 hand.lastTime=now;hand.lastSeenAt=now;hand.visible=true;hand.group.visible=true;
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
function updateHandGesture(label,landmarks,worldLandmarks,now){
 const hand=hands[label]||(hands[label]=makeHand(label));
 const palmWidth=Math.max(.035,Math.hypot(landmarks[5].x-landmarks[17].x,landmarks[5].y-landmarks[17].y));
 const pinchDistance=Math.hypot(landmarks[4].x-landmarks[8].x,landmarks[4].y-landmarks[8].y);
 const rawMetric=pinchDistance/palmWidth,wasPinching=hand.pinching;
 hand.pinchMetric=THREE.MathUtils.lerp(hand.pinchMetric,rawMetric,.48);
 hand.pinching=wasPinching?hand.pinchMetric<.52:hand.pinchMetric<.37;
 drawHand(hand,landmarks,worldLandmarks,now);
 const extended=[8,12,16,20].filter((tip,i)=>landmarks[tip].y<landmarks[[6,10,14,18][i]].y-.025).length;
 hand.open=extended>=3;
 if(hand.pinching&&!wasPinching){
  const target=nearest(hand.interactionPoint);
  if(target){grabs[label]=target;selectObject(target)}
 }
 if(!hand.pinching&&wasPinching&&grabs[label]){
  const held=grabs[label];
  held.body.setLinvel({x:hand.velocity.x*.78,y:hand.velocity.y*.78,z:hand.velocity.z*.78},true);
  grabs[label]=null;
 }
 setStatus(label,hand.pinching?(grabs[label]?"Pinching · holding":"Pinch detected"):hand.open?"Open palm · push":"Tracking active",true);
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
  stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:"user",width:{ideal:640},height:{ideal:480},frameRate:{ideal:60,max:60}}});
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
 const now=performance.now(),result=handLandmarker.detectForVideo(video,now),seen=new Set();
 for(let i=0;i<result.landmarks.length;i++){
  const category=result.handedness[i]?.[0]?.categoryName;
  const label=category==="Left"?"Right":category==="Right"?"Left":null;
  if(!label)continue;
  seen.add(label);
  updateHandGesture(label,result.landmarks[i],result.worldLandmarks?.[i],now);
 }
 for(const label of ["Left","Right"]){
  if(seen.has(label))continue;
  const hand=hands[label];
  if(hand?.visible&&now-hand.lastSeenAt<180){setStatus(label,"Reacquiring…",true);continue}
  hideHand(label);
 }
 updateHeldObjects();
 $("centerHint").style.opacity=seen.size?"0":"1";
 $("trackingBadge").textContent=seen.size+"/2 ACTIVE";
 if(seen.size===2)$("centerHint").innerHTML="<strong>BOTH HANDS TRACKED.</strong><span>Full 3D finger articulation is active for both hands. Pinch the same object with both hands to move it together.</span>";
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
