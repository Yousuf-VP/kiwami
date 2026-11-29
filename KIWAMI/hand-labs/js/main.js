import * as THREE from "three";
import RAPIER from "@dimforge/rapier3d-compat";
import { FilesetResolver, HandLandmarker } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm";

const $ = id => document.getElementById(id), viewport = $("viewport");
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x111b2a); scene.fog = new THREE.Fog(0x111b2a,24,78);
const camera = new THREE.PerspectiveCamera(55,innerWidth/innerHeight,.1,140); camera.position.set(0,5.2,13.5); camera.lookAt(0,2.1,0);
const renderer = new THREE.WebGLRenderer({antialias:true,powerPreference:"high-performance"});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.7)); renderer.setSize(innerWidth,innerHeight); renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap; renderer.outputColorSpace=THREE.SRGBColorSpace; renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.12; viewport.appendChild(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xd7edff,0x283344,2.05));
const keyLight=new THREE.DirectionalLight(0xfff3df,3.2); keyLight.position.set(-7,13,8); keyLight.castShadow=true; keyLight.shadow.mapSize.set(1536,1536); scene.add(keyLight);
const rimLight=new THREE.PointLight(0x55dfff,85,35); rimLight.position.set(7,7,-7); scene.add(rimLight);
const warmLight=new THREE.PointLight(0xffa66b,35,24); warmLight.position.set(-8,4,3); scene.add(warmLight);
const floor=new THREE.Mesh(new THREE.PlaneGeometry(100,100),new THREE.MeshStandardMaterial({color:0x344252,roughness:.88,metalness:.08})); floor.rotation.x=-Math.PI/2; floor.position.y=-.16; floor.receiveShadow=true; scene.add(floor);
const grid=new THREE.GridHelper(100,100,0x68859b,0x43576b); grid.position.y=-.145; scene.add(grid);
for(let i=-4;i<=4;i++){const p=new THREE.Mesh(new THREE.BoxGeometry(.16,3.5,.16),new THREE.MeshStandardMaterial({color:0x536779,metalness:.58,roughness:.34}));p.position.set(i*4,1.6,-12);p.castShadow=true;scene.add(p)}
for(let i=-3;i<=3;i++){const beam=new THREE.Mesh(new THREE.BoxGeometry(.12,.12,15),new THREE.MeshStandardMaterial({color:0x536779,metalness:.45,roughness:.4}));beam.position.set(i*5,3.5,-5);scene.add(beam)}
let world,handLandmarker,stream=null,lastVideoTime=-1,paused=false,lastFrame=performance.now(),fpsWindow=performance.now(),frameCount=0,selected=null,serial=0;
const objects=[],hands={Left:null,Right:null},grabs={Left:null,Right:null,Mouse:null},raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2(),up=new THREE.Vector3(0,1,0);
const pairs=[[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
const triangles=[[0,5,9],[0,9,13],[0,13,17],[5,9,13],[5,13,17]], palette={Left:{line:0x69eaff,joint:0xc9faff,palm:0x45cde8},Right:{line:0xff9ccf,joint:0xffd8e9,palm:0xe96da8}};
const v3=(x,y,z)=>new THREE.Vector3(x,y,z);
function makeHand(label){
 const c=palette[label],group=new THREE.Group(),lineMat=new THREE.MeshBasicMaterial({color:c.line,transparent:true,opacity:.96}),jointMat=new THREE.MeshStandardMaterial({color:c.joint,metalness:.22,roughness:.2,emissive:c.line,emissiveIntensity:.3}),palmMat=new THREE.MeshBasicMaterial({color:c.palm,wireframe:true,transparent:true,opacity:.38,depthWrite:false,side:THREE.DoubleSide});
 const boneGeo=new THREE.CylinderGeometry(.018,.026,1,7),jointGeo=new THREE.SphereGeometry(.043,12,10);
 const bones=pairs.map(()=>{const m=new THREE.Mesh(boneGeo,lineMat);group.add(m);return m}),joints=Array.from({length:21},()=>{const m=new THREE.Mesh(jointGeo,jointMat);group.add(m);return m});
 const palmGeo=new THREE.BufferGeometry(),palm=new THREE.Mesh(palmGeo,palmMat);group.add(palm);
 const outline=new THREE.LineLoop(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:c.line,transparent:true,opacity:.95}));group.add(outline);scene.add(group);
 return {group,bones,joints,palm,palmGeo,outline,points:[],previous:Array.from({length:21},()=>new THREE.Vector3()),pinching:false,open:false,worldPoint:v3(0,2,0),velocity:v3(0,0,0),lastTime:0};
}
function mapPoint(p){return v3((.5-p.x)*13.5,THREE.MathUtils.clamp(4.2-p.y*7.4,.35,7.2),THREE.MathUtils.clamp(-p.z*5.2,-2.6,2.6))}
function clipPoint(from,to){
 const delta=to.clone().sub(from),distance=delta.length();if(distance<.0001||!objects.length)return to;
 raycaster.set(from,delta.normalize());raycaster.far=distance+.04;
 const hits=raycaster.intersectObjects(objects.map(o=>o.mesh),false);
 return hits.length?hits[0].point.clone().addScaledVector(hits[0].face?.normal||up,.055):to;
}
function drawHand(hand,landmarks,now){
 const raw=landmarks.map(mapPoint),points=raw.map((p,i)=>hand.lastTime?clipPoint(hand.previous[i],p):p),dt=hand.lastTime?Math.max(.001,(now-hand.lastTime)/1000):1/30,old=hand.points[0]?.clone();
 hand.points=points;points.forEach((p,i)=>{hand.joints[i].position.copy(p);hand.previous[i].copy(p)});
 hand.bones.forEach((m,i)=>{const [a,b]=pairs[i],d=points[b].clone().sub(points[a]);m.position.copy(points[a]).add(points[b]).multiplyScalar(.5);m.quaternion.setFromUnitVectors(up,d.clone().normalize());m.scale.set(1,Math.max(.001,d.length()),1)});
 const verts=[];for(const tri of triangles)for(const i of tri)verts.push(...points[i].toArray());hand.palmGeo.setAttribute("position",new THREE.Float32BufferAttribute(verts,3));hand.palmGeo.computeVertexNormals();
 hand.outline.geometry.dispose();hand.outline.geometry=new THREE.BufferGeometry().setFromPoints([0,5,9,13,17].map(i=>points[i]));
 hand.worldPoint=points[8].clone();if(old)hand.velocity.copy(points[0]).sub(old).multiplyScalar(1/dt);hand.lastTime=now;hand.group.visible=true;
}
function setStatus(label,message,active){$(label==="Left"?"leftStatus":"rightStatus").textContent=message;$(label==="Left"?"leftDot":"rightDot").classList.toggle("active",active)}
function selectObject(item){selected=item;$("inspectorEmpty").hidden=!!item;$("inspectorContent").hidden=!item;if(!item)return;$("selectedName").textContent=item.type.toUpperCase()+" #"+item.id;$("massRange").value=item.mass;$("massValue").textContent=item.mass.toFixed(1)+" kg";$("bounceRange").value=item.bounce;$("bounceValue").textContent=item.bounce.toFixed(2)}
function countObjects(){$("objectCount").textContent=String(objects.length).padStart(2,"0")+" OBJECTS"}
function buildGeometry(type){let geometry,material,half;if(type==="sphere"||type==="ball"){geometry=new THREE.SphereGeometry(.48,32,24);material=new THREE.MeshStandardMaterial({color:type==="ball"?0x4b8fff:0xa4cbdc,roughness:type==="ball"?.24:.42,metalness:.16});half=[.48,.48,.48]}else if(type==="plank"){geometry=new THREE.BoxGeometry(1.8,.22,.38);material=new THREE.MeshStandardMaterial({color:0xb18b67,roughness:.62});half=[.9,.11,.19]}else{geometry=new THREE.BoxGeometry(1,1,1);material=new THREE.MeshStandardMaterial({color:0x819bad,roughness:.5,metalness:.2});half=[.5,.5,.5]}return{geometry,material,half}}
function spawn(type="box",position){if(!world)return;const{geometry,material,half}=buildGeometry(type),mesh=new THREE.Mesh(geometry,material),p=position||v3((Math.random()-.5)*4,4.2+Math.random()*1.8,(Math.random()-.5)*2);mesh.position.copy(p);mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);
 const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x,p.y,p.z).setLinearDamping(.12).setAngularDamping(.16)),desc=(type==="sphere"||type==="ball"?RAPIER.ColliderDesc.ball(.48):RAPIER.ColliderDesc.cuboid(...half)).setMass(1).setRestitution(type==="ball"?.82:.35).setFriction(.72),collider=world.createCollider(desc,body),item={id:++serial,type,mesh,body,collider,geometry,material,mass:1,bounce:type==="ball"?.82:.35};
 objects.push(item);selectObject(item);countObjects();return item}
function nearest(point,max=1.7){let result=null,best=max;for(const o of objects){const d=o.mesh.position.distanceTo(point);if(d<best){best=d;result=o}}return result}
function updateHand(label,landmarks,now){
 const hand=hands[label]||(hands[label]=makeHand(label));drawHand(hand,landmarks,now);
 const d=Math.hypot(landmarks[4].x-landmarks[8].x,landmarks[4].y-landmarks[8].y),pinch=hand.pinching?d<.085:d<.062,extended=[8,12,16,20].filter((tip,i)=>landmarks[tip].y<landmarks[[6,10,14,18][i]].y-.025).length;hand.open=extended>=3;
 if(pinch&&!hand.pinching){const target=nearest(hand.worldPoint);if(target){grabs[label]=target;selectObject(target)}}
 if(!pinch&&hand.pinching&&grabs[label]){const v=hand.velocity.clone().multiplyScalar(.9);grabs[label].body.setLinvel({x:v.x,y:v.y,z:v.z},true);grabs[label]=null}
 hand.pinching=pinch;const held=grabs[label];
 if(held){const other=hands[label==="Left"?"Right":"Left"],twoHand=grabs[label==="Left"?"Right":"Left"]===held&&other?.group.visible;
  if(twoHand){const mid=hand.worldPoint.clone().add(other.worldPoint).multiplyScalar(.5),stretch=THREE.MathUtils.clamp(hand.worldPoint.distanceTo(other.worldPoint)/1.5,.72,1.55);held.mesh.scale.set(stretch,1,1);held.body.setTranslation({x:mid.x,y:mid.y,z:mid.z+.12},true)}
  else{held.mesh.scale.setScalar(1);const p=hand.worldPoint.clone().add(v3(0,0,.12));held.body.setTranslation({x:p.x,y:p.y,z:p.z},true)}
  held.body.setLinvel({x:0,y:0,z:0},true);held.body.setAngvel({x:0,y:0,z:0},true)}
 if(hand.open&&!pinch)for(const o of objects){const offset=o.mesh.position.clone().sub(hand.worldPoint),dist=offset.length();if(dist<1.15&&dist>.01){const f=offset.normalize().multiplyScalar((1.15-dist)*.16);o.body.applyImpulse({x:f.x,y:f.y+.025,z:f.z},true)}}
 setStatus(label,pinch?"Pinching · holding":hand.open?"Open palm · push":"Tracking active",true);
}
function hideHand(label){const h=hands[label];if(h){h.group.visible=false;h.lastTime=0}const held=grabs[label];if(held)held.mesh.scale.setScalar(1);grabs[label]=null;setStatus(label,"Not detected",false)}
async function initPhysics(){await RAPIER.init();world=new RAPIER.World({x:0,y:-9.81,z:0});const floorBody=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,-.16,0));world.createCollider(RAPIER.ColliderDesc.cuboid(50,.16,50).setFriction(.92),floorBody);spawn("box",v3(-1.15,2.1,0));spawn("sphere",v3(1.1,3.05,0));spawn("plank",v3(0,4.1,-1));selectObject(null)}
async function enableCamera(){if(!navigator.mediaDevices?.getUserMedia){toast("Camera access unavailable. Use a supported browser over HTTPS.");return}$("cameraToggle").disabled=true;$("cameraToggle").textContent="STARTING TRACKING…";try{
 if(!handLandmarker){const vision=await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");handLandmarker=await HandLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:"https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",delegate:"GPU"},runningMode:"VIDEO",numHands:2,minHandDetectionConfidence:.58,minHandPresenceConfidence:.55,minTrackingConfidence:.55})}
 stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:"user",width:{ideal:1280},height:{ideal:720}}});const video=$("cameraVideo");video.srcObject=stream;await video.play();$("cameraPreview").hidden=false;$("cameraToggle").textContent="DISABLE CAMERA";$("trackingBadge").textContent="SEARCHING";$("centerHint").innerHTML="<strong>SHOW BOTH HANDS.</strong><span>Pinch to grab. Release to throw. Use both hands together to stretch.</span>";toast("Camera ready. Two-hand tracking enabled.")
 }catch(error){console.error("HAND-LABS camera:",error);toast(error.name==="NotAllowedError"?"Camera permission was denied.":"Could not start tracking. Check camera access and connection.");$("cameraToggle").textContent="ENABLE TWO-HAND TRACKING"}finally{$("cameraToggle").disabled=false}}
function disableCamera(){if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;$("cameraVideo").srcObject=null;$("cameraPreview").hidden=true;$("cameraToggle").textContent="ENABLE TWO-HAND TRACKING";$("trackingBadge").textContent="OFFLINE";hideHand("Left");hideHand("Right");$("centerHint").style.opacity="1";toast("Camera disconnected. Mouse controls remain available.")}
function detectHands(){const video=$("cameraVideo");if(!stream||!handLandmarker||video.readyState<2||video.currentTime===lastVideoTime)return;lastVideoTime=video.currentTime;const now=performance.now(),result=handLandmarker.detectForVideo(video,now),seen=new Set();
 for(let i=0;i<result.landmarks.length;i++){const label=result.handedness[i]?.[0]?.categoryName||"Right";seen.add(label);updateHand(label,result.landmarks[i],now)}
 for(const label of ["Left","Right"])if(!seen.has(label))hideHand(label);$("centerHint").style.opacity=seen.size?"0":"1";$("trackingBadge").textContent=seen.size+"/2 ACTIVE";
 if(seen.size===2)$("centerHint").innerHTML="<strong>BOTH HANDS CONNECTED.</strong><span>Grab separate objects, or pinch the same object with both hands to stretch it.</span>"}
function toast(message){const el=$("toast");el.textContent=message;el.classList.add("show");clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove("show"),2600)}
function removeObject(item){const i=objects.indexOf(item);if(i>=0)objects.splice(i,1);world.removeRigidBody(item.body);scene.remove(item.mesh);item.geometry.dispose();item.material.dispose();for(const key of ["Left","Right","Mouse"])if(grabs[key]===item)grabs[key]=null;if(selected===item)selectObject(null);countObjects()}
document.querySelectorAll("[data-spawn]").forEach(btn=>btn.addEventListener("click",()=>{document.querySelectorAll("[data-spawn]").forEach(b=>b.classList.remove("selected"));btn.classList.add("selected");spawn(btn.dataset.spawn);toast(btn.dataset.spawn.toUpperCase()+" added")}));
$("cameraToggle").addEventListener("click",()=>stream?disableCamera():enableCamera());
$("resetScene").addEventListener("click",()=>{for(const o of [...objects])removeObject(o);spawn("box",v3(-1.15,2.1,0));spawn("sphere",v3(1.1,3.05,0));spawn("plank",v3(0,4.1,-1));selectObject(null);toast("Playground reset.")});
$("pausePhysics").addEventListener("click",()=>{paused=!paused;$("pausePhysics").textContent=paused?"▶ RESUME PHYSICS":"Ⅱ PAUSE PHYSICS"});
$("deleteObject").addEventListener("click",()=>{if(selected){removeObject(selected);toast("Selected object deleted.")}});
$("massRange").addEventListener("input",e=>{if(!selected)return;selected.mass=Number(e.target.value);selected.body.setAdditionalMass(selected.mass-1,true);$("massValue").textContent=selected.mass.toFixed(1)+" kg"});
$("bounceRange").addEventListener("input",e=>{if(!selected)return;selected.bounce=Number(e.target.value);selected.collider.setRestitution(selected.bounce);$("bounceValue").textContent=selected.bounce.toFixed(2)});
renderer.domElement.addEventListener("pointerdown",e=>{pointer.set(e.clientX/innerWidth*2-1,-(e.clientY/innerHeight)*2+1);raycaster.setFromCamera(pointer,camera);const hits=raycaster.intersectObjects(objects.map(o=>o.mesh),false);if(!hits.length)return;const item=objects.find(o=>o.mesh===hits[0].object);selectObject(item);grabs.Mouse=item;item.body.setTranslation({x:hits[0].point.x,y:hits[0].point.y,z:hits[0].point.z},true)});
renderer.domElement.addEventListener("pointermove",e=>{const item=grabs.Mouse;if(!item)return;pointer.set(e.clientX/innerWidth*2-1,-(e.clientY/innerHeight)*2+1);raycaster.setFromCamera(pointer,camera);const plane=new THREE.Plane(new THREE.Vector3(0,0,1),0),p=new THREE.Vector3();if(raycaster.ray.intersectPlane(plane,p))item.body.setTranslation({x:p.x,y:Math.max(.55,p.y),z:0},true)});
addEventListener("pointerup",()=>{grabs.Mouse=null});
function animate(now){requestAnimationFrame(animate);frameCount++;if(now-fpsWindow>600){$("fpsReadout").textContent=Math.round(frameCount*1000/(now-fpsWindow))+" FPS";frameCount=0;fpsWindow=now}detectHands();if(world&&!paused){world.timestep=1/60;world.step();for(const o of objects){const p=o.body.translation(),q=o.body.rotation();o.mesh.position.set(p.x,p.y,p.z);o.mesh.quaternion.set(q.x,q.y,q.z,q.w)}}renderer.render(scene,camera)}
addEventListener("resize",()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.7))});
await initPhysics();requestAnimationFrame(animate);
