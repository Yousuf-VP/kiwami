/* KIWAMI homepage press feedback — uses the same .is-pressed state as the existing card system. */
(() => {
  const selector = "#gamesViewport .game-card, .experience-card, .studio-panel, .developer-card, .cta-panel";
  const bind = () => {
    document.querySelectorAll(selector).forEach(panel => {
      if (panel.dataset.kwmPushBound === "1") return;
      panel.dataset.kwmPushBound = "1";
      const release = () => {
        panel.classList.remove("is-push-pressed");
        if (!panel.matches(".game-card")) panel.classList.remove("is-pressed");
      };
      panel.addEventListener("pointerdown", event => {
        if (event.button !== undefined && event.button !== 0) return;
        panel.classList.add("is-push-pressed");
        if (panel.matches(".game-card")) panel.classList.add("is-pressed");
      }, { passive: true });
      ["pointerup","pointercancel","pointerleave","lostpointercapture"].forEach(type =>
        panel.addEventListener(type, release, { passive: true })
      );
      panel.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
          panel.classList.add("is-push-pressed");
          if (panel.matches(".game-card")) panel.classList.add("is-pressed");
        }
      });
      panel.addEventListener("keyup", release);
      panel.addEventListener("blur", release);
    });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind, { once: true });
  else bind();
  console.info("[KIWAMI] Tactile card + panel press effects ready.");
})();
