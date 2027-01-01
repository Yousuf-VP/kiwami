import { useEffect } from "react";

export default function LoadingScreen({ onComplete }: { onComplete: () => void }) {
  useEffect(() => {
    // Startup is intentionally GPU-free. The previous intro created a second
    // Three.js context and loaded four GLBs before the gameplay renderer mounted.
    document.getElementById("livebox-boot-splash")?.remove();
    const timer = window.setTimeout(onComplete, 2100);
    console.info("[LIVEBOX] GPU-free startup; gameplay owns the single WebGL renderer.");
    return () => window.clearTimeout(timer);
  }, [onComplete]);

  return (
    <div className="livebox-loading-screen" style={{ position: "fixed", inset: 0, zIndex: 1000, overflow: "hidden", background: "#000", color: "#fff", display: "grid", placeItems: "center" }}>
      <style>{"@keyframes kwmIntroIn { from { opacity: 0; transform: translateY(16px) scale(.96); filter: blur(10px); } to { opacity: 1; transform: none; filter: blur(0); } } @keyframes kwmSweep { from { transform: translateX(-130%) skewX(-20deg); opacity: 0; } 25% { opacity: .8; } to { transform: translateX(130%) skewX(-20deg); opacity: 0; } } .livebox-intro-mark { position: relative; width: min(38vw, 190px); max-height: 24vh; object-fit: contain; animation: kwmIntroIn 1.1s .2s both; filter: drop-shadow(0 0 24px #ffffff30); } .livebox-intro-label { position: relative; margin-top: 22px; font: 700 10px/1.4 Inter,Arial,sans-serif; letter-spacing: .42em; color: #bbb; animation: kwmIntroIn .9s .65s both; } .livebox-intro-sweep { position: absolute; inset-block: 0; left: 36%; width: 28%; background: linear-gradient(90deg,transparent,#ffffff30,transparent); filter: blur(8px); animation: kwmSweep 2.1s .2s ease-in-out both; pointer-events: none; } @media(prefers-reduced-motion:reduce) { .livebox-intro-mark,.livebox-intro-label,.livebox-intro-sweep { animation: none; opacity: 1; } }"}</style>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "#000" }}>
        <div className="livebox-intro-sweep" />
        <img className="livebox-intro-mark" src="/assets/kiwami-logo.png" alt="KIWAMI Studios" />
        <span className="livebox-intro-label">A KIWAMI STUDIOS PRODUCTION</span>
      </div>
      <div style={{ position: "absolute", top: "7%", left: 0, right: 0, textAlign: "center", fontFamily: "Impact, Arial Narrow, sans-serif", fontSize: "clamp(3.4rem, 9vw, 7.5rem)", fontWeight: 900, letterSpacing: ".16em", lineHeight: 1, color: "#fff", pointerEvents: "none" }}>LIVEBOX</div>
    </div>
  );
}