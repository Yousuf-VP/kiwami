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
const jsons = import.meta.glob<unknown>("/assets/**/*.json", { eager: true, import: "default" });
const texts = import.meta.glob<string>("/assets/*.md", { eager: true, query: "?raw", import: "default" });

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
    manifest.textures.map(
      (t) =>
        new Promise<[string, HTMLImageElement]>((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve([t.file, img]);
          img.onerror = () => reject(new Error(`Failed to load ${t.file}`));
          img.src = url(t.file);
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
}
