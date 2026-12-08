/* KIWAMI UX enhancement interactions — passive pointer ambience only.
   Existing menu, account, game, carousel, and reveal listeners are untouched. */
(() => {
  const root = document.documentElement;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  if (reducedMotion || !finePointer) return;

  let frame = 0;
  let nextX = window.innerWidth * .5;
  let nextY = window.innerHeight * .24;
  let currentX = nextX;
  let currentY = nextY;

  const render = () => {
    frame = 0;
    currentX += (nextX - currentX) * .12;
    currentY += (nextY - currentY) * .12;
    root.style.setProperty("--kwm-pointer-x", currentX.toFixed(1) + "px");
    root.style.setProperty("--kwm-pointer-y", currentY.toFixed(1) + "px");
    if (Math.abs(nextX - currentX) > .35 || Math.abs(nextY - currentY) > .35) {
      frame = requestAnimationFrame(render);
    }
  };

  window.addEventListener("pointermove", event => {
    if (event.pointerType && event.pointerType !== "mouse" && event.pointerType !== "pen") return;
    nextX = event.clientX;
    nextY = event.clientY;
    if (!frame) frame = requestAnimationFrame(render);
  }, { passive: true });

  window.addEventListener("blur", () => {
    nextX = window.innerWidth * .5;
    nextY = window.innerHeight * .24;
    if (!frame) frame = requestAnimationFrame(render);
  }, { passive: true });
})();
