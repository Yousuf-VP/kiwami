import * as THREE from "three";

export function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, opts: { srgb?: boolean; repeat?: [number, number]; aniso?: number } = {}) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (opts.srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
  const mobile = matchMedia("(pointer: coarse)").matches || innerWidth < 720;
  t.anisotropy = Math.min(opts.aniso ?? 4, mobile ? 2 : 8);
  if (opts.repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...opts.repeat);
  }
  return t;
}

function noise(g: CanvasRenderingContext2D, w: number, h: number, amt: number, light = 128) {
  const id = g.getImageData(0, 0, w, h);
  for (let i = 0; i < id.data.length; i += 4) {
    const n = (Math.random() - 0.5) * amt;
    id.data[i] += n;
    id.data[i + 1] += n;
    id.data[i + 2] += n;
    void light;
  }
  g.putImageData(id, 0, 0);
}

/** Boxing canvas with weave, brand rings and logo */
export function ringCanvasTexture() {
  return canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = "#0b1a33";
    g.fillRect(0, 0, w, h);
    // weave
    g.globalAlpha = 0.18;
    for (let i = 0; i < w; i += 4) {
      g.fillStyle = i % 8 === 0 ? "#fff" : "#000";
      g.fillRect(i, 0, 2, h);
    }
    for (let j = 0; j < h; j += 4) {
      g.fillStyle = j % 8 === 0 ? "#fff" : "#000";
      g.fillRect(0, j, w, 2);
    }
    g.globalAlpha = 1;
    // outer border band
    g.strokeStyle = "#e8edf5";
    g.lineWidth = 10;
    g.strokeRect(40, 40, w - 80, h - 80);
    g.strokeStyle = "#22d3ee";
    g.lineWidth = 4;
    g.strokeRect(62, 62, w - 124, h - 124);
    // centre rings
    const cx = w / 2;
    const cy = h / 2;
    const grd = g.createRadialGradient(cx, cy, 10, cx, cy, 340);
    grd.addColorStop(0, "rgba(34,211,238,0.28)");
    grd.addColorStop(1, "rgba(34,211,238,0)");
    g.fillStyle = grd;
    g.beginPath();
    g.arc(cx, cy, 340, 0, 7);
    g.fill();
    g.strokeStyle = "#cfd8e6";
    g.lineWidth = 8;
    g.beginPath();
    g.arc(cx, cy, 300, 0, 7);
    g.stroke();
    g.strokeStyle = "#ef4444";
    g.lineWidth = 5;
    g.beginPath();
    g.arc(cx, cy, 282, 0, 7);
    g.stroke();
    g.save();
    g.translate(cx, cy);
    g.fillStyle = "#f4f7fb";
    g.font = "900 120px 'Arial Black', Impact, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("LIVE", 0, -40);
    g.fillStyle = "#22d3ee";
    g.fillText("BOX", 0, 70);
    g.font = "700 28px Arial";
    g.fillStyle = "#cfd8e6";
    g.fillText("BOXING FITNESS ARENA", 0, 150);
    g.restore();
    // corner marks
    g.fillStyle = "#ef4444";
    for (const [x, y] of [[110, 110], [w - 110, 110], [110, h - 110], [w - 110, h - 110]]) {
      g.beginPath();
      g.arc(x, y, 22, 0, 7);
      g.fill();
    }
    noise(g, w, h, 14);
  }, { aniso: 8 });
}

export function apronTexture() {
  return canvasTex(1024, 128, (g, w, h) => {
    g.fillStyle = "#070b14";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#22d3ee";
    g.fillRect(0, 0, w, 6);
    g.fillStyle = "#e8edf5";
    g.fillRect(0, h - 8, w, 8);
    g.font = "900 70px 'Arial Black', Impact, sans-serif";
    g.textBaseline = "middle";
    g.textAlign = "center";
    for (let i = 0; i < 2; i++) {
      g.fillStyle = "#f4f7fb";
      g.fillText("LIVE", 130 + i * 512, h / 2 + 2);
      g.fillStyle = "#22d3ee";
      g.fillText("BOX", 330 + i * 512, h / 2 + 2);
      g.fillStyle = "#ef4444";
      g.fillRect(450 + i * 512, 30, 6, 68);
    }
  });
}

const SPONSORS = ["LIVEBOX", "KINETIC", "NORTHSTAR", "AURORA FUEL", "IRONWORKS", "PULSE LABS", "VANTAGE", "STRIKEFORCE"];
export function ledTexture() {
  return canvasTex(2048, 64, (g, w, h) => {
    g.fillStyle = "#050912";
    g.fillRect(0, 0, w, h);
    g.font = "900 38px 'Arial Black', Impact, sans-serif";
    g.textBaseline = "middle";
    const cols = ["#f4f7fb", "#22d3ee", "#fb923c", "#f4f7fb"];
    let x = 20;
    let i = 0;
    while (x < w - 200) {
      const t = SPONSORS[i % SPONSORS.length];
      g.fillStyle = cols[i % cols.length];
      g.fillText(t, x, h / 2 + 2);
      x += g.measureText(t).width + 60;
      g.fillStyle = "#ef4444";
      g.fillRect(x - 40, 22, 20, 20);
      i++;
    }
    // LED grid
    g.fillStyle = "rgba(0,0,0,0.45)";
    for (let xx = 0; xx < w; xx += 4) g.fillRect(xx, 0, 1, h);
    for (let yy = 0; yy < h; yy += 4) g.fillRect(0, yy, w, 1);
  }, { repeat: [1, 1] });
}

export function bannerTexture(title: string, sub: string, accent: string) {
  return canvasTex(256, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, "#0b1a33");
    gr.addColorStop(1, "#050912");
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    g.fillStyle = accent;
    g.fillRect(0, 0, w, 14);
    g.fillRect(0, h - 14, w, 14);
    g.fillRect(12, 0, 4, h);
    g.fillRect(w - 16, 0, 4, h);
    g.fillStyle = "#f4f7fb";
    g.textAlign = "center";
    g.font = "900 64px 'Arial Black', Impact, sans-serif";
    g.fillText(title, w / 2, 200);
    g.fillStyle = accent;
    g.font = "900 44px 'Arial Black', Impact, sans-serif";
    g.fillText(sub, w / 2, 262);
    g.strokeStyle = "#cfd8e6";
    g.lineWidth = 4;
    g.beginPath();
    g.arc(w / 2, 390, 46, 0, 7);
    g.stroke();
    g.font = "900 26px Arial";
    g.fillStyle = "#cfd8e6";
    g.fillText("LIVE", w / 2, 400);
  });
}

export function skyTexture() {
  return canvasTex(8, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, "#02040a");
    gr.addColorStop(0.55, "#060d1e");
    gr.addColorStop(1, "#0b1a33");
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  });
}

export function floorTexture() {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = "#05080f";
    g.fillRect(0, 0, w, h);
    const gr = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
    gr.addColorStop(0, "rgba(120,170,230,0.55)");
    gr.addColorStop(0.35, "rgba(40,70,120,0.28)");
    gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "rgba(34,211,238,0.12)";
    g.lineWidth = 2;
    for (let i = 1; i < 6; i++) {
      g.beginPath();
      g.arc(w / 2, h / 2, i * 44, 0, 7);
      g.stroke();
    }
  });
}

/** Fine bump/roughness noise for skin and fabric */
export function bumpTexture(kind: "skin" | "fabric" | "leather") {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = "#808080";
    g.fillRect(0, 0, w, h);
    if (kind === "fabric") {
      for (let i = 0; i < w; i += 3) {
        g.fillStyle = i % 6 === 0 ? "#b0b0b0" : "#606060";
        g.fillRect(i, 0, 1.5, h);
      }
      for (let j = 0; j < h; j += 3) {
        g.fillStyle = j % 6 === 0 ? "#a0a0a0" : "#707070";
        g.fillRect(0, j, w, 1.5);
      }
    }
    noise(g, w, h, kind === "skin" ? 70 : 40);
  }, { srgb: false, repeat: kind === "fabric" ? [4, 4] : [3, 3] });
}

/** Dynamic arena screen painter */
export class ScreenPainter {
  canvas = document.createElement("canvas");
  tex: THREE.CanvasTexture;
  g: CanvasRenderingContext2D;
  acc = 0;
  constructor() {
    this.canvas.width = 640;
    this.canvas.height = 360;
    this.g = this.canvas.getContext("2d")!;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
  }
  paint(time: number, info: { l1: string; l2: string; l3: string; hot: number }) {
    const g = this.g;
    const w = 640;
    const h = 360;
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, "#06122a");
    gr.addColorStop(1, "#0a2342");
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    // animated sweeping beams
    g.save();
    g.globalAlpha = 0.22 + info.hot * 0.2;
    for (let i = 0; i < 6; i++) {
      const x = ((time * 80 + i * 130) % (w + 200)) - 100;
      g.fillStyle = i % 2 ? "#22d3ee" : "#ffffff";
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + 40, 0);
      g.lineTo(x - 60, h);
      g.lineTo(x - 100, h);
      g.fill();
    }
    g.restore();
    g.fillStyle = "#ef4444";
    g.fillRect(0, 0, w, 10);
    g.fillStyle = "#f4f7fb";
    g.textAlign = "center";
    g.font = "900 78px 'Arial Black', Impact, sans-serif";
    g.fillText("LIVE", w / 2 - 105, 130);
    g.fillStyle = "#22d3ee";
    g.fillText("BOX", w / 2 + 125, 130);
    g.fillStyle = "#cfd8e6";
    g.font = "700 34px Arial";
    g.fillText(info.l1, w / 2, 195);
    g.fillStyle = "#ffffff";
    g.font = "900 70px 'Arial Black', Impact, sans-serif";
    g.fillText(info.l2, w / 2, 280);
    g.fillStyle = "#fb923c";
    g.font = "700 28px Arial";
    g.fillText(info.l3, w / 2, 330);
    this.tex.needsUpdate = true;
  }
}
