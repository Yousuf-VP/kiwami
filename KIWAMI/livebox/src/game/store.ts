import { useSyncExternalStore } from "react";

/* ---------- tiny store ---------- */
export function createStore<T extends object>(init: T) {
  let state = init;
  const subs = new Set<() => void>();
  return {
    get: () => state,
    set(patch: Partial<T> | ((s: T) => Partial<T>)) {
      const p = typeof patch === "function" ? patch(state) : patch;
      state = { ...state, ...p };
      subs.forEach((f) => f());
    },
    subscribe(f: () => void) {
      subs.add(f);
      return () => subs.delete(f);
    },
  };
}
type Store<T extends object> = ReturnType<typeof createStore<T>>;
export function useStore<T extends object, R>(store: Store<T>, sel: (s: T) => R): R {
  return useSyncExternalStore(store.subscribe, () => sel(store.get()));
}

/* ---------- types ---------- */
export type Difficulty = "easy" | "normal" | "hard" | "impossible";
export type Graphics = "low" | "medium" | "high" | "auto";
export type ModeId = "play" | "free" | "circuit" | "reaction" | "coordination" | "endurance";
export type Screen = "menu" | "select" | "calibration" | "playing" | "paused" | "results" | "stats" | "settings";

export interface Settings {
  graphics: Graphics;
  adaptiveResolution: boolean;
  cameraId: string;
  mirror: boolean;
  showPiP: boolean;
  difficulty: Difficulty;
  sessionSec: number;
  restSec: number;
  rounds: number;
  camSens: number;
  moveSens: number;
  master: number;
  music: number;
  sfx: number;
  commentary: boolean;
  mute: boolean;
  reducedMotion: boolean;
  uiScale: number;
  highContrast: boolean;
  clearIndicators: boolean;
  impactEffects: boolean;
  experimentalOpponent: "auto" | "classic" | "boxer1" | "boxer2" | "boxer3" | "boxer4";
  playerName: string;
}

export const DEFAULT_SETTINGS: Settings = {
  graphics: "auto",
  adaptiveResolution: true,
  cameraId: "",
  mirror: true,
  showPiP: true,
  difficulty: "easy",
  sessionSec: 60,
  restSec: 20,
  rounds: 3,
  camSens: 1,
  moveSens: 1,
  master: 0.8,
  music: 0.5,
  sfx: 0.8,
  commentary: true,
  mute: false,
  reducedMotion: false,
  uiScale: 1,
  highContrast: false,
  clearIndicators: false,
  impactEffects: false,
  experimentalOpponent: "auto",
  playerName: "PLAYER ONE",
};

export interface ModeInfo {
  id: ModeId;
  name: string;
  category: "play" | "training" | "challenge";
  tag: string;
  desc: string;
  skills: string[];
}

export const MODES: ModeInfo[] = [
  {
    id: "play",
    name: "AI BOXING FITNESS",
    category: "play",
    tag: "VS AI",
    desc: "Step into the ring. The AI boxer telegraphs attacks you must slip, duck or lean away from, and drops its guard for openings you must punch.",
    skills: ["Punch", "Dodge", "Duck", "Timing"],
  },
  {
    id: "free",
    name: "FREE TRAINING",
    category: "training",
    tag: "OPEN",
    desc: "Unrestricted shadowboxing with live tracking data. No pressure, no score targets. Hit the boxer, move freely, stop whenever you like.",
    skills: ["Freestyle", "Tracking view"],
  },
  {
    id: "reaction",
    name: "REACTION TRAINING",
    category: "training",
    tag: "REFLEX",
    desc: "Directional prompts flash without warning. Cyan arrows mean punch with that hand. Orange arrows mean lean or duck. Your reaction time is measured.",
    skills: ["Reaction", "Dodge"],
  },
  {
    id: "coordination",
    name: "COORDINATION TRAINING",
    category: "training",
    tag: "L / R",
    desc: "Follow left/right hand patterns, alternate, double up, or hold one hand high while the other punches. Order and independence are scored.",
    skills: ["Independence", "Patterns"],
  },
  {
    id: "endurance",
    name: "ENDURANCE TRAINING",
    category: "training",
    tag: "STAMINA",
    desc: "A steady sequence of moderate rounds with rest periods. Configure rounds in Settings and stop at any time.",
    skills: ["Stamina", "Consistency"],
  },
  {
    id: "circuit",
    name: "FITNESS CIRCUIT",
    category: "challenge",
    tag: "INTERVALS",
    desc: "Timed stations: Jab Blitz, Slip & Dodge, Duck & Weave, Guard Hold, Power Finish. Work intervals, then recovery. Hit each station target.",
    skills: ["Intervals", "Full body"],
  },
];
export const modeById = (id: ModeId) => MODES.find((m) => m.id === id)!;

export interface SessionRecord {
  id: string;
  date: number;
  mode: ModeId;
  difficulty: Difficulty;
  score: number;
  durationSec: number;
  rounds: number;
  accuracy: number;
  coordination: number;
  reactionMs: number | null;
  reactionScore: number;
  objectivesDone: number;
  objectivesTotal: number;
  challengeDone: boolean;
  input: "camera" | "keyboard";
  timeline: number[]; // score progression samples (0..1 of session)
}

export interface ResultData {
  record: SessionRecord;
  personalBest: boolean;
  previousBest: number;
  cloudSave?: "pending" | "saved" | "sign-in-required" | "error";
}

export interface Prompt {
  id: number;
  label: string;
  sub: string;
  kind: "punch" | "dodge" | "pattern" | "hold";
  steps: string[]; // e.g. ["L","R"]
  stepIndex: number;
  progress: number; // time left fraction 1..0
  arrow?: "left" | "right" | "down" | "up";
}

export interface HudState {
  modeLabel: string;
  round: number;
  rounds: number;
  timeLeft: number;
  phase: "idle" | "countdown" | "work" | "rest" | "ended";
  countdown: number;
  objective: string;
  objectiveProgress: number;
  objectiveText: string;
  prompt: Prompt | null;
  score: number;
  rating: string;
  ratingPct: number;
  sessionProgress: number;
  combo: number;
  hitCombo: number;
  punchCount: number;
  accuracy: number;
  coordination: number;
  reactionMs: number | null;
  feedback: { text: string; kind: "good" | "great" | "bad" | "info"; id: number } | null;
  oppEnergy: number;
  playerEnergy: number;
  hit: number;
  free: boolean;
  hold: boolean;
}

export const EMPTY_HUD: HudState = {
  modeLabel: "",
  round: 1,
  rounds: 1,
  timeLeft: 0,
  phase: "idle",
  countdown: 0,
  objective: "",
  objectiveProgress: 0,
  objectiveText: "",
  prompt: null,
  score: 0,
  rating: "-",
  ratingPct: 0,
  sessionProgress: 0,
  combo: 0,
  hitCombo: 0,
  punchCount: 0,
  accuracy: 100,
  coordination: 0,
  reactionMs: null,
  feedback: null,
  oppEnergy: 1,
  playerEnergy: 1,
  hit: 0,
  free: false,
  hold: false,
};

/* ---------- stores ---------- */
function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function save(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* ignore */
  }
}

export const settingsStore = createStore<Settings>({ ...DEFAULT_SETTINGS, ...(() => { const saved = load<Partial<Settings>>("livebox.settings", {}); return saved.experimentalOpponent === "legacy" ? { ...saved, experimentalOpponent: "auto" as const } : saved; })() });
settingsStore.subscribe(() => save("livebox.settings", settingsStore.get()));
export const useSettings = <R,>(sel: (s: Settings) => R) => useStore(settingsStore, sel);

export const historyStore = createStore<{ list: SessionRecord[] }>({ list: load<SessionRecord[]>("livebox.history", []) });
export function addRecord(r: SessionRecord) {
  const list = [...historyStore.get().list, r].slice(-200);
  historyStore.set({ list });
  save("livebox.history", list);
}
export function clearHistory() {
  historyStore.set({ list: [] });
  save("livebox.history", []);
}

export interface AppState {
  screen: Screen;
  category: "play" | "training" | "challenge";
  mode: ModeId;
  settingsFrom: Screen;
  result: ResultData | null;
  fallbackKeyboard: boolean;
  calibrated: boolean;
  perf: { fps: number; scale: number; quality: string };
  gpuWarn: string;
  crowdBoost: number;
  calOnly: boolean;
}
export const appStore = createStore<AppState>({
  screen: "menu",
  category: "play",
  mode: "play",
  settingsFrom: "menu",
  result: null,
  fallbackKeyboard: false,
  calibrated: false,
  perf: { fps: 60, scale: 1, quality: "high" },
  gpuWarn: "",
  crowdBoost: 0,
  calOnly: false,
});
export const useApp = <R,>(sel: (s: AppState) => R) => useStore(appStore, sel);

export const hudStore = createStore<HudState>({ ...EMPTY_HUD });
export const useHud = <R,>(sel: (s: HudState) => R) => useStore(hudStore, sel);

export function go(screen: Screen) {
  appStore.set({ screen });
}

/* ---------- derived stats ---------- */
export function bestFor(mode: ModeId): number {
  return historyStore.get().list.filter((r) => r.mode === mode).reduce((m, r) => Math.max(m, r.score), 0);
}

export interface Challenge {
  id: string;
  title: string;
  desc: string;
  done: boolean;
  progress: number;
}
export function computeChallenges(list: SessionRecord[]): Challenge[] {
  const days = new Set(list.map((r) => new Date(r.date).toDateString())).size;
  const total = list.length;
  const bestAcc = list.reduce((m, r) => Math.max(m, r.accuracy), 0);
  const bestReact = list.filter((r) => r.reactionMs).reduce((m, r) => Math.min(m, r.reactionMs!), 99999);
  const mk = (id: string, title: string, desc: string, cur: number, target: number): Challenge => ({
    id, title, desc, done: cur >= target, progress: Math.min(1, cur / target),
  });
  return [
    mk("first", "First Bell", "Complete your first session", total, 1),
    mk("five", "Regular", "Complete 5 sessions", total, 5),
    mk("days", "Consistency", "Train on 3 different days", days, 3),
    mk("circuit", "Circuit Finisher", "Complete a Fitness Circuit", list.filter((r) => r.mode === "circuit").length, 1),
    mk("acc", "Sharp", "Reach 80% accuracy in a session", bestAcc, 80),
    mk("react", "Quick Reflexes", "Average reaction under 900 ms", bestReact < 99999 ? 900 / Math.max(bestReact, 1) * 1 : 0, 1),
    mk("score", "Five Thousand", "Score 5,000 points in one session", list.reduce((m, r) => Math.max(m, r.score), 0), 5000),
    mk("all", "Well Rounded", "Play 4 different modes", new Set(list.map((r) => r.mode)).size, 4),
  ];
}
