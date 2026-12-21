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
    const introStartedAt = performance.now();
    const finishIntro = () => {
      const remaining = Math.max(0, 2200 - (performance.now() - introStartedAt));
      window.setTimeout(() => { if (!cancelled) finishIntro(); }, remaining);
    };

    let cancelled = false;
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
    renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;opacity:0;transition:opacity 260ms ease";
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
      if (cancelled || groups.length === 0) return;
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
            fadeTimer = window.setTimeout(() => { if (!cancelled) onComplete(); }, 260);
          }
        }, 270);
      }, 1450);
    };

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
        showRoster();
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
      window.removeEventListener("resize", resize);
      for (const fighter of fighters) fighter.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [onComplete]);

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 1000, overflow: "hidden", background: "#000", color: "#fff" }}>
      <div ref={mountRef} style={{ position: "absolute", inset: 0 }} />
      <div style={{
        position: "absolute", top: "7%", left: 0, right: 0, textAlign: "center",
        fontFamily: "Impact, 'Arial Narrow', sans-serif", fontSize: "clamp(3.4rem, 9vw, 7.5rem)",
        fontWeight: 900, letterSpacing: ".16em", lineHeight: 1, color: "#fff",
        textShadow: "0 5px 28px rgba(255,255,255,.12)", pointerEvents: "none"
      }}>LIVEBOX</div>
    </div>
  );
}
