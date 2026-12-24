import Phaser from "phaser";
export type PlayerPoint = { x:number; y:number };
type Rect = { x:number; y:number; width:number; height:number };

// WILDLAST always uses four independent viewports. Gaps between viewports form
// the permanent split borders and prevent camera content from bleeding together.
export class AdaptiveCameraManager {
  private readonly cameras: Phaser.Cameras.Scene2D.Camera[] = [];
  private readonly dividers: Phaser.GameObjects.Graphics;
  constructor(private readonly scene:Phaser.Scene, private readonly worldWidth:number, private readonly worldHeight:number) {
    this.cameras.push(scene.cameras.main);
    for(let i=1;i<4;i++) this.cameras.push(scene.cameras.add(0,0,1,1));
    this.cameras.forEach((camera,i)=>{
      camera.setBounds(0,0,worldWidth,worldHeight);
      camera.setBackgroundColor("#111a17");
      camera.setZoom(1);
      camera.setRoundPixels(true);
    });
    this.dividers=scene.add.graphics().setScrollFactor(0).setDepth(20000);
    this.cameras.forEach(camera=>camera.ignore(this.dividers));
    this.layout();
    scene.scale.on("resize",()=>this.layout());
  }
  update(points:PlayerPoint[],_delta:number):void {
    if(points.length!==4) return;
    this.cameras.forEach((camera,index)=>{
      const point=points[index];
      camera.startFollow(this.getPlayer(index),true,0.12,0.12);
    });
  }
  private getPlayer(index:number):Phaser.GameObjects.GameObject {
    return (this.scene as unknown as {players:Phaser.Physics.Arcade.Sprite[]}).players[index];
  }
  private layout():void {
    const w=this.scene.scale.width,h=this.scene.scale.height,g=6;
    const halfW=Math.floor((w-g)/2),halfH=Math.floor((h-g)/2);
    const rects:Rect[]=[
      {x:0,y:0,width:halfW,height:halfH},
      {x:halfW+g,y:0,width:w-halfW-g,height:halfH},
      {x:0,y:halfH+g,width:halfW,height:h-halfH-g},
      {x:halfW+g,y:halfH+g,width:w-halfW-g,height:h-halfH-g}
    ];
    this.cameras.forEach((camera,i)=>{
      const r=rects[i]; camera.setViewport(r.x,r.y,Math.max(1,r.width),Math.max(1,r.height));
      camera.setBounds(0,0,this.worldWidth,this.worldHeight);
    });
    this.dividers.clear();
    this.dividers.fillStyle(0x101714,1).fillRect(0,0,w,h);
    this.dividers.lineStyle(2,0x9ba98b,0.9);
    this.dividers.lineBetween(halfW+g/2,0,halfW+g/2,h);
    this.dividers.lineBetween(0,halfH+g/2,w,halfH+g/2);
    this.dividers.lineStyle(1,0xe1d8b4,0.5);
    this.dividers.strokeRect(1,1,w-2,h-2);
  }
  getGroupCount():number{return 4;}
  getGroupLabel(playerIndex:number):string{return `PLAYER ${playerIndex+1}`;}
}