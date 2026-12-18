import { appStore, go } from "../game/store";
import { exitToMenu, finishNow, openSettings, resumeGame } from "../game/flow";
import { hudStore, useStore } from "../game/store";
import { Btn, NavGroup, fmtTime } from "./common";

export default function Pause() {
  const hud = useStore(hudStore, (s) => s);
  return (
    <div className="absolute inset-0 grid place-items-center bg-[#03060d]/70 backdrop-blur-[3px]">
      <div className="anim-up w-[min(92vw,440px)] border border-white/15 bg-[#050912]/95 p-6">
        <div className="font-display text-sm font-bold uppercase tracking-[0.4em] text-cyan-300">Simulation suspended</div>
        <h2 className="font-display text-6xl font-extrabold italic leading-none">PAUSED</h2>
        <p className="mt-2 text-xs text-slate-400">{hud.modeLabel} · {hud.rounds ? `Round ${hud.round}/${hud.rounds} · ` : ""}{fmtTime(hud.timeLeft)} · Score {hud.score.toLocaleString()}</p>
        <NavGroup className="mt-5 flex flex-col gap-2">
          <Btn big variant="primary" autoFocus onClick={resumeGame}>Resume</Btn>
          <Btn onClick={() => openSettings("paused")}>Settings</Btn>
          <Btn onClick={() => { appStore.set({ calOnly: true, settingsFrom: "paused" }); go("calibration"); }}>Recalibrate camera</Btn>
          <Btn onClick={finishNow} sub="Ends the session and shows your results">Finish session</Btn>
          <Btn variant="danger" onClick={exitToMenu} sub="Progress is discarded">Exit to menu</Btn>
        </NavGroup>
      </div>
    </div>
  );
}
