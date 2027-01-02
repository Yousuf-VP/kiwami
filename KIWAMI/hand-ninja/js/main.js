
const $ = (id) => document.getElementById(id);
const video = $("cameraVideo"), cursor = $("handCursor"), cursorProgress = $("cursorProgress"), toast = $("toast");
let THREE, renderer, scene, camera, clock, handLandmarker = null, cameraStream = null, gameplay = null, dojoEnvironment = null, sakuraDrift = null;
const menuMusic = new Audio(new URL("../../assets/handninja.mp3", import.meta.url).href);
menuMusic.loop = true; menuMusic.preload = "auto"; menuMusic.volume = 0.34;
let musicWanted = true;
function playMenuMusic(){musicWanted=true;if(menuMusic.paused){const p=menuMusic.play();if(p&&typeof p.catch==="function")p.catch(()=>{});}}
function pauseMenuMusic(){musicWanted=false;menuMusic.pause();}
window.handNinjaMusicControl={play:playMenuMusic,pause:pauseMenuMusic,stop:()=>{pauseMenuMusic();try{menuMusic.currentTime=0}catch(_){}}};
document.addEventListener("pointerdown",playMenuMusic,{capture:true,passive:true});
document.addEventListener("click",playMenuMusic,{capture:true});
document.addEventListener("keydown",playMenuMusic,{capture:true});
// Attempt autoplay as soon as the game page loads. Browsers may block audible
// autoplay; the one-shot pointer/keyboard handlers above retry on first input.
playMenuMusic();
document.addEventListener("visibilitychange",()=>{if(document.hidden)menuMusic.pause();else if(musicWanted)playMenuMusic();});
let trackingActive = false, lastVideoTime = -1, lastInferenceAt = 0, lastHandClickAt = 0, toastTimeout = 0;
let smoothedX = null, smoothedY = null, lastRawX = null, lastRawY = null, lastRawAt = 0, filteredVelocityX = 0, filteredVelocityY = 0;
let cursorTargetX=null,cursorTargetY=null,cursorVisualX=null,cursorVisualY=null,cursorAnimationFrame=0,cursorLastFrame=0,cursorLastHitTest=0;
let palmSince = 0, palmLatched = false, palmAnchorX = null, palmAnchorY = null, backSince = 0, backGestureLatched = false, pendingGesture = "none", pendingGestureFrames = 0, activeGesture = "none", hoveredTarget = null;
let fpsFrames = 0, fpsStamp = performance.now();
const isLowEndDevice=(navigator.hardwareConcurrency>0&&navigator.hardwareConcurrency<=4)||(Number(navigator.deviceMemory)>0&&Number(navigator.deviceMemory)<=3);
const floatingObjects = [], CLICK_COOLDOWN_MS = 420, INFERENCE_INTERVAL_MS = isLowEndDevice?40:24, GESTURE_CONFIRM_FRAMES = 2;
const DEFAULT_GAME_SETTINGS = Object.freeze({ sensitivity: 1, quality: isLowEndDevice?"low":"balanced", cameraPreview: true, reducedMotion: false });
let gameSettings = loadGameSettings();
function loadGameSettings(){
 try{
  const saved=JSON.parse(localStorage.getItem("ff-settings")||"{}");
  return {...DEFAULT_GAME_SETTINGS,...saved,
   sensitivity:Math.max(.7,Math.min(1.5,Number(saved.sensitivity)||1)),
   quality:["low","balanced","high"].includes(saved.quality)?saved.quality:DEFAULT_GAME_SETTINGS.quality,
   cameraPreview:saved.cameraPreview!==false,reducedMotion:saved.reducedMotion===true
  };
 }catch(_){return {...DEFAULT_GAME_SETTINGS}}
}
function saveGameSettings(){try{localStorage.setItem("ff-settings",JSON.stringify(gameSettings))}catch(_){}}
function applyGameSettings(){
 if(renderer){
  const ratio=devicePixelRatio||1;
  const cap=gameSettings.quality==="low"?.65:gameSettings.quality==="high"?1.1:.75;
  renderer.setPixelRatio(Math.min(ratio,cap));
  renderer.shadowMap.enabled=gameSettings.quality==="high";
 }
 if(cameraStream)$("cameraPreview").hidden=!gameSettings.cameraPreview;
}

// HAND NINJA supports both portrait and landscape on touch devices.
function showToast(message){toast.textContent=message;toast.classList.add("show");clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>toast.classList.remove("show"),3000)}
function setSystem(message,count="0 / 1"){$("systemState").textContent=message;$("handCount").textContent=count}
function setCameraMessage(title,hint){
 const gestureStatus=/HAND|PALM|POINT|FINGER|GESTURE|DETECTED|SEARCHING/i.test(title);
 $("cameraState").textContent=gestureStatus?"CAMERA CONNECTED":title;
 $("cameraHint").textContent=gestureStatus?"Hand controls are active.":hint;
}
function setTrackingHUD(){ /* Tracking remains active; the on-screen gesture HUD is intentionally removed. */ }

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
 // Procedural PBR surfaces for the dojo architecture. These are deliberately
 // separate from the lobby/gameplay fruit materials below.
 function makeSurface(base,kind,roughness=.72){
  const canvas=document.createElement("canvas");canvas.width=512;canvas.height=512;
  const ctx=canvas.getContext("2d"),bumpCanvas=document.createElement("canvas");bumpCanvas.width=512;bumpCanvas.height=512;
  const bctx=bumpCanvas.getContext("2d"),roughCanvas=document.createElement("canvas");roughCanvas.width=512;roughCanvas.height=512;
  const rctx=roughCanvas.getContext("2d");
  const grad=ctx.createLinearGradient(0,0,kind==="wood"?512:0,512);
  grad.addColorStop(0,base);grad.addColorStop(.48,base);grad.addColorStop(1,base);
  ctx.fillStyle=grad;ctx.fillRect(0,0,512,512);
  const image=bctx.createImageData(512,512);
  for(let i=0;i<image.data.length;i+=4){const n=Math.random();let v=128+(n-.5)*(kind==="stone"?78:kind==="plaster"?42:kind==="fabric"?34:kind==="paper"?24:62);image.data[i]=image.data[i+1]=image.data[i+2]=v;image.data[i+3]=255}
  bctx.putImageData(image,0,0);
  rctx.fillStyle="#"+Math.round(roughness*255).toString(16).padStart(2,"0").repeat(3);rctx.fillRect(0,0,512,512);
  if(kind==="wood"){
   for(let i=0;i<600;i++){const x=Math.random()*512,y=Math.random()*512,w=.3+Math.random()*2.4;ctx.strokeStyle=i%5===0?"rgba(255,220,172,.17)":"rgba(35,15,8,.13)";ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(x,0);ctx.bezierCurveTo(x+(Math.random()-.5)*9,170,x+(Math.random()-.5)*12,340,x+(Math.random()-.5)*8,512);ctx.stroke()}
   for(let i=0;i<24;i++){const x=Math.random()*512,y=Math.random()*512;ctx.strokeStyle="rgba(35,17,10,.19)";ctx.lineWidth=1.2;ctx.beginPath();ctx.ellipse(x,y,2+Math.random()*5,8+Math.random()*22,Math.random(),0,Math.PI*2);ctx.stroke()}
  }else if(kind==="plaster"||kind==="stone"){
   for(let i=0;i<3200;i++){const x=Math.random()*512,y=Math.random()*512,r=.25+Math.random()*(kind==="stone"?3.2:1.8),a=.025+Math.random()*.09;ctx.fillStyle=i%2?"rgba(255,245,220,"+a+")":"rgba(48,34,28,"+a+")";ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()}
   if(kind==="stone")for(let i=0;i<90;i++){const x=Math.random()*512,y=Math.random()*512;ctx.strokeStyle="rgba(54,43,36,.16)";ctx.lineWidth=.7+Math.random()*1.4;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(Math.random()-.5)*28,y+(Math.random()-.5)*18);ctx.stroke()}
  }else{
   for(let i=0;i<900;i++){const x=Math.random()*512,y=Math.random()*512;ctx.strokeStyle=kind==="fabric"?"rgba(255,255,255,.09)":"rgba(255,255,255,.12)";ctx.lineWidth=kind==="fabric"?1.2:.55;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(kind==="fabric"?0:2),y+(kind==="fabric"?4:2));ctx.stroke()}
   if(kind==="fabric")for(let y=0;y<512;y+=5){ctx.strokeStyle="rgba(45,24,22,.075)";ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(512,y);ctx.stroke()}
  }
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.wrapS=map.wrapT=THREE.RepeatWrapping;map.anisotropy=8;
  const bumpMap=new THREE.CanvasTexture(bumpCanvas);bumpMap.colorSpace=THREE.NoColorSpace;bumpMap.wrapS=bumpMap.wrapT=THREE.RepeatWrapping;bumpMap.anisotropy=8;
  const roughnessMap=new THREE.CanvasTexture(roughCanvas);roughnessMap.colorSpace=THREE.NoColorSpace;roughnessMap.wrapS=roughnessMap.wrapT=THREE.RepeatWrapping;roughnessMap.anisotropy=8;
  return {map,bumpMap,roughnessMap};
 }
 const cedarSurface=makeSurface("#956044","wood",.48),lightCedarSurface=makeSurface("#c09265","wood",.54),darkCedarSurface=makeSurface("#493027","wood",.66);
 const plasterSurface=makeSurface("#d2b18b","plaster",.88),paperSurface=makeSurface("#ead8b6","paper",.82);
 const tatamiSurface=makeSurface("#9b8958","fabric",.78),stoneSurface=makeSurface("#81796d","stone",.9);
 const bannerSurface=makeSurface("#842d37","fabric",.72),leafSurface=makeSurface("#547744","fabric",.62);
 const wood=new THREE.MeshPhysicalMaterial({...cedarSurface,roughness:.48,metalness:0,bumpScale:.035});
 const woodLight=new THREE.MeshPhysicalMaterial({...lightCedarSurface,roughness:.54,metalness:0,bumpScale:.028});
 const woodDark=new THREE.MeshPhysicalMaterial({...darkCedarSurface,roughness:.66,metalness:0,bumpScale:.04});
 const plaster=new THREE.MeshStandardMaterial({...plasterSurface,roughness:.9,bumpScale:.035});
 const paper=new THREE.MeshStandardMaterial({...paperSurface,roughness:.84,bumpScale:.018,side:THREE.DoubleSide});
 const tatami=new THREE.MeshStandardMaterial({...tatamiSurface,roughness:.8,bumpScale:.025});
 const stone=new THREE.MeshStandardMaterial({...stoneSurface,roughness:.92,bumpScale:.055});
 const gold=new THREE.MeshPhysicalMaterial({color:0xc9a85e,metalness:.78,roughness:.28,clearcoat:.35});
 const leaf=new THREE.MeshStandardMaterial({...leafSurface,roughness:.72,bumpScale:.02,side:THREE.DoubleSide});
 const redWoodCanvas=document.createElement("canvas");redWoodCanvas.width=256;redWoodCanvas.height=512;
 const rw=redWoodCanvas.getContext("2d"),rwBase=rw.createLinearGradient(0,0,256,0);
 rwBase.addColorStop(0,"#3e1018");rwBase.addColorStop(.16,"#741b28");rwBase.addColorStop(.38,"#a52e3b");rwBase.addColorStop(.58,"#7e1d2b");rwBase.addColorStop(.78,"#b43b43");rwBase.addColorStop(1,"#4b121d");
 rw.fillStyle=rwBase;rw.fillRect(0,0,256,512);
 for(let i=0;i<260;i++){const x=Math.random()*256,w=.35+Math.random()*2.4;rw.strokeStyle=i%5===0?"rgba(245,177,135,.2)":"rgba(20,5,9,.16)";rw.lineWidth=w;rw.beginPath();rw.moveTo(x,0);rw.bezierCurveTo(x+(Math.random()-.5)*12,150,x+(Math.random()-.5)*12,360,x+(Math.random()-.5)*8,512);rw.stroke()}
 for(let i=0;i<38;i++){const x=Math.random()*256,y=Math.random()*512;rw.fillStyle="rgba(235,157,117,.13)";rw.beginPath();rw.ellipse(x,y,1+Math.random()*2,4+Math.random()*18,Math.random()*.3,0,Math.PI*2);rw.fill()}
 const redWoodTexture=new THREE.CanvasTexture(redWoodCanvas);redWoodTexture.colorSpace=THREE.SRGBColorSpace;redWoodTexture.wrapS=THREE.RepeatWrapping;redWoodTexture.wrapT=THREE.RepeatWrapping;redWoodTexture.anisotropy=4;
 const redWoodBump=new THREE.CanvasTexture(redWoodCanvas);redWoodBump.wrapS=THREE.RepeatWrapping;redWoodBump.wrapT=THREE.RepeatWrapping;
 const redWood=new THREE.MeshPhysicalMaterial({map:redWoodTexture,bumpMap:redWoodBump,bumpScale:.045,color:0xffffff,roughness:.34,metalness:.025,clearcoat:.42,clearcoatRoughness:.3});
 const redWoodEdge=new THREE.MeshStandardMaterial({color:0x3b1019,roughness:.48,metalness:.02});
 const bambooCanvas=document.createElement("canvas");bambooCanvas.width=256;bambooCanvas.height=512;
 const bx=bambooCanvas.getContext("2d"),bg=bx.createLinearGradient(0,0,256,0);
 bg.addColorStop(0,"#294e32");bg.addColorStop(.18,"#628f50");bg.addColorStop(.42,"#91b66c");bg.addColorStop(.62,"#527e43");bg.addColorStop(.84,"#a1bb70");bg.addColorStop(1,"#355d37");
 bx.fillStyle=bg;bx.fillRect(0,0,256,512);
 for(let i=0;i<170;i++){const x=Math.random()*256;bx.strokeStyle=i%4===0?"rgba(220,235,160,.2)":"rgba(20,52,29,.13)";bx.lineWidth=.4+Math.random()*1.7;bx.beginPath();bx.moveTo(x,0);bx.bezierCurveTo(x+(Math.random()-.5)*10,170,x+(Math.random()-.5)*10,330,x+(Math.random()-.5)*7,512);bx.stroke()}
 for(const y of [0,170,341,511]){const g=bx.createLinearGradient(0,y-7,0,y+9);g.addColorStop(0,"rgba(18,48,27,.5)");g.addColorStop(.42,"rgba(207,222,139,.75)");g.addColorStop(1,"rgba(30,62,33,.42)");bx.fillStyle=g;bx.fillRect(0,y-7,256,16)}
 const bambooTexture=new THREE.CanvasTexture(bambooCanvas);bambooTexture.colorSpace=THREE.SRGBColorSpace;bambooTexture.wrapS=THREE.RepeatWrapping;bambooTexture.wrapT=THREE.RepeatWrapping;bambooTexture.anisotropy=4;
 const bambooBump=new THREE.CanvasTexture(bambooCanvas);bambooBump.wrapS=THREE.RepeatWrapping;bambooBump.wrapT=THREE.RepeatWrapping;
 const bamboo=new THREE.MeshStandardMaterial({map:bambooTexture,bumpMap:bambooBump,bumpScale:.065,roughness:.58,metalness:.015});
 const bambooNode=new THREE.MeshStandardMaterial({color:0xc0c887,roughness:.48,metalness:.025});
 const wall=new THREE.Mesh(new THREE.PlaneGeometry(32,15),plaster);wall.position.set(0,3,-10.8);group.add(wall);
 for(const x of [-14,-9,-4,1,6,11,16]){const p=new THREE.Mesh(new THREE.BoxGeometry(.32,13,.48),woodDark);p.position.set(x,2.8,-10.15);group.add(p)}
 for(const y of [-3.1,2.9,8.8]){const b=new THREE.Mesh(new THREE.BoxGeometry(32,.38,.5),woodDark);b.position.set(0,y,-10.1);group.add(b)}
 for(let col=0;col<8;col++){
  const x=-13.2+col*3.75,panel=new THREE.Mesh(new THREE.PlaneGeometry(3.25,5.45),paper);panel.position.set(x,2.85,-10.35);group.add(panel);
  for(let y=0;y<4;y++){const r=new THREE.Mesh(new THREE.BoxGeometry(3.25,.075,.08),woodDark);r.position.set(x,.35+y*1.65,-10.22);group.add(r)}
  const stile=new THREE.Mesh(new THREE.BoxGeometry(.075,5.45,.08),woodDark);stile.position.set(x,2.85,-10.22);group.add(stile);
 }
 // Sandy perimeter terrain surrounding the grassy dojo floor.
 const sandCanvas=document.createElement("canvas");sandCanvas.width=1024;sandCanvas.height=1024;
 const sandCtx=sandCanvas.getContext("2d"),sandBase=sandCtx.createLinearGradient(0,0,1024,1024);
 sandBase.addColorStop(0,"#d8c092");sandBase.addColorStop(.24,"#c7a777");sandBase.addColorStop(.55,"#e0c99b");sandBase.addColorStop(.78,"#b99568");sandBase.addColorStop(1,"#d9bd8c");
 sandCtx.fillStyle=sandBase;sandCtx.fillRect(0,0,1024,1024);
 // Soft damp patches and pale dry-sand variation.
 for(let i=0;i<600;i++){const x=Math.random()*1024,y=Math.random()*1024,rx=12+Math.random()*75,ry=4+Math.random()*19;sandCtx.fillStyle=i%4===0?"rgba(255,242,210,.13)":"rgba(102,77,49,.065)";sandCtx.beginPath();sandCtx.ellipse(x,y,rx,ry,Math.random()*.4,0,Math.PI*2);sandCtx.fill()}
 // Broad, gently curving beach ripple bands, layered like receding water marks.
 for(let row=0;row<42;row++){
  const y=row*25-12,phase=Math.random()*Math.PI*2,amp=5+Math.random()*9,period=180+Math.random()*180;
  sandCtx.beginPath();
  for(let x=0;x<=1024;x+=8){const yy=y+Math.sin(x/period*Math.PI*2+phase)*amp+Math.sin(x/78+phase*.7)*2.8;if(x===0)sandCtx.moveTo(x,yy);else sandCtx.lineTo(x,yy)}
  sandCtx.strokeStyle=row%4===0?"rgba(255,246,220,.42)":row%3===0?"rgba(119,88,53,.2)":"rgba(255,237,199,.2)";
  sandCtx.lineWidth=row%4===0?3.2:1.4+Math.random()*1.4;sandCtx.stroke();
  if(row%2===0){sandCtx.beginPath();for(let x=0;x<=1024;x+=8){const yy=y+5+Math.sin(x/period*Math.PI*2+phase)*amp+Math.sin(x/78+phase*.7)*2.8;if(x===0)sandCtx.moveTo(x,yy);else sandCtx.lineTo(x,yy)}sandCtx.strokeStyle="rgba(112,81,50,.13)";sandCtx.lineWidth=2.4;sandCtx.stroke()}
 }
 // Small-scale wind ripples and individual grains.
 for(let row=0;row<170;row++){const y=row*6+Math.random()*3,phase=Math.random()*6,period=55+Math.random()*65;sandCtx.beginPath();for(let x=0;x<=1024;x+=12){const yy=y+Math.sin(x/period*Math.PI*2+phase)*1.8;if(x===0)sandCtx.moveTo(x,yy);else sandCtx.lineTo(x,yy)}sandCtx.strokeStyle="rgba(126,96,61,.12)";sandCtx.lineWidth=.8;sandCtx.stroke()}
 for(let i=0;i<9000;i++){const x=Math.random()*1024,y=Math.random()*1024,r=.25+Math.random()*.9;sandCtx.fillStyle=i%5===0?"rgba(255,248,226,.7)":"rgba(92,67,43,.32)";sandCtx.beginPath();sandCtx.arc(x,y,r,0,Math.PI*2);sandCtx.fill()}
 // A few tiny shell and mineral flecks, kept subtle so the sand remains natural.
 for(let i=0;i<240;i++){const x=Math.random()*1024,y=Math.random()*1024;sandCtx.save();sandCtx.translate(x,y);sandCtx.rotate(Math.random()*Math.PI);sandCtx.strokeStyle=i%3===0?"rgba(244,229,195,.62)":"rgba(139,116,83,.36)";sandCtx.lineWidth=.8;sandCtx.beginPath();sandCtx.arc(0,0,1.2+Math.random()*2.1,.15,Math.PI*.88);sandCtx.stroke();sandCtx.restore()}
 const sandBumpCanvas=document.createElement("canvas");sandBumpCanvas.width=512;sandBumpCanvas.height=512;const sandBumpCtx=sandBumpCanvas.getContext("2d");
 sandBumpCtx.fillStyle="#888";sandBumpCtx.fillRect(0,0,512,512);
 for(let row=0;row<78;row++){const y=row*6.6,phase=Math.random()*6,period=28+Math.random()*42;sandBumpCtx.beginPath();for(let x=0;x<=512;x+=6){const yy=y+Math.sin(x/period*Math.PI*2+phase)*1.1;if(x===0)sandBumpCtx.moveTo(x,yy);else sandBumpCtx.lineTo(x,yy)}sandBumpCtx.strokeStyle="rgba(38,38,38,.24)";sandBumpCtx.lineWidth=1.2;sandBumpCtx.stroke()}
 for(let i=0;i<6000;i++){const x=Math.random()*512,y=Math.random()*512,v=112+Math.random()*62;sandBumpCtx.fillStyle="rgb("+v+","+v+","+v+")";sandBumpCtx.beginPath();sandBumpCtx.arc(x,y,.25+Math.random()*.8,0,Math.PI*2);sandBumpCtx.fill()}
 const sandMap=new THREE.CanvasTexture(sandCanvas);sandMap.colorSpace=THREE.SRGBColorSpace;sandMap.anisotropy=8;
 const sandBump=new THREE.CanvasTexture(sandBumpCanvas);sandBump.colorSpace=THREE.NoColorSpace;sandBump.anisotropy=8;
 const sandMaterial=new THREE.MeshStandardMaterial({map:sandMap,bumpMap:sandBump,bumpScale:.085,roughness:1,metalness:0});
 const sandGround=new THREE.Mesh(new THREE.PlaneGeometry(46,38),sandMaterial);sandGround.rotation.x=-Math.PI/2;sandGround.position.set(0,-3.56,-1);sandGround.receiveShadow=true;group.add(sandGround);
 // Natural grass ground: varied turf, tiny leaf litter and fine blade detail.
 const grassCanvas=document.createElement("canvas");grassCanvas.width=1024;grassCanvas.height=1024;
 const gc=grassCanvas.getContext("2d"),base=gc.createLinearGradient(0,0,1024,1024);
 base.addColorStop(0,"#405d32");base.addColorStop(.28,"#526f39");base.addColorStop(.58,"#354f2b");base.addColorStop(1,"#647846");gc.fillStyle=base;gc.fillRect(0,0,1024,1024);
 for(let i=0;i<900;i++){const x=Math.random()*1024,y=Math.random()*1024,r=10+Math.random()*65;gc.fillStyle=i%3===0?"rgba(151,164,86,.14)":"rgba(20,42,19,.13)";gc.beginPath();gc.ellipse(x,y,r,r*(.35+Math.random()*.7),Math.random()*Math.PI,0,Math.PI*2);gc.fill()}
 for(let i=0;i<10000;i++){const x=Math.random()*1024,y=Math.random()*1024,len=3+Math.random()*15,lean=(Math.random()-.5)*9;gc.strokeStyle=i%7===0?"rgba(178,184,105,.5)":i%3===0?"rgba(28,67,27,.72)":"rgba(91,128,54,.72)";gc.lineWidth=.45+Math.random()*1.35;gc.beginPath();gc.moveTo(x,y);gc.quadraticCurveTo(x+lean*.45,y-len*.55,x+lean,y-len);gc.stroke()}
 for(let i=0;i<2200;i++){const x=Math.random()*1024,y=Math.random()*1024,z=1.2+Math.random()*3.8;gc.fillStyle=i%4===0?"rgba(183,174,103,.42)":"rgba(20,53,24,.5)";gc.beginPath();gc.ellipse(x,y,z*1.8,z*.55,Math.random()*Math.PI,0,Math.PI*2);gc.fill()}
 const bumpCanvas=document.createElement("canvas");bumpCanvas.width=512;bumpCanvas.height=512;const bc=bumpCanvas.getContext("2d");bc.fillStyle="#777";bc.fillRect(0,0,512,512);
 for(let i=0;i<6500;i++){const x=Math.random()*512,y=Math.random()*512,v=90+Math.random()*100;bc.strokeStyle="rgb("+v+","+v+","+v+")";bc.lineWidth=.4+Math.random()*1.1;bc.beginPath();bc.moveTo(x,y);bc.lineTo(x+(Math.random()-.5)*2,y-2-Math.random()*7);bc.stroke()}
 const grassMap=new THREE.CanvasTexture(grassCanvas);grassMap.colorSpace=THREE.SRGBColorSpace;grassMap.anisotropy=8;
 const grassBump=new THREE.CanvasTexture(bumpCanvas);grassBump.colorSpace=THREE.NoColorSpace;grassBump.anisotropy=8;
 const grassMaterial=new THREE.MeshStandardMaterial({map:grassMap,bumpMap:grassBump,bumpScale:.075,roughness:.96,metalness:0});
 const grassGround=new THREE.Mesh(new THREE.PlaneGeometry(34,27),grassMaterial);grassGround.rotation.x=-Math.PI/2;grassGround.position.set(0,-3.535,-1);grassGround.receiveShadow=true;group.add(grassGround);
 const stage=new THREE.Mesh(new THREE.BoxGeometry(24,.28,10),woodDark);stage.position.set(0,-3.28,-3.1);group.add(stage);
 const mat=new THREE.Mesh(new THREE.BoxGeometry(23.8,.12,9.8),tatami);mat.position.set(0,-3.08,-3.1);group.add(mat);
 for(const x of [-6.1,6.1]){const p=new THREE.Mesh(new THREE.BoxGeometry(.58,8.2,.72),redWood);p.position.set(x,.65,-8.2);group.add(p)}
 const lintel=new THREE.Mesh(new THREE.BoxGeometry(14,.72,.95),redWood);lintel.position.set(0,4.25,-8.2);group.add(lintel);
 const cap=new THREE.Mesh(new THREE.BoxGeometry(15.2,.32,1.12),woodDark);cap.position.set(0,4.78,-8.2);group.add(cap);
 const crest=new THREE.Mesh(new THREE.CircleGeometry(.9,48),gold);crest.position.set(0,2.15,-7.68);group.add(crest);
 const core=new THREE.Mesh(new THREE.CircleGeometry(.58,48),redWood);core.position.set(0,2.15,-7.62);group.add(core);
 for(const side of [-1,1])for(let i=0;i<4;i++){
  const x=side*(8.3+i*.72),floorY=-3.52,topY=9.35,h=topY-floorY,z=-5.5-(i%2)*.6,stem=new THREE.Mesh(new THREE.CylinderGeometry(.13,.18,h,20,1),bamboo);stem.position.set(x,floorY+h/2,z);group.add(stem);
  const baseCollar=new THREE.Mesh(new THREE.TorusGeometry(.17,.045,10,28),bambooNode);baseCollar.position.set(x,floorY+.08,z);baseCollar.rotation.x=Math.PI/2;group.add(baseCollar);
  for(let n=1;n<=4;n++){const y=floorY+n*h/5,node=new THREE.Mesh(new THREE.TorusGeometry(.14,.035,8,24),bambooNode);node.position.set(x,y,z);node.rotation.x=Math.PI/2;group.add(node);
   for(const dir of [-1,1]){const l=new THREE.Mesh(new THREE.SphereGeometry(.24,20,14),leaf);l.scale.set(1.8,.28,.55);l.position.set(x+dir*.42,y+.24,z);l.rotation.z=dir*-.65;group.add(l)}
  }
 }
 for(const side of [-1,1]){
  const lantern=new THREE.Group(),body=new THREE.Mesh(new THREE.SphereGeometry(.42,32,24),new THREE.MeshPhysicalMaterial({map:paperSurface.map,bumpMap:paperSurface.bumpMap,roughness:.78,metalness:0,bumpScale:.012,emissive:0x4b2410,emissiveIntensity:.08}));body.scale.set(.9,1.28,.82);lantern.add(body);
  for(const y of [-.5,.5]){const c=new THREE.Mesh(new THREE.CylinderGeometry(.27,.27,.13,20),woodDark);c.position.y=y;lantern.add(c)}
  const ribs=new THREE.Mesh(new THREE.TorusGeometry(.36,.025,8,40),redWoodEdge);ribs.scale.set(1,1.22,1);lantern.add(ribs);lantern.position.set(side*7.2,2.3,-5.2);group.add(lantern);
  const light=new THREE.PointLight(0xffb45d,5,8);light.position.copy(lantern.position);group.add(light);
  const banner=new THREE.Mesh(new THREE.PlaneGeometry(1.65,3.4),new THREE.MeshStandardMaterial({...bannerSurface,roughness:.76,bumpScale:.02,side:THREE.DoubleSide}));banner.position.set(side*4.1,2,-8.7);group.add(banner);
  const badge=new THREE.Mesh(new THREE.CircleGeometry(.46,32),gold);badge.position.set(side*4.1,2.18,-8.62);group.add(badge);
 }
 const count=90,positions=new Float32Array(count*3);for(let i=0;i<count;i++){positions[i*3]=(Math.random()-.5)*26;positions[i*3+1]=Math.random()*9-2;positions[i*3+2]=-Math.random()*9-2}
 const pg=new THREE.BufferGeometry();pg.setAttribute("position",new THREE.BufferAttribute(positions,3));const petals=new THREE.Points(pg,new THREE.PointsMaterial({color:0xffc1c8,size:.075,transparent:true,opacity:.72,depthWrite:false}));petals.name="sakuraDrift";group.add(petals);
 group.visible=false;scene.add(group);return group;
}
async function initScene(){
 // Load scene modules after the menu controls have been bound.
 let threeLoadError;
 try { THREE=await import("three"); }
 catch(firstError) {
  threeLoadError=firstError;
  try { THREE=await import("https://unpkg.com/three@0.170.0/build/three.module.js"); }
  catch(secondError) {
   throw new Error("Three.js could not load from either configured CDN. "+(secondError?.message||firstError?.message||"Unknown module error"));
  }
 }
 const host=$("sceneHost");scene=new THREE.Scene();scene.background=new THREE.Color(0x8eb9d5);scene.fog=null;
 // Lightweight gradient sky dome: keeps the horizon visible without a heavy HDR environment.
 const skyCanvas=document.createElement("canvas");skyCanvas.width=512;skyCanvas.height=256;
 const skyCtx=skyCanvas.getContext("2d"),skyGradient=skyCtx.createLinearGradient(0,0,0,256);
 skyGradient.addColorStop(0,"#3976a8");skyGradient.addColorStop(.48,"#8fc2dc");skyGradient.addColorStop(.82,"#d9d7c3");skyGradient.addColorStop(1,"#f0d5ad");
 skyCtx.fillStyle=skyGradient;skyCtx.fillRect(0,0,512,256);
 const skyTexture=new THREE.CanvasTexture(skyCanvas);skyTexture.colorSpace=THREE.SRGBColorSpace;
 const skyDome=new THREE.Mesh(new THREE.SphereGeometry(75,24,16),new THREE.MeshBasicMaterial({map:skyTexture,side:THREE.BackSide,depthWrite:false,fog:false}));
 skyDome.frustumCulled=false;skyDome.renderOrder=-1000;scene.add(skyDome);
 camera=new THREE.PerspectiveCamera(innerWidth/innerHeight<.78?52:43,innerWidth/innerHeight,.1,100);camera.position.set(0,1.1,12.8);camera.lookAt(0,.2,0);
 renderer=new THREE.WebGLRenderer({antialias:gameSettings.quality==="high",alpha:false,powerPreference:gameSettings.quality==="high"?"high-performance":"low-power"});
 renderer.shadowMap.enabled=gameSettings.quality==="high";renderer.shadowMap.type=THREE.PCFShadowMap;
 applyGameSettings();renderer.setSize(innerWidth,innerHeight);renderer.outputColorSpace=THREE.SRGBColorSpace;
 renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;
 renderer.physicallyCorrectLights=true;host.appendChild(renderer.domElement);
 // Start the render loop before restoring the authored dojo environment.
 clock=new THREE.Clock();addEventListener("resize",resizeScene);animateScene();
 // Warm studio key, neutral sky fill, and a cool edge light give the existing
 // toon-shaded dojo and fruit stronger shape without changing any geometry.
 scene.add(new THREE.HemisphereLight(0xffe8cc,0x493044,1.35));
 const ambient=new THREE.AmbientLight(0xffd9b0,.42);scene.add(ambient);
 const key=new THREE.DirectionalLight(0xffd09a,3.15);key.position.set(-5,8,7);
 key.castShadow=gameSettings.quality!=="low";key.shadow.mapSize.set(gameSettings.quality==="high"?1024:512,gameSettings.quality==="high"?1024:512);key.shadow.camera.left=-15;key.shadow.camera.right=15;
 key.shadow.camera.top=12;key.shadow.camera.bottom=-10;key.shadow.camera.near=.5;key.shadow.camera.far=35;
 key.shadow.bias=-.00018;key.shadow.normalBias=.025;scene.add(key);
 const fill=new THREE.DirectionalLight(0x9fc9ff,1.05);fill.position.set(6,3,5);scene.add(fill);
 const rim=new THREE.DirectionalLight(0xff875f,2.1);rim.position.set(4,5,-7);scene.add(rim);
 const lanternGlow=new THREE.PointLight(0xffa957,18,15,2);lanternGlow.position.set(-7.2,2.3,-5.2);scene.add(lanternGlow);
 const lanternGlowRight=new THREE.PointLight(0xffa957,18,15,2);lanternGlowRight.position.set(7.2,2.3,-5.2);scene.add(lanternGlowRight);
dojoEnvironment=createDojoEnvironment();
 sakuraDrift=dojoEnvironment.getObjectByName("sakuraDrift");
 // Enable shadow reception/casting on existing scene meshes only; no models
 // or gameplay objects are added or reshaped by this lighting pass.
 scene.traverse(object=>{
  if(object.isMesh){object.castShadow=true;object.receiveShadow=true}
 });

 // Keep the first interactive frame responsive on mobile; detailed lobby textures are generated after the scene has rendered once.
 await new Promise(resolve=>requestAnimationFrame(()=>resolve()));
 function makeLobbyFruitMaps(spec){
  const canvas=document.createElement("canvas");canvas.width=512;canvas.height=256;const ctx=canvas.getContext("2d");
  ctx.fillStyle="#"+spec.color.toString(16).padStart(6,"0");ctx.fillRect(0,0,512,256);
  const shade=ctx.createLinearGradient(0,0,0,256);shade.addColorStop(0,"rgba(255,255,255,.2)");shade.addColorStop(.5,"rgba(255,255,255,.025)");shade.addColorStop(1,"rgba(25,16,10,.2)");ctx.fillStyle=shade;ctx.fillRect(0,0,512,256);
  for(let i=0;i<450;i++){const x=Math.random()*512,y=Math.random()*256,z=.25+Math.random()*1.1;ctx.fillStyle=i%3===0?"rgba(255,245,214,.13)":"rgba(30,20,12,.075)";ctx.beginPath();ctx.arc(x,y,z,0,Math.PI*2);ctx.fill()}
  if(spec.type==="orange"){for(let i=0;i<900;i++){const x=Math.random()*512,y=Math.random()*256,z=.35+Math.random()*1.1;ctx.fillStyle=i%2?"rgba(255,224,151,.28)":"rgba(110,49,8,.16)";ctx.beginPath();ctx.arc(x,y,z,0,Math.PI*2);ctx.fill()}}
  if(spec.type==="apple"){for(let i=0;i<180;i++){const x=Math.random()*512,y=Math.random()*256;ctx.strokeStyle="rgba(255,224,178,.13)";ctx.lineWidth=1+Math.random()*2;ctx.beginPath();ctx.moveTo(x,y);ctx.bezierCurveTo(x-8,y+60,x+12,y+150,x+2,y+256);ctx.stroke()}}
  if(spec.type==="peach"){const blush=ctx.createRadialGradient(345,110,8,345,110,150);blush.addColorStop(0,"rgba(255,194,125,.42)");blush.addColorStop(1,"rgba(255,194,125,0)");ctx.fillStyle=blush;ctx.fillRect(0,0,512,256)}
  if(spec.type==="pear"){for(let i=0;i<400;i++){const x=Math.random()*512,y=Math.random()*256;ctx.fillStyle="rgba(218,198,116,.35)";ctx.fillRect(x,y,.8,1.4)}}
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
  const bumpCanvas=document.createElement("canvas");bumpCanvas.width=512;bumpCanvas.height=256;const bc=bumpCanvas.getContext("2d");bc.fillStyle=spec.type==="orange"?"#999":"#858585";bc.fillRect(0,0,512,256);
  for(let i=0;i<600;i++){const x=Math.random()*512,y=Math.random()*256,v=90+Math.random()*90;bc.fillStyle="rgb("+v+","+v+","+v+")";bc.fillRect(x,y,.7,.7)}
  const bumpMap=new THREE.CanvasTexture(bumpCanvas);bumpMap.colorSpace=THREE.NoColorSpace;bumpMap.anisotropy=8;return {map,bumpMap};
 }
 const specs=[
 {type:"apple",color:0xe84343,scale:[.78,.82,.78],pos:[3.6,1.45,-1.8],leaf:0x5dba63},
 {type:"orange",color:0xffa927,scale:[.65,.72,.65],pos:[5.2,-.8,-3.4],leaf:0x4d9d4f},
 {type:"mango",color:0xffb34d,scale:[.72,.94,.72],pos:[-3.2,1.2,-2.5],leaf:0x398c45},
 {type:"banana",color:0xffdc57,scale:[.72,.72,.72],pos:[-4.4,-.6,-1.8],leaf:0x4ca34b},
 {type:"watermelon",color:0x23854b,scale:[.72,.8,.72],pos:[.5,2.5,-4.8],leaf:0x56a65c}
 ];
 function makeLobbyFruit(spec){
  const group=new THREE.Group(),standard=(color,rough=.34)=>new THREE.MeshStandardMaterial({color,roughness:rough,metalness:.015}),maps=makeLobbyFruitMaps(spec);
  const roughness=spec.type==="orange"?.72:spec.type==="grapes"?.28:spec.type==="peach"?.58:.38;
  const skin=new THREE.MeshPhysicalMaterial({...maps,color:0xffffff,roughness,metalness:0,clearcoat:spec.type==="grapes"?.5:.22,clearcoatRoughness:.28,bumpScale:spec.type==="orange"?.055:.022});
  if(spec.type==="apple"||spec.type==="pear"||spec.type==="peach"){
   const geo=new THREE.SphereGeometry(1,48,36),p=geo.attributes.position;
   for(let j=0;j<p.count;j++){const x=p.getX(j),y=p.getY(j),z=p.getZ(j),rad=1+.055*Math.cos(Math.atan2(z,x)*5)*(Math.max(0,y)*.8)+.035*Math.sin(y*7);p.setXYZ(j,x*rad,y+(spec.type==="apple"?-.045*Math.exp(-Math.pow((y-.92)*13,2)):0),z*rad)}
   geo.computeVertexNormals();
   const mesh=new THREE.Mesh(geo,skin);mesh.scale.set(...spec.scale);group.add(mesh);
   const stem=new THREE.Mesh(new THREE.CylinderGeometry(.025,.04,.22,10),standard(0x65402a,.8));stem.position.y=spec.scale[1]*.96;stem.rotation.z=-.16;group.add(stem);
   if(spec.type==="apple"){const dimple=new THREE.Mesh(new THREE.TorusGeometry(.075,.018,8,24),standard(0x8d3b2e,.8));dimple.position.y=spec.scale[1]*.96;dimple.rotation.x=Math.PI/2;group.add(dimple)}
  }else if(spec.type==="orange"){
   const geo=new THREE.SphereGeometry(1,48,36),mesh=new THREE.Mesh(geo,skin);mesh.scale.set(spec.scale[0],spec.scale[1]*.92,spec.scale[2]);group.add(mesh);
   const cap=new THREE.Mesh(new THREE.CircleGeometry(.09,20),standard(0x6b8b3c,.8));cap.position.y=spec.scale[1]*.91;group.add(cap);
  }else{
   const grapeMat=new THREE.MeshPhysicalMaterial({...maps,color:0xffffff,roughness:.26,metalness:0,clearcoat:.62,clearcoatRoughness:.18,bumpScale:.018});
   for(let row=0;row<4;row++)for(let col=0;col<3;col++){
    const radius=.19-(row*.012);const grape=new THREE.Mesh(new THREE.SphereGeometry(radius,28,20),grapeMat);
    grape.position.set((col-1)*.22+(row%2)*.08,(1.5-row)*.2,((col+row)%2)*.1);group.add(grape);
   }
   const vine=new THREE.Mesh(new THREE.CylinderGeometry(.018,.026,.32,8),standard(0x65402a,.8));vine.position.y=.78;group.add(vine);
  }
  const leafMat=new THREE.MeshStandardMaterial({color:spec.leaf,roughness:.82,side:THREE.DoubleSide});
  const leafGeo=new THREE.SphereGeometry(.2,24,16);
  const leaf=new THREE.Mesh(leafGeo,leafMat);leaf.scale.set(1.55,.22,.68);leaf.position.set(.19,spec.scale[1]+.08,.02);leaf.rotation.z=-.42;group.add(leaf);
  const vein=new THREE.Mesh(new THREE.CylinderGeometry(.008,.012,.34,6),new THREE.MeshStandardMaterial({color:0xc3c77b,roughness:.8}));vein.position.set(.18,spec.scale[1]+.09,.04);vein.rotation.z=-.42;group.add(vein);
  return group;
 }
 specs.forEach((s,i)=>{
  const group=makeLobbyFruit(s);
  group.position.set(...s.pos);group.rotation.set(i*.3,i*.7,i*.2);group.userData.phase=i*1.7;group.userData.baseY=s.pos[1];scene.add(group);floatingObjects.push(group);
 });
 // Upgrade menu fruit to the supplied photorealistic GLBs; keep the authored fruit as an offline fallback.
 try {
  const [{GLTFLoader},manifestResponse]=await Promise.all([
   import("https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js"),
   fetch("./models/manifest.json",{cache:"no-cache"})
  ]);
  if(manifestResponse.ok){
   const files=await manifestResponse.json(),loader=new GLTFLoader();
   const aliases={apple:["apple.glb"],orange:["orange.glb"],mango:["mango.glb"],banana:["banana.glb"],watermelon:["watermelon.glb"]};
   const lobbyFallbacks=specs.map((_,i)=>floatingObjects[i]);
   for(let i=0;i<specs.length;i++){
    const spec=specs[i],terms=aliases[spec.type]||[spec.type];
    const file=files.find(name=>terms.some(term=>name.toLowerCase().includes(term)));
    if(!file)continue;
    const gltf=await loader.loadAsync("./models/"+encodeURIComponent(file));
    const model=gltf.scene;model.updateMatrixWorld(true);
    const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
    const factor=(Math.max(...spec.scale)*2)/Math.max(size.x,size.y,size.z,0.001);
    model.scale.setScalar(factor);
    model.position.set(spec.pos[0]-center.x*factor,spec.pos[1]-center.y*factor,spec.pos[2]-center.z*factor);
    model.rotation.set(i*.3,i*.7,i*.2);model.userData.phase=i*1.7;model.userData.baseY=spec.pos[1];
    model.traverse(object=>{if(object.isMesh){object.castShadow=true;object.receiveShadow=true}});
    const fallback=lobbyFallbacks[i];
    if(fallback){scene.remove(fallback);const fallbackIndex=floatingObjects.indexOf(fallback);if(fallbackIndex>=0)floatingObjects.splice(fallbackIndex,1);}
    scene.add(model);floatingObjects.push(model);
   }
  }
 } catch(modelError) { console.warn("HAND NINJA lobby GLBs unavailable; keeping authored fallback fruit.",modelError); }
 const count=120,positions=new Float32Array(count*3);for(let i=0;i<count;i++){positions[i*3]=(Math.random()-.5)*24;positions[i*3+1]=(Math.random()-.5)*13;positions[i*3+2]=-Math.random()*18-2}
 const geometry=new THREE.BufferGeometry();geometry.setAttribute("position",new THREE.BufferAttribute(positions,3));scene.add(new THREE.Points(geometry,new THREE.PointsMaterial({color:0xffb27b,size:.025,transparent:true,opacity:.62})));
 const gameplayModule=await import("./gameplay.js");
 const createGameplay=gameplayModule.createGameplay;
 if(typeof createGameplay!=="function") throw new Error("The gameplay module did not export createGameplay().");
 gameplay=createGameplay({THREE,scene,camera,renderer});
 window.fruitFrenzyGame=gameplay;
}
function resizeScene(){if(!camera||!renderer)return;camera.aspect=innerWidth/innerHeight;camera.fov=innerWidth/innerHeight<.78?52:43;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);applyGameSettings()}function animateScene(){requestAnimationFrame(animateScene);const delta=Math.min(clock.getDelta(),.1),t=clock.elapsedTime,inGame=document.body.classList.contains("is-playing");floatingObjects.forEach((o,i)=>{o.visible=!inGame;if(o.visible&&!gameSettings.reducedMotion){o.position.y=o.userData.baseY+Math.sin(t*.7+o.userData.phase)*.1;o.rotation.y+=delta*(.12+i*.012);o.rotation.x=Math.sin(t*.32+o.userData.phase)*.04}});if(dojoEnvironment)dojoEnvironment.visible=true;if(sakuraDrift&&!gameSettings.reducedMotion)sakuraDrift.rotation.y+=delta*.045;if(gameplay)gameplay.update(delta,t);camera.position.x=inGame?0:Math.sin(t*.1)*.08;camera.lookAt(0,.2,-.2);renderer.render(scene,camera)}

async function enableCamera(){
 const button=$("cameraButton");
 if(!navigator.mediaDevices?.getUserMedia){showToast("Camera access requires HTTPS or localhost in a supported browser.");setCameraMessage("CAMERA UNAVAILABLE","Open this page over HTTPS and use a supported browser.");return}
 button.disabled=true;button.textContent="CONNECTING…";setCameraMessage("REQUESTING PERMISSION","Approve camera access in your browser.");
 try{
  cameraStream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:"user",width:{ideal:isLowEndDevice?480:640},height:{ideal:isLowEndDevice?360:480},frameRate:{ideal:30,max:30}}});
  video.srcObject=cameraStream;await video.play();$("cameraPreview").hidden=!gameSettings.cameraPreview;
  setCameraMessage("LOADING HAND TRACKER","Preparing the local hand-detection model.");setTrackingHUD("searching","LOADING TRACKER","Starting hand detection…");
  const {FilesetResolver,HandLandmarker}=await import("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm");
  const vision=await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
  const modelAssetPath="https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
  try {
   handLandmarker=await HandLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath,delegate:"GPU"},runningMode:"VIDEO",numHands:1,minHandDetectionConfidence:.52,minHandPresenceConfidence:.52,minTrackingConfidence:.48});
  } catch(gpuError) {
   console.warn("GPU hand tracking unavailable; retrying with CPU.",gpuError);
   handLandmarker=await HandLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath,delegate:"CPU"},runningMode:"VIDEO",numHands:1,minHandDetectionConfidence:.52,minHandPresenceConfidence:.52,minTrackingConfidence:.48});
  }
  trackingActive=true;button.textContent="CAMERA ENABLED";setCameraMessage("WAITING FOR YOUR HAND","Show one hand to the camera, palm facing forward.");setTrackingHUD("searching","SEARCHING FOR HAND","Camera is live · show one hand");setSystem("SCANNING");processHandFrames();showToast("Camera connected. Show one hand to begin calibration.");
 }catch(error){
  console.error("HAND NINJA camera setup:",error);stopCamera();button.disabled=false;button.textContent="ENABLE CAMERA ↗";
  const denied=error?.name==="NotAllowedError"||error?.name==="PermissionDeniedError";
  setCameraMessage(denied?"CAMERA PERMISSION BLOCKED":"TRACKER COULD NOT START",denied?"Allow camera access in browser site settings, then retry.":"Check your connection and reload the page.");
  setSystem("CAMERA ERROR");setTrackingHUD("lost","TRACKER ERROR","Check camera permission and connection");showToast(denied?"Camera permission was not granted.":"Could not initialize hand tracking. Check the console or reload.");
 }
}
function processHandFrames(){
 if(!trackingActive||!handLandmarker)return;
 const now=performance.now();
 if(video.readyState>=HTMLMediaElement.HAVE_CURRENT_DATA&&video.currentTime!==lastVideoTime&&now-lastInferenceAt>=INFERENCE_INTERVAL_MS){
  lastVideoTime=video.currentTime;lastInferenceAt=now;
  const result=handLandmarker.detectForVideo(video,now);const points=result.landmarks?.[0];
  if(points){
   // Lock the pointer at the last index-finger position as soon as the palm starts opening.
   // This prevents the index tip rising away from a menu button during the click gesture.
   const twoFingerBack=isTwoFingerBack(points),openPalm=isOpenPalm(points);
   const pointerBeforePalmX=smoothedX,pointerBeforePalmY=smoothedY;
   if(!openPalm){palmAnchorX=null;palmAnchorY=null}
   updateIndexCursor(points[8],now);
   if(openPalm&&palmAnchorX===null){
    palmAnchorX=pointerBeforePalmX??smoothedX;palmAnchorY=pointerBeforePalmY??smoothedY;
    if(palmAnchorX!==null&&palmAnchorY!==null)moveHandCursor(palmAnchorX,palmAnchorY);
   }
   const pointing=isIndexPointing(points),fist=isFist(points);
   if(gameplay&&isPlayMode()&&!openPalm)gameplay.setPointer(smoothedX,smoothedY,now);
   const playingNow=!!gameplay?.isPlaying?.();
   const rawGesture=twoFingerBack&&!playingNow?"back":openPalm?"palm":pointing?"point":fist?"fist":"open";
   if(rawGesture===pendingGesture)pendingGestureFrames++;
   else{pendingGesture=rawGesture;pendingGestureFrames=1}
   if(pendingGestureFrames>=GESTURE_CONFIRM_FRAMES)activeGesture=rawGesture;

   if(activeGesture==="back"){
    palmSince=0;palmLatched=false;
    if(!backSince)backSince=now;
    if(!backGestureLatched&&!isPlayMode()&&now-backSince>=350){triggerMenuBack();backGestureLatched=true}
    setTrackingHUD("detected","TWO FINGERS · BACK","Index + middle fingers extended · release to use again");
    setSystem("BACK GESTURE","1 / 1");
    setCameraMessage("BACK GESTURE READY","Hold index and middle fingers up to go back in menus.");
   }else if(activeGesture==="point"){
    backSince=0;backGestureLatched=false;
    palmSince=0;palmLatched=false;
    setTrackingHUD("detected","POINTING · CURSOR ACTIVE","Move your index fingertip · open your palm to click");
    setSystem("CURSOR ACTIVE","1 / 1");
    setCameraMessage("INDEX FINGER READY","Move your index fingertip quickly through fruit to slice. Avoid bombs and do not let fruit fall. Full open palm selects menu controls; two fingers go Back.");
   }else if(activeGesture==="palm"){
    backSince=0;backGestureLatched=false;
    if(!palmSince)palmSince=now;
    if(!palmLatched&&now-palmSince>=140){triggerHandClick();palmLatched=true}
    setTrackingHUD("detected",palmLatched?"OPEN PALM · CLICKED":"OPEN PALM · READY",gameplay?.state==="paused"?"Open palm selects RESUME, RESTART or MAIN MENU.":"Hold your open palm over a highlighted control to click once. Close your hand to click again.");
    setSystem("PALM CLICK","1 / 1");
    setCameraMessage("OPEN PALM CLICK READY","Hold all five fingers open over a highlighted control for one click. Close your hand to re-arm.");
   }else{
    backSince=0;backGestureLatched=false;palmSince=0;palmLatched=false;
    setTrackingHUD("detected","HAND DETECTED","Index fingertip moves · full open palm clicks · two fingers go back");
    setSystem("HAND DETECTED","1 / 1");
    setCameraMessage("HAND DETECTED","Extend your index finger to move the cursor; show your full open palm to click.");
   }
  }else{
   resetHandCursor();palmSince=0;palmLatched=false;palmAnchorX=null;palmAnchorY=null;smoothedX=null;smoothedY=null;lastRawX=null;lastRawY=null;lastRawAt=0;filteredVelocityX=0;filteredVelocityY=0;pendingGesture="none";pendingGestureFrames=0;activeGesture="none";backSince=0;backGestureLatched=false;
   if(hoveredTarget){hoveredTarget.classList.remove("hand-hover");hoveredTarget=null}
   setSystem("SEARCHING FOR HAND");setCameraMessage("HAND NOT IN VIEW","Move your hand into the camera frame.");setTrackingHUD("lost","NO HAND DETECTED","Camera is live · move hand into frame");
  }
  fpsFrames++;
 }
 if(now-fpsStamp>=1000){$("cameraFps").textContent=Math.round(fpsFrames*1000/(now-fpsStamp))+" FPS";fpsFrames=0;fpsStamp=now}
 requestAnimationFrame(processHandFrames);
}
function updateIndexCursor(tip,now){
 // Map the mirrored index fingertip directly to the viewport. Extra gain
 // makes the blade drift away from the physical finger, especially at edges.
 const sensitivity=gameSettings.sensitivity;
 const rawX=Math.max(0,Math.min(innerWidth,innerWidth/2+((1-tip.x)*innerWidth-innerWidth/2)*sensitivity));
 const rawY=Math.max(0,Math.min(innerHeight,innerHeight/2+(tip.y*innerHeight-innerHeight/2)*sensitivity));
 if(smoothedX===null||lastRawX===null){
  smoothedX=rawX;smoothedY=rawY;lastRawX=rawX;lastRawY=rawY;lastRawAt=now;
 }else{
  const dt=Math.min(.05,Math.max(.001,(now-lastRawAt)/1000));
  const speed=Math.hypot(rawX-lastRawX,rawY-lastRawY)/dt;
  // Keep landmark filtering responsive; the render loop adds only a short visual blend.
  // A higher base cutoff prevents slow fingertip motion from feeling sticky.
  const cutoff=58+Math.min(58,speed*.12);
  const alpha=1-Math.exp(-2*Math.PI*cutoff*dt);
  smoothedX+=(rawX-smoothedX)*alpha;
  smoothedY+=(rawY-smoothedY)*alpha;
  lastRawX=rawX;lastRawY=rawY;lastRawAt=now;
 }
 const x=palmAnchorX!==null&&palmAnchorY!==null?palmAnchorX:smoothedX;
 const y=palmAnchorX!==null&&palmAnchorY!==null?palmAnchorY:smoothedY;
 moveHandCursor(x,y);
}
function distance3D(a,b){const dx=a.x-b.x,dy=a.y-b.y,dz=(a.z||0)-(b.z||0);return Math.hypot(dx,dy,dz)}
function fingerExtended(points,tip,pip){return distance3D(points[0],points[tip])>distance3D(points[0],points[pip])*1.12}
function isIndexPointing(p){return fingerExtended(p,8,6)&&!fingerExtended(p,12,10)&&!fingerExtended(p,16,14)&&!fingerExtended(p,20,18)}
function isFist(p){return !fingerExtended(p,8,6)&&!fingerExtended(p,12,10)&&!fingerExtended(p,16,14)&&!fingerExtended(p,20,18)}
function isOpenPalm(p){
 const fingersOpen=fingerExtended(p,8,6)&&fingerExtended(p,12,10)&&fingerExtended(p,16,14)&&fingerExtended(p,20,18);
 const thumbOpen=distance3D(p[4],p[5])>distance3D(p[3],p[5])*1.12;
 return fingersOpen&&thumbOpen;
}
function isTwoFingerBack(p){
 return fingerExtended(p,8,6)&&fingerExtended(p,12,10)&&!fingerExtended(p,16,14)&&!fingerExtended(p,20,18);
}
function isPlayMode(){
 const game=window.fruitFrenzyGame;
 if(game){
  if(typeof game.isPlaying==="function"&&game.isPlaying())return true;
  if(["playing","running","active"].includes(String(game.state||game.mode||"").toLowerCase()))return true;
  if(game.playMode===true||game.isPlaying===true)return true;
 }
 if(document.body.dataset.playMode==="true"||document.documentElement.dataset.playMode==="true")return true;
 return !!document.querySelector('[data-screen="game"].is-active, .game-screen.is-active, #gameScreen.is-active');
}
function triggerMenuBack(){
 // Two-finger Back is only used outside Play Mode.
 const backButton=[...document.querySelectorAll(
  "[data-back-button], #backButton, .back-button, .menu-back, .modal-close"
 )].find(el=>!el.disabled&&el.getAttribute("aria-disabled")!=="true"&&el.getClientRects().length);
 if(backButton){
  backButton.click();
  showToast("BACK");
  return;
 }
 // The prototype's secondary menu screens are dialogs; close them like Back.
 const modal=$("modalBackdrop");
 if(modal&&!modal.hidden){
  closeModal();
  showToast("BACK");
  return;
 }
 // The root menu has no Back destination. Never leave the game from a gesture.
 window.dispatchEvent(new CustomEvent("fruitfrenzy:back"));
 showToast("NO PREVIOUS MENU");
}
function moveHandCursor(x,y){
 cursorTargetX=x;cursorTargetY=y;
 if(cursorVisualX===null||cursorVisualY===null){cursorVisualX=x;cursorVisualY=y}
 if(!cursorAnimationFrame){cursorLastFrame=performance.now();cursorAnimationFrame=requestAnimationFrame(animateHandCursor)}
}
function animateHandCursor(now){
 cursorAnimationFrame=0;
 if(cursorTargetX===null||cursorTargetY===null||!trackingActive){
  cursor.classList.remove("visible");
  return;
 }
 const dt=Math.min(.05,Math.max(.001,(now-cursorLastFrame)/1000));cursorLastFrame=now;
 // Keep hit-testing active during gameplay so the hand can operate HUD and dialog controls.
 const alpha=1-Math.exp(-dt*190);
 cursorVisualX+=(cursorTargetX-cursorVisualX)*alpha;
 cursorVisualY+=(cursorTargetY-cursorVisualY)*alpha;
 cursor.style.transform=`translate3d(${cursorVisualX}px,${cursorVisualY}px,0) translate(-50%,-50%)`;
 if(now-cursorLastHitTest>=50){
  cursorLastHitTest=now;
  const underPointer=document.elementFromPoint(cursorVisualX,cursorVisualY);
  const candidate=underPointer?.closest("button,a,[role='button'],input,select,textarea,[data-hand-click]");
  const target=candidate&&!candidate.disabled&&candidate.getAttribute("aria-disabled")!=="true"?candidate:null;
  if(target!==hoveredTarget){
   if(hoveredTarget)hoveredTarget.classList.remove("hand-hover");
   hoveredTarget=target;
   if(hoveredTarget)hoveredTarget.classList.add("hand-hover");
  }
 }
 const showCursor=gameplay?.state!=="playing"||!!hoveredTarget;
 cursor.classList.toggle("visible",showCursor);
 cursorAnimationFrame=requestAnimationFrame(animateHandCursor);
}
function resetHandCursor(){
 cursorTargetX=null;cursorTargetY=null;cursorVisualX=null;cursorVisualY=null;cursorLastFrame=0;cursorLastHitTest=0;
 if(cursorAnimationFrame){cancelAnimationFrame(cursorAnimationFrame);cursorAnimationFrame=0}
 cursor.classList.remove("visible","clicking","dwell");
 if(hoveredTarget){hoveredTarget.classList.remove("hand-hover");hoveredTarget=null}
}
function triggerHandClick(){
 if(performance.now()-lastHandClickAt<CLICK_COOLDOWN_MS)return;
 const x=palmAnchorX!==null&&palmAnchorY!==null?palmAnchorX:smoothedX;
 const y=palmAnchorX!==null&&palmAnchorY!==null?palmAnchorY:smoothedY;
 if(x===null||y===null)return;
 const hit=document.elementFromPoint(x,y);
 const hitTarget=hit?.closest("button,a,[role='button'],input,select,textarea,[data-hand-click]");
 const hovered=hoveredTarget;
 const hoveredRect=hovered?.getBoundingClientRect();
 const hoveredIsUnderPalm=!!hoveredRect&&x>=hoveredRect.left&&x<=hoveredRect.right&&y>=hoveredRect.top&&y<=hoveredRect.bottom;
 const backdrop=$("modalBackdrop");
 if(tutorialActive){lastHandClickAt=performance.now();completeFirstRunTutorial();return}
 if(backdrop&&!backdrop.hidden&&hit===backdrop){lastHandClickAt=performance.now();closeModal();return}
 const target=hitTarget||(hoveredIsUnderPalm?hovered:null);
 if(!target||target.disabled||target.getAttribute("aria-disabled")==="true")return;
 lastHandClickAt=performance.now();
 cursor.classList.add("clicking");setTimeout(()=>cursor.classList.remove("clicking"),170);
 // Make settings controls usable without a touchscreen tap.
 if(target.matches('input[type="range"]')){
  const rect=target.getBoundingClientRect(),ratio=Math.max(0,Math.min(1,(x-rect.left)/rect.width));
  target.value=String(Number(target.min||0)+ratio*(Number(target.max||100)-Number(target.min||0)));
  target.dispatchEvent(new Event("input",{bubbles:true}));target.dispatchEvent(new Event("change",{bubbles:true}));
 }else if(target.matches("select")){
  target.selectedIndex=(target.selectedIndex+1)%target.options.length;
  target.dispatchEvent(new Event("change",{bubbles:true}));
 }else{
  target.click();
 }
}
function stopCamera(){
 trackingActive=false;if(cameraStream){cameraStream.getTracks().forEach(t=>t.stop());cameraStream=null}
 if(handLandmarker){handLandmarker.close();handLandmarker=null}video.srcObject=null;resetHandCursor();smoothedX=null;smoothedY=null;lastRawX=null;lastRawY=null;lastRawAt=0;filteredVelocityX=0;filteredVelocityY=0;palmSince=0;palmLatched=false;palmAnchorX=null;palmAnchorY=null;pendingGesture="none";pendingGestureFrames=0;activeGesture="none";backGestureLatched=false;$("cameraPreview").hidden=true;
 $("cameraButton").disabled=false;$("cameraButton").innerHTML='ENABLE CAMERA <span>↗</span>';$("cameraFps").textContent="-- FPS";setSystem("STANDBY");setCameraMessage("CAMERA NOT CONNECTED","Allow camera access to control the menu.");setTrackingHUD("off","TRACKING OFF","Enable camera to begin");
}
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
 const content='<div class="ff-tutorial-screen"><div class="ff-tutorial-top"><span>KIWAMI ORIGINAL</span><span>FIELD GUIDE / 001</span></div><div class="ff-tutorial-hero"><div class="ff-tutorial-eyebrow"><i></i> YOUR TRAINING STARTS NOW</div><h3>READY.<br><em>SET.</em><br>SLICE.</h3><p>One hand. One blade. Master the dojo.</p></div><div class="ff-tutorial-lessons"><article><b>01 / CONTROL</b><strong>POINT & SLICE</strong><p>Extend your index finger and sweep through fruit. Your blade follows your fingertip.</p></article><article><b>02 / SCORE</b><strong>CHAIN COMBOS</strong><p>Slice quickly and catch a whole wave for bigger bonuses. Golden fruit is rare.</p></article><article class="hazard"><b>03 / SURVIVE</b><strong>AVOID BOMBS</strong><p>Never slice a bomb. Missed fruit is safe — keep your focus on the hazards.</p></article></div><div class="ff-tutorial-bottom"><span class="ff-tap-pulse">✦</span><strong>TAP ANYWHERE TO SKIP</strong><span>OR SHOW OPEN PALM</span></div></div>';
 openModal('TRAINING <em>BRIEFING</em>',content);
 $("modalBackdrop").classList.add("is-tutorial");
}

function openSettings(){
 const content=`
  <div class="settings-intro">TUNE YOUR PLAY EXPERIENCE. CHANGES SAVE AUTOMATICALLY.</div>
  <div class="settings-group">
   <div class="settings-heading"><span>HAND TRACKING</span><small>INPUT</small></div>
   <label class="settings-row" for="ffSensitivity"><span><strong>Cursor sensitivity</strong><small>Adjust how far your fingertip moves the blade and menu cursor.</small></span><output id="ffSensitivityValue">${gameSettings.sensitivity.toFixed(2)}×</output></label>
   <input class="settings-range" id="ffSensitivity" type="range" min=".7" max="1.5" step=".05" value="${gameSettings.sensitivity}">
  </div>
  <div class="settings-group">
   <div class="settings-heading"><span>GRAPHICS</span><small>PERFORMANCE</small></div>
   <label class="settings-row" for="ffQuality"><span><strong>Render quality</strong><small>Lower settings can improve performance on slower devices.</small></span></label>
   <select class="settings-select" id="ffQuality">
    <option value="low" ${gameSettings.quality==="low"?"selected":""}>Performance · Low</option>
    <option value="balanced" ${gameSettings.quality==="balanced"?"selected":""}>Balanced · Recommended</option>
    <option value="high" ${gameSettings.quality==="high"?"selected":""}>Visual · High</option>
   </select>
   <label class="settings-toggle"><span><strong>Reduce background motion</strong><small>Stops decorative fruit and petal movement.</small></span><input id="ffReducedMotion" type="checkbox" ${gameSettings.reducedMotion?"checked":""}><i></i></label>
  </div>
  <div class="settings-group">
   <div class="settings-heading"><span>CAMERA</span><small>PRIVACY</small></div>
   <label class="settings-toggle"><span><strong>Show camera preview</strong><small>Displays the local webcam preview while tracking is active.</small></span><input id="ffCameraPreview" type="checkbox" ${gameSettings.cameraPreview?"checked":""}><i></i></label>
   <p class="settings-privacy">Camera access is only requested after you press ENABLE CAMERA. Hand detection runs in this browser; this game does not upload camera frames.</p>
  </div>
  <div class="settings-actions"><button type="button" class="settings-secondary" id="ffReplayTutorial">REPLAY TRAINING</button><button type="button" class="settings-reset" id="ffResetSettings">RESET SETTINGS</button></div>
 `;
 openModal("SYSTEM <em>SETTINGS</em>",content);
 const sensitivity=$("ffSensitivity");
 sensitivity.addEventListener("input",()=>{gameSettings.sensitivity=Number(sensitivity.value);$("ffSensitivityValue").textContent=gameSettings.sensitivity.toFixed(2)+"×";saveGameSettings()});
 $("ffQuality").addEventListener("change",e=>{gameSettings.quality=e.target.value;saveGameSettings();applyGameSettings();showToast("Graphics quality updated.")});
 $("ffReducedMotion").addEventListener("change",e=>{gameSettings.reducedMotion=e.target.checked;saveGameSettings()});
 $("ffCameraPreview").addEventListener("change",e=>{gameSettings.cameraPreview=e.target.checked;saveGameSettings();applyGameSettings()});
 $("ffReplayTutorial").addEventListener("click",()=>{try{localStorage.removeItem("ff-tutorial-complete")}catch(_){}closeModal();startFirstRunTutorial()});
 $("ffResetSettings").addEventListener("click",()=>{gameSettings={...DEFAULT_GAME_SETTINGS};saveGameSettings();applyGameSettings();openSettings();showToast("Settings restored to defaults.")});
}

function runStudioIntro(){
 const intro=$("studioIntro");
 if(!intro)return;
 const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
 const holdMs=reduced?450:1350;
 const fadeMs=reduced?0:800;
 window.setTimeout(()=>intro.classList.add("is-leaving"),holdMs);
 window.setTimeout(()=>intro.remove(),holdMs+fadeMs+80);
}

function bindInterface(){

 $("fullscreenButton").addEventListener("click",async()=>{
  const root=document.documentElement;
  const isFullscreen=!!(document.fullscreenElement||document.webkitFullscreenElement);
  try{
   if(isFullscreen){
    if(document.exitFullscreen)await document.exitFullscreen();
    else if(document.webkitExitFullscreen)document.webkitExitFullscreen();
   }else{
    if(root.requestFullscreen){
     try{await root.requestFullscreen({navigationUI:"hide"})}
     catch(_){await root.requestFullscreen()}
    }else if(root.webkitRequestFullscreen)root.webkitRequestFullscreen();
    else{showToast("Fullscreen is not supported by this browser. Try your browser's full-screen or install option.");return}
   }
  }catch(error){showToast("Fullscreen was blocked by the browser. Try its browser menu.");}
 });
 const syncFullscreen=()=>{
  const active=!!(document.fullscreenElement||document.webkitFullscreenElement);
  document.body.classList.toggle("is-fullscreen",active);
  const button=$("fullscreenButton");
  button.setAttribute("aria-pressed",String(active));
  button.setAttribute("aria-label",active?"Exit fullscreen":"Enter fullscreen");
  button.querySelector(".fullscreen-icon").textContent=active?"⛶":"⛶";
 };
 document.addEventListener("fullscreenchange",syncFullscreen);
 document.addEventListener("webkitfullscreenchange",syncFullscreen);

 $("cameraButton").addEventListener("click",enableCamera);$("cameraClose").addEventListener("click",()=>{stopCamera();showToast("Camera disconnected.")});
 $("playButton").addEventListener("click",()=>{
  if(!gameplay){showToast("Game engine is still loading.");return}
  let seen=false;try{seen=localStorage.getItem("ff-tutorial-complete")==="1"}catch(_){}
  if(seen)gameplay.start();else startFirstRunTutorial();
 });
 $("howButton").addEventListener("click",()=>openModal("HOW TO <em>PLAY</em>",'<div class="guide-row"><b>01</b><div><strong>ENABLE YOUR CAMERA</strong><p>Allow webcam access. Hand tracking runs locally in your browser.</p></div></div><div class="guide-row"><b>02</b><div><strong>POINT TO NAVIGATE</strong><p>Your index fingertip controls the menu cursor. Show a full open palm to select; raise index and middle fingers to go Back. The cursor hides while you are actively slicing.</p></div></div><div class="guide-row"><b>03</b><div><strong>SLICE IN THE ARENA</strong><p>Move your index fingertip through fruit to slice. Build timed and same-wave combos, collect rare Golden Fruit and avoid bombs — slicing a bomb ends the run. Missed fruit has no life penalty.</p></div></div>'));
 $("settingsButton").addEventListener("click",openSettings);
 $("modalClose").addEventListener("click",closeModal);$("modalBackdrop").addEventListener("pointerdown",e=>{if(tutorialActive){e.preventDefault();completeFirstRunTutorial();return}if(e.target===$("modalBackdrop"))closeModal()});$("modalBackdrop").addEventListener("click",e=>{if(tutorialActive){completeFirstRunTutorial();return}if(e.target===$("modalBackdrop"))closeModal()});addEventListener("keydown",e=>{if(e.key==="Escape"){if(tutorialActive)completeFirstRunTutorial();else closeModal()}});addEventListener("pagehide",stopCamera);
}
runStudioIntro();
bindInterface();
try {
 await initScene();
} catch(error) {
 console.error("HAND NINJA graphics startup failed:",error);
 setSystem("GRAPHICS ERROR");
 showToast("3D graphics could not start. Try updating your browser or enabling hardware acceleration.");
}