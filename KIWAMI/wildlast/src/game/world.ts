/** Small seeded demo world built from the corner-Wang tilesets. */
import { BiomeId, creatures, propGroups } from "./pack";

export const TS = 32;
// A compact 3×3 island: each region is a 16×16 tile sector.
export const MW = 48;
export const MH = 48;

export type Placed = { group: string; id: string; x: number; y: number; kind: "prop" | "tree" | "tuft" };
export type World = {
  water: number[]; path: number[]; road: number[]; cliff: number[]; ground: number[];
  bridges: Set<number>;
  props: Placed[];
  spawns: { id: string; x: number; y: number }[];
  start: { x: number; y: number };
};

const mulberry = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export function generate(biome: BiomeId, seed = 7): World {
  const rand = mulberry(seed + biome.length * 131);
  const CW = MW + 1;
  const grid = () => new Array<boolean>(CW * (MH + 1)).fill(false);
  const water = grid(), path = grid(), road = grid(), cliff = grid();
  const sx = 24, sy = 24;

  const noiseGrid = Array.from({ length: 400 }, () => rand());
  const noise = (x: number, y: number, s: number) => {
    const gx = x / s, gy = y / s, x0 = Math.floor(gx), y0 = Math.floor(gy);
    const tx = gx - x0, ty = gy - y0;
    const v = (i: number, j: number) => noiseGrid[(i * 37 + j * 101) % 400];
    return (v(x0, y0) * (1 - tx) + v(x0 + 1, y0) * tx) * (1 - ty) + (v(x0, y0 + 1) * (1 - tx) + v(x0 + 1, y0 + 1) * tx) * ty;
  };

  const pond = biome === "hollow-marsh" ? 0.965 : biome === "sunken-sands" ? 0.985 : 0.975;
  const roadY = (x: number) => Math.round(sy + 1 + Math.sin(x / 7) * 2);
  const set = (g: boolean[], x: number, y: number) => {
    if (x >= 0 && y >= 0 && x <= MW && y <= MH) g[y * CW + x] = true;
  };
  // A clear ocean ring surrounds the playable landmass. The irregular edge
  // gives the shoreline a natural pixel-art silhouette instead of a square map.
  const islandRadius = 20.5;
  for (let y = 0; y <= MH; y++)
    for (let x = 0; x <= MW; x++) {
      const dx = x - sx, dy = y - sy;
      const edgeNoise = (noise(x + 83, y + 29, 3) - 0.5) * 2.2;
      const outsideIsland = Math.hypot(dx, dy) > islandRadius + edgeNoise;
      const inlandPond = noise(x, y, 6) > pond && Math.hypot(dx, dy) > 10;
      if (outsideIsland || inlandPond) set(water, x, y);
    }
  for (let x = 0; x <= MW; x++) {
    const y = roadY(x);
    const paved = Math.abs(x - sx) < 9;
    for (const yy of [y, y + 1]) set(paved ? road : path, x, yy);
  }
  const near = (g: boolean[], x: number, y: number, r: number) => {
    for (let j = -r; j <= r; j++)
      for (let i = -r; i <= r; i++) if (g[(y + j) * CW + x + i]) return true;
    return false;
  };
  for (let y = 2; y < MH - 1; y++)
    for (let x = 2; x < MW - 1; x++)
      if (noise(x + 50, y + 50, 5) > 0.7 && Math.hypot(x - sx, y - sy) > 12 && !near(water, x, y, 2) && !near(path, x, y, 2)) set(cliff, x, y);

  const masks = (g: boolean[]) => {
    const out: number[] = [];
    for (let y = 0; y < MH; y++)
      for (let x = 0; x < MW; x++)
        out.push((g[y * CW + x] ? 1 : 0) | (g[y * CW + x + 1] ? 2 : 0) | (g[(y + 1) * CW + x] ? 4 : 0) | (g[(y + 1) * CW + x + 1] ? 8 : 0));
    return out;
  };
  const world: World = {
    water: masks(water), path: masks(path), road: masks(road), cliff: masks(cliff),
    ground: Array.from({ length: MW * MH }, () => (rand() < 0.86 ? Math.floor(rand() * 4) : 4 + Math.floor(rand() * 4))),
    bridges: new Set(),
    props: [], spawns: [],
    start: { x: sx * TS, y: (sy + 3) * TS },
  };
  // bridge wherever the road meets the river
  for (let x = 1; x < MW - 1; x++) {
    const y = roadY(x);
    if (Math.abs(x + 0.5 - river(y)) <= 3) {
      for (let yy = y - 1; yy <= y + 1; yy++) world.bridges.add(yy * MW + x);
      world.props.push({ group: "structures", id: "bridge-h", x: x * TS + 16, y: y * TS + 8, kind: "prop" });
      world.props.push({ group: "structures", id: "bridge-h", x: x * TS + 16, y: y * TS + 34, kind: "prop" });
    }
  }

  // ---------- camp / village ----------
  const taken: { x: number; y: number; r: number }[] = [{ x: world.start.x, y: world.start.y, r: 90 }];
  const put = (group: string, id: string, tx: number, ty: number, kind: Placed["kind"] = "prop", r = 30) => {
    if (!propGroups[group]?.[id]) return;
    world.props.push({ group, id, x: Math.round(tx * TS), y: Math.round(ty * TS), kind });
    taken.push({ x: tx * TS, y: ty * TS, r });
  };
  const buildings = Object.entries(propGroups[biome]).filter(([, p]) => p.file?.includes("/buildings/")).map(([id]) => id);
  put(biome, buildings[0], 19, 22, "prop", 80);
  put(biome, buildings[1], 29.5, 21.5, "prop", 80);
  put("structures", "campfire", 24, 29.5);
  put("structures", biome === "greenwood" ? "outpost-tent-green" : "outpost-tent", 20, 31, "prop", 46);
  put("structures", "chest-closed", 27.5, 29);
  put("structures", "workbench", 28.5, 31.5);
  put("structures", "outpost-watchtower", 16, 30, "prop", 46);
  put("structures", "outpost-well", 32.5, 30);
  put("structures", "outpost-banner", 22, 23.5);
  for (let i = 0; i < 4; i++) put("structures", "fence-h", 18.5 + i, 33.5, "prop", 18);
  put("structures", "gate-closed", 23.5, 33.5, "prop", 34);
  for (let i = 0; i < 4; i++) put("structures", "fence-h", 25.5 + i, 33.5, "prop", 18);
  for (let i = 0; i < 3; i++) put("structures", "wall-stone-h", 30 + i, 24, "prop", 18);
  ["node-wood", "node-stone", "node-iron", "node-herb", "node-berries", "node-fiber", "node-crystal", "node-gold"].forEach((id, i) =>
    put("resources", id, 17.5 + i * 2, 36 + (i % 2), "prop", 24),
  );

  const free = (x: number, y: number, r: number) => {
    const tx = Math.floor(x / TS), ty = Math.floor(y / TS);
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const k = (ty + j) * MW + tx + i;
        if (world.water[k] || world.path[k] || world.road[k] || world.cliff[k]) return false;
      }
    return !taken.some((t) => Math.hypot(t.x - x, t.y - y) < t.r + r);
  };
  const scatter = (count: number, group: string, ids: string[], r: number, kind: Placed["kind"] = "prop") => {
    if (!ids.length) return;
    for (let n = 0, tries = 0; n < count && tries < count * 20; tries++) {
      const x = 48 + rand() * (MW * TS - 96), y = 96 + rand() * (MH * TS - 128);
      const camp = x > 15 * TS && x < 33 * TS && y > 19 * TS && y < 44 * TS;
      if (!free(x, y, r) || (camp && kind !== "tuft" && r > 10)) continue;
      put(group, ids[Math.floor(rand() * ids.length)], x / TS, y / TS, kind, r);
      n++;
    }
  };
  const list = Object.entries(propGroups[biome]);
  const pick = (test: (id: string, p: (typeof list)[number][1]) => boolean) => list.filter(([id, p]) => test(id, p)).map(([id]) => id);
  scatter(150, biome, pick((_, p) => !!p.layers), 34, "tree");
  scatter(50, biome, pick((id, p) => !!p.file?.includes("/rocks/") && !id.startsWith("wall")), 22);
  scatter(36, "resources", ["node-stone", "node-iron", "node-copper", "node-gold", "node-coal", "node-crystal", "node-wood", "node-herb"], 24);
  scatter(60, biome, pick((id, p) => !!p.file?.includes("/vegetation/") && !p.frames && !id.startsWith("flower") && !id.startsWith("lily")), 18);
  scatter(150, biome, pick((id) => id.startsWith("flower")), 8);
  scatter(260, biome, pick((_, p) => !!p.frames), 6, "tuft");
  for (let n = 0, tries = 0; n < 12 && tries < 3000; tries++) {
    const k = Math.floor(rand() * MW * MH);
    const lilies = pick((id) => id.startsWith("lily"));
    if (lilies.length && world.water[k] === 15) {
      world.props.push({ group: biome, id: lilies[n % lilies.length], x: (k % MW) * TS + 16, y: Math.floor(k / MW) * TS + 16, kind: "prop" });
      n++;
    }
  }

  const ids = Object.entries(creatures).filter(([, c]) => c.biome === biome).map(([id]) => id);
  ids.forEach((id) => {
    const hostile = creatures[id].behaviour === "hostile";
    // one of each near camp so every creature is easy to find
    const near0 = { x: (hostile ? 12 : 30) * TS + rand() * 120, y: (hostile ? 34 : 34) * TS + rand() * 90 };
    world.spawns.push({ id, ...near0 });
    for (let n = 0, tries = 0; n < 3 && tries < 200; tries++) {
      const x = 64 + rand() * (MW * TS - 128), y = 64 + rand() * (MH * TS - 128);
      if (free(x, y, 10) && Math.hypot(x - world.start.x, y - world.start.y) > 330) {
        world.spawns.push({ id, x, y });
        n++;
      }
    }
  });
  return world;
}
