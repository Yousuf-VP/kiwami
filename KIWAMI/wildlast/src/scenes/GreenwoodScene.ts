import Phaser from "phaser";
type Item = "wood"|"stone"|"fiber"|"berries"|"water"|"axe"|"pickaxe"|"wall"|"campfire"|"chest"|"bed";
type NodeKind = "tree"|"rock"|"bush";
type Node = { sprite: Phaser.GameObjects.Container; kind: NodeKind; amount: number; active: boolean };
type Zombie = { sprite: Phaser.GameObjects.Container; speed: number; attackAt: number };
type Structure = { sprite: Phaser.GameObjects.Container; kind: "wall"|"campfire"|"chest"|"bed"; x: number; y: number };
const LABEL: Record<Item,string> = {wood:"Wood",stone:"Stone",fiber:"Fiber",berries:"Berries",water:"Clean water",axe:"Stone axe",pickaxe:"Stone pickaxe",wall:"Wood wall",campfire:"Campfire",chest:"Storage chest",bed:"Bedroll"};
export class GreenwoodScene extends Phaser.Scene {
 private readonly worldW=3600; private readonly worldH=2800;
 private player!:Phaser.GameObjects.Container; private keys!:Record<string,Phaser.Input.Keyboard.Key>;
 private nodes:Node[]=[]; private zombies:Zombie[]=[]; private structures:Structure[]=[];
 private inventory:Record<Item,number>={wood:0,stone:0,fiber:0,berries:0,water:0,axe:0,pickaxe:0,wall:0,campfire:0,chest:0,bed:0};
 private hp=100; private hunger=100; private thirst=100; private stamina=100; private day=1; private clock=0; private dayLength=210000; private night=false;
 private hud!:Phaser.GameObjects.Text; private notice!:Phaser.GameObjects.Text; private panel!:Phaser.GameObjects.Text; private panelOpen=false;
 private buildMode=false; private selectedBuild:"wall"|"campfire"|"chest"|"bed"="wall"; private nightOverlay!:Phaser.GameObjects.Rectangle; private nightLabel!:Phaser.GameObjects.Text; private dayText!:Phaser.GameObjects.Text;
 private seed="WILDLAST"; private rng=1; private movePointer:{id:number;x:number;y:number}|null=null; private moveVector={x:0,y:0}; private lastSave=0; private zombieTimer=0;
 constructor(){super("Greenwood");}
 init(data:{seed?:string}={}):void{this.seed=data.seed||"WILDLAST";this.rng=this.hash(this.seed);}
 preload():void{
  this.load.json("wildlast-pack-manifest","./assets/pack/manifest.json");
  this.load.once("filecomplete-json-wildlast-pack-manifest",()=>{
   const paths=this.cache.json.get("wildlast-pack-manifest") as string[];
   const choose=(pattern:RegExp)=>paths.find(p=>pattern.test(p)&&/\.(png|webp|jpe?g)$/i.test(p));
   const candidates:[string,RegExp][]=[["tree",/(tree|oak|pine|forest)/i],["rock",/(rock|stone|boulder)/i],["bush",/(bush|berry|plant|shrub)/i],["survivor",/(player|character|survivor|adventurer)/i],["zombie",/(zombie|undead|monster)/i]];
   for(const [key,pattern] of candidates){const path=choose(pattern);if(path)this.load.image(key,"./assets/pack/"+path);}
  });
 }
 create():void{
  this.physics.world.setBounds(0,0,this.worldW,this.worldH);this.createTextures();this.createTerrain();this.createPlayer();this.createNodes();this.createHud();this.createControls();this.createWorldProps();
  this.cameras.main.startFollow(this.player,true,.08,.08);this.cameras.main.setBounds(0,0,this.worldW,this.worldH);this.loadSave();
  window.addEventListener("wildlast:interact",this.onExternalInteract);
  window.addEventListener("wildlast:start",this.onWorldStart);
  this.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>{this.input.off("pointerdown",this.pointerDown,this);this.input.off("pointermove",this.pointerMove,this);this.input.off("pointerup",this.pointerUp,this);window.removeEventListener("wildlast:interact",this.onExternalInteract);window.removeEventListener("wildlast:start",this.onWorldStart);});
  this.showNotice("Gather supplies. Build shelter before the first night.");
 }
 update(_time:number,delta:number):void{
  const dt=Math.min(delta,50),k=this.keys;let x=Number(k.D.isDown||k.RIGHT.isDown)-Number(k.A.isDown||k.LEFT.isDown),y=Number(k.S.isDown||k.DOWN.isDown)-Number(k.W.isDown||k.UP.isDown);
  x+=this.moveVector.x;y+=this.moveVector.y;const len=Math.hypot(x,y);if(len>1){x/=len;y/=len;}
  const sprint=k.SHIFT.isDown&&this.stamina>1,speed=sprint?245:175;this.player.x=Phaser.Math.Clamp(this.player.x+x*speed*dt/1000,28,this.worldW-28);this.player.y=Phaser.Math.Clamp(this.player.y+y*speed*dt/1000,28,this.worldH-28);this.player.setDepth(this.player.y+40);
  this.stamina=sprint&& (x||y)?Math.max(0,this.stamina-dt*.018):Math.min(100,this.stamina+dt*.012);
  this.clock+=dt;this.hunger=Math.max(0,this.hunger-dt*.0018);this.thirst=Math.max(0,this.thirst-dt*.0026);if(this.hunger<=0||this.thirst<=0)this.hp=Math.max(0,this.hp-dt*.004);
  const phase=this.clock%this.dayLength,isNight=phase>this.dayLength*.66;if(isNight!==this.night)this.setNight(isNight);if(phase<dt&&this.clock>dt){this.day++;this.showNotice("Dawn breaks. You survived another night.");}
  const p=phase/this.dayLength;this.nightOverlay.setAlpha(isNight?.28+Math.sin(this.time.now/900)*.025:p>.55?(p-.55)*.6:0);
  this.dayText.setText(`DAY ${String(this.day).padStart(2,"0")} · ${isNight?"NIGHT":p<.25?"MORNING":p<.5?"AFTERNOON":"DUSK"}`);
  this.updateZombies(dt);this.updateHud();if(this.time.now-this.lastSave>12000)this.saveGame();if(this.hp<=0)this.gameOver();
 }
 private onExternalInteract=():void=>{if(this.buildMode)this.placeBuild();else this.interact();};
 private onWorldStart=(event:Event):void=>{const seed=(event as CustomEvent<{seed:string}>).detail?.seed||"WILDLAST";localStorage.removeItem("kiwami-wildlast-save");this.scene.restart({seed});};
 private hash(v:string):number{let h=2166136261;for(let i=0;i<v.length;i++){h^=v.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0||1;}
 private rand():number{let t=this.rng+=0x6D2B79F5;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;}
 private createTextures():void{
  if(!this.textures.exists("survivor")){const g=this.make.graphics({x:0,y:0});g.fillStyle(0x1c2d22).fillEllipse(18,31,34,10);g.fillStyle(0x473b2b).fillRect(12,18,12,15);g.fillStyle(0x526d48).fillRoundedRect(7,10,23,23,5);g.fillStyle(0x829567).fillRect(12,13,11,12);g.fillStyle(0xd3a77b).fillCircle(18,8,8);g.fillStyle(0x49372b).fillRect(10,1,17,6);g.generateTexture("survivor",36,38);g.destroy();}
  if(!this.textures.exists("zombie")){const z=this.make.graphics({x:0,y:0});z.fillStyle(0x17251d,.45).fillEllipse(18,33,34,9);z.fillStyle(0x526c4a).fillRoundedRect(7,9,23,25,7);z.fillStyle(0x8d9a70).fillCircle(18,8,9);z.fillStyle(0x342f28).fillRect(10,2,5,3).fillRect(21,2,5,3);z.fillStyle(0xd6b978).fillRect(12,8,3,2).fillRect(21,8,3,2);z.generateTexture("zombie",36,38);z.destroy();}
  if(!this.textures.exists("tree")){const t=this.make.graphics({x:0,y:0});t.fillStyle(0x533b2a).fillRect(16,22,12,24);t.fillStyle(0x254833).fillEllipse(22,17,50,42);t.fillStyle(0x3c6941).fillEllipse(11,21,28,26).fillEllipse(34,21,29,27);t.fillStyle(0x78945a).fillEllipse(20,9,19,12);t.generateTexture("tree",52,50);t.destroy();}
  if(!this.textures.exists("rock")){const r=this.make.graphics({x:0,y:0});r.fillStyle(0x59635b).fillPoints([{x:2,y:25},{x:9,y:6},{x:26,y:2},{x:38,y:17},{x:32,y:31},{x:9,y:34}],true);r.fillStyle(0x929b8a).fillTriangle(8,18,17,5,22,20);r.generateTexture("rock",40,36);r.destroy();}
  if(!this.textures.exists("bush")){const b=this.make.graphics({x:0,y:0});b.fillStyle(0x365d39).fillCircle(15,16,14).fillCircle(29,15,13);b.fillStyle(0x9c3e52).fillCircle(12,11,4).fillCircle(26,9,4).fillCircle(24,22,4);b.generateTexture("bush",44,34);b.destroy();}
 }
 private createTerrain():void{
  const bg=this.add.graphics().setDepth(-100);bg.fillStyle(0x526d46).fillRect(0,0,this.worldW,this.worldH);
  for(let i=0;i<1800;i++){const x=this.rand()*this.worldW,y=this.rand()*this.worldH;bg.fillStyle(this.rand()>.5?0x668052:0x405d3d,.22).fillRect(x,y,2+this.rand()*4,2+this.rand()*4);}
  bg.fillStyle(0x477d87,.9).fillEllipse(2700,1900,780,330);bg.fillStyle(0x75a7a0,.55).fillEllipse(2700,1900,650,220);bg.fillStyle(0x5c7747).fillEllipse(1720,1350,780,590);bg.fillStyle(0x6c8851,.9).fillEllipse(1720,1350,610,430);
  bg.lineStyle(18,0x927d58,.35);bg.beginPath();bg.moveTo(200,2300);bg.lineTo(780,2100);bg.lineTo(1100,1680);bg.lineTo(1600,1500);bg.strokePath();
 }
 private createPlayer():void{
  this.player=this.add.container(1740,1350,[this.add.image(0,0,"survivor")]).setDepth(1390);this.keys={};const kb=this.input.keyboard!;
  ["W","A","S","D","UP","DOWN","LEFT","RIGHT","SHIFT","E","I","C","B","F","R","ESC","ONE","TWO","THREE","FOUR","FIVE","SIX"].forEach(k=>this.keys[k]=kb.addKey(k));
  kb.on("keydown-E",()=>this.interact());kb.on("keydown-I",()=>this.togglePanel("inventory"));kb.on("keydown-C",()=>this.togglePanel("craft"));kb.on("keydown-B",()=>this.toggleBuild());kb.on("keydown-F",()=>this.eat());kb.on("keydown-R",()=>this.drink());kb.on("keydown-ESC",()=>{this.panelOpen=false;this.panel.setVisible(false);this.buildMode=false;});
  ["ONE","TWO","THREE","FOUR"].forEach((key,i)=>kb.on("keydown-"+key,()=>{this.selectedBuild=(["wall","campfire","chest","bed"] as const)[i];if(this.buildMode)this.showNotice("Selected "+LABEL[this.selectedBuild]+". Tap to place.");}));
  [1,2,3,4,5,6].forEach(n=>kb.on("keydown-"+["ONE","TWO","THREE","FOUR","FIVE","SIX"][n-1],()=>{if(this.panelOpen)this.craftByIndex(n-1);}));
 }
 private createNodes():void{
  const types:NodeKind[]=["tree","rock","bush"];for(let i=0;i<180;i++){let x=120+this.rand()*(this.worldW-240),y=120+this.rand()*(this.worldH-240);if(Phaser.Math.Distance.Between(x,y,1740,1350)<180){x+=300;y+=250;}const kind=types[Math.floor(this.rand()*3)],sprite=this.add.container(x,y,[this.add.image(0,0,kind)]).setDepth(y+30);this.nodes.push({sprite,kind,amount:kind==="tree"?3:2,active:true});}
  this.addResourceAt(1600,1250,"tree");this.addResourceAt(1880,1450,"rock");this.addResourceAt(1580,1530,"bush");this.addResourceAt(1920,1190,"tree");
 }
 private addResourceAt(x:number,y:number,kind:NodeKind):void{const sprite=this.add.container(x,y,[this.add.image(0,0,kind)]).setDepth(y+30);this.nodes.push({sprite,kind,amount:3,active:true});}
 private createWorldProps():void{for(let i=0;i<45;i++){const x=this.rand()*this.worldW,y=this.rand()*this.worldH;if(Phaser.Math.Distance.Between(x,y,2700,1900)<330)continue;const f=this.add.circle(x,y,2+this.rand()*2,this.rand()>.5?0xe1c77b:0xd9a5a0,.65).setDepth(y);this.tweens.add({targets:f,alpha:.25,duration:1400+this.rand()*800,yoyo:true,repeat:-1});}}
 private createHud():void{
  this.hud=this.add.text(16,16,"",{fontFamily:"monospace",fontSize:"12px",color:"#f5efd8",backgroundColor:"#14221ddd",padding:{x:12,y:10},lineSpacing:6}).setScrollFactor(0).setDepth(10000);
  this.dayText=this.add.text(this.scale.width/2,18,"",{fontFamily:"monospace",fontSize:"12px",color:"#f4d9a2",backgroundColor:"#17241ddd",padding:{x:12,y:8}}).setOrigin(.5,0).setScrollFactor(0).setDepth(10000);
  this.notice=this.add.text(this.scale.width/2,76,"",{fontFamily:"monospace",fontSize:"13px",color:"#fff1c9",backgroundColor:"#17251fe8",padding:{x:14,y:10},align:"center"}).setOrigin(.5).setScrollFactor(0).setDepth(10002);
  this.panel=this.add.text(0,0,"",{fontFamily:"monospace",fontSize:"13px",color:"#f4efd9",backgroundColor:"#14221df2",padding:{x:18,y:16},lineSpacing:8}).setScrollFactor(0).setDepth(10003).setVisible(false);
  this.nightOverlay=this.add.rectangle(0,0,this.scale.width,this.scale.height,0x09152a,0).setOrigin(0).setScrollFactor(0).setDepth(9998);
  this.nightLabel=this.add.text(this.scale.width/2,this.scale.height*.27,"NIGHT FALLS · STAY ALERT",{fontFamily:"monospace",fontSize:"20px",color:"#f0d8aa",backgroundColor:"#17241dcc",padding:{x:18,y:12}}).setOrigin(.5).setScrollFactor(0).setDepth(10001).setVisible(false);
  this.scale.on("resize",(s:Phaser.Structs.Size)=>{this.dayText.setPosition(s.width/2,18);this.notice.setPosition(s.width/2,76);this.nightOverlay.setSize(s.width,s.height);this.nightLabel.setPosition(s.width/2,s.height*.27);});
  this.updateHud();
 }
 private createControls():void{
  this.input.on("pointerdown",this.pointerDown,this);this.input.on("pointermove",this.pointerMove,this);this.input.on("pointerup",this.pointerUp,this);
  this.add.text(16,this.scale.height-25,"WASD MOVE · E GATHER · I BAG · C CRAFT · B BUILD · F EAT · R WATER",{fontFamily:"monospace",fontSize:"10px",color:"#e7ead7",backgroundColor:"#14221dbb",padding:{x:8,y:5}}).setScrollFactor(0).setDepth(10000);
  this.add.text(this.scale.width-18,this.scale.height-25,"TAP RIGHT SIDE: ACTION",{fontFamily:"monospace",fontSize:"10px",color:"#e7ead7",backgroundColor:"#14221dbb",padding:{x:8,y:5}}).setOrigin(1,0).setScrollFactor(0).setDepth(10000);
 }
 private pointerDown(p:Phaser.Input.Pointer):void{if(p.x<this.scale.width*.55&&p.y>this.scale.height*.35){this.movePointer={id:p.id,x:p.x,y:p.y};this.pointerMove(p);}else if(p.x>this.scale.width*.55){if(this.buildMode)this.placeBuild();else this.interact();}}
 private pointerMove(p:Phaser.Input.Pointer):void{if(!this.movePointer||this.movePointer.id!==p.id)return;const dx=p.x-this.movePointer.x,dy=p.y-this.movePointer.y,l=Math.max(1,Math.hypot(dx,dy));this.moveVector={x:dx/l*Math.min(1,l/38),y:dy/l*Math.min(1,l/38)};}
 private pointerUp(p:Phaser.Input.Pointer):void{if(this.movePointer?.id===p.id){this.movePointer=null;this.moveVector={x:0,y:0};}}
 private updateHud():void{const bar=(v:number)=>"█".repeat(Math.max(0,Math.round(v/10)))+"░".repeat(10-Math.max(0,Math.round(v/10)));this.hud.setText(`HEALTH  ${bar(this.hp)} ${Math.ceil(this.hp)}\nHUNGER  ${bar(this.hunger)} ${Math.ceil(this.hunger)}\nTHIRST  ${bar(this.thirst)} ${Math.ceil(this.thirst)}\nSTAMINA ${bar(this.stamina)} ${Math.ceil(this.stamina)}\n\nWOOD ${this.inventory.wood}  STONE ${this.inventory.stone}\nFIBER ${this.inventory.fiber}  BERRIES ${this.inventory.berries}`);if(this.notice.visible&&this.time.now>(this.notice.getData("until")||0))this.notice.setVisible(false);}
 private showNotice(msg:string):void{this.notice.setText(msg).setVisible(true).setData("until",this.time.now+2600);}
 private nearestNode():Node|undefined{let best:Node|undefined,distance=94;for(const n of this.nodes){if(!n.active)continue;const d=Phaser.Math.Distance.Between(this.player.x,this.player.y,n.sprite.x,n.sprite.y);if(d<distance){best=n;distance=d;}}return best;}
 private interact():void{if(this.panelOpen){this.panelOpen=false;this.panel.setVisible(false);return;}if(this.buildMode){this.placeBuild();return;}const node=this.nearestNode();if(node){if(node.kind==="tree")this.inventory.wood+=this.inventory.axe?4:2;if(node.kind==="rock")this.inventory.stone+=this.inventory.pickaxe?3:1;if(node.kind==="bush"){this.inventory.fiber++;this.inventory.berries++;}node.amount--;if(node.amount<=0){node.active=false;node.sprite.setVisible(false);}this.showNotice(node.kind==="tree"?"Collected wood.":node.kind==="rock"?"Collected stone.":"Collected fiber and berries.");this.updateHud();this.saveGame();return;}if(Phaser.Math.Distance.Between(this.player.x,this.player.y,2700,1900)<190){this.inventory.water=Math.min(8,this.inventory.water+2);this.showNotice("Filled your water flask.");this.updateHud();return;}this.showNotice("Move closer to a tree, rock, berry bush or river.");}
 private togglePanel(kind:"inventory"|"craft"):void{if(this.panelOpen){this.panelOpen=false;this.panel.setVisible(false);return;}this.buildMode=false;this.panelOpen=true;const rows=kind==="inventory"?["INVENTORY",...Object.entries(this.inventory).filter(([,v])=>v>0).map(([k,v])=>LABEL[k as Item]+" × "+v),"","Press I or E to close."]:["CRAFTING","1  STONE AXE      3 wood · 2 stone","2  STONE PICKAXE  3 wood · 3 stone","3  WOOD WALL      4 wood · 2 fiber","4  CAMPFIRE       5 wood · 3 stone","5  STORAGE CHEST  6 wood · 2 fiber","6  BEDROLL        5 fiber · 3 wood","","Press 1–6 to craft."];this.panel.setText(rows.join("\n")).setPosition(18,this.scale.height*.2).setVisible(true);}
 private craftByIndex(i:number):void{const recipes:Array<{item:Item;cost:Partial<Record<Item,number>>}>=[{item:"axe",cost:{wood:3,stone:2}},{item:"pickaxe",cost:{wood:3,stone:3}},{item:"wall",cost:{wood:4,fiber:2}},{item:"campfire",cost:{wood:5,stone:3}},{item:"chest",cost:{wood:6,fiber:2}},{item:"bed",cost:{fiber:5,wood:3}}];const r=recipes[i];if(!r)return;for(const [item,n] of Object.entries(r.cost))if(this.inventory[item as Item]<n!){this.showNotice("Not enough materials for that recipe.");return;}for(const [item,n] of Object.entries(r.cost))this.inventory[item as Item]-=n!;this.inventory[r.item]++;this.showNotice("Crafted "+LABEL[r.item]+".");this.panelOpen=false;this.panel.setVisible(false);this.updateHud();this.saveGame();}
 private toggleBuild():void{if(this.panelOpen){this.panelOpen=false;this.panel.setVisible(false);}this.buildMode=!this.buildMode;this.showNotice(this.buildMode?"BUILD MODE · 1 wall, 2 fire, 3 chest, 4 bed. Tap to place.":"Build mode closed.");}
 private placeBuild():void{if(!this.buildMode)return;const kind=this.selectedBuild;if(this.inventory[kind]<1){this.showNotice("Craft "+LABEL[kind]+" first (C).");return;}const x=Math.round((this.player.x+76)/48)*48,y=Math.round(this.player.y/48)*48;if(this.structures.some(s=>Phaser.Math.Distance.Between(x,y,s.x,s.y)<38)){this.showNotice("That building spot is occupied.");return;}const sprite=this.add.container(x,y).setDepth(y+20),g=this.add.graphics();if(kind==="wall"){g.fillStyle(0x684b32).fillRect(-20,-15,40,30);g.lineStyle(3,0xb28b59).strokeRect(-20,-15,40,30);g.lineStyle(2,0x3b2d21).lineBetween(-12,-15,-12,15).lineBetween(0,-15,0,15).lineBetween(12,-15,12,15);}if(kind==="campfire"){g.fillStyle(0x3f3b32).fillCircle(0,0,18);g.fillStyle(0xf08b42).fillTriangle(-7,9,0,-19,8,9);g.fillStyle(0xffd17b).fillTriangle(-4,8,0,-10,4,8);}if(kind==="chest"){g.fillStyle(0x65452c).fillRoundedRect(-19,-13,38,27,4);g.lineStyle(3,0xc09255).strokeRect(-19,-13,38,27);g.fillStyle(0xd8bd78).fillRect(-3,-3,6,9);}if(kind==="bed"){g.fillStyle(0x8c7958).fillRoundedRect(-20,-12,40,24,5);g.fillStyle(0xe0d2ae).fillRoundedRect(-15,-9,14,9,3);}sprite.add(g);this.structures.push({sprite,kind,x,y});this.inventory[kind]--;if(kind==="campfire")this.addCampGlow(x,y);this.showNotice(LABEL[kind]+" placed.");this.updateHud();this.saveGame();}
 private addCampGlow(x:number,y:number):void{const glow=this.add.circle(x,y,130,0xffb55b,.08).setBlendMode(Phaser.BlendModes.ADD).setDepth(y+1);this.tweens.add({targets:glow,alpha:.14,scale:1.2,duration:900,yoyo:true,repeat:-1});}
 private eat():void{if(this.inventory.berries<1){this.showNotice("No berries. Gather them from bushes.");return;}this.inventory.berries--;this.hunger=Math.min(100,this.hunger+28);this.showNotice("Ate wild berries. Hunger restored.");this.updateHud();}
 private drink():void{if(this.inventory.water<1){this.showNotice("No water. Visit the river and interact.");return;}this.inventory.water--;this.thirst=Math.min(100,this.thirst+38);this.showNotice("Drank clean water. Thirst restored.");this.updateHud();}
 private setNight(v:boolean):void{this.night=v;if(v){this.nightLabel.setVisible(true);this.time.delayedCall(3000,()=>this.nightLabel.setVisible(false));this.showNotice("Night has fallen. Stay near your shelter.");this.spawnWave();}else{this.nightLabel.setVisible(false);this.zombies.forEach(z=>z.sprite.destroy());this.zombies=[];}}
 private spawnWave():void{for(let i=0;i<Math.min(3+this.day,12);i++){const a=this.rand()*Math.PI*2,d=360+this.rand()*260,x=Phaser.Math.Clamp(this.player.x+Math.cos(a)*d,30,this.worldW-30),y=Phaser.Math.Clamp(this.player.y+Math.sin(a)*d,30,this.worldH-30);this.zombies.push({sprite:this.add.container(x,y,[this.add.image(0,0,"zombie")]).setDepth(y+40),speed:42+Math.min(30,this.day*2),attackAt:0});}}
 private updateZombies(dt:number):void{if(!this.night)return;this.zombieTimer+=dt;if(this.zombieTimer>22000&&this.zombies.length<10){this.zombieTimer=0;this.spawnWave();}for(const z of [...this.zombies]){const dx=this.player.x-z.sprite.x,dy=this.player.y-z.sprite.y,d=Math.max(1,Math.hypot(dx,dy));if(d>25){z.sprite.x+=dx/d*z.speed*dt/1000;z.sprite.y+=dy/d*z.speed*dt/1000;}z.sprite.setDepth(z.sprite.y+40);if(d<42&&this.time.now>z.attackAt){z.attackAt=this.time.now+1250;this.hp=Math.max(0,this.hp-(5+Math.min(5,this.day)));this.showNotice("A zombie reached you! Move away or defend your shelter.");}}}
 private saveGame():void{try{localStorage.setItem("kiwami-wildlast-save",JSON.stringify({seed:this.seed,x:this.player.x,y:this.player.y,inventory:this.inventory,hp:this.hp,hunger:this.hunger,thirst:this.thirst,stamina:this.stamina,day:this.day,clock:this.clock,structures:this.structures.map(s=>({kind:s.kind,x:s.x,y:s.y}))}));this.lastSave=this.time.now;}catch{/* storage unavailable */}}
 private loadSave():void{try{const raw=localStorage.getItem("kiwami-wildlast-save");if(!raw)return;const d=JSON.parse(raw) as {x?:number;y?:number;inventory?:Partial<Record<Item,number>>;hp?:number;hunger?:number;thirst?:number;stamina?:number;day?:number;clock?:number};if(d.x&&d.y)this.player.setPosition(d.x,d.y);Object.assign(this.inventory,d.inventory||{});this.hp=d.hp??100;this.hunger=d.hunger??100;this.thirst=d.thirst??100;this.stamina=d.stamina??100;this.day=d.day??1;this.clock=d.clock??0;this.showNotice("Saved world restored.");}catch{this.showNotice("Save could not be loaded. Starting fresh.");}}
 private gameOver():void{this.physics.pause();this.add.rectangle(0,0,this.scale.width,this.scale.height,0x080d0b,.82).setOrigin(0).setScrollFactor(0).setDepth(11000);this.add.text(this.scale.width/2,this.scale.height/2,"WILDLAST\nTHE WILDERNESS WON\n\nRefresh to start a new world.",{fontFamily:"monospace",fontSize:"22px",color:"#f0e6d0",align:"center",backgroundColor:"#17241d",padding:{x:24,y:20}}).setOrigin(.5).setScrollFactor(0).setDepth(11001);localStorage.removeItem("kiwami-wildlast-save");}
}