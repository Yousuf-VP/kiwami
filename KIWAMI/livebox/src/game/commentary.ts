/// <reference types="vite/client" />
import type { SessionEvent } from "./session";
import { settingsStore } from "./store";

// Inline the performances into the standalone build so the same audio works
// on every host without relying on installed voices or a separate audio CDN.
const clips = import.meta.glob<string>("./commentary-clips/*.mp3", {
  eager: true, query: "?inline", import: "default",
});
type Cue = "left" | "right" | "power" | "block" | "evade" | "duck" | "dodge" | "guard" | "crowd" | "bell";
function cueFor(event: SessionEvent): Cue | undefined {
  switch (event.t) {
    case "hit": return event.power > 1.05 ? "power" : event.hand === "L" ? "left" : "right";
    case "defend": return event.action === "Block" ? "block" : event.action === "Duck" ? "duck" : "evade";
    case "resolve": return event.ok ? "dodge" : undefined;
    case "guardHeld": return "guard";
    case "cheer": return event.s > 1.2 ? "crowd" : undefined;
    case "phase": return event.phase === "work" ? "bell" : undefined;
  }
}

class Commentary {
  private player?: HTMLAudioElement;
  private nextAt = 0;

  get available() { return typeof Audio !== "undefined"; }

  say(event: SessionEvent) {
    const cue = cueFor(event);
    if (cue) this.play(cue);
  }

  preview() {
    this.stop();
    this.play("crowd");
  }

  private play(cue: Cue) {
    const { commentary, mute, master, sfx } = settingsStore.get();
    const now = performance.now();
    if (!this.available || !commentary || mute || !master || !sfx || now < this.nextAt) return;
    const src = clips[`./commentary-clips/${cue}.mp3`];
    if (!src) return;
    const player = this.player ??= new Audio();
    // No queue: the line either fits this moment or is skipped.
    if (!player.paused && !player.ended) return;
    player.src = src;
    player.volume = Math.min(1, Math.max(0, master * sfx));
    this.nextAt = now + (cue === "bell" ? 1200 : 2200);
    void player.play().catch(() => { /* Autoplay may require the Test commentary button. */ });
  }

  stop() {
    if (this.player && !this.player.paused) {
      this.player.pause();
      this.player.currentTime = 0;
    }
    this.nextAt = 0;
  }
}

export const commentary = new Commentary();
settingsStore.subscribe(() => {
  const s = settingsStore.get();
  if (!s.commentary || s.mute || !s.master || !s.sfx) commentary.stop();
});
