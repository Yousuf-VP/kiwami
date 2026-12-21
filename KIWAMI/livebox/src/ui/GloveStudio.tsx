import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const ITEMS = [
  ["dragonfire","DRAGONFIRE","#ff2818","LEGENDARY"],["phantom","PHANTOM","#ae51ff","EPIC"],
  ["frostbite","FROSTBITE","#7ddaff","EPIC"],["inferno","INFERNO","#ff671a","LEGENDARY"],
  ["venom","VENOM","#20ea85","EPIC"],["golden-titan","GOLDEN TITAN","#ffbe45","LEGENDARY"],
  ["cyber-strike","CYBER STRIKE","#00eaff","EPIC"],["blood-moon","BLOOD MOON","#fa274f","LEGENDARY"]
] as const;
const loader = new GLTFLoader();

export default function GloveStudio({ onClose }: { onClose: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState(() => {
    try { return localStorage.getItem("livebox.selectedGlove") || "dragonfire"; } catch { return "dragonfire"; }
  });
  const [equipped, setEquipped] = useState(() => {
    try { return localStorage.getItem("livebox.equippedGlove") || "dragonfire"; } catch { return ""; }
  });
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const item = ITEMS.find((v) => v[0] === selected) || ITEMS[0];

  const equipSelected = () => {
    try {
      localStorage.setItem("livebox.equippedGlove", selected);
      setEquipped(selected);
      setStatus(item[1] + " saved. It will appear when you enter gameplay.");
      window.dispatchEvent(new CustomEvent("livebox:glove-equipped", { detail: { id: selected } }));
      console.info("[LIVEBOX] Equip requested:", selected);
    } catch (cause) {
      console.error("[LIVEBOX] Could not save equipped glove:", cause);
      setStatus("Could not save this glove. Check browser storage permissions.");
    }
  };

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#08090c");
    const camera = new THREE.PerspectiveCamera(34, 1, 0.01, 10);
    camera.position.set(0, 0.02, 0.78);
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.domElement.style.cssText = "width:100%;height:100%;display:block;touch-action:none";
    el.appendChild(renderer.domElement);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room);
    scene.environment = env.texture;
    scene.environmentIntensity = 0.65;
    pmrem.dispose();
    room.dispose();
    const light = (color: string, x: number, y: number, z: number, power: number) => {
      const l = new THREE.DirectionalLight(color, power); l.position.set(x,y,z); scene.add(l);
    };
    light("#ffffff",-3,5,4,2.1); light("#fff1e8",4,2,2,.7); light("#dceaff",3,4,-4,3);
    const rig = new THREE.Group(); scene.add(rig);
    const skin = new THREE.MeshStandardMaterial({ color: 0xa36348, roughness: .66 });
    const armGeo = new THREE.LatheGeometry([[0,-.33],[.045,-.325],[.053,-.29],[.055,-.23],[.05,-.19],[.043,-.15],[.035,-.105],[.033,-.081],[.033,-.03],[0,-.02]].map(v => new THREE.Vector2(v[0],v[1])),40);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false; controls.enableDamping = true; controls.minDistance = .42; controls.maxDistance = 1.35;
    let active = true, raf = 0;
    const resize = () => { if (!active) return; const w=el.clientWidth||1,h=el.clientHeight||1; camera.aspect=w/h; camera.updateProjectionMatrix(); renderer.setSize(w,h,false); };
    const observer = new ResizeObserver(resize); observer.observe(el); resize();
    const draw = () => { if (!active) return; raf=requestAnimationFrame(draw); controls.update(); renderer.render(scene,camera); };
    draw();
    const ext = el as HTMLDivElement & { rig?: THREE.Group; skin?: THREE.MeshStandardMaterial; armGeo?: THREE.BufferGeometry };
    ext.rig=rig; ext.skin=skin; ext.armGeo=armGeo;
    return () => {
      active=false; cancelAnimationFrame(raf); observer.disconnect(); controls.dispose(); rig.clear();
      armGeo.dispose(); skin.dispose(); env.dispose(); renderer.dispose(); renderer.domElement.remove();
      delete ext.rig; delete ext.skin; delete ext.armGeo;
    };
  }, []);

  useEffect(() => {
    const el = host.current as (HTMLDivElement & { rig?: THREE.Group; skin?: THREE.MeshStandardMaterial; armGeo?: THREE.BufferGeometry }) | null;
    if (!el?.rig || !el.skin || !el.armGeo) return;
    let cancelled = false;
    setError("");
    try { localStorage.setItem("livebox.selectedGlove", selected); } catch { /* optional */ }
    loader.load("/Gloves/" + selected + ".glb", (gltf) => {
      if (cancelled) return;
      el.rig!.clear();
      for (const side of [1,-1]) {
        const src = gltf.scene.getObjectByName(side === 1 ? "Glove_Right" : "Glove_Left");
        if (!src) continue;
        const holder = new THREE.Group();
        const glove = src.clone(true); glove.position.set(0,0,0); holder.add(glove);
        holder.add(new THREE.Mesh(el.armGeo!,el.skin!));
        holder.position.set(side*.129,-.002,0);
        holder.rotation.order="ZXY"; holder.rotation.set(.13,side*.49,side*.19);
        el.rig!.add(holder);
      }
    }, undefined, () => { if (!cancelled) setError("Could not load this model. Refresh and try again."); });
    return () => { cancelled=true; };
  }, [selected]);

  return <div className="fixed inset-0 z-[120] flex flex-col bg-[#050608] text-white" role="dialog" aria-modal="true" aria-label="LIVEBOX glove preview">
    <header className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-3 sm:px-7">
      <div><div className="text-[9px] font-black tracking-[.32em] text-white/45">KIWAMI STUDIOS · LIVEBOX</div><h2 className="mt-1 font-display text-2xl font-black tracking-wider sm:text-3xl">GLOVE STUDIO</h2></div>
      <button onClick={onClose} className="rounded-full border border-white/20 px-4 py-2 text-xs font-bold tracking-widest hover:bg-white/10">CLOSE ✕</button>
    </header>
    <div className="relative min-h-0 flex-1">
      <div className="pointer-events-none absolute inset-0 opacity-30" style={{backgroundImage:"radial-gradient(ellipse at 50% 48%,#26303b 0%,transparent 58%),linear-gradient(#ffffff08 1px,transparent 1px),linear-gradient(90deg,#ffffff08 1px,transparent 1px)",backgroundSize:"auto,54px 54px,54px 54px"}} />
      <div className="absolute inset-x-0 top-5 z-10 text-center"><div className="text-[10px] font-bold tracking-[.35em] text-white/45">ON-HAND PREVIEW</div><div className="mt-1 text-xs text-white/60">Drag to rotate · Scroll or pinch to zoom</div></div>
      <div ref={host} className="absolute inset-0" />
      <div className="pointer-events-none absolute bottom-4 left-0 right-0 text-center text-[9px] tracking-[.18em] text-white/35">REFERENCE FOREARMS · COSMETIC PREVIEW</div>
      {error && <div className="absolute bottom-12 left-1/2 -translate-x-1/2 rounded-lg border border-red-400/30 bg-red-950/80 px-4 py-2 text-xs text-red-200">{error}</div>}
    </div>
    <div className="shrink-0 border-t border-white/10 bg-black/80 px-3 py-3 sm:px-7 sm:py-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div><div className="text-[9px] font-bold tracking-[.25em] text-white/40">SELECT DESIGN</div><div className="mt-1 text-sm font-black tracking-wider" style={{color:item[2]}}>{item[1]} <span className="ml-2 text-[9px] text-white/45">{item[3]}</span></div></div>
        <div className="flex items-center gap-2"><span className="hidden text-[9px] text-white/40 sm:inline">{equipped===selected ? "CURRENTLY EQUIPPED" : "NOT EQUIPPED"}</span><button type="button" onClick={() => equipSelected()} className={"rounded-lg px-4 py-2.5 text-[10px] font-black tracking-[.18em] transition "+(equipped===selected ? "border border-emerald-400/40 bg-emerald-400/10 text-emerald-300" : "bg-cyan-300 text-black hover:bg-cyan-200")}>{equipped===selected ? "SAVED ✓" : "EQUIP GLOVE"}</button></div>
      </div>
      {status && <div role="status" aria-live="polite" className="mb-2 text-center text-[10px] font-semibold text-emerald-300">{status}</div>}\n      <div className="grid grid-cols-4 gap-2 sm:grid-cols-8 sm:gap-3">
        {ITEMS.map((v,i)=><button key={v[0]} onClick={()=>setSelected(v[0])} aria-pressed={selected===v[0]} className={"relative flex min-w-0 flex-col items-center overflow-hidden rounded-lg border p-1.5 transition sm:p-2 "+(selected===v[0]?"border-white bg-white/10":"border-white/10 bg-white/[.025] hover:border-white/40")}>
          <img src={"/GloveThumbnails/"+v[0]+".png"} alt="" className="h-12 w-full object-contain sm:h-16"/><span className="mt-1 w-full truncate text-center text-[8px] font-bold tracking-wide sm:text-[9px]">{v[1]}</span><span className="absolute left-1 top-1 text-[8px] text-white/35">0{i+1}</span>{equipped===v[0]&&<span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-emerald-400"/>}
        </button>)}
      </div>
    </div>
  </div>;
}
