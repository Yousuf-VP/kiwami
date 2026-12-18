import { appStore, go, settingsStore, type ModeId } from "./store";
import { session } from "./session";
import { input } from "./input";
import { tracker } from "./tracking";
import { audio } from "./audio";

/** Entry from the mode-select screen. Camera modes go through calibration first. */
export function startMode(mode: ModeId) {
  audio.start();
  appStore.set({ mode, calOnly: false });
  if (appStore.get().fallbackKeyboard) {
    beginSession();
    return;
  }
  void tracker.start(settingsStore.get().cameraId || undefined);
  go("calibration");
}

export function beginSession() {
  const app = appStore.get();
  input.setSource(app.fallbackKeyboard ? "keyboard" : "camera");
  tracker.markCalibrated();
  appStore.set({ screen: "playing", result: null });
  session.start(app.mode, settingsStore.get().difficulty);
  audio.setMusic("game");
}

export function pauseGame() {
  if (appStore.get().screen !== "playing") return;
  session.pause();
  go("paused");
  audio.back();
}
export function resumeGame() {
  session.resume();
  go("playing");
  audio.click();
}
export function finishNow() {
  session.finish();
  audio.setMusic("menu");
}
export function exitToMenu() {
  session.quit();
  tracker.stop();
  appStore.set({ screen: "menu", fallbackKeyboard: appStore.get().fallbackKeyboard });
  audio.setMusic("menu");
}
export function playAgain() {
  audio.start();
  if (appStore.get().fallbackKeyboard || tracker.running) beginSession();
  else startMode(appStore.get().mode);
}
export function openSettings(from = appStore.get().screen) {
  appStore.set({ settingsFrom: from, screen: "settings" });
}
export function closeSettings() {
  const from = appStore.get().settingsFrom;
  go(from === "settings" ? "menu" : from);
}
