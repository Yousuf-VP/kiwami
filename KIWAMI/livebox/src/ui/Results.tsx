import { appStore, go, modeById, useApp } from "../game/store";
import { exitToMenu, playAgain } from "../game/flow";
import { Btn, NavGroup, fmtTime, useCount } from "./common";
import { LineChart, Ring } from "./charts";
import KiwamiNetwork from "./KiwamiNetwork";
import { submitLiveboxScore } from "../game/kiwami-supabase";

export default function Results() {
  const res = useApp((s) => s.result);
  const score = useCount(res?.record.score ?? 0, 1600, !!res);
  if (!res) return null;
  const r = res.record;
  const m = modeById(r.mode);
  const saveCloudScore = async () => {
    if (!res) return;
    appStore.set({ result: { ...res, cloudSave: "pending" } });
    try {
      const saved = await submitLiveboxScore({ score: r.score, mode: r.mode, difficulty: r.difficulty, durationSec: r.durationSec, rounds: r.rounds, accuracy: r.accuracy, coordination: r.coordination, reactionMs: r.reactionMs, input: r.input, challengeDone: r.challengeDone });
      const current = appStore.get().result;
      if (current?.record.id === r.id) appStore.set({ result: { ...current, cloudSave: saved.saved ? "saved" : "sign-in-required" } });
    } catch (error) {
      console.warn("[LIVEBOX] Manual KIWAMI score save failed:", error);
      const current = appStore.get().result;
      if (current?.record.id === r.id) appStore.set({ result: { ...current, cloudSave: "error" } });
    }
  };
  const done = r.objectivesTotal ? Math.round((r.objectivesDone / r.objectivesTotal) * 100) : r.mode === "free" ? 100 : 0;
  const target = r.mode === "circuit" ? 80 : 70;
  const tiles: [string, string][] = [
    ["Duration", fmtTime(r.durationSec)],
    ["Rounds completed", r.mode === "free" ? "OPEN" : String(r.rounds)],
    ["Reaction", r.reactionMs ? `${r.reactionMs} ms` : "—"],
    ["Objectives", r.mode === "free" ? "—" : `${r.objectivesDone}/${r.objectivesTotal}`],
  ];
  return (
    <div className="livebox-screen-fit livebox-results-screen absolute inset-0 flex bg-gradient-to-r from-[#03060d]/95 via-[#03060d]/70 to-transparent">
      <div className="livebox-screen-content livebox-results-content anim-in flex w-full max-w-[600px] flex-col gap-4 p-4 sm:p-8">
        <div>
          <div className="font-display text-sm font-bold uppercase tracking-[0.4em] text-cyan-300">Session complete</div>
          <h2 className="font-display text-5xl font-extrabold italic leading-none">{m.name}</h2>
          <div className="mt-1 text-xs uppercase tracking-widest text-slate-400">{r.difficulty} · {r.input === "keyboard" ? "keyboard fallback input" : "webcam tracked"}</div>
        </div>

        <div className="relative border border-white/10 bg-[#050912]/85 p-5">
          <div className="text-xs font-bold uppercase tracking-[0.3em] text-slate-400">Final score</div>
          <div className="font-display text-8xl font-extrabold leading-none tabular-nums text-white drop-shadow-[0_0_30px_rgba(34,211,238,0.5)]">{score.toLocaleString()}</div>
          {res.personalBest ? (
            <div className="pulse-glow mt-2 inline-block bg-amber-400 px-3 py-1 font-display text-lg font-extrabold uppercase tracking-widest text-black">★ New personal best{res.previousBest ? ` (prev ${res.previousBest.toLocaleString()})` : ""}</div>
          ) : (
            <div className="mt-2 text-xs uppercase tracking-widest text-slate-400">Personal best · {Math.max(res.previousBest, r.score).toLocaleString()}</div>
          )}
        </div>

        <div className="border border-cyan-300/20 bg-[#050912]/85 p-3">
          <div className="font-display text-xs font-bold uppercase tracking-[0.25em] text-cyan-300">KIWAMI CLOUD RANKING</div>
          {res.cloudSave === "saved" ? <p className="mt-1 text-xs text-emerald-300">✓ Score saved to your KIWAMI ID and LIVEBOX rankings.</p>
            : res.cloudSave === "pending" ? <p className="mt-1 text-xs text-slate-300">Saving this session to Supabase…</p>
            : res.cloudSave === "error" ? <p className="mt-1 text-xs text-amber-200">Cloud save failed. Check your connection and try again.</p>
            : <p className="mt-1 text-xs text-slate-300">Sign in with your KIWAMI ID to save this result to global rankings.</p>}
          {res.cloudSave !== "saved" && <div className="mt-3 flex flex-wrap items-center gap-2"><KiwamiNetwork />{res.cloudSave !== "pending" && <Btn onClick={saveCloudScore} disabled={res.cloudSave === "pending"}>Save this score</Btn>}</div>}
        </div>

        <div className="grid grid-cols-3 gap-2 border border-white/10 bg-[#050912]/85 p-4">
          <Ring value={r.accuracy} label="Accuracy" />
          <Ring value={r.coordination} label="Coordination" color="#fb923c" />
          <Ring value={r.reactionScore} label="Reaction" color="#a3e635" />
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {tiles.map(([l, v]) => (
            <div key={l} className="border border-white/10 bg-[#050912]/85 p-3">
              <div className="font-display text-2xl font-bold text-white">{v}</div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400">{l}</div>
            </div>
          ))}
        </div>

        <div className="border border-white/10 bg-[#050912]/85 p-3">
          <div className="mb-1 flex justify-between text-xs font-bold uppercase tracking-widest text-slate-400"><span>Score progression</span><span className={r.challengeDone ? "text-emerald-300" : "text-slate-400"}>{r.mode === "free" ? "Open practice" : r.challengeDone ? `✓ Challenge complete (${done}% ≥ ${target}%)` : `Challenge target ${target}% · reached ${done}%`}</span></div>
          <LineChart data={r.timeline} height={120} />
        </div>
        <p className="text-[10px] text-slate-500">Scores reflect tracked movement only. LIVEBOX does not measure heart rate or calories.</p>

        <NavGroup className="mt-auto flex flex-col gap-2 pb-2">
          <Btn big variant="primary" autoFocus onClick={playAgain}>Play again</Btn>
          <div className="grid grid-cols-2 gap-2">
            <Btn onClick={exitToMenu}>Return to menu</Btn>
            <Btn onClick={() => { appStore.set({ settingsFrom: "results" }); go("stats"); }}>View statistics</Btn>
          </div>
        </NavGroup>
      </div>
    </div>
  );
}
