import * as THREE from "three";

/** Lightweight animated 360-degree crowd band. The GIF is decoded by the browser
 * and copied to a small canvas at ~5 FPS, avoiding per-frame texture uploads. */
export class CrowdLoop {
  group = new THREE.Group();
  boost = 0;
  private image = new Image();
  private canvas = document.createElement("canvas");
  private ctx = this.canvas.getContext("2d")!;
  private texture: THREE.CanvasTexture;
  private material: THREE.MeshBasicMaterial;
  private uploadTimer = 0;
  private ready = false;

  constructor(radius = 18.7, centerY = 3.45, height = 4.6) {
    this.canvas.width = 384;
    this.canvas.height = 126;
    this.ctx.fillStyle = "#101827";
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.wrapS = THREE.RepeatWrapping;
    this.texture.offset.x = 0.5;
    this.texture.anisotropy = 2;
    this.material = new THREE.MeshBasicMaterial({
      map: this.texture,
      side: THREE.BackSide,
      toneMapped: false,
    });

    const shell = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, height, 128, 1, true),
      this.material
    );
    shell.position.y = centerY;
    shell.frustumCulled = false;
    this.group.add(shell);

    void this.loadGif();
  }

  private async loadGif() {
    try {
      const response = await fetch("./crowd-loop.gif.b64", { cache: "force-cache" });
      if (!response.ok) throw new Error("Crowd GIF asset unavailable");
      const encoded = (await response.text()).trim();
      const binary = atob(encoded);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const blobUrl = URL.createObjectURL(new Blob([bytes], { type: "image/gif" }));
      this.image.onload = () => {
        this.ctx.drawImage(this.image, 0, 0, this.canvas.width, this.canvas.height);
        this.texture.needsUpdate = true;
        this.ready = true;
        URL.revokeObjectURL(blobUrl);
      };
      this.image.onerror = () => URL.revokeObjectURL(blobUrl);
      this.image.src = blobUrl;
    } catch (error) {
      console.warn("LIVEBOX crowd loop could not load:", error);
    }
  }

  react(amount: number) {
    this.boost = Math.min(2, Math.max(this.boost, amount));
  }

  update(dt: number, _time: number, intensity: number) {
    this.boost = Math.max(0, this.boost - dt * 0.55);
    if (!this.ready) return;
    this.uploadTimer += dt;
    if (this.uploadTimer < 0.2) return;
    this.uploadTimer %= 0.2;
    this.ctx.drawImage(this.image, 0, 0, this.canvas.width, this.canvas.height);
    this.texture.needsUpdate = true;
    this.material.opacity = 0.88 + Math.min(0.12, intensity * 0.08 + this.boost * 0.04);
  }
}
