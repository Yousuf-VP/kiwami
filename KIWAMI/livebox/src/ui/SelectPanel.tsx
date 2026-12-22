import { useEffect, useState } from "react";
import { appStore, bestFor, go, MODES, modeById, settingsStore, useApp, useSettings, type Difficulty, type ModeId } from "../game/store";
import { openSettings, startMode } from "../game/flow";
import { Btn, NavGroup, Toggle, cx } from "./common";
import { audio } from "../game/audio";

const DIFF: { v: Difficulty; l: string; sub: string; detail: string; name: string; alias: string; style: string; pace: number; pressure: number; defence: number; accent: string }[] = [
  { v: "easy", l: "Easy", sub: "Entry level", detail: "A measured pace with clear openings and generous recovery windows.", name: "Adrian Cross", alias: "THE CONTENDER", style: "Measured · Technical", pace: 38, pressure: 32, defence: 35, accent: "cyan" },
  { v: "normal", l: "Normal", sub: "Balanced", detail: "A balanced opponent with mixed combinations, movement and defence.", name: "Marcus Vale", alias: "THE TECHNICIAN", style: "Adaptive · Balanced", pace: 58, pressure: 56, defence: 60, accent: "blue" },
  { v: "hard", l: "Hard", sub: "Advanced", detail: "A faster opponent with shorter recovery windows and more varied movement.", name: "Luca Reyes", alias: "THE PRESSURE", style: "Fast · Relentless", pace: 78, pressure: 82, defence: 74, accent: "orange" },
  { v: "impossible", l: "Impossible", sub: "Elite", detail: "The most demanding opponent, with rapid decisions and minimal recovery gaps.", name: "Victor Kane", alias: "THE FINAL TEST", style: "Elite · High pressure", pace: 96, pressure: 98, defence: 92, accent: "red" },
];

function Meter({ label, value }: { label: string; value: number }) {
  return <div className="min-w-0">
    <div className="mb-1 flex justify-between text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400"><span>{label}</span><span className="text-white">{value}</span></div>
    <div className="h-1.5 overflow-hidden bg-white/10"><div className="h-full bg-gradient-to-r from-cyan-400 to-white transition-[width] duration-700" style={{ width: value + "%" }} /></div>
  </div>;
}

export default function SelectPanel() {
  const [showImpactChoice, setShowImpactChoice] = useState(false);
  const category = useApp((s) => s.category);
  const mode = useApp((s) => s.mode);
  const kb = useApp((s) => s.fallbackKeyboard);
  const diff = useSettings((s) => s.difficulty);
  const set = useSettings((s) => s);
  const modes = MODES.filter((m) => m.category === category);
  const m = modeById(mode);
  const rounds = mode === "play" || mode === "endurance" ? set.rounds : mode === "circuit" ? 5 : mode === "free" ? 0 : 1;
  const roundLen = mode === "circuit" ? Math.max(20, Math.min(45, Math.round(set.sessionSec * 0.5))) : set.sessionSec;
  const best = bestFor(mode);
  const mobile = typeof navigator !== "undefined" && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  const fighter = DIFF.find((d) => d.v === diff)!;
  const index = DIFF.findIndex((d) => d.v === diff);
  const choose = (next: number) => {
    const item = DIFF[(next + DIFF.length) % DIFF.length];
    audio.click();
    settingsStore.set({ difficulty: item.v });
  };
  const cinematic = category === "play";
  useEffect(() => {
    if (!cinematic) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") { event.preventDefault(); choose(DIFF.findIndex((d) => d.v === settingsStore.get().difficulty) - 1); }
      if (event.key === "ArrowRight") { event.preventDefault(); choose(DIFF.findIndex((d) => d.v === settingsStore.get().difficulty) + 1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cinematic]);

  return (
    <div className={cx("livebox-screen-fit livebox-select-screen absolute inset-0 overflow-hidden", cinematic ? "livebox-select" : "flex vignette-menu")}>
      {cinematic && <div className="livebox-select-grid" aria-hidden="true" />}
      <div className={cx("relative z-10 flex h-full min-h-0 flex-col", cinematic ? "w-full px-4 pb-4 pt-3 sm:px-8 sm:pb-6 lg:px-12" : "h-full w-full max-w-[620px] gap-4 overflow-y-auto p-4 sm:p-8")}>
        <header className={cx("relative z-30 flex shrink-0 items-center justify-between", cinematic ? "livebox-select-header" : "")}>
          <button onClick={() => { audio.back(); go("menu"); }} className="font-display text-sm font-bold uppercase tracking-[0.3em] text-white/45 transition hover:text-white">← Back</button>
          {!cinematic && <div className="font-display text-xs font-bold uppercase tracking-[0.35em] text-cyan-200/80">KIWAMI · LIVEBOX</div>}
        </header>

        {cinematic ? (
          <div className="livebox-difficulty-layout relative flex min-h-0 flex-1 items-center">
            <section className="livebox-fighter-info absolute left-[9%] top-1/2 z-20 flex -translate-y-1/2 flex-col">
              <div className="mb-5 text-[11px] font-bold uppercase tracking-[0.42em] text-white/45">KIWAMI · LIVEBOX</div>
              <div key={fighter.v} className="livebox-fighter-copy">
                <div className="mb-4 text-sm font-bold uppercase tracking-[0.38em] text-white/55">{fighter.l} · OPPONENT 0{index + 1}</div>
                <h1 className="font-display text-[clamp(3.8rem,8vw,8.5rem)] font-black uppercase leading-[0.78] tracking-tight text-white">
                  {fighter.name.split(" ")[0]}<br />{fighter.name.split(" ")[1]}
                </h1>
                <div className="mt-6 text-sm font-bold uppercase tracking-[0.3em] text-white/55">{fighter.alias}</div>
              </div>
            </section>
            <button aria-label="Previous opponent" onClick={() => choose(index - 1)} className="livebox-edge-arrow livebox-edge-arrow-left"><span>‹</span></button>
            <button aria-label="Next opponent" onClick={() => choose(index + 1)} className="livebox-edge-arrow livebox-edge-arrow-right"><span>›</span></button>
            <div className="livebox-select-actions absolute bottom-[5%] left-1/2 z-30 flex -translate-x-1/2 flex-col items-center gap-3">
              <Btn big variant="primary" onClick={() => setShowImpactChoice(true)} sub={kb ? "Keyboard controls enabled" : "Camera setup & calibration"}>FIGHT</Btn>
              <button onClick={() => openSettings("select")} className="text-[11px] font-bold uppercase tracking-[0.3em] text-white/50 transition hover:text-white">Settings</button>
            </div>
          </div>
        ) : (
          <>
            <h2 className="font-display text-5xl font-extrabold italic text-white">{category === "training" ? "TRAINING" : "FITNESS CHALLENGES"}</h2>
            {modes.length > 1 && <NavGroup className="grid gap-2">{modes.map((x) => <Btn key={x.id} active={x.id === mode} onClick={() => appStore.set({ mode: x.id as ModeId })} sub={x.skills.join(" · ")}>{x.name}</Btn>)}</NavGroup>}
            <div className="panel border border-white/10 bg-[#050912]/80 p-4">
              <div className="font-display text-2xl font-bold uppercase text-cyan-300">{m.name}</div><p className="mt-1 text-sm text-slate-300">{m.desc}</p>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="bg-white/5 py-2"><div className="font-display text-2xl font-bold text-white">{rounds || "∞"}</div><div className="text-slate-400">ROUNDS</div></div>
                <div className="bg-white/5 py-2"><div className="font-display text-2xl font-bold text-white">{rounds ? roundLen + "s" : "OPEN"}</div><div className="text-slate-400">PER ROUND</div></div>
                <div className="bg-white/5 py-2"><div className="font-display text-2xl font-bold text-white">{best ? best.toLocaleString() : "—"}</div><div className="text-slate-400">PERSONAL BEST</div></div>
              </div>
            </div>
            <div className="font-display text-sm font-bold uppercase tracking-[0.3em] text-slate-400">Difficulty</div>
            <NavGroup horizontal className="grid grid-cols-2 gap-2 sm:grid-cols-4">{DIFF.map((d) => <button key={d.v} onMouseEnter={() => audio.hover()} onClick={() => choose(DIFF.findIndex((x) => x.v === d.v))} aria-pressed={diff === d.v} className={cx("border px-3 py-3 text-center font-display text-xl font-bold uppercase", diff === d.v ? "border-cyan-200 bg-cyan-400 text-[#03111a]" : "border-white/15 bg-white/5 text-white")}>{d.l}</button>)}</NavGroup>
            <Toggle value={kb} onChange={(v) => appStore.set({ fallbackKeyboard: v })} label="No camera? Keyboard fallback" desc="F/J punch, A/D lean, S duck, Space guard." />
            {mobile && <p className="border border-amber-400/40 bg-amber-950/40 p-3 text-xs text-amber-200">For best tracking, use landscape and position the camera far enough back to show your upper body.</p>}
            <div className="mt-auto flex flex-col gap-2"><Btn big variant="primary" onClick={() => setShowImpactChoice(true)}>Start training</Btn><Btn variant="ghost" onClick={() => openSettings("select")}>Settings</Btn></div>
          </>
        )}
      </div>

      {showImpactChoice && <div className="absolute inset-0 z-50 grid place-items-center bg-[#02050b]/85 p-4 backdrop-blur-md" role="dialog" aria-modal="true" aria-labelledby="impact-choice-title">
        <div className="panel w-full max-w-md border border-white/15 bg-[#08111f] p-5 shadow-2xl sm:p-7">
          <div className="font-display text-xs font-bold uppercase tracking-[0.32em] text-cyan-300">Match visual settings</div>
          <h3 id="impact-choice-title" className="mt-2 font-display text-3xl font-extrabold uppercase text-white">Impact effects?</h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">Choose clean visual feedback or optional impact marks. You can change this choice next time.</p>
          <div className="mt-5 grid gap-2">
            <Btn big variant="primary" onClick={() => { settingsStore.set({ impactEffects: true }); setShowImpactChoice(false); startMode(mode); }}>YES · Impact marks</Btn>
            <Btn big variant="ghost" onClick={() => { settingsStore.set({ impactEffects: false }); setShowImpactChoice(false); startMode(mode); }}>NO · Clean visuals</Btn>
            <button onClick={() => setShowImpactChoice(false)} className="py-2 text-xs font-bold uppercase tracking-widest text-slate-500 hover:text-white">Go back</button>
          </div>
        </div>
      </div>}
    </div>
  );
}
