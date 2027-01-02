import { submitGameScore } from "../../shared/supabase.js";
export function createGameplay({THREE,scene,camera,renderer}){
 const now=()=>performance.now(),particleGeo=new THREE.SphereGeometry(.04,8,6);
 const fruits=[],parts=[],particles=[],trail=[],waveHits=new Map(),animatedSlices=[],effectInstances=[];
 const modelTemplates=new Map(),modelClips=new Map();let modelPackReady=false;
 const fruitModelFiles=["apple","green_apple","orange","watermelon","mango","banana","strawberry","pineapple"];
 const modelZipUrl=new URL("../../assets/photorealistic-fruit-asset-pack.zip",import.meta.url);
 const modelAssetsReady=(async()=>{
  try{
   // Optional GLB tooling must never block the core game from starting.
   const [{GLTFLoader},{default:JSZip}]=await Promise.all([
    import("https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js"),
    import("https://cdn.jsdelivr.net/npm/jszip@3.10.1/+esm")
   ]);
   const gltfLoader=new GLTFLoader();
   const response=await fetch(modelZipUrl);
   if(!response.ok)throw new Error("Fruit asset archive unavailable: "+response.status);
   const zip=await JSZip.loadAsync(await response.arrayBuffer());
   const files=[...fruitModelFiles,"bomb","spark-effects","blast-effects"];
   await Promise.all(files.map(async name=>{
    const entry=zip.file("src/assets/models/"+name+".glb");
    if(!entry)throw new Error("Missing model: "+name);
    const buffer=await entry.async("arraybuffer");
    const gltf=await new Promise((resolve,reject)=>gltfLoader.parse(buffer,"",resolve,reject));
    modelTemplates.set(name,gltf.scene);
    modelClips.set(name,gltf.animations||[]);
   }));
   modelPackReady=true;
   console.info("[HAND NINJA] Photorealistic GLB pack loaded:",files.length,"models");
   return true;
  }catch(error){console.warn("[HAND NINJA] GLB pack unavailable; using procedural fallback.",error);return false}
 })();
 let bladeGeometryDirty=true;
 const bladeMaterial=new THREE.ShaderMaterial({
  uniforms:{uOpacity:{value:.92},uPulse:{value:1}},
  vertexShader:`varying vec2 vUv;
   void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
  fragmentShader:`varying vec2 vUv;uniform float uOpacity;uniform float uPulse;
   void main(){
    float across=abs(vUv.x-.5)*2.0;
    float edge=1.0-smoothstep(.78,1.0,across);
    float core=1.0-smoothstep(.015,.28,across);
    float halo=1.0-smoothstep(.28,.96,across);
    float tip=pow(max(0.0,sin(3.14159265*vUv.y)),.78);
    float movingBand=.5+.5*sin(vUv.y*34.0-uPulse*3.2);
    float shimmer=.94+.06*movingBand;
    vec3 outer=mix(vec3(1.0,.24,.055),vec3(1.0,.52,.12),movingBand);
    vec3 middle=mix(outer,vec3(1.0,.78,.38),halo*.72);
    vec3 blade=mix(middle,vec3(1.0,.97,.82),core);
    float edgeGlow=halo*.22;
    float alpha=edge*tip*uOpacity*shimmer;
    gl_FragColor=vec4(blade*(.82+core*.85+edgeGlow),alpha);
   }`,
  transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,depthTest:false,toneMapped:false,side:THREE.DoubleSide
 });
 const blade=new THREE.Mesh(new THREE.BufferGeometry(),bladeMaterial);blade.frustumCulled=false;blade.renderOrder=30;blade.visible=false;scene.add(blade);
 const touchLayout=window.matchMedia("(max-width: 700px)").matches||navigator.maxTouchPoints>0;
 const plane=new THREE.Plane(new THREE.Vector3(0,0,1),-.25),ray=new THREE.Raycaster(),ndc=new THREE.Vector2(),hitPoint=new THREE.Vector3();
 const fruitTypes=[
  ["APPLE",0xc51f35,0x347a35,.52,10],["ORANGE",0xe96b16,0x397f35,.48,10],["KIWI",0x668f24,0x286d39,.5,15],
  ["PLUM",0x682b9c,0x397343,.46,15],["WATERMELON",0x087c48,0x165c35,.58,20],["STRAWBERRY",0xc91d3b,0x286e3d,.4,15]
 ].map(([name,color,leaf,radius,points])=>({name,color,leaf,radius,points}));


 const toonGradient=(()=>{const data=new Uint8Array([34,25,28,255,126,91,72,255,255,255,255,255]);const tex=new THREE.DataTexture(data,1,3,THREE.RGBAFormat);tex.minFilter=THREE.NearestFilter;tex.magFilter=THREE.NearestFilter;tex.generateMipmaps=false;tex.needsUpdate=true;return tex})();
 const fruitGeometryCache=new Map(),fruitTextureCache=new Map(),fruitSurfaceCache=new Map();
 function fruitProfile(name){
  if(name==="APPLE")return [[.025,-1],[.16,-.94],[.32,-.78],[.46,-.48],[.51,-.12],[.48,.22],[.35,.52],[.16,.78],[.035,.82],[.09,.9],[.12,.96],[.02,1]];
  if(name==="ORANGE")return [[.02,-1],[.22,-.96],[.4,-.82],[.49,-.55],[.52,-.18],[.5,.2],[.43,.58],[.27,.88],[.06,.96],[.02,1]];
  if(name==="STRAWBERRY")return [[.015,-1],[.12,-.86],[.27,-.58],[.39,-.25],[.43,.02],[.38,.3],[.25,.55],[.13,.78],[.04,.9],[.015,.94]];
  if(name==="WATERMELON")return [[.02,-1],[.22,-.95],[.4,-.72],[.48,-.35],[.49,.12],[.4,.55],[.22,.88],[.02,1]];
  if(name==="KIWI")return [[.02,-1],[.2,-.94],[.37,-.7],[.44,-.28],[.42,.25],[.3,.72],[.1,.96],[.02,1]];
  return [[.02,-1],[.2,-.94],[.38,-.72],[.48,-.35],[.47,.12],[.38,.5],[.2,.86],[.04,.98],[.02,1]];
 }
 function getFruitGeometry(type,r){
  const key=type.name;
  if(!fruitGeometryCache.has(key))fruitGeometryCache.set(key,new THREE.LatheGeometry(fruitProfile(key).map(([radius,y])=>new THREE.Vector2(radius,y)),72));
  return fruitGeometryCache.get(key).clone().scale(r*1.9,r,r*1.75);
 }
 function getFruitSurface(type){
  if(fruitSurfaceCache.has(type.name))return fruitSurfaceCache.get(type.name);
  const bumpCanvas=document.createElement("canvas");bumpCanvas.width=1024;bumpCanvas.height=512;const bc=bumpCanvas.getContext("2d");
  bc.fillStyle=type.name==="ORANGE"?"#aaa":"#858585";bc.fillRect(0,0,1024,512);
  for(let i=0;i<44000;i++){const x=Math.random()*1024,y=Math.random()*512,v=75+Math.random()*145;bc.fillStyle="rgb("+v+","+v+","+v+")";bc.fillRect(x,y,.6+Math.random()*.7,.6+Math.random()*.7)}
  if(type.name==="ORANGE"){for(let i=0;i<11000;i++){const x=Math.random()*1024,y=Math.random()*512,r=.35+Math.random()*1.1;bc.fillStyle=i%2?"#bcbcbc":"#555";bc.beginPath();bc.arc(x,y,r,0,Math.PI*2);bc.fill()}}
  if(type.name==="KIWI"){for(let i=0;i<4800;i++){const x=Math.random()*1024,y=Math.random()*512;bc.strokeStyle="rgba(35,35,35,.65)";bc.lineWidth=.5;bc.beginPath();bc.moveTo(x,y);bc.lineTo(x+1,y-2-Math.random()*3);bc.stroke()}}
  if(type.name==="WATERMELON"){for(let x=0;x<1024;x+=76){bc.fillStyle="#aaa";bc.fillRect(x,0,5,512)}}
  const bump=new THREE.CanvasTexture(bumpCanvas);bump.wrapS=THREE.RepeatWrapping;bump.colorSpace=THREE.NoColorSpace;bump.anisotropy=8;
  const roughCanvas=document.createElement("canvas");roughCanvas.width=1024;roughCanvas.height=512;const rc=roughCanvas.getContext("2d");
  rc.fillStyle=type.name==="PLUM"?"#b8b8b8":type.name==="ORANGE"?"#dedede":"#c9c9c9";rc.fillRect(0,0,1024,512);
  for(let i=0;i<12000;i++){const v=type.name==="PLUM"?165+Math.random()*55:105+Math.random()*130;rc.fillStyle="rgba("+v+","+v+","+v+",.22)";rc.beginPath();rc.arc(Math.random()*1024,Math.random()*512,.35+Math.random()*1.3,0,Math.PI*2);rc.fill()}
  const rough=new THREE.CanvasTexture(roughCanvas);rough.wrapS=THREE.RepeatWrapping;rough.colorSpace=THREE.NoColorSpace;rough.anisotropy=8;
  const result={bumpMap:bump,roughnessMap:rough,bumpScale:type.name==="ORANGE"?.06:type.name==="KIWI"?.045:.022};fruitSurfaceCache.set(type.name,result);return result;
 }
 function getFruitTexture(type){
  if(fruitTextureCache.has(type.name))return fruitTextureCache.get(type.name);
  const canvas=document.createElement("canvas");canvas.width=1024;canvas.height=512;const ctx=canvas.getContext("2d");
  ctx.fillStyle="#"+type.color.toString(16).padStart(6,"0");ctx.fillRect(0,0,1024,512);
  const shade=ctx.createLinearGradient(0,0,0,512);shade.addColorStop(0,"rgba(255,255,255,.2)");shade.addColorStop(.24,"rgba(255,255,255,.065)");shade.addColorStop(.68,"rgba(28,16,12,.035)");shade.addColorStop(1,"rgba(18,10,8,.2)");ctx.fillStyle=shade;ctx.fillRect(0,0,1024,512);
  for(let i=0;i<1900;i++){const x=Math.random()*1024,y=Math.random()*512,r=2+Math.random()*15;ctx.fillStyle=i%2?"rgba(255,239,205,.035)":"rgba(20,14,10,.035)";ctx.beginPath();ctx.ellipse(x,y,r,r*(.35+Math.random()*.7),Math.random()*Math.PI,0,Math.PI*2);ctx.fill()}
  for(let i=0;i<18000;i++){const x=Math.random()*1024,y=Math.random()*512,r=.25+Math.random()*1.05;ctx.fillStyle=i%3===0?"rgba(255,246,220,.12)":"rgba(25,17,12,.065)";ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()}
  if(type.name==="ORANGE"){for(let i=0;i<10000;i++){const x=Math.random()*1024,y=Math.random()*512,r=.35+Math.random()*1.05;ctx.fillStyle=i%3===0?"rgba(255,226,145,.24)":"rgba(105,48,12,.11)";ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()}}
  else if(type.name==="APPLE"){for(let i=0;i<280;i++){const x=Math.random()*1024,y=Math.random()*512;ctx.strokeStyle=i%3===0?"rgba(255,221,177,.12)":"rgba(105,25,24,.09)";ctx.lineWidth=.8+Math.random()*2.2;ctx.beginPath();ctx.moveTo(x,y);ctx.bezierCurveTo(x-18,y+120,x+22,y+300,x+3,y+512);ctx.stroke()}for(let i=0;i<2400;i++){const x=Math.random()*1024,y=Math.random()*512;ctx.fillStyle="rgba(245,206,153,.18)";ctx.beginPath();ctx.ellipse(x,y,.7,1.5,Math.random(),0,Math.PI*2);ctx.fill()}}
  else if(type.name==="STRAWBERRY"){for(let i=0;i<520;i++){const x=Math.random()*1024,y=Math.random()*512;ctx.save();ctx.translate(x,y);ctx.rotate(-.25);ctx.fillStyle="rgba(255,224,143,.9)";ctx.beginPath();ctx.ellipse(0,0,2.2,4.2,0,0,Math.PI*2);ctx.fill();ctx.fillStyle="rgba(105,45,23,.28)";ctx.beginPath();ctx.ellipse(.7,1,.8,1.7,0,0,Math.PI*2);ctx.fill();ctx.restore()}}
  else if(type.name==="WATERMELON"){for(let x=-35;x<1080;x+=54){ctx.beginPath();ctx.moveTo(x,0);ctx.bezierCurveTo(x+32,130,x-25,350,x+12,512);ctx.strokeStyle="rgba(12,73,37,.52)";ctx.lineWidth=14;ctx.stroke();ctx.beginPath();ctx.moveTo(x+9,0);ctx.bezierCurveTo(x+40,140,x-12,355,x+22,512);ctx.strokeStyle="rgba(175,218,116,.2)";ctx.lineWidth=4;ctx.stroke()}}
  else if(type.name==="KIWI"){for(let i=0;i<2400;i++){const x=Math.random()*1024,y=Math.random()*512;ctx.strokeStyle=i%2?"rgba(45,28,16,.22)":"rgba(232,207,151,.2)";ctx.lineWidth=.8+Math.random()*.5;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+1.5,y-2.5-Math.random()*2);ctx.stroke()}}
  else if(type.name==="PLUM"){const bloom=ctx.createRadialGradient(440,210,25,440,210,430);bloom.addColorStop(0,"rgba(232,220,255,.2)");bloom.addColorStop(.72,"rgba(226,210,255,.085)");bloom.addColorStop(1,"rgba(226,210,255,0)");ctx.fillStyle=bloom;ctx.fillRect(0,0,1024,512)}
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=THREE.RepeatWrapping;texture.anisotropy=8;texture.needsUpdate=true;fruitTextureCache.set(type.name,texture);return texture;
 }
 function inkOutline(mesh,scale=1.12){
  const outline=new THREE.Mesh(mesh.geometry,new THREE.MeshBasicMaterial({color:0x090707,side:THREE.BackSide,depthWrite:true,toneMapped:false}));
  outline.name="inkOutline";outline.scale.setScalar(scale);outline.renderOrder=(mesh.renderOrder||0)-1;mesh.add(outline);return mesh;
 }

 let state="menu",score=0,best=0,combo=0,bestCombo=0,sliced=0,elapsed=0,lastSlice=0,wave=0,lastPointer=null,lastPointerAt=0,audio=null,lastSound=0,hud,msgTimer=0,impactTimer=0;
 function playBackgroundMusic(){window.handNinjaMusicControl?.play();}
 function stopBackgroundMusic(reset=false){if(reset)window.handNinjaMusicControl?.stop();else window.handNinjaMusicControl?.pause();}
 let waveQueue=[],waveSpawnClock=0,waveActive=false,waveIntermission=0;
 try{best=Number(localStorage.getItem("ff-classic-best")||0)}catch(_){}
 function makeUI(){
  hud=document.createElement("section");hud.className="game-hud";hud.id="classicHud";
  hud.innerHTML='<div class="game-hud-top"><div class="hud-stat"><small>SCORE</small><strong id="ffScore">000000</strong></div><div class="hud-stat"><small>BEST</small><strong id="ffBest">000000</strong></div><div class="hud-stat hud-combo-stat"><small>BEST COMBO</small><strong id="ffBestCombo">0</strong></div><button class="game-pause" id="ffPause" aria-label="Pause game">Ⅱ</button></div><div class="game-hud-bottom"><span id="ffCombo">SLICE FRUIT · AVOID BOMBS</span><span id="ffTime">00:00</span></div><div class="game-center-message" id="ffMessage"></div><div class="game-overlay" id="ffOverlay" hidden><div class="game-dialog"><div class="game-dialog-kicker" id="ffDialogKicker">CLASSIC MODE · DOJO</div><h2 id="ffDialogTitle">PAUSED</h2><p id="ffDialogText"></p><div class="game-dialog-actions"><button id="ffResume">RESUME</button><button id="ffRestart">RESTART</button><button id="ffMenu" class="secondary">MAIN MENU</button></div></div></div>';
  document.body.appendChild(hud);
  hud.querySelector("#ffPause").addEventListener("click",()=>state==="playing"?pause():state==="paused"?resume():null);
  hud.querySelector("#ffResume").addEventListener("click",resume);hud.querySelector("#ffRestart").addEventListener("click",start);hud.querySelector("#ffMenu").addEventListener("click",returnToMenu);
  addEventListener("pointerdown",e=>{if(state==="playing"&&(e.pointerType==="touch"||e.buttons===1))setPointer(e.clientX,e.clientY,now())},{passive:true});
  addEventListener("pointermove",e=>{if(state==="playing"&&(e.pointerType!=="mouse"||e.buttons===1))setPointer(e.clientX,e.clientY,now())},{passive:true});
  addEventListener("pointerup",()=>{if(state==="playing"){lastPointer=null;lastPointerAt=0}},{passive:true});
  addEventListener("keydown",e=>{if(e.key==="Escape"&&state==="playing")pause();else if(e.key==="Escape"&&state==="paused")resume()});
 }
 function timeText(){const s=Math.floor(elapsed);return String(Math.floor(s/60)).padStart(2,"0")+":"+String(s%60).padStart(2,"0")}
 function mult(){return Math.min(5,1+Math.floor(Math.max(0,combo-1)/3))}
 function updateHud(force=false){if(!hud)return;const t=now();if(!force&&t-(updateHud.t||0)<80)return;updateHud.t=t;
  hud.querySelector("#ffScore").textContent=String(score).padStart(6,"0");hud.querySelector("#ffBest").textContent=String(Math.max(best,score)).padStart(6,"0");hud.querySelector("#ffBestCombo").textContent=bestCombo;
  hud.querySelector("#ffTime").textContent=timeText();hud.querySelector("#ffCombo").textContent=combo>1?"COMBO ×"+mult()+" · "+combo+" SLICES":"SLICE FRUIT · AVOID BOMBS";
 }
 function message(text,duration=850){const n=hud.querySelector("#ffMessage");n.textContent=text;n.classList.remove("visible");void n.offsetWidth;n.classList.add("visible");clearTimeout(msgTimer);msgTimer=setTimeout(()=>n.classList.remove("visible"),duration)}
 function cinematicImpact(power=1){if(!hud)return;hud.style.setProperty("--impact-power",String(Math.max(.35,Math.min(1.4,power))));hud.classList.remove("slice-impact");void hud.offsetWidth;hud.classList.add("slice-impact");clearTimeout(impactTimer);impactTimer=setTimeout(()=>hud.classList.remove("slice-impact"),260)}
 function overlay(kicker,title,text,resume){hud.querySelector("#ffDialogKicker").textContent=kicker;hud.querySelector("#ffDialogTitle").textContent=title;hud.querySelector("#ffDialogText").textContent=text;hud.querySelector("#ffResume").hidden=!resume;hud.querySelector("#ffOverlay").hidden=false}
 function hideOverlay(){hud.querySelector("#ffOverlay").hidden=true}
 function clearTrail(){trail.length=0;lastPointer=null;lastPointerAt=0;bladeGeometryDirty=true;blade.visible=false;blade.geometry.dispose();blade.geometry=new THREE.BufferGeometry()}
 function clearAll(){hud.classList.remove("bomb-finale","game-over-reveal","anime-impact","anime-whiteout","anime-aftermath");fruits.forEach(f=>scene.remove(f.mesh));animatedSlices.forEach(a=>scene.remove(a.mesh));animatedSlices.length=0;effectInstances.forEach(e=>scene.remove(e.root));effectInstances.length=0;parts.forEach(p=>scene.remove(p.mesh));particles.forEach(p=>scene.remove(p.mesh));fruits.length=0;parts.length=0;particles.length=0;waveHits.clear();waveQueue.length=0;waveSpawnClock=0;waveActive=false;waveIntermission=0;clearTrail()}
 function start(){playBackgroundMusic();clearAll();score=0;combo=0;bestCombo=0;sliced=0;elapsed=0;lastSlice=0;wave=0;waveIntermission=0;state="playing";document.body.classList.add("is-playing");document.body.classList.remove("game-overlay-active");document.body.dataset.playMode="true";hideOverlay();updateHud(true);spawnWave();message("SLICE FRUIT · AVOID THE BOMBS",1600)}
 function pause(){if(state!=="playing")return;stopBackgroundMusic();state="paused";document.body.classList.add("game-overlay-active");document.body.dataset.playMode="false";clearTrail();overlay("CLASSIC MODE · DOJO","PAUSED","Your run is on hold. Resume when you're ready.",true)}
 function resume(){if(state!=="paused")return;playBackgroundMusic();state="playing";document.body.classList.remove("game-overlay-active");document.body.dataset.playMode="true";clearTrail();hideOverlay()}
 function returnToMenu(){playBackgroundMusic();state="menu";document.body.classList.remove("is-playing","game-overlay-active");document.body.dataset.playMode="false";hideOverlay();clearAll();updateHud(true)}
 function endGame(reason){if(state!=="playing")return;stopBackgroundMusic();waveQueue.length=0;waveActive=false;cinematicImpact(1.35);state="gameover";hud.classList.remove("bomb-finale");hud.classList.add("game-over-reveal");document.body.classList.add("game-overlay-active");document.body.dataset.playMode="false";clearTrail();if(score>best){best=score;try{localStorage.setItem("ff-classic-best",String(best))}catch(_){}}
  updateHud(true);submitGameScore("hand-ninja",score,{best_combo:bestCombo,fruits_sliced:sliced,survival_ms:Math.round(elapsed*1000)}).catch(()=>{});overlay("RUN COMPLETE · "+timeText(),"GAME OVER",reason+" Final score: "+score+" · Fruits sliced: "+sliced+" · Best combo: "+bestCombo+".",false)}
 function spawnWave(){
  if(state!=="playing"||waveActive)return;
  const waveId=++wave,diff=Math.min(1,elapsed/65);
  const count=8+Math.floor(Math.random()*4)+Math.floor(diff*3);
  const bombChance=.62+diff*.30,bombCount=Math.random()<bombChance?1+(count>=8&&Math.random()<(.28+diff*.42)?1:0)+(count>=10&&diff>.55&&Math.random()<.22?1:0):0;
  const bombSlots=new Set();
  while(bombSlots.size<bombCount)bombSlots.add(Math.floor(Math.random()*count));
  const gold=bombCount===0&&Math.random()<.025,width=2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*Math.max(6,camera.position.z-.25)*camera.aspect;
  waveQueue.length=0;waveSpawnClock=0;waveActive=true;
  let at=0;
  for(let i=0;i<count;i++){
   at+=i===0?0:.045+Math.random()*.065;
   waveQueue.push({at,x:(Math.random()-.5)*width*1.35,bomb:bombSlots.has(i),golden:gold&&i===Math.floor(count/2),waveId});
  }
  for(const k of waveHits.keys())if(k<wave-8)waveHits.delete(k);
  message("WAVE "+String(wave).padStart(2,"0"),900);
 }
 function createFruit(x,waveId,golden=false){
  const type=golden?{name:"GOLDEN FRUIT",color:0xffd34e,leaf:0x8b9b42,radius:.5,points:100}:fruitTypes[Math.floor(Math.random()*fruitTypes.length)],r=type.radius*(.91+Math.random()*.18);
  let mesh,modelName=null;
  if(!golden&&modelPackReady){
   const names={APPLE:"apple",ORANGE:"orange",KIWI:"mango",PLUM:"green_apple",WATERMELON:"watermelon",STRAWBERRY:"strawberry"};
   modelName=names[type.name]||"apple";
   if(type.name==="APPLE"&&Math.random()<.42)modelName="green_apple";
   if(type.name==="ORANGE"&&Math.random()<.12)modelName="pineapple";
   if(type.name==="KIWI"&&Math.random()<.38)modelName="banana";
   mesh=modelTemplates.get(modelName).clone(true);
   const bounds=new THREE.Box3().setFromObject(mesh),size=bounds.getSize(new THREE.Vector3()),max=Math.max(size.x,size.y,size.z)||1;
   mesh.scale.setScalar((r*2.05)/max);
   mesh.userData.fruitName=type.name;
  }else{
   const surface=golden?{}:getFruitSurface(type);const mat=new THREE.MeshPhysicalMaterial({color:0xffffff,map:golden?null:getFruitTexture(type),...surface,roughness:type.name==="PLUM"?.42:type.name==="KIWI"?.78:type.name==="ORANGE"?.58:type.name==="WATERMELON"?.46:.3,metalness:0,clearcoat:type.name==="KIWI"?.04:type.name==="PLUM"?.16:.34,clearcoatRoughness:.3,emissive:golden?0x9a6500:0,emissiveIntensity:golden?.3:0});
   mesh=new THREE.Mesh(getFruitGeometry(type,r),mat);mesh.userData.fruitName=type.name;
   const stem=new THREE.Mesh(new THREE.CylinderGeometry(.022,.034,.16,12),new THREE.MeshStandardMaterial({color:0x60402b,roughness:.88}));stem.position.y=r*.9;mesh.add(stem);
   const leaf=new THREE.Mesh(new THREE.SphereGeometry(.12,20,14),new THREE.MeshStandardMaterial({color:type.leaf,roughness:.82,side:THREE.DoubleSide}));leaf.scale.set(1.4,.22,.7);leaf.position.set(.12,r*.94,0);leaf.rotation.z=-.45;mesh.add(leaf);
  }
  mesh.position.set(x,-5.35,.25);mesh.rotation.set(Math.random()*Math.PI,Math.random()*Math.PI,Math.random()*Math.PI);
  if(golden){const ring=new THREE.Mesh(new THREE.TorusGeometry(r*1.18,.025,8,36),new THREE.MeshBasicMaterial({color:0xffd34e,transparent:true,opacity:.8,blending:THREE.AdditiveBlending}));ring.rotation.x=Math.PI/2;mesh.add(ring)}
  scene.add(mesh);
  let mixer=null;
  if(modelName){const clips=modelClips.get(modelName)||[],idle=clips.find(c=>c.name==="IDLE_SPIN");if(idle){mixer=new THREE.AnimationMixer(mesh);mixer.clipAction(idle).play()}}
  fruits.push({mesh,type:golden?"golden":"fruit",modelName,mixer,radius:r,points:type.points,waveId,velocity:new THREE.Vector3((Math.random()-.5)*3.1,14.4+Math.random()*3.2+Math.min(7.5,elapsed*.038),(Math.random()-.5)*.2),angularVelocity:new THREE.Vector3((Math.random()-.5)*5,(Math.random()-.5)*5,(Math.random()-.5)*5)});
 }
 function createBomb(x,waveId){
  if(modelPackReady&&modelTemplates.has("bomb")){
   const group=modelTemplates.get("bomb").clone(true),bounds=new THREE.Box3().setFromObject(group),size=bounds.getSize(new THREE.Vector3()),max=Math.max(size.x,size.y,size.z)||1;
   group.scale.setScalar(1.1/max);
   group.position.set(x,-5.35,.3);group.rotation.set(Math.random(),Math.random(),Math.random());scene.add(group);
   const clips=modelClips.get("bomb")||[],idle=clips.find(c=>c.name==="BOMB_IDLE")||clips.find(c=>c.name==="BOMB_SPIN");
   const mixer=new THREE.AnimationMixer(group);if(idle)mixer.clipAction(idle).play();
   fruits.push({mesh:group,type:"bomb",radius:.55,waveId,mixer,velocity:new THREE.Vector3((Math.random()-.5)*2.8,14.2+Math.random()*3+Math.min(7,elapsed*.034),0),angularVelocity:new THREE.Vector3((Math.random()-.5)*3.8,(Math.random()-.5)*3.8,(Math.random()-.5)*3.8)});
   return;
  }
  // A fictional, non-functional arcade hazard with worn cast-metal styling.
  const group=new THREE.Group(),bodyGeo=new THREE.SphereGeometry(.48,64,48);
  const shellCanvas=document.createElement("canvas");shellCanvas.width=512;shellCanvas.height=256;
  const shellCtx=shellCanvas.getContext("2d"),shellGrad=shellCtx.createLinearGradient(0,0,0,256);
  shellGrad.addColorStop(0,"#55535a");shellGrad.addColorStop(.24,"#292a30");shellGrad.addColorStop(.58,"#17191f");shellGrad.addColorStop(1,"#454047");
  shellCtx.fillStyle=shellGrad;shellCtx.fillRect(0,0,512,256);
  for(let i=0;i<7200;i++){const px=Math.random()*512,py=Math.random()*256,v=70+Math.random()*100;shellCtx.fillStyle="rgba("+v+","+Math.max(45,v-12)+","+Math.max(38,v-20)+","+(.035+Math.random()*.12)+")";shellCtx.beginPath();shellCtx.arc(px,py,.25+Math.random()*1.35,0,Math.PI*2);shellCtx.fill()}
  for(let i=0;i<90;i++){const px=Math.random()*512,py=Math.random()*256;shellCtx.strokeStyle=i%2?"rgba(205,190,164,.12)":"rgba(0,0,0,.2)";shellCtx.lineWidth=.5+Math.random()*1.1;shellCtx.beginPath();shellCtx.moveTo(px,py);shellCtx.lineTo(px+4+Math.random()*16,py-2+Math.random()*4);shellCtx.stroke()}
  const shellMap=new THREE.CanvasTexture(shellCanvas);shellMap.colorSpace=THREE.SRGBColorSpace;shellMap.anisotropy=8;
  const shellBump=new THREE.CanvasTexture(shellCanvas);shellBump.colorSpace=THREE.NoColorSpace;shellBump.anisotropy=8;
  const shellMat=new THREE.MeshPhysicalMaterial({map:shellMap,bumpMap:shellBump,bumpScale:.018,color:0xffffff,roughness:.48,metalness:.68,clearcoat:.32,clearcoatRoughness:.36});
  const body=new THREE.Mesh(bodyGeo,shellMat);
  const outline=new THREE.Mesh(bodyGeo,new THREE.MeshBasicMaterial({color:0x08090d,side:THREE.BackSide}));outline.scale.setScalar(1.055);outline.renderOrder=-1;group.add(outline,body);
  const bronze=new THREE.MeshPhysicalMaterial({color:0x9a7650,roughness:.38,metalness:.78,clearcoat:.24});
  const darkBronze=new THREE.MeshStandardMaterial({color:0x342d2b,roughness:.62,metalness:.48});
  const equator=new THREE.Mesh(new THREE.TorusGeometry(.477,.025,12,72),bronze);equator.rotation.x=Math.PI/2;group.add(equator);
  const collar=new THREE.Mesh(new THREE.CylinderGeometry(.145,.19,.13,32),darkBronze);collar.position.y=.435;group.add(collar);
  const collarLip=new THREE.Mesh(new THREE.TorusGeometry(.15,.018,10,36),bronze);collarLip.position.y=.49;group.add(collarLip);
  const cap=new THREE.Mesh(new THREE.SphereGeometry(.145,32,20),new THREE.MeshPhysicalMaterial({color:0x98734e,roughness:.34,metalness:.72}));cap.scale.set(1,.5,1);cap.position.y=.52;group.add(cap);
  // Small decorative studs make the casing read as a crafted game prop.
  for(let i=0;i<12;i++){const a=i*Math.PI/6,stud=new THREE.Mesh(new THREE.SphereGeometry(.018,10,8),bronze);stud.position.set(Math.cos(a)*.477,.0,Math.sin(a)*.477);group.add(stud)}
  const warningBand=new THREE.Mesh(new THREE.TorusGeometry(.492,.035,14,72),new THREE.MeshPhysicalMaterial({color:0xb94b32,roughness:.42,metalness:.24,clearcoat:.5,emissive:0x3a0904,emissiveIntensity:.28}));warningBand.rotation.x=Math.PI/2;group.add(warningBand);
  const glow=new THREE.Mesh(new THREE.SphereGeometry(.065,24,18),new THREE.MeshBasicMaterial({color:0xffb34e}));glow.position.set(.11,.69,0);group.add(glow);
  const halo=new THREE.Mesh(new THREE.SphereGeometry(.115,20,16),new THREE.MeshBasicMaterial({color:0xff7a32,transparent:true,opacity:.22,depthWrite:false}));halo.position.copy(glow.position);group.add(halo);
  const fuseFlame=new THREE.Mesh(new THREE.SphereGeometry(.052,16,12),new THREE.MeshBasicMaterial({color:0xffe6a0,transparent:true,opacity:.96,blending:THREE.AdditiveBlending,depthWrite:false}));
  fuseFlame.position.set(.11,.76,0);fuseFlame.scale.set(.72,1.55,.72);group.add(fuseFlame);
  const fuseHalo=new THREE.Mesh(new THREE.SphereGeometry(.12,16,12),new THREE.MeshBasicMaterial({color:0xff7a25,transparent:true,opacity:.3,blending:THREE.AdditiveBlending,depthWrite:false}));
  fuseHalo.position.copy(fuseFlame.position);group.add(fuseHalo);
  group.position.set(x,-5.35,.3);group.rotation.set(Math.random(),Math.random(),Math.random());scene.add(group);fruits.push({mesh:group,type:"bomb",radius:.55,waveId,velocity:new THREE.Vector3((Math.random()-.5)*2.8,14.2+Math.random()*3+Math.min(7,elapsed*.034),0),angularVelocity:new THREE.Vector3((Math.random()-.5)*3.8,(Math.random()-.5)*3.8,(Math.random()-.5)*3.8),fuseClock:0,fuseFlame,fuseHalo});
 }
 function spawnModelEffect(name,position,clipName,scale=1.1){
  const template=modelTemplates.get(name);if(!template)return;
  const root=template.clone(true),bounds=new THREE.Box3().setFromObject(root),size=bounds.getSize(new THREE.Vector3()),max=Math.max(size.x,size.y,size.z)||1;
  root.scale.setScalar(scale/max);root.position.copy(position);scene.add(root);
  const clips=modelClips.get(name)||[],clip=clips.find(c=>c.name===clipName)||clips[0];
  const mixer=new THREE.AnimationMixer(root);let life=1;
  if(clip){const action=mixer.clipAction(clip);action.setLoop(THREE.LoopOnce,1);action.clampWhenFinished=true;action.play();life=Math.max(.25,clip.duration)}
  effectInstances.push({root,mixer,life});
 }
 function screenToWorld(x,y){ndc.set(x/innerWidth*2-1,-y/innerHeight*2+1);ray.setFromCamera(ndc,camera);return ray.ray.intersectPlane(plane,hitPoint)?hitPoint.clone():null}
 function setPointer(x,y,t=now()){if(state!=="playing")return;const p=screenToWorld(x,y);if(!p)return;
  if(!lastPointer){lastPointer=p.clone();lastPointerAt=t;return}
  const from=lastPointer.clone(),distance=Math.hypot(p.x-from.x,p.y-from.y);
  const worldPerPixel=(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*Math.max(6,camera.position.z-.25))/innerHeight;
  // Ignore sub-pixel landmark jitter; retain real movement as one clean sample.
  const movementGate=Math.max(.00065,worldPerPixel*.42);
  if(distance<movementGate)return;
  // Store measured fingertip samples only. The render path is smoothed as one
  // continuous curve below; pre-interpolating straight segments made corners
  // look like little geometric facets.
  // Light temporal filtering removes isolated landmark spikes without
  // making the blade noticeably lag behind the fingertip.
  const alpha=distance>worldPerPixel*5?.97:.93;
  const tracked=from.clone().lerp(p,alpha);
  trail.push({point:tracked.clone(),time:t});bladeGeometryDirty=true;
  if(trail.length>64){trail.shift();bladeGeometryDirty=true;}
  cutAlong(from,tracked);
  lastPointer=tracked.clone();lastPointerAt=t;
 }
 function segDist(px,py,ax,ay,bx,by){const dx=bx-ax,dy=by-ay,l=dx*dx+dy*dy,t=l?Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/l)):0;return Math.hypot(px-ax-t*dx,py-ay-t*dy)}
 function sliceFruit(i){
  const f=fruits.splice(i,1)[0],p=f.mesh.position.clone();
  if(f.type==="bomb"){spawnModelEffect("blast-effects",p,"BLAST_FLASH",1.9);scene.remove(f.mesh);endGame("BOMB HIT · THE RUN ENDS.");return}
  // Play the authored GLB slice animation so the supplied separated halves are used.
  const fruitData=fruitTypes.find(t=>t.name===f.mesh.userData.fruitName);
  const color=f.type==="golden"?0xffd34e:(fruitData?.color??0xff9a42);
  if(f.modelName&&f.mixer){
   const clips=modelClips.get(f.modelName)||[],slice=clips.find(c=>c.name==="SLICE")||clips.find(c=>c.name==="SLICE_LEFT");
   if(slice){f.mixer.stopAllAction();const action=f.mixer.clipAction(slice);action.setLoop(THREE.LoopOnce,1);action.clampWhenFinished=true;action.play();animatedSlices.push({mesh:f.mesh,mixer:f.mixer,life:Math.max(.7,slice.duration+.12)});}
   else scene.remove(f.mesh);
  }else{scene.remove(f.mesh);if(f.type!=="golden")splitFruit(f,p)}
  if(f.type!=="golden")spawnModelEffect("spark-effects",p,"SPARK_BURST",.9);\n  scoreFruit(f);burst(p,color,f.type==="golden"?42:28);juiceSplash(p,color);cinematicImpact(f.type==="golden"?1.25:.7);slurp();
 }
 function cutAlong(a,b){if(state!=="playing")return;for(let i=fruits.length-1;i>=0;i--){if(segDist(fruits[i].mesh.position.x,fruits[i].mesh.position.y,a.x,a.y,b.x,b.y)<=fruits[i].radius*.92)sliceFruit(i);if(state!=="playing")return}}
 function cutWithRemainingTrail(){
  if(state!=="playing"||trail.length<2)return;
  for(let i=fruits.length-1;i>=0;i--){const p=fruits[i].mesh.position;let touched=false;
   for(let j=1;j<trail.length;j++){const a=trail[j-1].point,b=trail[j].point;if(segDist(p.x,p.y,a.x,a.y,b.x,b.y)<=fruits[i].radius*1.04){touched=true;break}}
   if(touched)sliceFruit(i);if(state!=="playing")return;
  }
 }
 function scoreFruit(f){const t=now();combo=t-lastSlice<=1500?combo+1:1;lastSlice=t;bestCombo=Math.max(bestCombo,combo);score+=f.points*mult();const n=(waveHits.get(f.waveId)||0)+1;waveHits.set(f.waveId,n);
  if(n>=2){const bonus=[0,0,10,20,40,60][Math.min(5,n)]||60;score+=bonus;cinematicImpact(Math.min(1.35,.72+n*.12));message(n>=5?"PERFECT WAVE  +"+bonus:"WAVE COMBO  +"+bonus,760)}
  else if(f.type==="golden")message("GOLDEN FRUIT  +100",1000);else if(combo>=2)message("COMBO ×"+mult(),650);updateHud(true)}
 function createFruitHalfGeometry(type,r,side){
  const profile=fruitProfile(type.name),segments=40,positions=[],uvs=[],indices=[],start=side===0?0:Math.PI,end=side===0?Math.PI:Math.PI*2;
  for(let j=0;j<=segments;j++){const a=start+(end-start)*j/segments,ca=Math.cos(a),sa=Math.sin(a);
   for(let k=0;k<profile.length;k++){const [rad,y]=profile[k];positions.push(ca*rad*r*1.9,y*r,sa*rad*r*1.75);uvs.push(j/segments,k/(profile.length-1));
    if(j<segments&&k<profile.length-1){const q=j*profile.length+k,n=q+profile.length;indices.push(q,n,q+1,n,n+1,q+1)}
   }
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));geo.setAttribute("uv",new THREE.Float32BufferAttribute(uvs,2));geo.setIndex(indices);geo.computeVertexNormals();return geo;
 }
 function createCutFace(type,r){
  const profile=fruitProfile(type.name),shape=new THREE.Shape();
  profile.forEach(([rad,y],i)=>{const x=rad*r*1.9,yy=y*r;if(i===0)shape.moveTo(x,yy);else shape.lineTo(x,yy)});shape.closePath();return new THREE.ShapeGeometry(shape,32);
 }
 function splitFruit(f,p){
  const type=fruitTypes.find(t=>t.name===f.mesh.userData.fruitName)||fruitTypes[0],r=f.radius;
  const flesh={APPLE:0xf6c6a0,ORANGE:0xffd28a,KIWI:0xc6d96c,PLUM:0xf0b5cf,WATERMELON:0xff8e9b,STRAWBERRY:0xffb1a5};
  // Keep the original fruit texture and its colour maps on both halves.
  // DoubleSide plus a small fruit-coloured emissive term prevents dark faces
  // when a half rotates and its cut surface faces away from the dojo lights.
  const original=f.mesh.material;
  const surface=new THREE.MeshPhysicalMaterial({
   color:0xffffff,
   map:original.map||null,
   bumpMap:original.bumpMap||null,
   roughnessMap:original.roughnessMap||null,
   roughness:original.roughness??.42,metalness:0,clearcoat:original.clearcoat??.2,clearcoatRoughness:original.clearcoatRoughness??.3,
   emissive:new THREE.Color(type.color).multiplyScalar(.12),
   emissiveIntensity:.42,side:THREE.DoubleSide
  });
  const cutMat=new THREE.MeshPhysicalMaterial({
   color:f.type==="golden"?0xffe6a0:(flesh[type.name]||0xf6c6a0),
   roughness:.52,clearcoat:.12,side:THREE.DoubleSide,
   emissive:f.type==="golden"?0x5b3600:0x241008,emissiveIntensity:.12
  });
  const capGeo=createCutFace(type,r);
  for(let side=0;side<2;side++){
   const shell=createFruitHalfGeometry(type,r,side);
   shell.computeVertexNormals();
   const mesh=new THREE.Mesh(shell,surface.clone());
   // Do not reuse a back-face silhouette over the open split shell: it can
   // occlude the textured half and make the sliced fruit appear black.
   const cap=new THREE.Mesh(capGeo,cutMat.clone());
   cap.position.z=side===0?.006:-.006;
   if(side===1)cap.rotation.y=Math.PI;
   mesh.add(cap);
   mesh.position.copy(p);mesh.rotation.copy(f.mesh.rotation);
   mesh.position.x+=(side===0?-.09:.09);
   scene.add(mesh);
   parts.push({mesh,velocity:new THREE.Vector3((side===0?-1:1)*(2+Math.random()*1.1),1.8+Math.random()*1.2,(side===0?1:-1)*(.7+Math.random()*.4)),spin:(side===0?-1:1)*(3+Math.random()*3),life:.92,max:.92});
  }
 }
 function juiceSplash(p,color){
  const makeDropMaterial=()=>new THREE.MeshPhysicalMaterial({
   color,roughness:.12,metalness:0,clearcoat:1,clearcoatRoughness:.06,
   transparent:true,opacity:.98,depthWrite:false
  });
  const geo=new THREE.SphereGeometry(.052,14,10);
  // Bright, glossy droplets use the real fruit colour and independent opacity.
  // Independent materials prevent one droplet fading every other droplet.
  for(let i=0;i<38;i++){
   const mesh=new THREE.Mesh(geo,makeDropMaterial());mesh.position.copy(p);
   const a=Math.random()*Math.PI*2,v=2.6+Math.random()*5.6;
   const vel=new THREE.Vector3(Math.cos(a)*v,Math.sin(a)*v+1.9,(Math.random()-.5)*2.4);
   const life=.58+Math.random()*.38,stretch=[.82+Math.random()*.45,1.15+Math.random()*1.15,.82+Math.random()*.45];
   mesh.scale.set(...stretch);scene.add(mesh);
   particles.push({mesh,velocity:vel,life,max:life,stretch,gravity:8.2});
  }
  // Heavier elongated beads visibly pour down from the cut.
  for(let i=0;i<14;i++){
   const mesh=new THREE.Mesh(geo,makeDropMaterial());mesh.position.copy(p);
   const vel=new THREE.Vector3((Math.random()-.5)*1.8,.45+Math.random()*1.3,(Math.random()-.5)*1.1);
   const duration=.9+Math.random()*.42,stretch=[.72,2.0+Math.random()*1.3,.72];
   mesh.scale.set(...stretch);scene.add(mesh);
   particles.push({mesh,velocity:vel,life:duration,max:duration,stretch,gravity:9.4});
  }
 }
 function slurp(){const t=now();if(t-lastSound<85)return;lastSound=t;try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;if(!audio)audio=new AC();if(audio.state==="suspended")audio.resume();const c=audio,s=c.currentTime+.005,master=c.createGain();master.gain.setValueAtTime(.0001,s);master.gain.exponentialRampToValueAtTime(.12,s+.025);master.gain.exponentialRampToValueAtTime(.0001,s+.34);master.connect(c.destination);
  const osc=c.createOscillator(),filter=c.createBiquadFilter(),gain=c.createGain();osc.type="sawtooth";osc.frequency.setValueAtTime(460+Math.random()*90,s);osc.frequency.exponentialRampToValueAtTime(105+Math.random()*25,s+.3);filter.type="lowpass";filter.frequency.setValueAtTime(1250,s);filter.frequency.exponentialRampToValueAtTime(360,s+.3);gain.gain.setValueAtTime(.0001,s);gain.gain.exponentialRampToValueAtTime(.34,s+.035);gain.gain.exponentialRampToValueAtTime(.0001,s+.32);osc.connect(filter).connect(gain).connect(master);osc.start(s);osc.stop(s+.35);
  const n=Math.floor(c.sampleRate*.28),buf=c.createBuffer(1,n,c.sampleRate),data=buf.getChannelData(0);for(let i=0;i<n;i++)data[i]=(Math.random()*2-1)*(1-i/n);const src=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();src.buffer=buf;f.type="bandpass";f.frequency.setValueAtTime(780,s);f.frequency.exponentialRampToValueAtTime(230,s+.27);g.gain.setValueAtTime(.0001,s);g.gain.exponentialRampToValueAtTime(.16,s+.025);g.gain.exponentialRampToValueAtTime(.0001,s+.28);src.connect(f).connect(g).connect(master);src.start(s);src.stop(s+.29);master.gain.setValueAtTime(.0001,s+.36)}catch(_){}}
 function burst(p,color,count){const mat=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.92,blending:THREE.AdditiveBlending,depthWrite:false});for(let i=0;i<count;i++){const mesh=new THREE.Mesh(particleGeo,mat);mesh.position.copy(p);const vel=new THREE.Vector3((Math.random()-.5)*7,Math.random()*6,(Math.random()-.5)*2);scene.add(mesh);particles.push({mesh,velocity:vel,life:.45+Math.random()*.4,max:.85})}}
 function taperedSlashGeometry(points,width){
  // A centripetal Catmull-Rom ribbon restores the flexible, flowing curve.
  // It passes through the tracked samples and avoids the large overshoot of
  // uniform splines, while dense sampling removes visible straight facets.
  const clean=points.filter((p,i)=>i===0||p.distanceToSquared(points[i-1])>1e-8);
  if(clean.length<2)return new THREE.BufferGeometry();
  const curve=clean.length>2
   ?new THREE.CatmullRomCurve3(clean,false,"centripetal",.38)
   :new THREE.LineCurve3(clean[0],clean[1]);
  const count=Math.max(64,Math.min(280,clean.length*12));
  const sampled=curve.getPoints(count),positions=[],uvs=[],indices=[];
  for(let i=0;i<sampled.length;i++){
   const p=sampled[i],prev=sampled[Math.max(0,i-1)],next=sampled[Math.min(sampled.length-1,i+1)];
   const dx=next.x-prev.x,dy=next.y-prev.y,len=Math.hypot(dx,dy)||1;
   const nx=-dy/len,ny=dx/len,t=i/(sampled.length-1);
   const envelope=Math.pow(Math.sin(Math.PI*t),.72),half=width*(.025+.975*envelope);
   positions.push(p.x+nx*half,p.y+ny*half,p.z+.012,p.x-nx*half,p.y-ny*half,p.z+.012);
   uvs.push(0,t,1,t);
   if(i<sampled.length-1){const q=i*2,r=q+1,s=q+2,v=q+3;indices.push(q,r,s,r,v,s)}
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute("uv",new THREE.Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);geometry.computeVertexNormals();return geometry;
 }
 function updateBlade(){
  const t=now(),life=touchLayout?330:250;
  let expired=false;
  while(trail.length&&t-trail[0].time>life){trail.shift();expired=true}
  if(expired)bladeGeometryDirty=true;
  const show=trail.length>1;
  blade.visible=show;if(!show)return;
  const age=Math.max(0,t-trail[trail.length-1].time);
  const fade=Math.pow(Math.max(0,1-age/life),touchLayout ? .9 : 1.0);
  if(bladeGeometryDirty){
   const pts=trail.map(x=>x.point),recent=trail.slice(-10);
   let speed=0;
   if(recent.length>1){const a=recent[0].point,b=recent[recent.length-1].point;speed=Math.hypot(b.x-a.x,b.y-a.y)/Math.max(1,recent[recent.length-1].time-recent[0].time)}
   const width=(touchLayout ? .072 : .064)+Math.min(.014,speed*.00022);
   const old=blade.geometry;
   blade.geometry=taperedSlashGeometry(pts,width);
   old.dispose();
   bladeGeometryDirty=false;
  }
  bladeMaterial.uniforms.uOpacity.value=.98*fade;
  bladeMaterial.uniforms.uPulse.value=t*.001;
 }
 function update(dt){
  if(state==="bomb-finale")updateBombFinale(dt);
  if(state==="playing"){
   elapsed+=dt;
   if(waveActive&&waveQueue.length){
    waveSpawnClock+=dt;
    while(waveQueue.length&&waveQueue[0].at<=waveSpawnClock){
     const item=waveQueue.shift();
     if(item.bomb)createBomb(item.x,item.waveId);else createFruit(item.x,item.waveId,item.golden);
    }
   }
   for(let i=fruits.length-1;i>=0;i--){
    const f=fruits[i];if(f.mixer)f.mixer.update(dt);f.velocity.y-=10.6*dt;f.mesh.position.addScaledVector(f.velocity,dt);
    if(f.angularVelocity){f.mesh.rotation.x+=dt*f.angularVelocity.x;f.mesh.rotation.y+=dt*f.angularVelocity.y;f.mesh.rotation.z+=dt*f.angularVelocity.z}
    if(f.type==="bomb"&&f.fuseFlame){
     f.fuseClock=(f.fuseClock||0)+dt;
     f.fuseFlame.material.opacity=.72+Math.random()*.28;
     f.fuseFlame.scale.set(.68+Math.random()*.3,1.15+Math.random()*.8,.68+Math.random()*.3);
     f.fuseHalo.material.opacity=.16+Math.random()*.2;f.fuseHalo.scale.setScalar(.82+Math.random()*.42);
     while(f.fuseClock>=.045){
      f.fuseClock-=.045;
      const origin=new THREE.Vector3();f.fuseFlame.getWorldPosition(origin);
      const spark=new THREE.Mesh(new THREE.SphereGeometry(.018+Math.random()*.018,8,6),new THREE.MeshBasicMaterial({color:Math.random()>.35?0xffdf85:0xff782e,transparent:true,opacity:1,blending:THREE.AdditiveBlending,depthWrite:false}));
      spark.position.copy(origin);spark.position.x+=(Math.random()-.5)*.045;spark.position.y+=(Math.random()-.5)*.035;spark.position.z+=(Math.random()-.5)*.035;
      scene.add(spark);
      particles.push({mesh:spark,velocity:new THREE.Vector3((Math.random()-.5)*1.5,.8+Math.random()*2.2,(Math.random()-.5)*.7),life:.11+Math.random()*.16,max:.27,gravity:1,disposeMaterial:true,stretch:[1,1,1]});
     }
    }
    if(f.mesh.position.y< -7.8&&f.velocity.y<0){fruits.splice(i,1);scene.remove(f.mesh)}
   }
   if(waveActive&&waveQueue.length===0&&!fruits.some(f=>f.waveId===wave)){
    waveActive=false;waveIntermission=.32;message("WAVE CLEAR",520);
   }
   if(!waveActive){
    waveIntermission-=dt;
    if(waveIntermission<=0)spawnWave();
   }
   updateBlade();cutWithRemainingTrail();updateHud();
  }
  for(let i=effectInstances.length-1;i>=0;i--){const e=effectInstances[i];e.mixer.update(dt);e.life-=dt;if(e.life<=0){scene.remove(e.root);effectInstances.splice(i,1)}}\n  for(let i=animatedSlices.length-1;i>=0;i--){const a=animatedSlices[i];a.mixer.update(dt);a.life-=dt;if(a.life<=0){scene.remove(a.mesh);animatedSlices.splice(i,1)}}
  for(let i=parts.length-1;i>=0;i--){const p=parts[i];p.life-=dt;p.velocity.y-=8.2*dt;p.mesh.position.addScaledVector(p.velocity,dt);p.mesh.rotation.x+=dt*p.spin;p.mesh.rotation.z+=dt*p.spin*.6;p.mesh.scale.setScalar(p.expand?1+(1-p.life/p.max)*8:Math.max(.01,p.life/p.max));if(p.life<=0){scene.remove(p.mesh);parts.splice(i,1)}}
  for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.life-=dt;p.velocity.y-=(p.gravity||5.5)*dt;p.mesh.position.addScaledVector(p.velocity,dt);p.mesh.scale.setScalar(Math.max(.01,p.life));if(p.mesh.material)p.mesh.material.opacity=Math.max(0,p.life/(p.max||1));if(p.life<=0){scene.remove(p.mesh);if(p.disposeMaterial){p.mesh.geometry.dispose();p.mesh.material.dispose()}particles.splice(i,1)}else if(p.stretch){const fade=Math.max(.08,p.life/p.max);p.mesh.scale.set(p.stretch[0]*fade,p.stretch[1]*fade,p.stretch[2]*fade)}}
 }
 modelAssetsReady.then(ok=>{if(ok)console.info("[HAND NINJA] Fruit models ready for the next wave.")});\n makeUI();updateHud(true);
 return {start,pause,resume,returnToMenu,update,setPointer,isPlaying:()=>state==="playing",isSessionActive:()=>["playing","paused","gameover"].includes(state),get state(){return state},get score(){return score}};
}