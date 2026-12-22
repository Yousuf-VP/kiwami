import type { SessionEvent } from "./session";
import { settingsStore } from "./store";
import punch1 from "../../../assets/punch1.mp3?url";
import punch2 from "../../../assets/punch2.mp3?url";
import punch3 from "../../../assets/punch3.mp3?url";
import block from "../../../assets/block1.mp3?url";
import dodge from "../../../assets/dodge1.mp3?url";
import start from "../../../assets/start.mp3?url";
import start2 from "../../../assets/start2.mp3?url";

type Cue = "punch" | "block" | "dodge" | "start";

class Commentary {
  private player?: HTMLAudioElement;
  private nextAt = 0;
  private started = false;

  private play(cue: Cue) {
    const { commentary, mute, master, sfx } = settingsStore.get();
    const now = performance.now();
    if (typeof Audio === "undefined" || !commentary || mute || !master || !sfx || now < this.nextAt) return;
    const src = cue === "punch"
      ? ([punch1, punch2, punch3][Math.floor(Math.random() * 3)])
      : cue === "block" ? block : cue === "dodge" ? dodge : ([start, start2][Math.floor(Math.random() * 2)]);
    const player = this.player ??= new Audio();
    if (!player.paused && !player.ended) return;
    player.src = src;
    player.volume = Math.min(1, Math.max(0, master * sfx));
    this.nextAt = now + (cue === "start" ? 0 : 420);
    void player.play().catch(() => { /* Browser audio requires user interaction. */ });
  }

  say(event: SessionEvent) {
    switch (event.t) {
      case "attack":
      case "hit":
        this.play("punch");
        break;
      case "defend":
        this.play(event.action === "Block" ? "block" : "dodge");
        break;
      case "resolve":
      case "slip":
        if (event.t === "slip" || event.ok) this.play("dodge");
        break;
      case "phase":
        if (event.phase === "countdown" && event.round === 1 && !this.started) {
          this.started = true;
          this.play("start");
        }
        if (event.phase === "idle") this.started = false;
        break;
    }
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
