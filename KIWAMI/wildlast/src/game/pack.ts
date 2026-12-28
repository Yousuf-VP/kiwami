/** Reusable Phaser 3 integration for the generated WILDLAST pack (driven by assets/metadata). */
import type Phaser from "phaser";
import manifestJson from "../../assets/metadata/manifest.json";
import animationsJson from "../../assets/metadata/animations.json";
import propsJson from "../../assets/metadata/props.json";
import charactersJson from "../../assets/metadata/characters.json";
import creaturesJson from "../../assets/metadata/creatures.json";
import itemsJson from "../../assets/metadata/items.json";
import effectsJson from "../../assets/metadata/effects.json";
import uiJson from "../../assets/metadata/ui.json";
import validationJson from "../../assets/metadata/validation-report.json";

const pngs = import.meta.glob<string>("/assets/**/*.png", { eager: true, query: "?url", import: "default" });
// Exclude bundled tool/source directories that may contain JSONC tsconfig files.
const jsons = import.meta.glob<unknown>(["/assets/**/*.json", "!/assets/pack/**"], { eager: true, import: "default" });
const texts = import.meta.glob<string>("/assets/*.md", { eager: true, query: "?raw", import: "default" });
const zombieSheets = import.meta.glob<string>("/assets/zombie-pack/WILDLAST_ZOMBIES/zombies/**/*.png", { eager: true, query: "?url", import: "default" });

export type Box = { x: number; y: number; w: number; h: number };
export type Point = { x: number; y: number };
export type Anim = { frames: number[]; frameRate: number; repeat: number; eventFrame?: number };
export type Actor = {
  name: string; file: string; frameWidth: number; frameHeight: number; columns: number;
  anchor: Point; anims: Record<string, Anim>;
};
export type Character = Actor & { role: string; bio: string; weapon: string };
export type Creature = Actor & { biome: string; behaviour: "passive" | "hostile" | "spirit" };
export type Prop = {
  file?: string; layers?: { trunk: string; canopy: string }; atlas: string; width: number; height: number;
  anchor: Point; collision: Box | null; interact: Point | null; drops?: string;
  frames?: number; frameWidth?: number; frameHeight?: number;
};
export type Effect = { file: string; frameWidth: number; frameHeight: number; frames: number; frameRate: number; repeat: number };
export type Texture = {
  key: string; type: "spritesheet" | "atlas"; file: string; data?: string;
  frameWidth?: number; frameHeight?: number; width: number; height: number; category?: string; biome?: string;
};

export const manifest = manifestJson as unknown as { counts: Record<string, number>; textures: Texture[] };
export const characters = charactersJson.characters as unknown as Record<string, Character>;
export const creatures = creaturesJson as unknown as Record<string, Creature>;
export const propGroups = propsJson.groups as unknown as Record<string, Record<string, Prop>>;
export const items = itemsJson as unknown as Record<string, { name: string; category: string; file: string }>;
export const effects = effectsJson as unknown as Record<string, Effect>;
export const uiPieces = uiJson as unknown as Record<string, { file: string; width: number; height: number }>;
export const validation = validationJson;
const zombieManifest = (jsons["/assets/zombie-pack/WILDLAST_ZOMBIES/documentation/manifest.json"] ?? {
  frame: { frameWidth: 64, frameHeight: 64 },
  origin: { x: 0.5, y: 0.75 },
  directions: ["down", "left", "right", "up"],
  zombies: {},
}) as {
  frame: { frameWidth: number; frameHeight: number };
  origin: { x: number; y: number };
  directions: string[];
  zombies: Record<string, { animations: Record<string, { frames: number; frameRate: number; loop: boolean }> }>;
};

export const BIOMES = [
  { id: "greenwood", name: "Greenwood" },
  { id: "frostpeak", name: "Frostpeak" },
  { id: "sunken-sands", name: "Sunken Sands" },
  { id: "hollow-marsh", name: "Hollow Marsh" },
  { id: "forgotten-kingdom", name: "Forgotten Kingdom" },
] as const;
export type BiomeId = (typeof BIOMES)[number]["id"];

export const url = (file: string): string => pngs[`/assets/${file}`];

/** Every file in the pack, for ZIP export. */
export const packFiles = () => [
  ...Object.entries(pngs).map(([path, data]) => ({ path: path.slice(1), dataUrl: data })),
  ...Object.entries(jsons).map(([path, data]) => ({ path: path.slice(1), text: JSON.stringify(data) })),
  ...Object.entries(texts).map(([path, text]) => ({ path: path.slice(1), text })),
];

let cache: Promise<Map<string, HTMLImageElement>> | null = null;
export function loadImages() {
  cache ??= Promise.all(
    [
      ...manifest.textures.map((t) => [t.file, url(t.file)] as [string, string]),
      ...Object.entries(zombieSheets).map(([path, src]) => [path.slice("/assets/".length), src] as [string, string]),
    ].map(
      ([file, src]) =>
        new Promise<[string, HTMLImageElement]>((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve([file, img]);
          img.onerror = () => reject(new Error(`Failed to load ${file}`));
          img.src = src;
        }),
    ),
  ).then((entries) => new Map(entries));
  return cache;
}

/** Register every sheet, atlas and animation with a Phaser scene. */
export function registerPack(scene: Phaser.Scene, images: Map<string, HTMLImageElement>) {
  for (const t of manifest.textures) {
    const img = images.get(t.file)!;
    if (scene.textures.exists(t.key)) continue;
    if (t.type === "atlas") scene.textures.addAtlas(t.key, img, jsons[`/assets/${t.data}`] as object);
    else scene.textures.addSpriteSheet(t.key, img, { frameWidth: t.frameWidth!, frameHeight: t.frameHeight! });
  }
  for (const a of animationsJson.anims) if (!scene.anims.exists(a.key)) scene.anims.create(a);

  // Register the generated, four-direction zombie sprite sheets.
  for (const [path] of Object.entries(zombieSheets)) {
    const relative = path.slice("/assets/zombie-pack/WILDLAST_ZOMBIES/zombies/".length);
    const parts = relative.split("/");
    if (parts.length !== 2) continue;
    const [id, file] = parts;
    if (!id || !file?.endsWith(".png")) continue;
    const anim = file.slice(0, -4);
    const key = `zombie-${id}-${anim}`;
    const img = images.get(path.slice("/assets/".length));
    if (!img || scene.textures.exists(key)) continue;
    scene.textures.addSpriteSheet(key, img, zombieManifest.frame);
    const info = zombieManifest.zombies[id]?.animations[anim];
    if (info) {
      zombieManifest.directions.forEach((dir, row) => {
        const animKey = `zombie-${id}-${anim}-${dir}`;
        if (scene.anims.exists(animKey)) return;
        scene.anims.create({
          key: animKey,
          frames: scene.anims.generateFrameNumbers(key, { start: row * info.frames, end: (row + 1) * info.frames - 1 }),
          frameRate: info.frameRate,
          repeat: info.loop ? -1 : 0,
        });
      });
    } else if (anim === "turn" && !scene.anims.exists(`zombie-${id}-turn-spin`)) {
      scene.anims.create({ key: `zombie-${id}-turn-spin`, frames: scene.anims.generateFrameNumbers(key, { start: 0, end: 7 }), frameRate: 12, repeat: -1 });
    }
  }
}
