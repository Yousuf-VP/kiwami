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

  constructor(radius = 9.25, centerY = 3.15, height = 2.8) {
    this.canvas = document.createElement("canvas");
    this.canvas.width = 912;
    this.canvas.height = 300;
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

    // Try paths for both the standalone LIVEBOX page and a root-mounted deployment.
    const candidates = [
      new URL("./assets/spectators.gif", document.baseURI).href,
      new URL("/livebox/assets/spectators.gif", window.location.origin).href,
      new URL("/assets/spectators.gif", window.location.origin).href,
    ];
    let candidateIndex = 0;
    // Keep the GIF as a live browser image source. Some browsers throttle
    // animated images that are never attached to the document.
    this.image.alt = "";
    this.image.setAttribute("aria-hidden", "true");
    // Keep a real, paintable image element in the document. Fully transparent,
    // 1px/offscreen GIFs can be throttled by Chromium and stop advancing.
    this.image.style.cssText = "position:fixed;left:0;top:0;width:720px;height:237px;opacity:0.01;pointer-events:none;z-index:0";
    document.body.appendChild(this.image);
    this.image.onload = () => {
      this.ready = true;
      // Repeat the 3:1 crowd strip around the full arena circumference.
      // This preserves spectator proportions instead of stretching one frame across ~58m.
      const aspect = this.image.naturalWidth / Math.max(1, this.image.naturalHeight);
      const repeats = (2 * Math.PI * radius) / (height * aspect);
      this.texture.repeat.set(repeats, 1);
      this.texture.needsUpdate = true;
      this.drawFrame();
    };
    this.image.onerror = () => {
      candidateIndex += 1;
      if (candidateIndex < candidates.length) {
        this.image.src = candidates[candidateIndex];
      } else {
        console.error("LIVEBOX spectator GIF failed at all paths:", candidates);
      }
    };
    this.image.src = candidates[candidateIndex];
  }

  private drawFrame() {
    if (!this.ready) return;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    // Copy the currently decoded GIF frame into the WebGL canvas texture.
    this.ctx.drawImage(this.image, 0, 0, this.canvas.width, this.canvas.height);
    this.texture.needsUpdate = true;
  }

  react(amount: number) {
    this.boost = Math.min(2, Math.max(this.boost, amount));
  }

  update(dt: number, _time: number, _intensity: number) {
    this.elapsed += dt;
    this.boost = Math.max(0, this.boost - dt * 0.55);
    // Refresh often enough to capture every frame of the source GIF (about 5.5 FPS).
    if (this.elapsed >= 1 / 30) {
      this.elapsed %= 1 / 30;
      this.drawFrame();
    }
  }
}
