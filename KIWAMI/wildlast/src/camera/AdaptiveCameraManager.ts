import Phaser from "phaser";
export type PlayerPoint = { x:number; y:number };
type Rect = { x:number; y:number; width:number; height:number };
export class AdaptiveCameraManager {
  private readonly cameras:Phaser.Cameras.Scene2D.Camera[]=[];
  constructor(private readonly scene:Phaser.Scene,private readonly worldWidth:number,private readonly worldHeight:number) {
    this.cameras.push(scene.cameras.main);
    for(let i=1;i<4;i++) this.cameras.push(scene.cameras.add(0,0,1,1));
    const players=(scene as unknown as {players:Phaser.Physics.Arcade.Sprite[]}).players;
    this.cameras.forEach((camera,index)=>{
      camera.setBounds(0,0,worldWidth,worldHeight);
      camera.setBackgroundColor("#111a17");
      camera.setZoom(1);
      camera.setRoundPixels(true);
      camera.startFollow(players[index],true,0.12,0.12);
    });
    this.layout();
    scene.scale.on("resize",()=>this.layout());
  }
  update(_points:PlayerPoint[],_delta:number):void {}
  private layout():void {
    const w=this.scene.scale.width,h=this.scene.scale.height,g=6;
    const left=Math.floor((w-g)/2),top=Math.floor((h-g)/2);
    const rects:Rect[]=[
      {x:0,y:0,width:left,height:top},
      {x:left+g,y:0,width:w-left-g,height:top},
      {x:0,y:top+g,width:left,height:h-top-g},
      {x:left+g,y:top+g,width:w-left-g,height:h-top-g}
    ];
    this.cameras.forEach((camera,i)=>{
      const r=rects[i];
      camera.setViewport(r.x,r.y,Math.max(1,r.width),Math.max(1,r.height));
      camera.setBounds(0,0,this.worldWidth,this.worldHeight);
    });
  }
  getGroupCount():number{return 4;}
  getGroupLabel(playerIndex:number):string{return `PLAYER ${playerIndex+1}`;}
}