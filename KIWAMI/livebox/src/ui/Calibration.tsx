import { useEffect, useRef, useState } from "react";
import { tracker, trackStore } from "../game/tracking";
import { input } from "../game/input";
import { appStore, go, settingsStore, useApp, useSettings, useStore } from "../game/store";
import { beginSession, exitToMenu } from "../game/flow";
import { audio } from "../game/audio";
import { Btn, Dot, cx, useTick } from "./common";

export default function Calibration() {
  useTick(100);
  const tr = useStore(trackStore, (s) => s);
  const calOnly = useApp((s) => s.calOnly);
  const from = useApp((s) => s.settingsFrom);
  const cameraId = useSettings((s) => s.cameraId);
  const mirror = useSettings((s) => s.mirror);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [test, setTest] = useState({ L: false, R: false, lean: false, duck: false });
  const gateT = useRef(0);
  const capturing = useRef(false);
  const doneSound = useRef(false);

  useEffect(() => {
    tracker.resetCalibration();
    if (!tracker.running) void tracker.start(settingsStore.get().cameraId || undefined);
    return () => {
      tracker.cancelNeutral();
    };
  }, []);
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    tracker.attach(c);
    return () => tracker.detach(c);
  }, []);
  useEffect(() => {
    if (tr.camera === "live") void tracker.listDevices().then(setDevices);
  }, [tr.camera]);

  const elbows = tracker.elbowsVisible;
  const gate = tr.camera === "live" && tr.models === "ready" && tr.body && tr.left && tr.right && elbows;

  // neutral capture orchestration + movement test (runs on each 100ms tick)
  useEffect(() => {
    const id = setInterval(() => {
      const t = trackStore.get();
      const ok = t.camera === "live" && t.models === "ready" && t.body && t.left && t.right && tracker.elbowsVisible;
      if (!t.calibrated) {
        if (ok) {
          gateT.current += 0.1;
          if (gateT.current > 1 && !capturing.current) {
            tracker.beginNeutral();
            capturing.current = true;
          }
        } else {
          gateT.current = 0;
          if (capturing.current) {
            tracker.cancelNeutral();
            capturing.current = false;
          }
        }
      } else {
        const p = input.drainPunches();
        const f = tracker.feat;
        setTest((s) => ({
          L: s.L || p.some((x) => x.hand === "L"),
          R: s.R || p.some((x) => x.hand === "R"),
          lean: s.lean || Math.abs(f.lean) > 0.6,
          duck: s.duck || f.duck > 0.6,
        }));
      }
    }, 100);
    return () => clearInterval(id);
  }, []);

  const testDone = test.L && test.R && test.lean;
  const ready = tr.calibrated && testDone;
  useEffect(() => {
    if (ready && !doneSound.current) {
      doneSound.current = true;
      audio.success(2);
    }
  }, [ready]);

  const steps: { l: string; d: string; ok: boolean; extra?: string }[] = [
    { l: "Camera permission", d: "Allow webcam access", ok: tr.camera === "live" },
    { l: "Tracking engine", d: tr.models === "ready" ? `Hand + pose models ready (${tr.delegate})` : tr.models === "loading" ? "Loading MediaPipe models…" : "Waiting for camera", ok: tr.models === "ready" },
    { l: "Body visibility", d: "Head and shoulders in frame", ok: tr.body },
    { l: "Left hand", d: "Show your LEFT hand (palm to camera)", ok: tr.left },
    { l: "Right hand", d: "Show your RIGHT hand", ok: tr.right },
    { l: "Shoulders & elbows", d: "Step back until both elbows are visible", ok: tr.body && elbows },
    { l: "Neutral position", d: "Hold a boxing guard, hands near chin, still", ok: tr.calibrated, extra: !tr.calibrated && tr.neutral > 0 ? `${Math.round(tr.neutral * 100)}%` : undefined },
    { l: "Movement test", d: "Punch with each hand and lean side to side", ok: testDone },
  ];
  const firstBad = steps.findIndex((s) => !s.ok);
  const failed = tr.camera === "denied" || tr.camera === "notfound" || tr.camera === "error" || tr.models === "error";

  const finish = () => {
    audio.start();
    tracker.markCalibrated();
    appStore.set({ calibrated: true });
    if (calOnly) {
      appStore.set({ calOnly: false });
      go(from === "calibration" ? "menu" : from);
    } else beginSession();
  };
  const leave = () => {
    if (calOnly) {
      appStore.set({ calOnly: false });
      go(from === "calibration" ? "menu" : from);
    } else exitToMenu();
  };
  const retry = () => {
    tracker.retryModels();
    void tracker.start(settingsStore.get().cameraId || undefined);
  };

  return (
    <div className="livebox-screen-fit livebox-calibration-screen absolute inset-0 bg-[#03060d]/80 backdrop-blur-[3px]">
      <div className="livebox-screen-content livebox-calibration-content mx-auto flex min-h-0 max-w-6xl flex-col gap-4 p-4 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="font-display text-sm font-bold uppercase tracking-[0.4em] text-cyan-300">Pre-fight check</div>
            <h2 className="font-display text-5xl font-extrabold italic">TRACKING CALIBRATION</h2>
          </div>
          <div className="text-xs text-slate-400">Video is processed locally in your browser. Nothing is uploaded.</div>
        </div>

        <div className="livebox-calibration-workspace grid min-h-0 flex-1 gap-3">
          {/* Large live camera preview: consumes the full available column height. */}
          <section className="livebox-calibration-preview flex min-h-0 flex-col">
            <div className="livebox-calibration-video relative min-h-0 flex-1 w-full overflow-hidden border border-cyan-400/40 bg-black shadow-[0_0_40px_rgba(34,211,238,0.15)]">
              <canvas ref={canvas} width={640} height={480} className="h-full w-full object-cover" />
              {tr.camera !== "live" && (
                <div className="absolute inset-0 grid place-items-center bg-[#050912]/90 p-4 text-center">
                  <div>
                    <div className="font-display text-2xl font-bold text-white">{tr.camera === "requesting" ? "WAITING FOR CAMERA" : "CAMERA NOT ACTIVE"}</div>
                    <p className="mt-2 text-sm text-slate-300">{tr.camera === "requesting" ? "Choose Allow in the browser prompt." : "Allow camera access to continue."}</p>
                  </div>
                </div>
              )}
              {tr.camera === "live" && (
                <>
                  <div className="pointer-events-none absolute inset-x-[22%] top-[12%] bottom-[18%] rounded-[40%] border-2 border-dashed border-white/25" />
                  <div className="absolute left-2 top-2 flex gap-1.5 text-[10px] font-bold uppercase">
                    <span className={cx("px-2 py-1", tr.left ? "bg-cyan-400 text-black" : "bg-black/70 text-white")}>L hand</span>
                    <span className={cx("px-2 py-1", tr.right ? "bg-orange-400 text-black" : "bg-black/70 text-white")}>R hand</span>
                    <span className={cx("px-2 py-1", tr.body ? "bg-white text-black" : "bg-black/70 text-white")}>Body</span>
                  </div>
                  <div className="absolute bottom-2 left-2 max-w-[95%] truncate bg-black/65 px-2 py-1 text-[10px] text-slate-100">{tr.deviceLabel} · {tr.w}×{tr.h} · {tr.fps} fps · {tr.latency} ms{mirror ? " · mirrored" : ""}</div>
                </>
              )}
              {tr.neutral > 0 && !tr.calibrated && (
                <div className="absolute inset-x-0 bottom-0 h-2 bg-black/60"><div className="h-full bg-cyan-300" style={{ width: `${tr.neutral * 100}%` }} /></div>
              )}
            </div>
            <div className="livebox-calibration-camera-controls mt-2 flex flex-wrap items-center gap-2">
              {devices.length > 1 && (
                <select value={cameraId} onChange={(e) => { settingsStore.set({ cameraId: e.target.value }); void tracker.start(e.target.value || undefined); }} className="min-w-0 flex-1 border border-white/20 bg-[#0b1a33] px-3 py-2 text-sm" aria-label="Select camera">
                  <option value="">Default camera</option>
                  {devices.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Camera ${i + 1}`}</option>)}
                </select>
              )}
              <Btn variant="ghost" onClick={retry}>Restart camera</Btn>
              <Btn variant="ghost" onClick={() => { settingsStore.set({ mirror: !mirror }); }}>{mirror ? "Mirror: on" : "Mirror: off"}</Btn>
            </div>
          </section>

          {/* Progressive checklist: show only the first incomplete requirement. */}
          <section className="livebox-calibration-step-panel flex min-h-0 flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <div className="font-display text-xs font-bold uppercase tracking-[0.18em] text-cyan-300">Setup progress</div>
              <div className="text-xs font-bold text-slate-300">{steps.filter((s) => s.ok).length} / {steps.length} complete</div>
            </div>
            <div className="h-1.5 overflow-hidden bg-white/10"><div className="h-full bg-cyan-300 transition-all" style={{ width: `${steps.filter((s) => s.ok).length / steps.length * 100}%` }} /></div>

            {firstBad >= 0 ? (
              <div className="livebox-calibration-current-step flex min-h-0 flex-1 flex-col justify-center border border-cyan-300/70 bg-cyan-950/35 p-4">
                <div className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-300">Step {firstBad + 1} of {steps.length}</div>
                <div className="mt-2 font-display text-2xl font-extrabold uppercase leading-tight text-white">{steps[firstBad].l}</div>
                <p className="mt-2 text-sm leading-snug text-slate-300">{steps[firstBad].d}</p>
                {steps[firstBad].extra && <div className="mt-3 text-lg font-bold text-cyan-300">{steps[firstBad].extra}</div>}
                <div className="mt-4 flex items-center gap-2 text-xs text-cyan-100">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-cyan-300" />
                  {firstBad === 0 ? "Waiting for camera permission" : firstBad === 1 ? "Preparing the tracking engine" : "Waiting for this check to pass"}
                </div>
              </div>
            ) : (
              <div className="livebox-calibration-current-step flex min-h-0 flex-1 flex-col items-center justify-center border border-emerald-400/60 bg-emerald-950/30 p-4 text-center">
                <div className="font-display text-2xl font-extrabold uppercase text-emerald-300">All checks complete</div>
                <p className="mt-2 text-sm text-slate-300">Tracking is ready. Start your session.</p>
              </div>
            )}

            {tr.calibrated && (
              <div className="grid grid-cols-4 gap-1 text-center text-[10px] font-bold uppercase">
                {[["Left", test.L], ["Right", test.R], ["Lean", test.lean], ["Duck", test.duck]].map(([l, ok]) => (
                  <div key={l as string} className={cx("border px-1 py-1.5", ok ? "border-emerald-400 bg-emerald-500/20 text-emerald-200" : "border-white/15 bg-white/5 text-slate-400")}>{ok ? "✓ " : ""}{l as string}</div>
                ))}
              </div>
            )}

            {failed && (
              <div className="border border-red-500/60 bg-red-950/60 p-2 text-xs text-red-100">
                <div className="font-display font-bold uppercase text-red-300">Camera diagnostics</div>
                <p className="mt-1">{tr.error}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Btn variant="primary" onClick={retry}>Retry</Btn>
                  {!calOnly && <Btn variant="ghost" onClick={() => { appStore.set({ fallbackKeyboard: true }); beginSession(); }}>Keyboard mode</Btn>}
                </div>
              </div>
            )}

            <div className="livebox-calibration-actions flex flex-wrap gap-2 pt-1">
              <Btn big variant="primary" disabled={!ready} onClick={finish} className="flex-1" sub={ready ? "All systems ready" : "Complete the checks to unlock"}>{calOnly ? "Save calibration" : "Start session"}</Btn>
              <Btn variant="ghost" onClick={() => { tracker.resetCalibration(); setTest({ L: false, R: false, lean: false, duck: false }); gateT.current = 0; capturing.current = false; doneSound.current = false; }}>Recalibrate</Btn>
              <Btn variant="ghost" onClick={leave}>{calOnly ? "Back" : "Cancel"}</Btn>
            </div>
            <div className="flex items-center gap-2 text-[10px] text-slate-500"><Dot on={ready} warn /> {ready ? "Calibration complete" : "Session locked until tracking is verified"}</div>
          </section>
        </div>
      </div>
    </div>
  );
}
