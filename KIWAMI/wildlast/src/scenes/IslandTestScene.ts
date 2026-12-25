import Phaser from "phaser";

type Direction = "down" | "left" | "right" | "up";

export class IslandTestScene extends Phaser.Scene {
  private readonly tile = 32;
  private readonly chunkTiles = 16;
  private readonly chunks = 3;
  private readonly mapTiles = this.chunkTiles * this.chunks;
  private readonly worldSize = this.mapTiles * this.tile;
  private hero!: Phaser.Physics.Arcade.Sprite;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private status!: Phaser.GameObjects.Text;
  private help!: Phaser.GameObjects.Text;
  private movePointer: { id: number; x: number; y: number } | null = null;
  private move = new Phaser.Math.Vector2();
  private facing: Direction = "down";
  private rng = 9173;
  private landMask: boolean[][] = [];
  private readonly speed = 150;

  constructor() { super("IslandTest"); }

  preload(): void {
    const base = "./assets/pack/assets/";
    this.load.spritesheet("greenwood-ground", base + "tilesets/greenwood-terrain.png", { frameWidth: 32, frameHeight: 32 });
    this.load.spritesheet("greenwood-water", base + "tilesets/greenwood-water.png", { frameWidth: 32, frameHeight: 32 });
    this.load.spritesheet("rowan", base + "characters/rowan.png", { frameWidth: 64, frameHeight: 64 });
    this.load.image("oak-trunk", base + "biomes/greenwood/trees/tree-oak-trunk.png");
    this.load.image("oak-canopy", base + "biomes/greenwood/trees/tree-oak-canopy.png");
    this.load.image("pine-trunk", base + "biomes/greenwood/trees/tree-pine-trunk.png");
    this.load.image("pine-canopy", base + "biomes/greenwood/trees/tree-pine-canopy.png");
    this.load.image("rock-small", base + "biomes/greenwood/rocks/rock-small.png");
    this.load.image("rock-large", base + "biomes/greenwood/rocks/rock-large.png");
    this.load.image("bush-berry", base + "biomes/greenwood/vegetation/bush-berry.png");
    this.load.image("grass-tuft", base + "biomes/greenwood/vegetation/grass-tuft.png");
    this.load.image("cottage", base + "biomes/greenwood/buildings/house-cottage.png");
  }

  create(): void {
    this.physics.world.setBounds(0, 0, this.worldSize, this.worldSize);
    this.createLandMask();
    this.drawIsland();
    this.createDecor();
    this.createHero();
    this.createHud();
    this.cameras.main.setBounds(0, 0, this.worldSize, this.worldSize);
    this.cameras.main.startFollow(this.hero, true, 0.12, 0.12);
    this.cameras.main.setZoom(Math.min(2.3, Math.max(1.45, this.scale.width / 620)));
    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("pointerup", this.onPointerUp, this);
    this.scale.on("resize", (size: Phaser.Structs.Size) => {
      this.cameras.main.setZoom(Math.min(2.3, Math.max(1.45, size.width / 620)));
      this.status.setPosition(14, 14);
      this.help.setPosition(size.width / 2, size.height - 18);
    });
    this.showStatus("GREENWOOD ISLAND · 3 × 3 CHUNKS · ROWAN READY");
  }

  update(_time: number, delta: number): void {
    const k = this.keys;
    let dx = Number(k.D.isDown || this.cursors.right.isDown) - Number(k.A.isDown || this.cursors.left.isDown);
    let dy = Number(k.S.isDown || this.cursors.down.isDown) - Number(k.W.isDown || this.cursors.up.isDown);
    dx += this.move.x;
    dy += this.move.y;
    const v = new Phaser.Math.Vector2(dx, dy);
    if (v.length() > 1) v.normalize();

    const nextX = this.hero.x + v.x * this.speed * delta / 1000;
    const nextY = this.hero.y + v.y * this.speed * delta / 1000;
    if (v.lengthSq() > 0.001) {
      if (Math.abs(v.x) > Math.abs(v.y)) this.facing = v.x < 0 ? "left" : "right";
      else this.facing = v.y < 0 ? "up" : "down";
      if (this.isLand(nextX, this.hero.y)) this.hero.x = nextX;
      if (this.isLand(this.hero.x, nextY)) this.hero.y = nextY;
      this.playHeroAnim("walk");
    } else {
      this.playHeroAnim("idle");
    }
    this.hero.setDepth(this.hero.y + 50);
  }

  private createLandMask(): void {
    const center = (this.mapTiles - 1) / 2;
    this.landMask = Array.from({ length: this.mapTiles }, (_, y) =>
      Array.from({ length: this.mapTiles }, (_, x) => {
        const nx = (x - center) / (center * 0.91);
        const ny = (y - center) / (center * 0.82);
        return nx * nx + ny * ny < 1 && this.hashNoise(x, y) > -0.12;
      })
    );
    // Keep a broad, continuous center so the island never breaks into separate pieces.
    for (let y = 5; y < this.mapTiles - 5; y++) {
      for (let x = 5; x < this.mapTiles - 5; x++) {
        const nx = (x - center) / (center * 0.91);
        const ny = (y - center) / (center * 0.82);
        if (nx * nx + ny * ny < 0.72) this.landMask[y][x] = true;
      }
    }
  }

  private hashNoise(x: number, y: number): number {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return (n - Math.floor(n)) * 2 - 1;
  }

  private isLand(worldX: number, worldY: number): boolean {
    const x = Math.floor(worldX / this.tile);
    const y = Math.floor(worldY / this.tile);
    return !!this.landMask[y]?.[x];
  }

  private drawIsland(): void {
    const ocean = this.add.graphics().setDepth(-1000);
    ocean.fillStyle(0x193d4b).fillRect(0, 0, this.worldSize, this.worldSize);
    // Animated water atlas: 16 Wang masks, four frames per mask.
    for (let y = 0; y < this.mapTiles; y++) {
      for (let x = 0; x < this.mapTiles; x++) {
        if (this.landMask[y][x]) continue;
        const mask =
          (this.landMask[y - 1]?.[x - 1] ? 1 : 0) |
          (this.landMask[y - 1]?.[x + 1] ? 2 : 0) |
          (this.landMask[y + 1]?.[x - 1] ? 4 : 0) |
          (this.landMask[y + 1]?.[x + 1] ? 8 : 0);
        const frame = mask + 16 * ((x + y) % 4);
        this.add.image(x * this.tile + 16, y * this.tile + 16, "greenwood-water", frame).setDepth(-900 + y);
      }
    }
    for (let y = 0; y < this.mapTiles; y++) {
      for (let x = 0; x < this.mapTiles; x++) {
        if (!this.landMask[y][x]) continue;
        const frame = (x * 7 + y * 11 + (x * y) % 5) % 8;
        this.add.image(x * this.tile + 16, y * this.tile + 16, "greenwood-ground", frame).setDepth(-500 + y * 0.001);
      }
    }
    // Sandy beach rim from the pack's ground tiles, with a soft edge made from small ground patches.
    for (let y = 1; y < this.mapTiles - 1; y++) {
      for (let x = 1; x < this.mapTiles - 1; x++) {
        if (!this.landMask[y][x]) continue;
        const edge = !this.landMask[y - 1][x] || !this.landMask[y + 1][x] || !this.landMask[y][x - 1] || !this.landMask[y][x + 1];
        if (edge) this.add.image(x * this.tile + 16, y * this.tile + 16, "greenwood-ground", 1).setAlpha(0.42).setDepth(-400);
      }
    }
  }

  private createDecor(): void {
    let seed = 11;
    const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const centerX = this.worldSize / 2;
    const centerY = this.worldSize / 2;
    for (let i = 0; i < 92; i++) {
      const tx = 4 + Math.floor(random() * (this.mapTiles - 8));
      const ty = 4 + Math.floor(random() * (this.mapTiles - 8));
      if (!this.isLand(tx * this.tile, ty * this.tile)) continue;
      const x = tx * this.tile + 16;
      const y = ty * this.tile + 16;
      if (Phaser.Math.Distance.Between(x, y, centerX, centerY) < 125) continue;
      const tree = random() > 0.35;
      if (tree) {
        const trunk = this.add.image(x, y + 8, random() > 0.5 ? "oak-trunk" : "pine-trunk").setOrigin(0.5, 0.9).setDepth(y + 10);
        const canopy = this.add.image(x, y - 15, random() > 0.5 ? "oak-canopy" : "pine-canopy").setOrigin(0.5, 0.8).setDepth(y + 30);
        trunk.setScale(0.8 + random() * 0.35);
        canopy.setScale(0.8 + random() * 0.35);
      } else {
        const key = random() > 0.5 ? "rock-small" : "bush-berry";
        this.add.image(x, y, key).setOrigin(0.5, 0.85).setDepth(y + 20).setScale(0.8 + random() * 0.45);
      }
    }
    // Distinct landmarks make the center easy to recognize during the movement test.
    this.add.image(centerX + 205, centerY - 100, "cottage").setOrigin(0.5, 0.85).setDepth(centerY - 60).setScale(1.15);
    for (let i = 0; i < 32; i++) {
      const tx = 6 + Math.floor(random() * (this.mapTiles - 12));
      const ty = 6 + Math.floor(random() * (this.mapTiles - 12));
      if (this.isLand(tx * this.tile, ty * this.tile)) {
        this.add.image(tx * this.tile + 16, ty * this.tile + 16, "grass-tuft").setDepth(ty * this.tile + 8).setScale(0.7 + random() * 0.5);
      }
    }
  }

  private createHero(): void {
    this.hero = this.physics.add.sprite(this.worldSize / 2, this.worldSize / 2, "rowan", 0);
    this.hero.setOrigin(32 / 64, 57 / 64);
    this.hero.setDepth(this.hero.y + 50);
    this.hero.setCollideWorldBounds(true);
    this.hero.body!.setSize(16, 12).setOffset(24, 45);
    this.createHeroAnimations();
    this.hero.play("rowan-idle-down");
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.keys = {
      W: this.input.keyboard!.addKey("W"),
      A: this.input.keyboard!.addKey("A"),
      S: this.input.keyboard!.addKey("S"),
      D: this.input.keyboard!.addKey("D")
    };
  }

  private createHeroAnimations(): void {
    const directions: Direction[] = ["down", "left", "right", "up"];
    directions.forEach((direction, row) => {
      this.anims.create({
        key: "rowan-idle-" + direction,
        frames: this.anims.generateFrameNumbers("rowan", { frames: [row * 6, row * 6 + 1, row * 6 + 2, row * 6 + 3] }),
        frameRate: 5,
        repeat: -1
      });
      this.anims.create({
        key: "rowan-walk-" + direction,
        frames: this.anims.generateFrameNumbers("rowan", { start: (4 + row) * 6, end: (4 + row) * 6 + 5 }),
        frameRate: 10,
        repeat: -1
      });
    });
  }

  private playHeroAnim(action: "idle" | "walk"): void {
    const key = "rowan-" + action + "-" + this.facing;
    if (this.hero.anims.currentAnim?.key !== key) this.hero.play(key, true);
  }

  private createHud(): void {
    this.status = this.add.text(14, 14, "LOADING ISLAND…", {
      fontFamily: "monospace", fontSize: "12px", color: "#f1efd9",
      backgroundColor: "#10241dcc", padding: { x: 12, y: 9 }
    }).setScrollFactor(0).setDepth(10000);
    this.help = this.add.text(this.scale.width / 2, this.scale.height - 18,
      "MOVE  WASD / ARROWS  ·  MOBILE: TOUCH LEFT HALF TO MOVE",
      { fontFamily: "monospace", fontSize: "10px", color: "#f1efd9",
        backgroundColor: "#10241dcc", padding: { x: 10, y: 7 } })
      .setOrigin(0.5, 1).setScrollFactor(0).setDepth(10000);
  }

  private showStatus(message: string): void { this.status.setText(message); }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (pointer.y < 70 && pointer.x < 80) return;
    if (pointer.x < this.scale.width * 0.65) {
      this.movePointer = { id: pointer.id, x: pointer.x, y: pointer.y };
      this.updatePointerMove(pointer);
    }
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void { this.updatePointerMove(pointer); }

  private updatePointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.movePointer || this.movePointer.id !== pointer.id) return;
    const dx = pointer.x - this.movePointer.x;
    const dy = pointer.y - this.movePointer.y;
    const length = Math.max(1, Math.hypot(dx, dy));
    this.move.set(dx / length * Math.min(1, length / 34), dy / length * Math.min(1, length / 34));
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    if (this.movePointer?.id === pointer.id) {
      this.movePointer = null;
      this.move.set(0, 0);
    }
  }
}
