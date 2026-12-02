import { createGameplay } from "./gameplay.js";

const $ = (id) => document.getElementById(id);
const toast = $("toast");
let THREE, renderer, scene, camera, clock, gameplay = null, dojoEnvironment = null;
let toastTimeout = 0;
const floatingObjects = [];
const DEFAULT_GAME_SETTINGS = Object.freeze({ quality: "balanced", reducedMotion: false });
let gameSettings = loadGameSettings();
function loadGameSettings(){
 try{
  const saved=JSON.parse(localStorage.getItem("ff-settings")||"{}");
  return {...DEFAULT_GAME_SETTINGS,...saved,quality:["low","balanced","high"].includes(saved.quality)?saved.quality:"balanced",reducedMotion:saved.reducedMotion===true};
 }catch(_){return {...DEFAULT_GAME_SETTINGS}}
}
function saveGameSettings(){try{localStorage.setItem("ff-settings",JSON.stringify(gameSettings))}catch(_){}}
function applyGameSettings(){
 if(renderer){const ratio=devicePixelRatio||1;const cap=gameSettings.quality==="low"?.85:gameSettings.quality==="high"?1.6:1.2;renderer.setPixelRatio(Math.min(ratio,cap));}
}
function showToast(message){toast.textContent=message;toast.classList.add("show");clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>toast.classList.remove("show"),3000)}

function addInkOutline(root,scale=1.035){
 const meshes=[];root.traverse(o=>{if(o.isMesh&&!o.userData.inkOutline)meshes.push(o)});
 for(const mesh of meshes){
  if(mesh.material?.transparent&&mesh.material.opacity<.2)continue;
  const outline=new THREE.Mesh(mesh.geometry,new THREE.MeshBasicMaterial({color:0x100a09,side:THREE.BackSide,depthWrite:true,toneMapped:false}));
  outline.name="inkOutline";outline.userData.inkOutline=true;outline.scale.setScalar(scale);outline.renderOrder=(mesh.renderOrder||0)-1;mesh.add(outline);
 }
}
function createDojoEnvironment(){
 const group=new THREE.Group(),toon=c=>new THREE.MeshToonMaterial({color:c});
 const wood=toon(0xb9784e),woodLight=toon(0xd49a65),woodDark=toon(0x704332),red=toon(0xd94b45),gold=toon(0xf6bd55),bamboo=toon(0x548b57),leaf=toon(0x80b96a);
 const wall=new THREE.Mesh(new THREE.PlaneGeometry(32,15),toon(0xd7a875));wall.position.set(0,3,-10.8);group.add(wall);
 for(const x of [-14,-9,-4,1,6,11,16]){const p=new THREE.Mesh(new THREE.BoxGeometry(.32,13,.48),woodDark);p.position.set(x,2.8,-10.15);group.add(p)}
 for(const y of [-3.1,2.9,8.8]){const b=new THREE.Mesh(new THREE.BoxGeometry(32,.38,.5),woodDark);b.position.set(0,y,-10.1);group.add(b)}
 for(let col=0;col<8;col++){
  const x=-13.2+col*3.75,panel=new THREE.Mesh(new THREE.PlaneGeometry(3.25,5.45),toon(0xf3d9a8));panel.position.set(x,2.85,-10.35);group.add(panel);
  for(let y=0;y<4;y++){const r=new THREE.Mesh(new THREE.BoxGeometry(3.25,.075,.08),woodDark);r.position.set(x,.35+y*1.65,-10.22);group.add(r)}
  const stile=new THREE.Mesh(new THREE.BoxGeometry(.075,5.45,.08),woodDark);stile.position.set(x,2.85,-10.22);group.add(stile);
 }
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(34,27),toon(0x986044));floor.rotation.x=-Math.PI/2;floor.position.set(0,-3.52,-1);group.add(floor);
 for(let row=0;row<18;row++)for(let col=0;col<4;col++){
  const plank=new THREE.Mesh(new THREE.BoxGeometry(8.35,.075,1.48),[wood,woodLight,woodDark][(row+col*2)%3]);plank.position.set(-12.5+col*8.4,-3.43,-12.5+row*1.48+(col%2)*.12);group.add(plank);
  const seam=new THREE.Mesh(new THREE.BoxGeometry(8.3,.018,.035),toon(0x3b251e));seam.position.set(plank.position.x,-3.385,plank.position.z+.72);group.add(seam);
 }
 const stage=new THREE.Mesh(new THREE.BoxGeometry(24,.28,10),woodDark);stage.position.set(0,-3.28,-3.1);group.add(stage);
 const mat=new THREE.Mesh(new THREE.BoxGeometry(23.8,.12,9.8),toon(0xb77b50));mat.position.set(0,-3.08,-3.1);group.add(mat);
 for(const x of [-6.1,6.1]){const p=new THREE.Mesh(new THREE.BoxGeometry(.58,8.2,.72),red);p.position.set(x,.65,-8.2);group.add(p)}
 const lintel=new THREE.Mesh(new THREE.BoxGeometry(14,.72,.95),red);lintel.position.set(0,4.25,-8.2);group.add(lintel);
 const cap=new THREE.Mesh(new THREE.BoxGeometry(15.2,.32,1.12),woodDark);cap.position.set(0,4.78,-8.2);group.add(cap);
 const crest=new THREE.Mesh(new THREE.CircleGeometry(.9,48),gold);crest.position.set(0,2.15,-7.68);group.add(crest);
 const core=new THREE.Mesh(new THREE.CircleGeometry(.58,48),red);core.position.set(0,2.15,-7.62);group.add(core);
 for(const side of [-1,1])for(let i=0;i<4;i++){
  const x=side*(8.3+i*.72),h=5.3+(i%3)*.8,z=-5.5-(i%2)*.6,stem=new THREE.Mesh(new THREE.CylinderGeometry(.13,.17,h,16),bamboo);stem.position.set(x,-.7+h/2,z);group.add(stem);
  for(let n=0;n<4;n++){const y=-.65+n*h/4,node=new THREE.Mesh(new THREE.TorusGeometry(.14,.035,8,24),gold);node.position.set(x,y,z);node.rotation.x=Math.PI/2;group.add(node);
   for(const dir of [-1,1]){const l=new THREE.Mesh(new THREE.SphereGeometry(.24,20,14),leaf);l.scale.set(1.8,.28,.55);l.position.set(x+dir*.42,y+.24,z);l.rotation.z=dir*-.65;group.add(l)}
  }
 }
 for(const side of [-1,1]){
  const lantern=new THREE.Group(),body=new THREE.Mesh(new THREE.SphereGeometry(.42,32,24),toon(0xffb75e));body.scale.set(.9,1.28,.82);lantern.add(body);
  for(const y of [-.5,.5]){const c=new THREE.Mesh(new THREE.CylinderGeometry(.27,.27,.13,20),woodDark);c.position.y=y;lantern.add(c)}
  const ribs=new THREE.Mesh(new THREE.TorusGeometry(.36,.025,8,40),red);ribs.scale.set(1,1.22,1);lantern.add(ribs);lantern.position.set(side*7.2,2.3,-5.2);group.add(lantern);
  const light=new THREE.PointLight(0xffb45d,5,8);light.position.copy(lantern.position);group.add(light);
  const banner=new THREE.Mesh(new THREE.PlaneGeometry(1.65,3.4),toon(0x9f303b));banner.position.set(side*4.1,2,-8.7);group.add(banner);
  const badge=new THREE.Mesh(new THREE.CircleGeometry(.46,32),gold);badge.position.set(side*4.1,2.18,-8.62);group.add(badge);
 }
 const count=90,positions=new Float32Array(count*3);for(let i=0;i<count;i++){positions[i*3]=(Math.random()-.5)*26;positions[i*3+1]=Math.random()*9-2;positions[i*3+2]=-Math.random()*9-2}
 const pg=new THREE.BufferGeometry();pg.setAttribute("position",new THREE.BufferAttribute(positions,3));const petals=new THREE.Points(pg,new THREE.PointsMaterial({color:0xffc1c8,size:.075,transparent:true,opacity:.72,depthWrite:false}));petals.name="sakuraDrift";group.add(petals);
 addInkOutline(group,1.018);group.visible=false;scene.add(group);return group;
}
async function initScene(){
 THREE=await import("three");
 const host=$("sceneHost");scene=new THREE.Scene();scene.background=new THREE.Color(0xe6b77f);scene.fog=new THREE.FogExp2(0xb9825d,.012);
 camera=new THREE.PerspectiveCamera(innerWidth/innerHeight<.78?52:43,innerWidth/innerHeight,.1,100);camera.position.set(0,1.1,12.8);camera.lookAt(0,.2,0);
 renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:"high-performance"});
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 applyGameSettings();renderer.setSize(innerWidth,innerHeight);renderer.outputColorSpace=THREE.SRGBColorSpace;
 renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;
 renderer.physicallyCorrectLights=true;host.appendChild(renderer.domElement);
 // Warm studio key, neutral sky fill, and a cool edge light give the existing
 // toon-shaded dojo and fruit stronger shape without changing any geometry.
 scene.add(new THREE.HemisphereLight(0xffe8cc,0x493044,1.35));
 const ambient=new THREE.AmbientLight(0xffd9b0,.42);scene.add(ambient);
 const key=new THREE.DirectionalLight(0xffd09a,3.15);key.position.set(-5,8,7);
 key.castShadow=true;key.shadow.mapSize.set(1024,1024);key.shadow.camera.left=-15;key.shadow.camera.right=15;
 key.shadow.camera.top=12;key.shadow.camera.bottom=-10;key.shadow.camera.near=.5;key.shadow.camera.far=35;
 key.shadow.bias=-.00018;key.shadow.normalBias=.025;scene.add(key);
 const fill=new THREE.DirectionalLight(0x9fc9ff,1.05);fill.position.set(6,3,5);scene.add(fill);
 const rim=new THREE.DirectionalLight(0xff875f,2.1);rim.position.set(4,5,-7);scene.add(rim);
 const lanternGlow=new THREE.PointLight(0xffa957,18,15,2);lanternGlow.position.set(-7.2,2.3,-5.2);scene.add(lanternGlow);
 const lanternGlowRight=new THREE.PointLight(0xffa957,18,15,2);lanternGlowRight.position.set(7.2,2.3,-5.2);scene.add(lanternGlowRight);
 dojoEnvironment=createDojoEnvironment();
 // Enable shadow reception/casting on existing scene meshes only; no models
 // or gameplay objects are added or reshaped by this lighting pass.
 scene.traverse(object=>{
  if(object.isMesh){object.castShadow=true;object.receiveShadow=true}
 });

 const specs=[
 {color:0xe84343,scale:[.78,.82,.78],pos:[3.6,1.45,-1.8],leaf:0x5dba63},
 {color:0xffb52e,scale:[.65,.92,.65],pos:[5.2,-.8,-3.4],leaf:0x4d9d4f},
 {color:0x77c85a,scale:[.9,.9,.9],pos:[-3.2,1.2,-2.5],leaf:0x398c45},
 {color:0xff7a32,scale:[.72,.72,.72],pos:[-4.4,-.6,-1.8],leaf:0x4ca34b},
 {color:0xa64bcb,scale:[.58,.8,.58],pos:[.5,2.5,-4.8],leaf:0x56a65c}
 ];
 specs.forEach((s,i)=>{
  const group=new THREE.Group();
  const fruit=new THREE.Mesh(new THREE.SphereGeometry(1,48,32),new THREE.MeshToonMaterial({color:s.color}));fruit.scale.set(...s.scale);group.add(fruit);
  const stem=new THREE.Mesh(new THREE.CylinderGeometry(.035,.045,.24,16),new THREE.MeshToonMaterial({color:0x5d3924}));stem.position.y=s.scale[1]*.92;group.add(stem);
  const leaf=new THREE.Mesh(new THREE.SphereGeometry(.19,24,18),new THREE.MeshToonMaterial({color:s.leaf}));leaf.scale.set(1.35,.28,.7);leaf.position.set(.17,s.scale[1]+.1,0);leaf.rotation.z=-.35;group.add(leaf);
  group.position.set(...s.pos);group.rotation.set(i*.3,i*.7,i*.2);group.userData.phase=i*1.7;group.userData.baseY=s.pos[1];addInkOutline(group,1.045);scene.add(group);floatingObjects.push(group);
 });
 const count=240,positions=new Float32Array(count*3);for(let i=0;i<count;i++){positions[i*3]=(Math.random()-.5)*24;positions[i*3+1]=(Math.random()-.5)*13;positions[i*3+2]=-Math.random()*18-2}
 const geometry=new THREE.BufferGeometry();geometry.setAttribute("position",new THREE.BufferAttribute(positions,3));scene.add(new THREE.Points(geometry,new THREE.PointsMaterial({color:0xffb27b,size:.025,transparent:true,opacity:.62})));
 clock=new THREE.Clock();
 gameplay=createGameplay({THREE,scene,camera,renderer});
 window.fruitFrenzyGame=gameplay;
 addEventListener("resize",resizeScene);animateScene();
}
function resizeScene(){if(!camera||!renderer)return;camera.aspect=innerWidth/innerHeight;camera.fov=innerWidth/innerHeight<.78?52:43;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);applyGameSettings()}
function animateScene(){requestAnimationFrame(animateScene);const delta=Math.min(clock.getDelta(),.05),t=clock.elapsedTime,inGame=document.body.classList.contains("is-playing");floatingObjects.forEach((o,i)=>{o.visible=!inGame;if(o.visible&&!gameSettings.reducedMotion){o.position.y=o.userData.baseY+Math.sin(t*.72+o.userData.phase)*.22;o.rotation.y+=.002+i*.00025;o.rotation.x=Math.sin(t*.35+o.userData.phase)*.08}});if(dojoEnvironment){dojoEnvironment.visible=true;const petals=dojoEnvironment.getObjectByName("sakuraDrift");if(petals&&!gameSettings.reducedMotion){const a=petals.geometry.attributes.position;for(let i=0;i<a.count;i++){let x=a.getX(i)+delta*(.12+(i%7)*.015),y=a.getY(i)-delta*(.1+(i%5)*.018);if(x>13)x=-13;if(y< -3)y=8;a.setXY(i,x,y)}a.needsUpdate=true}}if(gameplay)gameplay.update(delta,t);camera.position.x=inGame?0:Math.sin(t*.12)*.16;camera.lookAt(0,.2,-.2);renderer.render(scene,camera)}

function openModal(title,content){$("modalTitle").innerHTML=title;$("modalContent").innerHTML=content;$("modalBackdrop").hidden=false}
let tutorialActive=false;
function closeModal(){$("modalBackdrop").hidden=true;$("modalBackdrop").classList.remove("is-tutorial");tutorialActive=false}
function completeFirstRunTutorial(){
 if(!tutorialActive)return;
 try{localStorage.setItem("ff-tutorial-complete","1")}catch(_){}
 closeModal();
 if(gameplay)gameplay.start();else showToast("Game engine is still loading.");
}
function startFirstRunTutorial(){
 tutorialActive=true;
 const content='<div class="ff-tutorial-screen"><div class="ff-tutorial-top"><span>KIWAMI ORIGINAL</span><span>FIELD GUIDE / 001</span></div><div class="ff-tutorial-hero"><div class="ff-tutorial-eyebrow"><i></i> YOUR TRAINING STARTS NOW</div><h3>READY.<br><em>SET.</em><br>SLICE.</h3><p>Move fast. Slice clean. Master the dojo.</p></div><div class="ff-tutorial-lessons"><article><b>01 / CONTROL</b><strong>MOVE & SLICE</strong><p>Move your mouse while playing, or drag your finger across the screen. Your blade follows the pointer.</p></article><article><b>02 / SCORE</b><strong>CHAIN COMBOS</strong><p>Slice quickly and catch a whole wave for bigger bonuses. Golden fruit is rare.</p></article><article class="hazard"><b>03 / SURVIVE</b><strong>AVOID BOMBS</strong><p>Never slice a bomb. Keep your focus on the hazards.</p></article></div><div class="ff-tutorial-bottom"><span class="ff-tap-pulse">✦</span><strong>CLICK OR TAP TO CONTINUE</strong></div></div>';
 openModal('TRAINING <em>BRIEFING</em>',content);$("modalBackdrop").classList.add("is-tutorial");
}

function openSettings(){
 const content=`
  <div class="settings-intro">TUNE YOUR PLAY EXPERIENCE. CHANGES SAVE AUTOMATICALLY.</div>
  <div class="settings-group"><div class="settings-heading"><span>GRAPHICS</span><small>PERFORMANCE</small></div>
   <label class="settings-row" for="ffQuality"><span><strong>Render quality</strong><small>Lower settings can improve performance on slower devices.</small></span></label>
   <select class="settings-select" id="ffQuality"><option value="low" ${gameSettings.quality==="low"?"selected":""}>Performance · Low</option><option value="balanced" ${gameSettings.quality==="balanced"?"selected":""}>Balanced · Recommended</option><option value="high" ${gameSettings.quality==="high"?"selected":""}>Visual · High</option></select>
   <label class="settings-toggle"><span><strong>Reduce background motion</strong><small>Stops decorative fruit and petal movement.</small></span><input id="ffReducedMotion" type="checkbox" ${gameSettings.reducedMotion?"checked":""}><i></i></label>
  </div>
  <div class="settings-actions"><button type="button" class="settings-reset" id="ffResetSettings">RESET SETTINGS</button></div>
 `;
 openModal("SYSTEM <em>SETTINGS</em>",content);
 $("ffQuality").addEventListener("change",e=>{gameSettings.quality=e.target.value;saveGameSettings();applyGameSettings();showToast("Graphics quality updated.")});
 $("ffReducedMotion").addEventListener("change",e=>{gameSettings.reducedMotion=e.target.checked;saveGameSettings()});
 $("ffResetSettings").addEventListener("click",()=>{gameSettings={...DEFAULT_GAME_SETTINGS};saveGameSettings();applyGameSettings();openSettings();showToast("Settings restored to defaults.")});
}
function bindInterface(){
 $("playButton").addEventListener("click",()=>{
  if(!gameplay){showToast("Game engine is still loading.");return}
  let seen=false;try{seen=localStorage.getItem("ff-tutorial-complete")==="1"}catch(_){}
  if(seen)gameplay.start();else startFirstRunTutorial();
 });
 $("howButton").addEventListener("click",()=>openModal("HOW TO <em>PLAY</em>",'<div class="guide-row"><b>01</b><div><strong>MOVE TO SLICE</strong><p>Move your mouse while playing, or drag your finger across the screen on touch devices. Your blade follows the pointer.</p></div></div><div class="guide-row"><b>02</b><div><strong>CHAIN COMBOS</strong><p>Slice several fruits quickly and catch a whole wave for bigger bonuses.</p></div></div><div class="guide-row"><b>03</b><div><strong>AVOID BOMBS</strong><p>Never slice a bomb. Keep your focus on the fruit and hazards.</p></div></div>'));
 $("settingsButton").addEventListener("click",openSettings);
 $("modalClose").addEventListener("click",closeModal);
 $("modalBackdrop").addEventListener("pointerdown",e=>{if(tutorialActive){e.preventDefault();completeFirstRunTutorial();return}if(e.target===$("modalBackdrop"))closeModal()});
 $("modalBackdrop").addEventListener("click",e=>{if(tutorialActive){completeFirstRunTutorial();return}if(e.target===$("modalBackdrop"))closeModal()});
 addEventListener("keydown",e=>{if(e.key==="Escape"){if(tutorialActive)completeFirstRunTutorial();else closeModal()}});
}
bindInterface();
try {
 await initScene();
} catch(error) {
 console.error("HAND NINJA graphics startup failed:",error);

 showToast("Graphics could not start. Reload or try another browser.");
}