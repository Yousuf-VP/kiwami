import { useEffect, useRef, useState } from "react";
import Phaser from "phaser";
import { BiomeId, characters, items, loadImages, url } from "../game/pack";
import { CRAFT_RECIPES, Hud, WorldScene } from "../game/WorldScene";
import { cn } from "../utils/cn";

const HEROES = Object.keys(characters);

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
  const [craftOpen, setCraftOpen] = useState(false); // crafting overlay state
  const [selectedItem, setSelectedItem] = useState<string | null>(null);
  const heroes = ["rowan", "brenna", "kael", "mira"]; // Four-character party; P1 is the mobile lead.
  const [night, setNight] = useState(false);
  const [autoAttack, setAutoAttack] = useState(true);
  const [hud, setHud] = useState<Hud>({ players: [], message: "" });
  const [error, setError] = useState("");
  const [sticks, setSticks] = useState(Array.from({ length: 4 }, () => ({ active: false, x: 0, y: 0 })));
  const [touchControlsVisible, setTouchControlsVisible] = useState(false);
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
    const radius = 54, length = Math.hypot(dx, dy), magnitude = Math.min(1, length / radius), dead = 0.07;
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
    let game: Phaser.Game | null = null;
    let dead = false;
    let observer: ResizeObserver | null = null;
    loadImages()
      .then((images) => {
        if (dead || !host.current) return;
        const el = host.current;
        const world = new WorldScene({ biome, heroes, night, preview: !started, images, onHud: setHud });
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
    // night is applied live below, without rebuilding the world
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [biome, started]);

  useEffect(() => scene.current?.setNight(night), [night]);
  useEffect(() => scene.current?.setAutoAttack(autoAttack), [autoAttack, started]);
  useEffect(() => { if (started && isTouchDevice) revealTouchControls(); }, [started, isTouchDevice]);
  useEffect(() => scene.current?.setSelectedItem(selectedItem), [selectedItem, started]);

  const touch = (player: number, action: Parameters<WorldScene["press"]>[0], label: string) => (
    <button
      className={cn("h-7 w-7 touch-none select-none rounded-full bg-stone-950/55 text-[10px] font-black shadow-[0_0_6px_#d69e3525] active:scale-95", action === "attack" ? "text-red-100 active:bg-red-300 active:text-stone-900" : "text-amber-100 active:bg-amber-300 active:text-stone-900") }
      onPointerDown={(e) => { e.preventDefault(); revealTouchControls(); e.currentTarget.setPointerCapture(e.pointerId); scene.current?.pressForPlayer(player, action, true); }}
      onPointerUp={() => scene.current?.pressForPlayer(player, action, false)}
      onPointerLeave={() => scene.current?.pressForPlayer(player, action, false)}
      onPointerCancel={() => scene.current?.pressForPlayer(player, action, false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {label}
    </button>
  );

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
            <div className="mb-8 flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-xl border border-amber-300/40 bg-black/45 text-lg font-black text-amber-200 shadow-[0_0_28px_#d99a3a22]">K</div>
              <div><div className="text-[10px] font-black tracking-[0.35em] text-amber-200">KIWAMI STUDIOS</div><div className="mt-0.5 text-[9px] tracking-[0.24em] text-stone-400">CO-OP SURVIVAL EXPERIENCE</div></div>
            </div>
            <div className="mb-3 flex items-center gap-2 rounded-full border border-red-300/25 bg-red-950/35 px-3 py-1 text-[9px] font-black tracking-[0.22em] text-red-200">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-400" /> SURVIVE THE NIGHTFALL
            </div>
            <h1 className="text-6xl font-black leading-[0.82] tracking-[-0.07em] text-white drop-shadow-[0_8px_24px_#000] sm:text-8xl">
              WILD<span className="text-amber-300">LAST</span>
            </h1>
            <p className="mt-5 max-w-lg text-sm leading-6 text-stone-300 sm:text-base">A living wilderness. Four survivors. One rule: make it through the night.</p>
            <div className="mt-7 flex w-full flex-wrap items-center gap-3">
              <button onClick={() => setStarted(true)} className="group flex min-h-14 min-w-[210px] items-center justify-center gap-3 rounded-xl border border-amber-200 bg-gradient-to-b from-amber-200 to-amber-400 px-7 text-sm font-black tracking-[0.2em] text-stone-950 shadow-[0_8px_28px_#d99a3a30] transition hover:brightness-110 active:translate-y-0.5">
                START SURVIVAL <span className="text-lg transition-transform group-hover:translate-x-1">➜</span>
              </button>
              <button onClick={() => setNight((v) => !v)} className="min-h-14 rounded-xl border border-white/15 bg-black/45 px-5 text-left backdrop-blur-md transition hover:border-amber-200/50">
                <span className="block text-[9px] font-black tracking-[0.2em] text-stone-400">STARTING TIME</span>
                <span className="mt-1 block text-xs font-bold text-amber-100">{night ? "☾ NIGHTFALL" : "☀ DAYLIGHT"}</span>
              </button>
            </div>
            <div className="mt-8 grid w-full max-w-lg grid-cols-3 gap-2">
              <div className="rounded-lg border border-white/10 bg-black/35 p-3 backdrop-blur"><b className="block text-lg text-amber-200">04</b><span className="text-[9px] font-bold tracking-widest text-stone-400">SURVIVORS</span></div>
              <div className="rounded-lg border border-white/10 bg-black/35 p-3 backdrop-blur"><b className="block text-lg text-amber-200">05</b><span className="text-[9px] font-bold tracking-widest text-stone-400">BIOMES</span></div>
              <div className="rounded-lg border border-white/10 bg-black/35 p-3 backdrop-blur"><b className="block text-lg text-red-200">∞</b><span className="text-[9px] font-bold tracking-widest text-stone-400">NIGHTS TO FACE</span></div>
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
        <div className="absolute right-2 top-2 z-[100001] flex gap-2">
          <button onClick={() => setAutoAttack((v) => !v)} className={cn("rounded border px-3 py-1 text-xs font-black", autoAttack ? "border-emerald-300/70 bg-emerald-950/85 text-emerald-200" : "border-stone-500 bg-stone-950/85 text-stone-300")}>AUTO {autoAttack ? "ON" : "OFF"}</button>
          <button onClick={() => setCraftOpen((v) => !v)} className="rounded border border-amber-200/60 bg-stone-950/85 px-3 py-1 text-xs font-bold text-amber-100">CRAFT</button>
          <button onClick={() => { setCraftOpen(false); setStarted(false); }} className="rounded border border-amber-200/60 bg-stone-950/80 px-3 py-1 text-xs font-bold text-amber-100">MENU</button>
        </div>
        {craftOpen && (
          <section className="absolute right-2 top-12 z-[100001] max-h-[75%] w-[min(340px,calc(100%-16px))] overflow-y-auto rounded-2xl border border-amber-200/40 bg-stone-950/95 p-3 text-amber-50 shadow-2xl backdrop-blur-md">
            <div className="mb-3 flex items-center justify-between">
              <div><h2 className="text-sm font-black tracking-[0.2em] text-amber-200">CRAFTING</h2><p className="text-[10px] text-stone-400">Combine gathered materials</p></div>
              <button onClick={() => setCraftOpen(false)} className="rounded border border-white/20 px-2 py-1 text-xs">CLOSE</button>
            </div>
            <div className="mb-3 flex flex-wrap gap-2 rounded-lg bg-white/5 p-2">
              {Object.entries(hud.players[0]?.inv ?? {}).filter(([, n]) => n > 0).map(([id, n]) => (
                <span key={id} className="flex items-center gap-1 text-[10px] text-stone-200"><img src={url((items[id] ?? items.plank).file)} alt="" className="h-5 w-5 [image-rendering:pixelated]" />{id === "fence" ? "Wooden Fence" : items[id]?.name ?? id} ×{n}</span>
              ))}
              {!Object.values(hud.players[0]?.inv ?? {}).some((n) => n > 0) && <span className="text-xs text-stone-500">Gather resources to begin.</span>}
            </div>
            <div className="grid gap-2">
              {CRAFT_RECIPES.map((recipe) => {
                const inv = hud.players[0]?.inv ?? {};
                const ready = Object.entries(recipe.cost).every(([id, n]) => (inv[id] ?? 0) >= n);
                return <div key={recipe.id} className="rounded-xl border border-white/10 bg-white/5 p-2">
                  <div className="flex items-center gap-2">
                    <img src={url((items[recipe.result] ?? items.plank).file)} alt="" className="h-9 w-9 [image-rendering:pixelated]" />
                    <div className="min-w-0 flex-1"><b className="block text-xs">{recipe.name} ×{recipe.amount}</b><span className="text-[10px] text-stone-400">{recipe.detail}</span></div>
                    <button disabled={!ready} onClick={() => scene.current?.craft(recipe.id)} className="rounded-lg border border-amber-200/40 px-3 py-2 text-[10px] font-black text-amber-100 disabled:cursor-not-allowed disabled:opacity-30">MAKE</button>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">{Object.entries(recipe.cost).map(([id, n]) => <span key={id} className={cn("text-[10px]", (inv[id] ?? 0) >= n ? "text-emerald-300" : "text-red-300")}>{items[id]?.name ?? id}: {inv[id] ?? 0}/{n}</span>)}</div>
                </div>;
              })}
            </div>
          </section>
        )}
        <div ref={host} className="absolute inset-0 overflow-hidden [image-rendering:pixelated]" />
        {error && <p className="absolute inset-0 grid place-items-center text-red-300">{error}</p>}
        <div className="pointer-events-none absolute inset-0 z-[100001]">
          {hud.players.map((p, i) => {
            const corner = ["left-[78px] top-2", "right-[78px] top-2", "left-[78px] bottom-2", "right-[78px] bottom-2"][i];
            return <div key={p.id} className={cn("absolute flex max-w-[118px] items-center gap-1 rounded-lg border border-amber-300/35 bg-stone-950/80 px-1.5 py-1 shadow-lg backdrop-blur-sm", corner, p.down && "border-red-400/60 opacity-75")}>
              <img src={url(`ui/portrait-${p.id}.png`)} alt={characters[p.id].name} className="h-7 w-7 shrink-0 [image-rendering:pixelated]" />
              <div className="min-w-0"><b className="block truncate text-[9px] text-amber-100">P{i+1} · {characters[p.id].name}</b>
                <div className="mt-0.5 flex gap-px">{[0,1,2,3,4].map(n => <img key={n} alt="" src={url(`ui/heart-${n < p.hp ? "full" : "empty"}.png`)} className="h-2.5 w-2.5 [image-rendering:pixelated]" />)}</div>
              </div>
            </div>;
          })}
        </div>
        {hud.message && (
          <p className="pointer-events-none absolute inset-x-0 bottom-3 mx-auto w-fit max-w-[90%] rounded border border-amber-700 bg-stone-900/90 px-3 py-1 text-sm text-amber-100">
            {hud.message}
          </p>
        )}

        <div className="pointer-events-auto absolute bottom-36 left-1/2 z-[100001] flex max-w-[92%] -translate-x-1/2 gap-1 overflow-x-auto rounded-xl border border-amber-200/30 bg-stone-950/80 p-1.5 backdrop-blur-sm">
          {Object.entries(hud.players[0]?.inv ?? {}).filter(([, n]) => n > 0).map(([id, n]) => (
            <button key={id} onClick={() => setSelectedItem(selectedItem === id ? null : id)} className={cn("relative flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-[10px]", selectedItem === id ? "border-emerald-300 bg-emerald-300/20 text-emerald-100" : "border-white/10 bg-white/5 text-stone-200")}>
              <img src={url((items[id] ?? items.plank).file)} alt="" className="h-6 w-6 [image-rendering:pixelated]" />
              <span>{id === "fence" ? "Fence" : items[id]?.name ?? id}</span><b>×{n}</b>
            </button>
          ))}
          {selectedItem && <button onClick={() => setSelectedItem(null)} className="shrink-0 rounded-lg border border-red-300/40 px-2 text-[10px] text-red-200">✕</button>}
        </div>

        {isTouchDevice && (
          <div className={cn("pointer-events-none absolute inset-0 z-[100000] transition-opacity duration-700", touchControlsVisible ? "opacity-100" : "opacity-0")}>
            {hud.players.map((player, i) => {
              const pos = ["left-0 top-0", "right-0 top-0", "left-0 bottom-0", "right-0 bottom-0"][i];
              const stick = sticks[i];
              return <section key={player.id} className={cn("pointer-events-auto absolute flex items-center gap-1 bg-transparent p-0", pos, i % 2 === 1 && "flex-row-reverse")}>
                <div className="relative h-[76px] w-[76px] shrink-0 touch-none rounded-full bg-stone-900/25 sm:h-[80px] sm:w-[80px]"
                  onPointerDown={e => beginMove(i,e)} onPointerMove={e => moveStick(i,e)}
                  onPointerUp={e => resetStick(i,e)} onPointerCancel={e => resetStick(i,e)}
                  onLostPointerCapture={e => resetStick(i,e)}>
                  <div className="pointer-events-none absolute inset-[30%] rounded-full bg-white/10" />
                  <div className="pointer-events-none absolute left-1/2 top-1/2 h-6 w-6 rounded-full bg-amber-300/55 shadow-[0_0_8px_#e5b84a55]"
                    style={{ transform: `translate(calc(-50% + ${stick.x*17}px), calc(-50% + ${stick.y*17}px))` }} />
                  <span className="pointer-events-none absolute inset-x-0 bottom-1 text-center text-[6px] font-black text-amber-100/70">P{i+1}</span>
                </div>
                <div className="grid grid-cols-2 gap-0.5">{touch(i,"interact","✋")}{touch(i,"gather","⛏")}{touch(i,"run","➤")}{touch(i,"attack","⚔")}</div>
              </section>;
            })}
          </div>
        )}
      </div>

    </div>
  );
}
