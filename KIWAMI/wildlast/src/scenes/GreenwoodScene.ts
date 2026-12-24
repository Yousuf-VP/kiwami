import Phaser from "phaser";
import { TouchJoysticks, type MoveVector } from "../input/TouchJoysticks";
import { AdaptiveCameraManager } from "../camera/AdaptiveCameraManager";
import { WorldChunkManager } from "../world/WorldChunkManager";

type PlayerConfig = { name: string; color: number; dark: number; keys: string[]; interact: string };
type ResourceKind = "wood" | "berry";
type ResourceNode = { sprite: Phaser.GameObjects.Image; kind: ResourceKind };
const PLAYERS: PlayerConfig[] = [
  { name: "EMBER", color: 0xe5a45f, dark: 0x8c563d, keys: ["W", "A", "S", "D"], interact: "E" },
  { name: "MOSS", color: 0x91bd83, dark: 0x42694b, keys: ["UP", "LEFT", "DOWN", "RIGHT"], interact: "ENTER" },
  { name: "RIVER", color: 0x83b9d5, dark: 0x416c8c, keys: ["I", "J", "K", "L"], interact: "O" },
  { name: "ASH", color: 0xc5b9d7, dark: 0x716087, keys: ["T", "F", "G", "H"], interact: "Y" }
];

export class GreenwoodScene extends Phaser.Scene {
  private players: Phaser.Physics.Arcade.Sprite[] = [];
  private keyMaps: Phaser.Input.Keyboard.Key[][] = [];
  private actionKeys: Phaser.Input.Keyboard.Key[] = [];
  private treeObstacles: Phaser.GameObjects.Zone[] = [];
  private resources: ResourceNode[] = [];
  private touch!: TouchJoysticks;
  private cameraManager!: AdaptiveCameraManager;
  private chunkManager!: WorldChunkManager;
  private worldLabel!: Phaser.GameObjects.Text;
  private inventoryLabel!: Phaser.GameObjects.Text;
  private toast!: Phaser.GameObjects.Text;
  private wood = 0;
  private berries = 0;
  private campLevel = 0;
  private toastUntil = 0;
  private actionPressed = false;
  private readonly worldWidth = 5600;
  private readonly worldHeight = 4000;
  private worldSeed = "GREENWOOD-01";
  private randomState = 1;
  private lighting!: Phaser.GameObjects.Graphics;
  private playerShadows: Phaser.GameObjects.Ellipse[] = [];
  private campGlow!: Phaser.GameObjects.Image;
  private dayClock = 0;

  constructor() { super("Greenwood"); }

  init(data: { seed?: string } = {}): void {
    this.worldSeed = data.seed || this.worldSeed;
    this.randomState = this.hashSeed(this.worldSeed);
  }

  create(): void {
    this.touch = new TouchJoysticks();
    this.createTextures();
    this.createWorld();
    this.createPlayers();
    this.chunkManager = new WorldChunkManager(this, this.worldWidth, this.worldHeight, this.worldSeed);
    this.chunkManager.update(this.players);
    this.createForestTrees();
    this.createResources();
    this.createLighting();
    this.createCampfire();
    this.createWaterFeatures();
    this.cameraManager = new AdaptiveCameraManager(this, this.worldWidth, this.worldHeight);
    this.worldLabel = this.add.text(18, 18, "GREENWOOD  /  SHARED WORLD VIEW", {
      fontFamily: "monospace", fontSize: "12px", color: "#f0ead6",
      backgroundColor: "#18281dcc", padding: { x: 9, y: 6 }
    }).setScrollFactor(0).setDepth(10000);
    this.inventoryLabel = this.add.text(18, 48, "WOOD  0   •   BERRIES  0   •   CAMP  0", {
      fontFamily: "monospace", fontSize: "11px", color: "#f4dca9",
      backgroundColor: "#18281dcc", padding: { x: 9, y: 6 }
    }).setScrollFactor(0).setDepth(10000);
    this.toast = this.add.text(0, 0, "", {
      fontFamily: "monospace", fontSize: "13px", color: "#fff1c9",
      backgroundColor: "#17251fe8", padding: { x: 12, y: 9 }, align: "center"
    }).setOrigin(0.5).setScrollFactor(0).setDepth(10001).setVisible(false);
    this.cameras.cameras.forEach((camera) => camera.ignore([this.worldLabel, this.inventoryLabel, this.toast]));
    this.physics.world.setBounds(0, 0, this.worldWidth, this.worldHeight);
    this.scale.on("resize", () => this.cameras.cameras.forEach((camera) => camera.setBounds(0, 0, this.worldWidth, this.worldHeight)));
    this.input.keyboard?.on("keydown", (event: KeyboardEvent) => {
      if (event.code === "Space") this.tryInteract(0);
    });
    window.addEventListener("wildlast:interact", this.onTouchInteract);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.removeEventListener("wildlast:interact", this.onTouchInteract));
    this.showToast("Seed " + this.worldSeed + " · Explore, gather and build.");
    window.addEventListener("wildlast:start", this.onWorldStart);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { window.removeEventListener("wildlast:start", this.onWorldStart); this.chunkManager?.destroy(); });
  }

  private onTouchInteract = (): void => { this.tryInteract(0); };
  private onWorldStart = (event: Event): void => {
    const seed = (event as CustomEvent<{seed:string}>).detail?.seed || "WILDLAST";
    this.scene.restart({ seed });
  };
  private hashSeed(seed:string):number { let h=2166136261; for(let i=0;i<seed.length;i++){h^=seed.charCodeAt(i);h=Math.imul(h,16777619);} return h>>>0 || 1; }
  private rand():number { let t=this.randomState+=0x6D2B79F5; t=Math.imul(t^t>>>15,t|1); t^=t+Math.imul(t^t>>>7,t|61); return ((t^t>>>14)>>>0)/4294967296; }

  update(_time: number, delta: number): void {
    this.chunkManager?.update(this.players);
    this.players.forEach((player, index) => {
      const [up, left, down, right] = this.keyMaps[index];
      if (Phaser.Input.Keyboard.JustDown(this.actionKeys[index])) this.tryInteract(index);
      const touch = this.touch.get(index);
      const keyboard = { x: Number(right.isDown) - Number(left.isDown), y: Number(down.isDown) - Number(up.isDown) };
      const vector = this.normalize({ x: keyboard.x + touch.x, y: keyboard.y + touch.y });
      player.setVelocity(vector.x * 165, vector.y * 165);
      player.setDepth(player.y + 40);
      const shadow = this.playerShadows[index];
      if (shadow) { shadow.setPosition(player.x, player.y + 14); shadow.setDepth(player.y + 8); }
      if (vector.x !== 0 || vector.y !== 0) {
        player.anims.play(`walk-${index}`, true);
        if (Math.abs(vector.x) > Math.abs(vector.y)) player.setFlipX(vector.x < 0);
      } else player.anims.play(`idle-${index}`, true);
    });
    this.cameraManager.update(this.players.map((player) => ({ x: player.x, y: player.y })), delta);
    this.dayClock += delta;
    if (this.lighting) this.lighting.setAlpha(0.08 + (0.5 + 0.5 * Math.sin(this.dayClock / 18000)) * 0.12);
    if (this.campGlow) this.campGlow.setAlpha(0.22 + (0.5 + 0.5 * Math.sin(this.dayClock / 520)) * 0.12);
    this.worldLabel.setText("GREENWOOD  /  SHARED WORLD VIEW");
    this.inventoryLabel.setText(`WOOD  ${this.wood}   •   BERRIES  ${this.berries}   •   CAMP  ${this.campLevel}`);
    if (this.toast.visible && this.time.now > this.toastUntil) this.toast.setVisible(false);
    this.toast.setPosition(this.scale.width / 2, 82);
  }

  private normalize(vector: MoveVector): MoveVector {
    const length = Math.hypot(vector.x, vector.y);
    return length > 1 ? { x: vector.x / length, y: vector.y / length } : vector;
  }

  private createTextures(): void {
    PLAYERS.forEach((config, index) => {
      for (let frame = 0; frame < 4; frame++) {
        const g = this.make.graphics({ x: 0, y: 0 });
        const bob = frame === 1 ? -1 : frame === 2 ? 1 : frame === 3 ? 0 : 0;
        const stride = frame === 1 ? -2 : frame === 2 ? 2 : frame === 3 ? 1 : 0;
        const armSwing = frame === 1 ? 2 : frame === 2 ? -2 : frame === 3 ? 1 : 0;
        // Layered 32x40 pixel explorer: shadow, boots, pack, tunic, belt, arms and face.
        g.fillStyle(0x17251d, 0.38).fillRect(5, 35 + bob, 23, 3);
        g.fillStyle(0x302b27, 1).fillRect(8 + stride, 31 + bob, 7, 7).fillRect(19 - stride, 31 + bob, 7, 7);
        g.fillStyle(0x796247, 1).fillRect(8 + stride, 35 + bob, 8, 3).fillRect(18 - stride, 35 + bob, 8, 3);
        g.fillStyle(0x3b3028, 1).fillRect(7 + stride, 33 + bob, 10, 2).fillRect(17 - stride, 33 + bob, 10, 2);
        // Backpack and shoulder straps.
        g.fillStyle(0x493b2b, 1).fillRect(5, 19 + bob, 6, 13);
        g.fillStyle(0x8a6945, 1).fillRect(6, 21 + bob, 3, 8);
        g.fillStyle(0x2a352d, 1).fillRect(9, 18 + bob, 14, 16);
        // Tunic silhouette with shaded sides and a bright centre panel.
        g.fillStyle(0x26352d, 1).fillRect(8, 17 + bob, 17, 17);
        g.fillStyle(config.dark, 1).fillRect(9, 18 + bob, 15, 15);
        g.fillStyle(config.color, 1).fillRect(11, 19 + bob, 11, 11);
        g.fillStyle(0xffffff, 0.15).fillRect(12, 20 + bob, 3, 8);
        // Arms and gloves.
        g.fillStyle(0x3a3029, 1).fillRect(5, 21 + bob + armSwing, 5, 10).fillRect(23, 21 + bob - armSwing, 5, 10);
        g.fillStyle(0xe2b58b, 1).fillRect(5, 28 + bob + armSwing, 5, 4).fillRect(23, 28 + bob - armSwing, 5, 4);
        // Belt, buckle and small utility pouch.
        g.fillStyle(0x463629, 1).fillRect(10, 29 + bob, 14, 3);
        g.fillStyle(0xd7bd7b, 1).fillRect(15, 29 + bob, 4, 3);
        g.fillStyle(0x765238, 1).fillRect(22, 27 + bob, 4, 5);
        // Neck and face.
        g.fillStyle(0xc58e68, 1).fillRect(13, 14 + bob, 8, 6);
        g.fillStyle(0xf0c99d, 1).fillRect(10, 6 + bob, 14, 12);
        g.fillStyle(0xd9a77e, 1).fillRect(11, 14 + bob, 12, 4);
        // Hair silhouette; player variants get distinct headgear accents.
        g.fillStyle(0x49392d, 1).fillRect(9, 4 + bob, 16, 6).fillRect(8, 7 + bob, 3, 8).fillRect(23, 7 + bob, 3, 7);
        g.fillStyle(index === 1 ? 0x344a37 : index === 2 ? 0x39495b : index === 3 ? 0x5b4540 : 0x75513a, 1);
        g.fillRect(11, 3 + bob, 12, 3);
        if (index === 0) g.fillRect(8, 4 + bob, 5, 3);
        if (index === 1) g.fillRect(19, 2 + bob, 6, 4);
        if (index === 2) g.fillRect(9, 2 + bob, 14, 2);
        if (index === 3) g.fillRect(12, 2 + bob, 8, 2);
        // Face details and a small scarf/neck trim.
        g.fillStyle(0x302d29, 1).fillRect(13, 10 + bob, 2, 2).fillRect(19, 10 + bob, 2, 2);
        g.fillStyle(0xffffff, 0.9).fillRect(13, 10 + bob, 1, 1).fillRect(19, 10 + bob, 1, 1);
        g.fillStyle(config.dark, 1).fillRect(13, 16 + bob, 8, 2);
        g.fillStyle(config.color, 1).fillRect(14, 17 + bob, 6, 2);
        // Crisp outline pixels improve readability at small viewport sizes.
        g.fillStyle(0x202a24, 1).fillRect(8, 18 + bob, 2, 13).fillRect(24, 18 + bob, 2, 13);
        g.generateTexture(`player-${index}-${frame}`, 32, 40);
        g.destroy();
      }
      this.anims.create({ key: `idle-${index}`, frames: [{ key: `player-${index}-0` }], frameRate: 1, repeat: -1 });
      this.anims.create({ key: `walk-${index}`, frames: [1, 0, 2, 3].map((frame) => ({ key: `player-${index}-${frame}` })), frameRate: 9, repeat: -1 });
    });

    const wood = this.make.graphics({ x: 0, y: 0 });
    wood.fillStyle(0x62452f, 1).fillRect(5, 2, 14, 22);
    wood.fillStyle(0x9a7048, 1).fillRect(7, 3, 4, 17);
    wood.fillStyle(0x3e3328, 1).fillRect(5, 2, 14, 3);
    wood.generateTexture("resource-wood", 24, 26); wood.destroy();
    const berry = this.make.graphics({ x: 0, y: 0 });
    berry.fillStyle(0x315b38, 1).fillRect(3, 6, 18, 14);
    berry.fillStyle(0x9a3850, 1).fillRect(5, 2, 6, 7).fillRect(13, 5, 7, 7).fillRect(9, 11, 7, 7);
    berry.fillStyle(0xd6a06a, 1).fillRect(11, 0, 3, 4);
    berry.generateTexture("resource-berry", 24, 24); berry.destroy();
  }

  private createWorld(): void { this.physics.world.setBounds(0, 0, this.worldWidth, this.worldHeight); }

  private getBiome(x:number,y:number):number {
    const nx=x/this.worldWidth, ny=y/this.worldHeight;
    if(nx>.66 && ny<.48) return 1;
    if(nx<.34 && ny>.58) return 2;
    if(nx>.58 && ny>.58) return 3;
    return 0;
  }

  private createLighting():void {
    this.lighting=this.add.graphics().setDepth(9000).setScrollFactor(0);
    this.lighting.fillStyle(0x101a30,0.16).fillRect(0,0,this.scale.width,this.scale.height);
    this.scale.on("resize",()=>{this.lighting.clear();this.lighting.fillStyle(0x101a30,0.16).fillRect(0,0,this.scale.width,this.scale.height);});
    const glow=this.make.graphics({x:0,y:0});
    for(let i=18;i>=1;i--){glow.fillStyle(0xffb85c,0.012);glow.fillCircle(64,64,i*3.5);}
    glow.generateTexture("camp-warm-glow",128,128);glow.destroy();
    this.campGlow=this.add.image(1450,1235,"camp-warm-glow").setBlendMode(Phaser.BlendModes.ADD).setScale(3.2).setAlpha(0.28).setDepth(1200);
  }

  private createWaterFeatures():void {
    // Small animated glints follow the winding river; they stay inside the water channel.
    for(let i=0;i<19;i++){
      const x=520+i*145;
      const y=2050+Math.sin(x/520)*105+Math.sin(x/175)*24;
      const ripple=this.add.ellipse(x,y+(i%2?18:-16),18+(i%3)*5,2,0xb7d8c1,0.38).setDepth(y-2);
      this.tweens.add({targets:ripple,alpha:0.12,scaleX:1.45,duration:850+(i%4)*170,delay:(i%5)*130,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    }
    // Reeds mark both banks without cluttering the navigable water centre.
    for(let i=0;i<12;i++){
      const x=650+i*205;
      const y=2050+Math.sin(x/520)*105+Math.sin(x/175)*24;
      const reeds=this.add.graphics().setDepth(y+76);
      reeds.lineStyle(2,0x355d43,0.95);
      for(let r=0;r<3;r++){
        const side=r%2?1:-1;
        reeds.lineBetween(x+r*5,y+side*88,x+r*5-3,y+side*70);
        reeds.fillStyle(0x8ba66a,0.9).fillRect(x+r*5-4,y+side*72,3,7);
      }
    }
  }

  private createCampfire():void {
    const x=1450,y=1240;
    const ground=this.add.ellipse(x,y+12,94,34,0x15251d,0.5).setDepth(y-3);
    const stones=this.add.graphics().setDepth(y+5);
    stones.fillStyle(0x35463c,1);
    const stoneOffsets: Array<[number,number]>=[[-27,2],[-18,-9],[0,-13],[19,-8],[28,4],[12,12],[-12,13]];
    stoneOffsets.forEach(([sx,sy])=>stones.fillEllipse(x+sx,y+sy,15,10));
    stones.fillStyle(0x829080,0.9).fillRect(x-19,y-10,5,3).fillRect(x+8,y-13,5,3);
    const logs=this.add.graphics().setDepth(y+8);
    logs.lineStyle(7,0x563b29,1).lineBetween(x-16,y+5,x+15,y-5).lineBetween(x-15,y-5,x+15,y+6);
    logs.lineStyle(2,0x9b7047,1).lineBetween(x-13,y+3,x+12,y-4);
    const flameBack=this.add.triangle(x,y-11,0,30,22,0,44,30,0xe58a3c,1).setDepth(y+12);
    const flameMid=this.add.triangle(x,y-8,0,25,16,0,32,25,0xffc15e,1).setDepth(y+13);
    const flameCore=this.add.triangle(x,y-5,0,18,9,0,18,18,0xffedaa,1).setDepth(y+14);
    this.tweens.add({targets:flameBack,scaleY:1.16,duration:360,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:flameMid,scaleY:0.86,scaleX:1.08,duration:270,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:flameCore,alpha:0.68,scaleY:1.2,duration:210,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:ground,alpha:0.72,duration:900,yoyo:true,repeat:-1});
  }

  private createTree(x: number, y: number, index: number): void {
    const palettes = [
      { base: 0x31583a, mid: 0x477448, light: 0x6d9658, shade: 0x243f30 },
      { base: 0x365f3d, mid: 0x4d7b4b, light: 0x7ba05d, shade: 0x294632 },
      { base: 0x2d543b, mid: 0x426d47, light: 0x668d54, shade: 0x203d30 }
    ];
    const p = palettes[index % palettes.length];
    const tree = this.add.graphics({ x: x - 34, y: y - 66 });
    tree.fillStyle(0x1b3025, 0.42).fillEllipse(34, 83, 66, 17);
    tree.fillStyle(0x543d2b, 1).fillRect(27, 46, 15, 38);
    tree.fillStyle(0x79563a, 1).fillRect(29, 48, 5, 30);
    tree.fillStyle(p.shade, 1).fillRect(4, 26, 60, 32).fillRect(10, 13, 48, 28).fillRect(18, 5, 30, 20);
    tree.fillStyle(p.base, 1).fillRect(8, 21, 48, 35).fillRect(15, 10, 36, 34);
    tree.fillStyle(p.mid, 1).fillRect(13, 15, 35, 27).fillRect(3, 30, 18, 19).fillRect(43, 28, 17, 20);
    tree.fillStyle(p.light, 1).fillRect(17, 12, 14, 9).fillRect(34, 20, 12, 8).fillRect(8, 31, 9, 7);
    tree.fillStyle(0x9bb46b, 0.85).fillRect(21, 14, 5, 3).fillRect(38, 24, 4, 3);
    tree.fillStyle(p.shade, 0.9).fillRect(8, 49, 11, 6).fillRect(47, 46, 10, 7);
    // Extra canopy facets, branch gaps and bark pixels create depth at normal play zoom.
    tree.fillStyle(p.shade, 1).fillRect(1, 35, 12, 13).fillRect(51, 32, 11, 15);
    tree.fillStyle(p.mid, 1).fillRect(8, 24, 17, 12).fillRect(37, 28, 18, 11);
    tree.fillStyle(p.light, 1).fillRect(13, 17, 11, 6).fillRect(35, 22, 10, 5).fillRect(5, 34, 8, 5);
    tree.fillStyle(0x9bb46b, 0.95).fillRect(15, 18, 4, 2).fillRect(38, 23, 3, 2).fillRect(8, 35, 3, 2);
    tree.fillStyle(0x20382a, 1).fillRect(28, 31, 5, 12).fillRect(46, 43, 5, 5);
    tree.fillStyle(0x9a7048, 1).fillRect(30, 51, 3, 15);
    tree.fillStyle(0x3b2c22, 1).fillRect(23, 78, 9, 4).fillRect(39, 77, 8, 4);
    // Match the player's feet-based depth key (player.y + 40).
    // The tree's ground anchor is y + 18, so this lets the canopy render
    // in front of players behind the trunk and behind players walking in front.
    tree.setDepth(y + 58);\n    this.tweens.add({ targets: tree, angle: index % 2 ? 1.1 : -1.1, duration: 1900 + (index % 4) * 180, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    const obstacle = this.add.zone(x, y + 18, 38, 30);
    this.physics.add.existing(obstacle, true);
    this.treeObstacles.push(obstacle);
  }

  private createForestTrees(): void {
    // Individually depth-sorted foreground trees pass in front of players when appropriate.
    // Positions leave the camp, resources, river corridor and player starting area clear.
    const positions: Array<[number, number]> = [
      [720, 720], [1040, 650], [1450, 650], [1870, 700], [2250, 760], [2680, 820],
      [820, 1120], [1080, 930], [1940, 1040], [2320, 1180], [2760, 1260],
      [620, 1510], [900, 1740], [2140, 1580], [2540, 1740], [2920, 1580],
      [760, 2460], [1120, 2630], [1540, 2500], [1960, 2700], [2380, 2540], [2820, 2660],
      [680, 3100], [1080, 3300], [1500, 3060], [1940, 3260], [2360, 3100], [2780, 3260]
    ];
    positions.forEach(([x, y], index) => {
      this.createTree(x, y, index);
    });
    this.players.forEach((player) => {
      this.treeObstacles.forEach((obstacle) => this.physics.add.collider(player, obstacle));
    });
  }

  private createPlayers(): void {
    const starts = [{ x: 1340, y: 1160 }, { x: 1560, y: 1160 }, { x: 1340, y: 1400 }, { x: 1560, y: 1400 }];
    PLAYERS.forEach((config, index) => {
      const player = this.physics.add.sprite(starts[index].x, starts[index].y, `player-${index}-0`);
      player.setCollideWorldBounds(true).setDepth(player.y + 40).setSize(18, 16).setOffset(7, 22);\n      player.setOrigin(0.5, 0.5);
      player.setMaxVelocity(165, 165);
      player.setDrag(900, 900);
      this.players.push(player);
      const shadow=this.add.ellipse(player.x,player.y+14,24,9,0x101a14,0.42).setDepth(player.y+8);
      this.playerShadows.push(shadow);
      this.keyMaps.push(config.keys.map((key) => this.input.keyboard!.addKey(key)));
      this.actionKeys.push(this.input.keyboard!.addKey(config.interact));
    });
    this.players.forEach((player, index) => {
      this.treeObstacles.forEach((obstacle) => this.physics.add.collider(player, obstacle));
      this.players.slice(index + 1).forEach((otherPlayer) => this.physics.add.collider(player, otherPlayer));
    });
  }

  private createResources(): void {
    const nodes: Array<{ x: number; y: number; kind: ResourceKind }> = [
      { x: 1120, y: 1030, kind: "wood" }, { x: 980, y: 1340, kind: "wood" },
      { x: 1670, y: 1000, kind: "wood" }, { x: 1750, y: 1330, kind: "wood" },
      { x: 1250, y: 1500, kind: "wood" }, { x: 1600, y: 1440, kind: "wood" },
      { x: 1310, y: 1050, kind: "berry" }, { x: 1650, y: 1210, kind: "berry" },
      { x: 1200, y: 1390, kind: "berry" }, { x: 1780, y: 1160, kind: "berry" },
      { x: 1040, y: 1150, kind: "berry" }, { x: 1560, y: 1550, kind: "berry" }
    ];
    nodes.forEach((node) => {
      const sprite = this.add.image(node.x, node.y, node.kind === "wood" ? "resource-wood" : "resource-berry").setDepth(node.y + 40);
      this.resources.push({ sprite, kind: node.kind });
    });
  }

  private tryInteract(playerIndex: number): void {
    const player = this.players[playerIndex];
    if (!player) return;
    let nearest: ResourceNode | undefined;
    let nearestDistance = 76;
    for (const node of this.resources) {
      const distance = Phaser.Math.Distance.Between(player.x, player.y, node.sprite.x, node.sprite.y);
      if (distance < nearestDistance) { nearest = node; nearestDistance = distance; }
    }
    if (nearest) {
      if (nearest.kind === "wood") { this.wood++; this.showToast("Collected wood."); }
      else { this.berries++; this.showToast("Collected wild berries."); }
      nearest.sprite.destroy();
      this.resources = this.resources.filter((node) => node !== nearest);
      return;
    }
    const campDistance = Phaser.Math.Distance.Between(player.x, player.y, 1450, 1240);
    if (campDistance < 115) {
      if (this.wood >= 5 && this.berries >= 3) {
        this.wood -= 5; this.berries -= 3; this.campLevel++;
        this.showToast(`Camp upgraded to level ${this.campLevel}! New trail unlocked soon.`);
      } else this.showToast(`Camp needs 5 wood + 3 berries. You have ${this.wood} wood, ${this.berries} berries.`);
      return;
    }
    this.showToast("Move close to a resource or return to the campfire to interact.");
  }

  private showToast(message: string): void {
    this.toast.setText(message).setVisible(true);
    this.toastUntil = this.time.now + 2400;
  }
}
