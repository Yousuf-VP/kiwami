import Phaser from "phaser";
import { TouchJoysticks, type MoveVector } from "../input/TouchJoysticks";
import { AdaptiveCameraManager } from "../camera/AdaptiveCameraManager";

type PlayerConfig = { name: string; color: number; keys: string[] };
const PLAYERS: PlayerConfig[] = [
  { name: "EMBER", color: 0xe5a45f, keys: ["W", "A", "S", "D"] },
  { name: "MOSS", color: 0x91bd83, keys: ["UP", "LEFT", "DOWN", "RIGHT"] },
  { name: "RIVER", color: 0x83b9d5, keys: ["I", "J", "K", "L"] },
  { name: "ASH", color: 0xc5b9d7, keys: ["T", "F", "G", "H"] }
];

export class GreenwoodScene extends Phaser.Scene {
  private players: Phaser.Physics.Arcade.Sprite[] = [];
  private keyMaps: Phaser.Input.Keyboard.Key[][] = [];
  private treeObstacles: Phaser.GameObjects.Zone[] = [];
  private touch!: TouchJoysticks;
  private cameraManager!: AdaptiveCameraManager;
  private worldLabel!: Phaser.GameObjects.Text;
  private readonly worldWidth = 3000;
  private readonly worldHeight = 2200;

  constructor() { super("Greenwood"); }

  create(): void {
    this.touch = new TouchJoysticks();
    this.createTextures();
    this.createWorld();
    this.createPlayers();
    this.cameraManager = new AdaptiveCameraManager(this, this.worldWidth, this.worldHeight);
    this.worldLabel = this.add.text(18, 18, "GREENWOOD  /  4 EXPLORERS", {
      fontFamily: "monospace", fontSize: "12px", color: "#f0ead6",
      backgroundColor: "#18281dcc", padding: { x: 9, y: 6 }
    }).setScrollFactor(0).setDepth(10000);
    this.cameras.main.ignore(this.worldLabel);
    this.cameras.cameras.slice(1).forEach((camera) => camera.ignore(this.worldLabel));
    this.physics.world.setBounds(0, 0, this.worldWidth, this.worldHeight);
    this.scale.on("resize", () => this.cameras.cameras.forEach((camera) => camera.setBounds(0, 0, this.worldWidth, this.worldHeight)));
  }

  update(_time: number, delta: number): void {
    this.players.forEach((player, index) => {
      const [up, left, down, right] = this.keyMaps[index];
      const touch = this.touch.get(index);
      const keyboard = {
        x: Number(right.isDown) - Number(left.isDown),
        y: Number(down.isDown) - Number(up.isDown)
      };
      const vector = this.normalize({ x: keyboard.x + touch.x, y: keyboard.y + touch.y });
      player.setVelocity(vector.x * 185, vector.y * 185);
      player.setDepth(player.y + 40);
    });
    this.cameraManager.update(this.players.map((player) => ({ x: player.x, y: player.y })), delta);
    this.worldLabel.setText(`GREENWOOD  /  ${this.cameraManager.getGroupCount()} VIEW ${this.cameraManager.getGroupCount() === 1 ? "GROUP" : "GROUPS"}`);
    this.players.forEach((player) => {
      const tag = player.getData("nameTag") as Phaser.GameObjects.Text | undefined;
      tag?.setPosition(player.x, player.y - 22);
    });
  }

  private normalize(vector: MoveVector): MoveVector {
    const length = Math.hypot(vector.x, vector.y);
    return length > 1 ? { x: vector.x / length, y: vector.y / length } : vector;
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
  }

  private createWorld(): void {
    const bg = this.add.graphics();
    bg.fillStyle(0x526d43, 1).fillRect(0, 0, this.worldWidth, this.worldHeight);
    for (let y = 0; y < this.worldHeight; y += 48) {
      for (let x = 0; x < this.worldWidth; x += 48) {
        const seed = (x * 17 + y * 31) % 11;
        bg.fillStyle(seed < 3 ? 0x5a7549 : seed < 6 ? 0x587247 : 0x536f45, 1).fillRect(x, y, 46, 46);
        if (seed === 2 || seed === 7) {
          bg.fillStyle(0x80945a, 0.55).fillRect(x + 12, y + 17, 2, 5).fillRect(x + 28, y + 9, 2, 4);
        }
      }
    }
    bg.lineStyle(72, 0xb8a47b, 1).beginPath();
    bg.moveTo(120, 1680).lineTo(520, 1480).lineTo(850, 1520).lineTo(1120, 1210).lineTo(1540, 1120).lineTo(2070, 790).lineTo(2800, 420).strokePath();
    bg.fillStyle(0x3e593d, 1).fillEllipse(2200, 1550, 620, 420);
    bg.fillStyle(0x477f83, 1).fillEllipse(2200, 1535, 570, 370);
    bg.fillStyle(0x7ca7a0, 0.35).fillEllipse(2110, 1480, 270, 70);
    bg.fillStyle(0x8a8159, 0.45).fillEllipse(1450, 1250, 350, 230);
    bg.fillStyle(0x665744, 1).fillCircle(1450, 1250, 24);
    bg.fillStyle(0xe6a65f, 0.85).fillTriangle(1450, 1215, 1434, 1255, 1465, 1255);
    bg.fillStyle(0xffd78b, 0.85).fillTriangle(1450, 1228, 1442, 1254, 1458, 1254);

    const trees: [number, number][] = [
      [280, 300], [430, 380], [680, 260], [970, 300], [1280, 260], [1510, 410],
      [2070, 280], [2600, 620], [340, 980], [620, 1100], [900, 850], [1240, 1380],
      [1780, 1850], [2270, 1840], [2680, 1350], [520, 1850], [2900, 1900], [1000, 2050]
    ];
    trees.forEach(([x, y], index) => this.createTree(x, y, index));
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
      { x: 1390, y: 1220 }, { x: 1510, y: 1220 },
      { x: 1390, y: 1310 }, { x: 1510, y: 1310 }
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
        fontFamily: "monospace", fontSize: "9px", color: "#fff4d7",
        stroke: "#253326", strokeThickness: 3
      }).setOrigin(0.5, 1).setDepth(5000);
      player.setData("nameTag", name);
    });
    this.players.forEach((player, index) => {
      this.treeObstacles.forEach((obstacle) => this.physics.add.collider(player, obstacle));
      this.players.slice(index + 1).forEach((otherPlayer) => this.physics.add.collider(player, otherPlayer));
    });
  }
}
