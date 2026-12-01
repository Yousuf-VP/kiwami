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

  // Pointer tilt is deliberately desktop-only; touch and webcam interaction stay untouched.
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  if (!reducedMotion && finePointer) {
    document.querySelectorAll(".game-card").forEach((card) => {
      let rect = null;
      let frame = 0;
      let latestX = 0;
      let latestY = 0;

      const paint = () => {
        frame = 0;
        if (!rect) return;
        const x = Math.max(0, Math.min(1, (latestX - rect.left) / rect.width));
        const y = Math.max(0, Math.min(1, (latestY - rect.top) / rect.height));
        const rotateY = (x - .5) * 13;
        const rotateX = (.5 - y) * 10;
        card.style.setProperty("--card-rx", rotateX.toFixed(2) + "deg");
        card.style.setProperty("--card-ry", rotateY.toFixed(2) + "deg");
        card.style.setProperty("--pointer-x", (x * 100).toFixed(1) + "%");
        card.style.setProperty("--pointer-y", (y * 100).toFixed(1) + "%");
        card.classList.add("is-pointer-active");
      };

      card.addEventListener("pointerenter", (event) => {
        rect = card.getBoundingClientRect();
        latestX = event.clientX;
        latestY = event.clientY;
        card.classList.add("is-pointer-active");
      });
      card.addEventListener("pointermove", (event) => {
        latestX = event.clientX;
        latestY = event.clientY;
        rect = card.getBoundingClientRect();
        if (!frame) frame = requestAnimationFrame(paint);
      });
      const reset = () => {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        rect = null;
        card.classList.remove("is-pointer-active");
        card.style.setProperty("--card-rx", "2deg");
        card.style.setProperty("--card-ry", "-2deg");
        card.style.setProperty("--pointer-x", "50%");
        card.style.setProperty("--pointer-y", "50%");
      };
      card.addEventListener("pointerleave", reset);
      card.addEventListener("pointercancel", reset);
    });
  }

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

  // Deterministic distribution keeps the star map stable between visits.
  for (let i = 0; i < 148; i++) {
    const star = document.createElement("i");
    const x = (i * 73.137 + (i % 7) * 11.3) % 100;
    const y = (i * 41.731 + (i % 11) * 7.9) % 100;
    const size = i % 19 === 0 ? 2.6 : i % 5 === 0 ? 1.8 : 1.1;
    const opacity = .25 + ((i * 17) % 60) / 100;
    star.className = "motionverse-star" + (i % 23 === 0 ? " bright cross" : i % 13 === 0 ? " bright" : "");
    star.style.setProperty("--star-x", x.toFixed(2) + "%");
    star.style.setProperty("--star-y", y.toFixed(2) + "%");
    star.style.setProperty("--star-size", size + "px");
    star.style.setProperty("--star-opacity", opacity.toFixed(2));
    star.style.setProperty("--star-duration", (3.8 + (i % 9) * .72).toFixed(2) + "s");
    star.style.setProperty("--star-delay", (-((i * 1.19) % 12)).toFixed(2) + "s");
    star.style.setProperty("--star-glow", (2 + (i % 4) * 1.4) + "px");
    star.style.setProperty("--star-color", i % 6 === 0 ? "#e8c9ff" : i % 4 === 0 ? "#d7c4ff" : "#f4efff");
    stars.appendChild(star);
  }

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
