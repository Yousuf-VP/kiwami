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
  useEffect(() => scene.current?.setSelectedItem(selectedItem), [selectedItem, started]);

  const touch = (player: number, action: Parameters<WorldScene["press"]>[0], label: string) => (
    <button
      className={cn("h-8 w-8 touch-none select-none rounded-full border bg-stone-950/90 text-xs font-black shadow-[0_0_10px_#d69e3540] active:scale-95", action === "attack" ? "border-red-300/80 text-red-100 active:bg-red-300 active:text-stone-900" : "border-amber-200 text-amber-100 active:bg-amber-300 active:text-stone-900") }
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
      { id: "greenwood", name: "GREENWOOD", detail: "Lush forests • gentle rivers" },
      { id: "frostpeak", name: "FROSTPEAK", detail: "Frozen peaks • drifting snow" },
      { id: "sunken-sands", name: "SUNKEN SANDS", detail: "Golden dunes • ancient secrets" },
      { id: "hollow-marsh", name: "HOLLOW MARSH", detail: "Misty wetlands • strange lights" },
      { id: "forgotten-kingdom", name: "FORGOTTEN KINGDOM", detail: "Overgrown ruins • lost paths" },
    ];
    return (
      <div className="absolute inset-0 z-20 flex min-h-0 items-center justify-center overflow-y-auto bg-transparent px-4 py-8 text-amber-50">
        <div ref={host} className="pointer-events-none absolute inset-0 -z-10 overflow-hidden [image-rendering:pixelated]" />
        <div className="pointer-events-none absolute inset-0 bg-black/25" />
        <div className="relative z-10 w-full max-w-2xl">
          <header className="mb-7 text-center">
            <div className="mb-2 text-xs font-bold tracking-[0.45em] text-amber-300">KIWAMI ORIGINAL SURVIVAL</div>
            <h1 className="text-5xl font-black tracking-[0.18em] text-amber-100 drop-shadow-[0_4px_0_#49351b] sm:text-7xl">WILDLAST</h1>
            <p className="mt-3 text-sm text-stone-300 sm:text-base">Explore a living wilderness. Gather, craft, and survive.</p>
          </header>
          <section className="rounded-2xl border border-amber-200/25 bg-stone-950/35 p-4 shadow-2xl backdrop-blur-sm sm:p-5">
            <div className="mb-3 flex items-center justify-between"><h2 className="text-xs font-bold tracking-[0.25em] text-amber-300">CHOOSE YOUR REGION</h2><span className="text-[10px] text-stone-400">5 BIOMES</span></div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {BIOMES.map((b) => (
                <button key={b.id} onClick={() => setBiome(b.id)} className={cn("rounded-xl border p-3 text-left transition-all", biome === b.id ? "border-amber-300 bg-amber-300/15 ring-1 ring-amber-300/50" : "border-white/10 bg-white/5 hover:border-amber-200/50")}>
                  <span className="block text-sm font-extrabold tracking-wider">{b.name}</span><span className="mt-1 block text-xs text-stone-400">{b.detail}</span>
                </button>
              ))}
            </div>
            <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/25 p-3">
              <div><div className="text-sm font-bold">Starting time</div><div className="text-xs text-stone-400">Day and night continue automatically.</div></div>
              <button onClick={() => setNight(!night)} className="rounded-lg border border-amber-200/40 px-4 py-2 text-xs font-bold text-amber-100">{night ? "🌙 NIGHT" : "☀️ DAY"}</button>
            </div>
            <button onClick={() => setStarted(true)} className="mt-4 w-full rounded-xl border border-amber-200 bg-amber-300 px-5 py-4 text-base font-black tracking-[0.22em] text-stone-950 shadow-[0_5px_0_#80551a] transition hover:bg-amber-200 active:translate-y-1 active:shadow-none">ENTER THE WILDERNESS</button>
          </section>
          <div className="mt-5 grid grid-cols-2 gap-2 text-center text-[11px] text-stone-400 sm:grid-cols-4">
            <div className="rounded-lg bg-white/5 p-2"><b className="block text-amber-200">WASD</b>Move</div><div className="rounded-lg bg-white/5 p-2"><b className="block text-amber-200">SHIFT</b>Run</div><div className="rounded-lg bg-white/5 p-2"><b className="block text-amber-200">G</b>Gather</div><div className="rounded-lg bg-white/5 p-2"><b className="block text-amber-200">E</b>Interact</div>
          </div>
          <p className="mt-5 text-center text-[10px] tracking-widest text-stone-600">WILDLAST • SURVIVE THE WILD</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div className="relative min-h-0 flex-1">
        <div className="absolute right-2 top-2 z-[100001] flex gap-2">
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
            const corner = ["left-2 top-2", "right-2 top-2", "left-2 bottom-32", "right-2 bottom-32"][i];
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

        {(isTouchDevice || touchControlsVisible) && (
          <div className="pointer-events-none absolute inset-0 z-[100000]">
            {hud.players.map((player, i) => {
              const pos = ["left-3 top-14", "right-3 top-14", "left-3 bottom-3", "right-3 bottom-3"][i];
              const stick = sticks[i];
              return <section key={player.id} className={cn("pointer-events-auto absolute flex items-center gap-1 rounded-xl border border-amber-200/20 bg-stone-950/35 p-1 backdrop-blur-[2px]", pos, i % 2 === 1 && "flex-row-reverse")}>
                <div className="relative h-[84px] w-[84px] shrink-0 touch-none rounded-full border border-amber-200/45 bg-stone-900/45 shadow-[inset_0_0_14px_#0008] sm:h-[92px] sm:w-[92px]"
                  onPointerDown={e => beginMove(i,e)} onPointerMove={e => moveStick(i,e)}
                  onPointerUp={e => resetStick(i,e)} onPointerCancel={e => resetStick(i,e)}
                  onLostPointerCapture={e => resetStick(i,e)}>
                  <div className="pointer-events-none absolute inset-[27%] rounded-full border border-white/15" />
                  <div className="pointer-events-none absolute left-1/2 top-1/2 h-8 w-8 rounded-full border border-amber-100/70 bg-amber-300/35 shadow-[0_0_10px_#e5b84a55]"
                    style={{ transform: `translate(calc(-50% + ${stick.x*22}px), calc(-50% + ${stick.y*22}px))` }} />
                  <span className="pointer-events-none absolute inset-x-0 bottom-1.5 text-center text-[7px] font-black text-amber-100/70">P{i+1}</span>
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
