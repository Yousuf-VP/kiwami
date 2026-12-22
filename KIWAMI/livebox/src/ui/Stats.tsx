import { useState } from "react";
import { appStore, clearHistory, computeChallenges, go, historyStore, modeById, MODES, useStore } from "../game/store";
import { exitToMenu } from "../game/flow";
import { Btn, fmtTime } from "./common";
import { Bars, LineChart } from "./charts";
import { audio } from "../game/audio";

export default function Stats() {
  const list = useStore(historyStore, (s) => s.list);
  const [confirm, setConfirm] = useState(false);
  const from = appStore.get().settingsFrom;
  const total = list.reduce((a, r) => a + r.durationSec, 0);
  const best = list.reduce((m, r) => Math.max(m, r.score), 0);
  const avgAcc = list.length ? Math.round(list.reduce((a, r) => a + r.accuracy, 0) / list.length) : 0;
  const reacts = list.filter((r) => r.reactionMs);
  const avgReact = reacts.length ? Math.round(reacts.reduce((a, r) => a + r.reactionMs!, 0) / reacts.length) : 0;
  // last 7 days minutes
  const days: { l: string; min: number; n: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 864e5);
    const key = d.toDateString();
    const day = list.filter((r) => new Date(r.date).toDateString() === key);
    days.push({ l: d.toLocaleDateString(undefined, { weekday: "short" }).slice(0, 3), min: Math.round(day.reduce((a, r) => a + r.durationSec, 0) / 6) / 10, n: day.length });
  }
  const trainedDays = days.filter((d) => d.n > 0).length;
  const challenges = computeChallenges(list);
  const recent = [...list].reverse().slice(0, 12);
  const back = () => { audio.back(); if (from === "results") go("results"); else go("menu"); };

  return (
    <div className="livebox-screen-fit livebox-stats-screen absolute inset-0 bg-[#03060d]/88 backdrop-blur-[3px]">
      <div className="livebox-screen-content livebox-stats-content mx-auto max-w-6xl space-y-4 p-4 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <button onClick={back} className="font-display text-sm font-bold uppercase tracking-[0.3em] text-slate-400 hover:text-cyan-300">◀ Back</button>
            <h2 className="font-display text-5xl font-extrabold italic">STATISTICS</h2>
          </div>
          <div className="flex gap-2">
            {from === "results" && <Btn variant="ghost" onClick={exitToMenu}>Main menu</Btn>}
            {confirm ? <Btn variant="danger" onClick={() => { clearHistory(); setConfirm(false); }}>Confirm clear</Btn> : <Btn variant="ghost" disabled={!list.length} onClick={() => setConfirm(true)}>Clear history</Btn>}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
          {[
            ["Sessions", String(list.length)],
            ["Training time", fmtTime(total)],
            ["Best score", best.toLocaleString()],
            ["Avg accuracy", list.length ? avgAcc + "%" : "—"],
            ["Avg reaction", avgReact ? avgReact + " ms" : "—"],
          ].map(([l, v]) => (
            <div key={l} className="border border-white/10 bg-[#050912]/85 p-3"><div className="font-display text-3xl font-extrabold text-white">{v}</div><div className="text-[10px] uppercase tracking-wider text-slate-400">{l}</div></div>
          ))}
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Card title="Score per session"><LineChart data={list.slice(-20).map((r) => r.score)} /></Card>
          <Card title="Accuracy per session (%)"><LineChart data={list.slice(-20).map((r) => r.accuracy)} color="#a3e635" /></Card>
          <Card title={`Training minutes · last 7 days · ${trainedDays}/7 days trained`}><Bars data={days.map((d) => d.min)} labels={days.map((d) => d.l)} color="#fb923c" /></Card>
          <Card title="Best score by mode">
            <div className="space-y-1.5">
              {MODES.map((m) => {
                const b = list.filter((r) => r.mode === m.id).reduce((a, r) => Math.max(a, r.score), 0);
                return (
                  <div key={m.id} className="flex items-center gap-2 text-xs">
                    <span className="w-40 shrink-0 truncate font-display text-sm font-bold uppercase">{m.name}</span>
                    <span className="h-2 flex-1 bg-white/10"><span className="block h-full bg-cyan-300" style={{ width: `${best ? (b / best) * 100 : 0}%` }} /></span>
                    <span className="w-14 text-right tabular-nums text-white">{b ? b.toLocaleString() : "—"}</span>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>

        <Card title={`Completed challenges · ${challenges.filter((c) => c.done).length}/${challenges.length}`}>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {challenges.map((c) => (
              <div key={c.id} className={"border p-3 " + (c.done ? "border-emerald-400/50 bg-emerald-950/30" : "border-white/10 bg-white/5")}>
                <div className="flex items-center justify-between font-display text-lg font-bold uppercase">{c.title}<span>{c.done ? "✓" : ""}</span></div>
                <div className="text-xs text-slate-400">{c.desc}</div>
                <div className="mt-2 h-1.5 bg-white/10"><div className={c.done ? "h-full bg-emerald-400" : "h-full bg-amber-400"} style={{ width: `${c.progress * 100}%` }} /></div>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Session history">
          {recent.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">No sessions recorded yet. Finish a session to see it here.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="text-[10px] uppercase tracking-wider text-slate-500"><tr><th className="py-1">Date</th><th>Mode</th><th>Diff</th><th>Score</th><th>Time</th><th>Rounds</th><th>Acc</th><th>Coord</th><th>React</th><th>Input</th></tr></thead>
                <tbody>
                  {recent.map((r) => (
                    <tr key={r.id} className="border-t border-white/5">
                      <td className="py-1.5">{new Date(r.date).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</td>
                      <td className="font-display text-sm font-bold uppercase">{modeById(r.mode).name.split(" ")[0]}</td>
                      <td className="uppercase">{r.difficulty}</td>
                      <td className="font-bold text-white">{r.score.toLocaleString()}</td>
                      <td>{fmtTime(r.durationSec)}</td><td>{r.rounds}</td><td>{r.accuracy}%</td><td>{r.coordination}%</td><td>{r.reactionMs ? r.reactionMs + "ms" : "—"}</td><td>{r.input}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <p className="pb-6 text-[11px] text-slate-500">LIVEBOX only reports what it can measure from camera tracking: session time, accuracy, coordination, reaction time and objectives. It does not measure or estimate heart rate, calories or body metrics.</p>
      </div>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border border-white/10 bg-[#050912]/85 p-4">
      <div className="mb-2 font-display text-sm font-bold uppercase tracking-[0.25em] text-cyan-300">{title}</div>
      {children}
    </div>
  );
}
