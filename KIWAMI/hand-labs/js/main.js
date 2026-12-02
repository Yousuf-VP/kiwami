import * as THREE from "three";
import RAPIER from "@dimforge/rapier3d-compat";
import { createPalmDepthMapper, DEPTH_SENSITIVITY } from "./tracking-pipeline.js";
import { createLandmarkDepthFusion } from "./depth-perception.js";
import { createFantasyWorld } from "./fantasy-world.js";
import { FilesetResolver, HandLandmarker } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm";

 const $ = id => document.getElementById(id), viewport = $("viewport");
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xcbd1d8);
scene.fog = new THREE.Fog(0xcbd1d8, 34, 100);
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, .1, 180);
camera.position.set(0, 4.2, 18);
camera.lookAt(0, 3.1, -17);

const renderer = new THREE.WebGLRenderer({ antialias:false, powerPreference:"high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.15));
renderer.setSize(innerWidth, innerHeight);
// Cinematic outdoor lighting with soft real-time shadows. Keep the shadow map
// bounded so camera inference and physics retain time on integrated GPUs.
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.96;
viewport.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xdcecff, 0x52613d, 1.35));
const keyLight = new THREE.DirectionalLight(0xffe5bd, 3.2);
keyLight.position.set(-18, 26, 12);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1536, 1536);
keyLight.shadow.camera.left = -42;
keyLight.shadow.camera.right = 42;
keyLight.shadow.camera.top = 36;
keyLight.shadow.camera.bottom = -36;
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 100;
keyLight.shadow.bias = -0.00018;
keyLight.shadow.normalBias = 0.025;
keyLight.shadow.radius = 4;
scene.add(keyLight);
const rimLight = new THREE.DirectionalLight(0x9ccfff, 0.72);
rimLight.position.set(12, 9, -22);
scene.add(rimLight);
const warmLight = new THREE.PointLight(0xffd9a1, 5, 30);
warmLight.position.set(-8, 5, 5);
scene.add(warmLight);

const floor = new THREE.Mesh(new THREE.PlaneGeometry(100,100), new THREE.MeshStandardMaterial({color:0xb9c1ca,roughness:.92,metalness:0}));
floor.rotation.x = -Math.PI/2;
floor.position.y = -.16;
floor.receiveShadow = true;
scene.add(floor);
// Restored spatial reference grid; decorative posts and overhead bars stay removed.
const floorGrid=new THREE.GridHelper(100,100,0x8995a2,0xaeb7c0);
floorGrid.position.y=-.145;floorGrid.material.transparent=true;floorGrid.material.opacity=.34;
floorGrid.material.depthWrite=false;floorGrid.renderOrder=1;scene.add(floorGrid);
floor.visible=false;floorGrid.visible=false;
scene.background.setHex(0x9ec9e9);scene.fog=new THREE.Fog(0x9ec9e9,48,132);

let world, handLandmarker, stream=null, lastVideoTime=-1, paused=false, magicWorld=null, activeSpell="slice";
let fpsWindow=performance.now(), frameCount=0, selected=null, serial=0;
const objects=[];
const labSettings={gravity:9.81,timeScale:1,handFriction:.8,smoothing:1,grabRange:10000,throwStrength:.9,snap:false,sound:true,trails:false,theme:"ice"};
let audioContext=null;
const hands={Left:null,Right:null};
let lastInferenceAt=0;
const grabs={Left:null,Right:null,Mouse:null};
const gripOffsets={Left:null,Right:null};
const raycaster=new THREE.Raycaster(), pointer=new THREE.Vector2();
const up=new THREE.Vector3(0,1,0);
const v3=(x,y,z)=>new THREE.Vector3(x,y,z);
const clamp=(v,a,b)=>THREE.MathUtils.clamp(v,a,b);
const fingerChains=[[1,2,3,4],[5,6,7,8],[9,10,11,12],[13,14,15,16],[17,18,19,20]];
const palmBoundary=[0,1,2,5,9,13,17];
// HAND-LABS 2.0 — neutral VR-style hand materials.
// A restrained matte-grey finish keeps the hands readable without looking metallic.
const handMaterial=new THREE.MeshPhysicalMaterial({
 color:0xc58a70,roughness:.66,metalness:0,clearcoat:.045,clearcoatRoughness:.82,
 sheen:.16,sheenRoughness:.8,side:THREE.DoubleSide
});
const sleeveMaterial=new THREE.MeshStandardMaterial({color:0xcbb99d,roughness:.94});
const handAccentMaterial=new THREE.MeshPhysicalMaterial({
 color:0xb97962,roughness:.7,metalness:0,clearcoat:.035,clearcoatRoughness:.9,
 side:THREE.DoubleSide
});

function cameraBasis(){
 const forward=camera.getWorldDirection(new THREE.Vector3()).normalize();
 const right=new THREE.Vector3().crossVectors(forward,camera.up).normalize();
 const cameraUp=new THREE.Vector3().crossVectors(right,forward).normalize();
 return {forward,right,cameraUp};
}

function mapLandmark(p,depth,basis,depthOffset=0){
 const localDepth=clamp(depth+p.z*2.2+depthOffset,7.8,15.2);
 const halfHeight=localDepth*Math.tan(THREE.MathUtils.degToRad(camera.fov*.5));
 const halfWidth=halfHeight*camera.aspect;
 // Match the mirrored selfie preview so virtual motion follows the user's view.
 // The camera preview is mirrored with scaleX(-1), so mirror the 3D view too.
 // Webcam optics and the virtual camera have different fields of view.
 // Calibrate the tracked silhouette to a believable ~human hand scale.
 const handScale=.34;
 const x=(.5-p.x)*2*halfWidth*handScale;
 const y=(.5-p.y)*2*halfHeight*handScale;
 return camera.position.clone()
  .addScaledVector(basis.forward,localDepth)
  .addScaledVector(basis.right,x)
  .addScaledVector(basis.cameraUp,y);
}

function mapHandLandmarks(imageLandmarks,worldLandmarks,depth,basis,depthFusion){
 // Keep the proven mirrored image-space X/Y mapping. Fuse MediaPipe world-space
 // Z only, so finger curvature gains 3D structure without flipping the hand.
 const fusion=depthFusion.update(imageLandmarks,worldLandmarks,depth,camera);
 return imageLandmarks.map((p,i)=>mapLandmark(p,depth,basis,fusion.offsets[i]||0));
}
function makeCapsule(radius=.04,material=handMaterial){
 const geometry=new THREE.CapsuleGeometry(1,1,4,10);
 const mesh=new THREE.Mesh(geometry,material);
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
 // CapsuleGeometry(1,1) has a total unscaled height of three units.
 mesh.scale.set(radius,length/3,radius);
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
 const toCamera=camera.position.clone().sub(center).normalize();
 // Palm normal points away from the viewer into the virtual play space.
 // The dorsal/knuckle side therefore faces the first-person camera.
 if(normal.dot(toCamera)>0)normal.negate();
 const frontOffset=normal.clone().multiplyScalar(.038);
 const backOffset=normal.clone().multiplyScalar(-.038);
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

function createCapsuleProxy(radius,halfHeight=.1){
 const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
 const collider=world.createCollider(
  RAPIER.ColliderDesc.capsule(halfHeight,radius).setFriction(labSettings.handFriction).setRestitution(.015),
  body
 );
 return{body,collider};
}
function syncCapsuleProxy(proxy,a,b){
 const delta=b.clone().sub(a),length=delta.length();
 if(length<.0001)return;
 const rotation=new THREE.Quaternion().setFromUnitVectors(up,delta.clone().normalize());
 const mid=a.clone().add(b).multiplyScalar(.5);
 proxy.body.setNextKinematicTranslation({x:mid.x,y:mid.y,z:mid.z});
 proxy.body.setNextKinematicRotation({x:rotation.x,y:rotation.y,z:rotation.z,w:rotation.w});
}
function makeFingerSurface(){
 const rings=13,sides=10,positions=new Float32Array(rings*sides*3),indices=[];
 for(let r=0;r<rings-1;r++)for(let s=0;s<sides;s++){
  const a=r*sides+s,b=r*sides+(s+1)%sides,c=(r+1)*sides+(s+1)%sides,d=(r+1)*sides+s;
  indices.push(a,b,d,b,c,d);
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute("position",new THREE.BufferAttribute(positions,3));
 geometry.setIndex(indices);
 const mesh=new THREE.Mesh(geometry,handMaterial);
 mesh.castShadow=true;mesh.receiveShadow=true;
 return {mesh,geometry,rings,sides};
}
function updateFingerSurface(surface,points,palmNormal){
 const source=surface.chain.map(i=>points[i]);
 const curve=new THREE.CatmullRomCurve3(source,false,"centripetal",.45);
 const viewNormal=palmNormal.lengthSq()>.1?palmNormal:new THREE.Vector3(0,0,1);
 const attr=surface.geometry.attributes.position;
 const radii=[.057,.052,.043,.031];
 for(let r=0;r<surface.rings;r++){
  const t=r/(surface.rings-1),center=curve.getPoint(t),tangent=curve.getTangent(t).normalize();
  let axisA=new THREE.Vector3().crossVectors(tangent,viewNormal).normalize();
  if(axisA.lengthSq()<.1)axisA.set(1,0,0);
  const axisB=new THREE.Vector3().crossVectors(tangent,axisA).normalize();
  const segment=t*3,index=Math.min(2,Math.floor(segment)),mix=segment-index;
  const radius=THREE.MathUtils.lerp(radii[index],radii[index+1],mix);
  for(let s=0;s<surface.sides;s++){
   const angle=s/surface.sides*Math.PI*2;
   const p=center.clone().addScaledVector(axisA,Math.cos(angle)*radius).addScaledVector(axisB,Math.sin(angle)*radius);
   attr.setXYZ(r*surface.sides+s,p.x,p.y,p.z);
  }
 }
 attr.needsUpdate=true;
 surface.geometry.computeVertexNormals();
 surface.geometry.computeBoundingSphere();
}
function makeHand(label){
 const group=new THREE.Group();
 const palmGeometry=makePalmGeometry();
 const palm=new THREE.Mesh(palmGeometry,handMaterial);
 palm.castShadow=true;palm.receiveShadow=true;group.add(palm);
 const palmCore=new THREE.Mesh(new THREE.SphereGeometry(1,24,18),handMaterial);
 palmCore.scale.set(.245,.285,.073);group.add(palmCore);
 // Continuous tapered finger surfaces follow the measured joint curve. This
 // removes the disconnected "bone" appearance of the previous capsule rig.
 const fingerBones=fingerChains.map((chain,index)=>{
  const surface=makeFingerSurface();surface.chain=chain;group.add(surface.mesh);
  return {chain,surface,collision:createCapsuleProxy(index===0?.052:.055,.18)};
 });
 const joints=Array.from({length:21},(_,i)=>{
  const tip=[4,8,12,16,20].includes(i),mcp=[5,9,13,17].includes(i),pip=[6,10,14,18].includes(i);
  const radius=i===0?.052:(mcp?.039:(pip?.032:(tip?.026:.028)));
  const joint=new THREE.Mesh(new THREE.SphereGeometry(radius,16,12),handMaterial);
  joint.castShadow=true;joint.receiveShadow=true;group.add(joint);return joint;
 });
 const nailMaterial=new THREE.MeshStandardMaterial({color:0xe8c9bb,roughness:.72,metalness:0});
 const nails=[4,8,12,16,20].map(()=>{
  const nail=new THREE.Mesh(new THREE.SphereGeometry(1,12,8),nailMaterial);
  nail.scale.set(.026,.047,.008);nail.castShadow=true;group.add(nail);return nail;
 });
 const forearm=makeCapsule(.125,sleeveMaterial);group.add(forearm);
 const cuff=new THREE.Mesh(new THREE.CylinderGeometry(.135,.145,.13,24,1,true),new THREE.MeshStandardMaterial({color:0xbca98e,roughness:.9,side:THREE.DoubleSide}));
 cuff.castShadow=true;group.add(cuff);
 scene.add(group);
 const collisionRig={palm:createCapsuleProxy(.14,.24),forearm:createCapsuleProxy(.12,.34)};
 collisionRig.palmVolume=world.createCollider(
  RAPIER.ColliderDesc.cuboid(.29,.075,.34).setFriction(labSettings.handFriction).setRestitution(.015),
  collisionRig.palm.body
 );
 const trailLine=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0xffe0a6,transparent:true,opacity:.82}));
 trailLine.visible=false;scene.add(trailLine);
 const interactionLight=new THREE.PointLight(0x9bdcff,0,2.8);
 interactionLight.visible=false;scene.add(interactionLight);
 return {
  label,group,palm,palmCore,palmGeometry,fingerBones,joints,nails,forearm,cuff,collisionRig,trailLine,interactionLight,
  points:Array.from({length:21},()=>v3(0,0,0)),
  rawPoints:Array.from({length:21},()=>v3(0,0,0)),
  filterStates:Array.from({length:21},()=>({derivative:v3(0,0,0)})),
  palmCenter:v3(0,0,0),palmNormal:v3(0,0,1),interactionPoint:v3(0,0,0),
  wristQuaternion:new THREE.Quaternion(),previousWristQuaternion:new THREE.Quaternion(),wristQuaternionReady:false,lastMeasurementLandmarks:null,
  velocity:v3(0,0,0),depth:11.5,depthMapper:createPalmDepthMapper(DEPTH_SENSITIVITY),depthFusion:createLandmarkDepthFusion(),lastDepthSource:"MONOCULAR",worldJointPositions:null,lastTime:0,lastSeenAt:0,trailPoints:[],
  pinchMetric:1,pinching:false,open:false,visible:false,
  gesture:"none",gestureCandidate:"none",gestureCandidateSince:0,gestureConfidence:0,lastSwipeAt:0
 };
}
function setHandCollidersEnabled(hand,enabled){
 const colliders=[
  hand.collisionRig.palm.collider,hand.collisionRig.palmVolume,
  hand.collisionRig.forearm.collider,
  ...hand.fingerBones.map(f=>f.collision.collider)
 ];
 for(const collider of colliders)collider.setEnabled(enabled);
}
function updateHandCollision(hand,forearmEnd,wrist){
 // Kinematic Rapier capsules follow the visible palm, finger bones and forearm.
 // Dynamic playground objects now receive real solver contacts from the hands.
 syncCapsuleProxy(hand.collisionRig.palm,hand.points[5],hand.points[17]);
 const palmCenter=hand.points[5].clone().add(hand.points[9]).add(hand.points[13]).add(hand.points[17]).multiplyScalar(.25);
 const palmRotation=hand.wristQuaternion;
 hand.collisionRig.palm.body.setNextKinematicTranslation({x:palmCenter.x,y:palmCenter.y,z:palmCenter.z});
 hand.collisionRig.palm.body.setNextKinematicRotation({x:palmRotation.x,y:palmRotation.y,z:palmRotation.z,w:palmRotation.w});
 syncCapsuleProxy(hand.collisionRig.forearm,forearmEnd,wrist);
 for(const finger of hand.fingerBones){
  syncCapsuleProxy(finger.collision,hand.points[finger.chain[1]],hand.points[finger.chain[3]]);
 }
}
function drawHand(hand,imageLandmarks,worldLandmarks,now,options={}){
 const basis=cameraBasis();
 const stableLandmarks=imageLandmarks;
 const videoWidth=$("cameraVideo").videoWidth||640;
 // Use the raw observed palm span for range estimation. The pose filter is
 // scale-aware for articulation, but range must see the original apparent size.
 const targetDepth=hand.depthMapper.update(imageLandmarks,videoWidth);
 const dt=hand.lastTime?clamp((now-hand.lastTime)/1000,.001,.08):1/30;
 // The depth mapper already smooths its estimate; do not filter it twice.
 hand.depth=targetDepth;
 const fusion=hand.depthFusion.update(stableLandmarks,worldLandmarks,hand.depth,camera);
 hand.lastDepthSource=fusion.source;
 hand.worldJointPositions=Array.isArray(worldLandmarks)&&worldLandmarks.length===21?worldLandmarks.map(p=>({x:p.x,y:p.y,z:p.z})):null;
 const raw=stableLandmarks.map((p,i)=>mapLandmark(p,hand.depth,basis,fusion.offsets[i]||0));
 for(let i=0;i<21;i++){
  const state=hand.filterStates[i];
  if(!hand.lastTime){hand.points[i].copy(raw[i]);state.derivative.set(0,0,0)}
  else{
   const rawVelocity=raw[i].clone().sub(hand.rawPoints[i]).multiplyScalar(1/dt);
   state.derivative.lerp(rawVelocity,1-Math.exp(-dt*2*Math.PI*1.25));
   // Responsive adaptive filtering: steady joints stay calm, moving fingers
   // follow the measured pose without the sluggishness of double filtering.
   // One lightweight filter only. A higher motion cutoff prevents the
   // old estimator + renderer double-filter from making hands trail behind.
   const cutoff=(10+Math.min(16,state.derivative.length())*.65)*labSettings.smoothing;
   hand.points[i].lerp(raw[i],1-Math.exp(-dt*2*Math.PI*cutoff));
  }
  hand.rawPoints[i].copy(raw[i]);
 }
 // Keep the tracked thumb and index joints intact while pinching. The
 // interaction anchor below uses their midpoint without deforming the hand.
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
 // The surfaces are updated after the palm orientation is computed below.
 updatePalmGeometry(hand,hand.points);
 const across=hand.points[17].clone().sub(hand.points[5]).normalize();
 const along=hand.points[9].clone().sub(hand.points[0]).normalize();
 const normal=new THREE.Vector3().crossVectors(across,along).normalize();
 const toCamera=camera.position.clone().sub(palmCenter).normalize();
 // Keep the palm facing into the scene and the back of the hand toward camera.
 if(normal.dot(toCamera)>0){across.negate();normal.negate()}
 along.crossVectors(normal,across).normalize();
 const targetWristQuaternion=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(across,along,normal));
 if(hand.wristQuaternionReady){
  const delta=targetWristQuaternion.clone().multiply(hand.previousWristQuaternion.clone().invert());
  const angle=2*Math.acos(clamp(delta.w,-1,1));
  if(angle>.001&&angle<Math.PI){
   const axis=new THREE.Vector3(delta.x,delta.y,delta.z).normalize();
   const predictedAngle=Math.min(.22,angle*Math.min(1,WRIST_LOOKAHEAD_MS/Math.max(1,dt*1000)));
   targetWristQuaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(axis,predictedAngle));
  }
  hand.wristQuaternion.slerp(targetWristQuaternion,1-Math.exp(-dt*2*Math.PI*14));
 }else{hand.wristQuaternion.copy(targetWristQuaternion);hand.wristQuaternionReady=true}
 hand.previousWristQuaternion.copy(targetWristQuaternion);
 hand.palmCore.position.copy(palmCenter);
 hand.palmCore.quaternion.copy(hand.wristQuaternion);
 hand.palmNormal.set(0,0,1).applyQuaternion(hand.wristQuaternion).normalize();
 for(const finger of hand.fingerBones)updateFingerSurface(finger.surface,hand.points,hand.palmNormal);
 for(let i=0;i<5;i++){
  const tipIndex=[4,8,12,16,20][i],previousIndex=[3,7,11,15,19][i];
  const tip=hand.points[tipIndex],direction=tip.clone().sub(hand.points[previousIndex]).normalize();
  const axisX=new THREE.Vector3().crossVectors(direction,hand.palmNormal).normalize();
  if(axisX.lengthSq()<.1)axisX.set(1,0,0);
  const nail=hand.nails[i];
  // Fingernails sit on the dorsal surface, opposite the palm normal.
  const dorsalNormal=hand.palmNormal.clone().negate();
  nail.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(axisX,direction,dorsalNormal));
  nail.position.copy(tip).addScaledVector(direction,-.105).addScaledVector(dorsalNormal,.043);
 }
 placeCapsule(hand.forearm,forearmEnd,wrist,.11);
 hand.cuff.position.copy(wrist).addScaledVector(armDirection,-.11);
 hand.cuff.quaternion.setFromUnitVectors(up,armDirection.clone().negate());
 // Keep the forearm capsule aligned to its actual wrist-to-elbow vector.
 // Overwriting this quaternion with the palm rotation could twist the forearm
 // sideways whenever the wrist rolled.
 updateHandCollision(hand,forearmEnd,wrist);
 const oldCenter=hand.palmCenter.clone();hand.palmCenter.copy(palmCenter);
 if(hand.lastTime){
  const measured=palmCenter.sub(oldCenter).multiplyScalar(1/dt);
  hand.velocity.lerp(measured,.42);hand.velocity.clampLength(0,7);
 }
 hand.interactionPoint=hand.points[4].clone().add(hand.points[8]).multiplyScalar(.5);
 const nearby=nearest(hand.interactionPoint,1.25);
 hand.interactionLight.position.copy(hand.palmCenter);
 hand.interactionLight.intensity=hand.pinching?2.4:(nearby?1.0:0);
 hand.interactionLight.visible=hand.pinching||!!nearby;
 if(labSettings.trails){
  hand.trailPoints.push(hand.palmCenter.clone());
  if(hand.trailPoints.length>22)hand.trailPoints.shift();
  hand.trailLine.geometry.setFromPoints(hand.trailPoints);
  hand.trailLine.visible=hand.trailPoints.length>2;
 }else{hand.trailPoints.length=0;hand.trailLine.visible=false}
 hand.group.position.set(0,0,0);hand.group.scale.setScalar(1);
 hand.lastTime=now;
 if(!options.predicted)hand.lastSeenAt=now;
 hand.visible=true;hand.group.visible=true;
 setHandCollidersEnabled(hand,true);
}

function setStatus(label,message,active){
 $(label==="Left"?"leftStatus":"rightStatus").textContent=message;
 $(label==="Left"?"leftDot":"rightDot").classList.toggle("active",active);
}
function selectObject(item){
 if(selected?.material?.emissive)selected.material.emissive.setHex(0x000000);
 selected=item;
 $("inspectorEmpty").hidden=!!item;
 $("inspectorContent").hidden=!item;
 if(!item)return;
 if(item.material?.emissive)item.material.emissive.setHex(0x123d52);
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
 }else if(type==="cylinder"){
  geometry=new THREE.CylinderGeometry(.42,.42,.9,24);
  material=new THREE.MeshStandardMaterial({color:0x8d9fbd,roughness:.42,metalness:.12});half=[.42,.45,.42];
 }else if(type==="capsule"){
  geometry=new THREE.CapsuleGeometry(.3,.45,6,16);
  material=new THREE.MeshStandardMaterial({color:0x83c7d8,roughness:.36,metalness:.08});half=[.3,.75,.3];
 }else if(type==="cone"){
  geometry=new THREE.ConeGeometry(.48,.95,24);
  material=new THREE.MeshStandardMaterial({color:0x9b8be8,roughness:.48,metalness:.08});half=[.48,.475,.48];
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
 const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x,p.y,p.z).setLinearDamping(.12).setAngularDamping(.16).setCcdEnabled(true));
 const shape=type==="sphere"||type==="ball"?RAPIER.ColliderDesc.ball(.48):
  type==="cylinder"?RAPIER.ColliderDesc.cylinder(.45,.42):
  type==="capsule"?RAPIER.ColliderDesc.capsule(.45,.3):
  type==="cone"?RAPIER.ColliderDesc.cylinder(.475,.48):RAPIER.ColliderDesc.cuboid(...half);
 const massByType={box:2.4,sphere:1.2,ball:.6,plank:4.8,cylinder:3.2,capsule:1.6,cone:1.2};
 const mass=massByType[type]??2.4;
 const bounce=type==="ball"?.42:.12;
 const desc=shape.setMass(mass).setRestitution(bounce).setFriction(.82);
 const collider=world.createCollider(desc,body);
 const item={id:++serial,type,mesh,body,collider,geometry,material,mass,bounce,twoHandVector:null};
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
function landmarkDistance(landmarks,a,b){
 const p=landmarks[a],q=landmarks[b];
 return Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z);
}
function classifyGesture(landmarks,pinchMetric){
 // Compare each fingertip's distance from the wrist with its PIP joint.
 // This is less dependent on screen-up direction than a simple Y comparison.
 const fingerPairs=[
  {name:"index",tip:8,pip:6},
  {name:"middle",tip:12,pip:10},
  {name:"ring",tip:16,pip:14},
  {name:"pinky",tip:20,pip:18}
 ];
 const extended=fingerPairs.map(f=>landmarkDistance(landmarks,0,f.tip)>
  landmarkDistance(landmarks,0,f.pip)*1.12);
 const curled=fingerPairs.map(f=>landmarkDistance(landmarks,0,f.tip)<
  landmarkDistance(landmarks,0,f.pip)*1.08);
 const thumbExtended=landmarkDistance(landmarks,4,5)>
  landmarkDistance(landmarks,3,5)*1.12;
 const count=extended.filter(Boolean).length;
 if(pinchMetric<.37)return{gesture:"pinch",confidence:clamp((.52-pinchMetric)/.25,.55,1)};
 if(count===4&&thumbExtended)return{gesture:"open",confidence:.9};
 if(extended[0]&&extended[1]&&!extended[2]&&!extended[3])
  return{gesture:"peace",confidence:.88};
 if(extended[0]&&!extended[1]&&!extended[2]&&!extended[3])
  return{gesture:"point",confidence:.86};
 if(thumbExtended&&count===0)
  return{gesture:"thumbs-up",confidence:.82};
 if(count===0&&curled.filter(Boolean).length>=3&&!thumbExtended)
  return{gesture:"fist",confidence:.82};
 return{gesture:"none",confidence:.5};
}
function updateGestureState(hand,detection,now){
 const candidate=detection.confidence>=.68?detection.gesture:"none";
 if(candidate!==hand.gestureCandidate){
  hand.gestureCandidate=candidate;
  hand.gestureCandidateSince=now;
 }
 const holdMs=candidate==="pinch"?55:105;
 if(now-hand.gestureCandidateSince>=holdMs){
  hand.gesture=hand.gestureCandidate;
  hand.gestureConfidence=detection.confidence;
 }
}
function updateHandGesture(label,landmarks,worldLandmarks,now,trackingConfidence=1){
 const hand=hands[label]||(hands[label]=makeHand(label));
 const palmWidth=Math.max(.035,Math.hypot(landmarks[5].x-landmarks[17].x,landmarks[5].y-landmarks[17].y));
 const pinchDistance=Math.hypot(landmarks[4].x-landmarks[8].x,landmarks[4].y-landmarks[8].y);
 const rawMetric=pinchDistance/palmWidth,wasPinching=hand.pinching;
 hand.pinchMetric=THREE.MathUtils.lerp(hand.pinchMetric,rawMetric,.48);
 hand.pinching=wasPinching?hand.pinchMetric<.52:hand.pinchMetric<.37;
 const detection=classifyGesture(landmarks,hand.pinchMetric);
 updateGestureState(hand,detection,now);
 drawHand(hand,landmarks,worldLandmarks,now,{confidence:trackingConfidence});
 const previousGesture=hand.lastStableGesture||"none";
 hand.open=hand.gesture==="open";
 // Swipe spells affect procedural scenery and physics props only.
 const swipeSpeed=Math.abs(hand.velocity.x);
 if(hand.open&&swipeSpeed>2.35&&now-hand.lastSwipeAt>900&&magicWorld){
  hand.lastSwipeAt=now;
  const aim=hand.points[8].clone().sub(camera.position).normalize();
  const didCast=magicWorld.castFromRay(camera.position,aim,hand.velocity,activeSpell);
  if(didCast){toast(activeSpell==="slice"?"ARCANE SLICE · STRUCTURE SPLIT":activeSpell.toUpperCase()+" CAST");playTone(activeSpell==="slice"?760:560,.11)}
 }
 if(hand.pinching&&!wasPinching){
  // Require real proximity: a huge reach radius made distant objects snap to the hand.
  const target=nearest(hand.interactionPoint,Math.min(labSettings.grabRange,1.35));
  if(target){
   const bodyPosition=target.body.translation(),bodyRotation=target.body.rotation();
   const rotation=new THREE.Quaternion(bodyRotation.x,bodyRotation.y,bodyRotation.z,bodyRotation.w);
   grabs[label]=target;
   gripOffsets[label]=hand.interactionPoint.clone()
    .sub(v3(bodyPosition.x,bodyPosition.y,bodyPosition.z))
    .applyQuaternion(rotation.clone().invert());
   target.twoHandVector=null;
   target.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
   target.body.setLinvel({x:0,y:0,z:0},true);
   target.body.setAngvel({x:0,y:0,z:0},true);
   selectObject(target);
  }
 }
 if(!hand.pinching&&wasPinching&&grabs[label]){
  const held=grabs[label],otherLabel=label==="Left"?"Right":"Left";
  const stillHeld=grabs[otherLabel]===held&&hands[otherLabel]?.visible;
  grabs[label]=null;gripOffsets[label]=null;
  if(!stillHeld){
   held.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
   held.body.setLinvel({x:hand.velocity.x*labSettings.throwStrength,y:hand.velocity.y*labSettings.throwStrength,z:hand.velocity.z*labSettings.throwStrength},true);
   held.body.setAngvel({x:0,y:0,z:0},true);
   held.twoHandVector=null;
  }
 }
 if(hand.gesture==="point"&&previousGesture!=="point"){
  const target=nearest(hand.points[8],1.35);
  if(target)selectObject(target);
 }
 if(hand.gesture==="peace"&&previousGesture!=="peace"){
  labSettings.timeScale=labSettings.timeScale===.35?1:.35;
  $("speedRange").value=labSettings.timeScale;$("speedValue").textContent=labSettings.timeScale.toFixed(2)+"×";
  toast(labSettings.timeScale<1?"Gesture slow motion enabled":"Normal speed restored");
 }
 hand.lastStableGesture=hand.gesture;
 const labels={
  "pinch":grabs[label]?"Pinch · holding":"Pinch detected",
  "open":"Open palm · push",
  "fist":"Fist · closed hand",
  "point":"Point · select",
  "peace":"Peace · gesture detected",
  "thumbs-up":"Thumbs up · recognized",
  "none":"Tracking active"
 };
 setStatus(label,labels[hand.gesture]||"Tracking active",true);
}

function updateHeldObjects(){
 const processed=new Set();
 for(const label of ["Left","Right"]){
  const item=grabs[label],hand=hands[label];
  if(!item||!hand?.visible||processed.has(item))continue;
  processed.add(item);
  const otherLabel=label==="Left"?"Right":"Left";
  const other=hands[otherLabel],bothHolding=grabs[otherLabel]===item&&other?.visible;
  const bodyRotation=item.body.rotation();
  const rotation=new THREE.Quaternion(bodyRotation.x,bodyRotation.y,bodyRotation.z,bodyRotation.w);
  if(bothHolding){
   const span=other.interactionPoint.clone().sub(hand.interactionPoint);
   if(item.twoHandVector&&item.twoHandVector.lengthSq()>.0025&&span.lengthSq()>.0025){
    // Two-hand rotation follows the full 3D hand-to-hand axis, not yaw alone.
    // A bounded slerp avoids sudden flips when the hands cross or overlap.
    const delta=new THREE.Quaternion().setFromUnitVectors(item.twoHandVector.clone().normalize(),span.clone().normalize());
    const angle=2*Math.acos(clamp(delta.w,-1,1));
    if(angle>.002){
     const eased=new THREE.Quaternion().identity().slerp(delta,Math.min(.72,angle>2.5?.35:.72));
     rotation.premultiply(eased);
    }
   }
   item.twoHandVector=span.clone();
  }else item.twoHandVector=null;

  // Keep the captured surface point directly under the pinch midpoint.
  // Kinematic pose tracking removes spring lag; Rapier still solves contacts
  // between the held object and all other dynamic playground objects.
  const offsetA=(gripOffsets[label]||v3(0,0,0)).clone().applyQuaternion(rotation);
  const targetA=hand.interactionPoint.clone().sub(offsetA);
  let target=targetA;
  if(bothHolding){
   const offsetB=(gripOffsets[otherLabel]||v3(0,0,0)).clone().applyQuaternion(rotation);
   const targetB=other.interactionPoint.clone().sub(offsetB);
   target=targetA.add(targetB).multiplyScalar(.5);
  }
  if(labSettings.snap)target.set(Math.round(target.x*4)/4,Math.round(target.y*4)/4,Math.round(target.z*4)/4);
  item.body.setNextKinematicTranslation({x:target.x,y:target.y,z:target.z});
  item.body.setNextKinematicRotation({x:rotation.x,y:rotation.y,z:rotation.z,w:rotation.w});
 }
}
function hideHand(label){
 const hand=hands[label];
 if(hand){hand.group.visible=false;hand.visible=false;setHandCollidersEnabled(hand,false);hand.lastTime=0;hand.velocity.set(0,0,0);hand.trailLine.visible=false;hand.trailPoints.length=0;hand.interactionLight.visible=false;hand.depthMapper.recalibrate();hand.depthFusion.reset();hand.wristQuaternionReady=false}
 const held=grabs[label],otherLabel=label==="Left"?"Right":"Left";
 const stillHeld=held&&grabs[otherLabel]===held&&hands[otherLabel]?.visible;
 if(held&&!stillHeld){held.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);held.body.setLinvel({x:0,y:0,z:0},true);held.twoHandVector=null}
 grabs[label]=null;
 gripOffsets[label]=null;
 setStatus(label,"Not detected",false);
}
async function initPhysics(){
 await RAPIER.init();
 world=new RAPIER.World({x:0,y:-labSettings.gravity,z:0});
 const floorBody=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,-.16,0));
 world.createCollider(RAPIER.ColliderDesc.cuboid(50,.16,50).setFriction(.92),floorBody);
 magicWorld=createFantasyWorld(THREE,scene,world,RAPIER);
 selectObject(null);
 $("centerHint").innerHTML="<strong>WELCOME TO THE MEADOW.</strong><span>Enable your camera, open your hand and swipe to cast an arcane slice through the stone structures.</span>";
 $("magicInstructions").textContent="OPEN PALM · SWIPE HORIZONTALLY TO CAST";
 $("objectCount").textContent=String(magicWorld.remainingStructures).padStart(2,"0")+" STRUCTURES";
}
async function enableCamera(){
 if(!navigator.mediaDevices?.getUserMedia){toast("Camera access unavailable. Use a supported browser over HTTPS.");return}
 $("cameraToggle").disabled=true;
 $("cameraToggle").textContent="STARTING TRACKING…";
 try{
  if(!handLandmarker){
   const vision=await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
   const modelAssetPath="https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
   const detectorOptions={runningMode:"VIDEO",numHands:2,minHandDetectionConfidence:.55,minHandPresenceConfidence:.55,minTrackingConfidence:.5};
   try{
    handLandmarker=await HandLandmarker.createFromOptions(vision,{...detectorOptions,baseOptions:{modelAssetPath,delegate:"GPU"}});
   }catch(gpuError){
    console.warn("HAND-LABS GPU delegate unavailable; falling back to CPU.",gpuError);
    handLandmarker=await HandLandmarker.createFromOptions(vision,{...detectorOptions,baseOptions:{modelAssetPath,delegate:"CPU"}});
   }
  }
  const cameraConstraints=[
   {audio:false,video:{facingMode:{ideal:"user"},width:{ideal:640},height:{ideal:480},frameRate:{ideal:60,max:60}}},
   {audio:false,video:{facingMode:"user",width:{ideal:640},height:{ideal:480}}},
   {audio:false,video:true}
  ];
  let cameraError=null;
  for(const constraints of cameraConstraints){
   try{stream=await navigator.mediaDevices.getUserMedia(constraints);break}
   catch(error){cameraError=error}
  }
  if(!stream)throw cameraError||new Error("No usable camera stream was returned.");
  const video=$("cameraVideo");
  video.srcObject=stream;
  await video.play();
  stream.getVideoTracks().forEach(track=>track.addEventListener("ended",()=>{
   if(stream?.getVideoTracks().every(t=>t.readyState==="ended"))disableCamera();
  },{once:true}));
  $("cameraPreview").hidden=!labSettings.preview;
  $("cameraToggle").textContent="DISABLE CAMERA";$("cameraQuickToggle").textContent="DISABLE CAMERA";
  $("trackingBadge").textContent="SEARCHING";
  $("centerHint").innerHTML="<strong>YOUR HANDS ARE LIVE.</strong><span>Open your palm and swipe across the tower or hall to cast Arcane Slice. Pinch to grab props; use both hands to rotate them.</span>";
  toast("MediaPipe ready. Natural 3D hand tracking enabled.");
 }catch(error){
  console.error("HAND-LABS camera:",error);
  toast(error.name==="NotAllowedError"?"Camera permission was denied.":"Could not start tracking. Check camera access and connection.");
  $("cameraToggle").textContent="ENABLE TWO-HAND TRACKING";
 }finally{$("cameraToggle").disabled=false}
}
function disableCamera(){
 if(stream)stream.getTracks().forEach(track=>track.stop());
 stream=null;$("cameraVideo").srcObject=null;$("cameraPreview").hidden=true;
 $("cameraToggle").textContent="ENABLE TWO-HAND TRACKING";$("cameraQuickToggle").textContent="ENABLE CAMERA";
 $("trackingBadge").textContent="OFFLINE";
 hideHand("Left");hideHand("Right");
 $("centerHint").style.opacity="1";
 toast("Camera disconnected. Mouse controls remain available.");
}
function detectHands(){
 const video=$("cameraVideo");
 if(document.hidden||!stream||!handLandmarker||video.readyState<2||video.currentTime===lastVideoTime)return;
 const now=performance.now();
 // Keep inference near 30 Hz while the scene renderer remains independent.
 // This avoids running the full two-hand model on every 60 Hz display frame.
 if(now-lastInferenceAt<1000/30)return;
 lastInferenceAt=now;
 lastVideoTime=video.currentTime;
 let result;
 try{result=handLandmarker.detectForVideo(video,now)}
 catch(error){console.warn("HAND-LABS frame skipped after detector error.",error);return}
 const seen=new Set();
 for(let i=0;i<result.landmarks.length;i++){
  const category=result.handedness[i]?.[0]?.categoryName;
  const label=category==="Left"?"Right":category==="Right"?"Left":null;
  if(!label)continue;
  seen.add(label);
  const hand=hands[label]||(hands[label]=makeHand(label));
  // Tasks Vision exposes handedness confidence, not per-keypoint visibility.
  // Estimate pose quality from 3D bone-length consistency instead.
  updateHandGesture(label,result.landmarks[i],result.worldLandmarks?.[i],now,1);
 }
 for(const label of ["Left","Right"]){
  if(seen.has(label))continue;
  const hand=hands[label];
  // Never leave a predicted/stale hand rendered after its detection vanished.
  // This removes the ghost-hand duplicate rather than drawing an old pose.
  hideHand(label);
 }
 updateHeldObjects();
 $("centerHint").style.opacity=seen.size?"0":"1";
 $("trackingBadge").textContent=seen.size+"/2 ACTIVE";
 const depthSources=["Left","Right"].filter(k=>hands[k]?.visible).map(k=>hands[k].lastDepthSource);
 $("depthReadout").textContent=depthSources.includes("MEDIAPIPE 3D")?"MEDIAPIPE 3D · RELATIVE DEPTH":"MONOCULAR · ESTIMATED RANGE";
 const jointHand=["Right","Left"].map(k=>hands[k]).find(h=>h?.visible&&h.worldJointPositions);
 if(jointHand){const tip=jointHand.worldJointPositions[8];$("joint3DReadout").textContent=`${jointHand.label.toUpperCase()} INDEX TIP · X ${(tip.x*1000).toFixed(0)}  Y ${(tip.y*1000).toFixed(0)}  Z ${(tip.z*1000).toFixed(0)} MM · WRIST ORIGIN`}
 else $("joint3DReadout").textContent="3D JOINT COORDINATES · WAITING FOR WORLD LANDMARKS";
 if(seen.size===2)$("centerHint").innerHTML="<strong>BOTH HANDS TRACKED.</strong><span>Swipe an open palm to cast · pinch to grab · move into props to push · use both hands to rotate.</span>";
 $("gestureReadout").textContent=["Left","Right"].map(k=>{
  const h=hands[k];if(!h?.visible)return k+": —";
  return k+": "+h.gesture.toUpperCase();
 }).join("  /  ");
}

function toast(message){
 const el=$("toast");el.textContent=message;el.classList.add("show");
 clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove("show"),2600);
}
function removeObject(item){
 const i=objects.indexOf(item);if(i>=0)objects.splice(i,1);
 world.removeRigidBody(item.body);scene.remove(item.mesh);item.geometry.dispose();item.material.dispose();
 for(const key of ["Left","Right","Mouse"])if(grabs[key]===item){grabs[key]=null;gripOffsets[key]=null}
 if(selected===item)selectObject(null);
 countObjects();
}

document.querySelectorAll("[data-spawn]").forEach(btn=>btn.addEventListener("click",()=>{
 document.querySelectorAll("[data-spawn]").forEach(b=>b.classList.remove("selected"));
 btn.classList.add("selected");spawn(btn.dataset.spawn);toast(btn.dataset.spawn.toUpperCase()+" added");
}));
$("cameraToggle").addEventListener("click",()=>stream?disableCamera():enableCamera());
$("cameraQuickToggle").addEventListener("click",()=>stream?disableCamera():enableCamera());
$("labToggle").addEventListener("click",()=>{
 const open=$("workspace").classList.toggle("show-lab-panels");
 $("labToggle").textContent=open?"HIDE LAB CONTROLS":"LAB CONTROLS";
});
document.querySelectorAll("[data-spell]").forEach(button=>button.addEventListener("click",()=>{
 activeSpell=button.dataset.spell;
 document.querySelectorAll("[data-spell]").forEach(b=>b.classList.toggle("selected",b===button));
 const hints={spark:"OPEN PALM · SWIPE TO CAST A SPARK",gust:"OPEN PALM · SWIPE TO RELEASE A GUST",pulse:"OPEN PALM · SWIPE TO SEND A PULSE",slice:"OPEN PALM · SWIPE HORIZONTALLY TO SLICE STRUCTURES",lift:"OPEN PALM · SWIPE UPWARD TO LIFT DEBRIS",burst:"OPEN PALM · SWIPE TO BURST STONE PROPS"};
 $("magicInstructions").textContent=hints[activeSpell]||"OPEN PALM · SWIPE TO CAST";
}));
$("resetScene").addEventListener("click",()=>{
 for(const item of [...objects])removeObject(item);
 magicWorld?.reset();selectObject(null);
 $("objectCount").textContent=String(magicWorld?.remainingStructures??0).padStart(2,"0")+" STRUCTURES";
 toast("Meadow restored. Structures rebuilt.");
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
function playTone(frequency=520,duration=.07){
 if(!labSettings.sound)return;
 try{
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;
  const ctx=audioContext||(audioContext=new Audio());if(ctx.state==="suspended")ctx.resume();
  const oscillator=ctx.createOscillator(),gain=ctx.createGain();oscillator.type="sine";oscillator.frequency.value=frequency;
  gain.gain.setValueAtTime(.045,ctx.currentTime);gain.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+duration);
  oscillator.connect(gain);gain.connect(ctx.destination);oscillator.start();oscillator.stop(ctx.currentTime+duration);
 }catch(error){console.debug("Audio feedback unavailable",error)}
}
function clearObjects(){for(const item of [...objects])removeObject(item);selectObject(null)}
function updateToggle(id,active,onText,offText){const button=$(id);button.classList.toggle("active",active);button.textContent=active?onText:offText}
function applyTheme(theme){
 labSettings.theme=theme;
 const themes={ice:{bg:0xcbd1d8,floor:0xb9c1ca},midnight:{bg:0x111827,floor:0x293548},studio:{bg:0xd6d0c8,floor:0xbcb3a8},void:{bg:0x171326,floor:0x29213e}};
 const t=themes[theme]||themes.ice;scene.background.setHex(t.bg);scene.fog.color.setHex(t.bg);floor.material.color.setHex(t.floor);
}
function duplicateSelected(){
 if(!selected){toast("Select an object to duplicate.");return}
 const source=selected,copy=spawn(source.type,source.mesh.position.clone().add(v3(.8,.9,.35)));
 copy.mass=source.mass;copy.bounce=source.bounce;copy.collider.setMass(copy.mass);copy.collider.setRestitution(copy.bounce);
 $("massRange").value=copy.mass;$("bounceRange").value=copy.bounce;playTone(720,.06);toast("Object duplicated.");
}
function randomizeScene(){
 const types=["box","sphere","ball","plank","cylinder","capsule","cone"];
 if(!objects.length){for(let i=0;i<7;i++)spawn(types[i],v3((Math.random()-.5)*5,2.5+Math.random()*3,(Math.random()-.5)*2))}
 else objects.forEach(item=>{
  const p=v3((Math.random()-.5)*6,2+Math.random()*4,(Math.random()-.5)*3);
  item.body.setTranslation({x:p.x,y:p.y,z:p.z},true);item.body.setLinvel({x:(Math.random()-.5)*2,y:Math.random()*1.5,z:(Math.random()-.5)*2},true);
  item.material.color.setHSL(Math.random(),.48,.62);
 });
 toast("Playground randomized.");
}
function loadPreset(name){
 clearObjects();
 if(name==="tower"){for(let y=0;y<5;y++)spawn("box",v3(0,.55+y*1.02,0));spawn("ball",v3(-2,3.2,0))}
 else if(name==="domino"){
  for(let i=0;i<9;i++){
   const domino=spawn("plank",v3(-3.2+i*.8,.95,0));
   const rotation=new THREE.Quaternion().setFromAxisAngle(up,Math.PI/2);
   domino.body.setRotation({x:rotation.x,y:rotation.y,z:rotation.z,w:rotation.w},true);
   domino.mesh.quaternion.copy(rotation);
  }
  spawn("ball",v3(-4.1,1.1,0));
 }
 else if(name==="bounce"){for(let i=0;i<5;i++)spawn("ball",v3(-2+i,2.5+i*.35,0))}
 else if(name==="shapes")["box","sphere","cylinder","capsule","cone","plank"].forEach((type,i)=>spawn(type,v3(-2.5+(i%3)*2.5,2.2+Math.floor(i/3)*1.5,0)));
 selectObject(null);toast(name.toUpperCase()+" LAB LOADED");
}
$("gravityRange").addEventListener("input",e=>{labSettings.gravity=Number(e.target.value);$("gravityValue").textContent=labSettings.gravity.toFixed(1);if(world)world.gravity={x:0,y:-labSettings.gravity,z:0}});
$("speedRange").addEventListener("input",e=>{labSettings.timeScale=Number(e.target.value);$("speedValue").textContent=labSettings.timeScale.toFixed(2)+"×"});
$("pushRange").addEventListener("input",e=>{
 labSettings.handFriction=Number(e.target.value);$("pushValue").textContent=labSettings.handFriction.toFixed(2);
 for(const hand of Object.values(hands))if(hand){
  const proxies=[hand.collisionRig.palm,hand.collisionRig.forearm,...hand.fingerBones.map(f=>f.collision)];
  for(const proxy of proxies)proxy.collider.setFriction(labSettings.handFriction);
  hand.collisionRig.palmVolume.setFriction(labSettings.handFriction);
 }
});
$("smoothingRange").addEventListener("input",e=>{labSettings.smoothing=Number(e.target.value);$("smoothingValue").textContent=labSettings.smoothing.toFixed(2)+"×"});
$("grabRange").addEventListener("input",e=>{labSettings.grabRange=Number(e.target.value);$("grabValue").textContent=String(Math.round(labSettings.grabRange))+" units"});
$("throwRange").addEventListener("input",e=>{labSettings.throwStrength=Number(e.target.value);$("throwValue").textContent=labSettings.throwStrength.toFixed(2)+"×"});
$("toggleSnap").addEventListener("click",()=>{labSettings.snap=!labSettings.snap;updateToggle("toggleSnap",labSettings.snap,"SNAP GRID · ON","SNAP GRID · OFF")});
$("toggleTrails").addEventListener("click",()=>{labSettings.trails=!labSettings.trails;updateToggle("toggleTrails",labSettings.trails,"HAND TRAILS · ON","HAND TRAILS · OFF")});
$("toggleSound").addEventListener("click",()=>{labSettings.sound=!labSettings.sound;updateToggle("toggleSound",labSettings.sound,"AUDIO CUES · ON","AUDIO CUES · OFF")});
$("togglePreview").addEventListener("click",()=>{labSettings.preview=!labSettings.preview;$("cameraPreview").hidden=!labSettings.preview||!stream;updateToggle("togglePreview",labSettings.preview,"CAMERA PREVIEW · ON","CAMERA PREVIEW · OFF")});
$("duplicateObject").addEventListener("click",duplicateSelected);
$("randomizeScene").addEventListener("click",randomizeScene);
$("clearObjects").addEventListener("click",()=>{clearObjects();toast("All objects cleared.")});
$("screenshotScene").addEventListener("click",()=>{try{const link=document.createElement("a");renderer.render(scene,camera);link.download="hand-labs-capture.png";link.href=renderer.domElement.toDataURL("image/png");link.click();toast("3D scene screenshot saved.")}catch(error){toast("Screenshot unavailable in this browser.")}});
$("fullscreenScene").addEventListener("click",()=>{if(!document.fullscreenElement)document.documentElement.requestFullscreen?.().catch(()=>toast("Fullscreen unavailable."));else document.exitFullscreen?.()});
$("themeSelect").addEventListener("change",e=>applyTheme(e.target.value));
document.querySelectorAll("[data-preset]").forEach(button=>button.addEventListener("click",()=>loadPreset(button.dataset.preset)));
document.addEventListener("keydown",e=>{
 if(["INPUT","SELECT","TEXTAREA"].includes(document.activeElement?.tagName))return;
 if(e.code==="Space"){e.preventDefault();$("pausePhysics").click()}
 if(e.key.toLowerCase()==="f")$("fullscreenScene").click();
 if(e.key.toLowerCase()==="r")$("resetScene").click();
 if(e.key==="Delete"&&selected)removeObject(selected);
 if(["1","2","3","4","5","6","7"].includes(e.key))spawn(["box","sphere","ball","plank","cylinder","capsule","cone"][Number(e.key)-1]);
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
  updateHeldObjects();
  world.timestep=(1/60)*labSettings.timeScale;world.gravity={x:0,y:-labSettings.gravity,z:0};world.step();
  for(const item of objects){
   const p=item.body.translation(),q=item.body.rotation();
   item.mesh.position.set(p.x,p.y,p.z);item.mesh.quaternion.set(q.x,q.y,q.z,q.w);
  }
 }
 magicWorld?.update();
 renderer.render(scene,camera);
}
document.addEventListener("visibilitychange",()=>{
 if(document.hidden){hideHand("Left");hideHand("Right")}
 else lastVideoTime=-1;
});
addEventListener("resize",()=>{
 camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
 renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.0));
});
await initPhysics();
requestAnimationFrame(animate);
