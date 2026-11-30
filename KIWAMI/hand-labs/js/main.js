import * as THREE from "three";
import RAPIER from "@dimforge/rapier3d-compat";
import { FilesetResolver, HandLandmarker } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm";

const $ = id => document.getElementById(id);
const viewport = $("viewport");
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xcbd5df);
scene.fog = new THREE.Fog(0xcbd5df, 28, 75);
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, .1, 100);
camera.position.set(0, 4.8, 12.5);
camera.lookAt(0, 2.1, 0);
const renderer = new THREE.WebGLRenderer({antialias:true, powerPreference:"high-performance"});
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
viewport.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xffffff,0x8292a4,2));
const sun = new THREE.DirectionalLight(0xffffff,2.2);
sun.position.set(-5,10,7); scene.add(sun);
const rim = new THREE.PointLight(0xb9e8ff,32,30);
rim.position.set(5,7,-5); scene.add(rim);

const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(100,100),new THREE.MeshStandardMaterial({color:0xb9c5d0,roughness:.95}));
floorMesh.rotation.x=-Math.PI/2; floorMesh.position.y=0; scene.add(floorMesh);
const grid = new THREE.GridHelper(100,100,0x8798a8,0xaebbc8);
grid.position.y=.006; scene.add(grid);

let world, landmarker, stream=null, lastVideoTime=-1, paused=false;
const objects=[], hands={Left:null,Right:null}, grabs={Left:null,Right:null,Mouse:null};
let serial=0, selected=null, frameCount=0, fpsAt=performance.now();
const up=new THREE.Vector3(0,1,0), v=(x,y,z)=>new THREE.Vector3(x,y,z);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const chains=[[1,2,3,4],[5,6,7,8],[9,10,11,12],[13,14,15,16],[17,18,19,20]];
const skin=new THREE.MeshStandardMaterial({color:0xb9c2cb,roughness:.7,metalness:0});
const jointMat=new THREE.MeshStandardMaterial({color:0xcbd2d9,roughness:.62});
const nailMat=new THREE.MeshStandardMaterial({color:0xdce2e8,roughness:.65});

function cameraPoint(p, depth=5.4){
 const hh=depth*Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
 const hw=hh*camera.aspect;
 const forward=camera.getWorldDirection(new THREE.Vector3()).normalize();
 const right=new THREE.Vector3().crossVectors(forward,camera.up).normalize();
 const cameraUp=new THREE.Vector3().crossVectors(right,forward).normalize();
 // Landmark X is mirrored to match the mirrored local webcam preview.
 const x=(.5-p.x)*2*hw*.82;
 const y=(.5-p.y)*2*hh*.82;
 return camera.position.clone().addScaledVector(forward,depth).addScaledVector(right,x).addScaledVector(cameraUp,y);
}
function makeBoneMesh(radius){
 const mesh=new THREE.Mesh(new THREE.CylinderGeometry(radius*.82,radius,1,12),skin);
 mesh.castShadow=true; scene.add(mesh); return mesh;
}
function poseBone(mesh,a,b,r){
 const d=b.clone().sub(a),len=d.length();
 mesh.position.copy(a).add(b).multiplyScalar(.5);
 mesh.quaternion.setFromUnitVectors(up,d.normalize());
 mesh.scale.set(1,len,1);
 mesh.geometry.parameters; // geometry is shared-size; radius baked into geometry
}
function makeHand(label){
 const group=new THREE.Group();scene.add(group);
 // Unified matte silicone/clay-like surface, matching the supplied VR hand reference.
 const handMat=new THREE.MeshStandardMaterial({color:0xb8c0c8,roughness:.82,metalness:0});
 const detailMat=new THREE.MeshStandardMaterial({color:0xaeb8c2,roughness:.86,metalness:0});
 // Anatomical palm silhouette: broad metacarpal area, tapered wrist,
 // softly curved finger roots and a shaped thumb web. Extruded and bevelled
 // so the palm has real volume instead of reading as a sphere.
 const palmShape=new THREE.Shape();
 palmShape.moveTo(-.70,-.92);
 palmShape.quadraticCurveTo(-.98,-.76,-.96,-.36);
 palmShape.quadraticCurveTo(-.94,.10,-.86,.56);
 palmShape.quadraticCurveTo(-.80,.91,-.52,.98);
 palmShape.quadraticCurveTo(-.30,.91,-.28,.72);
 palmShape.quadraticCurveTo(-.08,.98,.10,.99);
 palmShape.quadraticCurveTo(.30,1.02,.37,.78);
 palmShape.quadraticCurveTo(.58,.97,.76,.82);
 palmShape.quadraticCurveTo(.98,.70,.91,.42);
 palmShape.quadraticCurveTo(.86,-.10,.75,-.48);
 palmShape.quadraticCurveTo(.66,-.76,.40,-.84);
 palmShape.quadraticCurveTo(.16,-.90,0,-1);
 palmShape.quadraticCurveTo(-.38,-1.08,-.70,-.92);
 const palmGeometry=new THREE.ExtrudeGeometry(palmShape,{depth:.22,bevelEnabled:true,bevelSegments:4,steps:1,bevelSize:.075,bevelThickness:.055,curveSegments:12});
 palmGeometry.translate(0,0,-.11);
 const palm=new THREE.Mesh(palmGeometry,handMat);
 palm.castShadow=true;palm.receiveShadow=true;group.add(palm);
 // A restrained thenar contour defines the thumb mound without a round blob.
 const thenar=new THREE.Mesh(new THREE.SphereGeometry(1,28,20),handMat);
 thenar.castShadow=true;group.add(thenar);
 const bones=chains.map((chain,fi)=>chain.slice(1).map((_,si)=>{
  const radii=fi===0?[.060,.052,.045]:si===0?[.057,.049,.041]:[.050,.043,.036];
  const mesh=new THREE.Mesh(new THREE.CapsuleGeometry(1,1,5,16),handMat);
  mesh.userData.radius=radii[si];mesh.castShadow=true;group.add(mesh);return mesh;
 }));
 const joints=Array.from({length:21},(_,i)=>{
  const isKnuckle=[1,2,5,6,9,10,13,14,17,18].includes(i);
  const radius=i===0?.055:([4,8,12,16,20].includes(i)?.034:isKnuckle?.030:.001);
  const m=new THREE.Mesh(new THREE.SphereGeometry(1,18,14),handMat);
  m.scale.setScalar(radius);m.castShadow=true;group.add(m);return m;
 });
 const arm=new THREE.Mesh(new THREE.CylinderGeometry(.155,.205,1,32,1),handMat);
 arm.castShadow=true;group.add(arm);
 const wristBlend=new THREE.Mesh(new THREE.SphereGeometry(1,28,20),handMat);
 group.add(wristBlend);
 const cuff=new THREE.Mesh(new THREE.SphereGeometry(1,20,16),detailMat);
 group.add(cuff);
 const proxies=[];
 const palmBody=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
 const palmCollider=world.createCollider(RAPIER.ColliderDesc.ball(.31).setFriction(.9).setRestitution(.02),palmBody);
 proxies.push({body:palmBody,collider:palmCollider});
 for(let f=0;f<5;f++)for(let s=0;s<3;s++){
  const radius=f===0?.052:.043;
  const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
  const collider=world.createCollider(RAPIER.ColliderDesc.capsule(.045,radius).setFriction(.85).setRestitution(.01),body);
  proxies.push({body,collider});
 }
 return {label,group,palm,thenar,bones,joints,arm,wristBlend,cuff,proxies,points:Array.from({length:21},()=>v(0,0,0)),visible:false,lastSeen:0,velocity:v(0,0,0),pinching:false,open:false,interaction:v(0,0,0),previousPalm:v(0,0,0)};
}
function setProxy(proxy,a,b){
 const mid=a.clone().add(b).multiplyScalar(.5);
 const direction=b.clone().sub(a);
 const rotation=new THREE.Quaternion().setFromUnitVectors(up,direction.clone().normalize());
 proxy.body.setNextKinematicTranslation({x:mid.x,y:mid.y,z:mid.z});
 proxy.body.setNextKinematicRotation({x:rotation.x,y:rotation.y,z:rotation.z,w:rotation.w});
}
function updateHand(label,landmarks,now){
 const hand=hands[label]||(hands[label]=makeHand(label));
 const pts=landmarks.map(p=>cameraPoint(p));
 // Keep every hand collision shape above the physical floor.
 let minY=Infinity; for(const p of pts)minY=Math.min(minY,p.y);
 if(minY<.22){const lift=.22-minY;pts.forEach(p=>p.y+=lift)}
 const dt=hand.lastSeen?clamp((now-hand.lastSeen)/1000,.008,.08):1/30;
 const palmCenter=pts[0].clone().add(pts[5]).add(pts[9]).add(pts[13]).add(pts[17]).multiplyScalar(.2);
 if(hand.lastSeen){const measured=palmCenter.clone().sub(hand.previousPalm).multiplyScalar(1/dt);hand.velocity.lerp(measured,.45).clampLength(0,6)}
 hand.previousPalm.copy(palmCenter);
 pts.forEach((p,i)=>{if(hand.lastSeen)hand.points[i].lerp(p,.72);else hand.points[i].copy(p)});
 const p=hand.points;
 const center=p[0].clone().add(p[5]).add(p[9]).add(p[13]).add(p[17]).multiplyScalar(.2);
 const across=p[5].clone().sub(p[17]);
 const along=p[9].clone().sub(p[0]);
 const xAxis=across.clone().normalize();
 const yAxis=along.clone().addScaledVector(xAxis,-along.dot(xAxis)).normalize();
 const normal=new THREE.Vector3().crossVectors(xAxis,yAxis).normalize();
 const handFrame=new THREE.Matrix4().makeBasis(xAxis,yAxis,normal);
 hand.palm.position.copy(center);
 hand.palm.quaternion.setFromRotationMatrix(handFrame);
 const palmWidth=Math.max(.32,across.length()*.72);
 const palmLength=Math.max(.38,along.length()*.56);
 hand.palm.scale.set(palmWidth,palmLength,1);
 hand.thenar.position.copy(center).addScaledVector(xAxis,-palmWidth*.48).addScaledVector(yAxis,-palmLength*.22);
 hand.thenar.quaternion.copy(hand.palm.quaternion);
 hand.thenar.scale.set(palmWidth*.25,palmLength*.28,.105);
 p.forEach((point,i)=>hand.joints[i].position.copy(point));
 let proxyIndex=1;
 for(let f=0;f<5;f++)for(let s=0;s<3;s++){
  const a=p[chains[f][s]],b=p[chains[f][s+1]];
  const d=b.clone().sub(a),len=d.length(),mesh=hand.bones[f][s];
  mesh.position.copy(a).add(b).multiplyScalar(.5);
  mesh.quaternion.setFromUnitVectors(up,d.clone().normalize());
  const r=mesh.userData.radius;
  mesh.scale.set(r,Math.max(.035,len*.34),r);
  setProxy(hand.proxies[proxyIndex++],a,b);
 }
 const wrist=p[0],base=palmCenter;
 const armEnd=wrist.clone().add(wrist.clone().sub(base).normalize().multiplyScalar(.92));
 const armVector=wrist.clone().sub(armEnd);
 hand.arm.position.copy(wrist).add(armEnd).multiplyScalar(.5);
 hand.arm.quaternion.setFromUnitVectors(up,armVector.clone().normalize());
 hand.arm.scale.y=armVector.length();
 hand.wristBlend.position.copy(wrist).addScaledVector(armEnd.clone().sub(wrist).normalize(),.12);
 hand.wristBlend.quaternion.copy(hand.arm.quaternion);
 hand.wristBlend.scale.set(.17,.19,.17);
 hand.cuff.position.copy(wrist).addScaledVector(armEnd.clone().sub(wrist).normalize(),.04);
 hand.cuff.quaternion.copy(hand.arm.quaternion);
 hand.cuff.scale.set(.165,.10,.165);
 const palmProxy=hand.proxies[0];
 palmProxy.body.setNextKinematicTranslation({x:center.x,y:center.y,z:center.z});
 const palmRot=new THREE.Quaternion().setFromUnitVectors(v(0,0,1),new THREE.Vector3().crossVectors(across,along).normalize());
 palmProxy.body.setNextKinematicRotation({x:palmRot.x,y:palmRot.y,z:palmRot.z,w:palmRot.w});
 hand.interaction.copy(p[4]).add(p[8]).multiplyScalar(.5);
 hand.lastSeen=now; hand.visible=true; hand.group.visible=true;
 return hand;
}
function hideHand(label){
 const h=hands[label]; if(h){h.visible=false;h.group.visible=false;h.lastSeen=0;h.velocity.set(0,0,0)}
 if(grabs[label]){grabs[label].body.setLinvel({x:0,y:0,z:0},true);grabs[label]=null}
 setStatus(label,"Not detected",false);
}
function setStatus(label,msg,active){$(label==="Left"?"leftStatus":"rightStatus").textContent=msg;$(label==="Left"?"leftDot":"rightDot").classList.toggle("active",active)}
function buildShape(type){
 if(type==="sphere"||type==="ball")return{g:new THREE.SphereGeometry(.48,28,20),m:new THREE.MeshStandardMaterial({color:type==="ball"?0x4d91ff:0xa7cbdc,roughness:.36}),half:[.48,.48,.48]};
 if(type==="plank")return{g:new THREE.BoxGeometry(1.8,.22,.38),m:new THREE.MeshStandardMaterial({color:0xb18b67,roughness:.65}),half:[.9,.11,.19]};
 return{g:new THREE.BoxGeometry(1,1,1),m:new THREE.MeshStandardMaterial({color:0x819bad,roughness:.5,metalness:.12}),half:[.5,.5,.5]};
}
function spawn(type="box",position){
 if(!world)return;
 const {g,m,half}=buildShape(type),mesh=new THREE.Mesh(g,m);
 const p=position||v((Math.random()-.5)*4,3+Math.random()*2,(Math.random()-.5)*1.5);
 mesh.position.copy(p);scene.add(mesh);
 const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x,p.y,p.z).setLinearDamping(.08).setAngularDamping(.12));
 const desc=(type==="sphere"||type==="ball"?RAPIER.ColliderDesc.ball(.48):RAPIER.ColliderDesc.cuboid(...half)).setMass(1).setFriction(.82).setRestitution(type==="ball"?.78:.18);
 const collider=world.createCollider(desc,body);
 const item={id:++serial,type,mesh,body,collider,g,m,mass:1,bounce:type==="ball"?.78:.18};
 objects.push(item);selectObject(item);countObjects();return item;
}
function selectObject(item){
 selected=item;$("inspectorEmpty").hidden=!!item;$("inspectorContent").hidden=!item;if(!item)return;
 $("selectedName").textContent=item.type.toUpperCase()+" #"+item.id;
 $("massRange").value=item.mass;$("massValue").textContent=item.mass.toFixed(1)+" kg";
 $("bounceRange").value=item.bounce;$("bounceValue").textContent=item.bounce.toFixed(2);
}
function countObjects(){$("objectCount").textContent=String(objects.length).padStart(2,"0")+" OBJECTS"}
function nearest(point,max=1.2){let found=null,best=max;for(const item of objects){const d=item.mesh.position.distanceTo(point);if(d<best){found=item;best=d}}return found}
function gestures(label,landmarks,now){
 const h=updateHand(label,landmarks,now);
 const palmWidth=Math.max(.03,Math.hypot(landmarks[5].x-landmarks[17].x,landmarks[5].y-landmarks[17].y));
 const pinch=Math.hypot(landmarks[4].x-landmarks[8].x,landmarks[4].y-landmarks[8].y)/palmWidth;
 const was=h.pinching;h.pinching=was?pinch<.55:pinch<.38;
 const extended=[8,12,16,20].filter((tip,i)=>landmarks[tip].y<landmarks[[6,10,14,18][i]].y-.025).length;
 h.open=extended>=3;
 if(h.pinching&&!was){const item=nearest(h.interaction,1.65);if(item){grabs[label]=item;selectObject(item)}}
 if(!h.pinching&&was&&grabs[label]){const item=grabs[label];item.body.setLinvel({x:h.velocity.x*.75,y:h.velocity.y*.75,z:h.velocity.z*.75},true);grabs[label]=null}
 setStatus(label,h.pinching?(grabs[label]?"Pinching · holding":"Pinch detected"):h.open?"Open palm · push":"Tracking active",true);
}
function updateGrabbed(){
 for(const label of ["Left","Right"]){const item=grabs[label],h=hands[label];if(!item||!h?.visible)continue;
  const target=h.interaction.clone().add(v(0,0,-.2));
  item.body.setTranslation({x:target.x,y:Math.max(.5,target.y),z:target.z},true);
  item.body.setLinvel({x:0,y:0,z:0},true);
 }
}
async function initCamera(){
 if(!navigator.mediaDevices?.getUserMedia){toast("Camera requires HTTPS and a supported browser.");return}
 $("cameraToggle").disabled=true;$("cameraToggle").textContent="STARTING CAMERA…";
 try{
  if(!landmarker){
   const vision=await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
   const options={baseOptions:{modelAssetPath:"https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task"},runningMode:"VIDEO",numHands:2,minHandDetectionConfidence:.55,minHandPresenceConfidence:.5,minTrackingConfidence:.5};
   try{landmarker=await HandLandmarker.createFromOptions(vision,{...options,baseOptions:{...options.baseOptions,delegate:"GPU"}})}
   catch{landmarker=await HandLandmarker.createFromOptions(vision,options)}
  }
  stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:"user",width:{ideal:640},height:{ideal:480},frameRate:{ideal:30}}});
  const video=$("cameraVideo");video.srcObject=stream;await video.play();
  $("cameraPreview").hidden=false;$("cameraToggle").textContent="DISABLE CAMERA";$("trackingBadge").textContent="SEARCHING";
  $("centerHint").innerHTML="<strong>SHOW YOUR HANDS.</strong><span>Move your hands into view. Pinch objects to grab and release to throw.</span>";
  toast("Camera ready. Show one or both hands.");
 }catch(error){console.error(error);toast("Camera/model could not start. Check permission and connection.");$("cameraToggle").textContent="ENABLE TWO-HAND TRACKING"}
 finally{$("cameraToggle").disabled=false}
}
function disableCamera(){
 stream?.getTracks().forEach(t=>t.stop());stream=null;$("cameraVideo").srcObject=null;$("cameraPreview").hidden=true;
 $("cameraToggle").textContent="ENABLE TWO-HAND TRACKING";$("trackingBadge").textContent="OFFLINE";
 hideHand("Left");hideHand("Right");$("centerHint").style.opacity="1";toast("Camera disconnected.");
}
function detect(){
 const video=$("cameraVideo");
 if(!stream||!landmarker||video.readyState<2||video.currentTime===lastVideoTime)return;
 lastVideoTime=video.currentTime;const now=performance.now();
 const result=landmarker.detectForVideo(video,now),seen=new Set();
 for(let i=0;i<result.landmarks.length;i++){
  const side=result.handedness[i]?.[0]?.categoryName;
  const label=side==="Left"?"Right":side==="Right"?"Left":null;if(!label)continue;
  seen.add(label);gestures(label,result.landmarks[i],now);
 }
 for(const label of ["Left","Right"]){if(!seen.has(label)){const h=hands[label];if(h?.visible&&now-h.lastSeen<180)continue;hideHand(label)}}
 $("trackingBadge").textContent=seen.size+"/2 ACTIVE";$("centerHint").style.opacity=seen.size?"0":"1";
 updateGrabbed();
}
function toast(message){const el=$("toast");el.textContent=message;el.classList.add("show");clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove("show"),2600)}
function removeObject(item){
 const i=objects.indexOf(item);if(i>=0)objects.splice(i,1);world.removeRigidBody(item.body);scene.remove(item.mesh);item.g.dispose();item.m.dispose();
 for(const k of ["Left","Right","Mouse"])if(grabs[k]===item)grabs[k]=null;
 if(selected===item)selectObject(null);countObjects();
}
function rayPick(e){
 const pointer=new THREE.Vector2(e.clientX/innerWidth*2-1,-e.clientY/innerHeight*2+1),ray=new THREE.Raycaster();
 ray.setFromCamera(pointer,camera);return ray.intersectObjects(objects.map(o=>o.mesh),false)[0];
}
document.querySelectorAll("[data-spawn]").forEach(btn=>btn.addEventListener("click",()=>{document.querySelectorAll("[data-spawn]").forEach(b=>b.classList.remove("selected"));btn.classList.add("selected");spawn(btn.dataset.spawn)}));
$("cameraToggle").addEventListener("click",()=>stream?disableCamera():initCamera());
$("resetScene").addEventListener("click",()=>{for(const o of [...objects])removeObject(o);spawn("box",v(-1.1,2,0));spawn("sphere",v(1.1,2.8,0));spawn("plank",v(0,3.7,-1));selectObject(null)});
$("pausePhysics").addEventListener("click",()=>{paused=!paused;$("pausePhysics").textContent=paused?"▶ RESUME PHYSICS":"Ⅱ PAUSE PHYSICS"});
$("deleteObject").addEventListener("click",()=>{if(selected)removeObject(selected)});
$("massRange").addEventListener("input",e=>{if(!selected)return;selected.mass=Number(e.target.value);selected.collider.setMass(selected.mass);$("massValue").textContent=selected.mass.toFixed(1)+" kg"});
$("bounceRange").addEventListener("input",e=>{if(!selected)return;selected.bounce=Number(e.target.value);selected.collider.setRestitution(selected.bounce);$("bounceValue").textContent=selected.bounce.toFixed(2)});
renderer.domElement.addEventListener("pointerdown",e=>{const hit=rayPick(e);if(!hit)return;const item=objects.find(o=>o.mesh===hit.object);selectObject(item);grabs.Mouse=item;item.body.setTranslation({x:hit.point.x,y:Math.max(.5,hit.point.y),z:hit.point.z},true)});
renderer.domElement.addEventListener("pointermove",e=>{if(!grabs.Mouse)return;const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2(e.clientX/innerWidth*2-1,-e.clientY/innerHeight*2+1),camera);const plane=new THREE.Plane(new THREE.Vector3(0,0,1),0),p=new THREE.Vector3();if(ray.ray.intersectPlane(plane,p))grabs.Mouse.body.setTranslation({x:p.x,y:Math.max(.5,p.y),z:0},true)});
addEventListener("pointerup",()=>{grabs.Mouse=null});
async function boot(){
 await RAPIER.init();world=new RAPIER.World({x:0,y:-9.81,z:0});
 const floorBody=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,-.12,0));
 world.createCollider(RAPIER.ColliderDesc.cuboid(50,.12,50).setFriction(.95),floorBody);
 spawn("box",v(-1.1,2,0));spawn("sphere",v(1.1,2.8,0));spawn("plank",v(0,3.7,-1));selectObject(null);
 requestAnimationFrame(animate);
}
function animate(now){
 requestAnimationFrame(animate);frameCount++;
 if(now-fpsAt>700){$("fpsReadout").textContent=Math.round(frameCount*1000/(now-fpsAt))+" FPS";frameCount=0;fpsAt=now}
 detect();
 if(world&&!paused){world.timestep=1/60;world.step();for(const item of objects){const p=item.body.translation(),q=item.body.rotation();item.mesh.position.set(p.x,p.y,p.z);item.mesh.quaternion.set(q.x,q.y,q.z,q.w)}}
 renderer.render(scene,camera);
}
addEventListener("resize",()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.5))});
boot().catch(error=>{console.error("HAND-LABS boot failed",error);toast("3D physics failed to initialize. Reload the experience.")});
