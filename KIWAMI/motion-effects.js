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

  // Scroll-linked 3D depth: keep the motion subtle and only update visible artwork.
  // This runs on the homepage visuals only; game controls and embedded experiences are untouched.
  if (!reducedMotion) {
    const depthTargets = Array.from(document.querySelectorAll(
      ".hero-logo-image, .studio-visual, .developer-visual, .experience-art, .game-card .game-art"
    ));
    const depthEntries = depthTargets.map((element) => ({
      element,
      rect: null,
      visible: false
    }));

    const depthObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const item = depthEntries.find((candidate) => candidate.element === entry.target);
        if (item) item.visible = entry.isIntersecting;
      });
    }, { rootMargin: "18% 0px 18% 0px", threshold: 0 });

    depthEntries.forEach((item) => depthObserver.observe(item.element));

    let depthFrame = 0;
    const paintScrollDepth = () => {
      depthFrame = 0;
      const viewportHeight = Math.max(1, window.innerHeight);
      depthEntries.forEach((item) => {
        if (!item.visible) return;
        const rect = item.element.getBoundingClientRect();
        const centerOffset = (rect.top + rect.height * 0.5 - viewportHeight * 0.5) / viewportHeight;
        const progress = Math.max(-1, Math.min(1, centerOffset));
        const mobile = window.innerWidth <= 700;
        const travel = mobile ? 10 : 22;
        const tilt = mobile ? 1.4 : 3.2;
        item.element.style.setProperty("--scroll-depth-y", (-progress * travel).toFixed(2) + "px");
        item.element.style.setProperty("--scroll-depth-rotate", (progress * tilt).toFixed(2) + "deg");
        item.element.style.setProperty("--scroll-depth-scale", (1.015 - Math.abs(progress) * .012).toFixed(3));
      });
    };
    const queueScrollDepth = () => {
      if (!depthFrame) depthFrame = requestAnimationFrame(paintScrollDepth);
    };
    window.addEventListener("scroll", queueScrollDepth, { passive: true });
    window.addEventListener("resize", queueScrollDepth, { passive: true });
    queueScrollDepth();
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

  // A first-person hyperspace tunnel: stars accelerate outward from one vanishing point.
  // Canvas keeps hundreds of streaks smooth without creating hundreds of DOM nodes.
  const warpCanvas = document.createElement("canvas");
  warpCanvas.className = "motionverse-warp";
  warpCanvas.setAttribute("aria-hidden", "true");
  stars.appendChild(warpCanvas);

  if (!reducedMotion) {
    const context = warpCanvas.getContext("2d", { alpha: true });
    let width = 0;
    let height = 0;
    let pixelRatio = 1;
    let animationFrame = 0;
    let previousTime = 0;
    const starCount = Math.min(360, Math.max(190, Math.floor((window.innerWidth * window.innerHeight) / 4300)));
    const starField = [];

    const randomStar = (initial = false) => ({
      x: (Math.random() * 2 - 1) * 1.18,
      y: (Math.random() * 2 - 1) * 1.18,
      z: initial ? .08 + Math.random() * .92 : .92 + Math.random() * .08,
      previousX: 0,
      previousY: 0,
      previousZ: 0,
      seeded: false,
      tint: Math.random()
    });
    for (let i = 0; i < starCount; i++) starField.push(randomStar(true));

    const resizeWarp = () => {
      pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      warpCanvas.width = Math.round(width * pixelRatio);
      warpCanvas.height = Math.round(height * pixelRatio);
      warpCanvas.style.width = width + "px";
      warpCanvas.style.height = height + "px";
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    };
    resizeWarp();
    window.addEventListener("resize", resizeWarp, { passive: true });

    const drawWarp = (time) => {
      if (document.hidden) {
        animationFrame = 0;
        previousTime = 0;
        return;
      }
      const delta = previousTime ? Math.min((time - previousTime) / 1000, .045) : .016;
      previousTime = time;
      context.clearRect(0, 0, width, height);

      const centerX = width * .5;
      const centerY = height * .49;
      const focalLength = Math.min(width, height) * .76;
      const travelSpeed = 0.72;

      for (const star of starField) {
        const oldZ = star.z;
        star.z -= travelSpeed * delta;
        if (star.z <= .035) {
          Object.assign(star, randomStar(false));
          continue;
        }

        const scale = focalLength / star.z;
        const x = centerX + star.x * scale;
        const y = centerY + star.y * scale;
        const oldScale = focalLength / oldZ;
        const oldX = centerX + star.x * oldScale;
        const oldY = centerY + star.y * oldScale;

        const depth = 1 - star.z;
        const alpha = Math.min(.92, .22 + depth * .9);
        const lineWidth = .45 + depth * 1.65;
        const color = star.tint > .72 ? "211,190,255" : star.tint > .38 ? "235,225,255" : "255,255,255";

        context.beginPath();
        context.moveTo(oldX, oldY);
        context.lineTo(x, y);
        context.strokeStyle = `rgba(${color},${alpha})`;
        context.lineWidth = lineWidth;
        context.shadowBlur = depth > .55 ? 7 : 2;
        context.shadowColor = `rgba(183,135,255,${alpha * .8})`;
        context.stroke();

        if (depth > .7) {
          context.beginPath();
          context.arc(x, y, .7 + depth * 1.2, 0, Math.PI * 2);
          context.fillStyle = `rgba(255,255,255,${alpha})`;
          context.fill();
        }
      }
      context.shadowBlur = 0;
      animationFrame = requestAnimationFrame(drawWarp);
    };

    const startWarp = () => {
      if (!animationFrame && !document.hidden) animationFrame = requestAnimationFrame(drawWarp);
    };
    document.addEventListener("visibilitychange", startWarp);
    startWarp();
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
