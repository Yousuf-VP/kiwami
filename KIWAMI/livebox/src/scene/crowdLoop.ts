import * as THREE from "three";

type DecodedGifFrame = {
  image: VideoFrame;
};
type GifDecoder = {
  tracks: {
    ready: Promise<void>;
    selectedTrack: { frameCount: number } | null;
  };
  decode(options: { frameIndex: number; completeFramesOnly?: boolean }): Promise<DecodedGifFrame>;
  close(): void;
};
type GifDecoderConstructor = new (options: { data: ArrayBuffer; type: string }) => GifDecoder;

/** Animated panoramic spectator GIF mapped around the inside of the arena bowl. */
export class CrowdLoop {
  group = new THREE.Group();
  boost = 0;
  private canvas = document.createElement("canvas");
  private context = this.canvas.getContext("2d");
  private texture: THREE.CanvasTexture;
  private frames: ImageBitmap[] = [];
  private durations: number[] = [];
  private totalDuration = 0;
  private elapsed = 0;
  private frameIndex = -1;
  private ready = false;
  private frameInterval = 0;
  private lastFrameDrawTime = 0;
  private loading = false;

  constructor(radius = 9.25, centerY = 3.15, height = 2.8) {
    this.canvas.width = 720;
    this.canvas.height = 237;
    this.texture = new THREE.CanvasTexture(this.canvas);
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

    void this.loadFrames(radius, height);
  }

  private async loadFrames(radius: number, height: number) {
    if (this.loading) return;
    this.loading = true;
    const Decoder = (window as unknown as { ImageDecoder?: GifDecoderConstructor }).ImageDecoder;
    if (!Decoder || !this.context) {
      console.error("LIVEBOX: this browser does not support explicit GIF frame decoding.");
      this.loading = false;
      return;
    }

    const candidates = [
      new URL("./assets/spectators.gif", document.baseURI).href,
      new URL("/livebox/assets/spectators.gif", window.location.origin).href,
      new URL("/assets/spectators.gif", window.location.origin).href,
    ];

    try {
      let response: Response | null = null;
      for (const url of candidates) {
        try {
          const candidate = await fetch(url, { cache: "no-store" });
          if (candidate.ok) {
            response = candidate;
            break;
          }
        } catch {
          // Try the next deployment path.
        }
      }
      if (!response) throw new Error("Could not load spectators.gif from any known asset path.");

      const decoder = new Decoder({ data: await response.arrayBuffer(), type: "image/gif" });
      await decoder.tracks.ready;
      const frameCount = decoder.tracks.selectedTrack?.frameCount ?? 0;
      if (frameCount < 2) throw new Error(`GIF decoder found only ${frameCount} frame(s).`);

      for (let i = 0; i < frameCount; i++) {
        const decoded = await decoder.decode({ frameIndex: i, completeFramesOnly: true });
        const bitmap = await createImageBitmap(decoded.image);
        this.frames.push(bitmap);
        this.durations.push(Math.max(20, (decoded.image.duration ?? 180000) / 1000) * 0.5);
        decoded.image.close();
      }
      decoder.close();

      this.totalDuration = this.durations.reduce((sum, duration) => sum + duration, 0);
      const aspect = this.canvas.width / this.canvas.height;
      this.texture.repeat.set((2 * Math.PI * radius) / (height * aspect), 1);
      this.drawFrame(0);
      this.ready = true;
    } catch (error) {
      console.error("LIVEBOX spectator GIF frame decoding failed:", error);
    } finally {
      this.loading = false;
    }
  }

  private drawFrame(index: number) {
    const frame = this.frames[index];
    if (!frame || !this.context) return;
    this.context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.context.drawImage(frame, 0, 0, this.canvas.width, this.canvas.height);
    this.frameIndex = index;
    this.texture.needsUpdate = true;
  }

  setGameplayMode(enabled: boolean) {
    // Preserve crowd animation while reducing canvas texture uploads in matches.
    this.frameInterval = enabled ? 1000 / 15 : 0;
  }

  react(amount: number) {
    this.boost = Math.min(2, Math.max(this.boost, amount));
  }

  update(dt: number, _time: number, _intensity: number) {
    this.boost = Math.max(0, this.boost - dt * 0.55);
    if (!this.ready || this.frames.length < 2 || this.totalDuration <= 0) return;

    this.elapsed = (this.elapsed + dt * 1000) % this.totalDuration;
    let remaining = this.elapsed;
    let nextIndex = 0;
    while (nextIndex < this.durations.length - 1 && remaining >= this.durations[nextIndex]) {
      remaining -= this.durations[nextIndex];
      nextIndex++;
    }
    if (nextIndex !== this.frameIndex && (this.frameInterval <= 0 || performance.now() - this.lastFrameDrawTime >= this.frameInterval)) {
      this.lastFrameDrawTime = performance.now();
      this.drawFrame(nextIndex);
    }
  }
}
