import { settingsStore } from "./store";

/** Fully synthesised sports-event audio (no external assets). */
class AudioEngine {
  ctx: AudioContext | null = null;
  master!: GainNode;
  musicBus!: GainNode;
  sfxBus!: GainNode;
  noise!: AudioBuffer;
  ambGain!: GainNode;
  musicMode: "off" | "menu" | "game" = "off";
  timer = 0;
  private nextTime = 0;
  private step = 0;
  private lastHover = 0;
  private track: HTMLAudioElement | null = null;

  init() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      if (this.musicMode !== "off" && this.track?.paused) void this.track.play().catch(() => {});
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    // No external music file is bundled; use the built-in synthesized soundtrack.
    this.track = null;
    this.master = ctx.createGain();
    this.musicBus = ctx.createGain();
    this.sfxBus = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    this.musicBus.connect(this.master);
    this.sfxBus.connect(this.master);
    this.master.connect(comp).connect(ctx.destination);
    // noise buffer
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // arena ambience
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 700;
    bp.Q.value = 0.4;
    this.ambGain = ctx.createGain();
    this.ambGain.gain.value = 0.035;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.13;
    const lg = ctx.createGain();
    lg.gain.value = 0.012;
    lfo.connect(lg).connect(this.ambGain.gain);
    lfo.start();
    src.connect(bp).connect(this.ambGain).connect(this.sfxBus);
    src.start();
    this.apply();
    settingsStore.subscribe(() => this.apply());
    if (this.musicMode !== "off" && this.track) {
      this.track.currentTime = 0;
      void this.track.play().catch(() => {});
    }
    this.timer = window.setInterval(() => this.tick(), 30);
    this.nextTime = ctx.currentTime + 0.1;
  }

  apply() {
    if (!this.ctx) return;
    const s = settingsStore.get();
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(s.mute ? 0 : s.master, t, 0.05);
    this.musicBus.gain.setTargetAtTime(s.mute ? 0 : s.music, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(s.sfx, t, 0.05);
    if (this.track) this.track.volume = s.mute ? 0 : Math.max(0, Math.min(1, s.master * s.music));
  }

  setMusic(mode: "off" | "menu" | "game") {
    this.musicMode = mode;
    if (this.ctx) {
      const s = settingsStore.get();
      this.musicBus.gain.setTargetAtTime(mode === "off" || s.mute ? 0 : s.music, this.ctx.currentTime, 0.05);
    }
    if (!this.track) return;
    if (mode === "off") this.track.pause();
    else if (this.track.paused) void this.track.play().catch(() => {});
  }

  /* ---------- primitives ---------- */
  private tone(freq: number, dur: number, type: OscillatorType, vol: number, when = 0, bus: GainNode = this.sfxBus, slideTo?: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  private noiseHit(dur: number, vol: number, freq: number, q = 1, type: BiquadFilterType = "bandpass", when = 0, attack = 0.005, bus: GainNode = this.sfxBus) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    s.loopStart = Math.random();
    s.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(bus);
    s.start(t, Math.random());
    s.stop(t + dur + 0.05);
  }

  /* ---------- UI ---------- */
  hover() {
    const n = performance.now();
    if (n - this.lastHover < 60) return;
    this.lastHover = n;
    this.tone(1400, 0.05, "sine", 0.05);
  }
  click() {
    this.tone(520, 0.09, "triangle", 0.18);
    this.tone(780, 0.12, "sine", 0.1, 0.04);
  }
  back() {
    this.tone(420, 0.1, "triangle", 0.15, 0, this.sfxBus, 260);
  }
  start() {
    [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.3, "triangle", 0.15, i * 0.07));
    this.noiseHit(0.6, 0.12, 1500, 0.5, "bandpass", 0, 0.2);
  }
  /* ---------- game ---------- */
  bell(times = 1) {
    for (let i = 0; i < times; i++) {
      const w = i * 0.42;
      [1, 2.76, 5.4, 8.9].forEach((m, k) => this.tone(740 * m * 0.5, 1.6, "sine", 0.16 / (k + 1), w));
    }
  }
  beep(go = false) {
    if (go) {
      this.tone(880, 0.5, "square", 0.12);
      this.tone(1320, 0.5, "triangle", 0.12);
    } else this.tone(440, 0.18, "square", 0.1);
  }
  punch(power = 1) {
    // Deep, close-miked glove impact: muted contact snap, chesty mid-thud,
    // and a short sub-bass body pulse. Small pitch variation avoids a repeated synth feel.
    const strength = Math.max(0.35, Math.min(1.2, power));
    const variation = 0.94 + Math.random() * 0.12;
    this.noiseHit(0.045, 0.14 * strength, 980, 0.9, "bandpass", 0, 0.0015);
    this.noiseHit(0.14, 0.38 * strength, 145, 0.75, "lowpass", 0.004, 0.002);
    this.noiseHit(0.19, 0.16 * strength, 82, 0.65, "lowpass", 0.008, 0.004);
    this.tone(88 * variation, 0.16, "sine", 0.34 * strength, 0.003, this.sfxBus, 39);
    this.tone(54 * variation, 0.11, "sine", 0.13 * strength, 0.012, this.sfxBus, 31);
    this.tone(620, 0.028, "triangle", 0.025 * strength, 0.001, this.sfxBus, 330);
  }
  whoosh() {
    this.noiseHit(0.22, 0.12, 1800, 0.8, "bandpass", 0, 0.09);
  }
  miss() {
    this.tone(220, 0.25, "sawtooth", 0.07, 0, this.sfxBus, 110);
  }
  hurt() {
    this.noiseHit(0.2, 0.5, 200, 0.7, "lowpass");
    this.tone(95, 0.3, "sine", 0.5, 0, this.sfxBus, 40);
  }
  success(level = 1) {
    [659, 880, 1175].slice(0, 1 + level).forEach((f, i) => this.tone(f, 0.22, "triangle", 0.13, i * 0.06));
  }
  cheer(strength = 1) {
    const d = 0.9 + strength * 1.4;
    this.noiseHit(d, 0.22 * Math.min(1.4, strength), 1100, 0.5, "bandpass", 0, 0.25);
    this.noiseHit(d * 0.8, 0.12 * Math.min(1.4, strength), 2600, 0.7, "bandpass", 0.05, 0.3);
  }
  fanfare() {
    const seq = [523, 659, 784, 1047, 784, 1047, 1319];
    seq.forEach((f, i) => {
      this.tone(f, 0.35, "sawtooth", 0.07, i * 0.11);
      this.tone(f * 2, 0.35, "triangle", 0.07, i * 0.11);
    });
    this.cheer(1.6);
  }
  recover() {
    this.tone(330, 0.3, "sine", 0.12, 0, this.sfxBus, 247);
  }
  speak(text: string) {
    const s = settingsStore.get();
    if (s.mute || !("speechSynthesis" in window)) return;
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 0.95;
      u.pitch = 0.6;
      u.volume = Math.min(1, s.master * s.sfx);
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    } catch {
      /* ignore */
    }
  }

  /* ---------- music scheduler ---------- */
  private tick() {
    const ctx = this.ctx;
    if (!ctx) return;
    if (ctx.state !== "running") return;
    if (this.musicMode === "off" || this.track) {
      this.nextTime = ctx.currentTime + 0.1;
      return;
    }
    const bpm = this.musicMode === "game" ? 118 : 100;
    const sixteenth = 60 / bpm / 4;
    while (this.nextTime < ctx.currentTime + 0.12) {
      this.schedule(this.step, this.nextTime, this.musicMode === "game");
      this.nextTime += sixteenth;
      this.step++;
    }
  }
  private schedule(step: number, t: number, game: boolean) {
    const ctx = this.ctx!;
    const s = step % 16;
    const bar = Math.floor(step / 16) % 4;
    const when = t - ctx.currentTime;
    const bass = [55, 55, 65.41, 49][bar];
    if (s % 4 === 0 && (game || s % 8 === 0)) {
      this.tone(120, 0.18, "sine", game ? 0.7 : 0.45, when, this.musicBus, 38);
    }
    if (game && (s === 4 || s === 12)) this.noiseHit(0.14, 0.2, 1900, 0.8, "bandpass", when, 0.004, this.musicBus);
    if (s % 2 === 1 || (game && s % 2 === 0)) this.noiseHit(0.04, game ? 0.06 : 0.035, 7500, 1, "highpass", when, 0.002, this.musicBus);
    if ([0, 3, 6, 8, 11, 14].includes(s) && (game || s % 3 === 0)) {
      this.tone(bass, 0.22, "sawtooth", 0.16, when, this.musicBus);
      this.tone(bass * 2, 0.2, "square", 0.04, when, this.musicBus);
    }
    if (s === 0) {
      const root = [220, 220, 261.63, 196][bar];
      [1, 1.2, 1.5].forEach((m) => this.tone(root * m, 1.9, "triangle", 0.05, when, this.musicBus));
    }
    if (game && s % 2 === 0) {
      const scale = [0, 3, 7, 10, 12, 10, 7, 3];
      const n = scale[(s / 2 + bar * 3) % 8];
      this.tone(440 * Math.pow(2, n / 12), 0.12, "square", 0.03, when, this.musicBus);
    }
  }
}

export const audio = new AudioEngine();
