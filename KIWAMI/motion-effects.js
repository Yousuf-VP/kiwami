/* KIWAMI — motion interactions (progressive enhancement) */
(() => {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const root = document.documentElement;

  // Scroll progress is passive and does not interfere with the hand-scroll controller.
  const progress = document.createElement("div");
  progress.className = "kiwami-scroll-progress";
  progress.setAttribute("aria-hidden", "true");
  document.body.appendChild(progress);

  let scrollQueued = false;
  const updateScrollProgress = () => {
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(() => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      const amount = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
      root.style.setProperty("--motion-scroll", amount.toFixed(4));
      scrollQueued = false;
    });
  };
  window.addEventListener("scroll", updateScrollProgress, { passive: true });
  window.addEventListener("resize", updateScrollProgress, { passive: true });
  updateScrollProgress();

  // Add small, staggered entrance offsets to existing reveal groups.
  if (!reducedMotion) {
    document.querySelectorAll(".section-heading, .games-toolbar, .games-footer").forEach((group) => {
      group.querySelectorAll(".eyebrow, h2, p, .carousel-controls, span").forEach((child, index) => {
        child.style.transitionDelay = Math.min(index * 65, 260) + "ms";
      });
    });
  }

  // Cards stay flat; ambient motion and scroll reveals remain active.

  // MotionVerse: layered purple nebula and a fine, slowly twinkling starfield.
  const scene = document.createElement("div");
  scene.className = "motionverse-scene";
  scene.setAttribute("aria-hidden", "true");

  const nebula = document.createElement("div");
  nebula.className = "motionverse-nebula";
  const stars = document.createElement("div");
  stars.className = "motionverse-stars";
  const dust = document.createElement("div");
  dust.className = "motionverse-dust";
  const vignette = document.createElement("div");
  vignette.className = "motionverse-vignette";

  // Add distinct, diagonal shooting stars on top of the ambient starfield.
  // A small pooled set keeps the effect lightweight and avoids per-frame DOM work.
  if (!reducedMotion) {
    const shootingStars = document.createElement("div");
    shootingStars.className = "motionverse-shooting-stars";
    shootingStars.setAttribute("aria-hidden", "true");
    const shootingStarCount = window.innerWidth <= 700 ? 5 : 9;

    for (let index = 0; index < shootingStarCount; index++) {
      const streak = document.createElement("span");
      streak.className = "motionverse-shooting-star";
      streak.style.setProperty("--shoot-x", (Math.random() * 78 - 12).toFixed(1) + "%");
      streak.style.setProperty("--shoot-y", (Math.random() * 58 - 16).toFixed(1) + "%");
      streak.style.setProperty("--shoot-length", (72 + Math.random() * 100).toFixed(0) + "px");
      streak.style.setProperty("--shoot-duration", (8 + Math.random() * 8).toFixed(2) + "s");
      streak.style.setProperty("--shoot-delay", (-Math.random() * 14).toFixed(2) + "s");
      shootingStars.appendChild(streak);
    }
    stars.appendChild(shootingStars);
  }

  // The main warp canvas is owned by warp-speed-space.js; avoid a second full-screen renderer.

  scene.append(nebula, stars, dust, vignette);
  document.body.prepend(scene);

  // Only a restrained parallax drift; the cosmic background remains atmospheric.
  if (!reducedMotion && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    let frame = 0;
    let targetX = 0;
    let targetY = 0;
    window.addEventListener("pointermove", (event) => {
      targetX = (event.clientX / window.innerWidth - .5) * -10;
      targetY = (event.clientY / window.innerHeight - .5) * -7;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        nebula.style.setProperty("--cosmic-x", targetX.toFixed(1) + "px");
        nebula.style.setProperty("--cosmic-y", targetY.toFixed(1) + "px");
        frame = 0;
      });
    }, { passive: true });
  }

})();
