import { useEffect, useRef } from "react";
import { hudStore, useApp, useHud, useSettings, useStore, type Prompt } from "../game/store";
import { tracker, trackStore } from "../game/tracking";
import { input } from "../game/input";
import { pauseGame } from "./../game/flow";
import { Dot, cx, fmtTime, useTick } from "./common";

const FB_COLOR = { good: "text-cyan-300", great: "text-amber-300", bad: "text-red-400", info: "text-white" };
const RATING_COLOR: Record<string, string> = { S: "text-amber-300", A: "text-emerald-300", B: "text-cyan-300", C: "text-orange-300", D: "text-red-400", "-": "text-slate-400" };

function Token({ s, state, hold }: { s: string; state: "done" | "now" | "todo"; hold?: boolean }) {
  const hand = s[0] as "L" | "R";
  return (
    <span className={cx("relative grid h-12 w-12 place-items-center font-display text-2xl font-extrabold slant-both transition-all", hand === "L" ? "bg-cyan-400 text-[#03111a]" : "bg-orange-400 text-[#1a0a00]", state === "done" && "opacity-30", state === "now" && "scale-110 ring-4 ring-white", state === "todo" && "opacity-80")}>
      {state === "done" ? "✓" : hand}
      {hold && <span className="absolute -top-2 right-0 bg-white px-1 text-[9px] font-bold text-black">{hand === "L" ? "R" : "L"}↑</span>}
    </span>
  );
}

function PromptView({ p }: { p: Prompt }) {
  const s0 = p.steps[0];
  const arrowMap: Record<string, string> = { left: "◀", right: "▶", down: "▼", up: "▲" };
  const dodge = p.kind === "dodge";
  const col = dodge ? "text-orange-300" : "text-cyan-300";
  return (
    <div key={p.id} className="anim-up flex flex-col items-center gap-1">
      {p.arrow ? (
        <div className={cx("font-display text-7xl font-extrabold leading-none drop-shadow-[0_0_20px_currentColor] sm:text-8xl", col)}>{arrowMap[p.arrow]}</div>
      ) : p.kind === "dodge" ? (
        <div className={cx("font-display text-6xl font-extrabold leading-none drop-shadow-[0_0_20px_currentColor] sm:text-7xl", col)}>{s0 === "LEAN_L" ? "◀" : s0 === "LEAN_R" ? "▶" : "▼"}</div>
      ) : (
        <div className="flex gap-2">
          {p.steps.map((s, i) => <Token key={i} s={s} hold={s.endsWith("HOLD")} state={i < p.stepIndex ? "done" : i === p.stepIndex ? "now" : "todo"} />)}
        </div>
      )}
      <div className={cx("font-display text-3xl font-extrabold uppercase tracking-wide sm:text-4xl", col)}>{p.label}</div>
      {p.sub && <div className="max-w-[80vw] text-center text-xs text-slate-300 sm:text-sm">{p.sub}</div>}
      <div className="mt-1 h-1.5 w-56 bg-white/15 sm:w-72"><div className={cx("h-full", dodge ? "bg-orange-400" : "bg-cyan-300")} style={{ width: `${p.progress * 100}%`, transition: "width 0.1s linear" }} /></div>
    </div>
  );
}

function Pip() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    tracker.attach(c);
    return () => tracker.detach(c);
  }, []);
  return <canvas ref={ref} width={256} height={192} className="h-[96px] w-[128px] border border-white/30 object-cover sm:h-[132px] sm:w-[176px]" />;
}

export default function Hud() {
  useTick(120);
  const h = useHud((s) => s);
  const tr = useStore(trackStore, (s) => s);
  const perf = useApp((s) => s.perf);
  const showPiP = useSettings((s) => s.showPiP);
  const clear = useSettings((s) => s.clearIndicators);
  const kb = input.source === "keyboard";
  const free = h.free;
  const f = tracker.feat;
  void hudStore;

  const ind = (label: string, on: boolean, extra?: string) => (
    <div className={cx("flex items-center gap-2 bg-[#03060d]/75 px-2.5 py-1 font-display font-bold uppercase tracking-wider", clear ? "text-lg" : "text-sm")}>
      <Dot on={on} /> <span>{label}</span>
      {(clear || extra) && <span className={cx("text-xs", on ? "text-emerald-300" : "text-red-300")}>{extra ?? (on ? "OK" : "LOST")}</span>}
    </div>
  );

  return (
    <div className="pointer-events-none absolute inset-0 select-none">
      {/* hit vignette */}
      <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse at center, transparent 45%, rgba(239,68,68,0.85) 100%)", opacity: h.hit * 0.8 }} />

      {/* TOP LEFT */}
      <div className="absolute left-2 top-2 sm:left-5 sm:top-4">
        <div className="slant-r bg-[#03060d]/80 py-1.5 pl-5 pr-5">
          <div className="font-display text-xs font-bold uppercase tracking-[0.25em] text-cyan-300 sm:text-sm">{h.modeLabel}</div>
          <div className="flex items-baseline gap-3">
            <span className="font-display text-base font-bold text-white sm:text-2xl">{h.rounds ? `ROUND ${h.round}/${h.rounds}` : "OPEN"}</span>
            <span className={cx("font-display text-3xl font-extrabold tabular-nums sm:text-5xl", h.phase === "work" && h.timeLeft < 10 && !free ? "text-red-400" : "text-white")}>{fmtTime(h.timeLeft)}</span>
          </div>
          {h.phase === "rest" && <div className="font-display text-sm font-bold uppercase tracking-widest text-emerald-300">Rest</div>}
        </div>
      </div>

      {/* TOP CENTRE */}
      <div className="absolute left-1/2 top-[5.6rem] flex w-[94vw] -translate-x-1/2 flex-col items-center gap-2 sm:top-4 sm:w-[min(46vw,460px)]">
        {h.objective && (
          <div className="w-full bg-[#03060d]/80 px-3 py-1.5 text-center">
            <div className="font-display text-sm font-bold uppercase tracking-[0.25em] text-white sm:text-base">{h.objective}</div>
            <div className="mt-0.5 text-[11px] font-semibold uppercase tracking-wider text-slate-300">{h.objectiveText}</div>
            {!free && <div className="mt-1 h-1.5 bg-white/15"><div className="h-full bg-gradient-to-r from-cyan-400 to-emerald-300 transition-all duration-300" style={{ width: `${h.objectiveProgress * 100}%` }} /></div>}
          </div>
        )}
        {h.modeLabel.includes("AI BOXING") && (
          <div className="grid w-full grid-cols-2 gap-3 bg-[#03060d]/80 px-3 py-2 sm:gap-5 sm:px-4">
            <HealthBar label="PLAYER" value={h.playerEnergy} color="from-cyan-400 to-emerald-300" />
            <HealthBar label="OPPONENT" value={h.oppEnergy} color="from-orange-400 to-red-500" />
          </div>
        )}
        {h.phase === "work" && h.prompt && <div className="mt-1 rounded bg-[#03060d]/55 px-3 py-1.5 sm:mt-2 sm:px-4 sm:py-2"><PromptView p={h.prompt} /></div>}
      </div>

      {/* TOP RIGHT */}
      <div className="absolute right-2 top-2 sm:right-5 sm:top-4">
        <div className="slant bg-[#03060d]/80 py-1.5 pl-6 pr-4 text-right">
          <div className="font-display text-xs font-bold uppercase tracking-[0.25em] text-slate-400">Score</div>
          <div className="font-display text-3xl font-extrabold tabular-nums leading-none text-white sm:text-5xl">{h.score.toLocaleString()}</div>
          <div className="mt-1 flex items-center justify-end gap-3">
            {h.combo > 1 && <span className="font-display text-lg font-bold text-amber-300">x{h.combo}</span>}
            {!free && (
              <span className="flex items-center gap-1 font-display text-sm font-bold uppercase tracking-wider text-slate-300">
                Rating <span className={cx("text-3xl font-extrabold leading-none", RATING_COLOR[h.rating])}>{h.rating}</span>
                <span className="text-xs text-slate-400">{h.ratingPct}%</span>
              </span>
            )}
          </div>
          {!free && <div className="mt-1 hidden h-1 w-40 bg-white/15 sm:block"><div className="h-full bg-cyan-300" style={{ width: `${h.sessionProgress * 100}%` }} /></div>}
          {!free && <div className="hidden text-[9px] uppercase tracking-widest text-slate-500 sm:block">Session progress</div>}
        </div>
      </div>

      {/* CENTRE: countdown / feedback / rest */}
      <div className="absolute inset-0 grid place-items-center">
        {h.phase === "countdown" && (
          <div key={h.countdown} className="anim-count text-center font-display font-extrabold italic text-white drop-shadow-[0_0_40px_rgba(34,211,238,0.9)]">
            <div className="text-[9rem] leading-none sm:text-[12rem]">{h.countdown > 0 ? h.countdown : "GO!"}</div>
            {h.countdown === 3 && <div className="text-xl not-italic tracking-[0.4em] text-cyan-200">GET INTO GUARD</div>}
          </div>
        )}
        {h.phase === "rest" && (
          <div className="bg-[#03060d]/75 px-8 py-5 text-center">
            <div className="font-display text-xl font-bold uppercase tracking-[0.4em] text-emerald-300">Recover</div>
            <div className="font-display text-8xl font-extrabold tabular-nums text-white">{Math.ceil(h.timeLeft)}</div>
            <div className="text-sm text-slate-300">Next: round {h.round + 1} · drop your hands, breathe, shake out your arms</div>
          </div>
        )}
        {h.hold && (
          <div className="bg-red-950/85 px-6 py-4 text-center">
            <div className="blink font-display text-3xl font-extrabold uppercase text-red-300">Tracking lost — session on hold</div>
            <div className="text-sm text-red-100">Step back into view so your shoulders and hands are visible.</div>
          </div>
        )}
      </div>
      {h.feedback && h.phase !== "countdown" && (
        <div key={h.feedback.id} className={cx("anim-pop absolute left-1/2 top-[56%] -translate-x-1/2 whitespace-nowrap font-display text-4xl font-extrabold italic drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)] sm:text-6xl", FB_COLOR[h.feedback.kind])}>{h.feedback.text}</div>
      )}

      {/* BOTTOM LEFT */}
      <div className="absolute bottom-2 left-2 flex max-w-[52vw] flex-col gap-1 sm:bottom-4 sm:left-5 sm:max-w-none">
        {free && !kb && (
          <div className="mb-1 w-52 bg-[#03060d]/80 p-2 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
            <div className="mb-1 font-display text-sm text-cyan-300">Live tracking data</div>
            <Row l="L reach" v={f.left.present ? `${f.left.ext.toFixed(2)}×` : "—"} />
            <Row l="R reach" v={f.right.present ? `${f.right.ext.toFixed(2)}×` : "—"} />
            <Row l="L fist" v={f.left.present ? `${Math.round(f.left.fist * 100)}%` : "—"} />
            <Row l="R fist" v={f.right.present ? `${Math.round(f.right.fist * 100)}%` : "—"} />
            <Row l="Lean" v={f.lean.toFixed(2)} />
            <Row l="Duck" v={f.duck.toFixed(2)} />
          </div>
        )}
        {kb ? (
          <div className="bg-[#03060d]/80 px-3 py-2 text-[11px] font-semibold uppercase leading-relaxed tracking-wider text-amber-200">Keyboard fallback<br />F / J punch · A / D lean · S duck · Space guard</div>
        ) : (
          <>
            {ind("L Hand", tr.left, tr.left ? (f.left.source === "pose" ? "BODY" : "OK") : undefined)}
            {ind("R Hand", tr.right, tr.right ? (f.right.source === "pose" ? "BODY" : "OK") : undefined)}
            {ind("Body", tr.body)}
          </>
        )}
      </div>

      {/* BOTTOM RIGHT */}
      <div className="absolute bottom-2 right-2 flex items-end gap-2 sm:bottom-4 sm:right-5">
        <div className="flex flex-col items-end gap-1 text-[11px] font-semibold uppercase tracking-wider">
          <div className="flex items-center gap-2 bg-[#03060d]/75 px-2.5 py-1"><Dot on={kb || tr.camera === "live"} /> {kb ? "Keyboard input" : `Camera ${tr.camera === "live" ? "live" : tr.camera}`}</div>
          {!kb && (
            <div className="flex items-center gap-2 bg-[#03060d]/75 px-2.5 py-1">Tracking
              <span className="h-1.5 w-16 bg-white/15"><span className="block h-full bg-emerald-400 transition-all" style={{ width: `${tr.quality * 100}%` }} /></span>
              <span className="w-8 text-right">{Math.round(tr.quality * 100)}%</span>
              <span className="text-slate-400">{tr.latency}ms</span>
            </div>
          )}
          <div className="flex items-center gap-2 bg-[#03060d]/75 px-2.5 py-1"><Dot on={perf.fps >= 50} warn /> {perf.fps} FPS · {perf.quality}</div>
          <button onClick={pauseGame} className="pointer-events-auto mt-1 border border-white/30 bg-[#03060d]/80 px-3 py-1 font-display text-sm font-bold tracking-widest text-white transition hover:border-cyan-300 hover:bg-cyan-400 hover:text-black">❚❚ PAUSE (ESC)</button>
        </div>
        {!kb && showPiP && <Pip />}
      </div>
    </div>
  );
}

function HealthBar({ label, value, color }: { label: string; value: number; color: string }) {
  const pct = Math.max(0, Math.min(100, Math.round(value * 100)));
  return (
    <div className="min-w-0">
      <div className="mb-1 flex items-center justify-between gap-2 font-display text-[10px] font-extrabold tracking-[0.16em] text-white sm:text-xs">
        <span>{label}</span><span className="tabular-nums text-slate-300">{pct}%</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-sm border border-white/15 bg-white/10 sm:h-3">
        <div className={cx("h-full bg-gradient-to-r transition-[width] duration-300", color, pct <= 25 && "animate-pulse")} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function Row({ l, v }: { l: string; v: string }) {
  return <div className="flex justify-between"><span className="text-slate-400">{l}</span><span className="text-white">{v}</span></div>;
}
