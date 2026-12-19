import * as THREE from "three";

/** Animated panoramic spectator GIF mapped around the inside of the arena bowl. */
export class CrowdLoop {
  group = new THREE.Group();
  boost = 0;
  private texture: THREE.CanvasTexture;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private image = new Image();
  private ready = false;
  private elapsed = 0;
  private pulse = 0;

  constructor(radius = 18.8, centerY = 3.35, height = 4.5) {
    this.canvas = document.createElement("canvas");
    this.canvas.width = 768;
    this.canvas.height = 252;
    const context = this.canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("Could not create spectator canvas");
    this.ctx = context;
    this.ctx.fillStyle = "#101827";
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.wrapS = THREE.RepeatWrapping;
    this.texture.wrapT = THREE.ClampToEdgeWrapping;
    this.texture.anisotropy = 2;

    // A cylinder with its inner face visible creates one continuous 360° crowd band.
    const geometry = new THREE.CylinderGeometry(radius, radius, height, 160, 1, true);
    const material = new THREE.MeshBasicMaterial({
      map: this.texture,
      side: THREE.BackSide,
      color: 0xffffff,
      toneMapped: false,
    });
    const band = new THREE.Mesh(geometry, material);
    band.position.y = centerY;
    band.renderOrder = 2;
    band.frustumCulled = false;
    this.group.add(band);

    // The source is a tiny animated GIF stored as base64 text in /public.
    // Decode locally so no third-party host or large network asset is needed.
    void fetch("./crowd-loop.gif.b64")
      .then((response) => {
        if (!response.ok) throw new Error(`Crowd asset request failed: ${response.status}`);
        return response.text();
      })
      .then((encoded) => {
        const binary = atob(encoded.trim());
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        const blob = new Blob([bytes], { type: "image/gif" });
        const url = URL.createObjectURL(blob);
        this.image.onload = () => {
          this.ready = true;
          this.drawFrame();
          URL.revokeObjectURL(url);
        };
        this.image.onerror = () => {
          URL.revokeObjectURL(url);
          console.error("LIVEBOX spectator GIF could not be decoded");
        };
        this.image.src = url;
      })
      .catch((error) => console.error("LIVEBOX spectator GIF failed to load:", error));
  }

  private drawFrame() {
    if (!this.ready) return;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    // Drawing the animated Image repeatedly samples its current GIF frame.
    this.ctx.drawImage(this.image, 0, 0, this.canvas.width, this.canvas.height);
    this.texture.needsUpdate = true;
  }

  react(amount: number) {
    this.boost = Math.min(2, Math.max(this.boost, amount));
  }

  update(dt: number, _time: number, _intensity: number) {
    this.elapsed += dt;
    this.boost = Math.max(0, this.boost - dt * 0.55);
    // Upload at 5 FPS to keep the animated panorama inexpensive.
    if (this.elapsed >= 0.2) {
      this.elapsed = 0;
      this.drawFrame();
    }
  }
}
