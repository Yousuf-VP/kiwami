import Phaser from "phaser";

type Chunk = { graphics: Phaser.GameObjects.Graphics };

type Palette = {
  ground: number[];
  accent: number[];
  dark: number;
  light: number;
  detail: number;
};

const PALETTES: Palette[] = [
  { ground: [0x58794a, 0x4c6b40, 0x638451, 0x547347], accent: [0x91a96a, 0x78985b, 0x3f633f], dark: 0x344d35, light: 0xb0bd79, detail: 0xd4c879 },
  { ground: [0xc3b985, 0xd0c596, 0xb9aa78, 0xd8c99a], accent: [0xe3d5a1, 0xa99969, 0x9c8d63], dark: 0x88794f, light: 0xf0e0ae, detail: 0x8d7954 },
  { ground: [0x7d9caa, 0x6d8997, 0x8baab5, 0x7595a4], accent: [0xc1dce0, 0x9fbfc9, 0x587987], dark: 0x526f7b, light: 0xe0f0ed, detail: 0x9bc6d0 },
  { ground: [0x465e4a, 0x3d5545, 0x4d654d, 0x405a48], accent: [0x8baa7a, 0x718e69, 0x30483e], dark: 0x293f37, light: 0xa6b982, detail: 0x668e7a }
];

export class WorldChunkManager {
  private readonly size = 512;
  private readonly active = new Map<string, Chunk>();
  private last = -250;
  private seed: number;

  constructor(
    private scene: Phaser.Scene,
    private worldW: number,
    private worldH: number,
    seed: string
  ) {
    this.seed = this.hash(seed);
  }

  update(players: Phaser.Physics.Arcade.Sprite[]): void {
    if (this.scene.time.now - this.last < 250) return;
    this.last = this.scene.time.now;

    const wanted = new Set<string>();
    for (const player of players) {
      const px = Math.floor(player.x / this.size);
      const py = Math.floor(player.y / this.size);
      for (let cy = py - 1; cy <= py + 1; cy++) {
        for (let cx = px - 1; cx <= px + 1; cx++) {
          if (cx < 0 || cy < 0 || cx * this.size >= this.worldW || cy * this.size >= this.worldH) continue;
          const key = cx + "," + cy;
          wanted.add(key);
          if (!this.active.has(key)) this.active.set(key, { graphics: this.makeChunk(cx, cy) });
        }
      }
    }

    for (const [key, chunk] of this.active) {
      if (!wanted.has(key)) {
        chunk.graphics.destroy();
        this.active.delete(key);
      }
    }
  }

  destroy(): void {
    for (const chunk of this.active.values()) chunk.graphics.destroy();
    this.active.clear();
  }

  private makeChunk(cx: number, cy: number): Phaser.GameObjects.Graphics {
    const x0 = cx * this.size;
    const y0 = cy * this.size;
    const w = Math.min(this.size, this.worldW - x0);
    const h = Math.min(this.size, this.worldH - y0);
    const graphics = this.scene.add.graphics().setDepth(0);
    let state = (this.seed ^ Math.imul(cx + 1, 0x9e3779b1) ^ Math.imul(cy + 1, 0x85ebca6b)) >>> 0;
    const random = (): number => {
      state += 0x6d2b79f5;
      let value = state;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };

    // Draw a consistent 32px tile grid, then add 4–8px pixel clusters for texture.
    for (let y = 0; y < h; y += 32) {
      for (let x = 0; x < w; x += 32) {
        const worldX = x0 + x;
        const worldY = y0 + y;
        const biome = this.biome(worldX + 16, worldY + 16);
        const palette = PALETTES[biome];
        const river = biome === 0 && this.isRiver(worldX + 16, worldY + 16);
        const roll = random();
        const ground = palette.ground[Math.floor(roll * palette.ground.length)];
        if (river) {
          graphics.fillStyle(0x315f68, 1).fillRect(worldX, worldY, 32, 32);
          graphics.fillStyle(0x427b80, 0.9).fillRect(worldX + 2, worldY + 3, 28, 25);
          graphics.fillStyle(0x6b9b91, 0.72).fillRect(worldX + 5 + Math.floor(random() * 15), worldY + 7 + Math.floor(random() * 15), 10, 2);
          graphics.fillStyle(0xa4c3a2, 0.55).fillRect(worldX + 12 + Math.floor(random() * 10), worldY + 19, 6, 2);
        } else {
          graphics.fillStyle(ground, 1).fillRect(worldX, worldY, 32, 32);
        }

        // Small stepped patches make the floor read as pixel art rather than a flat fill.
        if (!river) for (let patch = 0; patch < 4; patch++) {
          const px = worldX + 3 + Math.floor(random() * 25);
          const py = worldY + 3 + Math.floor(random() * 25);
          const pw = 3 + Math.floor(random() * 6);
          const ph = 2 + Math.floor(random() * 5);
          graphics.fillStyle(palette.accent[Math.floor(random() * palette.accent.length)], 0.68);
          graphics.fillRect(px, py, pw, ph);
        }

        if (!river && biome === 0) {
          const edgeDistance = Math.abs((worldY + 16) - this.riverCenter(worldX + 16));
          if (edgeDistance >= 78 && edgeDistance < 112 && roll > 0.28) {
            graphics.fillStyle(0x344c43, 0.42).fillEllipse(worldX + 16, worldY + 16, 16, 8);
            graphics.fillStyle(0x87958a, 0.85).fillRect(worldX + 12, worldY + 13, 7, 3);
          }
        }
        if (!river && biome === 0 && roll > 0.35) {
          graphics.fillStyle(palette.light, 0.8).fillRect(worldX + 7 + Math.floor(random() * 18), worldY + 7 + Math.floor(random() * 18), 2, 4);
          if (roll > 0.86) this.flower(graphics, worldX + 8 + random() * 16, worldY + 8 + random() * 16, random);
        } else if (biome === 1 && roll > 0.45) {
          graphics.fillStyle(palette.dark, 0.42).fillRect(worldX + 4, worldY + 22 + Math.floor(random() * 5), 12 + Math.floor(random() * 12), 2);
          graphics.fillStyle(palette.light, 0.72).fillRect(worldX + 18, worldY + 7, 5, 2);
        } else if (biome === 2 && roll > 0.38) {
          graphics.fillStyle(palette.light, 0.9).fillRect(worldX + 5 + Math.floor(random() * 20), worldY + 6 + Math.floor(random() * 18), 5, 2);
          graphics.fillStyle(0xe9f5f2, 0.65).fillRect(worldX + 8, worldY + 10, 2, 2);
        } else if (biome === 3 && roll > 0.42) {
          graphics.fillStyle(0x263f3b, 0.72).fillEllipse(worldX + 16, worldY + 17, 21, 12);
          graphics.fillStyle(palette.light, 0.85).fillRect(worldX + 10, worldY + 12, 2, 7);
        }

        if (random() > 0.975) this.landmark(graphics, worldX, worldY, biome);
      }
    }

    const count = 24 + Math.floor(random() * 20);
    for (let i = 0; i < count; i++) {
      const x = x0 + 24 + random() * Math.max(1, w - 48);
      const y = y0 + 24 + random() * Math.max(1, h - 48);
      if (!this.isRiver(x, y) && !this.isReserved(x, y)) this.decor(graphics, x, y, this.biome(x, y), random);
    }

    // Chunk-edge stitching and a visible, bounded world rim.
    graphics.lineStyle(2, 0x344537, 0.2).strokeRect(x0 + 1, y0 + 1, w - 2, h - 2);
    graphics.fillStyle(0x27372d, 1);
    if (x0 === 0) graphics.fillRect(0, y0, 18, h);
    if (y0 === 0) graphics.fillRect(x0, 0, w, 18);
    if (x0 + w >= this.worldW) graphics.fillRect(this.worldW - 18, y0, 18, h);
    if (y0 + h >= this.worldH) graphics.fillRect(x0, this.worldH - 18, w, 18);
    return graphics;
  }

  private isReserved(x: number, y: number): boolean {
    const clearings = [
      [1450, 1240, 170],
      [1120, 1030, 48], [980, 1340, 48], [1670, 1000, 48], [1750, 1330, 48],
      [1250, 1500, 48], [1600, 1440, 48], [1310, 1050, 48], [1650, 1210, 48],
      [1200, 1390, 48], [1780, 1160, 48], [1040, 1150, 48], [1560, 1550, 48]
    ];
    return clearings.some(([cx, cy, radius]) => Math.hypot(x - cx, y - cy) < radius);
  }

  private riverCenter(x: number): number {
    return 2050 + Math.sin(x / 520) * 105 + Math.sin(x / 175) * 24;
  }

  private isRiver(x: number, y: number): boolean {
    return x > 420 && x < 3300 && Math.abs(y - this.riverCenter(x)) < 78;
  }

  private biome(x: number, y: number): number {
    const nx = x / this.worldW;
    const ny = y / this.worldH;
    if (nx > 0.66 && ny < 0.48) return 1;
    if (nx < 0.34 && ny > 0.58) return 2;
    if (nx > 0.58 && ny > 0.58) return 3;
    return 0;
  }

  private flower(g: Phaser.GameObjects.Graphics, x: number, y: number, random: () => number): void {
    const colors = [0xe8c56e, 0xd98b87, 0xd9d4a1];
    g.fillStyle(0x41623c, 1).fillRect(x, y + 2, 2, 5);
    g.fillStyle(colors[Math.floor(random() * colors.length)], 1);
    g.fillRect(x - 2, y, 2, 2).fillRect(x + 2, y, 2, 2).fillRect(x, y - 2, 2, 2).fillRect(x, y + 2, 2, 2);
    g.fillStyle(0xf5e6b6, 1).fillRect(x, y, 2, 2);
  }

  private decor(g: Phaser.GameObjects.Graphics, x: number, y: number, biome: number, random: () => number): void {
    if (biome === 0 && random() > 0.68) {
      // Mossy boulder: offset shadow, dark lower edge, stepped stone planes and chips.
      const rockTone = random() > 0.5 ? 0x596b5a : 0x657363;
      g.fillStyle(0x1b2c23, 0.38).fillEllipse(x + 3, y + 10, 43, 13);
      g.fillStyle(0x293b31, 1).fillRect(x - 18, y - 1, 35, 13).fillRect(x - 12, y - 8, 25, 10);
      g.fillStyle(rockTone, 1).fillRect(x - 15, y - 5, 28, 12).fillRect(x - 9, y - 11, 18, 9);
      g.fillStyle(0x879487, 1).fillRect(x - 9, y - 10, 11, 4).fillRect(x + 4, y - 5, 7, 4);
      g.fillStyle(0x34483b, 1).fillRect(x - 15, y + 5, 28, 4);
      g.fillStyle(0xa1aa83, 0.8).fillRect(x - 5, y - 7, 3, 2).fillRect(x + 7, y - 2, 2, 2);
      if (random() > 0.55) g.fillStyle(0x7c9b68, 0.9).fillRect(x - 12, y - 9, 6, 2);
    } else if (biome === 0) {
      // Greenwood tree: a broad, stepped crown with a readable trunk, branches,
      // exposed roots, deep canopy shadow and small light-facing leaf clusters.
      const variant = Math.floor(random() * 3);
      const canopy = [0x31583a, 0x3b6540, 0x345d3d][variant];
      const canopyMid = [0x477448, 0x52804a, 0x426f46][variant];
      const canopyLight = [0x79a35d, 0x86a963, 0x71985a][variant];
      const scale = 0.88 + random() * 0.28;
      const half = Math.round(19 * scale);
      g.fillStyle(0x18291f, 0.46).fillEllipse(x + 3, y + 15, 54 * scale, 17 * scale);
      // Roots and trunk are drawn before the crown so the tree has a clear base.
      g.fillStyle(0x382d24, 1).fillRect(x - 5, y - 2, 12, 22);
      g.fillStyle(0x63462f, 1).fillRect(x - 2, y, 5, 17);
      g.fillStyle(0x8a6340, 1).fillRect(x - 1, y + 2, 2, 12);
      g.fillStyle(0x493629, 1).fillRect(x - 10, y + 14, 9, 4).fillRect(x + 4, y + 13, 10, 4);
      // Branches peek out from beneath the foliage.
      g.fillStyle(0x493629, 1).fillRect(x - 13, y - 11, 11, 4).fillRect(x + 3, y - 15, 13, 4);
      g.fillStyle(0x745238, 1).fillRect(x - 11, y - 12, 8, 2).fillRect(x + 5, y - 16, 9, 2);
      // Dark, irregular silhouette: offset tiers avoid the flat circular look.
      g.fillStyle(0x203d2c, 1)
        .fillRect(x - half, y - 34 * scale, half * 2, 29 * scale)
        .fillRect(x - 25 * scale, y - 25 * scale, 17 * scale, 23 * scale)
        .fillRect(x + 8 * scale, y - 27 * scale, 18 * scale, 24 * scale)
        .fillRect(x - 15 * scale, y - 43 * scale, 30 * scale, 17 * scale)
        .fillRect(x - 8 * scale, y - 49 * scale, 17 * scale, 12 * scale);
      // Main foliage planes.
      g.fillStyle(canopy, 1)
        .fillRect(x - half + 3, y - 31 * scale, half * 2 - 6, 25 * scale)
        .fillRect(x - 22 * scale, y - 22 * scale, 14 * scale, 17 * scale)
        .fillRect(x + 8 * scale, y - 23 * scale, 14 * scale, 18 * scale)
        .fillRect(x - 13 * scale, y - 39 * scale, 26 * scale, 16 * scale)
        .fillRect(x - 7 * scale, y - 45 * scale, 14 * scale, 10 * scale);
      g.fillStyle(canopyMid, 1)
        .fillRect(x - 15 * scale, y - 32 * scale, 20 * scale, 12 * scale)
        .fillRect(x - 23 * scale, y - 19 * scale, 12 * scale, 9 * scale)
        .fillRect(x + 5 * scale, y - 21 * scale, 15 * scale, 10 * scale)
        .fillRect(x - 7 * scale, y - 42 * scale, 16 * scale, 9 * scale);
      // Pixel-sized highlights are concentrated on the upper-left light-facing side.
      g.fillStyle(canopyLight, 1)
        .fillRect(x - 16 * scale, y - 33 * scale, 8 * scale, 5 * scale)
        .fillRect(x - 22 * scale, y - 20 * scale, 7 * scale, 4 * scale)
        .fillRect(x - 8 * scale, y - 43 * scale, 7 * scale, 3 * scale)
        .fillRect(x + 1 * scale, y - 28 * scale, 5 * scale, 3 * scale);
      g.fillStyle(0xa8bd76, 0.9)
        .fillRect(x - 13 * scale, y - 31 * scale, 3, 2)
        .fillRect(x - 19 * scale, y - 18 * scale, 2, 2)
        .fillRect(x - 5 * scale, y - 41 * scale, 3, 2);
      // Deep leaf gaps and a few hanging pixels break up the silhouette.
      g.fillStyle(0x1e3829, 1)
        .fillRect(x + 11 * scale, y - 15 * scale, 5, 7)
        .fillRect(x - 2 * scale, y - 10 * scale, 4, 5)
        .fillRect(x + 19 * scale, y - 7 * scale, 4, 4);
      if (random() > 0.45) g.fillStyle(0x6e914f, 1).fillRect(x - 27 * scale, y - 13 * scale, 5, 4);
    } else if (biome === 1) {
      g.fillStyle(0x88794f, 0.3).fillEllipse(x, y + 10, 34, 10);
      g.fillStyle(0x9c8d63, 1).fillRect(x - 13, y + 1, 26, 9);
      g.fillStyle(0xd6c895, 1).fillRect(x - 10, y - 5, 20, 8);
      g.fillStyle(0xf0e0ae, 1).fillRect(x - 5, y - 7, 8, 3);
      g.fillStyle(0x88794f, 1).fillRect(x + 8, y + 4, 4, 3);
    } else if (biome === 2) {
      g.fillStyle(0x526f7b, 0.28).fillEllipse(x, y + 10, 35, 10);
      g.fillStyle(0x526f7b, 1).fillRect(x - 13, y + 2, 26, 9);
      g.fillStyle(0xb9d9df, 1).fillRect(x - 10, y - 7, 20, 11);
      g.fillStyle(0xe0f0ed, 1).fillRect(x - 6, y - 8, 8, 4);
      g.fillStyle(0xeff8f4, 0.9).fillRect(x - 8, y - 4, 4, 2);
    } else {
      g.fillStyle(0x1d302a, 0.45).fillEllipse(x, y + 8, 38, 16);
      g.fillStyle(0x293f37, 1).fillEllipse(x, y + 4, 28, 12);
      g.fillStyle(0x668e7a, 1).fillRect(x - 10, y - 13, 3, 15).fillRect(x + 6, y - 16, 3, 18);
      g.fillStyle(0xa6b982, 1).fillRect(x - 10, y - 13, 2, 5).fillRect(x + 6, y - 16, 2, 5);
      if (random() > 0.45) g.fillStyle(0x8fb8a2, 0.65).fillEllipse(x + 3, y + 5, 9, 4);
    }
  }

  private landmark(g: Phaser.GameObjects.Graphics, x: number, y: number, biome: number): void {
    const palette = PALETTES[biome];
    // Tiny ruin/shrine marker with a dark base, stepped roof and lit centre.
    g.fillStyle(0x202b27, 0.28).fillEllipse(x + 16, y + 29, 29, 8);
    g.fillStyle(palette.dark, 1).fillRect(x + 5, y + 14, 22, 13);
    g.fillStyle(palette.accent[0], 1).fillRect(x + 8, y + 9, 16, 8);
    g.fillStyle(palette.light, 1).fillRect(x + 11, y + 5, 10, 5);
    g.fillStyle(0x29332c, 1).fillRect(x + 14, y + 17, 5, 10);
    g.fillStyle(palette.detail, 0.9).fillRect(x + 11, y + 11, 3, 3).fillRect(x + 21, y + 11, 3, 3);
  }

  private hash(value: string): number {
    let hash = 2166136261;
    for (let i = 0; i < value.length; i++) {
      hash ^= value.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0 || 1;
  }
}
