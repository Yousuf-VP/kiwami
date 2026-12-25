import { useEffect, useRef, useState } from "react";
import {
  Actor, BIOMES, characters, creatures, effects, items, manifest, propGroups, uiPieces, url, validation,
} from "../game/pack";
import { Btn } from "./Play";

const px = "[image-rendering:pixelated]";
const checker = "bg-[repeating-conic-gradient(#3a3648_0_25%,#322e40_0_50%)] bg-[length:16px_16px]";

/** Plays a list of sheet frames on a canvas. */
function Sprite({ file, fw, fh, cols, frames, fps, scale }: { file: string; fw: number; fh: number; cols: number; frames: number[]; fps: number; scale: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = frames.join();
  useEffect(() => {
    const img = new Image();
    let timer = 0, i = 0;
    img.onload = () => {
      const draw = () => {
        const ctx = ref.current?.getContext("2d");
        if (!ctx) return;
        const f = frames[i++ % frames.length];
        ctx.clearRect(0, 0, fw, fh);
        ctx.drawImage(img, (f % cols) * fw, Math.floor(f / cols) * fh, fw, fh, 0, 0, fw, fh);
      };
      draw();
      timer = window.setInterval(draw, 1000 / fps);
    };
    img.src = url(file);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, key, fps]);
  return <canvas ref={ref} width={fw} height={fh} style={{ width: fw * scale, height: fh * scale }} className={px} />;
}

const Card = ({ title, sub, href, children }: { title: string; sub?: string; href?: string; children: React.ReactNode }) => (
  <figure className="flex flex-col items-center gap-1 rounded border border-stone-700 bg-stone-900 p-2">
    <div className={`${checker} flex min-h-20 w-full items-center justify-center overflow-auto rounded p-2`}>{children}</div>
    <figcaption className="text-center text-xs">
      <div className="text-stone-200">{title}</div>
      {sub && <div className="text-stone-500">{sub}</div>}
      {href && (
        <a className="text-amber-300 hover:underline" href={url(href)} download={href.split("/").pop()}>PNG sheet</a>
      )}
    </figcaption>
  </figure>
);

function Actors({ list }: { list: Record<string, Actor> }) {
  const [action, setAction] = useState("walk");
  const [dir, setDir] = useState("down");
  const actions = [...new Set(Object.keys(Object.values(list)[0].anims).map((k) => k.split("-")[0]))];
  return (
    <>
      <div className="mb-3 flex flex-wrap gap-1">
        {actions.map((a) => <Btn key={a} active={a === action} onClick={() => setAction(a)}>{a}</Btn>)}
        <span className="w-3" />
        {["down", "left", "right", "up"].map((d) => <Btn key={d} active={d === dir} onClick={() => setDir(d)}>{d}</Btn>)}
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3">
        {Object.entries(list).map(([id, c]) => {
          const a = c.anims[`${action}-${dir}`];
          return (
            <Card key={id} title={c.name} sub={`${id}-${action}-${dir} · ${a.frames.length} frames`} href={c.file}>
              <Sprite file={c.file} fw={c.frameWidth} fh={c.frameHeight} cols={c.columns} frames={a.frames} fps={a.frameRate} scale={3} />
            </Card>
          );
        })}
      </div>
    </>
  );
}

const Grid = ({ children, min = 130 }: { children: React.ReactNode; min?: number }) => (
  <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(auto-fill,minmax(${min}px,1fr))` }}>{children}</div>
);

const TABS = ["Characters", "Creatures", "Environment", "Tilesets", "Items", "Effects", "UI"];

export default function Browser() {
  const [tab, setTab] = useState("Characters");
  const [group, setGroup] = useState("greenwood");
  return (
    <div className="min-h-0 flex-1 overflow-auto p-3">
      <p className="mb-3 text-xs text-stone-400">
        {manifest.counts.animations} animations · {validation.pngFiles} PNG files · validator: {validation.ok ? "passed" : "failed"} ({validation.animationFramesChecked} frames checked, {validation.errors.length} errors, {validation.warnings.length} warnings)
      </p>
      <div className="mb-4 flex flex-wrap gap-1">
        {TABS.map((t) => <Btn key={t} active={t === tab} onClick={() => setTab(t)}>{t}</Btn>)}
      </div>

      {tab === "Characters" && <Actors list={characters} />}
      {tab === "Creatures" && <Actors list={creatures} />}

      {tab === "Environment" && (
        <>
          <div className="mb-3 flex flex-wrap gap-1">
            {[...BIOMES, { id: "structures", name: "Structures" }, { id: "resources", name: "Resources" }].map((b) => (
              <Btn key={b.id} active={b.id === group} onClick={() => setGroup(b.id)}>{b.name}</Btn>
            ))}
          </div>
          <Grid min={220}>
            {Object.entries(propGroups[group]).map(([id, p]) => (
              <Card key={id} title={id} sub={p.layers ? "trunk + canopy layers" : `${p.width}×${p.height}`} href={p.file}>
                {p.layers ? (
                  <div className="relative" style={{ width: p.width * 1.5, height: p.height * 1.5 }}>
                    <img alt={`${id} trunk`} src={url(p.layers.trunk)} className={`${px} absolute inset-0 h-full w-full`} />
                    <img alt={`${id} canopy`} src={url(p.layers.canopy)} className={`${px} absolute inset-0 h-full w-full`} />
                  </div>
                ) : p.frames ? (
                  <Sprite file={p.file!} fw={p.frameWidth!} fh={p.frameHeight!} cols={p.frames} frames={[0, 1, 2, 3]} fps={4} scale={3} />
                ) : (
                  <img alt={id} src={url(p.file!)} className={px} style={{ width: p.width * (p.width > 90 ? 1.5 : 2) }} />
                )}
              </Card>
            ))}
          </Grid>
        </>
      )}

      {tab === "Tilesets" && (
        <Grid min={420}>
          {manifest.textures.filter((t) => t.category === "tileset").map((t) => (
            <Card key={t.key} title={t.key} sub={`${t.width}×${t.height} · 32px tiles`} href={t.file}>
              <img alt={t.key} src={url(t.file)} className={`${px} w-full`} />
            </Card>
          ))}
        </Grid>
      )}

      {tab === "Items" && (
        <Grid min={110}>
          {Object.entries(items).map(([id, it]) => (
            <Card key={id} title={it.name} sub={it.category} href={it.file}>
              <img alt={it.name} src={url(it.file)} className={`${px} h-16 w-16`} />
            </Card>
          ))}
        </Grid>
      )}

      {tab === "Effects" && (
        <Grid min={200}>
          {Object.entries(effects).map(([id, e]) => (
            <Card key={id} title={id} sub={`${e.frames} frames · ${e.frameRate} fps`} href={e.file}>
              <Sprite file={e.file} fw={e.frameWidth} fh={e.frameHeight} cols={e.frames} frames={Array.from({ length: e.frames }, (_, i) => i)} fps={e.frameRate} scale={e.frameWidth > 100 ? 1 : 2.5} />
            </Card>
          ))}
        </Grid>
      )}

      {tab === "UI" && (
        <Grid>
          {Object.entries(uiPieces).map(([id, u]) => (
            <Card key={id} title={id} sub={`${u.width}×${u.height}`} href={u.file}>
              <img alt={id} src={url(u.file)} className={px} style={{ width: u.width * 2 }} />
            </Card>
          ))}
        </Grid>
      )}
    </div>
  );
}
