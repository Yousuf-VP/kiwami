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
 hand.palm.scale.set(Math.max(.22,across.length()*.58),Math.max(.25,along.length()*.47),.105);
 hand.thenar.position.copy(center).addScaledVector(xAxis,-across.length()*.20).addScaledVector(yAxis,-along.length()*.08);
 hand.thenar.quaternion.copy(hand.palm.quaternion);
 hand.hypothenar.position.copy(center).addScaledVector(xAxis,across.length()*.20).addScaledVector(yAxis,-along.length()*.10);
 hand.hypothenar.quaternion.copy(hand.palm.quaternion);
 p.forEach((point,i)=>hand.joints[i].position.copy(point));
 let proxyIndex=1;
 for(let f=0;f<5;f++)for(let s=0;s<3;s++){
  const a=p[chains[f][s]],b=p[chains[f][s+1]];
  poseBone(hand.bones[f][s],a,b,1);
  setProxy(hand.proxies[proxyIndex++],a,b);
 }
 const wrist=p[0],base=palmCenter;
 const armEnd=wrist.clone().add(wrist.clone().sub(base).normalize().multiplyScalar(.95));
 hand.arm.position.copy(wrist).add(armEnd).multiplyScalar(.5);
 hand.arm.quaternion.setFromUnitVectors(up,wrist.clone().sub(armEnd).normalize());
 hand.arm.scale.y=wrist.distanceTo(armEnd);
 for(let i=0;i<5;i++){
  const tip=p[[4,8,12,16,20][i]],prev=p[[3,7,11,15,19][i]];
  hand.nails[i].position.copy(tip).lerp(prev,.22);
 }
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
boot().catch(error=>{console.error("HAND-LABS boot failed",error);toast("3D physics failed to initialize. Reload the experience.")}); const wrist=p[0],base=palmCenter;
 const armEnd=wrist.clone().add(wrist.clone().sub(base).normalize().multiplyScalar(.92));
 const armVector=wrist.clone().sub(armEnd);
 hand.arm.position.copy(wrist).add(armEnd).multiplyScalar(.5);
 hand.arm.quaternion.setFromUnitVectors(up,armVector.clone().normalize());
 hand.arm.scale.y=armVector.length();
 hand.cuff.position.copy(wrist).addScaledVector(armEnd.clone().sub(wrist).normalize(),.10);
 hand.cuff.quaternion.copy(hand.arm.quaternion);
 for(let i=0;i<5;i++){
  const tip=p[[4,8,12,16,20][i]],prev=p[[3,7,11,15,19][i]];
  hand.nails[i].position.copy(tip).lerp(prev,.22);
 }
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
