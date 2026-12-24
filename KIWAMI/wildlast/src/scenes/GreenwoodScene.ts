import Phaser from "phaser";
import { TouchJoysticks, type MoveVector } from "../input/TouchJoysticks";
import { AdaptiveCameraManager } from "../camera/AdaptiveCameraManager";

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
    this.createResources();
    this.createLighting();
    this.cameraManager = new AdaptiveCameraManager(this, this.worldWidth, this.worldHeight);
    this.worldLabel = this.add.text(18, 18, "GREENWOOD  /  DAY 01", {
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
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.removeEventListener("wildlast:start", this.onWorldStart));
  }

  private onTouchInteract = (): void => { this.tryInteract(0); };
  private onWorldStart = (event: Event): void => {
    const seed = (event as CustomEvent<{seed:string}>).detail?.seed || "WILDLAST";
    this.scene.restart({ seed });
  };
  private hashSeed(seed:string):number { let h=2166136261; for(let i=0;i<seed.length;i++){h^=seed.charCodeAt(i);h=Math.imul(h,16777619);} return h>>>0 || 1; }
  private rand():number { let t=this.randomState+=0x6D2B79F5; t=Math.imul(t^t>>>15,t|1); t^=t+Math.imul(t^t>>>7,t|61); return ((t^t>>>14)>>>0)/4294967296; }
  private onWorldStart = (event: Event): void => {
    const seed = (event as CustomEvent<{seed:string}>).detail?.seed || "WILDLAST";
    this.scene.restart({ seed });
  };
  private hashSeed(seed:string):number { let h=2166136261; for(let i=0;i<seed.length;i++){h^=seed.charCodeAt(i);h=Math.imul(h,16777619);} return h>>>0 || 1; }
  private rand():number { let t=this.randomState+=0x6D2B79F5; t=Math.imul(t^t>>>15,t|1); t^=t+Math.imul(t^t>>>7,t|61); return ((t^t>>>14)>>>0)/4294967296; }

  update(_time: number, delta: number): void {
    this.players.forEach((player, index) => {
      const [up, left, down, right] = this.keyMaps[index];
      if (Phaser.Input.Keyboard.JustDown(this.actionKeys[index])) this.tryInteract(index);
      const touch = this.touch.get(index);
      const keyboard = { x: Number(right.isDown) - Number(left.isDown), y: Number(down.isDown) - Number(up.isDown) };
      const vector = this.normalize({ x: keyboard.x + touch.x, y: keyboard.y + touch.y });
      player.setVelocity(vector.x * 165, vector.y * 165);
      player.setDepth(player.y + 40);
      if (vector.x !== 0 || vector.y !== 0) {
        player.anims.play(`walk-${index}`, true);
        if (Math.abs(vector.x) > Math.abs(vector.y)) player.setFlipX(vector.x < 0);
      } else player.anims.play(`idle-${index}`, true);
    });
    this.cameraManager.update(this.players.map((player) => ({ x: player.x, y: player.y })), delta);
    this.dayClock += delta;
    if (this.lighting) this.lighting.setAlpha(0.12 + (0.5 + 0.5 * Math.sin(this.dayClock / 18000)) * 0.22);
    this.dayClock += delta;
    if (this.lighting) this.lighting.setAlpha(0.12 + (0.5 + 0.5 * Math.sin(this.dayClock / 18000)) * 0.22);
    this.worldLabel.setText(`GREENWOOD  /  ${this.cameraManager.getGroupCount()} CAMERA GROUP${this.cameraManager.getGroupCount() === 1 ? "" : "S"}`);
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
      for (let frame = 0; frame < 3; frame++) {
        const g = this.make.graphics({ x: 0, y: 0 });
        const bob = frame === 1 ? 1 : frame === 2 ? -1 : 0;
        // Chunky 16-bit-inspired explorer sprite, drawn on a strict pixel grid.
        g.fillStyle(0x263324, 1).fillRect(7, 32 + bob, 18, 5);
        g.fillStyle(config.dark, 1).fillRect(8, 19 + bob, 16, 14);
        g.fillStyle(config.color, 1).fillRect(7, 18 + bob, 18, 12);
        g.fillStyle(0xf0c99d, 1).fillRect(9, 5 + bob, 14, 13);
        g.fillStyle(0x49392d, 1).fillRect(8, 3 + bob, 16, 6);
        g.fillStyle(0x2b3029, 1).fillRect(7, 7 + bob, 3, 7).fillRect(22, 7 + bob, 3, 7);
        g.fillStyle(0xffffff, 1).fillRect(12, 10 + bob, 2, 2).fillRect(19, 10 + bob, 2, 2);
        g.fillStyle(0x49392d, 1).fillRect(13, 14 + bob, 6, 1);
        g.fillStyle(config.dark, 1).fillRect(8, 31 + bob, 7, frame === 1 ? 5 : 4).fillRect(18, 31 + bob, 7, frame === 2 ? 5 : 4);
        g.fillStyle(0xe8d8b4, 1).fillRect(5, 20 + bob, 3, 8).fillRect(24, 20 + bob, 3, 8);
        g.generateTexture(`player-${index}-${frame}`, 32, 40);
        g.destroy();
      }
      this.anims.create({ key: `idle-${index}`, frames: [{ key: `player-${index}-0` }], frameRate: 1, repeat: -1 });
      this.anims.create({ key: `walk-${index}`, frames: [1, 0, 2, 0].map((frame) => ({ key: `player-${index}-${frame}` })), frameRate: 8, repeat: -1 });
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

  private createWorld(): void {
    const bg = this.add.graphics();
    bg.fillStyle(0x506c43, 1).fillRect(0, 0, this.worldWidth, this.worldHeight);
    for (let y = 0; y < this.worldHeight; y += 32) {
      for (let x = 0; x < this.worldWidth; x += 32) {
        const biome = this.getBiome(x, y);
        const roll = this.rand();
        const color = biome === 0 ? (roll < .5 ? 0x58794a : 0x4c6b40) : biome === 1 ? (roll < .5 ? 0xc3b985 : 0xd0c596) : biome === 2 ? (roll < .5 ? 0x7d9caa : 0x6d8997) : (roll < .5 ? 0x465e4a : 0x3d5545);
        const seed = Math.floor(roll * 17);
        bg.fillStyle(color, 1).fillRect(x, y, 32, 32);
        bg.fillStyle(0x354f35, 0.18).fillRect(x, y + 29, 32, 3);
        if (seed === 2 || seed === 11 || seed === 15) { bg.fillStyle(0x91a96a, 0.8).fillRect(x + 7, y + 8, 3, 3).fillRect(x + 20, y + 19, 2, 3); bg.fillStyle(0x344f36, 0.45).fillRect(x + 12, y + 24, 4, 2); }
        if (seed === 6 || seed === 13) { bg.fillStyle(0xb6b978, 0.8).fillRect(x + 22, y + 7, 3, 3); bg.fillStyle(0x718e53, 1).fillRect(x + 23, y + 5, 1, 2); }
      }
    }
    // Winding dirt trail, biome landmarks and a small lake.
    bg.fillStyle(0xb59a6c, 1);
    bg.fillPoints([{ x: 95, y: 1690 }, { x: 500, y: 1460 }, { x: 850, y: 1500 }, { x: 1120, y: 1210 }, { x: 1550, y: 1110 }, { x: 2080, y: 780 }, { x: 2820, y: 410 }, { x: 2820, y: 475 }, { x: 2080, y: 845 }, { x: 1560, y: 1175 }, { x: 1150, y: 1270 }, { x: 880, y: 1560 }, { x: 520, y: 1525 }, { x: 125, y: 1750 }], true);
    bg.fillStyle(0x2c514b, 1).fillRect(1944, 1384, 512, 332);
    bg.fillStyle(0x477e72, 1).fillRect(1960, 1400, 480, 300);
    bg.fillStyle(0x60998a, 1).fillRect(1980, 1420, 440, 260);
    bg.fillStyle(0x8ab6a0, 0.8).fillRect(2010, 1440, 110, 5).fillRect(2190, 1500, 150, 5).fillRect(2040, 1610, 90, 4);
    bg.fillStyle(0xc0cba0, 0.55).fillRect(2080, 1470, 30, 3).fillRect(2310, 1570, 38, 3);
    bg.fillStyle(0x6d5a3d, 1).fillRect(1380, 1180, 150, 110);
    bg.fillStyle(0x463a2c, 1).fillRect(1400, 1200, 110, 70);
    bg.fillStyle(0xe8a75f, 1).fillRect(1448, 1216, 14, 30);
    bg.fillStyle(0xffdc94, 1).fillRect(1452, 1208, 6, 20);

    // Distant mountain/cliff boundary makes the generated world feel large but finite.
    bg.fillStyle(0x27372d,1).fillRect(0,0,this.worldWidth,34).fillRect(0,this.worldHeight-34,this.worldWidth,34).fillRect(0,0,34,this.worldHeight).fillRect(this.worldWidth-34,0,34,this.worldHeight);
    bg.fillStyle(0x27372d,1).fillRect(0,0,this.worldWidth,34).fillRect(0,this.worldHeight-34,this.worldWidth,34).fillRect(0,0,34,this.worldHeight).fillRect(this.worldWidth-34,0,34,this.worldHeight);
    const trees: [number, number][] = [
      [280, 300], [430, 380], [680, 260], [970, 300], [1280, 260], [1510, 410],
      [2070, 280], [2600, 620], [340, 980], [620, 1100], [900, 850], [1240, 1380],
      [1780, 1850], [2270, 1840], [2680, 1350], [520, 1850], [2900, 1900], [1000, 2050],
      [750, 650], [1850, 520], [2450, 980], [1650, 1650], [300, 1450], [2800, 1150],
      ...Array.from({length:90},()=>[180+Math.floor(this.rand()*(this.worldWidth-360)),180+Math.floor(this.rand()*(this.worldHeight-360))] as [number,number])
    ];
    trees.forEach(([x, y], index) => this.createTree(x, y, index));
    this.physics.world.setBounds(0, 0, this.worldWidth, this.worldHeight);
  }

  private getBiome(x:number,y:number):number {
    const nx=x/this.worldWidth, ny=y/this.worldHeight;
    if(nx>.66 && ny<.48) return 1; // sun-baked highlands
    if(nx<.34 && ny>.58) return 2; // frost basin
    if(nx>.58 && ny>.58) return 3; // hollow marsh
    return 0; // Greenwood
  }

  private createLighting():void {
    this.lighting=this.add.graphics().setDepth(15000).setScrollFactor(0);
    this.lighting.fillStyle(0x101a30,0.22).fillRect(0,0,this.scale.width,this.scale.height);
    this.scale.on("resize",()=>{this.lighting.clear();this.lighting.fillStyle(0x101a30,0.22).fillRect(0,0,this.scale.width,this.scale.height);});
    this.cameras.cameras.forEach(camera=>camera.ignore(this.lighting));
  }

  private getBiome(x:number,y:number):number {
    const nx=x/this.worldWidth, ny=y/this.worldHeight;
    if(nx>.66 && ny<.48) return 1;
    if(nx<.34 && ny>.58) return 2;
    if(nx>.58 && ny>.58) return 3;
    return 0;
  }

  private createLighting():void {
    this.lighting=this.add.graphics().setDepth(15000).setScrollFactor(0);
    this.lighting.fillStyle(0x101a30,0.22).fillRect(0,0,this.scale.width,this.scale.height);
    this.scale.on("resize",()=>{this.lighting.clear();this.lighting.fillStyle(0x101a30,0.22).fillRect(0,0,this.scale.width,this.scale.height);});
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
    tree.setDepth(y + 25);
    const obstacle = this.add.zone(x, y + 18, 34, 26);
    this.physics.add.existing(obstacle, true);
    this.treeObstacles.push(obstacle);
  }

  private createPlayers(): void {
    const starts = [{ x: 1390, y: 1220 }, { x: 1510, y: 1220 }, { x: 1390, y: 1310 }, { x: 1510, y: 1310 }];
    PLAYERS.forEach((config, index) => {
      const player = this.physics.add.sprite(starts[index].x, starts[index].y, `player-${index}-0`);
      player.setCollideWorldBounds(true).setDepth(player.y + 40).setSize(18, 16).setOffset(7, 22);
      player.setMaxVelocity(165, 165);
      player.setDrag(900, 900);
      this.players.push(player);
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
      const sprite = this.add.image(node.x, node.y, node.kind === "wood" ? "resource-wood" : "resource-berry").setDepth(node.y + 5);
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
