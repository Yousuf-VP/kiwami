/* KIWAMI motion layer — lightweight scroll progress and static reveal timing.
   Decorative star motion is handled by the single warp canvas. */
(() => {
  const root = document.documentElement;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const progress = document.createElement("div");
  progress.className = "kiwami-scroll-progress";
  progress.setAttribute("aria-hidden", "true");
  document.body.appendChild(progress);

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

  if (!reducedMotion) {
    document.querySelectorAll(".section-heading, .games-toolbar, .games-footer").forEach(group => {
      group.querySelectorAll(".eyebrow, h2, p, .carousel-controls, span").forEach((child, index) => {
        child.style.transitionDelay = Math.min(index * 45, 180) + "ms";
      });
    });
  }
})();
