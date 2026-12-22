/* KIWAMI mobile navigation reliability layer */
(() => {
  const init = () => {
    const toggle = document.getElementById("menuToggle");
    const links = document.getElementById("navLinks");
    if (!toggle || !links || toggle.dataset.mobileNavReady === "true") return;
    toggle.dataset.mobileNavReady = "true";
    toggle.type = "button";

    const setOpen = (open) => {
      links.classList.toggle("open", open);
      toggle.classList.toggle("open", open);
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
      links.setAttribute("aria-hidden", String(!open));
    };

    setOpen(false);

    // Capture the tap so the legacy handler cannot toggle the menu twice.
    document.addEventListener("click", (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      if (target.closest("#menuToggle")) {
        event.preventDefault();
        event.stopImmediatePropagation();
        setOpen(toggle.getAttribute("aria-expanded") !== "true");
        return;
      }
      if (target.closest("#navLinks a")) {
        setOpen(false);
        return;
      }
      if (links.classList.contains("open") && !target.closest("#siteHeader")) {
        setOpen(false);
      }
    }, true);

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && links.classList.contains("open")) {
        setOpen(false);
        toggle.focus();
      }
    });
    window.addEventListener("resize", () => {
      if (window.matchMedia("(min-width: 761px)").matches) setOpen(false);
    }, { passive: true });
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
