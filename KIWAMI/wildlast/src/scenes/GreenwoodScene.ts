import Phaser from "phaser";
import { TouchJoysticks, type MoveVector } from "../input/TouchJoysticks";

type PlayerConfig = {
  name: string;
  color: number;
  keys: string[];
};

const PLAYERS: PlayerConfig[] = [
  { name: "EMBER", color: 0xe5a45f, keys: ["W", "A", "S", "D"] },
  { name: "MOSS", color: 0x91bd83, keys: ["UP", "LEFT", "DOWN", "RIGHT"] },
  { name: "RIVER", color: 0x83b9d5, keys: ["I", "J", "K", "L"] },
  { name: "ASH", color: 0xc5b9d7, keys: ["T", "F", "G", "H"] }
];

export class GreenwoodScene extends Phaser.Scene {
  private players: Phaser.Physics.Arcade.Sprite[] = [];
  private keyboardSets: Phaser.Types.Input.Keyboard.CursorKeys[] = [];
  private keyMaps: Phaser.Input.Keyboard.Key[][] = [];
  private treeObstacles: Phaser.GameObjects.Zone[] = [];
  private touch!: TouchJoysticks;
  private worldLabel!: Phaser.GameObjects.Text;
  private readonly worldWidth = 2400;
  private readonly worldHeight = 1800;

  constructor() {
    super("Greenwood");
  }

  create(): void {
    this.touch = new TouchJoysticks();
    this.createTextures();
    this.createWorld();
    this.createPlayers();
    this.createCamera();
    this.worldLabel = this.add.text(28, 26, "GREENWOOD  /  THE FIRST CLEARING", {
      fontFamily: "monospace",
      fontSize: "14px",
      color: "#e8e2c9",
      backgroundColor: "#18281dcc",
      padding: { x: 10, y: 7 }
    }).setScrollFactor(0).setDepth(1000);
    this.physics.world.setBounds(0, 0, this.worldWidth, this.worldHeight);
    this.scale.on("resize", () => this.cameras.main.setViewport(0, 0, this.scale.width, this.scale.height));
  }

  update(): void {
    this.players.forEach((player, index) => {
      const keys = this.keyMaps[index];
      const touch = this.touch.get(index);
      const vector = this.readInput(keys, touch);
      const length = Math.hypot(vector.x, vector.y);
      const normalized = length > 1 ? { x: vector.x / length, y: vector.y / length } : vector;
      const speed = 185;
      player.setVelocity(normalized.x * speed, normalized.y * speed);
    });
    this.updateSharedCamera();
  }

  private readInput(keys: Phaser.Input.Keyboard.Key[], touch: MoveVector): MoveVector {
    const [up, left, down, right] = keys;
    const keyboard = {
      x: Number(right.isDown) - Number(left.isDown),
      y: Number(down.isDown) - Number(up.isDown)
    };
    const combined = { x: keyboard.x + touch.x, y: keyboard.y + touch.y };
    const length = Math.hypot(combined.x, combined.y);
    return length > 1 ? { x: combined.x / length, y: combined.y / length } : combined;
  }

  private createTextures(): void {
    PLAYERS.forEach((config, index) => {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x20271f, 1).fillRoundedRect(5, 7, 22, 24, 5);
      g.fillStyle(config.color, 1).fillRoundedRect(7, 5, 18, 20, 4);
      g.fillStyle(0xf0d5b0, 1).fillRect(10, 0, 12, 9);
      g.fillStyle(0x44362d, 1).fillRect(9, 1, 14, 4);
      g.fillStyle(0x20271f, 1).fillRect(8, 28, 7, 5).fillRect(18, 28, 7, 5);
      g.fillStyle(0xffffff, 1).fillRect(13, 7, 2, 2).fillRect(19, 7, 2, 2);
      g.generateTexture(`player-${index}`, 32, 36);
      g.destroy();
    });

    const shadow = this.make.graphics({ x: 0, y: 0 });
    shadow.fillStyle(0x101a13, 0.25).fillEllipse(18, 7, 30, 12);
    shadow.generateTexture("soft-shadow", 36, 14);
    shadow.destroy();
  }

  private createWorld(): void {
    const bg = this.add.graphics();
    bg.fillStyle(0x526d43, 1).fillRect(0, 0, this.worldWidth, this.worldHeight);

    // Deterministic meadow texture keeps the prototype asset-free.
    for (let y = 0; y < this.worldHeight; y += 48) {
      for (let x = 0; x < this.worldWidth; x += 48) {
        const seed = (x * 17 + y * 31) % 11;
        bg.fillStyle(seed < 3 ? 0x5a7549 : seed < 6 ? 0x587247 : 0x536f45, 1);
        bg.fillRect(x, y, 46, 46);
        if (seed === 2 || seed === 7) {
          bg.fillStyle(0x80945a, 0.55).fillRect(x + 12, y + 17, 2, 5).fillRect(x + 28, y + 9, 2, 4);
        }
      }
    }

    // Winding pale trail.
    bg.lineStyle(72, 0xb8a47b, 1);
    bg.beginPath();
    bg.moveTo(120, 1320);
    bg.lineTo(520, 1120);
    bg.lineTo(850, 1160);
    bg.lineTo(1120, 850);
    bg.lineTo(1540, 760);
    bg.lineTo(2070, 430);
    bg.strokePath();
    bg.lineStyle(3, 0xd6c49a, 0.25);
    bg.strokePath();

    // Pond with a layered shoreline.
    bg.fillStyle(0x3e593d, 1).fillEllipse(1740, 1240, 570, 390);
    bg.fillStyle(0x477f83, 1).fillEllipse(1740, 1225, 520, 340);
    bg.fillStyle(0x7ca7a0, 0.35).fillEllipse(1660, 1170, 250, 62);

    // Tree clusters are solid obstacles with layered crowns.
    const trees: [number, number, number][] = [
      [280, 300, 1], [430, 380, 1], [680, 260, 1], [970, 300, 1],
      [1280, 260, 1], [1510, 410, 1], [2070, 280, 1], [2200, 620, 1],
      [340, 780, 1], [620, 900, 1], [900, 650, 1], [1240, 980, 1],
      [1480, 1500, 1], [1970, 1510, 1], [2180, 1150, 1], [520, 1500, 1]
    ];
    trees.forEach(([x, y], i) => this.createTree(x, y, i));

    // Camp clearing and a small warm fire ring.
    bg.fillStyle(0x8a8159, 0.45).fillEllipse(1120, 1110, 330, 220);
    bg.fillStyle(0x665744, 1).fillCircle(1120, 1110, 24);
    bg.fillStyle(0xe6a65f, 0.85).fillTriangle(1120, 1075, 1104, 1115, 1135, 1115);
    bg.fillStyle(0xffd78b, 0.85).fillTriangle(1120, 1088, 1112, 1114, 1128, 1114);

    this.physics.world.setBounds(0, 0, this.worldWidth, this.worldHeight);
  }

  private createTree(x: number, y: number, index: number): void {
    const shade = index % 3 === 0 ? 0x304c35 : index % 3 === 1 ? 0x3b5b3b : 0x456541;
    const tree = this.add.container(x, y);
    tree.add(this.add.ellipse(7, 20, 92, 30, 0x1d3024, 0.28));
    tree.add(this.add.rectangle(0, 12, 15, 38, 0x604a34));
    tree.add(this.add.circle(0, -10, 39, shade));
    tree.add(this.add.circle(-18, -3, 25, shade));
    tree.add(this.add.circle(19, -1, 26, shade));
    tree.add(this.add.circle(-10, -25, 17, Phaser.Display.Color.ValueToColor(shade).darken(12).color));
    tree.setDepth(y + 25);
    const obstacle = this.add.zone(x, y + 14, 34, 28);
    this.physics.add.existing(obstacle, true);
    this.treeObstacles.push(obstacle);
  }

  private createPlayers(): void {
    const starts = [
      { x: 1060, y: 1100 }, { x: 1180, y: 1100 },
      { x: 1060, y: 1190 }, { x: 1180, y: 1190 }
    ];
    PLAYERS.forEach((config, index) => {
      const player = this.physics.add.sprite(starts[index].x, starts[index].y, `player-${index}`);
      player.setCollideWorldBounds(true);
      player.setDepth(player.y + 40);
      (player.body as Phaser.Physics.Arcade.Body).setCircle(10, 6, 14);
      player.setMaxVelocity(185, 185);
      player.setDrag(950, 950);
      this.players.push(player);
      this.keyMaps.push(config.keys.map((key) => this.input.keyboard!.addKey(key)));
      const name = this.add.text(0, 0, config.name, {
        fontFamily: "monospace",
        fontSize: "9px",
        color: "#fff4d7",
        stroke: "#253326",
        strokeThickness: 3
      }).setOrigin(0.5, 1);
      name.setDepth(5000);
      player.setData("nameTag", name);
    });

    this.players.forEach((player, index) => {
      this.treeObstacles.forEach((obstacle) => this.physics.add.collider(player, obstacle));
      this.players.slice(index + 1).forEach((otherPlayer) => this.physics.add.collider(player, otherPlayer));
    });
  }

  private createCamera(): void {
    const camera = this.cameras.main;
    camera.setBounds(0, 0, this.worldWidth, this.worldHeight);
    camera.setZoom(1);

  }

  private updateSharedCamera(): void {
    if (!this.players.length) return;
    let x = 0;
    let y = 0;
    this.players.forEach((player) => {
      x += player.x;
      y += player.y;
      const tag = player.getData("nameTag") as Phaser.GameObjects.Text | undefined;
      tag?.setPosition(player.x, player.y - 22);
      player.setDepth(player.y + 40);
    });
    x /= this.players.length;
    y /= this.players.length;

    const spread = Math.max(...this.players.map((player) => Phaser.Math.Distance.Between(x, y, player.x, player.y)));
    const targetZoom = Phaser.Math.Clamp(1.12 - spread / 1050, 0.72, 1.12);
    const camera = this.cameras.main;
    camera.setZoom(Phaser.Math.Linear(camera.zoom, targetZoom, 0.035));
    camera.scrollX = Phaser.Math.Linear(camera.scrollX, x - camera.width / (2 * camera.zoom), 0.055);
    camera.scrollY = Phaser.Math.Linear(camera.scrollY, y - camera.height / (2 * camera.zoom), 0.055);
    this.worldLabel.setText(`GREENWOOD  /  GROUP SPREAD ${Math.round(spread)}`);
  }
}
