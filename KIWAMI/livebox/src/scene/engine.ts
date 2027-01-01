import * as THREE from "three";
import { Arena, type QualityCfg } from "./arena";
import { Boxer } from "./boxer";
import { PlayerArms } from "./playerArms";
import { Particles, TargetMarkers } from "./fx";
import { RING } from "./ring";
import { appStore, hudStore, settingsStore, type Graphics } from "../game/store";
import { input } from "../game/input";
import { session, type SessionEvent } from "../game/session";
import { audio } from "../game/audio";
import { commentary } from "../game/commentary";
import { OpponentInjuries } from "./opponentInjuries";
import { RealisticOpponent } from "./realisticOpponent";

const TIERS: Record<Exclude<Graphics, "auto">, QualityCfg & { pr: number }> = {
  // Keep edge smoothing enabled at every tier. Auto mode reduces arena effects
  // before lowering render resolution, preserving a crisp image on phones.
  low: { shadow: 0, crowd: 260, sweeps: false, dust: false, pr: 1.0 },
  medium: { shadow: 1024, crowd: 620, sweeps: true, dust: true, pr: 1.15 },
  high: { shadow: 1536, crowd: 900, sweeps: true, dust: true, pr: 1.5 },
};

const isMobile = () => matchMedia("(pointer: coarse)").matches || innerWidth < 720;

class Engine {
  renderer!: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(55, 1, 0.05, 150);
  arena!: Arena;
  boxer = new Boxer();
  realistic = new RealisticOpponent();
  private fallbackInjuries = new OpponentInjuries(this.boxer.faceMesh, [], false, Math.random, this.scene);
  arms = new PlayerArms();
  fx = new Particles();
  markers = new TargetMarkers();
  container: HTMLElement | null = null;
  ok = false;
  private dcam: THREE.Object3D = new THREE.PerspectiveCamera();
  private clock = new THREE.Timer();
  private time = 0;
  private lastScreen = "";
  private screenT = 0;
  private lamb = 3;
  private fov = 55;
  private offX = 0;
  private fpBlend = 0;
  private tier: "low" | "medium" | "high" = "medium";
  private scale = 1;
  private adaptiveScaleT = 0;
  private fpsAcc = 0;
  private fpsN = 0;
  private fpsT = 0;
  private goodT = 0;
  private perfT = 0;
  private tmpV = new THREE.Vector3();
  private tmpV2 = new THREE.Vector3();
  private cameraTarget = new THREE.Vector3();
  private previousCameraQuaternion = new THREE.Quaternion();
  private desiredCameraQuaternion = new THREE.Quaternion();
  private lastPixelRatio = 0;
  private cheerSfxT = 0;
  private camLean = 0;
  private punchShake = 0;
  private punchShakeAge = 0;
  private punchShakeSide = 1;
  private camDuck = 0;
  private stepT = 0;
  private stepSide: -1 | 1 = 1;
  private fpsShown = 60;
  private selectorStageOnly = false;
  private arenaBackground: THREE.Color | THREE.Texture | null = null;
  private arenaFog: THREE.Fog | THREE.FogExp2 | null = null;
  private selectorVisibility = new Map<THREE.Object3D, boolean>();
  private selectorBackground: THREE.Texture | null = null;
  private cinematicShade: HTMLDivElement | null = null;
  private cinematicShadeVisible = false;
  private arenaGameplayMode = false;
  private selectorModelRequested = "";

  mount(container: HTMLElement) {
    if (this.container === container && this.renderer) return;
    const mobile = isMobile();
    try {
      // Keep one conservative WebGL context on phones. Startup is GPU-free.
      this.renderer = new THREE.WebGLRenderer({
        antialias: !mobile,
        powerPreference: "default",
        alpha: true,
        failIfMajorPerformanceCaveat: false,
      });
    } catch (e) {
      this.container = null;
      const reason = e instanceof Error ? e.message : String(e);
      appStore.set({ gpuWarn: "LIVEBOX could not create its 3D graphics context. Close other graphics-heavy tabs and reload. Details: " + reason });
      console.error("[LIVEBOX] WebGL renderer creation failed:", e);
      return;
    }
    this.container = container;
    const r = this.renderer;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.92;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none";
    container.appendChild(r.domElement);
    let contextLost = false;
    const runFrame = () => {
      if (contextLost) return;
      try {
        this.frame();
      } catch (error) {
        r.setAnimationLoop(null);
        appStore.set({ gpuWarn: "LIVEBOX stopped after a 3D rendering error. Reload the page to rebuild the scene." });
        console.error("[LIVEBOX] Unhandled 3D frame error:", error);
      }
    };
    r.domElement.addEventListener("webglcontextlost", (event: Event) => {
      event.preventDefault();
      contextLost = true;
      r.setAnimationLoop(null);
      appStore.set({ gpuWarn: "LIVEBOX 3D graphics were paused because the browser reset the GPU context. Wait for recovery or reload the page." });
      console.error("[LIVEBOX] WebGL context lost.");
    });
    r.domElement.addEventListener("webglcontextrestored", () => {
      contextLost = false;
      appStore.set({ gpuWarn: "" });
      r.setAnimationLoop(runFrame);
      console.info("[LIVEBOX] WebGL context restored; rendering resumed.");
    });
    const cinematic = document.createElement("div");
    cinematic.setAttribute("aria-hidden", "true");
    cinematic.className = "livebox-cinematic-shade";
    cinematic.style.cssText = "position:absolute;inset:0;z-index:20;pointer-events:none;isolation:isolate;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 42%,rgba(0,0,0,0.18) 72%,rgba(0,0,0,0.42) 100%),linear-gradient(180deg,rgba(0,0,0,0.16),transparent 30%,transparent 70%,rgba(0,0,0,0.22));opacity:0;transition:opacity .18s ease;will-change:opacity;";
    this.cinematicShade = cinematic;
    container.appendChild(cinematic);
    this.arena = new Arena(this.scene, r);
    this.arenaBackground = this.scene.background as THREE.Color | THREE.Texture | null;
    this.arenaFog = this.scene.fog;
    // Load the user-provided selector backdrop independently of the arena.
    new THREE.TextureLoader().load("/assets/backdrop.jpg", (texture) => {
      texture.colorSpace = THREE.SRGBColorSpace;
      this.selectorBackground = texture;
      if (this.selectorStageOnly) this.scene.background = texture;
    }, undefined, (error) => console.warn("[LIVEBOX] Selector backdrop failed to load; using black fallback:", error));
    // boxer
    this.boxer.root.position.set(0, RING.platY, this.boxer.baseZ);
    this.scene.add(this.boxer.root);
    // Keep the procedural legacy boxer out of the character showcase.
    // The selected GLB is loaded on demand when the menu/game screen determines
    // the active difficulty, avoiding a flash of the old raw figure.
    // camera + first person arms
    this.scene.add(this.camera);
    this.camera.add(this.arms.group);
    void this.arms.load().catch((error) => console.error("LIVEBOX player arm GLB failed to load; keeping tracked fallback:", error));
    this.scene.add(this.fx.points, this.markers.group);
    // First-person gloves are gameplay-only; menus use the arena presentation.
    this.arms.setVisible(false);
    this.camera.position.set(0, RING.platY + 1.65, 1.8);
    this.dcam.position.copy(this.camera.position);

    // Start phones at balanced quality instead of forcing the visibly rough Low tier.
    // Auto mode can still step down if measured frame rate requires it.
    this.tier = mobile ? "low" : "medium";
    this.applyQuality();
    settingsStore.subscribe(() => this.applyQuality());
    this.resize();
    window.addEventListener("resize", () => this.resize());
    session.on = (e) => this.onEvent(e);
    this.ok = true;
    this.clock.connect(document);
    r.setAnimationLoop(runFrame);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) this.clock.update();
    });
  }

  /* ---------- quality ---------- */
  private cfg() {
    const g = settingsStore.get().graphics;
    return TIERS[g === "auto" ? this.tier : g];
  }
  private applyQuality() {
    if (!this.renderer) return;
    const g = settingsStore.get().graphics;
    const c = this.cfg();
    this.arena.setQuality(c, this.renderer);
    // Never dynamically undersample below native resolution: that made the
    // scene look soft on low-end devices. Auto mode changes scene effects and
    // shadow cost instead, while keeping a crisp 1x minimum render buffer.
    const mobile = isMobile();
    // Cap supersampling on phones to avoid a large GPU cost while retaining
    // more than native CSS resolution in Medium/High when the device permits.
    const deviceCap = mobile ? 1.25 : 1.5;
    const dpr = Math.min(window.devicePixelRatio || 1, c.pr, deviceCap);
    const nextPixelRatio = Math.max(0.7, dpr * (settingsStore.get().adaptiveResolution ? this.scale : 1));
    if (Math.abs(nextPixelRatio - this.lastPixelRatio) > 0.001) {
      this.lastPixelRatio = nextPixelRatio;
      this.renderer.setPixelRatio(nextPixelRatio);
    }
    this.resize();
    appStore.set({ perf: { ...appStore.get().perf, quality: g === "auto" ? `AUTO·${this.tier.toUpperCase()}` : g.toUpperCase(), scale: Math.round(nextPixelRatio * 100) / 100 } });
  }
  private adapt(dt: number) {
    const s = settingsStore.get();
    this.fpsAcc += 1 / Math.max(dt, 1e-4);
    this.fpsN++;
    this.fpsT += dt;
    if (this.fpsT < 1.5) return;
    const fps = this.fpsAcc / this.fpsN;
    this.fpsShown = fps;
    this.fpsAcc = this.fpsN = 0;
    this.fpsT = 0;
    if (s.adaptiveResolution) {
      if (fps < 44) {
        this.goodT = 0;
        this.adaptiveScaleT = 0;
        const next = Math.max(0.72, this.scale - 0.08);
        if (next !== this.scale) { this.scale = next; this.applyQuality(); }
      } else if (fps > 56) {
        this.goodT += 1.5;
        this.adaptiveScaleT += 1.5;
        if (this.adaptiveScaleT >= 6 && this.scale < 1) {
          this.scale = Math.min(1, this.scale + 0.04);
          this.adaptiveScaleT = 0;
          this.applyQuality();
        }
      } else {
        this.goodT = 0;
        this.adaptiveScaleT = 0;
      }
    }
    if (s.graphics !== "auto") return;
    if (fps < 46) {
      this.goodT = 0;
      if (this.tier !== "low") {
        this.tier = TIER_ORDER[TIER_ORDER.indexOf(this.tier) - 1];
        this.applyQuality();
      }
    } else if (fps > 56) {
      this.goodT += 1.5;
      if (this.goodT > 9) {
        this.goodT = 0;
        if (this.tier !== "high") {
          this.tier = TIER_ORDER[TIER_ORDER.indexOf(this.tier) + 1];
          this.applyQuality();
        }
      }
    } else this.goodT = 0;
  }

  resize() {
    if (!this.container || !this.renderer) return;
    const w = this.container.clientWidth || innerWidth;
    const h = this.container.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.updateView(true);
  }
  private updateView(force = false) {
    const w = this.container?.clientWidth || innerWidth;
    const h = this.container?.clientHeight || innerHeight;
    this.camera.fov = this.fov;
    // portrait: widen FOV so the ring stays in frame
    if (w / h < 1) this.camera.fov = this.fov * (1 + (1 - w / h) * 0.6);
    if (Math.abs(this.offX) > 0.001 || force) {
      if (Math.abs(this.offX) > 0.001) this.camera.setViewOffset(w, h, -w * this.offX, 0, w, h);
      else this.camera.clearViewOffset();
    }
    this.camera.updateProjectionMatrix();
  }

  private resetInjuries() {
    this.fallbackInjuries.reset();
    this.realistic.injuries?.reset();
  }

  /* ---------- session events ---------- */
  private onEvent(e: SessionEvent) {
    commentary.say(e);
    const b = this.boxer;
    const rm = settingsStore.get().reducedMotion;
    switch (e.t) {
      case "attack":
        this.arms.triggerMove(e.hand, e.style);
        // Short alternating lead-foot lunge, shared by keyboard and camera punches.
        this.stepT = 0.24;
        this.stepSide = this.stepSide === 1 ? -1 : 1;
        b.punch(e.hand, e.style, e.windup, e.strike, e.style === "hook" ? 1.05 : 1);
        this.realistic.play(e.style === "hook" ? (e.hand === "L" ? "HookL" : "HookR") : e.hand === "L" ? "JabL" : "CrossR");
        break;
      case "open":
        b.openT = 1;
        break;
      case "closeGuard":
        b.openT = 0;
        break;
      case "resolve":
        if (e.ok) {
          this.arena.crowd.react(0.4);
          audio.whoosh();
        } else {
          this.arena.crowd.react(0.5);
        }
        break;
      case "hit": {
        // Play the matching first-person glove animation when a punch is accepted.
        this.arms.triggerPunch(e.hand, e.power);
        if (!rm) {
          this.punchShake = 0.3 + 0.7 * THREE.MathUtils.clamp(e.power, 0, 1);
          this.punchShakeAge = 0;
          this.punchShakeSide = e.hand === "L" ? -1 : 1;
        }
        b.flinch(0.55 + Math.min(1, e.power) * 0.5);
        if (settingsStore.get().impactEffects) {
          const injuries = this.realistic.ready ? this.realistic.injuries : this.fallbackInjuries;
          injuries?.setQuality(this.cfg().shadow === 0);
          injuries?.hit(e.power, e.hand, rm);
        }
        this.realistic.hit(e.power, e.hand);
        this.arena.crowd.react(0.25);
        break;
      }
      case "slip":
        b.slip(Math.random() < 0.5 ? -1 : 1, 0.45);
        break;
      case "cheer":
        this.arena.crowd.react(e.s);
        break;
      case "stagger":
        b.stagger(1.3);
        this.realistic.play("Crouch");
        b.openT = 0;
        break;
      case "defend":
        this.realistic.defend(e.action);
        break;
      case "pressure":
        b.punch(Math.random() < 0.5 ? "L" : "R", "straight", 0.18, 0.14, 0.5);
        break;
      case "phase":
        if (e.phase === "countdown" && e.round === 1) this.resetInjuries();
        if (e.phase === "rest") {
          b.openT = 0.35;
          b.moveT = Math.random() < 0.5 ? -0.9 : 0.9;
        }
        if (e.phase === "countdown") {
          b.moveT = 0;
          b.openT = 0;
        }
        break;
      case "victory":
        this.confetti(220);
        this.arena.crowd.react(2);
        break;
    }
  }
  private confetti(n: number) {
    const cols = [0x22d3ee, 0xfb923c, 0xffffff, 0xef4444, 0xffd166];
    for (let i = 0; i < 4; i++) {
      const p = this.tmpV2.set((Math.random() - 0.5) * 4, 6 + Math.random() * 2, -0.7 + (Math.random() - 0.5) * 3);
      this.fx.burst(p, Math.ceil(n / 4), cols[Math.floor(Math.random() * cols.length)], 3, 2.2, 1.8, 1.2);
    }
  }

  /* ---------- camera ---------- */
  private shotPose(screen: string, t: number, pos: THREE.Vector3, target: THREE.Vector3) {
    const rm = settingsStore.get().reducedMotion;
    const tt = rm ? t * 0.25 : t;
    if (screen === "results") {
      const a = tt * 0.2;
      pos.set(Math.sin(a) * 3.3, RING.platY + 1.9, -0.7 + Math.cos(a) * 3.3);
      target.set(0, RING.platY + 1.45, -0.7);
      return;
    }
    if (screen === "calibration") {
      pos.set(Math.sin(tt * 0.1) * 1.5, RING.platY + 1.9, 3.4);
      target.set(0, RING.platY + 1.5, -0.7);
      return;
    }
    if (screen === "select" && appStore.get().category === "play") {
      // Locked-off, tight half-body portrait. The camera is composed around
      // the opponent's upper body (head through waist), not the full ring or
      // full-body character. The UI name remains on the left; boxer fills the
      // right side. This is a fixed shot, not an animated push-in.
      const viewportWidth = this.container?.clientWidth || window.innerWidth;
      const viewportHeight = this.container?.clientHeight || window.innerHeight;
      const portraitPhone = viewportWidth < 760 && viewportHeight > viewportWidth;
      const compactPhone = viewportWidth < 760;
      // On phones, shift the character further right and slightly higher in
      // frame so the centered FIGHT action never covers the model.
      pos.set(portraitPhone ? 2.9 : compactPhone ? 2.72 : 2.55, RING.platY + (portraitPhone ? 1.72 : 1.62), portraitPhone ? 1.5 : 1.18);
      target.set(portraitPhone ? 0.82 : compactPhone ? 0.96 : 1.12, RING.platY + (portraitPhone ? 1.12 : 1.38), -0.4);
      return;
    }
    const D = 11;
    const idx = Math.floor(tt / D) % 4;
    const l = tt % D;
    if (idx === 0) {
      const a = -0.55 + l * 0.05;
      pos.set(Math.sin(a) * 8.4, 3.4, Math.cos(a) * 8.4);
      target.set(0, 2.2, -0.6);
    } else if (idx === 1) {
      pos.set(2.1 + l * 0.07, RING.platY + 1.45, 3.1 - l * 0.04);
      target.set(0, RING.platY + 1.5, -0.7);
    } else if (idx === 2) {
      pos.set(-6.2 + l * 0.22, 7.3 - l * 0.15, 6.8);
      target.set(0, 1.9, 0);
    } else {
      pos.set(-0.8 + l * 0.12, RING.platY + 1.8, 2.3);
      target.set(Math.sin(l * 0.25) * 5, 3.4, -14);
    }
  }

  /* ---------- main loop ---------- */
  private frame() {
    // Skip GPU work while the tab is hidden; update the timer so resume has no giant delta.
    if (document.hidden) {
      this.clock.update();
      return;
    }
    this.clock.update();
    let dt = this.clock.getDelta();
    dt = Math.min(dt, 0.1);
    this.time += dt;
    const set = settingsStore.get();
    const rm = set.reducedMotion;
    const app = appStore.get();
    const screen = app.screen;
    const selectorStageOnly = screen === "select" && app.category === "play";
    if (!selectorStageOnly) this.selectorModelRequested = "";
    if (selectorStageOnly) {
      const difficulty = settingsStore.get().difficulty;
      const experimental = settingsStore.get().experimentalOpponent;
      const selectedModel = experimental === "auto" ? undefined : experimental === "classic" ? "boxer-red.glb" : experimental + ".glb";
      const requestKey = difficulty + ":" + (selectedModel || "auto");
      if (requestKey !== this.selectorModelRequested) {
        this.selectorModelRequested = requestKey;
        void this.realistic.load(this.scene, RING.platY, -0.4, difficulty, selectedModel)
          .catch((error) => console.error("[LIVEBOX] Fighter selector model failed to load:", error));
      }
    }
    const showCinematicShade = screen === "menu" || selectorStageOnly;
    // Reassert the same vignette every frame while on menu/showcase screens.
    // Character GLB swaps must not change the backdrop shading or its opacity.
    if (this.cinematicShade) {
      this.cinematicShadeVisible = showCinematicShade;
      this.cinematicShade.style.opacity = showCinematicShade ? "1" : "0";
      this.cinematicShade.style.zIndex = "20";
    }
    if (selectorStageOnly !== this.selectorStageOnly) {
      this.selectorStageOnly = selectorStageOnly;
      this.scene.background = selectorStageOnly ? (this.selectorBackground ?? new THREE.Color(0x000000)) : this.arenaBackground;
      this.scene.fog = selectorStageOnly ? null : this.arenaFog;
      // Selector gets its darker showcase treatment; menu vignette is
      // toggled independently below so it works on every device size.
      if (selectorStageOnly) {
        // The fighter selector is an isolated character showcase: hide every
        // arena prop, ring, floor, crowd, banner, screen and particle layer.
        // Preserve scene lights, camera and the selected GLB so the model
        // remains fully lit against a genuinely black background.
        this.selectorVisibility.clear();
        for (const child of this.scene.children) {
          this.selectorVisibility.set(child, child.visible);
          child.visible = child === this.camera || child instanceof THREE.Light || child === this.realistic.scene;
        }
      } else {
        // Restore the complete arena exactly as it was before entering select.
        for (const [child, wasVisible] of this.selectorVisibility) {
          if (child.parent === this.scene) child.visible = wasVisible;
        }
        this.selectorVisibility.clear();
      }
    }
    const playing = screen === "playing";
    const inGame = playing || screen === "paused";
    if (this.arenaGameplayMode !== playing) {
      this.arenaGameplayMode = playing;
      this.arena.setGameplayMode(playing);
    }
    // Never show the player's first-person arms in menus, setup, pause or results.
    this.arms.setVisible(playing);
    const b = this.boxer;

    if (screen !== this.lastScreen) {
      const prev = this.lastScreen;
      this.lastScreen = screen;
      this.screenT = 0;
      if (screen === "calibration" || screen === "playing") {
        const opponentDifficulty = screen === "calibration" ? settingsStore.get().difficulty : session.diff;
        const selectedModel = set.experimentalOpponent === "auto" ? undefined : set.experimentalOpponent === "classic" ? "boxer-red.glb" : `${set.experimentalOpponent}.glb`;
        void this.realistic.load(this.scene, RING.platY, -0.4, opponentDifficulty, selectedModel)
          .catch((error) => console.error("LIVEBOX opponent model load failed:", error));
      }
      if (inGame && prev !== "paused" && prev !== "playing") {
        this.lamb = 2.2;
        b.autoIdle = false;
        b.victoryT = 0;
        b.speed = session.oppSpeed;
        this.camLean = this.camDuck = 0;
      }
      if (!inGame) {
        if (screen === "menu" || screen === "select" || screen === "stats") this.resetInjuries();
        b.autoIdle = screen !== "results";
        b.victoryT = screen === "results" ? 1 : 0;
        b.openT = 0;
        b.speed = 1;
        b.moveT = 0;
        b.duckT = 0;
        b.leanT = 0;
        this.markers.group.visible = false;
      }
    }
    this.screenT += dt;
    this.stepT = Math.max(0, this.stepT - dt);
    // sustained camera damping after transition into the ring
    if (inGame) this.lamb += ((this.screenT > 1.8 ? 14 : 2.4) - this.lamb) * Math.min(1, dt * 4);
    else this.lamb += (1.6 - this.lamb) * Math.min(1, dt * 3);

    // input + simulation
    input.update(dt);
    // Drive the realistic first-person arm rig every frame from the active input source.
    const frameInput = input.frame;
    this.arms.update(dt, frameInput.left, frameInput.right, 1, false);
    if (playing) {
      session.update(dt);
      b.speed = session.oppSpeed;
    }
    const f = input.frame;
    if (inGame) {
      // opponent reacts to the player's movement (footwork / mirroring)
      if (playing && session.phase !== "rest") {
        const free = hudStore.get().free;
        b.moveT = f.lean * (free ? 0.55 : 0.28) + (free ? Math.sin(this.time * 0.6) * 0.15 : 0);
        if (free) {
          b.autoIdle = false;
          if (f.duckState && Math.random() < dt * 1.5) b.openT = 0.6;
          else if (!f.duckState) b.openT = Math.max(0, b.openT - dt * 0.8);
        }
      } else if (session.phase === "rest") b.autoIdle = false;
      b.baseZ = -0.4;
    } else {
      b.baseZ = -0.7;
      // Stage the real opponent on the right side of the cinematic selector.
      b.root.position.x = screen === "select" && app.category === "play" ? 1.55 : 0;
    }
    // Menu/showcase screens follow the difficulty saved in Settings. Only an
    // active match uses session.diff, so returning to the main menu cannot
    // leave the previous match's opponent on the arena stage.
    const isMatchScreen = playing || screen === "paused" || screen === "results";
    const selectedDifficulty = isMatchScreen ? session.diff : set.difficulty;
    const difficultyRosterModel = ({ easy: "boxer1.glb", normal: "boxer2.glb", hard: "boxer3.glb", impossible: "boxer4.glb" } as const)[selectedDifficulty];
    // The main-menu arena and cinematic selector always showcase the saved
    // difficulty roster model. Developer overrides are gameplay/testing only.
    const isDifficultyShowcase = screen === "menu" || (screen === "select" && app.category === "play") || screen === "calibration";
    const activeOpponentModel = isDifficultyShowcase || set.experimentalOpponent === "auto"
      ? difficultyRosterModel
      : set.experimentalOpponent === "classic" ? "boxer-red.glb" : `${set.experimentalOpponent}.glb`;
    // Never expose the old procedural/raw boxer while a roster GLB is loading.
    // Keep the currently loaded GLB visible until its replacement is ready, so
    // switching difficulty cannot flash the legacy figure or briefly go blank.
    if (this.realistic.scene) this.realistic.scene.visible = true;
    b.root.visible = false;
    // The legacy procedural boxer is hidden; only simulate it in screens that\n    // still consume its movement/head transforms.\n    if (playing || screen === "results") b.update(dt, this.time);
    if (this.realistic.loadedModel !== activeOpponentModel) {
      // Keep the difficulty metadata passed to the loader aligned with
      // the actual roster model. The main menu uses saved settings; gameplay
      // uses the difficulty locked into the active session.
      const opponentDifficulty = isMatchScreen ? session.diff : set.difficulty;
      void this.realistic.load(this.scene, RING.platY, -0.4, opponentDifficulty, activeOpponentModel)
        .catch((error) => console.error("LIVEBOX opponent model load failed:", error));
    }
    if (this.realistic.ready) {
      // GLB assets can be added after the selector's one-time scene isolation.
      // Reassert visibility so the selected roster model never remains hidden.
      if (selectorStageOnly && this.realistic.scene) {
        // Newly loaded GLB scenes are visible by default. Avoid traversing every
        // mesh and bone on every render frame; the loader handles initial state.
        this.realistic.scene.visible = true;
      }
      // The hidden procedural boxer still runs its own idle simulation in
      // menus. Never use its animated root position to drive the GLB preview:
      // that leaked tiny legacy movements into the selector and made the
      // character visibly jitter. The selector uses a constant stage anchor.
      const previewX = selectorStageOnly ? 1.55 : b.root.position.x;
      const previewZ = selectorStageOnly ? -0.4 : b.root.position.z;
      this.realistic.update(dt, previewX, previewZ);
    }
    if (playing || screen === "results") {
      const injuries = this.realistic.ready ? this.realistic.injuries : this.fallbackInjuries;
      injuries?.setQuality(this.cfg().shadow === 0);
      injuries?.update(dt);
    }

    // marker + camera
    this.markers.update(this.time, playing ? session.target : null, b.headWorld(this.tmpV), this.camera);
    this.updateCamera(dt, screen, inGame, rm);

    // Keep the legacy realistic first-person tracked arms for the player.

    // arena + crowd
    const hud = hudStore.get();
    const base = screen === "results" ? 1.2 : inGame ? 0.45 + Math.min(0.5, hud.combo * 0.04) : 0.55;
    const inten = rm ? Math.min(base, 0.3) : base;
    this.cheerSfxT -= dt;
    const info = inGame
      ? { l1: hud.modeLabel || "LIVE", l2: String(hud.score).padStart(5, "0"), l3: hud.rounds ? `ROUND ${hud.round}/${hud.rounds}` : "FREE TRAINING" }
      : { l1: "WORLD SERIES OF FITNESS", l2: "TONIGHT", l3: "LIVE FROM THE LIVEBOX ARENA" };
    this.arena.update(dt, this.time, inten, info);
    this.fx.update(dt);

    this.renderer.render(this.scene, this.camera);
    this.adapt(dt);
    this.perfT += dt;
    if (this.perfT > 1) {
      this.perfT = 0;
      const p = appStore.get().perf;
      const fps = Math.round(this.fpsShown);
      if (p.fps !== fps) appStore.set({ perf: { ...p, fps } });
    }
  }

  private updateCamera(dt: number, screen: string, inGame: boolean, rm: boolean) {
    const f = input.frame;
    const cam = this.dcam;
    let targetFov = 52;
    let targetOff = 0;
    const wide = (this.container?.clientWidth || innerWidth) > 900;
    const pos = this.tmpV2;
    const tgt = this.cameraTarget;
    let roll = 0;
    // Declare before the screen branch: using this below its declaration
    // triggers a temporal-dead-zone ReferenceError and stops the render loop.
    const lockedSelector = screen === "select" && appStore.get().category === "play";
    if (inGame) {
      // Smooth only the rendered camera response. Input recognition and control values
      // remain untouched; the camera simply follows them with softer body-like inertia.
      const sm = 1 - Math.exp(-dt * 12);
      this.camLean += (f.lean - this.camLean) * sm;
      this.camDuck += (f.duck - this.camDuck) * sm;
      const t = this.time;
      const sway = rm ? 0 : 1;
      const lateral = Math.max(-0.46, Math.min(0.46, this.camLean * 0.44));
      const crouch = Math.max(0, Math.min(0.52, this.camDuck * 0.52));
      const stepProgress = this.stepT > 0 ? 1 - this.stepT / 0.24 : 1;
      const step = this.stepT > 0 ? Math.sin(stepProgress * Math.PI) : 0;
      // Low-amplitude, layered idle motion avoids a perfectly mechanical viewpoint.
      const breathe = Math.sin(t * 1.35) * 0.004 + Math.sin(t * 0.62) * 0.003;
      const drift = Math.sin(t * 0.78 + 0.4) * 0.004;
      pos.set(
        lateral + drift * sway + this.stepSide * step * 0.022,
        RING.platY + 1.62 - crouch + breathe * sway + step * 0.016,
        1.65 + Math.sin(t * 0.58) * 0.004 * sway - step * 0.09
      );
      tgt.set(lateral * 0.42, RING.platY + 1.47 - crouch * 0.4 + breathe * 0.25, -0.55);
      // Keep the horizon composed: only a restrained amount of visual roll.
      roll = -this.camLean * (rm ? 0.03 : 0.08);
      targetFov = 64;
    } else {
      this.shotPose(screen, this.time, pos, tgt);
      targetFov = screen === "results" ? 46 : lockedSelector ? 34 : 50;
      targetOff = lockedSelector ? 0 : wide ? 0.17 : 0;
    }
    // A slightly slower follow on the gameplay camera gives movement a natural settle.
    const followRate = inGame ? 12 : this.lamb;
    const k = lockedSelector ? 1 : 1 - Math.exp(-dt * followRate);
    if (lockedSelector) cam.position.copy(pos);
    else cam.position.lerp(pos, k);
    const prevQ = this.previousCameraQuaternion.copy(cam.quaternion);
    cam.lookAt(tgt);
    cam.rotateZ(roll);
    const desiredQ = this.desiredCameraQuaternion.copy(cam.quaternion);
    if (lockedSelector) cam.quaternion.copy(desiredQ);
    else cam.quaternion.copy(prevQ).slerp(desiredQ, k);
    this.camera.position.copy(cam.position);
    this.camera.quaternion.copy(cam.quaternion);
    // Apply to the rendered camera only, so recoil never feeds the follow rig.
    if (rm || screen !== "playing") this.punchShake = 0;
    if (this.punchShake > 0) {
      const age = this.punchShakeAge;
      const kick = this.punchShake * Math.exp(-age * 22) * Math.sin(age * 61 + 0.8);
      this.camera.translateX(this.punchShakeSide * kick * 0.037);
      this.camera.translateY(kick * 0.022);
      this.camera.rotateZ(this.punchShakeSide * kick * 0.018);
      this.punchShakeAge += dt;
      if (this.punchShakeAge >= 0.22) this.punchShake = 0;
    }
    if (lockedSelector) {
      this.fov = targetFov;
      this.offX = 0;
    } else {
      this.fov += (targetFov - this.fov) * Math.min(1, dt * 2.5);
      this.offX += (targetOff - this.offX) * Math.min(1, dt * 2.5);
    }
    this.updateView(Math.abs(this.offX) < 0.001);
    // first-person blend metric
    this.fpBlend = inGame ? Math.max(0, 1 - cam.position.distanceTo(pos) / 1.5) : Math.max(0, this.fpBlend - dt * 4);
  }
}

export const engine = new Engine();
