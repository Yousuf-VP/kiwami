import {
  AnimationMixer,
  AnimationClip,
  Object3D,
  LoopOnce,
  LoopRepeat,
  type AnimationAction,
} from "three";

export type Punch =
  | "JabL" | "CrossR" | "HookL" | "HookR" | "UppercutL" | "UppercutR";
export type Motion =
  Punch | "Guard" | "Duck" | "Block" | "Lean" | "Crouch" | "Walk" | "Step";

const CLIP_ALIASES: Partial<Record<Motion, string>> = {
  JabL: "Jab",
  CrossR: "Cross",
  HookL: "Jab",
  HookR: "Cross",
  UppercutL: "Jab",
  UppercutR: "Cross",
  Crouch: "Duck",
  Walk: "Weight shift",
  Step: "Stance adjustment",
};

export class BoxerAnimationController {
  readonly mixer: AnimationMixer;
  active!: AnimationAction;
  motion: Motion = "Guard";
  private recover = false;
  private leanRight = false;

  constructor(root: Object3D, readonly clips: AnimationClip[]) {
    this.mixer = new AnimationMixer(root);
    this.mixer.addEventListener("finished", (e) => {
      if (e.action === this.active) this.recover = true;
    });
    this.play("Guard");
  }

  private resolveClip(name: Motion) {
    if (name === "Lean") {
      this.leanRight = !this.leanRight;
      const directional = this.leanRight ? "Right lean" : "Left lean";
      return this.clips.find((clip) => clip.name === directional);
    }
    const exact = this.clips.find((clip) => clip.name === name);
    if (exact) return exact;
    const alias = CLIP_ALIASES[name];
    return alias ? this.clips.find((clip) => clip.name === alias) : undefined;
  }

  play(name: Motion, repeat = name === "Guard", fade = 0.075) {
    const clip = this.resolveClip(name);
    if (!clip) throw Error(`Missing clip for motion: ${name}`);
    const previous = this.active;
    this.active = this.mixer
      .clipAction(clip)
      .reset()
      .setLoop(repeat ? LoopRepeat : LoopOnce, repeat ? Infinity : 1);
    this.active.clampWhenFinished = true;
    this.active.setEffectiveWeight(1).play();
    if (previous && previous !== this.active) {
      if (fade > 0) this.active.crossFadeFrom(previous, fade, false);
      else previous.stop();
    }
    this.recover = false;
    this.motion = name;
    this.mixer.update(0);
  }

  update(dt: number) {
    this.mixer.update(dt);
    if (this.recover) this.play("Guard");
  }

  dispose() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.mixer.getRoot());
  }
}
