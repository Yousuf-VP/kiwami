export function LineChart({ data, height = 140, color = "#22d3ee", labels }: { data: number[]; height?: number; color?: string; labels?: string[] }) {
  const w = 400;
  const h = height;
  const pad = 22;
  if (data.length < 2) return <div className="grid place-items-center text-xs text-slate-500" style={{ height }}>Not enough data yet</div>;
  const max = Math.max(1, ...data);
  const pts = data.map((v, i) => [pad + (i / (data.length - 1)) * (w - pad * 2), h - pad - (v / max) * (h - pad * 2)]);
  const d = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
  const area = d + ` L${pts[pts.length - 1][0]} ${h - pad} L${pts[0][0]} ${h - pad} Z`;
  const id = "g" + color.replace("#", "");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full" role="img">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity="0.45" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient>
      </defs>
      {[0, 0.5, 1].map((f) => <line key={f} x1={pad} x2={w - pad} y1={h - pad - f * (h - pad * 2)} y2={h - pad - f * (h - pad * 2)} stroke="rgba(255,255,255,0.1)" />)}
      <path d={area} fill={`url(#${id})`} />
      <path d={d} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" />
      {pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r="3" fill="#fff" stroke={color} />)}
      <text x={pad} y={12} fill="#94a3b8" fontSize="10">{Math.round(max).toLocaleString()}</text>
      {labels && labels.length > 0 && <text x={w - pad} y={h - 5} textAnchor="end" fill="#94a3b8" fontSize="10">{labels[labels.length - 1]}</text>}
    </svg>
  );
}

export function Bars({ data, labels, color = "#22d3ee", height = 140, unit = "" }: { data: number[]; labels: string[]; color?: string; height?: number; unit?: string }) {
  const max = Math.max(1, ...data);
  return (
    <div className="flex items-end gap-1.5" style={{ height }}>
      {data.map((v, i) => (
        <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
          <span className="text-[9px] text-slate-400">{v ? v + unit : ""}</span>
          <div className="w-full transition-all duration-700" style={{ height: `${(v / max) * 78}%`, background: color, minHeight: v ? 3 : 1, opacity: v ? 1 : 0.2 }} />
          <span className="text-[9px] uppercase text-slate-500">{labels[i]}</span>
        </div>
      ))}
    </div>
  );
}

export function Ring({ value, label, color = "#22d3ee", size = 96 }: { value: number; label: string; color?: string; size?: number }) {
  const r = size / 2 - 8;
  const c = 2 * Math.PI * r;
  return (
    <div className="flex flex-col items-center">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.12)" strokeWidth="8" fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth="8" fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, Math.max(0, value)) / 100)} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: "stroke-dashoffset 1.2s cubic-bezier(.2,.8,.2,1)" }} />
        <text x="50%" y="54%" textAnchor="middle" dominantBaseline="middle" fill="#fff" fontSize={size / 3.4} fontWeight="800" fontFamily="var(--font-display)">{Math.round(value)}</text>
      </svg>
      <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-widest text-slate-400">{label}</span>
    </div>
  );
}
