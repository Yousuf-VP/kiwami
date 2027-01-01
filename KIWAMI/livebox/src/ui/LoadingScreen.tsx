import { useEffect, useRef } from "react";
import * as THREE from "three";
import { loadBoxer } from "../boxer-kit/boxer-model";

const ROSTER = ["boxer1.glb", "boxer2.glb", "boxer3.glb", "boxer4.glb"];

type LoadedFighter = Awaited<ReturnType<typeof loadBoxer>>;

export default function LoadingScreen({ onComplete }: { onComplete: () => void }) {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    document.getElementById("livebox-boot-splash")?.remove();
    let cancelled = false;
    let studioFinished = false;
    let studioTimer = 0;
    let completionStarted = false;
    let watchdogTimer = 0;
    const introStartedAt = performance.now();
    const completeWithFade = () => {
      if (cancelled || completionStarted) return;
      window.clearTimeout(watchdogTimer);
      completionStarted = true;
      mount.parentElement?.classList.add("is-exiting");
      window.setTimeout(() => { if (!cancelled) onComplete(); }, 850);
    };
    const finishIntro = () => {
      const remaining = Math.max(0, 3000 - (performance.now() - introStartedAt));
      window.setTimeout(completeWithFade, remaining);
    };
    // Never let a stalled model download keep the startup overlay mounted forever.
    watchdogTimer = window.setTimeout(() => {
      console.warn("[LIVEBOX] Startup model loading timed out; continuing with the game UI.");
      finishIntro();
    }, 12000);

    let frame = 0;
    let cycleTimer = 0;
    let current = 0;
    let fadeTimer = 0;
    const fighters: LoadedFighter[] = [];
    const groups: THREE.Group[] = [];
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);
    const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 100);
    camera.position.set(0, 1.5, 4.35);
    camera.lookAt(0, 1.05, 0);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x202020, 2.1));
    const key = new THREE.DirectionalLight(0xffffff, 3.2);
    key.position.set(-3, 5, 4);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xb8c8ff, 1.8);
    rim.position.set(3, 3, -3);
    scene.add(rim);

    // Mobile browsers have tight WebGL context budgets. The startup roster renderer
    // is only decorative; skip this second context on phones so the main game
    // renderer can initialize cleanly after the intro.
    if (matchMedia("(pointer: coarse)").matches || innerWidth < 720) {
      console.info("[LIVEBOX] Mobile startup: skipped decorative WebGL showcase; reserving the GPU context for gameplay.");
      finishIntro();
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: !matchMedia("(pointer: coarse)").matches, alpha: false });
    } catch (error) {
      console.error("[LIVEBOX] Loading-screen WebGL unavailable:", error);
      console.warn("[LIVEBOX] Using 2D startup fallback because WebGL is unavailable.");
      finishIntro();
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(mount.clientWidth || innerWidth, mount.clientHeight || innerHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;opacity:0;transition:opacity 700ms cubic-bezier(.22,.7,.2,1)";
    mount.appendChild(renderer.domElement);

    const resize = () => {
      if (!mount || cancelled) return;
      const width = mount.clientWidth || innerWidth;
      const height = mount.clientHeight || innerHeight;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      camera.position.z = width / height < 0.75 ? 5.25 : 4.35;
    };
    window.addEventListener("resize", resize);

    const clock = new THREE.Clock();
    const render = () => {
      if (cancelled) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const active = groups[current];
      if (active) {
        const animation = fighters[current]?.animation;
        animation?.update(dt);
        active.rotation.y = Math.sin(clock.elapsedTime * 0.32) * 0.035;
      }
      renderer.render(scene, camera);
      frame = requestAnimationFrame(render);
    };
    render();

    const showRoster = () => {
      if (cancelled || !studioFinished || groups.length === 0) return;
      groups.forEach((group, index) => { group.visible = index === current; });
      requestAnimationFrame(() => { if (!cancelled) renderer.domElement.style.opacity = "1"; });
      cycleTimer = window.setTimeout(() => {
        if (cancelled) return;
        renderer.domElement.style.opacity = "0";
        fadeTimer = window.setTimeout(() => {
          if (cancelled) return;
          current += 1;
          if (current < groups.length) {
            showRoster();
          } else {
            // Fade the final fighter out before opening the menu.
            fadeTimer = window.setTimeout(completeWithFade, 700);
          }
        }, 270);
      }, 1450);
    };

    studioTimer = window.setTimeout(() => {
      if (cancelled) return;
      studioFinished = true;
      mount.querySelector(".livebox-studio-intro")?.classList.add("is-done");
      if (groups.length) showRoster();
    }, 2850);

    const loadRoster = async () => {
      for (const model of ROSTER) {
        if (cancelled) return;
        try {
          const fighter = await loadBoxer(new URL(`Models/${model}`, document.baseURI).href);
          if (cancelled) {
            fighter.dispose();
            return;
          }
          const bounds = new THREE.Box3().setFromObject(fighter.scene);
          const size = bounds.getSize(new THREE.Vector3());
          const center = bounds.getCenter(new THREE.Vector3());
          fighter.scene.position.x -= center.x;
          fighter.scene.position.z -= center.z;
          fighter.scene.position.y -= bounds.min.y;
          const height = Math.max(size.y, 1);
          const scale = Math.min(1.95 / height, 1.15);
          fighter.scene.scale.setScalar(scale);
          const group = new THREE.Group();
          group.add(fighter.scene);
          group.position.y = -0.12;
          group.visible = false;
          scene.add(group);
          fighters.push(fighter);
          groups.push(group);
          camera.position.y = Math.max(1.15, height * scale * 0.53);
          camera.lookAt(0, height * scale * 0.48, 0);
        } catch (error) {
          console.error(`[LIVEBOX] Loading-screen model failed: ${model}`, error);
        }
      }
      if (cancelled) return;
      if (groups.length) {
        console.info(`[LIVEBOX] Startup showcase ready: ${groups.length}/4 boxer models loaded.`);
        if (studioFinished) showRoster();
      }
      else {
        console.error("[LIVEBOX] No boxer models loaded for the startup showcase. Check /Models/boxer1.glb through /Models/boxer4.glb.");
        finishIntro();
      }
    };

    resize();
    void loadRoster();

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      window.clearTimeout(cycleTimer);
      window.clearTimeout(fadeTimer);
      window.clearTimeout(studioTimer);
      window.clearTimeout(watchdogTimer);
      window.removeEventListener("resize", resize);
      for (const fighter of fighters) fighter.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [onComplete]);

  return (
    <div className="livebox-loading-screen" style={{ position: "fixed", inset: 0, zIndex: 1000, overflow: "hidden", background: "#000", color: "#fff", opacity: 1, transition: "opacity 850ms ease" }}>
      <style>{`@keyframes kwmLogoIn{0%{opacity:0;transform:translateY(18px) scale(.94);filter:blur(12px)}65%{opacity:1;filter:blur(0)}100%{opacity:1;transform:translateY(0) scale(1)}}@keyframes kwmLightSweep{0%{transform:translateX(-130%) skewX(-20deg);opacity:0}25%{opacity:.9}100%{transform:translateX(130%) skewX(-20deg);opacity:0}}@keyframes kwmStudioFade{to{opacity:0;visibility:hidden}}.livebox-studio-intro{position:absolute;inset:0;z-index:4;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;background:#000;overflow:hidden;transition:opacity .8s ease,visibility .8s ease}.livebox-studio-intro:before{content:"";position:absolute;top:0;bottom:0;width:28%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.2),transparent);filter:blur(8px);animation:kwmLightSweep 2.1s .25s ease-in-out both}.livebox-studio-intro img{position:relative;width:clamp(116px,18vw,210px);height:auto;max-height:26vh;object-fit:contain;filter:drop-shadow(0 0 24px rgba(255,255,255,.18));animation:kwmLogoIn 1.2s .25s both}.livebox-studio-intro span{position:relative;font:600 10px/1.4 Inter,Arial,sans-serif;letter-spacing:.48em;color:rgba(255,255,255,.72);text-transform:uppercase;animation:kwmLogoIn 1s .75s both}.livebox-studio-intro.is-done{opacity:0;visibility:hidden;pointer-events:none}.livebox-loading-screen.is-exiting{opacity:0;pointer-events:none}@media(prefers-reduced-motion:reduce){.livebox-studio-intro:before{animation:none}.livebox-studio-intro img,.livebox-studio-intro span{animation:none;opacity:1}}`}</style>
      <div ref={mountRef} style={{ position: "absolute", inset: 0 }} />
      <div className="livebox-studio-intro" aria-label="A KIWAMI Studios production"><img src="/assets/kiwami-logo.png" alt="KIWAMI Studios" /><span>A KIWAMI STUDIOS PRODUCTION</span></div>
      <div style={{
        position: "absolute", top: "7%", left: 0, right: 0, textAlign: "center",
        fontFamily: "Impact, 'Arial Narrow', sans-serif", fontSize: "clamp(3.4rem, 9vw, 7.5rem)",
        fontWeight: 900, letterSpacing: ".16em", lineHeight: 1, color: "#fff",
        textShadow: "0 5px 28px rgba(255,255,255,.12)", pointerEvents: "none"
      }}>LIVEBOX</div>
    </div>
  );
}
