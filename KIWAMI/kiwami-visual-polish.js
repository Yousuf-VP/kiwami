/* KIWAMI visual polish — scroll state only.
   Removed per-pointer card spotlight measurements to avoid layout work on every mouse event. */
(() => {
  const root = document.documentElement;
  let queued = false;
  const update = () => {
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    root.style.setProperty("--kwm-scroll", String(Math.min(1, Math.max(0, window.scrollY / max))));
    queued = false;
  };
  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(update);
  };
  window.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", queue, { passive: true });
  update();
})();
