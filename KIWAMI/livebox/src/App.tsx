import { useCallback, useEffect, useRef, useState } from "react";
import { appStore, go, useApp, useSettings } from "./game/store";
import { engine } from "./scene/engine";
import { audio } from "./game/audio";
import { input } from "./game/input";
import { session } from "./game/session";
import { tracker } from "./game/tracking";
import * as flow from "./game/flow";
import { settingsStore } from "./game/store";
import { closeSettings, exitToMenu, pauseGame, resumeGame } from "./game/flow";
import Menu from "./ui/Menu";
import SelectPanel from "./ui/SelectPanel";
import Calibration from "./ui/Calibration";
import Hud from "./ui/Hud";
import Pause from "./ui/Pause";
import Results from "./ui/Results";
import Stats from "./ui/Stats";
import Settings from "./ui/Settings";
import LoadingScreen from "./ui/LoadingScreen";
import AuthGate from "./ui/AuthGate";

export default function App() {
  const host = useRef<HTMLDivElement>(null);
  const [showLoading, setShowLoading] = useState(true);
  const [showAuthGate, setShowAuthGate] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenMessage, setFullscreenMessage] = useState("");
  const toggleFullscreen = useCallback(async () => {
    const root = document.querySelector(".livebox-app-shell") as HTMLElement | null;
    if (!root) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (root.requestFullscreen) {
        await root.requestFullscreen();
      } else {
        setFullscreenMessage("Fullscreen is not supported by this browser.");
      }
    } catch {
      setFullscreenMessage("Allow fullscreen in your browser to continue.");
    }
  }, []);
  const finishLoading = useCallback(() => { setShowLoading(false); setShowAuthGate(true); }, []);
  const finishAuth = useCallback(() => setShowAuthGate(false), []);
  const screen = useApp((s) => s.screen);
  const gpuWarn = useApp((s) => s.gpuWarn);
  const ui = useSettings((s) => s.uiScale);
  const hc = useSettings((s) => s.highContrast);
  const rm = useSettings((s) => s.reducedMotion);

  useEffect(() => {
    if (showLoading) return;
    if (host.current) engine.mount(host.current);
    input.attachKeys();
    (window as unknown as Record<string, unknown>).__livebox = { engine, session, tracker, input, appStore, flow, settingsStore };
    const unlock = () => {
      // Browsers only allow audible autoplay after a user gesture.
      // Unlock the audio engine and explicitly resume the menu track on the
      // first interaction anywhere in the app, not only when PLAY is pressed.
      audio.init();
      const currentScreen = appStore.get().screen;
      audio.setMusic(currentScreen === "playing" || currentScreen === "paused" ? "game" : "menu");
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [showLoading]);

  useEffect(() => {
    const syncFullscreen = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);

  useEffect(() => {
    document.documentElement.style.fontSize = 16 * ui + "px";
    document.documentElement.classList.toggle("hc", hc);
    document.documentElement.classList.toggle("rm", rm);
  }, [ui, hc, rm]);

  useEffect(() => {
    audio.setMusic(screen === "playing" || screen === "paused" || screen === "calibration" ? (screen === "calibration" ? "menu" : "game") : "menu");
  }, [screen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = appStore.get().screen;
      if (e.key === "Escape" || (e.key.toLowerCase() === "p" && (s === "playing" || s === "paused"))) {
        e.preventDefault();
        if (s === "playing") pauseGame();
        else if (s === "paused") resumeGame();
        else if (s === "select") go("menu");
        else if (s === "settings") closeSettings();
        else if (s === "stats") go(appStore.get().settingsFrom === "results" ? "results" : "menu");
        else if (s === "calibration") {
          if (appStore.get().calOnly) {
            appStore.set({ calOnly: false });
            go(appStore.get().settingsFrom === "calibration" ? "menu" : appStore.get().settingsFrom);
          } else exitToMenu();
        } else if (s === "results") exitToMenu();
      }
    };
    const onHide = () => {
      if (document.hidden && appStore.get().screen === "playing") pauseGame();
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, []);

  return (
    <div className="livebox-app-shell relative w-full overflow-hidden bg-[#03060d] text-white">
      <div ref={host} className="absolute inset-0" />
      {showLoading && <LoadingScreen onComplete={finishLoading} />}
      {showAuthGate && <AuthGate onAuthenticated={finishAuth} onContinueOffline={finishAuth} />}
      <div className="livebox-ui-theme">
        {gpuWarn && <div role="alert" className="absolute left-1/2 top-3 z-[100000] w-[min(92vw,560px)] -translate-x-1/2 border border-white/30 bg-black/95 px-4 py-3 text-center text-xs leading-relaxed text-white shadow-2xl">{gpuWarn}<button type="button" className="ml-3 border border-white/50 px-3 py-1 font-bold tracking-widest" onClick={() => window.location.reload()}>RELOAD</button></div>}
        {screen === "menu" && <Menu />}
        {screen === "select" && <SelectPanel />}
        {screen === "calibration" && <Calibration />}
        {(screen === "playing" || screen === "paused") && <Hud />}
        {screen === "paused" && <Pause />}
        {screen === "results" && <Results />}
        {screen === "stats" && <Stats />}
        {screen === "settings" && <Settings />}
      </div>
      <div className={`livebox-mobile-fullscreen ${screen === "menu" ? "is-menu" : ""} ${screen === "playing" || screen === "paused" ? "is-game" : ""}`}>
        <button
          type="button"
          onClick={toggleFullscreen}
          aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
        >
          {isFullscreen ? (
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3v6H3M15 3v6h6M9 21v-6H3m12 6v-6h6" /></svg>
          ) : (
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3" /></svg>
          )}
        </button>
        {fullscreenMessage && <span className="livebox-fullscreen-message" role="status">{fullscreenMessage}</span>}
      </div>
      <div
        className="livebox-copyright"
        aria-label="Copyright notice"
      >
        © 2026 KIWAMI. All rights reserved.
      </div>
    </div>
  );
}
