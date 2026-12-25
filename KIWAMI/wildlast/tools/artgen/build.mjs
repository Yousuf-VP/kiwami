// Generates the whole asset pack into /assets. Usage: node tools/artgen/build.mjs
import fs from "node:fs";
import { Cv, write } from "./lib.mjs";
import { CHARACTERS, characterSheet, FRAME, ANCHOR, ANIMS, DIRS } from "./characters.mjs";
import { CREATURES, creatureSheet, CFRAME, CANCHOR } from "./creatures.mjs";
import { THEMES, TILE, terrainSheet, waterSheet } from "./terrain.mjs";
import { TREES, TREE_W, TREE_H, SHARED, BIOME_PROPS, RESOURCES } from "./props.mjs";
import { ITEMS, itemIcon } from "./items.mjs";
import { EFFECTS, effectSheet, uiAssets } from "./effects.mjs";

const OUT = "assets";
fs.rmSync(OUT, { recursive: true, force: true });
const json = (name, data) => write(`${OUT}/metadata/${name}.json`, JSON.stringify(data, null, 1) + "\n");
const png = (rel, cv) => write(`${OUT}/${rel}`, cv);

/** Phaser anims.fromJSON format for one sheet. */
const animJSON = (textureKey, anims) =>
  Object.entries(anims).map(([name, a]) => ({
    key: `${textureKey}-${name}`,
    frames: a.frames.map((frame) => ({ key: textureKey, frame })),
    frameRate: a.frameRate,
    repeat: a.repeat,
    ...(a.eventFrame !== undefined && { eventFrame: a.eventFrame }),
  }));

const phaserAnims = [];
const textures = [];
const spritesheet = (key, file, cv, fw, fh, extra = {}) => {
  png(file, cv);
  textures.push({ key, type: "spritesheet", file, frameWidth: fw, frameHeight: fh, width: cv.w, height: cv.h, ...extra });
};

// ---------- characters & creatures ----------
const characters = {};
for (const ch of CHARACTERS) {
  const { sheet, anims } = characterSheet(ch);
  const file = `characters/${ch.id}.png`;
  spritesheet(ch.id, file, sheet, FRAME, FRAME, { category: "character" });
  phaserAnims.push(...animJSON(ch.id, anims));
  characters[ch.id] = {
    name: ch.name, role: ch.role, bio: ch.bio, weapon: ch.weapon, file,
    frameWidth: FRAME, frameHeight: FRAME, columns: 6, anchor: ANCHOR,
    collision: { x: -8, y: -10, w: 16, h: 12 }, interactPoint: { x: 0, y: -10 }, interactReach: 30,
    anims,
  };
}
json("characters", { directions: DIRS, animations: ANIMS, characters });

const creatures = {};
for (const cr of CREATURES) {
  const { sheet, anims } = creatureSheet(cr);
  const file = `creatures/${cr.id}.png`;
  spritesheet(cr.id, file, sheet, CFRAME, CFRAME, { category: "creature", biome: cr.biome });
  phaserAnims.push(...animJSON(cr.id, anims));
  creatures[cr.id] = {
    name: cr.name, biome: cr.biome, behaviour: cr.behaviour, file, frameWidth: CFRAME, frameHeight: CFRAME, columns: 6,
    anchor: CANCHOR, collision: { x: -11, y: -10, w: 22, h: 12 }, interactPoint: { x: 0, y: -10 }, anims,
  };
}
json("creatures", creatures);

// ---------- tilesets ----------
const tilesets = {};
for (const [biome, th] of Object.entries(THEMES)) {
  spritesheet(`${biome}-terrain`, `tilesets/${biome}-terrain.png`, terrainSheet(th), TILE, TILE, { category: "tileset", biome });
  spritesheet(`${biome}-water`, `tilesets/${biome}-water.png`, waterSheet(th), TILE, TILE, { category: "tileset", biome });
  tilesets[biome] = {
    terrain: {
      file: `tilesets/${biome}-terrain.png`, tileSize: TILE, columns: 8, margin: 0, spacing: 0,
      ground: [0, 1, 2, 3, 4, 5, 6, 7],
      path: Array.from({ length: 16 }, (_, m) => 8 + m),
      road: Array.from({ length: 16 }, (_, m) => 24 + m),
      cliff: Array.from({ length: 16 }, (_, m) => 40 + m),
      solid: { cliff: true },
    },
    water: {
      file: `tilesets/${biome}-water.png`, tileSize: TILE, columns: 16, frames: 4, frameRate: 5,
      frameFor: "frame = animationFrame * 16 + mask",
      solid: th.style !== "snow", frozen: th.style === "snow",
    },
  };
}
json("tilesets", {
  wang: { type: "corner", bits: { topLeft: 1, topRight: 2, bottomLeft: 4, bottomRight: 8 }, note: "tile index = set[mask]; a bit means that corner is path/road/cliff/water" },
  biomes: tilesets,
});

// ---------- props (individual PNGs + per-group atlases) ----------
const props = {};
const atlas = (name, entries) => {
  const PAD = 2, MAXW = 512;
  let x = PAD, y = PAD, rowH = 0;
  const placed = [...entries].sort((a, b) => b[1].h - a[1].h).map(([frame, cv]) => {
    if (x + cv.w + PAD > MAXW) { x = PAD; y += rowH + PAD; rowH = 0; }
    const p = { frame, cv, x, y };
    x += cv.w + PAD;
    rowH = Math.max(rowH, cv.h);
    return p;
  });
  const sheet = new Cv(MAXW, y + rowH + PAD);
  const frames = {};
  for (const p of placed) {
    sheet.blit(p.cv, p.x, p.y);
    frames[p.frame] = { frame: { x: p.x, y: p.y, w: p.cv.w, h: p.cv.h }, rotated: false, trimmed: false, spriteSourceSize: { x: 0, y: 0, w: p.cv.w, h: p.cv.h }, sourceSize: { w: p.cv.w, h: p.cv.h } };
  }
  png(`spritesheets/${name}.png`, sheet);
  write(`${OUT}/spritesheets/${name}.json`, JSON.stringify({ frames, meta: { image: `${name}.png`, size: { w: sheet.w, h: sheet.h }, scale: "1" } }) + "\n");
  textures.push({ key: name, type: "atlas", file: `spritesheets/${name}.png`, data: `spritesheets/${name}.json`, width: sheet.w, height: sheet.h });
};

const addProp = (id, dir, p, group, groupAtlas) => {
  const file = `${dir}/${id}.png`;
  png(file, p.cv);
  const { cv, ...meta } = p;
  props[group] ??= {};
  props[group][id] = { file, atlas: groupAtlas, width: cv.w, height: cv.h, ...meta };
  if (p.frames) {
    textures.push({ key: `${group}/${id}`, type: "spritesheet", file, frameWidth: p.frameWidth, frameHeight: p.frameHeight, width: cv.w, height: cv.h, category: "vegetation" });
    phaserAnims.push(...animJSON(`${group}/${id}`, { sway: { frames: [0, 1, 2, 3], frameRate: p.fps, repeat: -1 } }));
  }
};

for (const [biome, list] of Object.entries(BIOME_PROPS)) {
  const entries = [];
  for (const [path, make] of Object.entries(list)) {
    const p = make();
    const [sub, id] = path.split("/");
    addProp(id, `biomes/${biome}/${sub}`, p, biome, `${biome}-atlas`);
    entries.push([id, p.cv]);
  }
  for (const [id, make] of Object.entries(TREES[biome])) {
    const t = make();
    const trunk = `biomes/${biome}/trees/${id}-trunk.png`, canopy = `biomes/${biome}/trees/${id}-canopy.png`;
    png(trunk, t.layers.trunk);
    png(canopy, t.layers.canopy);
    props[biome][id] = { layers: { trunk, canopy }, atlas: `${biome}-atlas`, width: TREE_W, height: TREE_H, anchor: t.anchor, collision: t.collision, interact: t.interact, drops: "wood" };
    entries.push([`${id}-trunk`, t.layers.trunk], [`${id}-canopy`, t.layers.canopy]);
  }
  atlas(`${biome}-atlas`, entries);
}

for (const [group, dir, list] of [["structures", "structures", SHARED], ["resources", "resources", RESOURCES]]) {
  const entries = [];
  for (const [id, make] of Object.entries(list)) {
    const p = make();
    addProp(id, dir, p, group, `${group}-atlas`);
    entries.push([id, p.cv]);
  }
  atlas(`${group}-atlas`, entries);
}
json("props", { note: "anchor is in image pixels; collision and interact are offsets from the anchor", groups: props });

// ---------- items ----------
const items = {};
const icons = [];
for (const [id, [name, category]] of Object.entries(ITEMS)) {
  const cv = itemIcon(id);
  png(`items/${id}.png`, cv);
  icons.push([id, cv]);
  items[id] = { name, category, file: `items/${id}.png`, atlas: "items-atlas", size: 32 };
}
atlas("items-atlas", icons);
json("items", items);

// ---------- effects ----------
const effects = {};
for (const [id, e] of Object.entries(EFFECTS)) {
  const file = `effects/${id}.png`;
  spritesheet(`fx-${id}`, file, effectSheet(e), e.fw, e.fh, { category: "effect" });
  const frames = Array.from({ length: e.frames }, (_, i) => i);
  phaserAnims.push(...animJSON(`fx-${id}`, { play: { frames, frameRate: e.fps, repeat: e.repeat } }));
  effects[id] = { file, frameWidth: e.fw, frameHeight: e.fh, frames: e.frames, frameRate: e.fps, repeat: e.repeat, anchor: e.anchor || { x: e.fw / 2, y: e.fh / 2 }, ...(e.tileable && { tileable: true }), ...(e.blendMode && { blendMode: e.blendMode }) };
}
json("effects", effects);

// ---------- ui ----------
const ui = {};
for (const [id, cv] of Object.entries(uiAssets())) {
  png(`ui/${id}.png`, cv);
  ui[id] = { file: `ui/${id}.png`, width: cv.w, height: cv.h, ...(id.endsWith("9slice") && { nineSlice: { left: 8, right: 8, top: 8, bottom: 8 } }) };
}
json("ui", ui);

json("animations", { anims: phaserAnims });
json("manifest", {
  name: "WILDLAST HD Pixel Art Pack",
  version: "1.0.0",
  tileSize: TILE,
  counts: {
    characters: CHARACTERS.length, creatures: CREATURES.length, biomes: Object.keys(THEMES).length,
    props: Object.values(props).reduce((n, g) => n + Object.keys(g).length, 0),
    items: Object.keys(items).length, effects: Object.keys(effects).length, ui: Object.keys(ui).length,
    animations: phaserAnims.length,
  },
  textures,
});
fs.copyFileSync("tools/artgen/PACK_README.md", `${OUT}/README.md`);
console.log("asset pack written");
