// 32x32 inventory icons.
import { Cv, hex, ramp, part, rng, alpha } from "./lib.mjs";

const WOOD = "#9a6a40", DARK = "#6a4630";
const poly = (c, color, pts, o) => part(c, ramp(color), (m, col) => m.poly(pts, col), { depth: 2, ...o });
const disc = (c, color, x, y, rx, ry = rx, o) => part(c, ramp(color), (m, col) => m.ellipse(x, y, rx, ry, col), { depth: 2, ...o });
const stick = (c, color, x0, y0, x1, y1, w = 3) => part(c, ramp(color), (m, col) => m.line(x0, y0, x1, y1, col, w), { depth: 1 });

const logs = (c) => {
  for (const [x, y] of [[4, 17], [11, 9], [8, 20]]) {
    poly(c, DARK, [[x, y], [x + 16, y - 5], [x + 19, y + 1], [x + 3, y + 7]], { grain: 0.1 });
    disc(c, "#d8ac72", x + 2, y + 3.5, 3.2, 4);
    c.px(x + 2, y + 3, hex("#9a6a40"));
  }
};
const lump = (color, fleck) => (c) => {
  poly(c, color, [[5, 20], [9, 10], [17, 7], [25, 12], [28, 21], [21, 26], [10, 26]], { depth: 4, grain: 0.06 });
  const r = ramp(color);
  c.poly([[9, 12], [16, 9], [15, 16], [10, 18]], r[3]);
  if (fleck) for (const [x, y] of [[12, 15], [19, 12], [21, 19], [14, 21], [24, 17]]) c.rect(x, y, 3, 2, hex(fleck)).px(x, y, hex("#ffffff"));
};
const ingot = (color) => (c) => {
  for (const [x, y] of [[3, 19], [13, 19], [8, 11]]) {
    poly(c, color, [[x + 3, y], [x + 13, y], [x + 16, y + 8], [x, y + 8]]);
    c.line(x + 5, y + 2, x + 11, y + 2, hex("#ffffff", 150));
  }
};
const herb = (leaf, flower) => (c) => {
  stick(c, "#4f7a34", 16, 28, 16, 10, 2);
  for (const [x, y, s] of [[10, 20, -1], [22, 17, 1], [11, 12, -1], [21, 9, 1]]) {
    poly(c, leaf, [[16, y + 3], [x, y - 2], [x + s * -1, y + 3], [16, y + 5]], { depth: 1 });
  }
  if (flower) { disc(c, flower, 16, 8, 4, 3.5); c.rect(15, 7, 2, 2, hex("#ffe27a")); }
  stick(c, "#c9a24a", 13, 24, 19, 24, 2);
};
const potion = (color) => (c) => {
  disc(c, "#cfe4ec", 16, 20, 9, 8.5);
  c.ellipse(16, 21.5, 7, 6, hex(color)).rect(9, 17, 14, 2, hex(color));
  c.rect(11, 17, 2, 5, hex("#ffffff", 180));
  poly(c, "#cfe4ec", [[13, 7], [19, 7], [19, 13], [13, 13]]);
  poly(c, "#a8774a", [[13, 3], [19, 3], [19, 8], [13, 8]]);
};
const tool = (head, fn) => (c) => {
  stick(c, WOOD, 6, 27, 22, 11, 3);
  fn(c, head);
};
const gem = (color) => (c) => {
  poly(c, color, [[16, 4], [25, 12], [22, 24], [16, 29], [9, 23], [7, 12]], { depth: 3 });
  const r = ramp(color);
  c.poly([[16, 6], [16, 17], [9, 13]], r[3]).poly([[16, 17], [23, 13], [21, 23], [16, 27]], r[1]);
  c.px(13, 10, hex("#ffffff")).px(14, 9, hex("#ffffff")).px(13, 9, hex("#ffffff"));
};

export const ITEMS = {
  // wood & stone
  wood: ["Wood", "material", logs],
  plank: ["Plank", "material", (c) => { for (const y of [7, 14, 21]) { poly(c, "#c08c54", [[4, y + 2], [27, y - 2], [28, y + 3], [5, y + 7]], { grain: 0.12 }); c.px(7, y + 4, hex("#4a3020")).px(25, y + 1, hex("#4a3020")); } }],
  stick: ["Stick", "material", (c) => { stick(c, WOOD, 6, 27, 25, 6, 3); stick(c, WOOD, 15, 17, 12, 8, 2); stick(c, WOOD, 19, 13, 27, 14, 2); }],
  bark: ["Bark", "material", (c) => poly(c, DARK, [[8, 5], [23, 7], [25, 26], [10, 28], [7, 16]], { grain: 0.3 })],
  stone: ["Stone", "material", lump("#9a9ca4")],
  flint: ["Flint", "material", (c) => { poly(c, "#565264", [[8, 24], [13, 8], [23, 5], [24, 18], [17, 28]], { depth: 3 }); c.line(14, 10, 17, 24, hex("#a8a4b8")); }],
  clay: ["Clay", "material", lump("#b8745a")],
  sandstone: ["Sandstone", "material", (c) => { poly(c, "#d8ac72", [[4, 13], [16, 7], [28, 13], [28, 22], [16, 28], [4, 22]]); c.poly([[5, 13], [16, 8], [27, 13], [16, 18]], hex("#f0d09a")); c.line(16, 18, 16, 27, hex("#a87c4c")); }],
  // minerals
  coal: ["Coal", "mineral", lump("#46425a")],
  "iron-ore": ["Iron Ore", "mineral", lump("#7c7884", "#d08660")],
  "copper-ore": ["Copper Ore", "mineral", lump("#74706c", "#f0903c")],
  "gold-ore": ["Gold Ore", "mineral", lump("#706c78", "#ffd040")],
  "iron-ingot": ["Iron Ingot", "mineral", ingot("#aab2c0")],
  "gold-ingot": ["Gold Ingot", "mineral", ingot("#e8b838")],
  crystal: ["Amethyst", "mineral", gem("#a878e8")],
  "frost-gem": ["Frost Gem", "mineral", gem("#6cc4ea")],
  emerald: ["Emerald", "mineral", gem("#3cb878")],
  // herbs
  "herb-green": ["Healwort", "herb", herb("#5caa48")],
  "herb-sun": ["Sunpetal", "herb", herb("#6aa040", "#f4c030")],
  "herb-frost": ["Frostleaf", "herb", herb("#70b4b0", "#bce4ff")],
  "herb-bog": ["Bogbell", "herb", herb("#647c38", "#b078d8")],
  "herb-ember": ["Emberbloom", "herb", herb("#7a8c3c", "#e85838")],
  // food
  berries: ["Berries", "food", (c) => { poly(c, "#5a9a40", [[16, 9], [27, 4], [24, 13]]); for (const [x, y] of [[11, 17], [20, 16], [15, 23], [22, 23], [16, 13]]) { disc(c, "#c83c64", x, y, 4.6); c.px(x - 2, y - 2, hex("#ffffff")); } }],
  apple: ["Apple", "food", (c) => { disc(c, "#d84440", 16, 19, 10, 9.5, { depth: 4 }); c.rect(11, 13, 3, 3, hex("#ffb4a0")); stick(c, DARK, 16, 11, 18, 4, 2); poly(c, "#5a9a40", [[18, 7], [26, 4], [22, 11]]); }],
  mushroom: ["Mushroom", "food", (c) => { poly(c, "#e8dcc0", [[12, 15], [20, 15], [22, 27], [10, 27]]); poly(c, "#c8503c", [[4, 17], [7, 9], [13, 5], [20, 5], [26, 10], [28, 17]], { depth: 3 }); for (const [x, y] of [[10, 11], [18, 8], [21, 13]]) c.rect(x, y, 3, 2, hex("#fff0d8")); }],
  "raw-meat": ["Raw Meat", "food", (c) => { disc(c, "#d86870", 17, 15, 11, 9, { depth: 3 }); c.ellipse(20, 13, 4, 3, hex("#f4b0b0")); stick(c, "#ece4d0", 8, 23, 4, 27, 3); disc(c, "#ece4d0", 4, 27, 2.6); }],
  "cooked-meat": ["Roast Meat", "food", (c) => { disc(c, "#a85c30", 18, 13, 10, 9, { depth: 4, grain: 0.08 }); c.ellipse(16, 10, 4, 2.5, hex("#e8a058")); stick(c, "#ece4d0", 11, 20, 5, 26, 3); disc(c, "#ece4d0", 5, 25, 2.4); disc(c, "#ece4d0", 7, 27, 2.4); }],
  fish: ["River Fish", "food", (c) => { disc(c, "#6c9cc0", 14, 16, 11, 6.5, { depth: 3 }); poly(c, "#587ca8", [[23, 16], [29, 9], [28, 23]]); c.ellipse(13, 19, 8, 2.5, hex("#d8e8f0")); c.rect(7, 13, 2, 2, hex("#181830")); c.line(11, 12, 11, 20, hex("#486890")); }],
  bread: ["Bread", "food", (c) => { disc(c, "#d09448", 16, 18, 13, 8, { depth: 3 }); for (const x of [9, 15, 21]) c.line(x, 17, x + 4, 12, hex("#f4cc80"), 2); }],
  // crafting materials
  fiber: ["Plant Fiber", "material", (c) => { for (let i = 0; i < 6; i++) stick(c, "#9ab85a", 7 + i * 2, 27, 11 + i * 3, 5 + (i % 3) * 2, 2); stick(c, "#c9a24a", 9, 20, 21, 21, 3); }],
  rope: ["Rope", "material", (c) => { part(c, ramp("#c8a466"), (m, col) => { for (let a = 0; a < 6.3; a += 0.07) m.ellipse(16 + Math.cos(a) * 9, 16 + Math.sin(a) * 7, 2.6, 2.6, col); }, { depth: 1 }); for (let a = 0; a < 6.2; a += 0.45) c.line(16 + Math.cos(a) * 7, 16 + Math.sin(a) * 5, 16 + Math.cos(a + 0.25) * 11, 16 + Math.sin(a + 0.25) * 9, hex("#8a6c3c")); stick(c, "#c8a466", 22, 21, 28, 27, 3); }],
  cloth: ["Cloth", "material", (c) => { poly(c, "#c8b8d8", [[5, 10], [21, 6], [27, 12], [11, 17]]); poly(c, "#a898c0", [[5, 10], [11, 17], [11, 26], [5, 19]]); poly(c, "#b8a8cc", [[11, 17], [27, 12], [27, 21], [11, 26]]); }],
  leather: ["Leather", "material", (c) => poly(c, "#a8683c", [[8, 5], [13, 8], [19, 8], [24, 5], [27, 12], [23, 16], [27, 25], [20, 23], [16, 28], [12, 23], [5, 25], [9, 16], [5, 12]], { depth: 3, grain: 0.1 })],
  feather: ["Feather", "material", (c) => { poly(c, "#d8e0f0", [[7, 25], [10, 14], [19, 6], [28, 3], [25, 13], [17, 21]], { depth: 2 }); c.line(4, 28, 26, 5, hex("#7880a0")); c.line(13, 19, 17, 20, hex("#7880a0")).line(17, 14, 22, 15, hex("#7880a0")); }],
  bone: ["Bone", "material", (c) => { stick(c, "#e8e0c8", 9, 23, 23, 9, 4); for (const [x, y] of [[7, 22], [10, 26], [22, 6], [26, 10]]) disc(c, "#e8e0c8", x, y, 3.2); }],
  hide: ["Fur Hide", "material", (c) => poly(c, "#d8d4cc", [[9, 4], [16, 7], [23, 4], [28, 11], [23, 15], [28, 26], [20, 24], [16, 29], [12, 24], [4, 26], [9, 15], [4, 11]], { depth: 3, grain: 0.22 })],
  "slime-gel": ["Bog Gel", "material", (c) => { disc(c, "#78c060", 16, 20, 11, 8, { depth: 4 }); disc(c, "#78c060", 14, 13, 5.5, 6); c.rect(11, 14, 3, 4, hex("#e0ffd0")); }],
  "wisp-essence": ["Wisp Essence", "material", (c) => { c.ellipse(16, 16, 13, 13, alpha(hex("#5ce0c0"), 60)); disc(c, "#5ce0c0", 16, 17, 7.5); c.ellipse(14, 15, 3.5, 3.5, hex("#e8fff4")); c.rect(22, 6, 2, 2, hex("#e8fff4")).rect(6, 9, 2, 2, hex("#e8fff4")).rect(25, 22, 2, 2, hex("#e8fff4")); }],
  // tools
  axe: ["Axe", "tool", tool("#aab4c0", (c, h) => poly(c, h, [[15, 11], [19, 4], [24, 4], [22, 11], [27, 17], [23, 20], [18, 14]]))],
  pickaxe: ["Pickaxe", "tool", tool("#98a2b0", (c, h) => poly(c, h, [[9, 6], [18, 4], [25, 8], [28, 15], [29, 23], [24, 15], [20, 11], [15, 8]]))],
  shovel: ["Shovel", "tool", tool("#98a2b0", (c, h) => poly(c, h, [[18, 8], [23, 3], [28, 4], [29, 10], [24, 15]]))],
  hammer: ["War Hammer", "tool", tool("#8c96a8", (c, h) => poly(c, h, [[14, 7], [20, 2], [30, 12], [25, 18]], { depth: 3 }))],
  "fishing-rod": ["Fishing Rod", "tool", (c) => { stick(c, WOOD, 4, 28, 26, 4, 2); c.line(26, 4, 27, 20, hex("#d8e0e8")); c.line(27, 20, 25, 23, hex("#8c96a8")).line(25, 23, 23, 21, hex("#8c96a8")); disc(c, "#d84440", 27, 16, 2); disc(c, "#8c96a8", 9, 23, 3); }],
  torch: ["Torch", "tool", (c) => { stick(c, DARK, 9, 28, 18, 15, 4); poly(c, "#f08030", [[14, 16], [13, 8], [18, 11], [20, 2], [25, 10], [23, 17], [18, 19]]); c.poly([[18, 16], [18, 11], [21, 8], [22, 14]], hex("#ffe070")); }],
  // equipment
  sword: ["Iron Sword", "equipment", (c) => { poly(c, "#c4d0dc", [[11, 18], [25, 3], [29, 3], [29, 7], [14, 21]]); c.line(13, 19, 27, 5, hex("#ffffff")); stick(c, "#c9a24a", 8, 16, 17, 25, 3); stick(c, DARK, 11, 21, 5, 27, 3); disc(c, "#c9a24a", 5, 27, 2.4); }],
  dagger: ["Dagger", "equipment", (c) => { poly(c, "#c4d0dc", [[13, 16], [23, 6], [26, 6], [26, 9], [16, 19]]); stick(c, "#c9a24a", 10, 15, 17, 22, 3); stick(c, DARK, 13, 19, 8, 24, 3); }],
  bow: ["Longbow", "equipment", (c) => { c.line(7, 5, 27, 25, hex("#e8e0c8")); const q = (u) => [(1 - u) ** 2 * 7 + 2 * u * (1 - u) * 1 + u * u * 27, (1 - u) ** 2 * 5 + 2 * u * (1 - u) * 31 + u * u * 25]; part(c, ramp(WOOD), (m, col) => { for (let u = 0; u < 1; u += 0.04) m.line(...q(u), ...q(u + 0.04), col, 3); }, { depth: 1 }); stick(c, "#a83c40", ...q(0.42), ...q(0.58), 4); }],
  arrow: ["Arrows", "equipment", (c) => { for (const o of [-4, 3]) { stick(c, "#d0a870", 6 + o, 25, 23 + o, 8, 2); poly(c, "#b8c4d0", [[21 + o, 6], [28 + o, 3], [26 + o, 11]]); poly(c, "#d8545a", [[4 + o, 22], [10 + o, 22], [9 + o, 29], [4 + o, 29]]); } }],
  staff: ["Crystal Staff", "equipment", (c) => { stick(c, WOOD, 6, 29, 20, 13, 3); stick(c, WOOD, 20, 13, 19, 5, 2); stick(c, WOOD, 20, 13, 28, 12, 2); disc(c, "#6ce0d0", 23, 8, 5); c.rect(21, 5, 2, 2, hex("#ffffff")); }],
  shield: ["Oak Shield", "equipment", (c) => { poly(c, "#a8b4c4", [[5, 5], [27, 5], [26, 18], [16, 29], [6, 18]], { depth: 3 }); poly(c, "#3f6f9a", [[8, 8], [24, 8], [23, 17], [16, 25], [9, 17]]); c.poly([[16, 10], [20, 15], [16, 21], [12, 15]], hex("#e8c45a")); }],
  helmet: ["Iron Helm", "equipment", (c) => { poly(c, "#a0acbc", [[6, 22], [7, 11], [12, 6], [20, 6], [25, 11], [26, 22], [20, 22], [19, 16], [13, 16], [12, 22]], { depth: 3 }); c.rect(8, 13, 17, 2, hex("#d0a23c")); stick(c, "#c23f46", 16, 7, 16, 2, 4); }],
  chestplate: ["Chestplate", "equipment", (c) => { poly(c, "#98a4b8", [[9, 4], [13, 8], [19, 8], [23, 4], [29, 9], [26, 15], [24, 13], [23, 28], [9, 28], [8, 13], [6, 15], [3, 9]], { depth: 3 }); c.line(16, 10, 16, 26, hex("#e8eef8")); c.rect(10, 22, 13, 2, hex("#d0a23c")); }],
  boots: ["Trail Boots", "equipment", (c) => { for (const x of [3, 16]) { poly(c, "#8a5434", [[x + 1, 6], [x + 9, 6], [x + 9, 19], [x + 13, 22], [x + 13, 27], [x, 27], [x, 19]], { depth: 2 }); c.rect(x + 1, 9, 8, 2, hex("#d0a23c")); c.rect(x, 25, 13, 2, hex("#3a2420")); } }],
  backpack: ["Backpack", "equipment", (c) => { poly(c, "#8c6a40", [[7, 8], [11, 4], [21, 4], [25, 8], [27, 27], [5, 27]], { depth: 3 }); poly(c, "#a8804c", [[8, 8], [24, 8], [23, 16], [9, 16]]); poly(c, "#6c5034", [[10, 19], [22, 19], [22, 25], [10, 25]]); c.rect(15, 14, 3, 4, hex("#e8c45a")); }],
  "potion-health": ["Health Draught", "equipment", potion("#e04458")],
  "potion-stamina": ["Stamina Draught", "equipment", potion("#48b860")],
  key: ["Kingdom Key", "equipment", (c) => { part(c, ramp("#e8b838"), (m, col) => { for (let a = 0; a < 6.3; a += 0.1) m.ellipse(10 + Math.cos(a) * 5, 10 + Math.sin(a) * 5, 2, 2, col); m.line(14, 14, 27, 27, col, 3); m.line(22, 22, 18, 26, col, 3); m.line(26, 26, 23, 29, col, 3); }, { depth: 1 }); }],
  coin: ["Old Coin", "equipment", (c) => { disc(c, "#e8b838", 16, 16, 11, 11, { depth: 3 }); disc(c, "#c89028", 16, 16, 7, 7, { outline: false }); c.poly([[16, 10], [19, 16], [16, 22], [13, 16]], hex("#ffe890")); }],
};

export function itemIcon(id) {
  const c = new Cv(32, 32);
  ITEMS[id][2](c, rng(id.length));
  return c;
}
