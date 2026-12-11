
/* =========================================
   KIWAMI — INTERACTIONS
   Navigation · Scroll · Carousel
========================================= */

document.addEventListener("DOMContentLoaded", () => {

  function wireGameCards(scope = document) {
    scope.querySelectorAll(".game-card[data-game-card-launch]").forEach(card => {
      if (card.dataset.launchWired === "true") return;
      card.dataset.launchWired = "true";
      card.addEventListener("click", event => {
        if (event.target.closest("a, button, input, select, textarea, label")) return;
        const playLink = card.querySelector(".game-play-button[href]");
        if (playLink) window.location.href = playLink.href;
      });
      card.addEventListener("keydown", event => {
        if (event.target !== card || (event.key !== "Enter" && event.key !== " ")) return;
        event.preventDefault();
        const playLink = card.querySelector(".game-play-button[href]");
        if (playLink) window.location.href = playLink.href;
      });
      card.style.cursor = "pointer";
    });
  }
  wireGameCards();

  /* Whole game cards launch their linked game; inner links keep normal behavior. */
  document.addEventListener("click", event => {
    const card = event.target.closest?.("[data-game-card-launch]");
    if (!card || card.closest("[data-marquee-clone]")) return;
    if (event.target.closest("a, button, input, select, textarea, label")) return;
    const launch = card.querySelector(".game-play-button[href]");
    if (launch) window.location.assign(launch.href);
  });

  document.addEventListener("keydown", event => {
    const card = event.target.closest?.("[data-game-card-launch]");
    if (!card || event.target !== card || card.closest("[data-marquee-clone]")) return;
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    const launch = card.querySelector(".game-play-button[href]");
    if (launch) window.location.assign(launch.href);
  });


  const siteHeader = document.getElementById("siteHeader");
  const menuToggle = document.getElementById("menuToggle");
  const navLinks = document.getElementById("navLinks");
  const allNavLinks = document.querySelectorAll(".nav-link");

  /* -------------------------
     MOBILE NAVIGATION
  ------------------------- */

  function closeMenu() {
    if (!navLinks || !menuToggle) return;

    navLinks.classList.remove("open");
    menuToggle.classList.remove("open");
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.setAttribute("aria-label", "Open navigation");
  }

  if (menuToggle && navLinks) {
    menuToggle.addEventListener("click", () => {
      const isOpen = navLinks.classList.toggle("open");

      menuToggle.classList.toggle("open", isOpen);
      menuToggle.setAttribute("aria-expanded", String(isOpen));
      menuToggle.setAttribute(
        "aria-label",
        isOpen ? "Close navigation" : "Open navigation"
      );
    });

    allNavLinks.forEach(link => {
      link.addEventListener("click", closeMenu);
    });

    document.addEventListener("click", event => {
      if (
        navLinks.classList.contains("open") &&
        !navLinks.contains(event.target) &&
        !menuToggle.contains(event.target)
      ) {
        closeMenu();
      }
    });
  }

  /* -------------------------
     HEADER SCROLL EFFECT
  ------------------------- */

  function updateHeader() {
    if (!siteHeader) return;

    siteHeader.classList.toggle(
      "header-scrolled",
      window.scrollY > 25
    );
  }

  updateHeader();
  window.addEventListener("scroll", updateHeader, { passive: true });

  /* -------------------------
     SCROLL REVEAL
  ------------------------- */

  const revealElements = document.querySelectorAll(".reveal");

  if ("IntersectionObserver" in window) {
    const revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add("visible");
          observer.unobserve(entry.target);
        }
      });
    }, {
      threshold: 0.12,
      rootMargin: "0px 0px -35px 0px"
    });

    revealElements.forEach(element => {
      revealObserver.observe(element);
    });
  } else {
    revealElements.forEach(element => {
      element.classList.add("visible");
    });
  }

  /* -------------------------
     ACTIVE NAV LINK
  ------------------------- */

  const sections = document.querySelectorAll("main section[id]");

  if ("IntersectionObserver" in window) {
    const sectionObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;

        const sectionId = entry.target.id;

        allNavLinks.forEach(link => {
          const isActive =
            link.getAttribute("href") === `#${sectionId}`;

          link.classList.toggle("active", isActive);
        });
      });
    }, {
      rootMargin: "-35% 0px -55% 0px"
    });

    sections.forEach(section => {
      sectionObserver.observe(section);
    });
  }

  /* -------------------------
     INFINITE GAME MARQUEE
  ------------------------- */

  const gamesViewport = document.getElementById("gamesViewport");
  const gamesTrack = document.getElementById("gamesTrack");
  const gamesPrev = document.getElementById("gamesPrev");
  const gamesNext = document.getElementById("gamesNext");
  const reduceGameMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (gamesViewport && gamesTrack) {
    // Keep one authoritative set of cards; clones only create the seamless loop.
    gamesTrack.querySelectorAll("[data-marquee-clone]").forEach(clone => clone.remove());
    const originalCards = Array.from(gamesTrack.querySelectorAll(".game-card"));
    const clones = originalCards.map(card => {
      const clone = card.cloneNode(true);
      clone.setAttribute("data-marquee-clone", "true");
      clone.setAttribute("aria-hidden", "true");

      // Marquee copies begin outside the visible viewport. Force their artwork
      // to load now so later cards never appear blank when the loop reaches them.
      clone.querySelectorAll("img").forEach(image => {
        image.loading = "eager";
        image.decoding = "async";
        if (image.currentSrc) image.src = image.currentSrc;
      });

      clone.querySelectorAll("a, button, input, select, textarea, [tabindex]").forEach(control => {
        control.setAttribute("tabindex", "-1");
      });
      return clone;
    });
    clones.forEach(clone => gamesTrack.appendChild(clone));
    wireGameCards(gamesTrack);

    gamesViewport.setAttribute("role", "region");
    gamesViewport.setAttribute("aria-roledescription", "carousel");
    gamesViewport.setAttribute("aria-label", "Featured games");
    gamesTrack.setAttribute("aria-live", "off");

    let cycleWidth = 0;
    let offset = 0;
    let previousFrame = 0;
    let lastMotionFrame = 0;
    let frameRequest = 0;
    let focused = false;
    let pointerInsideCarousel = false;
    let pauseUntil = 0;
    const pixelsPerSecond = 34;

    const measureLoop = () => {
      const firstSetWidth = originalCards.reduce((total, card) => {
        const style = window.getComputedStyle(card);
        const margin = parseFloat(style.marginRight) || 0;
        return total + card.getBoundingClientRect().width + margin;
      }, 0);
      cycleWidth = Math.max(0, firstSetWidth);
      if (cycleWidth > 0) offset %= cycleWidth;
      renderTrack();
    };

    const renderTrack = () => {
      gamesTrack.style.transform = `translate3d(${-offset}px, 0, 0)`;
    };

    const moveByCard = direction => {
      if (!originalCards.length) return;
      const first = originalCards[0];
      const step = first.getBoundingClientRect().width +
        (parseFloat(window.getComputedStyle(first).marginRight) || 0);
      if (!step) return;
      offset = ((offset + direction * step) % Math.max(cycleWidth, 1) + Math.max(cycleWidth, 1)) % Math.max(cycleWidth, 1);
      pauseUntil = performance.now() + 1800;
      renderTrack();
    };

    gamesPrev?.addEventListener("click", () => moveByCard(-1));
    gamesNext?.addEventListener("click", () => moveByCard(1));

    // Pause the marquee while the pointer is anywhere over the carousel.
    gamesViewport.addEventListener("pointerenter", e => { if(e.pointerType !== "touch") pointerInsideCarousel = true; });
    gamesViewport.addEventListener("pointerleave", e => { if(e.pointerType !== "touch") pointerInsideCarousel = false; });
    gamesViewport.addEventListener("focusin", () => { focused = true; });
    gamesViewport.addEventListener("focusout", () => {
      requestAnimationFrame(() => {
        focused = gamesViewport.contains(document.activeElement);
      });
    });
    gamesViewport.addEventListener("touchstart", () => {
      pauseUntil = performance.now() + 2400;
    }, { passive: true });

    const animate = now => {
      if (document.hidden) {
        previousFrame = 0;
        frameRequest = 0;
        return;
      }
      const delta = previousFrame ? Math.min((now - previousFrame) / 1000, 0.05) : 0;
      previousFrame = now;
      // Pace decorative carousel updates at 30 FPS to reduce unnecessary work.
      if (now - lastMotionFrame < 1000 / 30) {
        frameRequest = requestAnimationFrame(animate);
        return;
      }
      lastMotionFrame = now;

      if (!reduceGameMotion && !focused && !pointerInsideCarousel && now >= pauseUntil && cycleWidth > 0) {
        offset = (offset + pixelsPerSecond * delta) % cycleWidth;
        renderTrack();
      }
      frameRequest = requestAnimationFrame(animate);
    };

    measureLoop();
    // Re-measure after images/fonts finish loading so the loop distance is exact.
    window.addEventListener("load", measureLoop, { once: true });
    if (document.fonts?.ready) document.fonts.ready.then(measureLoop);
    if ("ResizeObserver" in window) {
      const resizeObserver = new ResizeObserver(measureLoop);
      resizeObserver.observe(gamesViewport);
      originalCards.forEach(card => resizeObserver.observe(card));
    } else {
      window.addEventListener("resize", measureLoop, { passive: true });
    }

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && !frameRequest) {
        previousFrame = 0;
        frameRequest = requestAnimationFrame(animate);
      }
    });

    if (!reduceGameMotion) frameRequest = requestAnimationFrame(animate);
  }

  /* SHARED 3D PANEL INPUT: mouse, hand tracking, and touch */
  const reducePanelMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const panelSelector = ["#gamesTrack > .game-card",".experience-card",".studio-panel",".developer-card",".cta-panel"].join(", ");
  const panels = reducePanelMotion ? [] : Array.from(document.querySelectorAll(panelSelector));

  function resetPanel(card) {
    if (!card) return;
    card.classList.remove("is-3d-hover");
    card.style.setProperty("--card-rx","0deg");
    card.style.setProperty("--card-ry","0deg");
    card.style.setProperty("--card-lift","0px");
    card.style.setProperty("--card-scale","1");
    card.style.setProperty("--pointer-x","50%");
    card.style.setProperty("--pointer-y","50%");
  }
  function movePanel(card,x,y,intensity=1) {
    if (!card || !panels.includes(card)) return;
    const rect=card.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const localX=Math.max(0,Math.min(1,(x-rect.left)/rect.width));
    const localY=Math.max(0,Math.min(1,(y-rect.top)/rect.height));
    card.classList.add("is-3d-hover");
    card.style.setProperty("--card-rx",`${((.5-localY)*31*intensity).toFixed(2)}deg`);
    card.style.setProperty("--card-ry",`${((localX-.5)*33*intensity).toFixed(2)}deg`);
    card.style.setProperty("--card-lift",`${(intensity*14).toFixed(1)}px`);
    card.style.setProperty("--card-scale",`${(1+intensity*.022).toFixed(3)}`);
    card.style.setProperty("--pointer-x",`${(localX*100).toFixed(2)}%`);
    card.style.setProperty("--pointer-y",`${(localY*100).toFixed(2)}%`);
  }
  panels.forEach(card => {
    card.classList.add("kiwami-3d-panel");
    card.addEventListener("pointerenter",e=>{if(e.pointerType!=="touch")card.classList.add("is-3d-hover");});
    card.addEventListener("pointermove",e=>{
      if(e.pointerType==="touch"&&e.buttons===0)return;
      movePanel(card,e.clientX,e.clientY,e.pointerType === "touch" ? 0.48 : 1);
    });
    card.addEventListener("pointerdown",e=>{if(e.pointerType==="touch")movePanel(card,e.clientX,e.clientY,.48);});
    card.addEventListener("pointerup",e=>{if(e.pointerType==="touch")window.setTimeout(()=>resetPanel(card),520);});
    card.addEventListener("pointerleave",e=>{if(e.pointerType!=="touch")resetPanel(card);});
    card.addEventListener("pointercancel",()=>resetPanel(card));
  });

  // Drive mouse tilt from the document-level pointer stream. This avoids waiting
  // for pointerleave/enter transitions on nested card content and updates every move.
  document.addEventListener("pointermove", e => {
    if (e.pointerType !== "mouse") return;
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    const panel = hit?.closest?.(".kiwami-3d-panel");
    if (panel && panels.includes(panel)) {
      movePanel(panel, e.clientX, e.clientY, 1);
      panel.classList.add("is-3d-hover");
    }
  }, { passive: true });

  // Webcam hand coordinates drive the same panel response as a physical pointer.
  // Keep the active panel highlighted as well as its nested button/link target.
  let virtualHoverPanel = null;
  document.addEventListener("kiwami:virtual-pointer",e=>{
    const d=e.detail||{},target=d.target;
    const hit = Number.isFinite(d.x) && Number.isFinite(d.y) ? document.elementFromPoint(d.x,d.y) : null;
    const panel = hit?.closest?.(".kiwami-3d-panel") || target?.closest?.(".kiwami-3d-panel") || (target && panels.includes(target) ? target : null);
    if(panel && panels.includes(panel)) {
      if(virtualHoverPanel && virtualHoverPanel !== panel) {
        virtualHoverPanel.classList.remove("hand-cursor-hover");
        resetPanel(virtualHoverPanel);
      }
      virtualHoverPanel = panel;
      panel.classList.add("hand-cursor-hover");
      movePanel(panel,d.x,d.y,1.12);
    } else {
      if(virtualHoverPanel) virtualHoverPanel.classList.remove("hand-cursor-hover");
      virtualHoverPanel = null;
      panels.forEach(card=>{
        card.classList.remove("hand-cursor-hover");
        if(card.classList.contains("is-3d-hover"))resetPanel(card);
      });
    }
  });


  /* GAME CARD TILT — delegated directly to the carousel, including loop clones.
     This is intentionally independent from the shared panel registry. */
  const gameViewport = document.getElementById("gamesViewport");
  let activeGameCard = null;

  function tiltGameCard(card, clientX, clientY, intensity = 1) {
    if (!card) return;
    const rect = card.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    const rx = ((0.5 - py) * 25 * intensity).toFixed(2);
    const ry = ((px - 0.5) * 29 * intensity).toFixed(2);
    card.classList.add("is-3d-hover");
    card.style.setProperty("--card-rx", rx + "deg");
    card.style.setProperty("--card-ry", ry + "deg");
    card.style.setProperty("--card-lift", (12 * intensity) + "px");
    card.style.setProperty("--card-scale", (1 + 0.018 * intensity).toFixed(3));
    card.style.setProperty("--pointer-x", (px * 100).toFixed(2) + "%");
    card.style.setProperty("--pointer-y", (py * 100).toFixed(2) + "%");
    card.style.setProperty("transform",
      "perspective(1050px) rotateX(" + rx + "deg) rotateY(" + ry +
      "deg) translate3d(0,-" + (12 * intensity) +
      "px,0) scale(" + (1 + 0.018 * intensity).toFixed(3) + ")", "important");
    activeGameCard = card;
  }

  function resetGameCard(card) {
    if (!card) return;
    card.classList.remove("is-3d-hover", "hand-cursor-hover");
    ["--card-rx","--card-ry","--card-lift","--card-scale","--pointer-x","--pointer-y"].forEach((name, index) => {
      card.style.removeProperty(name);
    });
    card.style.removeProperty("transform");
    if (activeGameCard === card) activeGameCard = null;
  }

  if (gameViewport) {
    gameViewport.addEventListener("pointermove", e => {
      if (e.pointerType === "touch") return;
      const card = e.target.closest?.(".game-card");
      if (!card || !gameViewport.contains(card)) {
        if (activeGameCard) resetGameCard(activeGameCard);
        return;
      }
      if (activeGameCard && activeGameCard !== card) resetGameCard(activeGameCard);
      tiltGameCard(card, e.clientX, e.clientY, 1);
    }, { passive: true });

    gameViewport.addEventListener("pointerleave", () => {
      if (activeGameCard) resetGameCard(activeGameCard);
    });

    gameViewport.addEventListener("pointerdown", e => {
      if (e.pointerType !== "touch") return;
      const card = e.target.closest?.(".game-card");
      if (card) tiltGameCard(card, e.clientX, e.clientY, 0.55);
    }, { passive: true });

    gameViewport.addEventListener("pointerup", e => {
      if (e.pointerType === "touch" && activeGameCard) {
        const card = activeGameCard;
        window.setTimeout(() => resetGameCard(card), 420);
      }
    }, { passive: true });
  }

  document.addEventListener("kiwami:virtual-pointer", e => {
    const d = e.detail || {};
    const hit = Number.isFinite(d.x) && Number.isFinite(d.y)
      ? document.elementFromPoint(d.x, d.y) : null;
    const card = hit?.closest?.("#gamesViewport .game-card");
    if (card && gameViewport?.contains(card)) {
      if (activeGameCard && activeGameCard !== card) resetGameCard(activeGameCard);
      card.classList.add("hand-cursor-hover");
      tiltGameCard(card, d.x, d.y, 1.08);
    } else if (activeGameCard && gameViewport?.contains(activeGameCard)) {
      resetGameCard(activeGameCard);
    }
  });

  /* -------------------------
     CURRENT YEAR
  ------------------------- */

  const currentYear = document.getElementById("currentYear");

  if (currentYear) {
    currentYear.textContent = new Date().getFullYear();
  }

  /* -------------------------
     SHOOT-STREAK
  ------------------------- */

  // No embedded mini-game is initialized here.
  // The homepage anchor navigates directly to:
  // ./shoot-streak/index.html
});
