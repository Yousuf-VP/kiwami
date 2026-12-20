import * as T from "three";
type Ctx = CanvasRenderingContext2D;
export function paint(w: number, h: number, draw: (c: Ctx) => void, linear = false) {
  const el = document.createElement("canvas"); el.width = w; el.height = h;
  const c = el.getContext("2d")!; draw(c);
  const t = new T.CanvasTexture(el); if (!linear) t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t;
}
function grain(c: Ctx, k: number, weave = false) {
  const { width: w, height: h } = c.canvas, a = c.getImageData(0, 0, w, h), d = a.data;
  for (let i = 0; i < d.length; i += 4) {
    const x = (i / 4) % w, y = Math.floor(i / 4 / w);
    const n = k * (Math.random() - .5 + (weave ? .19 * (Math.cos(x * Math.PI / 2) + Math.cos(y * Math.PI / 2)) : 0));
    for (let j = 0; j < 3; j++) d[i + j] += n;
  }
  c.putImageData(a, 0, 0);
}
function logo(c: Ctx, x: number, y: number, w: number, h: number, a = "#fff", b = "#ed1026") {
  c.save(); c.font = 'italic 900 200px "Barlow Condensed"'; const m = c.measureText("LIVEBOX");
  c.translate(x, y); c.scale(w / m.width, h / (m.actualBoundingBoxAscent || 140));
  c.fillStyle = a; c.fillText("LIVE", -m.width / 2, 70);
  c.fillStyle = b; c.fillText("BOX", -m.width / 2 + c.measureText("LIVE").width, 70); c.restore();
}
function stripes(c: Ctx, x: number, y: number, size: number) {
  c.save(); c.translate(x, y); c.transform(size, 0, -.38 * size, size, 0, 0);
  c.fillStyle = "#ec142c"; for (let j = -1; j <= 1; j++) c.fillRect(29 * j - 10, -50, 21, 100); c.restore();
}
export function soft(c: Ctx, x: number, y: number, r: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, color); g.addColorStop(1, "transparent");
  c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
}
function folds(c: Ctx, w: number, h: number, n: number) {
  for (let i = 0; i < n; i++) {
    const x = Math.random() * w, s = 4 + Math.random() * 38;
    c.save(); c.translate(x, Math.random() < .5 ? 0 : h); if (c.getTransform().f) c.scale(1, -1);
    c.rotate(Math.random() * .8 - .4); c.scale(s, h * (.1 + Math.random() * .89));
    soft(c, 0, 0, 1, "rgba(0,0,0,.28)"); soft(c, 1.1, 0, 1, "rgba(255,255,255,.16)"); c.restore();
  }
}
/** Neutral textile floor matching the light woven canvas used by the HyperRing remake. */
export function arenaFloorMaterial() {
  const cloth = paint(2048, 2048, c => {
    c.fillStyle = "#b9c0c9";
    c.fillRect(0, 0, 2048, 2048);
    for (let i = 0; i < 2200; i++) soft(c, Math.random() * 2048, Math.random() * 2048, Math.random() * 100, "#2225300b");
    c.globalAlpha = .38;
    folds(c, 2048, 2048, 115);
    c.globalAlpha = 1;
    grain(c, 41, true);
  });
  const weave = paint(256, 256, c => {
    c.fillStyle = "#888";
    c.fillRect(0, 0, 256, 256);
    grain(c, 86, true);
  }, true);
  weave.repeat.set(24, 24);
  return new T.MeshStandardMaterial({ map: cloth, roughness: .9, bumpMap: weave, bumpScale: .0008, metalness: 0 });
}

export function surfaces() {
  const mat = (p: T.MeshStandardMaterialParameters) => new T.MeshStandardMaterial(p);
  const brushed = paint(512, 512, c => {
    c.fillStyle = "#aaa"; c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 3400; i++) { c.fillStyle = Math.random() > .5 ? "#ffffff22" : "#00000020"; c.fillRect(512 * Math.random(), 512 * Math.random(), 180 * Math.random(), .6); }
    for (let i = 0; i < 80; i++) { c.save(); c.translate(Math.random() * 512, Math.random() * 512); c.rotate(Math.random() * 3); c.fillStyle = "#ffffff80"; c.fillRect(0, 0, Math.random() * 54, .8); c.restore(); }
    grain(c, 42);
  }, true);
  const metal = (color: number, roughness: number) => mat({ color, roughness, roughnessMap: brushed, metalness: .86, bumpMap: brushed, bumpScale: .0012 });
  const hide = paint(256, 256, c => { c.fillStyle = "#888"; c.fillRect(0, 0, 256, 256); folds(c, 256, 256, 22); grain(c, 65); }, true);
  const vinyl = (color: number) => mat({ color, roughness: .46, bumpMap: hide, bumpScale: .002 });
  const cloth = paint(2048, 2048, c => {
    c.fillStyle = "#bbc2cb"; c.fillRect(0, 0, 2048, 2048);
    for (let i = 0; i < 2200; i++) soft(c, Math.random() * 2048, Math.random() * 2048, Math.random() * 100, "#2225300b");
    c.globalAlpha = .47; folds(c, 2048, 2048, 115); c.globalAlpha = 1; c.translate(1024, 1024);
    for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); c.strokeStyle = "#70788866"; c.lineWidth = 3; c.strokeRect(-1024, -924, 2048, 2); soft(c, -849, -849, 165, "#020617b0"); c.fillStyle = "#0000000a"; c.fillRect(-870, -896, 1740, 100); }
    c.rotate(-.01); c.globalAlpha = .89; logo(c, 0, 0, 950, 255, "#141a24", "#ce1726"); c.globalAlpha = 1; grain(c, 41, true);
  });
  const apron = paint(2048, 256, c => {
    c.fillStyle = "#15171d"; c.fillRect(0, 0, 2048, 256); logo(c, 1024, 123, 628, 142);
    stripes(c, 250, 128, .86); stripes(c, 1798, 128, .86); c.globalAlpha = .78; folds(c, 2048, 256, 178); c.globalAlpha = 1;
    c.strokeStyle = "#ffffff44"; c.setLineDash([3, 3]); for (const y of [8, 13, 240, 245]) c.strokeRect(0, y, 2048, 1); grain(c, 12, true);
  });
  const weave = paint(256, 256, c => { c.fillStyle = "#888"; c.fillRect(0, 0, 256, 256); grain(c, 86, true); }, true);
  weave.repeat.set(24, 24); const ropeBump = weave.clone(); ropeBump.repeat.set(140, 3);
  return {
    steel: metal(0xadb6c2, .57), dark: metal(0x47505e, .76), chrome: metal(0xe7ecf3, .36),
    black: mat({ color: 0x101219, roughness: .65 }), mat, vinyl,
    canvas: mat({ map: cloth, roughness: .89, bumpMap: weave, bumpScale: .0008 }),
    apron: mat({ map: apron, roughness: .66, bumpMap: apron, bumpScale: .0025 }),
    rope: (color: number) => mat({ color, roughness: .55, bumpMap: ropeBump, bumpScale: .0012 })
  };
}
