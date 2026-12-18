import { useEffect, useRef, useState, type ReactNode, type KeyboardEvent } from "react";
import { audio } from "../game/audio";

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(" ");

export function Btn({
  children, onClick, big, variant = "secondary", active, disabled, className, sub, icon, autoFocus, title,
}: {
  children: ReactNode; onClick?: () => void; big?: boolean; variant?: "primary" | "secondary" | "ghost" | "danger";
  active?: boolean; disabled?: boolean; className?: string; sub?: string; icon?: ReactNode; autoFocus?: boolean; title?: string;
}) {
  const base = "group relative overflow-hidden btn-shine font-display font-bold uppercase tracking-wider text-left select-none transition-all duration-200 ease-out disabled:opacity-40 disabled:cursor-not-allowed";
  const size = big ? "px-6 py-4 text-3xl" : "px-5 py-2.5 text-xl";
  const v = {
    primary: "bg-gradient-to-r from-cyan-400 to-cyan-300 text-[#03111a] hover:from-white hover:to-cyan-200 hover:translate-x-1 shadow-[0_0_30px_rgba(34,211,238,0.35)]",
    secondary: "bg-[#0b1a33]/85 text-white border-l-4 border-slate-500 hover:border-cyan-300 hover:bg-[#12284d] hover:translate-x-1.5 hover:text-cyan-100",
    ghost: "bg-white/5 text-slate-200 border border-white/15 hover:bg-white/15 hover:border-white/40",
    danger: "bg-red-600/90 text-white hover:bg-red-500 hover:translate-x-1",
  }[variant];
  return (
    <button
      autoFocus={autoFocus}
      title={title}
      disabled={disabled}
      aria-pressed={active}
      onMouseEnter={() => !disabled && audio.hover()}
      onFocus={() => !disabled && audio.hover()}
      onClick={() => {
        audio.init();
        audio.click();
        onClick?.();
      }}
      className={cx(base, size, v, "slant", active && "!border-cyan-300 !bg-cyan-400/20 ring-2 ring-cyan-300/70 text-cyan-100", className)}
    >
      <span className="relative z-10 flex items-center gap-3">
        {icon}
        <span className="flex-1">
          {children}
          {sub && <span className="block font-body text-[11px] font-medium normal-case tracking-normal opacity-70 -mt-0.5">{sub}</span>}
        </span>
      </span>
    </button>
  );
}

/** Arrow key navigation between buttons inside a group */
export function NavGroup({ children, className, horizontal }: { children: ReactNode; className?: string; horizontal?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const onKey = (e: KeyboardEvent) => {
    const keys = horizontal ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"];
    if (!keys.includes(e.key)) return;
    const els = Array.from(ref.current?.querySelectorAll<HTMLElement>("button:not(:disabled), select, input")! || []);
    const i = els.indexOf(document.activeElement as HTMLElement);
    const next = e.key === keys[1] ? (i + 1) % els.length : (i - 1 + els.length) % els.length;
    els[next]?.focus();
    e.preventDefault();
  };
  return (
    <div ref={ref} onKeyDown={onKey} className={className}>
      {children}
    </div>
  );
}

export function Panel({ children, className, title, right }: { children: ReactNode; className?: string; title?: string; right?: ReactNode }) {
  return (
    <div className={cx("panel bg-[#050912]/80 border border-white/10 backdrop-blur-[2px]", className)}>
      {title && (
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-2">
          <span className="font-display text-lg font-bold uppercase tracking-widest text-cyan-300">{title}</span>
          {right}
        </div>
      )}
      {children}
    </div>
  );
}

export function Seg<T extends string | number>({ value, options, onChange, label }: { value: T; options: { v: T; l: string; sub?: string }[]; onChange: (v: T) => void; label?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={String(o.v)}
          role="radio"
          aria-checked={o.v === value}
          onMouseEnter={() => audio.hover()}
          onClick={() => {
            audio.init();
            audio.click();
            onChange(o.v);
          }}
          className={cx(
            "px-4 py-2 font-display text-lg font-bold uppercase tracking-wide border transition-all duration-150 slant-both",
            o.v === value ? "bg-cyan-400 text-[#03111a] border-cyan-200 shadow-[0_0_18px_rgba(34,211,238,0.4)]" : "bg-white/5 text-slate-200 border-white/15 hover:bg-white/15 hover:-translate-y-0.5"
          )}
        >
          {o.l}
          {o.sub && <span className="block font-body text-[10px] font-medium normal-case tracking-normal opacity-70">{o.sub}</span>}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ value, onChange, label, desc }: { value: boolean; onChange: (v: boolean) => void; label: string; desc?: string }) {
  return (
    <button
      role="switch"
      aria-checked={value}
      onMouseEnter={() => audio.hover()}
      onClick={() => {
        audio.init();
        audio.click();
        onChange(!value);
      }}
      className="flex w-full items-center justify-between gap-4 border border-white/10 bg-white/5 px-4 py-3 text-left transition hover:bg-white/10"
    >
      <span>
        <span className="block font-display text-lg font-bold uppercase tracking-wide">{label}</span>
        {desc && <span className="muted block text-xs text-slate-400">{desc}</span>}
      </span>
      <span className={cx("relative h-6 w-12 shrink-0 rounded-full transition-colors", value ? "bg-cyan-400" : "bg-slate-600")}>
        <span className={cx("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all", value ? "left-[26px]" : "left-0.5")} />
      </span>
    </button>
  );
}

export function Slider({ value, min, max, step, onChange, label, fmt }: { value: number; min: number; max: number; step: number; onChange: (v: number) => void; label: string; fmt?: (v: number) => string }) {
  return (
    <label className="block border border-white/10 bg-white/5 px-4 py-3">
      <span className="mb-1 flex justify-between font-display text-lg font-bold uppercase tracking-wide">
        {label}
        <span className="text-cyan-300">{fmt ? fmt(value) : value}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        onMouseUp={() => audio.hover()}
        className="w-full"
      />
    </label>
  );
}

export function useTick(ms: number) {
  const [, set] = useState(0);
  useEffect(() => {
    const id = setInterval(() => set((n) => n + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
}

export function useCount(target: number, dur = 1200, start = true) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!start) return;
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / dur);
      setV(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, dur, start]);
  return v;
}

export function Dot({ on, warn }: { on: boolean; warn?: boolean }) {
  return <span className={cx("inline-block h-2.5 w-2.5 rounded-full", on ? "bg-emerald-400 shadow-[0_0_8px_#34d399]" : warn ? "bg-amber-400" : "bg-red-500")} />;
}

export function fmtTime(s: number) {
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${r.toString().padStart(2, "0")}`;
}

export function Logo({ small }: { small?: boolean }) {
  return (
    <div className="leading-none">
      <div className={cx("font-display font-extrabold italic tracking-tight", small ? "text-4xl" : "text-6xl sm:text-7xl lg:text-8xl")}>
        <span className="text-white drop-shadow-[0_2px_0_rgba(0,0,0,0.6)]">LIVE</span>
        <span className="text-cyan-300 drop-shadow-[0_0_24px_rgba(34,211,238,0.6)]">BOX</span>
      </div>
      <div className={cx("mt-1 flex items-center gap-3 font-display font-semibold uppercase text-slate-300", small ? "text-sm tracking-[0.35em]" : "text-lg sm:text-xl tracking-[0.5em]")}>
        <span className="h-[3px] w-8 bg-red-500" /> Boxing Fitness
      </div>
    </div>
  );
}
