import {
  AnimationMixer,
  AnimationClip,
  Object3D,
  LoopOnce,
  LoopRepeat,
  type AnimationAction,
} from "three";
export type Punch =
  "JabL" | "CrossR" | "HookL" | "HookR" | "UppercutL" | "UppercutR";
export type Motion =
  Punch | "Guard" | "Duck" | "Block" | "Lean" | "Crouch" | "Walk" | "Step";
export class BoxerAnimationController {
  readonly mixer: AnimationMixer;
  active!: AnimationAction;
  motion: Motion = "Guard";
  private recover = false;
  constructor(
    root: Object3D,
    readonly clips: AnimationClip[],
  ) {
    this.mixer = new AnimationMixer(root);
    this.mixer.addEventListener("finished", (e) => {
      if (e.action === this.active) this.recover = true;
    });
    this.play("Guard");
  }
  play(name: Motion, repeat = name === "Guard", fade = 0.075) {
    const clip = this.clips.find((c) => c.name === name);
    if (!clip) throw Error(`Missing clip: ${name}`);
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
