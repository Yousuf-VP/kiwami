import { useEffect, useState } from "react";
import { appStore, bestFor, computeChallenges, historyStore, settingsStore, useApp, useSettings, useStore } from "../game/store";
import { trackStore } from "../game/tracking";
import { openSettings } from "../game/flow";
import { Btn, Dot, Logo, NavGroup, cx } from "./common";
import GloveStudio from "./GloveStudio";

const NEWS = [
  ["TONIGHT · LIVE", "LIVEBOX WORLD SERIES OF FITNESS"],
  ["MAIN EVENT", "YOU VS THE AI CHAMPION"],
  ["TRAINING CARD", "6 MODES · 3 DIFFICULTY LEVELS"],
  ["TRACKING TIP", "STAND 1.5–2 M BACK · SHOW HEAD AND SHOULDERS"],
  ["ARENA NOTE", "WEBCAM VIDEO NEVER LEAVES YOUR DEVICE"],
];

export function StatusBar({ compact }: { compact?: boolean }) {
  const tr = useStore(trackStore, (s) => s);
  const perf = useApp((s) => s.perf);
  const name = useSettings((s) => s.playerName);
  const list = useStore(historyStore, (s) => s.list);
  const level = Math.floor(list.length / 3) + 1;
  const best = list.reduce((m, r) => Math.max(m, r.score), 0);
  const camTxt = { off: "OFF · STARTS WHEN YOU PLAY", requesting: "REQUESTING…", live: "LIVE", denied: "PERMISSION DENIED", notfound: "NOT FOUND", error: "ERROR" }[tr.camera];
  const trTxt = tr.models === "idle" ? "STANDBY" : tr.models === "loading" ? "LOADING MODELS…" : tr.models === "ready" ? `READY · ${tr.delegate}` : "ERROR";
  const fpsOk = perf.fps >= 50;
  return (
    <div className={cx("grid gap-x-6 gap-y-1 border-t border-white/10 bg-[#03060d]/85 px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-300 backdrop-blur-sm", compact ? "grid-cols-2" : "grid-cols-2 lg:grid-cols-4")}>
      <div className="flex items-center gap-2"><Dot on={tr.camera === "live"} warn={tr.camera === "off"} /> <span className="text-slate-500">CAMERA</span> {camTxt}</div>
      <div className="flex items-center gap-2"><Dot on={tr.models === "ready"} warn={tr.models !== "error"} /> <span className="text-slate-500">TRACKING</span> {trTxt}</div>
      <div className="flex items-center gap-2"><Dot on={fpsOk} warn /> <span className="text-slate-500">PERF</span> {perf.fps} FPS · {perf.quality} · ×{perf.scale}</div>
      <div className="flex items-center gap-2 truncate"><span className="grid h-5 w-5 place-items-center rounded-sm bg-cyan-400 text-[10px] font-extrabold text-black">{level}</span> <span className="truncate text-white">{name}</span> <span className="text-slate-500">BEST</span> {best.toLocaleString()}</div>
    </div>
  );
}

export default function Menu() {
  const list = useStore(historyStore, (s) => s.list);
  const gpuWarn = useApp((s) => s.gpuWarn);
  const [n, setN] = useState(0);
  const [showGloveStudio, setShowGloveStudio] = useState(false);
  useEffect(() => {
    const id = setInterval(() => setN((x) => (x + 1) % NEWS.length), 4200);
    return () => clearInterval(id);
  }, []);
  const week = list.filter((r) => Date.now() - r.date < 7 * 864e5);
  const days = new Set(list.map((r) => new Date(r.date).toDateString()));
  let streak = 0;
  for (let i = 0; i < 60; i++) {
    const d = new Date(Date.now() - i * 864e5).toDateString();
    if (days.has(d)) streak++;
    else if (i > 0) break;
  }
  const last = list[list.length - 1];
  const next = computeChallenges(list).find((c) => !c.done);
  const go = (category: "play" | "training" | "challenge", mode: "play" | "free" | "circuit") => appStore.set({ category, mode, screen: "select" });
  void settingsStore;
  void bestFor;

  return (
    <div className="absolute inset-0 flex flex-col vignette-menu livebox-main-menu-vignette livebox-pro-menu">
      <button type="button" className="livebox-menu-settings" aria-label="Open settings" title="Settings" onClick={() => openSettings("menu")}>
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-1.7 1.7-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1.03 1.56V20h-2.4v-.2a1.7 1.7 0 0 0-1.03-1.56 1.7 1.7 0 0 0-1.88.34l-.06.06-1.7-1.7.06-.06A1.7 1.7 0 0 0 8.4 15a1.7 1.7 0 0 0-1.56-1.03H6v-2.4h.84A1.7 1.7 0 0 0 8.4 10a1.7 1.7 0 0 0-.34-1.88L8 8.06l1.7-1.7.06.06a1.7 1.7 0 0 0 1.88.34A1.7 1.7 0 0 0 12.67 5.2V5h2.4v.2a1.7 1.7 0 0 0 1.03 1.56 1.7 1.7 0 0 0 1.88-.34l.06-.06 1.7 1.7-.06.06A1.7 1.7 0 0 0 19.34 10a1.7 1.7 0 0 0 1.56 1.03h.1v2.4h-.1A1.7 1.7 0 0 0 19.4 15Z" /></svg>
      </button>
      <div className="livebox-menu-layout flex min-h-0 flex-1 flex-col justify-end gap-4 p-4 sm:justify-center sm:p-8 lg:flex-row lg:items-center lg:justify-between lg:p-12">
        {/* LEFT */}
        <div className="livebox-menu-primary anim-in flex flex-col justify-end gap-5 sm:justify-center lg:w-[440px]">
          <div className="livebox-menu-brand"><div className="livebox-menu-overline"><span /> KIWAMI STUDIOS <span className="livebox-menu-overline-line" /> PLAYER ONE</div><Logo /><h1 className="livebox-menu-headline">OWN THE <span>ROUND.</span></h1><p className="livebox-menu-intro">A motion-powered boxing experience. Read the opponent. Move with intent. Make every round count.</p></div>
          <NavGroup className="livebox-menu-nav flex w-full max-w-[420px] flex-col gap-2.5">
            <Btn big variant="primary" autoFocus onClick={() => go("play", "play")} sub="Face the AI boxer in a live fitness bout">PLAY</Btn>
            <Btn onClick={() => go("training", "free")} sub="Free · Reaction · Coordination · Endurance">Training</Btn>
            <Btn onClick={() => go("challenge", "circuit")} sub="Timed interval circuit">Fitness Challenges</Btn>
            <div className="grid grid-cols-2 gap-2.5">
              <Btn onClick={() => appStore.set({ screen: "stats", settingsFrom: "menu" })}>Statistics</Btn>
              <Btn onClick={() => openSettings("menu")}>Settings</Btn>
            </div>
            <Btn onClick={() => setShowGloveStudio(true)} sub="Preview all 8 3D glove designs">Glove Preview</Btn>
          </NavGroup>
          {gpuWarn && <p className="max-w-[420px] border border-red-500/50 bg-red-950/70 p-3 text-sm text-red-200">{gpuWarn}</p>}
        </div>

        {/* RIGHT */}
        <div className="livebox-menu-aside hidden flex-col items-end justify-center gap-3 lg:flex">
          <div className="livebox-menu-feature anim-up w-[340px] border-r-4 border-white/70 bg-[#03060d]/70 p-4 text-right backdrop-blur-[2px]">
            <div key={n} className="anim-up">
              <div className="flex items-center justify-end gap-2 font-display text-sm font-bold uppercase tracking-[0.3em] text-red-400"><span className="blink inline-block h-2 w-2 rounded-full bg-red-500" />{NEWS[n][0]}</div>
              <div className="mt-1 font-display text-2xl font-bold uppercase leading-tight text-white">{NEWS[n][1]}</div>
            </div>
          </div>
          <div className="livebox-menu-training anim-up w-[340px] border border-white/10 bg-[#03060d]/75 p-4 backdrop-blur-[2px]">
            <div className="mb-2 font-display text-sm font-bold uppercase tracking-[0.3em] text-cyan-300">Current training status</div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <Stat v={week.length} l="Sessions · 7d" />
              <Stat v={streak} l="Day streak" />
              <Stat v={Math.round(week.reduce((a, r) => a + r.durationSec, 0) / 60)} l="Minutes · 7d" />
            </div>
            <div className="mt-3 border-t border-white/10 pt-2 text-xs text-slate-300">
              {last ? (
                <>Last: <b className="text-white">{last.mode.toUpperCase()}</b> · {last.score.toLocaleString()} pts · {last.accuracy}% accuracy</>
              ) : (
                <>No sessions yet. Step into the ring and set your first record.</>
              )}
            </div>
            {next && (
              <div className="mt-2 text-xs text-slate-300">
                Next challenge: <b className="text-amber-300">{next.title}</b> — {next.desc}
                <div className="mt-1 h-1.5 bg-white/10"><div className="h-full bg-amber-400" style={{ width: `${next.progress * 100}%` }} /></div>
              </div>
            )}
          </div>
        </div>
      </div>
      {/* ticker */}
      <div className="livebox-menu-ticker overflow-hidden border-y border-white/20 bg-black/80 py-2 font-display text-xs font-bold uppercase tracking-[0.3em] text-white">
        <div className="ticker flex w-max whitespace-nowrap">
          {[0, 1].map((k) => (
            <span key={k} className="px-6">
              ● LIVEBOX WORLD SERIES &nbsp;&nbsp; ● SHADOWBOX · DODGE · REACT &nbsp;&nbsp; ● YOUR WEBCAM IS THE CONTROLLER &nbsp;&nbsp; ● NO CALORIE OR HEART-RATE CLAIMS — ONLY REAL TRACKED MOVEMENT &nbsp;&nbsp; ● AI CHAMPION SEEKS CHALLENGER &nbsp;&nbsp; ● LIVEBOX WORLD SERIES &nbsp;&nbsp; ● SHADOWBOX · DODGE · REACT &nbsp;&nbsp; ● YOUR WEBCAM IS THE CONTROLLER &nbsp;&nbsp;
            </span>
          ))}
        </div>
      </div>
      <StatusBar />
      {showGloveStudio && <GloveStudio onClose={() => setShowGloveStudio(false)} />}
    </div>
  );
}

function Stat({ v, l }: { v: number; l: string }) {
  return (
    <div className="bg-white/5 py-2">
      <div className="font-display text-3xl font-extrabold leading-none text-white">{v}</div>
      <div className="mt-0.5 text-[9px] font-semibold uppercase tracking-wider text-slate-400">{l}</div>
    </div>
  );
}
