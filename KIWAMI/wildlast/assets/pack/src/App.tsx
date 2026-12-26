import { useState } from "react";
import Play, { Btn } from "./components/Play";
import Browser from "./components/Browser";
import { packFiles } from "./game/pack";
import { zip } from "./utils/zip";

function downloadPack() {
  const files = packFiles().map((f) => ({
    name: f.path,
    data: "dataUrl" in f
      ? Uint8Array.from(atob(f.dataUrl.slice(f.dataUrl.indexOf(",") + 1)), (c) => c.charCodeAt(0))
      : new TextEncoder().encode(f.text),
  }));
  const a = document.createElement("a");
  a.href = URL.createObjectURL(zip(files));
  a.download = "wildlast-asset-pack.zip";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export default function App() {
  const [view, setView] = useState<"play" | "browse">("play");
  return (
    <div className="flex h-dvh flex-col bg-stone-950 font-mono text-stone-200">
      <header className="flex flex-wrap items-center gap-2 border-b-2 border-amber-800 px-3 py-2">
        <h1 className="mr-3 text-xl font-black tracking-[0.3em] text-amber-200">WILDLAST</h1>
        <Btn active={view === "play"} onClick={() => setView("play")}>Play demo</Btn>
        <Btn active={view === "browse"} onClick={() => setView("browse")}>Asset browser</Btn>
        <Btn className="ml-auto" onClick={downloadPack}>Download pack (.zip)</Btn>
      </header>
      {view === "play" ? <Play /> : <Browser />}
    </div>
  );
}
