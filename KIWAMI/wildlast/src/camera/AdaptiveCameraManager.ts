import Phaser from "phaser";
export type PlayerPoint = { x: number; y: number };

export class AdaptiveCameraManager {
  private readonly camera: Phaser.Cameras.Scene2D.Camera;
  private targetZoom = 1;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly worldWidth: number,
    private readonly worldHeight: number
  ) {
    this.camera = scene.cameras.main;
    this.camera.setViewport(0, 0, scene.scale.width, scene.scale.height);
    this.camera.setBounds(0, 0, worldWidth, worldHeight);
    this.camera.setBackgroundColor("#111a17");
    this.camera.setRoundPixels(true);
    this.camera.setZoom(1);
    this.camera.centerOn(worldWidth / 2, worldHeight / 2);
    scene.scale.on("resize", this.layout);
  }

  update(points: PlayerPoint[], delta: number): void {
    if (!points.length) return;

    // One shared camera keeps the entire party in a single wide gameplay view.
    const minX = Math.min(...points.map((point) => point.x));
    const maxX = Math.max(...points.map((point) => point.x));
    const minY = Math.min(...points.map((point) => point.y));
    const maxY = Math.max(...points.map((point) => point.y));
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    const padding = 300;
    const groupWidth = Math.max(420, maxX - minX + padding);
    const groupHeight = Math.max(300, maxY - minY + padding);
    const fitX = this.scene.scale.width / groupWidth;
    const fitY = this.scene.scale.height / groupHeight;
    this.targetZoom = Phaser.Math.Clamp(Math.min(fitX, fitY, 1.15), 0.58, 1.15);

    const smoothing = 1 - Math.pow(0.001, Math.max(1, delta) / 1000);
    this.camera.setZoom(Phaser.Math.Linear(this.camera.zoom, this.targetZoom, smoothing));
    this.camera.scrollX = Phaser.Math.Linear(this.camera.scrollX, centerX - this.scene.scale.width / (2 * this.camera.zoom), smoothing);
    this.camera.scrollY = Phaser.Math.Linear(this.camera.scrollY, centerY - this.scene.scale.height / (2 * this.camera.zoom), smoothing);
  }

  private layout = (): void => {
    this.camera.setViewport(0, 0, this.scene.scale.width, this.scene.scale.height);
    this.camera.setBounds(0, 0, this.worldWidth, this.worldHeight);
  };

  getGroupCount(): number { return 1; }
  getGroupLabel(_playerIndex: number): string { return "SHARED WORLD VIEW"; }
}
