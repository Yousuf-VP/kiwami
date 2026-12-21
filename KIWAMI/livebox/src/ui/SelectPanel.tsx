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
    <div className={cx("absolute inset-0 overflow-hidden", cinematic ? "livebox-select" : "flex vignette-menu")}>
      {cinematic && <div className="livebox-select-grid" aria-hidden="true" />}
      <div className={cx("relative z-10 flex h-full min-h-0 flex-col", cinematic ? "w-full px-4 pb-4 pt-3 sm:px-8 sm:pb-6 lg:px-12" : "h-full w-full max-w-[620px] gap-4 overflow-y-auto p-4 sm:p-8")}>
        <header className="flex shrink-0 items-center justify-between">
          <button onClick={() => { audio.back(); go("menu"); }} className="font-display text-sm font-bold uppercase tracking-[0.3em] text-slate-400 transition hover:text-cyan-300">← Back</button>
          <div className="font-display text-xs font-bold uppercase tracking-[0.35em] text-cyan-200/80">KIWAMI · LIVEBOX</div>
        </header>

        {cinematic ? (
          <div className="relative flex min-h-0 flex-1 items-center">
            <section className="relative z-20 flex h-full w-full max-w-[520px] flex-col justify-center py-5 sm:py-8">
              <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.35em] text-red-400"><span className="h-2 w-2 animate-pulse rounded-full bg-red-500" /> Choose your opponent</div>
              <div key={fighter.v} className="livebox-fighter-copy">
                <div className="font-display text-xs font-bold uppercase tracking-[0.4em] text-cyan-300">{fighter.alias} · 0{index + 1} / 04</div>
                <h1 className="mt-2 font-display text-6xl font-black uppercase italic leading-[0.88] text-white drop-shadow-[0_8px_30px_rgba(0,0,0,.55)] sm:text-7xl lg:text-8xl">{fighter.name.split(" ")[0]}<br/><span className="text-white/75">{fighter.name.split(" ")[1]}</span></h1>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <span className="border border-cyan-300/40 bg-cyan-300/10 px-3 py-1 font-display text-lg font-bold uppercase tracking-widest text-cyan-200">{fighter.l}</span>
                  <span className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">{fighter.style}</span>
                </div>
                <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-300 sm:text-base">{fighter.detail}</p>
              </div>

              <div key={fighter.v + "-stats"} className="livebox-stats mt-6 grid max-w-[390px] grid-cols-3 gap-4 border-y border-white/15 bg-[#050912]/45 px-4 py-4 backdrop-blur-md">
                <Meter label="Pace" value={fighter.pace} />
                <Meter label="Pressure" value={fighter.pressure} />
                <Meter label="Defence" value={fighter.defence} />
              </div>

              <div className="mt-5 flex max-w-[390px] items-center gap-3">
                <button aria-label="Previous opponent" onClick={() => choose(index - 1)} className="livebox-arrow group"><span>‹</span></button>
                <div className="flex flex-1 items-center justify-center gap-2">
                  {DIFF.map((d, i) => <button key={d.v} aria-label={"Select " + d.l} aria-pressed={i === index} onClick={() => choose(i)} className={cx("h-1.5 flex-1 transition-all", i === index ? "bg-cyan-300 shadow-[0_0_12px_#22d3ee]" : "bg-white/20 hover:bg-white/50")} />)}
                </div>
                <button aria-label="Next opponent" onClick={() => choose(index + 1)} className="livebox-arrow group"><span>›</span></button>
              </div>

              <div className="mt-5 flex max-w-[390px] flex-col gap-2 sm:flex-row">
                <Btn big variant="primary" onClick={() => setShowImpactChoice(true)} sub={kb ? "Keyboard controls enabled" : "Next: camera setup & calibration"}>ENTER THE RING</Btn>
                <Btn variant="ghost" onClick={() => openSettings("select")}>Settings</Btn>
              </div>
              <div className="mt-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">Use ← → to browse fighters</div>
            </section>
            <div className="pointer-events-none absolute inset-y-0 right-[-8vw] hidden w-[68%] lg:block">
              <div className="absolute inset-0 bg-gradient-to-r from-[#03060d] via-transparent to-transparent" />
              <div className="absolute bottom-[8%] right-[12%] h-[72%] w-[58%] border-r border-t border-cyan-200/10" />
              <div className="absolute bottom-[6%] right-[8%] font-display text-[clamp(5rem,15vw,15rem)] font-black italic leading-none text-white/[0.035]">LIVE</div>
              <div className="absolute right-[10%] top-[14%] text-right font-display text-xs font-bold uppercase tracking-[0.4em] text-white/35">LIVEBOX ARENA<br/>FIGHTER INTRODUCTION</div>
            </div>
            <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-24 bg-gradient-to-t from-[#03060d] to-transparent" />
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
