import * as THREE from "three";

/** Animated panoramic spectator GIF mapped around the inside of the arena bowl. */
export class CrowdLoop {
  group = new THREE.Group();
  boost = 0;
  private texture: THREE.Texture;
  private image = new Image();
  private ready = false;
  private elapsed = 0;

  constructor(radius = 9.25, centerY = 3.15, height = 2.8) {
    // Use the animated HTMLImageElement directly as the WebGL texture source.
    // Copying it through a canvas can freeze on a single decoded GIF frame in
    // some Chromium/WebGL combinations. Marking this texture dirty uploads the
    // browser's current GIF frame on the next render.
    this.texture = new THREE.Texture(this.image);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.wrapS = THREE.RepeatWrapping;
    this.texture.wrapT = THREE.ClampToEdgeWrapping;
    this.texture.anisotropy = 2;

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

    const candidates = [
      new URL("./assets/spectators.gif", document.baseURI).href,
      new URL("/livebox/assets/spectators.gif", window.location.origin).href,
      new URL("/assets/spectators.gif", window.location.origin).href,
    ];
    let candidateIndex = 0;
    this.image.alt = "";
    this.image.setAttribute("aria-hidden", "true");
    // Keep the decoded animated image paintable; do not use display:none.
    this.image.style.cssText = "position:fixed;left:0;top:0;width:720px;height:237px;opacity:0.001;pointer-events:none;z-index:0";
    document.body.appendChild(this.image);

    this.image.onload = () => {
      this.ready = true;
      const aspect = this.image.naturalWidth / Math.max(1, this.image.naturalHeight);
      const repeats = (2 * Math.PI * radius) / (height * aspect);
      this.texture.repeat.set(repeats, 1);
      this.texture.needsUpdate = true;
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

  react(amount: number) {
    this.boost = Math.min(2, Math.max(this.boost, amount));
  }

  update(dt: number, _time: number, _intensity: number) {
    this.elapsed += dt;
    this.boost = Math.max(0, this.boost - dt * 0.55);
    if (this.ready && this.elapsed >= 1 / 15) {
      this.elapsed %= 1 / 15;
      // Force Three.js to upload the latest frame decoded by the browser.
      this.texture.needsUpdate = true;
    }
  }
}
