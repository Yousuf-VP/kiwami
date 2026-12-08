/* Smooth pointer parallax for the layered KIWAMI space atmosphere. */
(() => {
  const root = document.documentElement;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  if (reduce || !fine) return;
  let targetX = 0, targetY = 0, currentX = 0, currentY = 0, raf = 0;
  const animate = () => {
    raf = 0;
    currentX += (targetX - currentX) * .085;
    currentY += (targetY - currentY) * .085;
    root.style.setProperty("--kwm-parallax-x", currentX.toFixed(2) + "px");
    root.style.setProperty("--kwm-parallax-y", currentY.toFixed(2) + "px");
    if (Math.abs(targetX-currentX) > .08 || Math.abs(targetY-currentY) > .08) raf = requestAnimationFrame(animate);
  };
  window.addEventListener("pointermove", event => {
    if (event.pointerType && event.pointerType !== "mouse" && event.pointerType !== "pen") return;
    targetX = (event.clientX / Math.max(window.innerWidth,1) - .5) * 58;
    targetY = (event.clientY / Math.max(window.innerHeight,1) - .5) * 42;
    if (!raf) raf = requestAnimationFrame(animate);
  }, { passive: true });
  window.addEventListener("blur", () => {
    targetX = 0; targetY = 0;
    if (!raf) raf = requestAnimationFrame(animate);
  }, { passive: true });
})();