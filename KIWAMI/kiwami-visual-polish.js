/* Small, performance-conscious interactions for the KIWAMI visual polish layer. */
(() => {
  const root = document.documentElement;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let scrollQueued = false;
  const updateScroll = () => {
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    root.style.setProperty("--kwm-scroll", String(Math.min(1, Math.max(0, window.scrollY / max))));
    scrollQueued = false;
  };
  const onScroll = () => {
    if (!scrollQueued) {
      scrollQueued = true;
      requestAnimationFrame(updateScroll);
    }
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });
  updateScroll();

  if (reduced || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  const surfaces = document.querySelectorAll(".game-card, .experience-card, .developer-card, .studio-panel");
  surfaces.forEach(surface => {
    surface.addEventListener("pointermove", event => {
      const rect = surface.getBoundingClientRect();
      surface.style.setProperty("--kwm-spot-x", (event.clientX - rect.left) + "px");
      surface.style.setProperty("--kwm-spot-y", (event.clientY - rect.top) + "px");
    }, { passive: true });
    surface.addEventListener("pointerleave", () => {
      surface.style.setProperty("--kwm-spot-x", "50%");
      surface.style.setProperty("--kwm-spot-y", "50%");
    }, { passive: true });
  });
})();
