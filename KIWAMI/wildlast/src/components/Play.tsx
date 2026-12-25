import { useEffect, useRef, useState } from "react";
import Phaser from "phaser";
import { BiomeId, characters, items, loadImages, url } from "../game/pack";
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
  const heroes = ["rowan"];
  const [night, setNight] = useState(false);
  const [hud, setHud] = useState<Hud>({ players: [], message: "" });
  const [error, setError] = useState("");
  const [stick, setStick] = useState({ x: 0, y: 0 });

  const moveStick = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const radius = rect.width * 0.34;
    const length = Math.hypot(dx, dy);
    const scale = length > radius ? radius / length : 1;
    const x = (dx * scale) / radius, y = (dy * scale) / radius;
    setStick({ x, y });
    scene.current?.setJoystick(x, y);
  };

  const resetStick = () => {
    setStick({ x: 0, y: 0 });
    scene.current?.setJoystick(0, 0);
  };

  useEffect(() => {
    let game: Phaser.Game | null = null;
    let dead = false;
    let observer: ResizeObserver | null = null;
    loadImages()
      .then((images) => {
        if (dead || !host.current) return;
        const el = host.current;
        const world = new WorldScene({ biome, heroes, night, images, onHud: setHud });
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
  }, [biome]);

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
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div className="relative min-h-0 flex-1">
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
        <div className="absolute inset-x-3 bottom-5 hidden items-end justify-between pointer-coarse:flex">
          <div
            className="relative h-28 w-28 touch-none rounded-full border-2 border-amber-200/70 bg-stone-950/45 shadow-lg"
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); moveStick(e); }}
            onPointerMove={(e) => { if (e.buttons) moveStick(e); }}
            onPointerUp={resetStick}
            onPointerCancel={resetStick}
          >
            <div className="pointer-events-none absolute left-1/2 top-1/2 h-11 w-11 rounded-full border-2 border-amber-100 bg-amber-300/80 shadow-md" style={{ transform: `translate(calc(-50% + ${stick.x * 32}px), calc(-50% + ${stick.y * 32}px))` }} />
          </div>
          <div className="flex items-end gap-2">
            {touch("run", "RUN")}{touch("interact", "USE")}{touch("gather", "GET")}{touch("attack", "ATK")}
          </div>
        </div>
      </div>

    </div>
  );
}
