import { useEffect, useRef, useState } from "react";
import Phaser from "phaser";
import { BiomeId, characters, items, loadImages, url } from "../game/pack";
import itemsAtlasJson from "../../assets/spritesheets/items-atlas.json";
import structuresAtlasJson from "../../assets/spritesheets/structures-atlas.json";
import itemsAtlasUrl from "../../assets/spritesheets/items-atlas.png?url";
import structuresAtlasUrl from "../../assets/spritesheets/structures-atlas.png?url";
import { CRAFT_RECIPES, Hud, WorldScene } from "../game/WorldScene";
import { kiwamiSupabase, readKiwamiPlayerProfile, type KiwamiPlayerProfile } from "../game/kiwami-profile";
import { cn } from "../utils/cn";

const HEROES = Object.keys(characters);

const STRUCTURE_ICON_FRAMES: Record<string, string> = {
  fence: "fence-h",
  "gate-kit": "gate-closed",
  "storage-kit": "chest-closed",
  "stone-wall-kit": "wall-stone-h",
  "tent-kit": "outpost-tent",
  "watchtower-kit": "outpost-watchtower",
  "well-kit": "outpost-well",
  "banner-kit": "outpost-banner",
};

function PixelItem({ item, count, size = 34 }: { item: string; count?: number; size?: number }) {
  const definition = items[item];
  const directSrc = definition?.file ? url(definition.file) : undefined;
  const structureFrameName = STRUCTURE_ICON_FRAMES[item];
  const itemFrame = (itemsAtlasJson.frames as Record<string, { frame: { x: number; y: number; w: number; h: number } }>)[item]?.frame;
  const structureFrame = structureFrameName
    ? (structuresAtlasJson.frames as Record<string, { frame: { x: number; y: number; w: number; h: number } }>)[structureFrameName]?.frame
    : undefined;
  const fallbackFrame = itemFrame ?? structureFrame;
  const fallbackSrc = itemFrame ? itemsAtlasUrl : structureFrame ? structuresAtlasUrl : undefined;
  const [imageFailed, setImageFailed] = useState(false);
  useEffect(() => setImageFailed(false), [item, directSrc]);
  const label = definition?.name ?? item.replace(/-/g, " ");
  const scale = fallbackFrame ? size / Math.max(fallbackFrame.w, fallbackFrame.h) : 1;

  return <span
    role="img"
    aria-label={label}
    title={label}
    className="relative inline-grid shrink-0 place-items-center"
    style={{ width: size, height: size, imageRendering: "pixelated" }}
  >
    {!imageFailed && directSrc
      ? <img src={directSrc} alt="" draggable={false} onError={() => setImageFailed(true)} className="h-full w-full select-none object-contain [image-rendering:pixelated]" />
      : fallbackSrc && fallbackFrame
        ? <span aria-hidden="true" className="block shrink-0" style={{
            width: fallbackFrame.w * scale,
            height: fallbackFrame.h * scale,
            backgroundImage: `url("${fallbackSrc}")`,
            backgroundRepeat: "no-repeat",
            backgroundSize: `${(itemFrame ? itemsAtlasJson.meta.size.w : structuresAtlasJson.meta.size.w) * scale}px ${(itemFrame ? itemsAtlasJson.meta.size.h : structuresAtlasJson.meta.size.h) * scale}px`,
            backgroundPosition: `-${fallbackFrame.x * scale}px -${fallbackFrame.y * scale}px`,
            imageRendering: "pixelated",
          }} />
        : <span className="text-[8px] text-red-300">?</span>}
    {count !== undefined && <b className="absolute -bottom-0.5 -right-1 rounded-sm bg-[#171717] px-1 text-[10px] leading-4 text-white shadow">{count}</b>}
  </span>;
}

function ItemTile({ item, count }: { item: string; count: number }) {
  return <div title={items[item]?.name ?? item.replace(/-/g, " ")} className="relative flex min-w-0 flex-col items-center gap-1 rounded-md border border-amber-300/25 bg-amber-300/[0.06] p-1 text-amber-100">
    <PixelItem item={item} count={count} size={32}/>
    <span className="w-full truncate text-center text-[7px] font-bold leading-3">{items[item]?.name ?? item.replace(/-/g, " ")}</span>
  </div>;
}

export const Btn = ({ active, className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) => (
  <button
    {...p}
    onMouseUp={(e) => e.currentTarget.blur()}
    className={cn(
      "rounded border-2 px-3 py-1 text-sm transition-colors",
      active ? "border-amber-300 bg-amber-300 text-stone-900" : "border-stone-600 bg-stone-800 text-stone-200 hover:border-amber-300",
      className,
    )}
  />
);

export default function Play() {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<WorldScene | null>(null);
  const [biome, setBiome] = useState<BiomeId>("greenwood");
  const [started, setStarted] = useState(false);
  const [startMode, setStartMode] = useState<"new" | "load">("new");
  const [craftTab, setCraftTab] = useState<"materials" | "tools" | "defense" | "shelter" | "utility">("materials");
  const [playerCount, setPlayerCount] = useState(1);
  const [profile, setProfile] = useState<KiwamiPlayerProfile | null>(null);
  const [profileStatus, setProfileStatus] = useState("CONNECT YOUR KIWAMI ID");
  const heroes = HEROES.slice(0, playerCount); // Each selected survivor gets an independent control quadrant.
  const saveOwner = profile?.id ?? "guest";
  const canLoadWorld = (() => { try { const pointer = localStorage.getItem(`wildlast-active-v1-${saveOwner}-${biome}`); const activeSave = pointer ? localStorage.getItem(`wildlast-save-v5-${saveOwner}-${biome}-${pointer}`) : null; return Boolean(activeSave || localStorage.getItem(profile ? `wildlast-save-v4-${profile.id}-${biome}` : `wildlast-save-v3-${biome}`)); } catch { return false; } })();
  const [hud, setHud] = useState<Hud>({ players: [], storage: {}, message: "" });
  const [error, setError] = useState("");
  const [sticks, setSticks] = useState(Array.from({ length: 4 }, () => ({ active: false, x: 0, y: 0 })));
  const [touchControlsVisible, setTouchControlsVisible] = useState(false);
  const [fullscreenActive, setFullscreenActive] = useState(false);
  const [isTouchDevice] = useState(() => typeof window !== "undefined" && (navigator.maxTouchPoints > 0 || "ontouchstart" in window));
  const touchHideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const revealTouchControls = () => {
    setTouchControlsVisible(true);
    if (touchHideTimer.current) clearTimeout(touchHideTimer.current);
    touchHideTimer.current = setTimeout(() => setTouchControlsVisible(false), 6500);
  };
  const stickOrigins = useRef(Array.from({ length: 4 }, () => ({ x: 0, y: 0 })));
  const stickPointers = useRef<Array<number | null>>([null, null, null, null]);
  const moveStick = (player: number, e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointers.current[player] !== e.pointerId) return;
    const origin = stickOrigins.current[player], dx = e.clientX - origin.x, dy = e.clientY - origin.y;
    const radius = 110, length = Math.hypot(dx, dy), magnitude = Math.min(1, length / radius), dead = 0.07;
    const response = magnitude <= dead ? 0 : Math.pow((magnitude - dead) / (1 - dead), 0.82);
    const x = length ? dx / length * response : 0, y = length ? dy / length * response : 0;
    setSticks(all => all.map((v,i) => i === player ? { ...v, x, y } : v));
    scene.current?.setJoystickForPlayer(player, x, y);
  };
  const beginMove = (player: number, e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" || stickPointers.current[player] !== null) return;
    e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId);
    stickPointers.current[player] = e.pointerId;
    stickOrigins.current[player] = { x: e.clientX, y: e.clientY };
    setSticks(all => all.map((v,i) => i === player ? { active: true, x: 0, y: 0 } : v));
    scene.current?.setJoystickForPlayer(player, 0, 0); revealTouchControls();
  };
  const resetStick = (player: number, e?: React.PointerEvent<HTMLDivElement>) => {
    if (e && stickPointers.current[player] !== e.pointerId) return;
    stickPointers.current[player] = null;
    setSticks(all => all.map((v,i) => i === player ? { active: false, x: 0, y: 0 } : v));
    scene.current?.setJoystickForPlayer(player, 0, 0);
  };

  useEffect(() => {
    let active = true;
    const syncProfile = async () => {
      try {
        const next = await readKiwamiPlayerProfile();
        if (!active) return;
        setProfile(next);
        setProfileStatus(next ? `KIWAMI ID · ${next.username}` : "CONNECT YOUR KIWAMI ID");
      } catch {
        if (active) setProfileStatus("PROFILE SYNC UNAVAILABLE");
      }
    };
    void syncProfile();
    const { data: { subscription } } = kiwamiSupabase.auth.onAuthStateChange((_event, session) => {
      queueMicrotask(() => {
        if (!session?.user) {
          if (active) { setProfile(null); setProfileStatus("CONNECT YOUR KIWAMI ID"); }
        } else void syncProfile();
      });
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    let game: Phaser.Game | null = null;
    let dead = false;
    let observer: ResizeObserver | null = null;
    loadImages()
      .then((images) => {
        if (dead || !host.current) return;
        const el = host.current;
        const world = new WorldScene({ biome, heroes, preview: !started, startMode, profileId: profile?.id, images, onHud: setHud });
        scene.current = world;
        game = new Phaser.Game({
          type: Phaser.AUTO, parent: el, width: el.clientWidth, height: el.clientHeight,
          pixelArt: true, backgroundColor: "#171425", banner: false, audio: { noAudio: true },
          scale: { mode: Phaser.Scale.NONE }, scene: world,
        });
        observer = new ResizeObserver(() => el.clientWidth && game?.scale.resize(el.clientWidth, el.clientHeight));
        observer.observe(el);
      })
      .catch((e: Error) => setError(e.message));
    return () => {
      dead = true;
      observer?.disconnect();
      scene.current = null;
      game?.destroy(true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [biome, started, profile?.id, startMode]);
  useEffect(() => { if (started && isTouchDevice) revealTouchControls(); }, [started, isTouchDevice]);
  useEffect(() => {
    const syncFullscreen = () => setFullscreenActive(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);
  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen({ navigationUI: "hide" });
      else setHud(current => ({ ...current, message: "Fullscreen is not supported by this browser." }));
    } catch {
      setHud(current => ({ ...current, message: "Fullscreen was blocked by the browser. Try the browser menu's full-screen option." }));
    }
  };



  if (!started) {
    const BIOMES: { id: BiomeId; name: string; detail: string }[] = [
      { id: "greenwood", name: "GREENWOOD", detail: "Deep forests · rivers · wildlife" },
      { id: "frostpeak", name: "FROSTPEAK", detail: "Frozen ridges · whiteout storms" },
      { id: "sunken-sands", name: "SUNKEN SANDS", detail: "Scorched dunes · buried ruins" },
      { id: "hollow-marsh", name: "HOLLOW MARSH", detail: "Dark wetlands · drifting fog" },
      { id: "forgotten-kingdom", name: "FORGOTTEN KINGDOM", detail: "Ancient ruins · lost paths" },
    ];
    return (
      <div className="absolute inset-0 z-20 flex min-h-0 items-center justify-center overflow-y-auto px-4 py-5 text-amber-50">
        <div ref={host} className="pointer-events-none absolute inset-0 z-0 overflow-hidden [image-rendering:pixelated]" />
        <div className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-r from-[#080b10]/95 via-[#080b10]/75 to-[#080b10]/35" />
        <div className="pointer-events-none absolute inset-0 z-[1] bg-[radial-gradient(ellipse_at_70%_45%,rgba(187,117,42,0.16),transparent_55%)]" />
        <div className="relative z-10 grid w-full max-w-6xl grid-cols-1 items-center gap-6 py-4 lg:grid-cols-[1.1fr_0.9fr]">
          <section className="flex flex-col items-start">
            <div className="mb-8 flex w-full items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-xl border border-amber-300/40 bg-black/45 text-lg font-black text-amber-200 shadow-[0_0_28px_#d99a3a22]">K</div>
                <div><div className="text-[10px] font-black tracking-[0.35em] text-amber-200">KIWAMI STUDIOS</div><div className="mt-0.5 text-[9px] tracking-[0.24em] text-stone-400">CO-OP SURVIVAL EXPERIENCE</div></div>
              </div>
              <a href="../account.html" className="max-w-[46%] truncate rounded-full border border-amber-300/30 bg-black/50 px-3 py-2 text-[9px] font-black tracking-wider text-amber-100 hover:bg-amber-300/10">{profile ? `ID · ${profile.username}` : profileStatus}</a>
            </div>
            <div className="mb-3 flex items-center gap-2 rounded-full border border-red-300/25 bg-red-950/35 px-3 py-1 text-[9px] font-black tracking-[0.22em] text-red-200">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-400" /> ZOMBIES IN THE WILDERNESS
            </div>
            <h1 className="text-6xl font-black leading-[0.82] tracking-[-0.07em] text-white drop-shadow-[0_8px_24px_#000] sm:text-8xl">
              WILD<span className="text-amber-300">LAST</span>
            </h1>
            <p className="mt-5 max-w-lg text-sm leading-6 text-stone-300 sm:text-base">A living wilderness. Choose 1–4 survivors. Every new world gets its own generated map; Load Game restores your saved world.</p>
            <p className="mt-2 text-[9px] font-bold tracking-widest text-emerald-200/75">{canLoadWorld ? "SAVE FOUND · YOUR PREVIOUS WORLD IS READY" : "NO SAVE FOUND · CREATE YOUR FIRST WORLD"}</p>
            <div className="mt-7 flex w-full flex-wrap items-center gap-3">
              <button onClick={() => { setStartMode("new"); setStarted(true); }} className="group flex min-h-14 min-w-[210px] items-center justify-center gap-3 rounded-xl border border-amber-200 bg-gradient-to-b from-amber-200 to-amber-400 px-7 text-sm font-black tracking-[0.2em] text-stone-950 shadow-[0_8px_28px_#d99a3a30] transition hover:brightness-110 active:translate-y-0.5">
                NEW WORLD <span className="text-lg transition-transform group-hover:translate-x-1">✦</span>
              </button>
              <button disabled={!canLoadWorld} onClick={() => { setStartMode("load"); setStarted(true); }} className="flex min-h-14 min-w-[180px] items-center justify-center gap-2 rounded-xl border border-emerald-300/40 bg-emerald-950/55 px-6 text-sm font-black tracking-[0.16em] text-emerald-100 transition hover:border-emerald-200 hover:bg-emerald-900/60 disabled:cursor-not-allowed disabled:opacity-35">
                LOAD GAME <span>↗</span>
              </button>
            </div>
            <div className="mt-5 w-full max-w-lg rounded-xl border border-white/10 bg-black/40 p-3">
              <div className="mb-2 text-[9px] font-black tracking-[0.2em] text-amber-200">PARTY SIZE · SELECT SURVIVORS</div>
              <div className="grid grid-cols-4 gap-2">
                {[1, 2, 3, 4].map(count => <button key={count} onClick={() => setPlayerCount(count)} className={cn("rounded-lg border py-2 text-center transition", playerCount === count ? "border-amber-300 bg-amber-300/15 text-amber-100" : "border-white/10 bg-white/[0.03] text-stone-400 hover:border-white/30")}><b className="block text-lg">{count}</b><span className="text-[8px] tracking-widest">{count === 1 ? "SOLO" : "PLAYERS"}</span></button>)}
              </div>
              <p className="mt-2 text-[9px] text-stone-500">Selected: {playerCount} survivor{playerCount > 1 ? "s" : ""} · Each player has a separate movement zone.</p>
            </div>
            <div className="mt-8 grid w-full max-w-lg grid-cols-3 gap-2">
              <div className="rounded-lg border border-white/10 bg-black/35 p-3 backdrop-blur"><b className="block text-lg text-amber-200">{String(playerCount).padStart(2, "0")}</b><span className="text-[9px] font-bold tracking-widest text-stone-400">SURVIVORS</span></div>
              <div className="rounded-lg border border-white/10 bg-black/35 p-3 backdrop-blur"><b className="block text-lg text-amber-200">05</b><span className="text-[9px] font-bold tracking-widest text-stone-400">BIOMES</span></div>
              <div className="rounded-lg border border-white/10 bg-black/35 p-3 backdrop-blur"><b className="block text-lg text-red-200">∞</b><span className="text-[9px] font-bold tracking-widest text-stone-400">ZOMBIE WAVES</span></div>
            </div>
            <div className="mt-7 flex items-center gap-2 text-[9px] font-bold tracking-[0.22em] text-stone-500"><span className="h-px w-8 bg-amber-300/40" /> GATHER · BUILD · DEFEND · SURVIVE</div>
          </section>
          <aside className="rounded-2xl border border-amber-100/20 bg-[#0b0e13]/85 p-4 shadow-[0_24px_80px_#0009] backdrop-blur-xl sm:p-5">
            <div className="mb-4 flex items-end justify-between">
              <div><div className="text-[9px] font-black tracking-[0.3em] text-amber-300">WORLD CONFIGURATION</div><h2 className="mt-1 text-xl font-black tracking-wider text-white">SELECT REGION</h2></div>
              <span className="rounded border border-white/10 px-2 py-1 text-[9px] font-bold text-stone-400">01 / 05</span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {BIOMES.map((b, index) => (
                <button key={b.id} onClick={() => setBiome(b.id)} className={cn("group rounded-xl border p-3 text-left transition-all", biome === b.id ? "border-amber-300/80 bg-amber-300/10 shadow-[inset_0_0_24px_#d99a3a12]" : "border-white/10 bg-white/[0.035] hover:border-white/30 hover:bg-white/[0.07]", index === 4 && "sm:col-span-2")}>
                  <span className="flex items-center justify-between gap-2"><b className={cn("text-xs tracking-[0.12em]", biome === b.id ? "text-amber-200" : "text-stone-200")}>{b.name}</b><span className={cn("h-2 w-2 rounded-full", biome === b.id ? "bg-amber-300 shadow-[0_0_10px_#fbbf24]" : "bg-stone-700")} /></span>
                  <span className="mt-1.5 block text-[10px] leading-4 text-stone-500">{b.detail}</span>
                </button>
              ))}
            </div>
            <div className="mt-4 rounded-xl border border-red-300/15 bg-red-950/20 p-3">
              <div className="flex items-center gap-2 text-[10px] font-black tracking-[0.18em] text-red-200"><span>☠</span> NIGHTFALL WARNING</div>
              <p className="mt-1 text-[10px] leading-4 text-stone-400">Hostile undead emerge after dark. Stay together, keep your camp lit, and watch the tree line.</p>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-[9px] font-bold tracking-[0.18em] text-stone-500"><span>WILDLAST · GATHER / SURVIVE</span><span>KIWAMI ORIGINAL</span></div>
          </aside>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div className="relative min-h-0 flex-1">
        <div ref={host} className="absolute inset-0 overflow-hidden [image-rendering:pixelated]" />
        {error && <p className="absolute inset-0 grid place-items-center text-red-300">{error}</p>}
        <button onClick={toggleFullscreen} className="pointer-events-auto absolute left-2 top-2 z-[100005] rounded-full border border-amber-300/40 bg-stone-950/90 px-3 py-1.5 text-[9px] font-black tracking-wider text-amber-100 shadow-lg backdrop-blur active:scale-95" aria-label={fullscreenActive ? "Exit fullscreen" : "Enter fullscreen"}>{fullscreenActive ? "↙ EXIT FULLSCREEN" : "⛶ FULLSCREEN"}</button>
        <a href="../account.html" className="pointer-events-auto absolute right-2 top-2 z-[100003] max-w-[38%] truncate rounded-full border border-amber-300/30 bg-stone-950/85 px-3 py-1.5 text-[9px] font-black tracking-wider text-amber-100 shadow-lg backdrop-blur">{profile ? `KIWAMI ID · ${profile.username}` : "CONNECT KIWAMI ID"}</a>
        <div className="pointer-events-none absolute inset-0 z-[100001]">
          {hud.players.map((p, i) => {
            const corner = ["left-[78px] top-2", "right-[78px] top-2", "left-[78px] bottom-2", "right-[78px] bottom-2"][i];
            return <div key={p.id} className={cn("absolute flex max-w-[118px] items-center gap-1 rounded-lg border border-amber-300/35 bg-stone-950/80 px-1.5 py-1 shadow-lg backdrop-blur-sm", corner, p.down && "border-red-400/60 opacity-75")}>
              <img src={url(`ui/portrait-${p.id}.png`)} alt={characters[p.id].name} className="h-7 w-7 shrink-0 [image-rendering:pixelated]" />
              <div className="min-w-0"><b className="block truncate text-[9px] text-amber-100">P{i+1} · {characters[p.id].name}</b>
                <div className="mt-0.5 flex gap-px">{[0,1,2,3,4].map(n => <img key={n} alt="" src={url(`ui/heart-${n < p.hp ? "full" : "empty"}.png`)} className="h-2.5 w-2.5 [image-rendering:pixelated]" />)}</div><span className="text-[8px] text-stone-400">{p.inventorySlots}/3 item types</span>
              </div>
            </div>;
          })}
        </div>
        {hud.players.length > 0 && <div className="pointer-events-none absolute left-1/2 top-2 z-[100001] -translate-x-1/2 rounded-lg border border-emerald-300/25 bg-stone-950/85 px-3 py-1.5 text-[9px] text-emerald-100 shadow-lg backdrop-blur-sm">
          <span className="mr-2 font-black tracking-widest text-emerald-300">PARTY RESOURCES</span>
          {["wood", "stone", "fiber", "plank", "rope"].map(item => {
            const total = hud.players.reduce((sum, player) => sum + (player.inv[item] ?? 0), hud.storage[item] ?? 0);
            return <span key={item} className="mr-2 whitespace-nowrap">{item.toUpperCase()} <b className="text-white">{total}</b></span>;
          })}
        </div>}
        {hud.players.map((player, i) => (
          <section key={`inventory-${player.id}`} className={cn(
            "pointer-events-auto absolute z-[100003] bottom-3 w-[min(48vw,220px)] rounded-xl border border-amber-300/45 bg-stone-950/95 p-2 text-amber-50 shadow-xl backdrop-blur",
            ["left-2", "right-2", "left-2 bottom-[calc(50%+0.5rem)]", "right-2 bottom-[calc(50%+0.5rem)]"][i]
          )}>
            <div className="mb-1 flex items-center justify-between gap-2">
              <b className="text-[8px] font-black tracking-widest text-amber-200">P{i + 1} · INVENTORY</b>
              <span className={cn("text-[8px] font-bold", player.inventorySlots >= 3 ? "text-red-300" : "text-stone-400")}>{player.inventorySlots}/3 SLOTS</span>
            </div>
            {Object.entries(player.inv).length === 0
              ? <p className="py-1 text-[8px] text-stone-500">No items collected yet.</p>
              : <div className="grid grid-cols-3 gap-1">{Object.entries(player.inv).map(([item, count]) => <ItemTile key={item} item={item} count={count} />)}</div>}
          </section>
        ))}
        {hud.message && (
          <p className="pointer-events-none absolute inset-x-0 bottom-3 mx-auto w-fit max-w-[90%] rounded border border-amber-700 bg-stone-900/90 px-3 py-1 text-sm text-amber-100">
            {hud.message}
          </p>
        )}
        {hud.players.map((player, i) => player.nearStorage && (
          <section key={"storage-" + player.id} className="pointer-events-auto absolute z-[100004] left-1/2 top-1/2 w-[min(94vw,620px)] max-h-[72%] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border-[3px] border-[#777] bg-[#252525] p-2 text-white shadow-[0_12px_36px_#000b] [image-rendering:pixelated]">
            <div className="mb-2 flex items-center justify-between border-b-2 border-[#555] px-1 pb-2">
              <div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded border-2 border-[#8a6a3b] bg-[#5a3c20]"><PixelItem item="storage-kit" size={28}/></span><div><b className="block text-sm font-black tracking-wide">CHEST</b><span className="text-[9px] text-stone-400">SHARED CAMP STORAGE</span></div></div>
              <span className="rounded border border-emerald-300/30 bg-emerald-950/50 px-2 py-1 text-[9px] font-bold text-emerald-200">P{i+1} · OPEN</span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="rounded border-2 border-[#555] bg-[#1b1b1b] p-2">
                <div className="mb-2 flex items-center justify-between"><b className="text-[10px] tracking-widest text-amber-200">PLAYER INVENTORY</b><span className="text-[9px] text-stone-400">{player.inventorySlots}/3 TYPES</span></div>
                <div className="grid grid-cols-5 gap-1">
                  {Array.from({length:15},(_,slot)=>{const entry=Object.entries(player.inv)[slot];return <button key={slot} disabled={!entry} onClick={()=>entry&&scene.current?.deposit(i,entry[0],entry[1])} title={entry?"Store all "+entry[0]:"Empty slot"} className={cn("relative grid aspect-square min-w-0 place-items-center border-2 border-[#555] bg-[#333] p-1",entry?"hover:border-emerald-300 hover:bg-[#3b493b]":"opacity-70")}>
                    {entry?<><PixelItem item={entry[0]} size={34}/><span className="absolute bottom-0 right-0 bg-black/80 px-1 text-[10px] font-black">{entry[1]}</span></>:<span className="text-lg text-[#555]">·</span>}
                  </button>})}
                </div>
                <p className="mt-2 text-[8px] text-stone-500">Tap an occupied slot to store its entire stack.</p>
              </div>
              <div className="rounded border-2 border-[#777] bg-[#1b1b1b] p-2">
                <div className="mb-2 flex items-center justify-between"><b className="text-[10px] tracking-widest text-emerald-200">CHEST CONTENTS</b><span className="text-[9px] text-stone-400">{Object.keys(hud.storage).length} STACKS</span></div>
                <div className="grid grid-cols-5 gap-1">
                  {Array.from({length:25},(_,slot)=>{const entry=Object.entries(hud.storage)[slot];return <button key={slot} disabled={!entry||(player.inventorySlots>=3&&!player.inv[entry?.[0]??""])} onClick={()=>entry&&scene.current?.withdraw(i,entry[0],entry[1])} title={entry?"Take all "+entry[0]:"Empty slot"} className={cn("relative grid aspect-square min-w-0 place-items-center border-2 border-[#555] bg-[#333] p-1",entry?"hover:border-amber-300 hover:bg-[#49402f]":"opacity-70")}>
                    {entry?<><PixelItem item={entry[0]} size={34}/><span className="absolute bottom-0 right-0 bg-black/80 px-1 text-[10px] font-black">{entry[1]}</span></>:<span className="text-lg text-[#555]">·</span>}
                  </button>})}
                </div>
                <p className="mt-2 text-[8px] text-stone-500">Tap a stack to take all. Matching items merge automatically.</p>
              </div>
            </div>
          </section>
        ))}
        {hud.players.map((player, i) => player.nearBench && (
          <section key={"craft-" + player.id} className="pointer-events-auto absolute z-[100002] left-1/2 top-1/2 w-[min(94vw,520px)] max-h-[72%] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border-[3px] border-[#777] bg-[#242424] p-2.5 text-white shadow-[0_12px_36px_#000b] [image-rendering:pixelated]">
            <div className="mb-2 flex items-center justify-between border-b-2 border-[#555] pb-2"><div className="flex items-center gap-2"><span className="text-xl">⚒</span><div><b className="block text-sm tracking-wide">CRAFTING</b><span className="text-[9px] text-emerald-300">P{i+1} · WORKBENCH NEARBY</span></div></div><span className="text-[9px] text-stone-400">{Object.keys(player.inv).length}/3 TYPES</span></div>
            <div className="mb-2 grid grid-cols-5 gap-1">
              {([{id:"materials",label:"MATERIALS",icon:"🪵"},{id:"tools",label:"TOOLS",icon:"⛏"},{id:"defense",label:"DEFENSE",icon:"🛡"},{id:"shelter",label:"SHELTER",icon:"🏠"},{id:"utility",label:"UTILITY",icon:"🧰"}] as const).map(tab=><button key={tab.id} onClick={() => setCraftTab(tab.id)} className={cn("flex min-w-0 flex-col items-center justify-center gap-0.5 rounded border-2 px-1 py-2 text-[8px] font-black",craftTab===tab.id?"border-cyan-300 bg-cyan-950/60 text-white shadow-[inset_0_0_12px_#22d3ee33]":"border-[#555] bg-[#303030] text-stone-400")}><span className="text-base">{tab.icon}</span>{tab.label}</button>)}
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {CRAFT_RECIPES.filter(recipe=>recipe.category===craftTab).map(recipe=>{
                const enough=Object.entries(recipe.cost).every(([item,amount])=>(player.inv[item]??0)+(hud.storage[item]??0)>=amount);
                return <button key={recipe.id} disabled={!enough} onClick={()=>scene.current?.craft(i,recipe.id)} className={cn("flex min-w-0 flex-col gap-1 rounded border-2 p-2 text-left transition",enough?"border-[#777] bg-[#333] text-white hover:border-cyan-300 hover:bg-[#35434a]":"border-[#444] bg-[#292929] text-stone-500 opacity-80")}>
                  <div className="flex items-center gap-2"><PixelItem item={recipe.result} size={38}/><span className="min-w-0 flex-1 text-[10px] font-bold leading-tight">{recipe.name}</span></div>
                  <div className="flex flex-wrap items-center gap-1 border-t border-white/10 pt-1">{Object.entries(recipe.cost).map(([item,amount])=><span key={item} className="inline-flex items-center gap-0.5 rounded bg-black/35 px-1 py-0.5 text-[8px]"><PixelItem item={item} size={18}/><b>{amount}</b></span>)}</div>
                  <span className={cn("mt-auto rounded px-2 py-1 text-center text-[8px] font-black tracking-widest",enough?"bg-emerald-700 text-white":"bg-[#414141] text-stone-400")}>{enough?"CRAFT":"MISSING MATERIALS"}</span>
                </button>;
              })}
            </div>
            <div className="mt-2 border-t border-[#555] pt-2"><div className="mb-1 flex items-center justify-between"><b className="text-[9px] tracking-widest text-emerald-200">BUILD MODE</b><button onClick={()=>scene.current?.setSelectedItem(null)} className="rounded border border-red-300/30 px-2 py-1 text-[8px] font-black text-red-200">CANCEL</button></div><p className="mb-2 text-[8px] text-stone-400">Choose a structure, move to aim, then press ACTION. Green preview means valid placement.</p><div className="grid grid-cols-4 gap-1">{Object.entries(player.inv).filter(([item,count])=>count>0&&["fence","gate-kit","storage-kit","stone-wall-kit","tent-kit","watchtower-kit","well-kit","banner-kit","torch","plank"].includes(item)).map(([item,count])=><button key={item} onClick={()=>scene.current?.setSelectedItem(item)} className="flex min-w-0 flex-col items-center rounded border border-emerald-300/30 bg-emerald-950/30 p-1 text-[8px] text-emerald-100"><PixelItem item={item} count={count} size={30}/><span className="w-full truncate text-center">{items[item]?.name??item}</span></button>)}</div></div>
          </section>
        ))}

        {isTouchDevice && (
          <div className={cn("pointer-events-none absolute inset-0 z-[100000] select-none transition-opacity duration-700", touchControlsVisible ? "opacity-100" : "opacity-0")}>
            {hud.players.map((player, i) => {
              const pos = ["left-0 top-0", "right-0 top-0", "left-0 bottom-0", "right-0 bottom-0"][i];
              const stick = sticks[i];
              const origin = stickOrigins.current[i];
              const bounds = host.current?.getBoundingClientRect();
              const originX = origin.x - (bounds?.left ?? 0);
              const originY = origin.y - (bounds?.top ?? 0);
              return <section key={player.id} className={cn("pointer-events-auto absolute h-1/2 w-1/2 touch-none bg-transparent", pos)}
                onPointerDown={e => beginMove(i,e)} onPointerMove={e => moveStick(i,e)}
                onPointerUp={e => resetStick(i,e)} onPointerCancel={e => resetStick(i,e)}
                onLostPointerCapture={e => resetStick(i,e)}>
                {stick.active && <div className="pointer-events-none absolute h-11 w-11 rounded-full border border-amber-200/35 bg-amber-100/5"
                  style={{ left: originX, top: originY, transform: "translate(-50%,-50%)" }}>
                  <div className="absolute left-1/2 top-1/2 h-4 w-4 rounded-full bg-amber-300/80 shadow-[0_0_12px_#fbbf24aa]"
                    style={{ transform: `translate(calc(-50% + ${stick.x*18}px),calc(-50% + ${stick.y*18}px))` }} />
                </div>}
                {stick.active && <span className="pointer-events-none absolute bottom-3 left-3 rounded bg-black/35 px-2 py-1 text-[8px] font-black text-amber-100/75">P{i+1}</span>}
              </section>;
            })}
          </div>
        )}
        {isTouchDevice && hud.players.map((player, i) => {
          const actionPosition = hud.players.length === 1
            ? "bottom-5 right-5"
            : ["left-5 bottom-[calc(50%+1rem)]", "right-5 bottom-[calc(50%+1rem)]", "left-5 top-[calc(50%+1rem)]", "right-5 top-[calc(50%+1rem)]"][i];
          return (
            <button
              key={`action-${player.id}`}
              className={cn("pointer-events-auto absolute z-[100006] min-h-12 min-w-16 rounded-xl border border-amber-200/70 bg-stone-950/90 px-3 text-[9px] font-black tracking-[0.14em] text-amber-100 shadow-[0_0_22px_#fbbf2430] backdrop-blur active:scale-95 active:bg-amber-300/20", actionPosition)}
              onPointerDown={e => { e.preventDefault(); e.stopPropagation(); scene.current?.pressForPlayer(i, "interact", true); revealTouchControls(); }}
              onPointerUp={e => { e.preventDefault(); e.stopPropagation(); scene.current?.pressForPlayer(i, "interact", false); }}
              onPointerCancel={e => { e.stopPropagation(); scene.current?.pressForPlayer(i, "interact", false); }}
              onContextMenu={e => e.preventDefault()}
            >P{i + 1} · ACTION</button>
          );
        })}
      </div>

    </div>
  );
}
