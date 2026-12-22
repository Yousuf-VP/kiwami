import { addRecord, appStore, bestFor, EMPTY_HUD, hudStore, modeById, settingsStore, type Difficulty, type HudState, type ModeId, type Prompt, type SessionRecord } from "./store";
import { input } from "./input";
import { audio } from "./audio";
import { submitLiveboxScore } from "./kiwami-supabase";

type Step = "L" | "R" | "LEAN_L" | "LEAN_R" | "DUCK" | "GUARD" | "L_HOLD" | "R_HOLD";

export type SessionEvent =
  | { t: "attack"; hand: "L" | "R"; style: "straight" | "hook"; windup: number; strike: number }
  | { t: "open"; dur: number }
  | { t: "closeGuard" }
  | { t: "resolve"; ok: boolean }
  | { t: "hit"; hand: "L" | "R"; power: number; scored: boolean }
  | { t: "slip" }
  | { t: "cheer"; s: number }
  | { t: "phase"; phase: HudState["phase"]; round: number }
  | { t: "victory" }
  | { t: "stagger" }
  | { t: "rest" }
  | { t: "pressure" }
  | { t: "defend"; action: "Block" | "Duck" | "Lean" };

interface IP {
  id: number;
  steps: Step[];
  idx: number;
  spawn: number;
  window: number;
  kind: Prompt["kind"];
  label: string;
  sub: string;
  arrow?: Prompt["arrow"];
  armed: boolean;
  holdT: number;
  done: boolean;
  dodge: boolean;
  strict: boolean;
  firstReact: number | null;
  endAt: number;
  strikeAt: number;
}

interface Tune {
  punchWin: number;
  dodgeWin: number;
  gap: [number, number];
  oppSpeed: number;
  restMul: number;
  stepTime: number;
  comboMax: number;
  hints: boolean;
}
const TUNE: Record<Difficulty, Tune> = {
  easy: { punchWin: 3.2, dodgeWin: 2.4, gap: [1.5, 2.4], oppSpeed: 0.8, restMul: 1.3, stepTime: 1.5, comboMax: 2, hints: true },
  normal: { punchWin: 2.3, dodgeWin: 1.7, gap: [0.9, 1.6], oppSpeed: 1, restMul: 1, stepTime: 1.0, comboMax: 3, hints: true },
  hard: { punchWin: 1.6, dodgeWin: 1.15, gap: [0.45, 0.95], oppSpeed: 1.3, restMul: 0.7, stepTime: 0.72, comboMax: 4, hints: false },
  impossible: { punchWin: 0.82, dodgeWin: 0.62, gap: [0.12, 0.28], oppSpeed: 1.85, restMul: 0.45, stepTime: 0.42, comboMax: 5, hints: false },
};

interface Station {
  name: string;
  kind: "count" | "dodge" | "weave" | "guard" | "power";
  text: string;
}
const STATIONS: Station[] = [
  { name: "JAB BLITZ", kind: "count", text: "PUNCHES" },
  { name: "SLIP & DODGE", kind: "dodge", text: "DODGES" },
  { name: "DUCK & WEAVE", kind: "weave", text: "WEAVES" },
  { name: "GUARD HOLD", kind: "guard", text: "GUARD SECONDS" },
  { name: "POWER FINISH", kind: "power", text: "COMBOS" },
];

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];

class Session {
  active = false;
  paused = false;
  holding = false;
  mode: ModeId = "play";
  diff: Difficulty = "normal";
  tune: Tune = TUNE.normal;
  on: (e: SessionEvent) => void = () => {};
  target: "L" | "R" | null = null;
  phase: HudState["phase"] = "idle";
  clock = 0;
  oppSpeed = 1;

  private phaseT = 0;
  private round = 1;
  private rounds = 1;
  private roundLen = 60;
  private restLen = 20;
  private prompt: IP | null = null;
  private gapT = 1;
  private pid = 0;
  private lastCount = 4;
  private lastKinds: string[] = [];
  private score = 0;
  private combo = 0;
  private hitCombo = 0;
  private lastHitAt = -Infinity;
  private done = 0;
  private missed = 0;
  private promptsTotal = 0;
  private punches = { L: 0, R: 0 };
  private lastHand: string | null = null;
  private alternations = 0;
  private coordOk = 0;
  private coordErr = 0;
  private reactions: number[] = [];
  private oppEnergy = 1;
  private playerEnergy = 1;
  private roundTarget = 10;
  private roundProg = 0;
  private roundObjDone = false;
  private objDone = 0;
  private objTotal = 0;
  private elapsed = 0;
  private fb: HudState["feedback"] = null;
  private fbId = 0;
  private hitFlash = 0;
  private hudT = 0;
  private samples: [number, number][] = [];
  private sampleT = 0;
  private lostT = 0;
  private station = 0;
  private guardAcc = 0;
  private freeHits = 0;
  private freeStat = { L: 0, R: 0 };
  private usedKeyboard = false;
  private openingPunches: { hand: "L" | "R"; power: number }[] = [];
  private opponentDefenseT = 0;

  /* ---------- lifecycle ---------- */
  start(mode: ModeId, diff: Difficulty) {
    const s = settingsStore.get();
    this.mode = mode;
    this.diff = diff;
    this.tune = TUNE[diff];
    this.oppSpeed = this.tune.oppSpeed;
    this.rounds = mode === "play" || mode === "endurance" ? Math.max(1, s.rounds) : mode === "circuit" ? STATIONS.length : 1;
    this.roundLen = mode === "circuit" ? Math.max(20, Math.min(45, Math.round(s.sessionSec * 0.5))) : s.sessionSec;
    this.restLen = Math.max(5, Math.round(s.restSec * this.tune.restMul));
    this.round = 1;
    this.station = 0;
    this.completedRounds = 0;
    this.stationCounted = false;
    this.score = 0;
    this.combo = 0;
    this.hitCombo = 0;
    this.lastHitAt = -Infinity;
    this.done = 0;
    this.missed = 0;
    this.promptsTotal = 0;
    this.punches = { L: 0, R: 0 };
    this.lastHand = null;
    this.alternations = 0;
    this.coordOk = 0;
    this.coordErr = 0;
    this.reactions = [];
    this.oppEnergy = 1;
    this.playerEnergy = 1;
    this.objDone = 0;
    this.objTotal = mode === "circuit" ? STATIONS.length : 0;
    this.elapsed = 0;
    this.samples = [[0, 0]];
    this.sampleT = 0;
    this.freeHits = 0;
    this.freeStat = { L: 0, R: 0 };
    this.openingPunches = [];
    this.opponentDefenseT = 0;
    this.prompt = null;
    this.target = null;
    this.lostT = 0;
    this.holding = false;
    this.paused = false;
    this.active = true;
    this.usedKeyboard = input.source === "keyboard";
    this.fb = null;
    this.setupRound();
    this.setPhase("countdown", 3.6);
    this.pushHud(true);
  }

  private setupRound() {
    const m = this.mode;
    this.roundProg = 0;
    this.roundObjDone = false;
    this.guardAcc = 0;
    const cycle = this.diff === "easy" ? 5 : this.diff === "normal" ? 3.8 : 3.0;
    if (m === "circuit") {
      const st = STATIONS[this.station];
      const w = this.roundLen;
      const f = this.diff === "easy" ? 0.7 : this.diff === "normal" ? 1 : 1.35;
      const t = {
        count: w * 0.6 * f,
        dodge: w / 3.4 / (f * 0.9),
        weave: w / 3.4 / (f * 0.9),
        guard: w * 0.55 * Math.min(1.1, f),
        power: w / 5 / (f * 0.9),
      }[st.kind];
      this.roundTarget = Math.max(3, Math.round(t));
    } else if (m === "free") {
      this.roundTarget = 0;
    } else if (m === "reaction") {
      this.roundTarget = Math.round((this.roundLen / (cycle * 0.55)) * 0.7);
    } else if (m === "coordination") {
      this.roundTarget = Math.round((this.roundLen / (cycle * 1.3)) * 0.7);
    } else if (m === "endurance") {
      this.roundTarget = Math.round((this.roundLen / (cycle * 0.7)) * 0.7);
    } else {
      this.roundTarget = Math.round((this.roundLen / cycle) * 0.75);
    }
  }

  private setPhase(p: HudState["phase"], t: number) {
    this.phase = p;
    this.phaseT = t;
    this.lastCount = 4;
    this.on({ t: "phase", phase: p, round: this.round });
  }

  pause() {
    if (!this.active) return;
    this.paused = true;
  }
  resume() {
    this.paused = false;
  }

  /** Stop and discard (exit to menu) */
  quit() {
    this.active = false;
    this.paused = false;
    this.phase = "idle";
    this.target = null;
    this.prompt = null;
    hudStore.set({ ...EMPTY_HUD });
  }

  /** End the session and show results */
  finish() {
    if (!this.active) return;
    this.active = false;
    this.paused = false;
    this.target = null;
    this.prompt = null;
    this.phase = "ended";
    const dur = Math.round(this.elapsed);
    const done = this.objTotal > 0 ? this.objDone / this.objTotal : this.mode === "free" ? 1 : 0;
    const acc = this.accuracy();
    const rm = this.reactions.length ? Math.round(this.reactions.reduce((a, b) => a + b, 0) / this.reactions.length) : null;
    const tl: number[] = [];
    const total = Math.max(1, this.elapsed);
    for (let i = 1; i <= 12; i++) {
      const tt = (total * i) / 12;
      let v = 0;
      for (const [t, sc] of this.samples) if (t <= tt) v = sc;
      tl.push(v);
    }
    tl[11] = Math.round(this.score);
    const rec: SessionRecord = {
      id: Math.random().toString(36).slice(2),
      date: Date.now(),
      mode: this.mode,
      difficulty: this.diff,
      score: Math.round(this.score),
      durationSec: dur,
      rounds: this.completedRounds,
      accuracy: Math.round(acc),
      coordination: Math.round(this.coordination()),
      reactionMs: rm,
      reactionScore: Math.round(this.reactionScore()),
      objectivesDone: this.mode === "circuit" ? this.objDone : this.objDone,
      objectivesTotal: this.objTotal,
      challengeDone: this.mode === "free" ? false : done >= (this.mode === "circuit" ? 0.8 : 0.7),
      input: this.usedKeyboard ? "keyboard" : "camera",
      timeline: tl,
    };
    const prev = bestFor(this.mode);
    if (dur >= 4) {
      addRecord(rec);
      appStore.set({ result: { record: rec, personalBest: rec.score > prev && rec.score > 0, previousBest: prev, cloudSave: "pending" }, screen: "results" });
      void submitLiveboxScore({
        score: rec.score,
        mode: rec.mode,
        difficulty: rec.difficulty,
        durationSec: rec.durationSec,
        rounds: rec.rounds,
        accuracy: rec.accuracy,
        coordination: rec.coordination,
        reactionMs: rec.reactionMs,
        input: rec.input,
        challengeDone: rec.challengeDone,
      }).then((result) => {
        const current = appStore.get().result;
        if (current?.record.id === rec.id) appStore.set({ result: { ...current, cloudSave: result.saved ? "saved" : "sign-in-required" } });
      }).catch((error) => {
        console.warn("[LIVEBOX] KIWAMI cloud score save failed:", error);
        const current = appStore.get().result;
        if (current?.record.id === rec.id) appStore.set({ result: { ...current, cloudSave: "error" } });
      });
      audio.fanfare();
      this.on({ t: "victory" });
    } else {
      appStore.set({ screen: "menu" });
    }
    hudStore.set({ ...EMPTY_HUD });
  }
  private completedRounds = 0;

  /* ---------- metrics ---------- */
  private accuracy() {
    const t = this.done + this.missed;
    if (this.mode === "free") return 100;
    if (!t && this.mode === "circuit") return (this.objDone / Math.max(1, this.station + 1)) * 100;
    return t ? (this.done / t) * 100 : 0;
  }
  private coordination() {
    if (this.mode === "coordination") {
      const t = this.coordOk + this.coordErr;
      return t ? (this.coordOk / t) * 100 : 0;
    }
    const L = this.punches.L;
    const R = this.punches.R;
    const tot = L + R;
    if (tot < 2) return 0;
    const balance = 1 - Math.abs(L - R) / tot;
    const alt = this.alternations / (tot - 1);
    return (balance * 0.5 + alt * 0.5) * 100;
  }
  private reactionScore() {
    if (!this.reactions.length) return 0;
    const avg = this.reactions.reduce((a, b) => a + b, 0) / this.reactions.length;
    return Math.max(0, Math.min(100, (1900 - avg) / 15));
  }
  private rating() {
    if (this.mode === "free") return { pct: 0, letter: "-" };
    const pct = this.accuracy() * 0.6 + this.coordination() * 0.2 + this.reactionScore() * 0.2;
    const letter = pct >= 88 ? "S" : pct >= 76 ? "A" : pct >= 62 ? "B" : pct >= 45 ? "C" : "D";
    return { pct, letter };
  }

  /* ---------- feedback ---------- */
  private feedback(text: string, kind: "good" | "great" | "bad" | "info") {
    this.fb = { text, kind, id: ++this.fbId };
    this.pushHud(true);
  }
  private addScore(p: number) {
    this.score += p;
  }

  // Cosmetic streak feedback driven only by already-accepted game hit events.
  private registerPunchHit() {
    if (this.clock - this.lastHitAt > 2.0) this.hitCombo = 0;
    this.hitCombo++;
    this.lastHitAt = this.clock;
    this.feedback(this.hitCombo > 1 ? `HIT!  ·  ${this.hitCombo} HIT COMBO` : "HIT!", "great");
  }

  /* ---------- prompt creation ---------- */
  private spawnPrompt() {
    const t = this.tune;
    const m = this.mode;
    let p: IP | null = null;
    const base = (steps: Step[], kind: Prompt["kind"], label: string, sub: string, window: number, dodge: boolean, arrow?: Prompt["arrow"], strict = false): IP => ({
      id: ++this.pid, steps, idx: 0, spawn: this.clock, window, kind, label, sub: t.hints ? sub : "", arrow, armed: false, holdT: 0, done: false, dodge, strict, firstReact: null, endAt: this.clock + window, strikeAt: Infinity,
    });
    const punchCombo = (n: number): IP => {
      const first = Math.random() < 0.5 ? "L" : "R";
      const steps: Step[] = [];
      for (let i = 0; i < n; i++) steps.push((i % 2 === 0 ? first : first === "L" ? "R" : "L") as Step);
      const lbl = n === 1 ? (steps[0] === "L" ? "PUNCH LEFT" : "PUNCH RIGHT") : "COMBO  " + steps.join(" - ");
      return base(steps, "punch", lbl, "Opponent is open. Punch the target!", t.punchWin + (n - 1) * 0.8, false);
    };
    const dodge = (kind?: "L" | "R" | "D"): IP => {
      const k = kind || pick(["L", "R", "L", "R", "D"] as const);
      if (k === "D") return base(["DUCK"], "dodge", "DUCK!", "Wide swing coming. Duck under it.", t.dodgeWin, true);
      return k === "L"
        ? base(["LEAN_L"], "dodge", "LEAN LEFT", "Jab incoming. Lean away.", t.dodgeWin, true)
        : base(["LEAN_R"], "dodge", "LEAN RIGHT", "Cross incoming. Lean away.", t.dodgeWin, true);
    };
    if (m === "play") {
      const lastTwo = this.lastKinds.slice(-2);
      let wantDodge = Math.random() < 0.62;
      if (lastTwo.length === 2 && lastTwo[0] === lastTwo[1]) wantDodge = lastTwo[0] !== "dodge";
      p = wantDodge ? dodge() : punchCombo(1 + Math.floor(Math.random() * t.comboMax) % (this.diff === "easy" ? 1 : t.comboMax));
      if (!wantDodge && this.diff !== "easy" && Math.random() < 0.55) p = punchCombo(2 + (Math.random() < 0.4 && t.comboMax > 2 ? 1 : 0));
      this.lastKinds.push(p.dodge ? "dodge" : "punch");
    } else if (m === "endurance") {
      p = Math.random() < 0.55 ? punchCombo(Math.random() < 0.5 ? 1 : 2) : dodge(pick(["L", "R"] as const));
    } else if (m === "reaction") {
      const k = pick(["PL", "PR", "LL", "LR", "D", "PL", "PR"] as const);
      const w = t.dodgeWin * 0.95;
      if (k === "PL") p = base(["L"], "punch", "PUNCH LEFT", "Cyan arrow: punch with that hand", w, false, "left");
      else if (k === "PR") p = base(["R"], "punch", "PUNCH RIGHT", "Cyan arrow: punch with that hand", w, false, "right");
      else if (k === "LL") p = base(["LEAN_L"], "dodge", "LEAN LEFT", "Orange arrow: dodge that way", w, true, "left");
      else if (k === "LR") p = base(["LEAN_R"], "dodge", "LEAN RIGHT", "Orange arrow: dodge that way", w, true, "right");
      else p = base(["DUCK"], "dodge", "DUCK", "Orange arrow down: duck", w, true, "down");
    } else if (m === "coordination") {
      const E: Step[][] = [["L", "R"], ["R", "L"], ["L", "L"], ["R", "R"]];
      const N: Step[][] = [["L", "R", "L", "R"], ["L", "L", "R"], ["R", "R", "L"], ["L", "R", "R", "L"], ["R_HOLD", "R_HOLD"]];
      const H: Step[][] = [["L", "R", "L", "R", "L", "R"], ["L", "L", "R", "R"], ["R_HOLD", "R_HOLD", "L_HOLD", "L_HOLD"], ["L", "R", "R", "L", "L", "R"], ["R", "L", "L", "R", "R", "L"]];
      const steps = pick(this.diff === "easy" ? E : this.diff === "normal" ? N : H);
      const hold = steps.some((s) => s.endsWith("HOLD"));
      const lbl = steps.map((s) => s[0]).join(" · ");
      p = base(steps, "pattern", hold ? "HOLD & PUNCH" : "PATTERN", hold ? "Keep the OTHER hand raised while you punch" : lbl, steps.length * t.stepTime + 1.2, false, undefined, true);
    } else if (m === "circuit") {
      const st = STATIONS[this.station];
      if (st.kind === "dodge") p = dodge(pick(["L", "R"] as const));
      else if (st.kind === "weave") p = Math.random() < 0.25 ? dodge("D") : dodge(pick(["L", "R"] as const));
      else if (st.kind === "power") p = punchCombo(Math.min(t.comboMax, 3));
    }
    if (!p) return;
    this.prompt = p;
    this.promptsTotal++;
    if (this.mode !== "circuit") this.objTotal++;
    audio.whoosh();
    if (p.dodge) {
      const hand: "L" | "R" = p.steps[0] === "LEAN_L" ? "L" : p.steps[0] === "LEAN_R" ? "R" : Math.random() < 0.5 ? "L" : "R";
      const strike = 0.28 / this.oppSpeed;
      p.strikeAt = this.clock + Math.max(0.2, p.window - strike);
      this.on({ t: "attack", hand, style: p.steps[0] === "DUCK" ? "hook" : "straight", windup: Math.max(0.2, p.window - strike), strike });
      p.endAt = this.clock + p.window;
    } else if (p.kind === "punch" || p.kind === "pattern") {
      this.on({ t: "open", dur: p.window });
      this.target = p.kind === "punch" ? (p.steps[0] as "L" | "R") : null;
    }
    // armed state for lean/duck
    p.armed = !this.stateActive(p.steps[0]);
  }

  private stateActive(s: Step) {
    const f = input.frame;
    if (s === "LEAN_L") return f.leanState === -1;
    if (s === "LEAN_R") return f.leanState === 1;
    if (s === "DUCK") return f.duckState;
    return false;
  }

  /* ---------- opponent defence ---------- */
  private tryOpponentDefense(): boolean {
    // Camera punches are resolved against the visible opponent before scoring.
    if (input.source === "camera" || this.opponentDefenseT > 0) return false;
    const chance = this.diff === "easy" ? 0.15 : this.diff === "normal" ? 0.30 : this.diff === "hard" ? 0.45 : 0.60;
    if (Math.random() >= chance) return false;
    this.opponentDefenseT = this.diff === "easy" ? 1.8 : this.diff === "normal" ? 1.25 : this.diff === "hard" ? 0.95 : 0.72;
    const roll = Math.random();
    const action = roll < 0.52 ? "Block" : roll < 0.82 ? "Lean" : "Duck";
    this.on({ t: "defend", action });
    this.combo = 0;
    this.feedback(action === "Block" ? "OPPONENT BLOCKED" : action === "Lean" ? "OPPONENT SLIPPED" : "OPPONENT DUCKED", "info");
    audio.miss();
    return true;
  }

  /* ---------- evaluation ---------- */
  private evalPrompt(p: IP, punches: { hand: "L" | "R"; power: number }[], dt: number) {
    if (p.done) return;
    const step = p.steps[p.idx];
    let success = false;
    let power = 1;
    if (step === "L" || step === "R" || step === "L_HOLD" || step === "R_HOLD") {
      const hand = step[0] as "L" | "R";
      for (const pu of punches) {
        if (pu.hand === hand) {
          if (step.endsWith("HOLD")) {
            const other = hand === "L" ? input.frame.right : input.frame.left;
            if (!other.up) {
              this.coordErr++;
              this.feedback("KEEP OTHER HAND UP", "bad");
              continue;
            }
          }
          success = true;
          power = pu.power;
          break;
        } else if (p.strict) {
          this.coordErr++;
          this.combo = 0;
          p.idx = 0;
          this.feedback("WRONG HAND", "bad");
          audio.miss();
          return;
        }
      }
    } else if (step === "GUARD") {
      p.holdT = input.frame.guard ? p.holdT + dt : 0;
      if (p.holdT > 1.0) success = true;
    } else {
      const active = this.stateActive(step);
      if (!active) p.armed = true;
      else if (p.armed) success = true;
    }
    if (!success) return;
    // The opponent occasionally reads and defends a punch; the cooldown prevents
    // every punch in a rapid combo from being cancelled.
    if ((step === "L" || step === "R" || step.endsWith("HOLD")) && this.tryOpponentDefense()) return;
    // step completed
    const timeLeft = Math.max(0, p.spawn + p.window - this.clock);
    if (p.idx === 0) {
      const r = (this.clock - p.spawn) * 1000;
      p.firstReact = r;
      if (this.mode !== "play" || p.dodge || p.kind === "punch") this.reactions.push(Math.min(r, 3000));
    }
    const mult = 1 + Math.min(this.combo, 12) * 0.1;
    const speedBonus = 1 + (timeLeft / p.window) * 0.5;
    const pts = Math.round(100 * mult * speedBonus * (this.diff === "hard" || this.diff === "impossible" ? 1.4 : this.diff === "easy" ? 0.8 : 1));
    this.addScore(pts);
    this.combo++;
    this.coordOk++;
    p.idx++;
    if (step === "L" || step === "R" || step.endsWith("HOLD")) {
      const hand = step[0] as "L" | "R";
      this.on({ t: "hit", hand, power, scored: true });
      this.registerPunchHit();
      audio.punch(Math.min(1.2, 0.6 + power * 0.4));
      this.oppEnergy = Math.max(0, this.oppEnergy - 0.09);
      this.target = p.idx < p.steps.length && p.kind === "punch" ? (p.steps[p.idx][0] as "L" | "R") : null;
    }
    if (p.idx >= p.steps.length) {
      p.done = true;
      this.done++;
      if (this.mode !== "circuit") this.objDone++;
      this.roundProg++;
      this.target = null;
      audio.success(p.steps.length > 1 ? 2 : 1);
      this.feedback(p.dodge ? "DODGED!" : p.kind === "punch" ? (this.hitCombo > 1 ? `HIT!  ·  ${this.hitCombo} HIT COMBO` : "HIT!") : "GOOD COORDINATION", p.kind === "punch" || p.steps.length > 2 ? "great" : "good");
      if (p.steps.length > 2 || this.combo % 6 === 0) this.on({ t: "cheer", s: 0.6 });
      if (p.dodge) {
        // A clean dodge immediately beats the incoming strike; do not wait for
        // the original prompt timer after the player has already moved clear.
        p.endAt = this.clock;
      } else {
        p.endAt = this.clock;
        this.on({ t: "closeGuard" });
      }
      this.checkObjective();
    } else {
      audio.success(0);
    }
    if (this.oppEnergy <= 0 && this.mode === "play") {
      this.oppEnergy = 1;
      this.addScore(400);
      this.on({ t: "stagger" });
      this.on({ t: "cheer", s: 1.3 });
      audio.cheer(1.3);
      this.feedback("OPPONENT STAGGERED +400", "great");
    }
  }

  private failPrompt(p: IP) {
    this.missed++;
    this.combo = 0;
    this.target = null;
    if (p.kind === "pattern") this.coordErr += Math.max(1, p.steps.length - p.idx);
    if (p.dodge) {
      this.playerEnergy = Math.max(0, this.playerEnergy - 0.14);
      this.on({ t: "resolve", ok: false });
      this.hitFlash = 1;
      audio.hurt();
      this.feedback("TOO SLOW", "bad");
    } else {
      this.on({ t: "closeGuard" });
      audio.miss();
      this.feedback("MISSED OPENING", "bad");
    }
  }

  private checkObjective() {
    if (this.roundTarget > 0 && !this.roundObjDone && this.roundProg >= this.roundTarget) {
      this.roundObjDone = true;
      this.addScore(250);
      audio.success(2);
      audio.cheer(1);
      this.on({ t: "cheer", s: 1 });
      this.feedback("OBJECTIVE COMPLETE", "great");
    }
  }

  /* ---------- main update ---------- */
  update(rawDt: number) {
    if (!this.active) return;
    let dt = Math.min(0.05, rawDt);
    if (this.paused) dt = 0;
    // tracking-loss hold (camera only)
    if (input.source === "camera" && (this.phase === "work")) {
      const f = input.frame;
      const lost = !f.bodyOk && !f.left.present && !f.right.present;
      this.lostT = lost ? this.lostT + rawDt : 0;
      const was = this.holding;
      this.holding = this.lostT > 1.8;
      if (this.holding && !was) this.pushHud(true);
      if (this.holding) dt = 0;
    } else this.holding = false;

    const punchesAll = input.drainPunches();
    if (dt === 0) {
      this.hudT += rawDt;
      if (this.hudT > 0.1) this.pushHud();
      return; // simulation suspended
    }
    this.clock += dt;
    this.opponentDefenseT = Math.max(0, this.opponentDefenseT - dt);
    this.hitFlash = Math.max(0, this.hitFlash - dt * 3);
    this.phaseT -= dt;

    if (this.phase === "countdown") {
      const c = Math.ceil(this.phaseT - 0.6);
      if (c !== this.lastCount) {
        this.lastCount = c;
        if (c >= 1 && c <= 3) audio.beep(false);
        if (c === 0) {
          audio.beep(true);
          audio.bell(1);
          audio.cheer(1);
          this.on({ t: "cheer", s: 1 });
        }
      }
      // Preserve punches thrown just before the bell; otherwise the countdown
      // drains them before the first active frame and the player's opener is lost.
      if (this.phaseT <= 0.65 && punchesAll.length) this.openingPunches.push(...punchesAll);
      if (this.phaseT <= 0) {
        this.setPhase("work", this.mode === "free" ? 0 : this.roundLen);
        this.gapT = 0;
        this.pressureT = 2;
        const circuitKind = this.mode === "circuit" ? STATIONS[this.station]?.kind : null;
        if (this.mode !== "free" && circuitKind !== "count" && circuitKind !== "guard") this.spawnPrompt();
      }
    } else if (this.phase === "work") {
      this.elapsed += dt;
      const workPunches = this.openingPunches.length ? [...this.openingPunches.splice(0), ...punchesAll] : punchesAll;
      if (this.mode !== "free") {
        if (this.phaseT <= 0) this.endRound();
        else this.workUpdate(dt, workPunches);
      } else {
        this.freeUpdate(workPunches);
      }
    } else if (this.phase === "rest") {
      this.elapsed += dt;
      punchesAll.length = 0;
      if (this.phaseT <= 0) {
        this.round++;
        if (this.mode === "circuit") this.station++;
        this.setupRound();
        this.setPhase("countdown", 3.6);
      }
    }
    this.sampleT += dt;
    if (this.sampleT > 1) {
      this.sampleT = 0;
      this.samples.push([this.elapsed, Math.round(this.score)]);
    }
    this.hudT += dt;
    if (this.hudT > 0.09) this.pushHud();
  }
  private pressureT = 0;

  private trackPunch(hand: "L" | "R") {
    this.punches[hand]++;
    if (this.lastHand && this.lastHand !== hand) this.alternations++;
    this.lastHand = hand;
  }

  private freeUpdate(punches: { hand: "L" | "R"; power: number }[]) {
    for (const p of punches) {
      this.trackPunch(p.hand);
      this.freeStat[p.hand]++;
      // Free training still has readable defensive reactions, so repeated punches are not automatic hits.
      if (this.tryOpponentDefense()) continue;
      this.on({ t: "hit", hand: p.hand, power: p.power, scored: false });
      this.registerPunchHit();
      audio.punch(Math.min(1.1, 0.5 + p.power * 0.5));
      this.freeHits++;
      this.addScore(10);
    }
  }

  private workUpdate(dt: number, punches: { hand: "L" | "R"; power: number }[]) {
    const m = this.mode;
    for (const p of punches) this.trackPunch(p.hand);
    // circuit special stations
    if (m === "circuit") {
      const st = STATIONS[this.station];
      if (st.kind === "count") {
        for (const p of punches) {
          if (this.tryOpponentDefense()) continue;
          this.roundProg++;
          this.addScore(Math.round(25 * (0.6 + p.power * 0.4)));
          this.on({ t: "hit", hand: p.hand, power: p.power, scored: true });
          this.registerPunchHit();
          audio.punch(0.7);
          this.combo++;
          this.checkObjective();
        }
        if (punches.length && this.roundProg % 8 === 0) this.feedback("CLEAN PUNCH", "great");
        this.objectiveDoneTrack();
        return;
      }
      if (st.kind === "guard") {
        if (input.frame.guard) {
          this.guardAcc += dt;
          this.addScore(dt * 15);
          const prog = Math.floor(this.guardAcc);
          if (prog !== this.roundProg) {
            this.roundProg = prog;
            this.checkObjective();
          }
        }
        this.pressureT -= dt;
        if (this.pressureT <= 0) {
          this.pressureT = rnd(1.1, 1.8);
          this.on({ t: "pressure" });
        }
        this.objectiveDoneTrack();
        return;
      }
    }
    // prompt-driven modes
    const p = this.prompt;
    if (p) {
      this.evalPrompt(p, punches, dt);
      if (p.done) {
        if (this.clock >= p.endAt) {
          if (p.dodge) this.on({ t: "resolve", ok: true });
          this.prompt = null;
          this.gapT = rnd(this.tune.gap[0], this.tune.gap[1]) * (m === "reaction" ? 1.1 : 1);
        }
      } else if (this.clock >= (p.dodge ? p.strikeAt : p.spawn + p.window)) {
        // Resolve a failed dodge at the actual strike moment, not after the
        // full prompt window. This keeps the animation and damage in sync.
        this.failPrompt(p);
        this.prompt = null;
        this.gapT = rnd(this.tune.gap[0], this.tune.gap[1]) + 0.3;
      }
    } else {
      // stray punches still land softly
      for (const pu of punches) {
        if (this.tryOpponentDefense()) continue;
        this.addScore(5);
        this.on({ t: "hit", hand: pu.hand, power: pu.power, scored: false });
        this.registerPunchHit();
        audio.punch(0.5);
      }
      this.gapT -= dt;
      if (this.gapT <= 0) this.spawnPrompt();
    }
    this.objectiveDoneTrack();
  }
  private objectiveDoneTrack() {
    if (this.mode === "circuit" && this.roundObjDone && !this.stationCounted) {
      this.stationCounted = true;
      this.objDone++;
    }
  }
  private stationCounted = false;

  private endRound() {
    this.completedRounds = this.round;
    this.prompt = null;
    this.target = null;
    this.on({ t: "closeGuard" });
    audio.bell(this.round >= this.rounds ? 3 : 1);
    audio.cheer(1);
    this.on({ t: "cheer", s: 1 });
    this.feedback("ROUND COMPLETE", "great");
    if (this.round >= this.rounds) {
      this.addScore(500);
      this.phase = "ended";
      this.on({ t: "phase", phase: "ended", round: this.round });
      window.setTimeout(() => {
        if (this.active) this.finish();
      }, 1800);
      return;
    }
    this.stationCounted = false;
    this.setPhase("rest", this.restLen);
    this.on({ t: "rest" });
    window.setTimeout(() => {
      if (this.active && this.phase === "rest") {
        this.feedback("RECOVER", "info");
        audio.recover();
      }
    }, 1300);
  }

  /* ---------- HUD ---------- */
  private pushHud(force = false) {
    this.hudT = 0;
    void force;
    const r = this.rating();
    const m = modeById(this.mode);
    let objective = "";
    let objText = "";
    let objProg = 0;
    if (this.mode === "free") {
      objective = "FREE TRAINING";
      objText = `${this.freeStat.L + this.freeStat.R} PUNCHES  ·  L ${this.freeStat.L}  R ${this.freeStat.R}`;
    } else if (this.mode === "circuit") {
      const st = STATIONS[Math.min(this.station, STATIONS.length - 1)];
      objective = st.name;
      objText = `${st.text} ${Math.min(this.roundProg, this.roundTarget)} / ${this.roundTarget}`;
      objProg = Math.min(1, this.roundProg / this.roundTarget);
    } else {
      objective = this.mode === "play" ? "LAND CLEAN · DODGE CLEAN" : this.mode === "reaction" ? "REACT TO THE ARROWS" : this.mode === "coordination" ? "MASTER THE PATTERNS" : "KEEP THE PACE";
      objText = `OBJECTIVES ${Math.min(this.roundProg, this.roundTarget)} / ${this.roundTarget}`;
      objProg = this.roundTarget ? Math.min(1, this.roundProg / this.roundTarget) : 0;
    }
    const total = this.mode === "free" ? 0 : this.roundLen * this.rounds + this.restLen * (this.rounds - 1);
    const pr = this.prompt && !this.prompt.done ? this.prompt : null;
    const prompt: Prompt | null = pr
      ? {
          id: pr.id,
          label: pr.label,
          sub: pr.sub,
          kind: pr.kind,
          steps: pr.steps.map((s) => s),
          stepIndex: pr.idx,
          progress: Math.max(0, 1 - (this.clock - pr.spawn) / pr.window),
          arrow: pr.arrow,
        }
      : null;
    const rms = this.reactions.length ? Math.round(this.reactions.reduce((a, b) => a + b, 0) / this.reactions.length) : null;
    hudStore.set({
      modeLabel: m.name,
      round: this.mode === "circuit" ? Math.min(this.station + 1, this.rounds) : this.round,
      rounds: this.mode === "free" ? 0 : this.rounds,
      timeLeft: this.mode === "free" ? this.elapsed : Math.max(0, this.phaseT),
      phase: this.phase,
      countdown: this.phase === "countdown" ? Math.max(0, Math.ceil(this.phaseT - 0.6)) : 0,
      objective,
      objectiveText: objText,
      objectiveProgress: objProg,
      prompt,
      score: Math.round(this.score),
      rating: r.letter,
      ratingPct: Math.round(r.pct),
      sessionProgress: total ? Math.min(1, this.elapsed / total) : 0,
      combo: this.combo,
      hitCombo: this.hitCombo,
      punchCount: this.punches.L + this.punches.R,
      accuracy: Math.round(this.accuracy()),
      coordination: Math.round(this.coordination()),
      reactionMs: rms,
      feedback: this.fb,
      oppEnergy: this.oppEnergy,
      playerEnergy: this.playerEnergy,
      hit: this.hitFlash,
      free: this.mode === "free",
      hold: this.holding,
    });
  }
}

export const session = new Session();
