import { useEffect, useRef, useState } from "react";
import GloveStudio from "./GloveStudio";
import { appStore, DEFAULT_SETTINGS, go, settingsStore, useApp, useSettings, type Graphics } from "../game/store";
import { closeSettings } from "../game/flow";
import { tracker, trackStore } from "../game/tracking";
import { audio } from "../game/audio";
import { Btn, NavGroup, Seg, Slider, Toggle, cx } from "./common";
import { useStore } from "../game/store";

const TABS = ["Graphics", "Camera", "Gameplay", "Audio", "Accessibility", "Developer"] as const;
type Tab = (typeof TABS)[number];
const up = (p: Partial<typeof DEFAULT_SETTINGS>) => settingsStore.set(p);

export default function Settings() {
  const [tab, setTab] = useState<Tab>("Graphics");
  const [showGloveStudio, setShowGloveStudio] = useState(false);
  const s = useSettings((x) => x);
  const perf = useApp((x) => x.perf);
  const from = useApp((x) => x.settingsFrom);
  const tr = useStore(trackStore, (x) => x);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const startedHere = useRef(false);

  useEffect(() => {
    if (tab !== "Camera") return;
    const c = canvas.current;
    if (c) tracker.attach(c);
    if (!tracker.running) {
      startedHere.current = true;
      void tracker.start(settingsStore.get().cameraId || undefined);
    }
    return () => {
      if (c) tracker.detach(c);
    };
  }, [tab]);
  useEffect(() => {
    if (tr.camera === "live") void tracker.listDevices().then(setDevices);
  }, [tr.camera]);
  useEffect(
    () => () => {
      if (startedHere.current && appStore.get().screen !== "calibration" && appStore.get().screen !== "playing" && appStore.get().screen !== "paused") tracker.stop();
    },
    []
  );

  const gfx: { v: Graphics; l: string; sub: string }[] = [
    { v: "low", l: "Low", sub: "260 spectators · no shadows" },
    { v: "medium", l: "Medium", sub: "620 spectators · soft shadows" },
    { v: "high", l: "High", sub: "Full crowd · 2K shadows" },
    { v: "auto", l: "Automatic", sub: "Adapts to your FPS" },
  ];

  return (
    <div className="livebox-screen-fit livebox-settings-screen absolute inset-0 bg-[#03060d]/88 backdrop-blur-[3px]">
      <div className="livebox-screen-content livebox-settings-content mx-auto max-w-4xl p-4 sm:p-8">
        <button onClick={() => { audio.back(); closeSettings(); }} className="font-display text-sm font-bold uppercase tracking-[0.3em] text-slate-400 hover:text-cyan-300">◀ Back (Esc)</button>
        <h2 className="mb-4 font-display text-5xl font-extrabold italic">SETTINGS</h2>
        <NavGroup horizontal className="livebox-settings-tabs mb-5 flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button key={t} onMouseEnter={() => audio.hover()} onClick={() => { audio.click(); setTab(t); }} aria-pressed={tab === t}
              className={cx("slant-both px-5 py-2 font-display text-xl font-bold uppercase tracking-wider transition", tab === t ? "bg-cyan-400 text-[#03111a]" : "bg-white/5 text-slate-200 hover:bg-white/15")}>{t}</button>
          ))}
        </NavGroup>

        <div className="livebox-settings-panel anim-up space-y-3" key={tab}>
          {tab === "Graphics" && (
            <>
              <Label>Quality preset</Label>
              <Seg value={s.graphics} options={gfx.map((g) => ({ v: g.v, l: g.l, sub: g.sub }))} onChange={(v) => up({ graphics: v })} label="Graphics quality" />
              <Toggle value={s.adaptiveResolution} onChange={(v) => up({ adaptiveResolution: v })} label="Adaptive resolution" desc="Dynamically lowers render resolution during slow frames and restores it gradually when the phone has spare GPU headroom." />
              <p className="text-xs text-slate-400">Currently rendering: <b className="text-white">{perf.quality}</b> at resolution scale ×{perf.scale} · {perf.fps} FPS. Adaptive resolution adjusts the GPU render scale between 0.72× and 1.0×; Automatic also adjusts arena effects and crowd quality. Phone rendering starts in Low mode.</p>
            </>
          )}
          {tab === "Camera" && (
            <>
              <div className="grid gap-4 md:grid-cols-[320px_1fr]">
                <div>
                  <div className="relative aspect-[4/3] w-full overflow-hidden border border-white/20 bg-black">
                    <canvas ref={canvas} width={640} height={480} className="h-full w-full object-cover" />
                    {tr.camera !== "live" && <div className="absolute inset-0 grid place-items-center p-3 text-center text-xs text-slate-400">{tr.camera === "requesting" ? "Waiting for permission…" : tr.error || "Camera off"}</div>}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">{tr.camera === "live" ? `${tr.deviceLabel} · ${tr.fps} fps tracking · hands ${tr.left ? "L" : "–"}${tr.right ? "R" : "–"} · body ${tr.body ? "✓" : "–"}` : "Preview shows hand and body landmarks when active."}</div>
                </div>
                <div className="space-y-3">
                  <label className="block border border-white/10 bg-white/5 px-4 py-3">
                    <span className="font-display text-lg font-bold uppercase">Camera device</span>
                    <select value={s.cameraId} onChange={(e) => { up({ cameraId: e.target.value }); void tracker.start(e.target.value || undefined); }} className="mt-1 w-full border border-white/20 bg-[#0b1a33] px-3 py-2 text-sm">
                      <option value="">Default camera</option>
                      {devices.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Camera ${i + 1}`}</option>)}
                    </select>
                  </label>
                  <Toggle value={s.mirror} onChange={(v) => up({ mirror: v })} label="Mirror preview" desc="Show the preview like a mirror (recommended)." />
                  <Toggle value={s.showPiP} onChange={(v) => up({ showPiP: v })} label="Camera preview in game" desc="Small tracking window in the HUD." />
                  <Btn variant="primary" onClick={() => { appStore.set({ calOnly: true }); go("calibration"); }} sub="Guided body, hand, elbow and movement check">Run tracking calibration</Btn>
                </div>
              </div>
            </>
          )}
          {tab === "Gameplay" && (
            <>
              <Label>Difficulty</Label>
              <Seg value={s.difficulty} options={[{ v: "easy", l: "Easy" }, { v: "normal", l: "Normal" }, { v: "hard", l: "Hard" }, { v: "impossible", l: "Impossible" }]} onChange={(v) => up({ difficulty: v })} />
              <Label>Round duration</Label>
              <Seg value={s.sessionSec} options={[30, 45, 60, 90, 120, 180].map((v) => ({ v, l: v + "s" }))} onChange={(v) => up({ sessionSec: v })} />
              <Label>Rest duration</Label>
              <Seg value={s.restSec} options={[10, 20, 30, 45, 60].map((v) => ({ v, l: v + "s" }))} onChange={(v) => up({ restSec: v })} />
              <Label>Rounds (AI boxing & endurance)</Label>
              <Seg value={s.rounds} options={[1, 2, 3, 4, 5, 6, 8].map((v) => ({ v, l: String(v) }))} onChange={(v) => up({ rounds: v })} />
              <Slider label="Camera sensitivity" value={s.camSens} min={0.5} max={1.6} step={0.05} onChange={(v) => up({ camSens: v })} fmt={(v) => v.toFixed(2) + "×"} />
              <p className="-mt-2 text-xs text-slate-400">Scales how far your gloves travel for a given hand movement.</p>
              <Slider label="Movement sensitivity" value={s.moveSens} min={0.5} max={1.6} step={0.05} onChange={(v) => up({ moveSens: v })} fmt={(v) => v.toFixed(2) + "×"} />
              <p className="-mt-2 text-xs text-slate-400">Higher = punches, leans and ducks trigger with smaller movements.</p>
            </>
          )}
          {tab === "Developer" && (
            <>
              <Label>Default opponent</Label>
              <Seg value={s.experimentalOpponent} options={[
                { v: "auto", l: "Match difficulty", sub: "Easy → Adrian · Normal → Marcus · Hard → Luca · Impossible → Victor" },
                { v: "classic", l: "Original slim boxer", sub: "Restore the classic LIVEBOX opponent" },
                { v: "boxer1", l: "Adrian Cross", sub: "Experimental model 1" },
                { v: "boxer2", l: "Marcus Vale", sub: "Experimental model 2" },
                { v: "boxer3", l: "Luca Reyes", sub: "Experimental model 3" },
                { v: "boxer4", l: "Victor Kane", sub: "Experimental model 4" },
              ]} onChange={(v) => up({ experimentalOpponent: v })} label="Developer opponent model" />
              <p className="text-xs text-slate-400">Match difficulty is the default: each difficulty loads its own boxer. You can also preview the original slim boxer or force any imported model. The selection is saved on this device.</p>
              <p className="border border-amber-400/25 bg-amber-400/5 p-3 text-xs text-amber-100">Experimental opponent models may have unfinished proportions or animation behaviour.</p>
              <Label>Cosmetic glove preview</Label>
              <p className="text-xs text-slate-400">Developer-only preview. These models are not equipped on the live player arms.</p>
              <Btn onClick={() => setShowGloveStudio(true)} sub="Inspect the eight cosmetic GLB designs">Open glove preview</Btn>
            </>
          )}
          {tab === "Audio" && (
            <>
              <Toggle value={s.mute} onChange={(v) => up({ mute: v })} label="Mute all" />
              <Slider label="Master volume" value={s.master} min={0} max={1} step={0.05} onChange={(v) => up({ master: v })} fmt={(v) => Math.round(v * 100) + "%"} />
              <p className="text-xs text-slate-400">Background music is disabled. Arena ambience, bells, crowd reactions and impact effects remain controlled by Effects volume.</p>
              <Slider label="Effects volume" value={s.sfx} min={0} max={1} step={0.05} onChange={(v) => up({ sfx: v })} fmt={(v) => Math.round(v * 100) + "%"} />
              <div className="flex gap-2"><Btn variant="ghost" onClick={() => audio.bell(2)}>Test bell</Btn><Btn variant="ghost" onClick={() => audio.cheer(1)}>Test crowd</Btn><Btn variant="ghost" onClick={() => audio.punch(1)}>Test punch</Btn></div>
            </>
          )}
          {tab === "Accessibility" && (
            <>
              <Toggle value={s.reducedMotion} onChange={(v) => up({ reducedMotion: v })} label="Reduced motion" desc="Disables camera sway, shake and trails, slows cinematic camera and calms the crowd." />
              <Toggle value={s.highContrast} onChange={(v) => up({ highContrast: v })} label="High contrast" desc="Solid black panels with white borders and stronger focus outlines." />
              <Toggle value={s.clearIndicators} onChange={(v) => up({ clearIndicators: v })} label="Clear tracking indicators" desc="Larger tracking labels with explicit OK / LOST text." />
              <Slider label="UI scale" value={s.uiScale} min={0.85} max={1.4} step={0.05} onChange={(v) => up({ uiScale: v })} fmt={(v) => Math.round(v * 100) + "%"} />
              <label className="block border border-white/10 bg-white/5 px-4 py-3"><span className="font-display text-lg font-bold uppercase">Player name</span>
                <input value={s.playerName} maxLength={16} onChange={(e) => up({ playerName: e.target.value.toUpperCase() })} className="mt-1 w-full border border-white/20 bg-[#0b1a33] px-3 py-2 text-sm" /></label>
            </>
          )}
        </div>
        <div className="mt-6 flex gap-2">
          <Btn variant="primary" onClick={closeSettings}>{from === "paused" ? "Back to pause" : "Done"}</Btn>
          <Btn variant="ghost" onClick={() => settingsStore.set({ ...DEFAULT_SETTINGS, playerName: s.playerName })}>Reset to defaults</Btn>
        </div>
      </div>
      {showGloveStudio && <GloveStudio onClose={() => setShowGloveStudio(false)} />}
    </div>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <div className="pt-1 font-display text-sm font-bold uppercase tracking-[0.3em] text-slate-400">{children}</div>;
}
