import type { SessionEvent } from "./session";
import { settingsStore } from "./store";

const lines = {
  left: ["The left lands clean.", "Good contact with the left."],
  right: ["The right gets through.", "A clean right hand."],
  power: ["That one lands with authority.", "A heavy shot gets through."],
  block: ["Blocked by the opponent.", "That shot stays on the gloves."],
  evade: ["The opponent slips the punch.", "The opponent dodges that shot."],
  duck: ["The opponent ducks under it.", "The opponent gets low in time."],
  dodge: ["Nice dodge. That shot misses.", "Good movement to avoid the punch."],
  guard: ["Good discipline keeping the guard up.", "The gloves stay high."],
} as const;

type Cue = keyof typeof lines;
function cueFor(event: SessionEvent): Cue | undefined {
  switch (event.t) {
    case "hit": return event.power > 1.05 ? "power" : event.hand === "L" ? "left" : "right";
    case "defend": return event.action === "Block" ? "block" : event.action === "Duck" ? "duck" : "evade";
    case "resolve": return event.ok ? "dodge" : undefined;
    case "guardHeld": return "guard";
  }
}

class Commentary {
  private current?: SpeechSynthesisUtterance;
  private nextAt = 0;
  private lineIndex: Partial<Record<Cue, number>> = {};

  get available() {
    return typeof window !== "undefined" && !!window.speechSynthesis && typeof SpeechSynthesisUtterance === "function";
  }

  say(event: SessionEvent) {
    const cue = cueFor(event);
    if (cue) this.play(cue);
  }

  preview() { this.play("right"); }

  private play(cue: Cue) {
    const { commentary, mute, master, sfx } = settingsStore.get();
    const now = performance.now();
    if (!this.available || !commentary || mute || !master || !sfx || this.current || now < this.nextAt) return;
    const speech = window.speechSynthesis;
    if (speech.speaking || speech.pending) return;
    // Never queue a call: it would describe an action that already happened.
    const choices = lines[cue];
    const index = this.lineIndex[cue] ?? 0;
    this.lineIndex[cue] = (index + 1) % choices.length;
    const utterance = new SpeechSynthesisUtterance(choices[index]);
    utterance.lang = "en";
    const english = speech.getVoices().filter(v => /^en(?:-|$)/i.test(v.lang));
    const voice = english.find(v => v.localService && /\b(daniel|oliver|alex|david|george|guy|aaron|male)\b/i.test(v.name))
      ?? english.find(v => v.localService) ?? english[0];
    if (voice) utterance.voice = voice;
    utterance.rate = 0.96;
    utterance.pitch = 0.62;
    utterance.volume = Math.min(1, Math.max(0, master * sfx));
    utterance.onend = utterance.onerror = () => {
      if (this.current === utterance) this.current = undefined;
    };
    this.current = utterance;
    this.nextAt = now + 2200;
    try { speech.speak(utterance); }
    catch { this.current = undefined; }
  }

  stop() {
    if (!this.current) return;
    this.current = undefined;
    this.nextAt = 0;
    if (this.available) window.speechSynthesis.cancel();
  }
}

export const commentary = new Commentary();
settingsStore.subscribe(() => {
  const s = settingsStore.get();
  if (!s.commentary || s.mute || !s.master || !s.sfx) commentary.stop();
});
