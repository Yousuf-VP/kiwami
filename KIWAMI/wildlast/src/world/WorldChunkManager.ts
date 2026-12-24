import Phaser from "phaser";
type Chunk={graphics:Phaser.GameObjects.Graphics};
export class WorldChunkManager{
 private readonly size=512; private readonly active=new Map<string,Chunk>(); private last=0; private seed:number;
 constructor(private scene:Phaser.Scene,private worldW:number,private worldH:number,seed:string){this.seed=this.hash(seed);}
 update(players:Phaser.Physics.Arcade.Sprite[]):void{
  if(this.scene.time.now-this.last<250)return;this.last=this.scene.time.now;
  const wanted=new Set<string>();
  for(const p of players){const px=Math.floor(p.x/this.size),py=Math.floor(p.y/this.size);
   for(let cy=py-1;cy<=py+1;cy++)for(let cx=px-1;cx<=px+1;cx++){
    if(cx<0||cy<0||cx*this.size>=this.worldW||cy*this.size>=this.worldH)continue;
    const key=cx+","+cy;wanted.add(key);if(!this.active.has(key))this.active.set(key,{graphics:this.makeChunk(cx,cy)});
   }
  }
  for(const [key,c] of this.active)if(!wanted.has(key)){c.graphics.destroy();this.active.delete(key);}
 }
 destroy():void{for(const c of this.active.values())c.graphics.destroy();this.active.clear();}
 private makeChunk(cx:number,cy:number):Phaser.GameObjects.Graphics{
  const x0=cx*this.size,y0=cy*this.size,w=Math.min(this.size,this.worldW-x0),h=Math.min(this.size,this.worldH-y0);
  const g=this.scene.add.graphics().setDepth(0);let s=(this.seed^Math.imul(cx+1,0x9e3779b1)^Math.imul(cy+1,0x85ebca6b))>>>0;
  const rand=()=>{s+=0x6d2b79f5;let t=s;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};
  for(let y=0;y<h;y+=32)for(let x=0;x<w;x+=32){
   const nx=(x0+x)/this.worldW,ny=(y0+y)/this.worldH;
   const biome=nx>.66&&ny<.48?1:nx<.34&&ny>.58?2:nx>.58&&ny>.58?3:0,roll=rand();
   const colors=[[0x58794a,0x4c6b40],[0xc3b985,0xd0c596],[0x7d9caa,0x6d8997],[0x465e4a,0x3d5545]][biome];
   g.fillStyle(colors[roll<.5?0:1],1).fillRect(x0+x,y0+y,32,32);
   if(roll>.70)g.fillStyle([0x91a96a,0xe3d5a1,0xc1dce0,0x8baa7a][biome],.8).fillRect(x0+x+8,y0+y+9,3,3);
   if(roll>.94)this.landmark(g,x0+x,y0+y,biome);
  }
  const count=22+Math.floor(rand()*18);
  for(let i=0;i<count;i++){const x=x0+24+rand()*Math.max(1,w-48),y=y0+24+rand()*Math.max(1,h-48);this.decor(g,x,y,this.biome(x,y),rand);}
  g.fillStyle(0x27372d,1);
  if(x0===0)g.fillRect(0,y0,18,h);if(y0===0)g.fillRect(x0,0,w,18);
  if(x0+w>=this.worldW)g.fillRect(this.worldW-18,y0,18,h);if(y0+h>=this.worldH)g.fillRect(x0,this.worldH-18,w,18);
  return g;
 }
 private biome(x:number,y:number):number{const nx=x/this.worldW,ny=y/this.worldH;return nx>.66&&ny<.48?1:nx<.34&&ny>.58?2:nx>.58&&ny>.58?3:0;}
 private decor(g:Phaser.GameObjects.Graphics,x:number,y:number,b:number,r:()=>number):void{
  if(b===0){g.fillStyle(0x65472f,1).fillRect(x-4,y,8,18);g.fillStyle([0x31583a,0x477448,0x6d9658][Math.floor(r()*3)],1).fillRect(x-15,y-18,30,25).fillRect(x-10,y-26,20,12);}
  else if(b===1){g.fillStyle(0x8f8159,1).fillRect(x-12,y+3,24,10);g.fillStyle(0xd6c895,1).fillRect(x-9,y-3,18,8);}
  else if(b===2){g.fillStyle(0x526f7b,1).fillRect(x-12,y+2,24,12);g.fillStyle(0xb9d9df,1).fillRect(x-9,y-7,18,10);}
  else{g.fillStyle(0x293f37,.7).fillEllipse(x,y+5,30,15);g.fillStyle(0x9ebd83,1).fillRect(x-9,y-14,3,12).fillRect(x+7,y-16,3,13);}
 }
 private landmark(g:Phaser.GameObjects.Graphics,x:number,y:number,b:number):void{
  const c=[0x6d5a3d,0x9b8a60,0x7697a3,0x385c50][b];g.fillStyle(c,1).fillRect(x+5,y+7,22,19);
  g.fillStyle([0x9bb46b,0xd8c99a,0xd8eef0,0x6f9a7c][b],1).fillRect(x+9,y+3,14,8);
 }
 private hash(v:string):number{let h=2166136261;for(let i=0;i<v.length;i++){h^=v.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0||1;}
}