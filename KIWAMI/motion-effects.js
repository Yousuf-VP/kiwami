/* KIWAMI motion layer — lightweight scroll progress only.
   Decorative star motion is handled by the single warp canvas. */
(() => {
  const root = document.documentElement;
  let queued = false;
  const update = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const amount = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    root.style.setProperty("--motion-scroll", amount.toFixed(4));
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
