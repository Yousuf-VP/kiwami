// Posable humanoid rig. 64x64 frames, feet anchor (32,57). Side views are authored facing LEFT;
// "right" mirrors geometry before lighting so the light always comes from the upper-left.
import { Cv, hex, ramp, part, alpha, hash } from "./lib.mjs";

export const FRAME = 64;
export const ANCHOR = { x: 32, y: 57 };
export const DIRS = ["down", "left", "right", "up"];
export const ANIMS = [
  { name: "idle", frames: 4, fps: 5, repeat: -1 },
  { name: "walk", frames: 6, fps: 10, repeat: -1 },
  { name: "run", frames: 6, fps: 13, repeat: -1 },
  { name: "attack", frames: 6, fps: 14, repeat: 0, hitFrame: 3 },
  { name: "gather", frames: 6, fps: 10, repeat: -1, hitFrame: 3 },
  { name: "interact", frames: 4, fps: 7, repeat: 0, hitFrame: 2 },
  { name: "damage", frames: 3, fps: 10, repeat: 0 },
  { name: "defeat", frames: 6, fps: 7, repeat: 0 },
];
export const COLS = 6;

// ---------- Hand-authored heads (18 x 18). Origin = (23,13). ----------
// S skin, s skin shade, H hair, h hair shade, L hair light, C headgear, c headgear shade,
// K headgear light, E eye, W eye glint, M mouth, A accent
const HEADS = {
  rowan: {
    down: [
      "......CCCCCC......", "....CCKKKKCCCC....", "...CKKKCCCCCCCC...", "..CKKCCCCCCCCCcC..", "..CKCCccccccCCcc..", ".CKCChhhhhhhhCCcc.",
      ".CKChHLHHHHHHhCcc.", ".CCChHHHSSSHHHhcc.", ".CCChHSSSSSSSHhcc.", ".CCChSSSSSSSSShcc.", ".CCCcSEWSSSSEWScc.", ".CCCcSEESSSSEEScc.",
      "..CCcSSSSssSSSsc..", "..CCccSSSMMSSscc..", "...CCccssSSsscc...", "....ccccssssccc...", "......cccccc......", "..................",
    ],
    left: [
      "......CCCCCC......", "....CCKKKKCCCC....", "...CKKCCCCCCCCC...", "..CKCCCCCCCCCCCC..", ".CKCcccCCCCCCCCcC.", ".CCchhhhCCCCCCCccC",
      ".CchHLHHhCCCCCCccC", "..chHHHHhCCCCCCccC", "..SSSHHhhcCCCCCcc.", ".SSSSSHhhcCCCCCcc.", ".SEWSSSshcCCCCcc..", "SSEESSSshcCCCCcc..",
      ".sSSSSssccCCCcc...", "..MSSSsccCCCccc...", "...sssscccccccc...", "....ssccccccc.....", "......cccc........", "..................",
    ],
    up: [
      "......CCCCCC......", "....CCKKKKCCCC....", "...CKKKCCCCCCCC...", "..CKKCCCCCCCCCcC..", "..CKCCCCCCCCCCcc..", ".CKCCCCCCcCCCCCcc.",
      ".CKCCCCCCcCCCCCcc.", ".CKCCCCCCcCCCCCcc.", ".CCCCCCCCcCCCCCcc.", ".CCCCCCCCcCCCCCcc.", ".CCCCCCCCcCCCCccc.", ".cCCCCCCcccCCCccc.",
      "..cCCCCCCcCCCccc..", "..ccCCCCCCCCcccc..", "...cccCCCCcccc....", "....ccccCCcccc....", ".......cccc.......", "........cc........",
    ],
  },
  brenna: {
    down: [
      "..................", "......HHHHHH......", "....HHLLLHHHHH....", "...HLLLHHHHHHHH...", "..HLLHHHHHHHHHHh..", "..HLHHHHHHHHHHhh..",
      "..HHAAAAAAAAAAhh..", "..HHHSSHSSSSHSHh..", "..HHSSSSSSSSSShh..", "..HhSSSSSSSSSSsh..", "..HhSEWSSSSEWSsh..", "...hSEESSSSEESh...",
      "...hSSSSssSSSsh...", "....sSSSMMSSsHHh..", ".....ssSSSSss.HLh.", "......ssss....HHh.", "..............LHh.", "...............h..",
    ],
    left: [
      "..................", "......HHHHHH......", "....HHLLLHHHHH....", "...HLLHHHHHHHHH...", "..HLHHHHHHHHHHHh..", "..HHHHHHHHHHHHHh..",
      "..AAAAAAAAHHHHHh..", "..HSSSSHHHHHHHhh..", "..SSSSSSSHHHHhhh..", ".SSSSSSSSsHHHhh...", ".SEWSSSSSshHHhh...", "SSEESSSsSshHHh....",
      ".sSSSSSSsshHHHh...", "..MSSSSsshhHLHh...", "...ssSSss..HHHh...", ".....sss....LHHh..", ".............HHh..", "..............h...",
    ],
    up: [
      "..................", "......HHHHHH......", "....HHLLLHHHHH....", "...HLLLHHHHHHHH...", "..HLLHHHHHHHHHHh..", "..HLHHHHHHHHHHhh..",
      "..AAAAAAAAAAAAAA..", "..HHHHHHHHHHHHhh..", "..HHHHHHhHHHHHhh..", "..HHHHHHhHHHHhhh..", "..hHHHHHhHHHHhhh..", "...hHHHHhHHHhhh...",
      "...hhHHHLHHhhh....", "....hhhHLHhhh.....", ".......HLh........", ".......HLh........", "........h.........", "..................",
    ],
  },
  kael: {
    down: [
      "........H.........", "....H..HHH..H.....", "....HHHHLHHHHHH...", "...HHLLLHHHHHHHH..", "..HHLHHHHHHHHHHH..", "..HLHHHHHHHHHHhhH.",
      "..HHHHhHHHhHHHHhh.", "..HHhSShHhSShHHhh.", "..HhSSSSSSSSSShhh.", "..hhSSSSSSSSSSsh..", "..hsSEWSSSSEWSsh..", "...sSEESSSSEESs...",
      "...sSSSSssSSSss...", "....sSSSMMSSss....", ".....ssSSSSss.....", "......ssssss......", "..................", "..................",
    ],
    left: [
      "..........H.......", "......H..HHH..H...", "....HHHHHLHHHHH...", "...HLLLHHHHHHHHH..", "..HLHHHHHHHHHHHHH.", ".HHHHHHHHHHHHHHhH.",
      ".HhHHHhHHHHHHHhh..", ".h.hSSShHHHHHhhhh.", "..SSSSSSShHHhhhh..", ".SSSSSSSSsHHhh.h..", ".SEWSSSSSshhhh....", "SSEESSSsSssh......",
      ".sSSSSSSsss.......", "..MSSSSsss........", "...ssSSss.........", ".....sss..........", "..................", "..................",
    ],
    up: [
      "........H.........", "....H..HHH..H.....", "....HHHHLHHHHHH...", "...HHLLLHHHHHHHH..", "..HHLHHHHHHHHHHH..", "..HLHHHHHHHHHHhhH.",
      "..HHHHHHHHHHHHHhh.", "..HHHHHhHHHHHHhhh.", "..HHHHHhHHHhHHhhh.", "..hHHHHHHHHhHhhh..", "..hhHHhHHHHHHhhh..", "...hhHhHHhHHhhh...",
      "...hhhhHHhHhhh....", "....h.hhhhhh.h....", "......s.ss.s......", "......ssssss......", "..................", "..................",
    ],
  },
  mira: {
    down: [
      "........CC........", "......CCKKC.......", ".....CKKCCCC......", ".....CKCCCCCC.....", "....AAAAAAAAAA....", "..CCCCCCCCCCCCCC..",
      "CKKKKKCCCCCCCCccCc", ".cccccccccccccccc.", "...HLHHHSSSHHLHh..", "...HHSSSSSSSSHHh..", "...HhSEWSSSEWShh..", "..HHhSEESSSEEShhH.",
      "..HLhSSSSssSSShLh.", "..HLh.sSSMMSSshHh.", "..HHh..ssSSss.hHh.", "...h....ssss...h..", "..................", "..................",
    ],
    left: [
      "...........CC.....", ".........CCKKC....", ".......CCKKCCC....", "......CKKCCCCC....", "....AAAAAAAAAA....", "..CCCCCCCCCCCCCC..",
      "CKKKKCCCCCCCCCCCcc", ".cccccccccccccccc.", "..SSSHHHLHHHHh....", ".SSSSSSHHHHHhh....", ".SEWSSSsHLHHHh....", "SSEESSSsHHHHHh....",
      ".sSSSSSshHHLHh....", "..MSSSSs.hHHHHh...", "...ssSSs..hHLHh...", ".....ss....hHh....", "............h.....", "..................",
    ],
    up: [
      "........CC........", "......CCKKC.......", ".....CKKCCCC......", ".....CKCCCCCC.....", "....AAAAAAAAAA....", "..CCCCCCCCCCCCCC..",
      "CKKKKKCCCCCCCCccCc", ".cccccccccccccccc.", "...HLHHHHHHHHLHh..", "...HHHLHHHHLHHHh..", "...HHHHHHHHHHHhh..", "..HHHHHHhHHHHHhhh.",
      "..HLHHHHhHHHHHhLh.", "..HLhHHHhHHHHhhHh.", "..HHh.HHhHHHh.hHh.", "...h...hhhhh...h..", "..................", "..................",
    ],
  },
  skeleton: {
    down: [
      "..................", "......CCCCCC......", "....CCKKKKCCCC....", "...CKKCCCACCCCC...", "..CKCCCCAAACCCCc..", "..CCCCCCCACCCCcc..",
      "..cccccccccccccc..", "..CSSSSSSSSSSSSc..", "..CSSSSSSSSSSSsc..", "..CSEEESSSSEEEsc..", "...SEAEsSSsEAEs...", "...SsEEsEEsEEss...",
      "....SSSsEEsSSs....", ".....SMSMSMSs.....", ".....sSMSMSss.....", "......sssss.......", "..................", "..................",
    ],
    left: [
      "..................", "......CCCCCC......", "....CCKKKKCCCC....", "...CKKCCCCCCCCC...", "..CKCCCCCCCCCCCc..", "..CCCCCCCCCCCCcc..",
      "..cccccccccccccc..", "..SSSSSSCCCCCCcc..", "..SSSSSSSCCCCCc...", ".SEEESSSScCCCcc...", ".SEAESSSsccccc....", ".SsEESSsscccc.....",
      "..ESSSSss.........", "..SMSMSss.........", "...sMsss..........", "....sss...........", "..................", "..................",
    ],
    up: [
      "..................", "......CCCCCC......", "....CCKKKKCCCC....", "...CKKCCCCCCCCC...", "..CKCCCCCcCCCCCc..", "..CCCCCCCcCCCCcc..",
      "..cccccccccccccc..", "..CCCCCCCcCCCCcc..", "..CCCCCCCcCCCCcc..", "..cCCCCCCcCCCccc..", "...cCCCCCcCCccc...", "...ccCCCCcCcccc...",
      "....ssSSSSSsss....", ".....sSSSSsss.....", "......sSSss.......", ".......sss........", "..................", "..................",
    ],
  },
};

export const CHARACTERS = [
  {
    id: "rowan", name: "Rowan", role: "Ranger", weapon: "bow",
    bio: "Hooded pathfinder of the Greenwood. Longbow and quiver.",
    skin: "#e0a878", hair: "#7a4a2a", head: "#3f7a45", accent: "#c9a24a", tunic: "#4f8a45", trim: "#8a5a32",
    legs: "#6b5338", boots: "#4a2f22", glove: "#7a4a2c", cape: "#2f5f3c", metal: "#b9c4cc",
  },
  {
    id: "brenna", name: "Brenna", role: "Warden", weapon: "hammer",
    bio: "Forge-raised guardian with a steel pauldron and war hammer.",
    skin: "#edb890", hair: "#c4502a", head: "#8a96a4", accent: "#3f6f9a", tunic: "#9a5a34", trim: "#d9b064",
    legs: "#4a4a58", boots: "#3a3038", glove: "#5a4038", cape: null, metal: "#a8b6c4", pauldron: true, apron: "#6a3f2a",
  },
  {
    id: "kael", name: "Kael", role: "Blade", weapon: "sword",
    bio: "Wandering swordsman in a weathered coat and crimson scarf.",
    skin: "#b97a55", hair: "#2e2a40", head: "#2e2a40", accent: "#c23f46", tunic: "#3b5278", trim: "#c9a24a",
    legs: "#34364a", boots: "#2b2430", glove: "#4a3440", cape: null, metal: "#d5dee6", scarf: "#c23f46", longcoat: true,
  },
  {
    id: "mira", name: "Mira", role: "Herbalist", weapon: "staff",
    bio: "Marsh-born healer. Wide hat, teal robes, crystal staff.",
    skin: "#f1c9a5", hair: "#dcd6ea", head: "#6a3f78", accent: "#e3b64c", tunic: "#2f8a86", trim: "#e3d7a8",
    legs: "#3a4a62", boots: "#5a3a30", glove: "#f1c9a5", cape: null, metal: "#8fe8e0", robe: true, satchel: "#8a5a34",
  },
];

export const SENTINEL = {
  id: "sentinel", weapon: "sword",
  skin: "#d9d4bd", hair: "#d9d4bd", head: "#6c7486", accent: "#66e0c0", tunic: "#54485e", trim: "#8a7a50",
  legs: "#9c967f", boots: "#4a4452", glove: "#b9b39c", cape: "#5a2f42", metal: "#9aa4ae", headKey: "skeleton",
};

function headCv(ch, view, flip) {
  const map = HEADS[ch.headKey || ch.id][view === "side" ? "left" : view];
  const skin = ramp(ch.skin), hair = ramp(ch.hair), gear = ramp(ch.head);
  const pal = {
    S: skin[2], s: skin[1], H: hair[2], h: hair[1], L: hair[3], C: gear[2], c: gear[1], K: gear[3],
    E: hex("#2a1a30"), W: hex("#ffffff"), M: mixc(skin[1], hex("#8a2f3a")), A: hex(ch.accent),
  };
  const c = new Cv(FRAME, FRAME);
  map.forEach((row, y) => [...row].forEach((k, x) => k !== "." && c.px(23 + x, 13 + y, pal[k])));
  c.outline(ramp(ch.headKey ? ch.head : view === "up" && ch.id === "kael" ? ch.hair : ch.hair)[0]);
  return flip ? c.flipped() : c;
}
const mixc = (a, b) => [(a[0] + b[0]) >> 1, (a[1] + b[1]) >> 1, (a[2] + b[2]) >> 1, 255];

const capsule = (m, c, pts, w) => {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0)) * 2 + 1;
    for (let k = 0; k <= n; k++) m.ellipse(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n, w / 2, w / 2, c);
  }
};

// ---------- weapons ----------
function weapon(dst, type, hand, angle, ch, o = {}) {
  const [hx, hy] = hand;
  const r = (angle * Math.PI) / 180;
  const ux = Math.cos(r), uy = -Math.sin(r), nx = -uy, ny = ux;
  const P = (f, s = 0) => [hx + ux * f + nx * s, hy + uy * f + ny * s];
  const flip = o.flip;
  const wood = ramp("#8a5a34"), metal = ramp(ch.metal);
  const pt = (rm, fn, d = 1) => part(dst, rm, fn, { depth: d, flip });
  if (type === "sword") {
    pt(metal, (m, c) => m.poly([P(3, -2), P(14, -1.6), P(18, 0), P(14, 1.6), P(3, 2)], c));
    pt(ramp(ch.trim), (m, c) => capsule(m, c, [P(3, -3.5), P(3, 3.5)], 2));
    pt(wood, (m, c) => capsule(m, c, [P(-3), P(2)], 2.2));
  } else if (type === "hammer") {
    pt(wood, (m, c) => capsule(m, c, [P(-5), P(13)], 2.6));
    pt(metal, (m, c) => m.poly([P(9, -5.5), P(15, -5.5), P(15, 5.5), P(9, 5.5)], c), 2);
    pt(ramp(ch.trim), (m, c) => capsule(m, c, [P(12, -4.5), P(12, 4.5)], 1.6));
  } else if (type === "staff") {
    pt(wood, (m, c) => capsule(m, c, [P(-9), P(14)], 2.4));
    pt(wood, (m, c) => { capsule(m, c, [P(13), P(17, -3), P(19, -2)], 2); capsule(m, c, [P(13), P(17, 3), P(19, 2)], 2); });
    pt(ramp(ch.metal), (m, c) => m.ellipse(...P(18), 2.6, 2.6, c));
  } else if (type === "hatchet") {
    pt(wood, (m, c) => capsule(m, c, [P(-3), P(11)], 2.4));
    pt(ramp("#a9b4be"), (m, c) => m.poly([P(8, 0), P(7, 5), P(13, 5), P(12, 0), P(11, -2), P(9, -2)], c));
  } else if (type === "bow") {
    // bow limb is perpendicular to the aim direction
    const pull = o.pull || 0;
    const tipA = P(-3, -10), tipB = P(-3, 10);
    pt(wood, (m, c) => capsule(m, c, [tipA, P(0, -7), P(2, 0), P(0, 7), tipB], 2.2));
    const nock = P(-3 - pull, 0);
    const str = new Cv(FRAME, FRAME);
    str.line(...tipA, ...nock, hex("#e9e2cc")).line(...nock, ...tipB, hex("#e9e2cc"));
    if (o.arrow) {
      str.line(...nock, ...P(10 - pull, 0), hex("#d9b77a"), 1);
      str.ellipse(...P(11 - pull, 0), 1.3, 1.3, hex("#cfd8e0"));
      str.line(...nock, ...P(-6 - pull, -2), hex("#d8545a")).line(...nock, ...P(-6 - pull, 2), hex("#d8545a"));
    }
    dst.blit(str, 0, 0, { flip });
  }
}

// ---------- pose authoring ----------
const basePose = () => ({
  bob: 0, crouch: 0, lean: 0, headDx: 0, headDy: 0,
  legA: { f: 0, lift: 0 }, legB: { f: 0, lift: 0 },
  armA: null, armB: null, // [dx,dy] hand offset from shoulder
  weapon: null, fx: [],
});

function poseFor(ch, anim, i, view) {
  const p = basePose();
  const side = view === "side";
  if (anim === "idle") {
    p.bob = [0, 0, 1, 1][i];
    p.headDy = [0, 0, 0, 0][i];
  } else if (anim === "walk" || anim === "run") {
    const run = anim === "run";
    const ph = (i / 6) * Math.PI * 2;
    const s = Math.sin(ph), co = Math.cos(ph);
    const stride = run ? 9 : 6;
    p.legA = { f: Math.round(s * stride), lift: Math.max(0, Math.round(co * (run ? 6 : 3))) };
    p.legB = { f: Math.round(-s * stride), lift: Math.max(0, Math.round(-co * (run ? 6 : 3))) };
    p.bob = run ? [1, -2, -1, 1, -2, -1][i] : [1, 0, -1, 1, 0, -1][i];
    p.lean = run ? 3 : 0;
    const sw = run ? 7 : 4;
    if (side) {
      p.armA = [Math.round(s * sw) - (run ? 3 : 0), run ? 7 : 11];
      p.armB = [Math.round(-s * sw) - (run ? 3 : 0), run ? 7 : 11];
    } else {
      p.armA = [run ? -3 : -2, 11 - Math.round(s * (run ? 4 : 2))];
      p.armB = [run ? 3 : 2, 11 + Math.round(s * (run ? 4 : 2))];
    }
  } else if (anim === "attack") {
    const w = ch.weapon;
    if (w === "bow") {
      const pull = [0, 3, 6, 7, 0, 0][i];
      const arrow = i < 4;
      if (side) {
        p.armA = [[-6, 5], [-10, 3], [-10, 2], [-10, 2], [-11, 2], [-7, 6]][i];
        p.armB = [[-3, 6], [-3, 3], [1, 2], [3, 2], [5, 2], [2, 8]][i];
        p.weapon = { type: "bow", angle: 180, pull, arrow, hand: "A" };
      } else {
        const down = view === "down";
        const y = down ? [6, 8, 8, 8, 8, 7] : [2, -1, -2, -2, -2, 2];
        p.armA = [5, y[i]];
        p.armB = [-4, y[i] + (down ? -1 : 1) - Math.round(pull / 2) * (down ? 1 : -1)];
        p.weapon = { type: "bow", angle: down ? 270 : 90, pull, arrow, hand: "A" };
      }
      if (i === 4) p.fx.push("arrow");
    } else if (w === "staff") {
      if (side) {
        p.armA = [[-4, 7], [-2, 2], [0, -1], [-7, 3], [-7, 3], [-6, 8]][i];
        p.weapon = { type: "staff", angle: [95, 80, 65, 150, 150, 110][i], hand: "A" };
      } else {
        p.armB = [[3, 8], [4, 3], [4, -1], [0, view === "down" ? 8 : -4], [0, view === "down" ? 8 : -4], [3, 8]][i];
        p.weapon = { type: "staff", angle: view === "down" ? [90, 90, 100, 130, 130, 95][i] : [90, 90, 80, 60, 60, 90][i], hand: "B" };
      }
      p.fx.push(["", "charge1", "charge2", "burst", "burst2", ""][i]);
      p.lean = [0, -1, -1, 3, 2, 0][i];
    } else {
      if (side) {
        p.armA = [[0, 7], [4, -1], [-2, -5], [-7, 4], [-7, 9], [-4, 10]][i];
        p.weapon = { type: w, angle: [60, 35, 100, 185, 220, 200][i], hand: "A" };
        p.lean = [0, -2, -1, 4, 4, 1][i];
        p.legA.f = [0, -2, -2, -5, -5, -2][i];
        p.legB.f = [0, 2, 2, 4, 4, 2][i];
      } else if (view === "down") {
        p.armB = [[3, 7], [4, -1], [1, -6], [-5, 9], [-8, 10], [0, 10]][i];
        p.weapon = { type: w, angle: [60, 75, 115, 250, 215, 300][i], hand: "B" };
        p.crouch = [0, 0, -1, 2, 2, 1][i];
      } else {
        p.armB = [[4, 6], [5, -1], [1, -7], [-5, -4], [-8, 4], [1, 9]][i];
        p.weapon = { type: w, angle: [300, 45, 95, 120, 175, 300][i], hand: "B" };
        p.crouch = [0, 0, -1, 2, 2, 1][i];
      }
      if (i === 3 || i === 4) p.fx.push("slash" + (i - 3));
    }
  } else if (anim === "gather") {
    p.crouch = [2, 2, 3, 5, 4, 3][i];
    if (side) {
      p.armA = [[-4, 4], [2, -3], [-4, -4], [-9, 7], [-8, 6], [-6, 4]][i];
      p.weapon = { type: "hatchet", angle: [110, 70, 125, 215, 205, 160][i], hand: "A" };
      p.lean = [1, 0, 2, 4, 4, 2][i];
      p.legA.f = -4; p.legB.f = 4;
    } else {
      const d = view === "down";
      p.armB = [[2, 5], [4, -3], [2, -5], [-4, d ? 10 : 0], [-4, d ? 9 : 1], [0, 6]][i];
      p.weapon = { type: "hatchet", angle: d ? [80, 65, 110, 255, 250, 180][i] : [90, 70, 100, 110, 105, 90][i], hand: "B" };
    }
    if (i === 3 || i === 4) p.fx.push("chips" + (i - 3));
  } else if (anim === "interact") {
    const e = [0.4, 0.8, 1, 0.6][i];
    if (side) { p.armA = [Math.round(-11 * e), Math.round(11 - 7 * e)]; p.lean = Math.round(2 * e); }
    else {
      p.armB = [Math.round(2 - 6 * e), view === "down" ? Math.round(11 - 4 * e) : Math.round(11 - 12 * e)];
      p.bob = i === 2 ? 1 : 0;
    }
    if (i === 2) p.fx.push("spark");
  } else if (anim === "damage") {
    p.lean = [-4, -3, -1][i];
    p.headDy = [1, 1, 0][i];
    p.crouch = [2, 1, 0][i];
    if (side) { p.armA = [3, [2, 5, 9][i]]; p.armB = [6, [4, 7, 10][i]]; }
    else { p.armA = [[-7, -5, -3][i], [2, 6, 9][i]]; p.armB = [[7, 5, 3][i], [2, 6, 9][i]]; }
    p.flash = i === 0 ? 0.75 : i === 1 ? 0.3 : 0;
    p.headDx = view === "down" || view === "up" ? [2, -1, 0][i] : 0;
  } else if (anim === "defeat") {
    p.crouch = [2, 6, 10][Math.min(i, 2)];
    p.headDy = [1, 2, 4][Math.min(i, 2)];
    p.lean = side ? [-3, -1, 2][Math.min(i, 2)] : 0;
    if (side) { p.armA = [[3, 5], [0, 11], [-3, 9]][Math.min(i, 2)]; p.armB = p.armA; }
    else { p.armA = [[-6, 4], [-3, 10], [-2, 7]][Math.min(i, 2)]; p.armB = [-p.armA[0], p.armA[1]]; }
  }
  return p;
}

// ---------- body assembly ----------
export function renderCharacter(ch, anim, i, dir) {
  if (anim === "defeat" && i >= 3) return lying(ch, i, dir);
  const view = dir === "down" ? "down" : dir === "up" ? "up" : "side";
  const flip = dir === "right";
  const p = poseFor(ch, anim, i, view);
  const c = new Cv(FRAME, FRAME);
  const skin = ramp(ch.skin), tunic = ramp(ch.tunic), legs = ramp(ch.legs), boots = ramp(ch.boots), glove = ramp(ch.glove), trim = ramp(ch.trim);
  const pt = (rm, fn, o = {}) => part(c, rm, fn, { flip, ...o });

  const gy = 56;
  const hipY = 45 + p.crouch + p.bob;
  const shY = 32 + p.crouch + p.bob;
  const lx = -p.lean; // forward lean in side view (forward = -x)
  const sx = view === "side" ? 32 + lx : 32;

  const leg = (spec, baseX, far) => {
    const rm = far ? [legs[0], legs[0], legs[1], legs[2]] : legs;
    const br = far ? [boots[0], boots[0], boots[1], boots[2]] : boots;
    if (view === "side") {
      const fx = baseX - spec.f, fy = gy - spec.lift;
      const kx = (baseX + fx) / 2 - 1 - (p.crouch > 2 ? p.crouch * 0.8 : 0) - spec.lift * 0.5;
      const ky = Math.min((hipY + fy) / 2 + 1, fy - 3);
      pt(rm, (m, col) => capsule(m, col, [[baseX, hipY], [kx, ky], [fx, fy - 3]], 5));
      pt(br, (m, col) => { capsule(m, col, [[(kx + fx) / 2, (ky + fy) / 2], [fx, fy - 2]], 5); m.rect(Math.round(fx - 5), Math.round(fy - 2), 7, 3, col); });
    } else {
      // front/back: stepping foot lifts and shortens
      const fy = gy - spec.lift - (view === "down" ? Math.max(0, Math.round(-spec.f / 3)) : Math.max(0, Math.round(spec.f / 3)));
      const spread = p.crouch > 3 ? (baseX < 32 ? -2 : 2) : 0;
      pt(rm, (m, col) => capsule(m, col, [[baseX, hipY], [baseX + spread, (hipY + fy) / 2], [baseX, fy - 3]], 5));
      pt(br, (m, col) => { m.rect(baseX - 3, Math.round(fy - 6), 6, 6, col); m.rect(baseX - 3, Math.round(fy - 1), 6, 2, col); });
    }
  };

  const shoulderA = view === "side" ? [sx - 1, shY + 1] : [24, shY + 1];
  const shoulderB = view === "side" ? [sx + 2, shY + 1] : [40, shY + 1];
  const hand = (sh, off, def) => { const o = off || def; return [sh[0] + o[0], sh[1] + o[1]]; };
  const handA = hand(shoulderA, p.armA, view === "side" ? [0, 11] : [-2, 11]);
  const handB = hand(shoulderB, p.armB, view === "side" ? [1, 11] : [2, 11]);
  const arm = (sh, h, far, out) => {
    const rm = far ? [tunic[0], tunic[0], tunic[1], tunic[2]] : tunic;
    const mx = (sh[0] + h[0]) / 2 + out, my = (sh[1] + h[1]) / 2 + 1;
    pt(rm, (m, col) => capsule(m, col, [sh, [mx, my]], 4.6));
    pt(far ? [skin[0], skin[0], skin[1], skin[1]] : skin, (m, col) => capsule(m, col, [[mx, my], h], 3.4));
    pt(far ? [glove[0], glove[0], glove[1], glove[2]] : glove, (m, col) => m.ellipse(h[0], h[1], 2.4, 2.4, col), { depth: 1 });
  };

  const wHand = p.weapon?.hand === "B" ? handB : handA;
  const drawWeapon = () => p.weapon && weapon(c, p.weapon.type, [Math.round(wHand[0]), Math.round(wHand[1])], p.weapon.angle, ch, { flip, pull: p.weapon.pull, arrow: p.weapon.arrow });

  // sheathed / carried weapon when not in use
  const carried = () => {
    if (p.weapon && p.weapon.type !== "hatchet") return;
    const bx = view === "side" ? sx + 6 : 32, by = shY + 7 - Math.round(p.crouch * 0.8);
    if (ch.weapon === "bow") {
      const qx = view === "side" ? sx + 7 : view === "up" ? 37 : 39;
      pt(ramp("#8a5a34"), (m, col) => capsule(m, col, [[qx + 2, shY - 1], [qx - 2, shY + 12]], 5));
      pt(ramp("#d8545a"), (m, col) => { m.rect(qx, shY - 6, 2, 4, col); m.rect(qx + 3, shY - 5, 2, 4, col); });
    } else {
      const ang = view === "side" ? 70 : 55;
      const at = ch.weapon === "staff" ? [bx + 2, by] : [bx - 5, by + 8];
      weapon(c, ch.weapon, at, view === "up" ? ang : view === "down" ? 180 - ang : 80, ch, { flip });
    }
  };

  const cape = () => {
    if (!ch.cape) return;
    const flap = p.lean * 1.5 + (anim === "walk" ? [0, 1, 1, 0, 1, 1][i] : 0);
    const rm = ramp(ch.cape);
    if (view === "side") pt(rm, (m, col) => m.poly([[sx - 1, shY - 1], [sx + 6, shY], [sx + 9 + flap, Math.min(57, hipY + 6)], [sx + 2 + flap, Math.min(57, hipY + 7)]], col), { depth: 3 });
    else pt(rm, (m, col) => m.poly([[25, shY - 1], [39, shY - 1], [43, Math.min(57, hipY + 7)], [37, Math.min(57, hipY + 5)], [32, Math.min(57, hipY + 8)], [27, Math.min(57, hipY + 5)], [21, Math.min(57, hipY + 7)]], col), { depth: 3 });
  };

  const torso = () => {
    if (view === "side") {
      pt(tunic, (m, col) => m.poly([[sx - 4, shY - 2], [sx + 4, shY - 2], [sx + 6, shY + 4], [32 + 5, hipY + 2], [32 - 5, hipY + 2], [sx - 6, shY + 4]], col), { depth: 3, grain: 0.04 });
    } else {
      pt(tunic, (m, col) => m.poly([[26, shY - 2], [38, shY - 2], [42, shY + 3], [39, shY + 8], [39, hipY + 2], [25, hipY + 2], [25, shY + 8], [22, shY + 3]], col), { depth: 3, grain: 0.04 });
    }
    if (ch.longcoat) {
      const sway = anim === "run" || anim === "walk" ? p.legA.f / 3 : 0;
      if (view === "side") pt(tunic, (m, col) => m.poly([[29, hipY], [37, hipY], [40 + p.lean + Math.abs(sway), Math.min(57, hipY + 8)], [32, Math.min(57, hipY + 7)]], col));
      else if (view === "up") pt(tunic, (m, col) => m.poly([[25, hipY], [39, hipY], [41, Math.min(57, hipY + 9)], [33, Math.min(57, hipY + 7)], [32, hipY + 3], [31, Math.min(57, hipY + 7)], [23, Math.min(57, hipY + 9)]], col));
      else pt(tunic, (m, col) => { m.poly([[24, hipY], [29, hipY], [27, Math.min(57, hipY + 8)], [22, Math.min(57, hipY + 8)]], col); m.poly([[35, hipY], [40, hipY], [42, Math.min(57, hipY + 8)], [37, Math.min(57, hipY + 8)]], col); });
    }
    if (ch.robe) {
      const sway = anim === "walk" || anim === "run" ? Math.round(p.legA.f / 3) : 0;
      const hem = Math.min(gy - 4, hipY + 8);
      if (view === "side") pt(tunic, (m, col) => m.poly([[28, hipY - 1], [37, hipY - 1], [39 + p.lean, hem], [26 - sway, hem]], col), { depth: 3 });
      else pt(tunic, (m, col) => m.poly([[25, hipY - 1], [39, hipY - 1], [43 + sway, hem], [21 + sway, hem]], col), { depth: 3 });
      pt(trim, (m, col) => m.rect(view === "side" ? 27 - sway : 22 + sway, hem - 1, view === "side" ? 12 + p.lean : 20, 2, col), { outline: false });
    }
    const bw = view === "side" ? 10 : 14;
    if (ch.apron && view !== "up") pt(ramp(ch.apron), (m, col) => m.poly(view === "side"
      ? [[sx - 5, shY + 5], [sx - 1, shY + 5], [31, Math.min(57, hipY + 7)], [26, Math.min(57, hipY + 6)]]
      : [[28, shY + 4], [36, shY + 4], [38, Math.min(57, hipY + 6)], [26, Math.min(57, hipY + 6)]], col), { depth: 2, grain: 0.06 });
    // belt + buckle
    pt(ramp("#5a3826"), (m, col) => m.rect(32 - bw / 2, hipY - 3, bw, 3, col), { depth: 1 });
    if (view !== "up") pt(trim, (m, col) => m.rect(view === "side" ? 27 : 30, hipY - 3, view === "side" ? 2 : 4, 3, col), { depth: 1, outline: false });
    // collar / straps
    if (view === "down") {
      pt(trim, (m, col) => { m.line(28, shY - 1, 32, shY + 3, col); m.line(36, shY - 1, 32, shY + 3, col); }, { outline: false });
      if (ch.weapon === "bow") pt(ramp("#6a4128"), (m, col) => capsule(m, col, [[38, shY], [27, hipY - 4]], 2.2), { depth: 1 });
    }
    if (ch.satchel) {
      const bx = view === "side" ? 36 : view === "up" ? 25 : 38;
      if (view !== "side") pt(ramp("#6a4128"), (m, col) => capsule(m, col, [[view === "up" ? 37 : 27, shY], [bx, hipY - 1]], 1.8), { depth: 1 });
      pt(ramp(ch.satchel), (m, col) => { m.rect(bx - 3, hipY - 2, 7, 6, col); });
      pt(trim, (m, col) => m.rect(bx - 1, hipY, 2, 2, col), { outline: false });
    }
  };

  const pauldron = (x) => ch.pauldron && pt(ramp(ch.metal), (m, col) => { m.ellipse(x, shY + 1, 3.8, 3.1, col); }, { depth: 2 });
  const scarf = () => {
    if (!ch.scarf) return;
    const rm = ramp(ch.scarf);
    const w = view === "side" ? 9 : 12;
    pt(rm, (m, col) => m.rect((view === "side" ? sx : 32) - w / 2, shY - 3, w, 4, col));
    const fl = Math.abs(p.lean) + (anim === "run" ? [0, 2, 3, 1, 2, 3][i] : anim === "idle" ? [0, 0, 1, 1][i] : 0);
    if (view === "side") pt(rm, (m, col) => m.poly([[sx + 3, shY - 2], [sx + 11 + fl, shY + 2 - fl / 2], [sx + 12 + fl, shY + 6 - fl / 2], [sx + 3, shY + 2]], col));
    else if (view === "up") pt(rm, (m, col) => m.poly([[31, shY], [37, shY], [39 + fl / 2, shY + 12], [34, shY + 11]], col));
    else pt(rm, (m, col) => m.poly([[35, shY], [39, shY], [40, shY + 8], [37, shY + 7]], col));
  };
  const head = () => {
    const hx = p.headDx + (view === "side" ? Math.round(lx) * (flip ? -1 : 1) : 0);
    c.blit(headCv(ch, view, flip), hx, p.headDy + p.crouch + p.bob);
  };

  const behind = view === "up" && p.weapon && anim !== "idle";
  if (view === "side") {
    cape();
    arm(shoulderB, handB, true, 1);
    if (p.weapon?.hand === "B") drawWeapon();
    carried();
    leg(p.legB, 34, true);
    leg(p.legA, 31, false);
    torso();
    head();
    scarf();
    if (p.weapon?.hand !== "B") drawWeapon();
    arm(shoulderA, handA, false, 1);
    pauldron(sx + 1);
  } else if (view === "down") {
    cape();
    carried();
    leg(p.legA, 28, false);
    leg(p.legB, 36, false);
    torso();
    head();
    scarf();
    arm(shoulderA, handA, false, -1.5);
    pauldron(shoulderA[0]);
    drawWeapon();
    arm(shoulderB, handB, false, 1.5);
  } else {
    leg(p.legA, 28, false);
    leg(p.legB, 36, false);
    if (behind) drawWeapon();
    arm(shoulderA, handA, false, -1.5);
    arm(shoulderB, handB, false, 1.5);
    torso();
    pauldron(shoulderA[0]);
    cape();
    scarf();
    head();
    carried();
    if (!behind) drawWeapon();
  }

  // ---------- frame effects (baked, stay inside the cell) ----------
  const fdir = view === "side" ? (flip ? [1, 0] : [-1, 0]) : view === "down" ? [0, 1] : [0, -1];
  const front = view === "side" ? [32 + fdir[0] * 20, 39] : view === "down" ? [31, 52] : [31, 18];
  for (const f of p.fx) {
    if (f.startsWith("slash")) {
      const k = +f.slice(5);
      const col = k ? alpha(hex("#cfe8ff"), 110) : hex("#ffffff");
      const base = view === "side" ? (flip ? 0 : 180) : view === "down" ? 270 : 90;
      for (let a = -65; a <= 65; a += 2) {
        const r = ((base + a) * Math.PI) / 180;
        const th = Math.round(3 * Math.cos((a * Math.PI) / 140)) - k;
        for (let t = 0; t < th; t++) c.px(32 + Math.cos(r) * (25 - t), 40 - Math.sin(r) * (view === "side" ? 20 - t : 18 - t), col);
      }
    } else if (f.startsWith("chips")) {
      const k = +f.slice(5) + 1;
      for (let n = 0; n < 6; n++) {
        const x = front[0] + (hash(n, 1) - 0.5) * 8 * k, y = front[1] - hash(n, 2) * 5 * k;
        c.rect(Math.round(x), Math.round(y), 2, 2, hex(n % 2 ? "#e6c58a" : "#a9754a"));
      }
    } else if (f === "spark") {
      const [x, y] = view === "side" ? [32 + fdir[0] * 17, 34] : view === "down" ? [28, 52] : [30, 22];
      const col = hex("#fff3b0");
      c.line(x - 3, y, x + 3, y, col).line(x, y - 3, x, y + 3, col).px(x, y, hex("#ffffff"));
    } else if (f === "arrow") {
      const [ax, ay] = front;
      c.line(ax - fdir[0] * 7, ay - fdir[1] * 7, ax + fdir[0] * 4, ay + fdir[1] * 4, hex("#d9b77a"));
      c.ellipse(ax + fdir[0] * 5, ay + fdir[1] * 5, 1.4, 1.4, hex("#eef4f8"));
    } else if (f.startsWith("charge") || f.startsWith("burst")) {
      const big = f === "charge2" || f === "burst";
      const [x, y] = f.startsWith("burst")
        ? view === "side" ? [32 + fdir[0] * (f === "burst" ? 20 : 22), 28] : view === "down" ? [33, f === "burst" ? 52 : 55] : [34, f === "burst" ? 16 : 10]
        : view === "side" ? [32 + fdir[0] * 8, 13] : [44, 14];
      const r = f === "burst" ? 6 : big ? 4 : 2.5;
      c.ellipse(x, y, r, r, alpha(hex("#6ff0dc"), 120)).ellipse(x, y, r * 0.55, r * 0.55, hex("#d6fff8"));
      for (let n = 0; n < 8; n++) if (big || n % 2) c.px(x + Math.cos(n * 0.8) * (r + 2), y + Math.sin(n * 0.8) * (r + 2), hex("#aefaf0"));
    }
  }
  if (p.flash) flashTint(c, p.flash);
  return c;
}

function flashTint(c, t) {
  for (let i = 0; i < c.d.length; i += 4)
    if (c.d[i + 3]) {
      c.d[i] += (255 - c.d[i]) * t;
      c.d[i + 1] += (110 - c.d[i + 1]) * t * 0.8;
      c.d[i + 2] += (110 - c.d[i + 2]) * t * 0.8;
    }
}

/** Fallen poses: lossless 90° rotation of the slumped body laid on the ground. */
function lying(ch, i, dir) {
  const stand = renderCharacter(ch, "idle", 0, dir === "up" ? "up" : dir === "down" ? "down" : dir);
  const rot = dir === "left" ? 1 : dir === "right" ? -1 : dir === "down" ? 1 : -1;
  const r = stand.rot90(rot);
  const b = r.bounds();
  const c = new Cv(FRAME, FRAME);
  const lift = i === 3 ? 6 : 0;
  c.ellipse(32, 55, 23, 4, [20, 14, 34, i === 3 ? 50 : 80]);
  c.blit(r, Math.round(32 - b.w / 2) - b.x, 58 - b.h - b.y - lift);
  if (i === 3) for (let n = 0; n < 7; n++) c.rect(10 + n * 7, 54 + (n % 2) * 2, 2, 2, hex("#d8c8a8", 200));
  if (i === 5)
    for (let k = 0; k < c.d.length; k += 4) {
      const g = c.d[k] * 0.3 + c.d[k + 1] * 0.55 + c.d[k + 2] * 0.15;
      c.d[k] = c.d[k] * 0.55 + g * 0.4; c.d[k + 1] = c.d[k + 1] * 0.55 + g * 0.4; c.d[k + 2] = c.d[k + 2] * 0.6 + g * 0.45;
    }
  return c;
}

export function characterSheet(ch) {
  const sheet = new Cv(COLS * FRAME, ANIMS.length * DIRS.length * FRAME);
  const anims = {};
  ANIMS.forEach((a, ai) =>
    DIRS.forEach((dir, di) => {
      const row = ai * DIRS.length + di;
      const frames = [];
      for (let i = 0; i < a.frames; i++) {
        sheet.blit(renderCharacter(ch, a.name, i, dir), i * FRAME, row * FRAME);
        frames.push(row * COLS + i);
      }
      anims[`${a.name}-${dir}`] = { frames, frameRate: a.fps, repeat: a.repeat, ...(a.hitFrame !== undefined && { eventFrame: a.hitFrame }) };
    }),
  );
  return { sheet, anims };
}
