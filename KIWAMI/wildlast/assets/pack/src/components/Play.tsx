import { useEffect, useRef, useState } from "react";
import Phaser from "phaser";
import { BIOMES, BiomeId, characters, items, loadImages, url } from "../game/pack";
import { Hud, WorldScene } from "../game/WorldScene";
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
  const [heroes, setHeroes] = useState(["rowan", "mira"]);
  const [two, setTwo] = useState(false);
  const [night, setNight] = useState(false);
  const [hud, setHud] = useState<Hud>({ players: [], message: "" });
  const [error, setError] = useState("");

  useEffect(() => {
    let game: Phaser.Game | null = null;
    let dead = false;
    let observer: ResizeObserver | null = null;
    loadImages()
      .then((images) => {
        if (dead || !host.current) return;
        const el = host.current;
        const world = new WorldScene({ biome, heroes: heroes.slice(0, two ? 2 : 1), night, images, onHud: setHud });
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
  }, [biome, heroes, two]);

  useEffect(() => scene.current?.setNight(night), [night]);

  const touch = (action: Parameters<WorldScene["press"]>[0], label: string) => (
    <button
      className="h-12 w-12 touch-none select-none rounded-full border-2 border-amber-200/70 bg-stone-900/70 text-xs font-bold text-amber-100 active:bg-amber-300 active:text-stone-900"
      onPointerDown={() => scene.current?.press(action, true)}
      onPointerUp={() => scene.current?.press(action, false)}
      onPointerLeave={() => scene.current?.press(action, false)}
      onPointerCancel={() => scene.current?.press(action, false)}
    >
      {label}
    </button>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-stone-700 px-3 py-2">
        {BIOMES.map((b) => (
          <Btn key={b.id} active={biome === b.id} onClick={() => setBiome(b.id)}>{b.name}</Btn>
        ))}
        <span className="mx-1 h-5 w-px bg-stone-600" />
        {[0, 1].slice(0, two ? 2 : 1).map((slot) => (
          <label key={slot} className="flex items-center gap-1 text-sm">
            P{slot + 1}
            <select
              className="rounded border-2 border-stone-600 bg-stone-800 px-1 py-1"
              value={heroes[slot]}
              onChange={(e) => { setHeroes(heroes.map((h, i) => (i === slot ? e.target.value : h))); e.target.blur(); }}
            >
              {HEROES.map((h) => <option key={h} value={h}>{characters[h].name} · {characters[h].role}</option>)}
            </select>
          </label>
        ))}
        <Btn active={two} onClick={() => setTwo(!two)}>2 players</Btn>
        <Btn active={night} onClick={() => setNight(!night)}>Night</Btn>
      </div>

      <div className="relative min-h-[320px] flex-1">
        <div ref={host} className="absolute inset-0 overflow-hidden [image-rendering:pixelated]" />
        {error && <p className="absolute inset-0 grid place-items-center text-red-300">{error}</p>}
        <div className="pointer-events-none absolute inset-x-2 top-2 flex justify-between gap-2">
          {hud.players.map((p, i) => (
            <div key={i} className={cn("flex max-w-[48%] gap-2 rounded border-2 border-amber-700 bg-stone-900/85 p-2", i === 1 && "ml-auto")}>
              <img src={url(`ui/portrait-${p.id}.png`)} alt={characters[p.id].name} className="h-10 w-10 [image-rendering:pixelated]" />
              <div>
                <div className="flex items-center gap-0.5">
                  {[0, 1, 2, 3, 4].map((n) => (
                    <img key={n} alt="" src={url(`ui/heart-${n < p.hp ? "full" : "empty"}.png`)} className="h-4 w-[18px] [image-rendering:pixelated]" />
                  ))}
                  {p.down && <span className="ml-2 text-xs text-red-300">Down</span>}
                </div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {Object.entries(p.inv).map(([id, n]) => (
                    <span key={id} title={items[id].name} className="relative">
                      <img src={url(items[id].file)} alt={items[id].name} className="h-7 w-7 [image-rendering:pixelated]" />
                      <b className="absolute -bottom-1 right-0 text-[10px] text-white [text-shadow:0_1px_2px_#000]">{n}</b>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
        {hud.message && (
          <p className="pointer-events-none absolute inset-x-0 bottom-3 mx-auto w-fit max-w-[90%] rounded border border-amber-700 bg-stone-900/90 px-3 py-1 text-sm text-amber-100">
            {hud.message}
          </p>
        )}
        <div className="absolute inset-x-3 bottom-12 hidden justify-between pointer-coarse:flex">
          <div className="grid grid-cols-3 gap-1">
            <span />{touch("up", "▲")}<span />
            {touch("left", "◀")}{touch("run", "RUN")}{touch("right", "▶")}
            <span />{touch("down", "▼")}<span />
          </div>
          <div className="flex items-end gap-2">{touch("interact", "USE")}{touch("gather", "GET")}{touch("attack", "ATK")}</div>
        </div>
      </div>

      <div className="border-t border-stone-700 px-3 py-1.5 text-xs text-stone-400">
        <b className="text-amber-200">P1</b> WASD move · L-Shift run · F attack · hold G gather · E interact
        <span className="mx-2">|</span>
        <b className="text-sky-300">P2</b> Arrows · R-Shift run · , attack · hold . gather · / interact
      </div>
    </div>
  );
}
