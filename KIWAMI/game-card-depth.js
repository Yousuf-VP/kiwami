/* KIWAMI card interaction — CSS owns hover transforms; JS handles press feedback only. */
(() => {
  document.querySelectorAll(".game-card").forEach(card => {
    const release = () => card.classList.remove("is-pressed");
    card.addEventListener("pointerdown", event => {
      if (event.pointerType === "mouse" || event.pointerType === "pen") card.classList.add("is-pressed");
    }, { passive: true });
    card.addEventListener("pointerup", release, { passive: true });
    card.addEventListener("pointercancel", release, { passive: true });
    card.addEventListener("lostpointercapture", release, { passive: true });
    card.addEventListener("keyup", release);
    card.addEventListener("blur", release);
  });
})();
