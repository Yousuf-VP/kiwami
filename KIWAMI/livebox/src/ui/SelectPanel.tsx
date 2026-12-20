import { useState } from "react";
import { appStore, bestFor, go, MODES, modeById, settingsStore, useApp, useSettings, type Difficulty, type ModeId } from "../game/store";
import { openSettings, startMode } from "../game/flow";
import { Btn, NavGroup, Toggle, cx } from "./common";
import { audio } from "../game/audio";

const OPPONENTS: Record<Difficulty, string> = {
  easy: "Adrian Cross", normal: "Marcus Vale", hard: "Luca Reyes", impossible: "Victor Kane",
};

const DIFF: { v: Difficulty; l: string; sub: string; detail: string }[] = [
  { v: "easy", l: "Easy", sub: "Slower opponent", detail: "Slower opponent animation, long recovery, widest reaction windows, single-move prompts with clear hints." },
  { v: "normal", l: "Normal", sub: "Balanced", detail: "Balanced pace, moderate reaction windows, mixed combos and dodges." },
  { v: "hard", l: "Hard", sub: "Fast & varied", detail: "Fast decisions, short recovery, longer combos, hints hidden, more demanding left/right coordination." },
  { v: "impossible", l: "Impossible", sub: "Extreme speed", detail: "Extremely short reaction windows, rapid opponent attacks, minimal gaps, faster movement and longer combinations. Expect a serious challenge." },
];

export default function SelectPanel() {
  const [showImpactChoice, setShowImpactChoice] = useState(false);
  const category = useApp((s) => s.category);
  const mode = useApp((s) => s.mode);
  const kb = useApp((s) => s.fallbackKeyboard);
  const diff = useSettings((s) => s.difficulty);
  const set = useSettings((s) => s);
  const modes = MODES.filter((m) => m.category === category);
  const m = modeById(mode);
  const title = category === "play" ? "PLAY" : category === "training" ? "TRAINING" : "FITNESS CHALLENGES";
  const rounds = mode === "play" || mode === "endurance" ? set.rounds : mode === "circuit" ? 5 : mode === "free" ? 0 : 1;
  const roundLen = mode === "circuit" ? Math.max(20, Math.min(45, Math.round(set.sessionSec * 0.5))) : set.sessionSec;
  const best = bestFor(mode);
  const mobile = typeof navigator !== "undefined" && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);

  return (
    <div className="absolute inset-0 flex vignette-menu">
      <div className="anim-in flex h-full w-full max-w-[620px] flex-col gap-4 overflow-y-auto p-4 sm:p-8">
        <div>
          <button onClick={() => { audio.back(); go("menu"); }} className="font-display text-sm font-bold uppercase tracking-[0.3em] text-slate-400 hover:text-cyan-300">◀ Back (Esc)</button>
          <h2 className="font-display text-5xl font-extrabold italic text-white">{title}</h2>
        </div>

        {modes.length > 1 && (
          <NavGroup className="grid gap-2">
            {modes.map((x) => (
              <Btn key={x.id} active={x.id === mode} onClick={() => appStore.set({ mode: x.id as ModeId })} sub={x.skills.join(" · ")}>
                <span className="flex items-center justify-between gap-2">{x.name}<span className="font-body text-[10px] tracking-widest text-cyan-300">{x.tag}</span></span>
              </Btn>
            ))}
          </NavGroup>
        )}

        <div className="panel border border-white/10 bg-[#050912]/80 p-4">
          <div className="font-display text-2xl font-bold uppercase text-cyan-300">{m.name}</div>
          <p className="mt-1 text-sm leading-relaxed text-slate-300">{m.desc}</p>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
            <div className="bg-white/5 py-2"><div className="font-display text-2xl font-bold text-white">{rounds || "∞"}</div><div className="text-slate-400">{mode === "circuit" ? "STATIONS" : "ROUNDS"}</div></div>
            <div className="bg-white/5 py-2"><div className="font-display text-2xl font-bold text-white">{rounds ? roundLen + "s" : "OPEN"}</div><div className="text-slate-400">{mode === "circuit" ? "WORK" : "PER ROUND"}</div></div>
            <div className="bg-white/5 py-2"><div className="font-display text-2xl font-bold text-white">{best ? best.toLocaleString() : "—"}</div><div className="text-slate-400">PERSONAL BEST</div></div>
          </div>
          {rounds > 1 && <p className="mt-2 text-[11px] text-slate-400">Rest between rounds: {Math.round(set.restSec * (diff === "easy" ? 1.3 : diff === "impossible" ? 0.45 : diff === "hard" ? 0.7 : 1))}s. Change round count and timings in Settings → Gameplay.</p>}
        </div>

        <div>
          <div className="mb-2 font-display text-sm font-bold uppercase tracking-[0.3em] text-slate-400">Difficulty</div>
          <NavGroup horizontal className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {DIFF.map((d) => (
              <button
                key={d.v}
                onMouseEnter={() => audio.hover()}
                onClick={() => { audio.click(); settingsStore.set({ difficulty: d.v }); }}
                aria-pressed={diff === d.v}
                className={cx("slant-both border px-3 py-3 text-center font-display text-2xl font-bold uppercase transition-all hover:-translate-y-0.5", diff === d.v ? "border-cyan-200 bg-cyan-400 text-[#03111a] shadow-[0_0_20px_rgba(34,211,238,0.4)]" : "border-white/15 bg-white/5 text-white hover:bg-white/15")}
              >
                {d.l}<span className="block font-body text-[10px] font-medium normal-case opacity-80">{d.sub}</span>
              </button>
            ))}
          </NavGroup>
          <p className="mt-2 text-xs text-slate-400">{DIFF.find((d) => d.v === diff)!.detail}</p>
          <div className="mt-3 border border-cyan-300/20 bg-cyan-300/5 px-3 py-2 text-xs uppercase tracking-[0.18em] text-cyan-200">Opponent selected · {OPPONENTS[diff]}</div>
        </div>

        <Toggle value={kb} onChange={(v) => appStore.set({ fallbackKeyboard: v })} label="No camera? Keyboard fallback" desc="Test-input mode: F/J punch, A/D lean, S duck, Space guard. Clearly marked as keyboard input in your results." />
        {mobile && <p className="border border-amber-400/40 bg-amber-950/40 p-3 text-xs text-amber-200">Mobile note: webcam body tracking depends on your device's camera and GPU. For best results prop the phone 1.5–2 m away in landscape. If tracking stutters, set Graphics to Low in Settings.</p>}

        <div className="mt-auto flex flex-col gap-2 pb-2">
          <Btn big variant="primary" onClick={() => setShowImpactChoice(true)} sub={kb ? "Starts immediately with keyboard controls" : "Next: camera setup & calibration"}>Enter the ring</Btn>
          <Btn variant="ghost" onClick={() => openSettings("select")}>Settings</Btn>
        </div>
      </div>
      {showImpactChoice && (
        <div className="absolute inset-0 z-50 grid place-items-center bg-[#02050b]/85 p-4 backdrop-blur-md" role="dialog" aria-modal="true" aria-labelledby="impact-choice-title">
          <div className="panel w-full max-w-md border border-white/15 bg-[#08111f] p-5 shadow-2xl sm:p-7">
            <div className="font-display text-xs font-bold uppercase tracking-[0.32em] text-cyan-300">Match visual settings</div>
            <h3 id="impact-choice-title" className="mt-2 font-display text-3xl font-extrabold uppercase text-white">Impact effects?</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">Choose whether bruising and swelling appear on your opponent. Strong punches can also cause cuts, blood drips, and marks on the ring canvas. You can change this choice the next time you enter the ring.</p>
            <div className="mt-5 grid gap-2">
              <Btn big variant="primary" onClick={() => { settingsStore.set({ impactEffects: true }); setShowImpactChoice(false); startMode(mode); }}>YES · Injuries and blood</Btn>
              <Btn big variant="ghost" onClick={() => { settingsStore.set({ impactEffects: false }); setShowImpactChoice(false); startMode(mode); }}>NO · Clean visuals</Btn>
              <button onClick={() => setShowImpactChoice(false)} className="py-2 text-xs font-bold uppercase tracking-widest text-slate-500 hover:text-white">Go back</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
