import Phaser from "phaser";
import { BiomeId, characters, creatures, items, propGroups, Prop, registerPack } from "./pack";
import { generate, MH, MW, TS, World } from "./world";

export type Hud = { players: { id: string; hp: number; inv: Record<string, number>; down: boolean; nearBench: boolean; nearStorage: boolean; inventorySlots: number }[]; storage: Record<string, number>; message: string };
export const CRAFT_RECIPES = [
  { id: "plank", category: "materials", name: "Wooden Planks", result: "plank", amount: 2, cost: { wood: 3 }, detail: "Cut timber into building planks." },
  { id: "rope", category: "materials", name: "Rope", result: "rope", amount: 1, cost: { fiber: 2 }, detail: "Twist plant fibers into strong rope." },
  { id: "torch", category: "utility", name: "Torch", result: "torch", amount: 1, cost: { wood: 2, fiber: 1 }, detail: "A portable light for dark paths." },
  { id: "axe", category: "tools", name: "Stone Axe", result: "axe", amount: 1, cost: { wood: 2, stone: 2 }, detail: "A useful tool for gathering." },
  { id: "pickaxe", category: "tools", name: "Pickaxe", result: "pickaxe", amount: 1, cost: { wood: 2, stone: 3 }, detail: "A sturdy tool for mining." },
  { id: "health-draught", category: "utility", name: "Health Draught", result: "potion-health", amount: 1, cost: { "herb-green": 2, berries: 1 }, detail: "A restorative survival potion." },
  { id: "fence", category: "defense", name: "Wooden Fence", result: "fence", amount: 1, cost: { plank: 4, rope: 1 }, detail: "A sturdy fence segment for camp boundaries." },
  { id: "gate", category: "defense", name: "Wooden Gate", result: "gate-kit", amount: 1, cost: { plank: 6, rope: 2 }, detail: "A working gate that can be opened and closed." },
  { id: "storage", category: "utility", name: "Storage Chest", result: "storage-kit", amount: 1, cost: { plank: 8, "iron-ore": 2 }, detail: "A reusable storage container for the camp." },
  { id: "stone-wall", category: "defense", name: "Stone Wall", result: "stone-wall-kit", amount: 1, cost: { stone: 6, plank: 2 }, detail: "A solid defensive wall segment." },
  { id: "tent", category: "shelter", name: "Field Shelter", result: "tent-kit", amount: 1, cost: { plank: 6, cloth: 4, rope: 4 }, detail: "A small outpost shelter from the survival pack." },
  { id: "watchtower", category: "shelter", name: "Watchtower", result: "watchtower-kit", amount: 1, cost: { plank: 12, stone: 8, rope: 4 }, detail: "An elevated camp lookout structure." },
  { id: "well", category: "utility", name: "Water Well", result: "well-kit", amount: 1, cost: { stone: 10, plank: 4 }, detail: "A useful landmark for a permanent camp." },
  { id: "banner", category: "shelter", name: "Camp Banner", result: "banner-kit", amount: 1, cost: { cloth: 2, wood: 3 }, detail: "Mark the party camp with a banner." },
] as const;
export type SceneOptions = {
  biome: BiomeId; heroes: string[]; preview?: boolean; startMode?: "new" | "load"; profileId?: string;
  images: Map<string, HTMLImageElement>; onHud: (h: Hud) => void;
};

type Dir = "down" | "left" | "right" | "up";
const VEC: Record<Dir, [number, number]> = { down: [0, 1], left: [-1, 0], right: [1, 0], up: [0, -1] };

const CONTROLS = [
  { up: "KeyW", down: "KeyS", left: "KeyA", right: "KeyD", run: "ShiftLeft", attack: "KeyF", gather: "KeyG", interact: "KeyE" },
  { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight", run: "ShiftRight", attack: "Comma", gather: "Period", interact: "Slash" },
  { up: "KeyI", down: "KeyK", left: "KeyJ", right: "KeyL", run: "KeyU", attack: "KeyO", gather: "KeyP", interact: "Semicolon" },
  { up: "Numpad8", down: "Numpad5", left: "Numpad4", right: "Numpad6", run: "NumpadAdd", attack: "Numpad0", gather: "Numpad1", interact: "Numpad2" },
];
const DROPS: Record<string, string> = {
  deer: "raw-meat", rabbit: "raw-meat", fox: "leather", boar: "raw-meat", "frost-wolf": "hide", "snow-goat": "hide",
  "snow-bear": "hide", yeti: "frost-gem", camel: "leather", "sand-lizard": "leather", scorpion: "bone", "bog-toad": "slime-gel",
  "marsh-wisp": "wisp-essence", "mire-lurker": "slime-gel", "stone-golem": "emerald", sentinel: "coin", "shadow-hound": "bone", crow: "feather",
};

type Obj = {
  group: string; id: string; def: Prop; x: number; y: number;
  img: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite; canopy?: Phaser.GameObjects.Image;
  solid: Phaser.Geom.Rectangle | null; hits: number; gone?: boolean; placed?: boolean; depletedImage?: Phaser.GameObjects.Image;
};
type Hero = {
  id: string; sprite: Phaser.GameObjects.Sprite; marker: Phaser.GameObjects.Image; dir: Dir; hp: number; vx: number; vy: number;
  inv: Record<string, number>; state: "free" | "attack" | "gather" | "interact" | "damage" | "down";
  node?: Obj; dust: number; downAt: number; safeUntil: number; nextAutoAttack: number;
};
type Beast = {
  id: string; sprite: Phaser.GameObjects.Sprite; dir: Dir; mode: "idle" | "walk" | "run" | "interact";
  until: number; vx: number; vy: number; hp: number; home: Phaser.Math.Vector2; dead: boolean; zombiePackEnemy?: boolean;
  zombieType?: string; hitUntil?: number;
};

export class WorldScene extends Phaser.Scene {
  private opts!: SceneOptions;
  private world!: World;
  private held = new Set<string>();
  private joysticks = Array.from({ length: 4 }, () => ({ x: 0, y: 0 }));
  private pressed = new Set<string>();
  private heroes: Hero[] = [];
  private beasts: Beast[] = [];
  private objs: Obj[] = [];
  private buckets = new Map<string, Obj[]>();
  private water!: Phaser.Tilemaps.TilemapLayer;
  private waterTiles: { x: number; y: number; mask: number; firstgid: number }[] = [];
  private waterFrame = 0;
  private weather: { sprite: Phaser.GameObjects.TileSprite; frames: number; fps: number; vx: number }[] = [];
  private weatherEvent?: Phaser.Time.TimerEvent;
  private weatherExtras: Phaser.GameObjects.GameObject[] = [];
  private activeWeatherBiome?: BiomeId;
  private biomeCheckAt = 0;
  private fires: Phaser.GameObjects.GameObject[] = [];
  private glows: Phaser.GameObjects.Sprite[] = [];
  private message = "";
  private messageUntil = 0;
  private hudAt = 0;
  private zombieSpawnAt = 0;
  private zombieWave = 0;
  private dayNightAt = 0;
  private isNight = false;
  private nightOverlay?: Phaser.GameObjects.Rectangle;
  private worldSeed = 0;
  private saveAt = 0;
  private saveKey = "";
  private savePointerKey = "";
  private legacySaveKey = "";
  private storage: Record<string, number> = {};
  private storageArea!: Phaser.Geom.Rectangle;
  private storageChest?: Obj;
  private craftBenchArea!: Phaser.Geom.Rectangle;
  private autoAttack = true;
  private selectedItem: string | null = null;
  private placementGhost?: Phaser.GameObjects.Image;
  private placementOutline?: Phaser.GameObjects.Rectangle;

  constructor(opts: SceneOptions) {
    super("world");
    this.opts = opts;
  }

  create() {
    const { biome, images } = this.opts;
    registerPack(this, images);
    const owner = this.opts.profileId ?? "guest";
    this.savePointerKey = "wildlast-active-v1-" + owner + "-" + biome;
    this.legacySaveKey = this.opts.profileId ? "wildlast-save-v4-" + this.opts.profileId + "-" + biome : "wildlast-save-v3-" + biome;
    let savedWorld: any = null;
    if (this.opts.preview) {
      this.saveKey = "";
    } else if (this.opts.startMode === "load") {
      let worldId = "";
      try { worldId = localStorage.getItem(this.savePointerKey) ?? ""; } catch { /* storage unavailable */ }
      if (!worldId) worldId = "legacy-" + Date.now().toString(36);
      this.saveKey = "wildlast-save-v5-" + owner + "-" + biome + "-" + worldId;
      try { savedWorld = JSON.parse(localStorage.getItem(this.saveKey) ?? localStorage.getItem(this.legacySaveKey) ?? "null"); } catch { savedWorld = null; }
      if (!savedWorld || !Number(savedWorld.seed)) {
        const fallbackId = "recovered-" + Date.now().toString(36);
        this.saveKey = "wildlast-save-v5-" + owner + "-" + biome + "-" + fallbackId;
        savedWorld = null;
        try { localStorage.setItem(this.savePointerKey, fallbackId); } catch { /* storage unavailable */ }
      } else {
        try { localStorage.setItem(this.savePointerKey, worldId); } catch { /* storage unavailable */ }
      }
    } else {
      const worldId = Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 9);
      this.saveKey = "wildlast-save-v5-" + owner + "-" + biome + "-" + worldId;
      try { localStorage.setItem(this.savePointerKey, worldId); } catch { /* storage unavailable */ }
    }
    const storedSeed = this.opts.startMode === "load" ? Number(savedWorld?.seed) || 0 : 0;
    this.worldSeed = storedSeed || Math.floor(Math.random() * 0x7fffffff);
    this.world = generate(biome, this.worldSeed);
    this.buildTiles();
    this.world.props.forEach((p) => this.addObject(p.group, p.id, p.x, p.y, p.kind));
    if (!this.opts.preview) {
      this.placeSpawnCraftBench();
      this.placeSpawnStorageChest();
      this.opts.heroes.forEach((id, i) => this.addHero(id, i));
      // New worlds start with one basic pickaxe in the shared camp chest.
      // This avoids the progression deadlock where stone is required to craft
      // a pickaxe but stone deposits themselves require a pickaxe.
      if (!savedWorld) this.storage = { pickaxe: 1 };
      this.loadGame();
    }
    this.world.spawns.forEach((s) => this.addBeast(s.id, s.x, s.y));
    this.addAmbience();
    // A fresh session begins in daylight. Zombie waves are enabled only during nightfall.
    this.dayNightAt = this.time.now;
    this.zombieSpawnAt = Number.POSITIVE_INFINITY;
    this.nightOverlay = this.add.rectangle(0, 0, this.scale.width, this.scale.height, 0x080d20, 0)
      .setOrigin(0).setScrollFactor(0).setDepth(99990);
    this.cameras.main.setBounds(0, 0, MW * TS, MH * TS).setRoundPixels(true);
    if (this.opts.preview) {
      // Showcase a different safe-looking map location behind the menu on each visit.
      const px = Phaser.Math.Between(12, MW - 12) * TS;
      const py = Phaser.Math.Between(12, MH - 12) * TS;
      this.cameras.main.centerOn(px, py);
      this.cameras.main.setZoom(0.72);
    } else {
      this.cameras.main.centerOn(this.world.start.x, this.world.start.y);
    }
    this.bindKeys();
    this.events.once("shutdown", () => this.saveGame());
    window.addEventListener("pagehide", this.saveOnPageHide);
    this.events.once("shutdown", () => window.removeEventListener("pagehide", this.saveOnPageHide));
    this.say("Daylight: explore and prepare. Zombies emerge only after nightfall.");
  }

  private saveOnPageHide = () => this.saveGame();

  private loadGame() {
    try {
      const saved = JSON.parse(localStorage.getItem(this.saveKey) ?? localStorage.getItem(this.legacySaveKey) ?? "null");
      if (!saved || saved.seed !== this.worldSeed) return;
      this.zombieWave = Number(saved.zombieWave) || 0;
      this.storage = saved.storage && typeof saved.storage === "object" ? saved.storage : {};
      (saved.heroes ?? []).forEach((entry: any, i: number) => {
        const h = this.heroes[i];
        if (!h || h.id !== entry.id) return;
        if (Number.isFinite(entry.x) && Number.isFinite(entry.y) && !this.blocked(entry.x, entry.y)) h.sprite.setPosition(entry.x, entry.y);
        h.hp = Phaser.Math.Clamp(Number(entry.hp) || 5, 1, 5);
        const oldItems = Object.entries(entry.inv && typeof entry.inv === "object" ? entry.inv as Record<string, number> : {});
        h.inv = Object.fromEntries(oldItems.slice(0, 3));
        for (const [item, amount] of oldItems.slice(3)) this.storage[item] = (this.storage[item] ?? 0) + Number(amount || 0);
      });
      for (const entry of saved.placed ?? []) {
        if (!entry || !propGroups.structures?.[entry.id] || !Number.isFinite(entry.x) || !Number.isFinite(entry.y)) continue;
        const placed = this.addObject("structures", entry.id, entry.x, entry.y, "prop");
        placed.placed = true;
      }
      const depleted = new Set<string>(saved.depleted ?? []);
      for (const o of this.objs) if (depleted.has(`${o.id}:${o.x}:${o.y}`)) {
        o.gone = true; o.img.setVisible(false); o.canopy?.setVisible(false);
        const rock = this.isMiningNode(o);
        o.depletedImage = this.add.image(o.x, o.y, "resources-atlas", rock ? "node-depleted-rock" : "node-depleted-plant").setOrigin(0.5, 0.82).setDepth(o.y - 2);
      }
      for (const state of saved.openStates ?? []) {
        const o = this.objs.find(entry => entry.x === state.x && entry.y === state.y && ["gate-closed", "gate-open", "chest-closed", "chest-open"].includes(entry.id));
        if (!o || !["gate-open", "chest-open"].includes(state.id)) continue;
        o.id = state.id;
        (o.img as Phaser.GameObjects.Image).setFrame(state.id);
        if (state.id === "gate-open") o.solid = null;
      }
      this.say("Saved world restored.");
    } catch { this.say("A fresh world was created because the previous save was unreadable."); }
  }

  private saveGame() {
    if (!this.heroes.length || !this.saveKey) return;
    try {
      localStorage.setItem(this.saveKey, JSON.stringify({
        version: 5, seed: this.worldSeed, zombieWave: this.zombieWave, storage: this.storage,
        heroes: this.heroes.map(h => ({ id: h.id, x: h.sprite.x, y: h.sprite.y, hp: h.hp, inv: h.inv })),
        depleted: this.objs.filter(o => o.gone && !o.placed).map(o => `${o.id}:${o.x}:${o.y}`),
        placed: this.objs.filter(o => o.placed).map(o => ({ id: o.id, x: o.x, y: o.y })),
        openStates: this.objs.filter(o => ["gate-open", "chest-open"].includes(o.id)).map(o => ({ id: o.id, x: o.x, y: o.y })),
      }));
    } catch { /* storage can be unavailable or full; gameplay continues */ }
  }

  private bindKeys() {
    const codes = new Set(CONTROLS.flatMap((c) => Object.values(c)));
    const down = (e: KeyboardEvent) => {
      if (!codes.has(e.code)) return;
      e.preventDefault();
      if (!this.held.has(e.code)) this.pressed.add(e.code);
      this.held.add(e.code);
    };
    const up = (e: KeyboardEvent) => this.held.delete(e.code);
    const blur = () => this.held.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    const off = () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
    this.events.once("shutdown", off);
    this.events.once("destroy", off);
  }


  setAutoAttack(on: boolean) { this.autoAttack = on; }

  private structureForItem(item: string, dir: Dir): string | null {
    if (item === "fence") return Math.abs(VEC[dir][0]) ? "fence-h" : "fence-v";
    if (item === "stone-wall-kit") return Math.abs(VEC[dir][0]) ? "wall-stone-h" : "wall-stone-v";
    const fixed: Record<string, string> = {
      "gate-kit": "gate-closed", "storage-kit": "chest-closed", "tent-kit": "outpost-tent",
      "watchtower-kit": "outpost-watchtower", "well-kit": "outpost-well", "banner-kit": "outpost-banner",
    };
    return fixed[item] ?? null;
  }

  setSelectedItem(item: string | null) {
    this.selectedItem = item;
    this.placementGhost?.destroy(); this.placementGhost = undefined;
    this.placementOutline?.destroy(); this.placementOutline = undefined;
    const structureId = item ? this.structureForItem(item, "right") : null;
    if (structureId) {
      const def = propGroups.structures[structureId];
      if (def && this.textures.exists(def.atlas)) {
        this.placementGhost = this.add.image(0, 0, def.atlas, structureId)
          .setOrigin(def.anchor.x / def.width, def.anchor.y / def.height)
          .setScale(0.62).setAlpha(0.58).setDepth(1e5);
      }
    } else if (item && ["plank", "torch", "rope"].includes(item) && this.textures.exists("items-atlas")) {
      this.placementGhost = this.add.image(0, 0, "items-atlas", item)
        .setDisplaySize(item === "rope" ? 22 : 24, item === "rope" ? 14 : 24).setAlpha(0.58).setDepth(1e5);
    }
    if (structureId || (item && ["plank", "torch", "rope"].includes(item))) {
      this.placementOutline = this.add.rectangle(0, 0, 34, 26).setStrokeStyle(2, 0x55ee88).setFillStyle(0x55ee88, 0.12).setDepth(1e5);
    }
    this.say(item ? `${items[item]?.name ?? item} selected. Move to position the preview, then press ACTION to build.` : "Build selection cleared.");
  }

  /** Independent touch joysticks feed each player's own movement input. */

  setJoystickForPlayer(player: number, x: number, y: number) {
    if (player < 0 || player >= this.joysticks.length) return;
    this.joysticks[player] = { x: Phaser.Math.Clamp(x, -1, 1), y: Phaser.Math.Clamp(y, -1, 1) };
  }

  setJoystick(x: number, y: number) { this.setJoystickForPlayer(0, x, y); }

  press(action: keyof (typeof CONTROLS)[number], on: boolean) { this.pressForPlayer(0, action, on); }

  pressForPlayer(player: number, action: keyof (typeof CONTROLS)[number], on: boolean) {
    const code = CONTROLS[player]?.[action];
    if (!code) return;
    if (on) { if (!this.held.has(code)) this.pressed.add(code); this.held.add(code); }
    else this.held.delete(code);
  }

  // ---------- world ----------
  private buildTiles() {
    const map = this.make.tilemap({ tileWidth: TS, tileHeight: TS, width: MW, height: MH });
    const biomeIds: BiomeId[] = ["greenwood", "frostpeak", "sunken-sands", "hollow-marsh", "forgotten-kingdom"];
    const terrain = new Map<BiomeId, number>();
    const waterSets = new Map<BiomeId, number>();
    const all: Phaser.Tilemaps.Tileset[] = [];
    for (let i = 0; i < biomeIds.length; i++) {
      const id = biomeIds[i], tgid = 1 + i * 128, wgid = 65 + i * 128;
      const t = map.addTilesetImage(`t-${id}`, `${id}-terrain`, TS, TS, 0, 0, tgid)!;
      const w = map.addTilesetImage(`w-${id}`, `${id}-water`, TS, TS, 0, 0, wgid)!;
      terrain.set(id, tgid); waterSets.set(id, wgid); all.push(t, w);
    }
    const ground = map.createBlankLayer("ground", all)!.setDepth(-30);
    const over = map.createBlankLayer("over", all)!.setDepth(-20);
    this.water = map.createBlankLayer("water", all)!.setDepth(-25);
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      const k = y * MW + x, biome = this.world.biomes[k];
      const tg = terrain.get(biome)!, wg = waterSets.get(biome)!, w = this.world.water[k];
      ground.putTileAt(tg + this.world.ground[k], x, y);
      if (w) {
        this.water.putTileAt(wg + (w % 64), x, y);
        this.waterTiles.push({ x, y, mask: w, firstgid: wg });
      }
      if (w) continue;
      const { road, path, cliff } = this.world;
      if (road[k]) over.putTileAt(tg + 24 + (road[k] | path[k]), x, y);
      else if (path[k]) over.putTileAt(tg + 8 + path[k], x, y);
      else if (cliff[k]) over.putTileAt(tg + 40 + cliff[k], x, y);
    }
    this.time.addEvent({ delay: 200, loop: true, callback: () => {
      this.waterFrame = (this.waterFrame + 1) % 4;
      for (const t of this.waterTiles) this.water.getTileAt(t.x, t.y)!.index = t.firstgid + ((this.waterFrame * 16 + t.mask) % 64);
    }});
  }
  private addObject(group: string, id: string, x: number, y: number, kind: string): Obj {
    const def = propGroups[group][id];
    const ox = def.anchor.x, oy = def.anchor.y;
    let img: Obj["img"];
    let canopy: Obj["canopy"];
    if (kind === "tree") {
      img = this.add.image(x, y, def.atlas, `${id}-trunk`).setOrigin(ox / def.width, oy / def.height).setDepth(y);
      canopy = this.add.image(x, y, def.atlas, `${id}-canopy`).setOrigin(ox / def.width, oy / def.height).setDepth(y + 0.5);
    } else if (kind === "tuft") {
      const s = this.add.sprite(x, y, `${group}/${id}`).setOrigin(ox / def.frameWidth!, oy / def.frameHeight!).setDepth(y - 4);
      s.play({ key: `${group}/${id}-sway`, startFrame: (x * 7 + y) % 4 });
      // Natural scatter: vary size, opacity, and mirroring so grass patches do not look stamped; preserve the natural forest floor.
      s.setScale(Phaser.Math.FloatBetween(0.78, 1.24)).setAlpha(Phaser.Math.FloatBetween(0.72, 1));
      s.setFlipX(Phaser.Math.Between(0, 1) === 1);
      img = s;
    } else {
      img = this.add.image(x, y, def.atlas, id).setOrigin(ox / def.width, oy / def.height);
      const flat = id.startsWith("bridge") || id.startsWith("lily");
      img.setDepth(flat ? -10 : y);
    }
    const c = def.collision;
    const obj: Obj = { group, id, def, x, y, img, canopy, hits: 0, solid: c ? new Phaser.Geom.Rectangle(x + c.x, y + c.y, c.w, c.h) : null };
    if (kind !== "tuft") this.objs.push(obj);
    if (obj.solid) this.bucket(obj);
    return obj;
  }

  private bucket(o: Obj) {
    const r = o.solid!;
    for (let gx = Math.floor(r.left / 128); gx <= Math.floor(r.right / 128); gx++)
      for (let gy = Math.floor(r.top / 128); gy <= Math.floor(r.bottom / 128); gy++) {
        const k = `${gx},${gy}`;
        if (!this.buckets.has(k)) this.buckets.set(k, []);
        this.buckets.get(k)!.push(o);
      }
  }

  private blocked(x: number, y: number, flying = false) {
    if (x < 8 || y < 16 || x > MW * TS - 8 || y > MH * TS - 4) return true;
    if (flying) return false;
    const tx = Math.floor(x / TS), ty = Math.floor(y / TS), k = ty * MW + tx;
    const u = x / TS - tx, v = y / TS - ty;
    const inside = (m: number) => ((m & 1 ? 1 - u : 0) + (m & 2 ? u : 0)) * (1 - v) + ((m & 4 ? 1 - u : 0) + (m & 8 ? u : 0)) * v > 0.5;
    if (!this.world.bridges.has(k) && inside(this.world.water[k])) return true;
    if (inside(this.world.cliff[k])) return true;
    for (const o of this.buckets.get(`${Math.floor(x / 128)},${Math.floor(y / 128)}`) ?? []) if (!o.gone && o.solid?.contains(x, y)) return true;
    return false;
  }

  private move(s: Phaser.GameObjects.Sprite, dx: number, dy: number, flying = false) {
    const free = (x: number, y: number) => !this.blocked(x - 6, y, flying) && !this.blocked(x + 6, y, flying) && !this.blocked(x, y - 5, flying);
    let moved = false;
    if (dx && free(s.x + dx, s.y)) { s.x += dx; moved = true; }
    if (dy && free(s.x, s.y + dy)) { s.y += dy; moved = true; }
    s.setDepth(90001 + s.y / 100000);
    return moved;
  }

  // ---------- heroes ----------
  private addHero(id: string, i: number) {
    const def = characters[id];
    const offsets: [number, number][] = [[-28, -18], [28, -18], [-28, 22], [28, 22]];
    const [ox, oy] = offsets[i] ?? [i * 24, 0];
    const x = this.world.start.x + ox, y = this.world.start.y + oy;
    const sprite = this.add.sprite(x, y, id).setOrigin(def.anchor.x / 64, def.anchor.y / 64).setDepth(90001 + y / 100000);
    sprite.play(`${id}-idle-down`);
    const marker = this.add.image(x, y - 50, this.uiTexture(i)).setDepth(1e5);
    const hero: Hero = { id, sprite, marker, dir: "down", hp: 5, vx: 0, vy: 0, inv: {}, state: "free", dust: 0, downAt: 0, safeUntil: 0, nextAutoAttack: 0 };
    sprite.on("animationupdate", (anim: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame) => this.heroEvent(hero, anim.key, frame.index - 1));
    sprite.on("animationcomplete", () => {
      if (hero.state === "down") return;
      if (hero.state === "gather" && hero.node && !hero.node.gone &&
          Math.hypot(hero.node.x - sprite.x, hero.node.y - sprite.y) < 66) {
        sprite.play(`${hero.id}-gather-${hero.dir}`);
        return;
      }
      hero.state = "free";
      hero.node = undefined;
    });
    this.heroes.push(hero);
  }

  private uiTexture(i: number) {
    const key = `marker-${i}`;
    if (!this.textures.exists(key)) {
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      g.fillStyle(0x1a1226).fillTriangle(0, 0, 11, 0, 5.5, 8);
      g.fillStyle(i ? 0x5cd0ff : 0xffd24c).fillTriangle(2, 1, 9, 1, 5.5, 6);
      g.generateTexture(key, 11, 8);
      g.destroy();
    }
    return key;
  }

  private updateHero(h: Hero, i: number, dt: number, time: number) {
    const keys = CONTROLS[i], s = h.sprite;
    h.marker.setPosition(s.x, s.y - 50 + Math.sin(time / 200) * 2);
    if (h.state === "down") {
      if (time > h.downAt + 3500) {
        h.state = "free"; h.hp = 5; h.safeUntil = time + 3000;
        s.setPosition(this.world.start.x, this.world.start.y);
        s.play(`${h.id}-idle-down`);
      }
      return;
    }
    s.setAlpha(time < h.safeUntil && Math.floor(time / 100) % 2 ? 0.55 : 1);
    if (h.state === "gather") {
      if (h.node && !h.node.gone && this.touchingNode(s.x, s.y, h.node)) return;
      h.state = "free";
      h.node = undefined;
    }
    if (h.state !== "free") { h.vx = 0; h.vy = 0; return; }

    // Resource gathering requires physical contact: walk right up to the tree/rock.
    if (time >= h.nextAutoAttack) {
      const mineral = this.nearest(s.x, s.y, 58, (o) => this.isMiningNode(o) && this.touchingNode(s.x, s.y, o));
      if (mineral && (h.inv.pickaxe ?? 0) <= 0) {
        this.say("Mineral deposit found. Withdraw a pickaxe from the starting chest to mine it.");
        h.nextAutoAttack = time + 1600;
      }
      const node = this.nearest(s.x, s.y, 58, (o) => !!o.def.drops && (!this.isMiningNode(o) || (h.inv.pickaxe ?? 0) > 0) && this.canCarry(h, o.def.drops!) && this.touchingNode(s.x, s.y, o));
      if (node) {
        h.node = node;
        h.dir = this.face(node.x - s.x, node.y - s.y);
        h.nextAutoAttack = time + 180;
        h.state = "gather";
        s.play(`${h.id}-gather-${h.dir}`);
        return;
      }
    }

    if (this.pressed.has(keys.attack)) {
      h.state = "attack";
      s.play(`${h.id}-attack-${h.dir}`);
      return;
    }
    // Automatically engage the nearest hostile creature when it enters attack range.
    if (this.autoAttack && time >= h.nextAutoAttack) {
      let target: Beast | undefined, nearest = 92;
      for (const beast of this.beasts) {
        if (beast.dead) continue;
        const distance = Math.hypot(beast.sprite.x - s.x, beast.sprite.y - s.y);
        if (distance < nearest) { nearest = distance; target = beast; }
      }
      if (target) {
        h.dir = this.face(target.sprite.x - s.x, target.sprite.y - s.y);
        h.nextAutoAttack = time + 720;
        h.state = "attack";
        s.play(`${h.id}-attack-${h.dir}`);
        return;
      }
    }
    if (this.pressed.has(keys.gather)) {
      const nearbyMineral = this.nearest(s.x, s.y, 58, (o) => this.isMiningNode(o));
      if (nearbyMineral && (h.inv.pickaxe ?? 0) <= 0) {
        this.say("You need a pickaxe. Craft one at the workbench, then mine this deposit.");
        return;
      }
      const node = this.nearest(s.x, s.y, 44, (o) => !!o.def.drops && (!this.isMiningNode(o) || (h.inv.pickaxe ?? 0) > 0) && this.touchingNode(s.x, s.y, o));
      if (node) {
        if (!this.canCarry(h, node.def.drops!)) {
          this.say("Inventory full: store an item type in the chest before gathering something new.");
          return;
        }
        h.node = node;
        h.dir = this.face(node.x - s.x, node.y - s.y);
        h.state = "gather";
        s.play(`${h.id}-gather-${h.dir}`);
        this.say(this.isMiningNode(node) ? "Mining started. Each pickaxe strike damages the deposit." : "Gathering resource…");
        return;
      }
      this.say("Move closer to a resource deposit to gather it.");
    }
    if (this.pressed.has(keys.interact)) {
      if (this.selectedItem) { this.useSelected(h); return; }
      // Mobile ACTION is context-sensitive: gather nearby resource nodes first,
      // otherwise use it for chests, gates, campfires and other interactions.
      const resource = this.nearest(s.x, s.y, 58, (o) => !!o.def.drops);
      if (resource) {
        if (this.isMiningNode(resource) && (h.inv.pickaxe ?? 0) <= 0) {
          this.say("You need a pickaxe to mine stone and ore. Craft one at the workbench first.");
          return;
        }
        if (!this.touchingNode(s.x, s.y, resource)) {
          this.say("Move closer and stand beside the resource before gathering.");
          return;
        }
        if (!this.canCarry(h, resource.def.drops!)) {
          this.say("Inventory full: store an item type in the chest before gathering something new.");
          return;
        }
        h.node = resource;
        h.dir = this.face(resource.x - s.x, resource.y - s.y);
        h.state = "gather";
        s.play(`${h.id}-gather-${h.dir}`);
        this.say(this.isMiningNode(resource) ? "Mining started · keep striking until the deposit breaks." : resource.def.drops === "wood" ? "Chopping wood…" : `Gathering ${items[resource.def.drops]?.name ?? resource.def.drops}…`);
        return;
      }
      h.state = "interact";
      s.play(`${h.id}-interact-${h.dir}`);
      return;
    }
    let inputX = (this.held.has(keys.right) ? 1 : 0) - (this.held.has(keys.left) ? 1 : 0);
    let inputY = (this.held.has(keys.down) ? 1 : 0) - (this.held.has(keys.up) ? 1 : 0);
    const joystick = this.joysticks[i];
    if (Math.abs(joystick.x) > 0.01 || Math.abs(joystick.y) > 0.01) {
      inputX = joystick.x;
      inputY = joystick.y;
    }
    const inputLength = Math.hypot(inputX, inputY);
    if (inputLength > 1) { inputX /= inputLength; inputY /= inputLength; }
    // WILDLAST uses permanent run mode: all directional movement is at run speed.
    const run = true;
    const targetSpeed = 150;
    const targetX = inputX * targetSpeed;
    const targetY = inputY * targetSpeed;
    const movingInput = inputLength > 0.01;
    // Fast acceleration, gentle release braking: responsive rather than stiff or slippery.
    const response = movingInput ? 13 : 17;
    const blend = 1 - Math.exp(-response * dt);
    h.vx = Phaser.Math.Linear(h.vx, targetX, blend);
    h.vy = Phaser.Math.Linear(h.vy, targetY, blend);
    if (Math.abs(h.vx) < 2) h.vx = 0;
    if (Math.abs(h.vy) < 2) h.vy = 0;
    const velocity = Math.hypot(h.vx, h.vy);
    if (velocity < 4) {
      s.play(`${h.id}-idle-${h.dir}`, true);
      return;
    }
    h.dir = this.face(h.vx, h.vy);
    let dx = h.vx * dt, dy = h.vy * dt;
    // Do not clamp movement against another hero here: the old 1 - i lookup
    // produced invalid indices for party members 3 and 4 and crashed the
    // shared update loop. The shared camera already zooms to keep the party visible.
    this.move(s, dx, dy);
    s.play(`${h.id}-${run ? "run" : "walk"}-${h.dir}`, true);
    if (run && movingInput && time > h.dust) {
      h.dust = time + 180;
      this.burst("dust", s.x, s.y - 6, s.y - 1);
    }
  }

  private face(dx: number, dy: number): Dir {
    return Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "up" : "down";
  }

  private heroEvent(h: Hero, key: string, frame: number) {
    const s = h.sprite, [vx, vy] = VEC[h.dir];
    if (key.includes("-gather-") && frame === 3 && h.node && !h.node.gone) {
      const n = h.node;
      const drop = n.def.drops!;
      const kind = /wood|log/.test(drop + n.id) ? "wood-chips" : /herb|berr|fiber/.test(drop) ? "leaf-burst" : "stone-shards";
      this.burst(kind, n.x, n.y - 12, n.y + 1);
      this.tweens.add({ targets: [n.img, n.canopy].filter(Boolean), x: n.x + 2, duration: 40, yoyo: true, repeat: 1 });
      const requiredHits = this.isMiningNode(n) ? 4 : 3;
      const hitCount = ++n.hits;
      if (this.isMiningNode(n)) this.say(`Mining ${items[drop]?.name ?? drop} · ${Math.min(hitCount, requiredHits)}/${requiredHits} strikes`);
      if (hitCount >= requiredHits) {
        const quantity = this.isMiningNode(n) ? 1 : 2;
        if (this.give(h, drop, quantity)) {
          this.burst("collect-sparkle", n.x, n.y - 16, 1e5);
          this.deplete(n);
          this.say(`Collected ${items[drop]?.name ?? drop} ×${quantity}. Deposit exhausted.`);
          this.publishHud();
        } else {
          n.hits = 0;
          // Stop the gather-animation loop when the inventory cannot accept this drop.
          h.state = "free";
          h.node = undefined;
          h.nextAutoAttack = this.time.now + 900;
          s.play(`${h.id}-idle-${h.dir}`);
          this.say("Inventory full: gathering stopped. Visit the chest and store an item type to make room.");
        }
      }
    }
    if (key.includes("-attack-") && frame === 3) {
      const weapon = characters[h.id].weapon;
      if (weapon === "bow" || weapon === "staff") {
        const shot = weapon === "bow"
          ? this.add.rectangle(s.x + vx * 18, s.y - 18 + vy * 12, vx ? 12 : 2, vx ? 2 : 12, 0xf0ddb0)
          : this.add.circle(s.x + vx * 20, s.y - 22 + vy * 14, 4, 0x8ff5e4).setStrokeStyle(2, 0x38b8a8);
        shot.setDepth(s.y + 2);
        let hit = false;
        this.tweens.add({
          targets: shot, x: shot.x + vx * 190, y: shot.y + vy * 190, duration: 420,
          onUpdate: () => {
            if (hit) return;
            const b = this.beasts.find((b) => !b.dead && Math.hypot(b.sprite.x - shot.x, b.sprite.y - 12 - shot.y) < 18);
            if (b) { hit = true; shot.setVisible(false); this.hurtBeast(b, h); }
          },
          onComplete: () => shot.destroy(),
        });
      } else {
        this.burst("slash-arc", s.x + vx * 16, s.y - 18 + vy * 14, s.y + 2, h.dir);
        for (const b of this.beasts)
          if (!b.dead && Math.hypot(b.sprite.x - (s.x + vx * 24), b.sprite.y - (s.y + vy * 20)) < 58) this.hurtBeast(b, h);
      }
    }
    if (key.includes("-interact-") && frame === 2) this.useSelected(h);
  }

  private touchingNode(x: number, y: number, o: Obj) {
    if (o.solid) {
      const nearestX = Phaser.Math.Clamp(x, o.solid.left, o.solid.right);
      const nearestY = Phaser.Math.Clamp(y, o.solid.top, o.solid.bottom);
      return Math.hypot(x - nearestX, y - nearestY) <= 12;
    }
    return Math.hypot(o.x - x, o.y - y) <= 24;
  }

  private nearest(x: number, y: number, reach: number, test: (o: Obj) => boolean) {
    let best: Obj | undefined, bd = reach;
    for (const o of this.objs) {
      if (o.gone || !test(o)) continue;
      const half = o.def.collision ? o.def.collision.w / 2 : 0;
      const d = Math.hypot(o.x - x, o.y - y) - half * 0.6;
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }

  private deplete(n: Obj) {
    n.gone = true;
    n.img.setVisible(false);
    n.canopy?.setVisible(false);
    const rock = this.isMiningNode(n);
    n.depletedImage = this.add.image(n.x, n.y, "resources-atlas", rock ? "node-depleted-rock" : "node-depleted-plant").setOrigin(0.5, 0.82).setDepth(n.y - 2);
    this.saveGame();
  }

  private interact(h: Hero) {
    const s = h.sprite;
    const o = this.nearest(s.x, s.y, 52, (o) => !!o.def.interact && !o.def.drops);
    if (!o) return this.say("Nothing to interact with.");
    if (o.id === "chest-closed" || o.id === "chest-open") {
      o.id = "chest-open";
      (o.img as Phaser.GameObjects.Image).setFrame("chest-open");
      this.say("Shared storage opened.");
    } else if (o.id.startsWith("gate")) {
      const open = o.id === "gate-closed";
      o.id = open ? "gate-open" : "gate-closed";
      (o.img as Phaser.GameObjects.Image).setFrame(o.id);
      o.gone = false;
      o.solid = open ? null : new Phaser.Geom.Rectangle(o.x - 32, o.y - 12, 64, 12);
      if (!open) this.bucket(o);
      this.say(open ? "Gate opened." : "Gate closed.");
    } else if (o.id === "campfire") {
      const on = !(this.fires[0] as Phaser.GameObjects.Sprite).visible;
      this.fires.forEach((f) => (f as Phaser.GameObjects.Sprite).setVisible(on));
      this.say(on ? "Campfire lit." : "Campfire put out.");
    } else {
      h.hp = 5;
      this.burst("heal-rise", s.x, s.y - 20, 1e5);
      this.say(o.id === "workbench" ? "The workbench is ready for crafting." : "You rest a moment. Health restored.");
    }
  }

  /** Craft an item from the active player's gathered inventory; update the HUD immediately. */

  private useSelected(h: Hero) {
    const id = this.selectedItem;
    if (!id) {
      const node = this.nearest(h.sprite.x, h.sprite.y, 58, (o) => !!o.def.drops);
      if (node) {
        h.node = node;
        h.dir = this.face(node.x - h.sprite.x, node.y - h.sprite.y);
        h.state = "gather";
        h.sprite.play(`${h.id}-gather-${h.dir}`);
        this.say("Gathering… keep holding ACTION.");
        return;
      }
      this.interact(h);
      return;
    }
    const count = h.inv[id] ?? 0;
    if (count <= 0) { this.say("You no longer have that item."); this.setSelectedItem(null); return; }
    if (id === "axe" || id === "pickaxe") {
      const node = this.nearest(h.sprite.x, h.sprite.y, 44, (o) => {
        if (!o.def.drops) return false;
        return id === "axe" ? /tree|log|stump|node-wood/.test(o.id) : this.isMiningNode(o);
      });
      if (!node) { this.say(id === "axe" ? "Move near a tree to use the axe." : "Move near a rock to use the pickaxe."); return; }
      h.node = node; h.dir = this.face(node.x - h.sprite.x, node.y - h.sprite.y); h.state = "gather";
      this.held.add(CONTROLS[0].gather);
      h.sprite.play(`${h.id}-gather-${h.dir}`);
      this.say(`${items[id].name} used. Gathering automatically.`);
      return;
    }
    if (id === "fence" || id === "gate-kit" || id === "storage-kit" || id === "stone-wall-kit" || id === "tent-kit" || id === "watchtower-kit" || id === "well-kit" || id === "banner-kit") {
      const [vx, vy] = VEC[h.dir];
      const x = Math.round((h.sprite.x + vx * 34) / TS) * TS + TS / 2;
      const y = Math.round((h.sprite.y + vy * 28) / TS) * TS + TS / 2;
      if (this.blocked(x, y) || Math.hypot(x - h.sprite.x, y - h.sprite.y) < 24) { this.say("That spot is blocked. Move to an open space."); return; }
      const structureId = this.structureForItem(id, h.dir);
      if (!structureId) { this.say("This structure is not available yet."); return; }
      const placed = this.addObject("structures", structureId, x, y, "prop");
      placed.placed = true;
      h.inv[id] = count - 1; if (h.inv[id] <= 0) delete h.inv[id];
      this.say(`${structureId.replace(/-/g, " ")} placed from the survival asset pack.`);
      this.publishHud();
      this.saveGame();
      if ((h.inv[id] ?? 0) <= 0) this.setSelectedItem(null);
      return;
    }
    if (id === "plank" || id === "torch" || id === "rope") {
      const [vx, vy] = VEC[h.dir];
      const x = Math.round((h.sprite.x + vx * 34) / TS) * TS + TS / 2;
      const y = Math.round((h.sprite.y + vy * 28) / TS) * TS + TS / 2;
      if (this.blocked(x, y) || Math.hypot(x - h.sprite.x, y - h.sprite.y) < 24) {
        this.say("That spot is blocked. Move to an open space."); return;
      }
      const key = "items-atlas";
      let placed: Obj["img"];
      let solid: Phaser.Geom.Rectangle | null;
      if (id === "fence") {
        const art = this.add.graphics().setDepth(y + 1);
        art.fillStyle(0x70451f, 1); art.fillRect(x - 15, y - 9, 5, 20); art.fillRect(x + 10, y - 9, 5, 20);
        art.fillStyle(0xb98243, 1); art.fillRect(x - 13, y - 7, 26, 4); art.fillRect(x - 13, y + 1, 26, 4);
        art.lineStyle(1, 0xe0b875, 0.9); art.strokeRect(x - 13, y - 7, 26, 4); art.strokeRect(x - 13, y + 1, 26, 4);
        placed = art as unknown as Phaser.GameObjects.Image;
        solid = new Phaser.Geom.Rectangle(x - 15, y - 9, 30, 20);
      } else {
        if (!this.textures.exists(key)) { this.say("Item artwork is not ready."); return; }
        placed = this.add.image(x, y, key, id).setDisplaySize(id === "plank" ? 26 : id === "rope" ? 22 : 22, id === "plank" ? 16 : id === "rope" ? 14 : 24).setDepth(y + 1);
        solid = id === "rope" ? null : new Phaser.Geom.Rectangle(x - 11, y - 7, 22, 14);
      }
      const obj: Obj = { group: "placed", id: `placed-${id}`, def: { atlas: key, width: 30, height: 24, anchor: { x: 15, y: 12 }, collision: solid ? { x: -15, y: -9, w: 30, h: 20 } : null, interact: null }, x, y, img: placed, solid, hits: 0 };
      this.objs.push(obj); if (solid) this.bucket(obj);
      h.inv[id] = count - 1; if (h.inv[id] <= 0) delete h.inv[id];
      this.say(`${id === "fence" ? "Wooden fence" : items[id].name} placed!`);
      this.publishHud();
      this.saveGame();
      if ((h.inv[id] ?? 0) <= 0) this.setSelectedItem(null);
      return;
    }
    if (id === "potion-health") {
      h.hp = 5; h.inv[id] = count - 1; if (h.inv[id] <= 0) delete h.inv[id];
      this.burst("heal-rise", h.sprite.x, h.sprite.y - 20, 1e5);
      this.say("Health restored!");
      this.publishHud();
      if ((h.inv[id] ?? 0) <= 0) this.setSelectedItem(null);
      return;
    }
    this.say(`${items[id]?.name ?? id} is not placeable yet.`);
  }

  craft(playerIndex: number, recipeId: string) {
    const hero = this.heroes[playerIndex];
    if (!hero || !this.isNearCraftBench(hero)) return;
    const recipe = CRAFT_RECIPES.find((entry) => entry.id === recipeId);
    if (!hero || !recipe) return;
    const missing = Object.entries(recipe.cost).filter(([item, amount]) => (hero.inv[item] ?? 0) + (this.storage[item] ?? 0) < amount);
    if (missing.length) {
      this.say("Missing materials: " + missing.map(([item, amount]) => item.replace(/-/g, " ") + " ×" + (amount - (hero.inv[item] ?? 0) - (this.storage[item] ?? 0))).join(", ") + ".");
      return;
    }
    // Crafting draws from the active survivor first, then the shared camp chest.
    for (const [item, amount] of Object.entries(recipe.cost)) {
      const personal = Math.min(hero.inv[item] ?? 0, amount);
      const fromChest = amount - personal;
      hero.inv[item] = (hero.inv[item] ?? 0) - personal;
      this.storage[item] = (this.storage[item] ?? 0) - fromChest;
      if (hero.inv[item] <= 0) delete hero.inv[item];
      if (this.storage[item] <= 0) delete this.storage[item];
    }
    const inventoryHasRoom = this.canCarry(hero, recipe.result);
    if (inventoryHasRoom) hero.inv[recipe.result] = (hero.inv[recipe.result] ?? 0) + recipe.amount;
    else this.storage[recipe.result] = (this.storage[recipe.result] ?? 0) + recipe.amount;
    this.say("Crafted " + recipe.name + " ×" + recipe.amount + ". " + (inventoryHasRoom ? "Added to inventory." : "Inventory full: stored in camp chest."));
    this.publishHud();
    this.saveGame();
  }

  private give(h: Hero, item: string, n: number) {
    if (!(item in h.inv) && Object.keys(h.inv).length >= 3) {
      this.say("Inventory full: only 3 different item types fit. Store something in the chest first.");
      return false;
    }
    h.inv[item] = (h.inv[item] ?? 0) + n;
    return true;
  }

  private publishHud(message = this.message) {
    this.opts.onHud({
      players: this.heroes.map((h) => ({ id: h.id, hp: h.hp, inv: { ...h.inv }, down: h.state === "down", nearBench: this.isNearCraftBench(h), nearStorage: this.isNearStorage(h), inventorySlots: Object.keys(h.inv).length })),
      storage: { ...this.storage }, message,
    });
  }

  private canCarry(h: Hero, item: string) { return item in h.inv || Object.keys(h.inv).length < 3; }

  deposit(playerIndex: number, item: string, amount: number) {
    const h = this.heroes[playerIndex]; if (!h || !this.isNearStorage(h)) return;
    const have = h.inv[item] ?? 0, move = Math.min(have, Math.max(0, Math.floor(amount)));
    if (!move) return;
    this.storage[item] = (this.storage[item] ?? 0) + move;
    h.inv[item] = have - move; if (h.inv[item] <= 0) delete h.inv[item];
    this.say(`Stored ${item.replace(/-/g, " ")} ×${move}.`); this.publishHud(); this.saveGame();
  }

  withdraw(playerIndex: number, item: string, amount: number) {
    const h = this.heroes[playerIndex]; if (!h || !this.isNearStorage(h)) return;
    const have = this.storage[item] ?? 0, move = Math.min(have, Math.max(0, Math.floor(amount)));
    if (!move) return;
    if (!this.canCarry(h, item)) { this.say("Inventory full: store one item type before taking something new."); this.publishHud(); return; }
    h.inv[item] = (h.inv[item] ?? 0) + move;
    this.storage[item] = have - move; if (this.storage[item] <= 0) delete this.storage[item];
    this.say(`Took ${item.replace(/-/g, " ")} ×${move}.`); this.publishHud(); this.saveGame();
  }

  private say(m: string) {
    this.message = m;
    this.messageUntil = this.time.now + 3500;
  }

  // ---------- creatures ----------
  private placeSpawnCraftBench() {
    // Keep the crafting station well outside the four-player spawn cluster.
    const x = this.world.start.x + 224, y = this.world.start.y + 40;
    // Use the actual workbench prop supplied by the WILDLAST survival asset pack.
    const table = this.addObject("structures", "workbench", x, y, "prop");
    // The collision rectangle is the tabletop/base itself, where a hero cannot stand.
    // Use a generous approach zone around the bench so players can activate it from the front or sides.
    this.craftBenchArea = new Phaser.Geom.Rectangle(x - 48, y - 30, 96, 72);
  }
  private isNearCraftBench(h: Hero) {
    return !!this.craftBenchArea && Phaser.Geom.Rectangle.Contains(this.craftBenchArea, h.sprite.x, h.sprite.y);
  }

  private placeSpawnStorageChest() {
    const x = this.world.start.x - 168, y = this.world.start.y + 36;
    this.storageChest = this.addObject("structures", "chest-closed", x, y, "prop");
    this.storageArea = new Phaser.Geom.Rectangle(x - 54, y - 34, 108, 76);
  }

  private isNearStorage(h: Hero) {
    return !!this.storageArea && Phaser.Geom.Rectangle.Contains(this.storageArea, h.sprite.x, h.sprite.y);
  }

  private isMiningNode(o: Obj) {
    return /stone|iron-ore|copper-ore|gold-ore|coal|crystal/.test(o.def.drops ?? "") || /node-(stone|iron|copper|gold|coal|crystal)|rock|boulder|ore/.test(o.id);
  }

  private addBeast(id: string, x: number, y: number, zombiePackEnemy = false) {
    const spirit = creatures[id].behaviour === "spirit";
    for (let r = 0; r < 200 && this.blocked(x, y, spirit); r += 12) { x += Math.cos(r) * 14; y += Math.sin(r) * 14; }
    const zombieTypes = ["walker", "runner", "crawler", "rotten", "armored", "brute", "mutated", "night-stalker"];
    const requestedZombieType = zombiePackEnemy ? zombieTypes[this.beasts.filter((b) => b.zombiePackEnemy).length % zombieTypes.length] : undefined;
    const zombieTexture = requestedZombieType ? `zombie-${requestedZombieType}-idle` : "";
    const hasZombieSheet = !!zombieTexture && this.textures.exists(zombieTexture);
    const zombieType = hasZombieSheet ? requestedZombieType : undefined;
    const sprite = hasZombieSheet
      ? this.add.sprite(x, y, zombieTexture).setOrigin(0.5, 0.75).setDepth(y)
      : this.add.sprite(x, y, id).setOrigin(0.5, 56 / 64).setDepth(y);
    if (hasZombieSheet) sprite.setScale(zombieType === "brute" ? 1.16 : zombieType === "crawler" ? 0.9 : 1);
    else if (zombiePackEnemy) sprite.setTint(0x849078);
    sprite.play(hasZombieSheet ? `zombie-${zombieType}-idle-down` : `${id}-idle-down`);
    const hp = /bear|golem|yeti|lurker/.test(id) ? 5 : /rabbit|crow|lizard/.test(id) ? 1 : 3;
    const zombieHp = zombieType === "brute" ? 9 : zombieType === "armored" ? 7 : zombieType === "mutated" ? 6 : 4;
    this.beasts.push({ id, sprite, dir: "down", mode: "idle", until: 0, vx: 0, vy: 0, hp: zombiePackEnemy ? zombieHp : hp, home: new Phaser.Math.Vector2(x, y), dead: false, zombiePackEnemy, zombieType });
  }

  private updateBeast(b: Beast, dt: number, time: number) {
    if (b.dead) return;
    const s = b.sprite, kind = creatures[b.id].behaviour;
    let target: Hero | undefined, dist = 1e9;
    for (const h of this.heroes) {
      if (h.state === "down") continue;
      const d = Math.hypot(h.sprite.x - s.x, h.sprite.y - s.y);
      if (d < dist) { dist = d; target = h; }
    }
    const go = (mode: Beast["mode"], dx: number, dy: number, speed: number, ms: number) => {
      const len = Math.hypot(dx, dy) || 1;
      b.mode = mode; b.vx = (dx / len) * speed; b.vy = (dy / len) * speed; b.until = time + ms;
      if (dx || dy) b.dir = this.face(dx, dy);
    };
    if (b.mode !== "interact" && target && kind === "hostile" && dist < 120 && time > target.safeUntil) {
      if (dist < 28) {
        go("interact", target.sprite.x - s.x, target.sprite.y - s.y, 0, 900);
        b.vx = b.vy = 0;
        const t = target;
        this.time.delayedCall(420, () => !b.dead && Math.hypot(t.sprite.x - s.x, t.sprite.y - s.y) < 36 && this.hurtHero(t));
      } else go(dist > 70 ? "run" : "walk", target.sprite.x - s.x, target.sprite.y - s.y, dist > 70 ? 70 : 42, 200);
    } else if (b.mode !== "interact" && target && kind === "passive" && dist < 56) {
      go("run", s.x - target.sprite.x, s.y - target.sprite.y, 105, 700);
    } else if (time > b.until) {
      const r = Math.random();
      const far = Math.hypot(b.home.x - s.x, b.home.y - s.y) > 90;
      if (r < 0.45) go("walk", far ? b.home.x - s.x : Math.random() - 0.5, far ? b.home.y - s.y : Math.random() - 0.5, 26, 900 + Math.random() * 1500);
      else go(r < 0.62 ? "interact" : "idle", 0, 0, 0, 900 + Math.random() * 1800);
    }
    if (b.vx || b.vy) {
      if (!this.move(s, b.vx * dt, b.vy * dt, kind === "spirit")) b.until = 0;
    }
    if (b.zombieType) {
      if (!b.hitUntil || time >= b.hitUntil) {
        const anim = b.mode === "interact" ? "attack" : b.mode === "run" ? "run" : b.mode === "walk" ? "walk" : "idle";
        s.play(`zombie-${b.zombieType}-${anim}-${b.dir}`, true);
      }
    } else s.play(`${b.id}-${b.mode}-${b.dir}`, true);
  }

  private hurtBeast(b: Beast, h: Hero) {
    const s = b.sprite;
    this.burst("hit-spark", s.x, s.y - 16, 1e5);
    s.setTintFill(0xffffff);
    this.time.delayedCall(90, () => s.clearTint());
    if (--b.hp > 0) {
      if (b.zombieType) {
        b.hitUntil = this.time.now + 340;
        s.play(`zombie-${b.zombieType}-hit-${b.dir}`, true);
      }
      return;
    }
    b.dead = true;
    if (b.zombieType) {
      s.play(`zombie-${b.zombieType}-death-${b.dir}`);
      this.tweens.add({ targets: s, alpha: 0, y: s.y + 5, delay: 650, duration: 450 });
    } else this.tweens.add({ targets: s, alpha: 0, y: s.y + 4, duration: 500 });
    this.give(h, DROPS[b.id] ?? "bone", 1);
    this.burst("collect-sparkle", s.x, s.y - 14, 1e5);
    this.time.delayedCall(25000, () => {
      s.setPosition(b.home.x, b.home.y).setAlpha(1);
      b.hp = b.zombiePackEnemy ? 4 : 3; b.dead = false; b.until = 0;
    });
  }

  private hurtHero(h: Hero) {
    if (h.state === "down" || this.time.now < h.safeUntil) return;
    h.hp--;
    h.safeUntil = this.time.now + 900;
    if (h.hp <= 0) {
      h.state = "down";
      h.downAt = this.time.now;
      h.sprite.setAlpha(1).play(`${h.id}-defeat-${h.dir}`);
    } else {
      h.state = "damage";
      h.sprite.play(`${h.id}-damage-${h.dir}`);
    }
  }

  // ---------- effects ----------
  private burst(name: string, x: number, y: number, depth: number, dir?: Dir) {
    const f = this.add.sprite(x, y, `fx-${name}`).setDepth(depth);
    if (dir) f.setAngle({ right: 45, down: 135, left: 225, up: -45 }[dir]);
    f.play(`fx-${name}-play`);
    f.once("animationcomplete", () => f.destroy());
  }

  private addAmbience() {
    const { biome } = this.opts;
    // A scene can be recreated when returning from the menu or changing regions.
    // Always clear any previously registered overlay before installing this biome's weather.
    for (const layer of this.weather) layer.sprite.destroy();
    this.weather = [];
    const fire = this.objs.find((o) => o.id === "campfire")!;
    const flame = this.add.sprite(fire.x, fire.y + 1, "fx-fire").setOrigin(0.5, 41 / 48).setDepth(fire.y + 1).play("fx-fire-play");
    const smoke = this.add.sprite(fire.x, fire.y - 36, "fx-smoke").setDepth(fire.y + 2).setAlpha(0.7).play("fx-smoke-play");
    const embers = this.add.sprite(fire.x, fire.y - 24, "fx-embers").setDepth(fire.y + 3).play("fx-embers-play");
    const glow = this.add.sprite(fire.x, fire.y - 8, "fx-campfire-light").setDepth(90001).setBlendMode(Phaser.BlendModes.ADD).play("fx-campfire-light-play");
    this.glows.push(glow);
    this.fires = [flame, smoke, embers, glow];

    this.installBiomeWeather(biome);

    // Campfire and building lights remain visible beneath the night tint.
  }

  private installBiomeWeather(biome: BiomeId) {
    this.activeWeatherBiome = biome;
    // Cross-fade ambience instead of popping weather on biome boundaries.
    for (const layer of this.weather) {
      const old = layer.sprite;
      this.tweens.add({ targets: old, alpha: 0, duration: 1100, ease: "Sine.easeInOut", onComplete: () => old.destroy() });
    }
    this.weather = [];
    this.weatherEvent?.remove(false);
    this.weatherEvent = undefined;
    for (const extra of this.weatherExtras) {
      const old = extra as Phaser.GameObjects.Sprite;
      this.tweens.add({ targets: old, alpha: 0, duration: 1100, ease: "Sine.easeInOut", onComplete: () => old.destroy() });
    }
    this.weatherExtras = [];

    const layer = (name: string, alpha: number, fps: number, frames: number, vx = 0) => {
      const sprite = this.add.tileSprite(0, 0, 64, 64, `fx-${name}`, 0).setOrigin(0).setAlpha(0).setDepth(95000);
      this.tweens.add({ targets: sprite, alpha, duration: 1500, ease: "Sine.easeInOut" });
      this.weather.push({ sprite, frames, fps, vx });
    };
    if (biome === "frostpeak") layer("snow", 0.72, 8, 8, 6);
    if (biome === "hollow-marsh") { layer("fog", 0.5, 0, 1, 9); layer("rain", 0.55, 14, 4); }
    if (biome === "forgotten-kingdom") layer("fog", 0.35, 0, 1, 6);

    const rnd = (n: number) => Math.random() * n;
    const scatterFx = (name: string, n: number) => {
      for (let i = 0; i < n; i++) {
        const fx = this.add.sprite(rnd(MW * TS), rnd(MH * TS), `fx-${name}`)
          .setDepth(80000).play({ key: `fx-${name}-play`, startFrame: i % 4 });
        fx.setAlpha(0);
        this.tweens.add({ targets: fx, alpha: 1, duration: 1400, ease: "Sine.easeInOut" });
        this.weatherExtras.push(fx);
      }
    };
    if (biome === "greenwood") scatterFx("fireflies", 45);
    if (biome === "hollow-marsh") scatterFx("fireflies", 70);

    const full = this.waterTiles.filter((t) => t.mask === 15);
    const waterFx = biome === "hollow-marsh" ? "swamp-bubbles" : "water-ripple";
    if (biome !== "frostpeak") for (let i = 0; i < Math.min(40, full.length); i++) {
      const t = full[Math.floor(rnd(full.length))];
      const fx = this.add.sprite(t.x * TS + 16, t.y * TS + 16, `fx-${waterFx}`)
        .setDepth(-15).play({ key: `fx-${waterFx}-play`, startFrame: i % 6 });
      fx.setAlpha(0);
      this.tweens.add({ targets: fx, alpha: 1, duration: 1400, ease: "Sine.easeInOut" });
      this.weatherExtras.push(fx);
    }

    const drift: Record<BiomeId, [string, number]> = {
      greenwood: ["leaf-green", 420], frostpeak: ["wind", 900], "sunken-sands": ["sand-gust", 280],
      "hollow-marsh": ["rain-splash", 90], "forgotten-kingdom": ["leaf-blossom", 450],
    };
    const [effect, delay] = drift[biome];
    this.weatherEvent = this.time.addEvent({
      delay, loop: true,
      callback: () => {
        if (this.activeWeatherBiome !== biome) return;
        const v = this.cameras.main.worldView;
        const x = v.x + rnd(v.width), y = v.y + rnd(v.height);
        if (effect === "rain-splash") return this.burst(effect, x, y, -12);
        const leaf = effect.startsWith("leaf");
        const f = this.add.sprite(x, leaf ? y - 80 : y, `fx-${effect}`).setDepth(85000).setAlpha(0).play(`fx-${effect}-play`);
        this.tweens.add({
          targets: f,
          x: x + (leaf ? 50 : 160),
          y: leaf ? y + 40 : f.y,
          alpha: { from: 0, to: 1 },
          duration: 650,
          ease: "Sine.easeInOut",
          onComplete: () => this.tweens.add({ targets: f, alpha: 0, duration: leaf ? 2600 : 900, ease: "Sine.easeIn", onComplete: () => f.destroy() }),
        });
      },
    });
  }

  private updateBiomeWeather() {
    const hero = this.heroes[0];
    if (!hero) return;
    const tx = Phaser.Math.Clamp(Math.floor(hero.sprite.x / TS), 0, MW - 1);
    const ty = Phaser.Math.Clamp(Math.floor(hero.sprite.y / TS), 0, MH - 1);
    const biome = this.world.biomes[ty * MW + tx];
    if (biome && biome !== this.activeWeatherBiome) this.installBiomeWeather(biome);
  }

  private spawnZombieWave(time: number) {
    const active = this.beasts.filter((b) => b.zombiePackEnemy && !b.dead).length;
    const wave = this.zombieWave + 1;
    const cap = Math.min(10, 3 + (wave - 1) * 2);
    if (active >= cap) { this.zombieSpawnAt = time + 6500; return; }
    const heroes = this.heroes.filter((h) => h.state !== "down");
    const availableHeroes = heroes.length ? heroes : this.heroes;
    if (!availableHeroes.length) { this.zombieSpawnAt = time + 2500; return; }
    const hero = availableHeroes[Phaser.Math.Between(0, availableHeroes.length - 1)];
    let spawn: { x: number; y: number } | undefined;
    // Zombies enter from beyond one of the four camera edges, never inside the visible view.
    const view = this.cameras.main.worldView;
    for (let attempt = 0; attempt < 96; attempt++) {
      const side = Phaser.Math.Between(0, 3), margin = Phaser.Math.Between(64, 112);
      let x = side === 0 ? view.left - margin : side === 1 ? view.right + margin : Phaser.Math.Between(Math.floor(view.left), Math.ceil(view.right));
      let y = side === 2 ? view.top - margin : side === 3 ? view.bottom + margin : Phaser.Math.Between(Math.floor(view.top), Math.ceil(view.bottom));
      x = Phaser.Math.Clamp(x, 24, MW * TS - 24);
      y = Phaser.Math.Clamp(y, 24, MH * TS - 24);
      if (!view.contains(x, y) && !this.blocked(x, y)) { spawn = { x, y }; break; }
    }
    if (!spawn) { this.zombieSpawnAt = time + 2500; return; }
    this.addBeast("mire-lurker", spawn.x, spawn.y, true);
    this.zombieWave += 1;
    this.say("Zombie wave incoming! Defend the camp.");
    this.zombieSpawnAt = time + Math.max(5000, 15000 - (wave - 1) * 1200);
  }

  private updateDayNight(time: number) {
    const cycle = 140000, dayLength = 85000;
    const phase = (time - this.dayNightAt) % cycle;
    const night = phase >= dayLength;
    if (night !== this.isNight) {
      this.isNight = night;
      if (night) {
        this.nightOverlay?.setSize(this.scale.width, this.scale.height);
        this.tweens.add({ targets: this.nightOverlay, alpha: 0.58, duration: 1800, ease: "Sine.easeInOut" });
        this.zombieSpawnAt = time + 6500;
        this.say("NIGHTFALL — zombies are approaching from beyond the visible world.");
      } else {
        this.tweens.add({ targets: this.nightOverlay, alpha: 0, duration: 1800, ease: "Sine.easeInOut" });
        this.zombieSpawnAt = Number.POSITIVE_INFINITY;
        this.beasts = this.beasts.filter(b => {
          if (!b.zombiePackEnemy) return true;
          b.sprite.destroy(); return false;
        });
        this.say("Dawn has arrived. The wilderness is clear until nightfall.");
      }
    }
    this.nightOverlay?.setSize(this.scale.width, this.scale.height);
  }

  update(time: number, delta: number) {
    this.updateDayNight(time);
    if (time >= this.saveAt) { this.saveAt = time + 5000; this.saveGame(); }
    if (time >= this.biomeCheckAt) {
      this.biomeCheckAt = time + 250;
      this.updateBiomeWeather();
    }
    if (this.isNight && time >= this.zombieSpawnAt) this.spawnZombieWave(time);
    const dt = Math.min(delta, 50) / 1000;
    this.heroes.forEach((h, i) => this.updateHero(h, i, dt, time));
    this.pressed.clear();
    const cam = this.cameras.main;
    for (const b of this.beasts) if (Math.abs(b.sprite.x - cam.midPoint.x) < 700) this.updateBeast(b, dt, time);

    // Shared local-co-op camera: smoothly zoom out as survivors spread apart,
    // then ease back in when they regroup. The full party stays in frame.
    if (this.heroes.length) {
      const xs = this.heroes.map((h) => h.sprite.x), ys = this.heroes.map((h) => h.sprite.y);
      const minX = Math.min(...xs), maxX = Math.max(...xs);
      const minY = Math.min(...ys), maxY = Math.max(...ys);
      const mx = (minX + maxX) / 2, my = (minY + maxY) / 2 - 16;
      const baseZoom = Math.max(0.72, Math.min(1.2, Math.min(this.scale.width / 700, this.scale.height / 460)));
      const spreadX = maxX - minX, spreadY = maxY - minY;
      const fitX = (this.scale.width - 112) / Math.max(360, spreadX + 176);
      const fitY = (this.scale.height - 132) / Math.max(260, spreadY + 196);
      const targetZoom = Phaser.Math.Clamp(Math.min(baseZoom, fitX, fitY), 0.42, baseZoom);
      const zoomBlend = 1 - Math.exp(-3.2 * dt);
      cam.setZoom(Phaser.Math.Linear(cam.zoom, targetZoom, zoomBlend));
      const followBlend = 1 - Math.exp(-4.5 * dt);
      cam.centerOn(Phaser.Math.Linear(cam.midPoint.x, mx, followBlend), Phaser.Math.Linear(cam.midPoint.y, my, followBlend));
    }

    if (this.placementGhost && this.heroes[0]) {
      const h = this.heroes[0], [vx, vy] = VEC[h.dir];
      const x = Math.round((h.sprite.x + vx * 34) / TS) * TS + TS / 2;
      const y = Math.round((h.sprite.y + vy * 28) / TS) * TS + TS / 2;
      const valid = !this.blocked(x, y) && Math.hypot(x - h.sprite.x, y - h.sprite.y) >= 24;
      const structureId = this.selectedItem ? this.structureForItem(this.selectedItem, h.dir) : null;
      const structureDef = structureId ? propGroups.structures[structureId] : null;
      if (structureId && structureDef && this.placementGhost?.texture.key !== structureDef.atlas) this.placementGhost?.setTexture(structureDef.atlas, structureId);
      else if (structureId && structureDef && this.placementGhost?.frame.name !== structureId) this.placementGhost?.setFrame(structureId);
      this.placementGhost.setPosition(x, y).setTint(valid ? 0x9dffb0 : 0xff7777).setAlpha(valid ? 0.62 : 0.3);
      this.placementOutline?.setPosition(x, y).setStrokeStyle(2, valid ? 0x55ee88 : 0xff5555).setFillStyle(valid ? 0x55ee88 : 0xff5555, 0.12);
    }
    const v = cam.worldView;
    for (const w of this.weather) {
      w.sprite.setPosition(Math.floor(v.x), Math.floor(v.y)).setSize(Math.ceil(v.width) + 2, Math.ceil(v.height) + 2);
      w.sprite.tilePositionX = Math.floor(v.x + (time / 1000) * w.vx);
      w.sprite.tilePositionY = Math.floor(v.y);
      if (w.fps) w.sprite.setFrame(Math.floor((time / 1000) * w.fps) % w.frames);
    }
    // fade canopies that hide a player
    for (const o of this.objs) {
      if (!o.canopy) continue;
      const hides = this.heroes.some((h) => h.sprite.y < o.y && h.sprite.y > o.y - 100 && Math.abs(h.sprite.x - o.x) < 34);
      o.canopy.alpha = Phaser.Math.Linear(o.canopy.alpha, hides ? 0.38 : 1, 0.15);
    }
    if (time > this.hudAt) {
      this.hudAt = time + 120;
      if (this.storageChest) {
        const open = this.heroes.some((h) => this.isNearStorage(h));
        const frame = open ? "chest-open" : "chest-closed";
        if (this.storageChest.id !== frame) { this.storageChest.id = frame; (this.storageChest.img as Phaser.GameObjects.Image).setFrame(frame); }
      }
      this.publishHud(time < this.messageUntil ? this.message : "");
    }
  }
}
