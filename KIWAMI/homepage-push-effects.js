/* KIWAMI homepage tactile press state.
   Visual-only: does not intercept clicks or change navigation/game behavior. */
(() => {
  const selector = [
    "#gamesViewport .game-card",
    ".experience-card",
    ".studio-panel",
    ".developer-card",
    ".home-player-card",
    ".cta-panel"
  ].join(",");

  document.querySelectorAll(selector).forEach(panel => {
    const release = () => panel.classList.remove("is-push-pressed");

    panel.addEventListener("pointerdown", event => {
      if (event.button !== undefined && event.button !== 0) return;
      panel.classList.add("is-push-pressed");
    }, { passive: true });

    ["pointerup", "pointercancel", "pointerleave", "lostpointercapture"].forEach(type => {
      panel.addEventListener(type, release, { passive: true });
    });

    panel.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") panel.classList.add("is-push-pressed");
    });
    panel.addEventListener("keyup", release);
    panel.addEventListener("blur", release);
  });

  console.info("[KIWAMI] Homepage card + panel tactile push effects loaded.");
})();
