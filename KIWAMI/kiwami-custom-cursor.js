/* KIWAMI signature cursor — lightweight, pointer-only, no dependencies. */
(() => {
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (!finePointer.matches) return;

  const cursor = document.createElement("div");
  cursor.id = "kiwamiCursor";
  cursor.setAttribute("aria-hidden", "true");
  cursor.innerHTML = '<span class="kw-cursor-halo"></span><span class="kw-cursor-core"></span><span class="kw-cursor-spark"></span>';
  document.body.appendChild(cursor);
  document.documentElement.classList.add("kiwami-cursor-enabled");

  let x = -100, y = -100, targetX = x, targetY = y, frame = 0;
  const interactive = "a,button,input,textarea,select,summary,[role='button'],[tabindex]:not([tabindex='-1']),.game-card,.experience-card,.developer-card";
  const render = () => {
    const ease = reducedMotion.matches ? 1 : .34;
    x += (targetX - x) * ease;
    y += (targetY - y) * ease;
    cursor.style.transform = `translate3d(${x - 19}px,${y - 19}px,0)`;
    if (Math.abs(targetX - x) + Math.abs(targetY - y) > .15) frame = requestAnimationFrame(render);
    else frame = 0;
  };
  document.addEventListener("pointermove", event => {
    if (event.pointerType !== "mouse") return;
    targetX = event.clientX;
    targetY = event.clientY;
    cursor.classList.add("is-visible");
    if (!frame) frame = requestAnimationFrame(render);
    const target = event.target instanceof Element ? event.target.closest(interactive) : null;
    cursor.classList.toggle("is-hovering", Boolean(target));
  }, { passive: true });
  document.addEventListener("pointerdown", event => {
    if (event.pointerType === "mouse") cursor.classList.add("is-pressing");
  }, { passive: true });
  document.addEventListener("pointerup", () => cursor.classList.remove("is-pressing"), { passive: true });
  document.addEventListener("pointerleave", event => {
    if (event.target === document.documentElement) cursor.classList.remove("is-visible");
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cursor.classList.remove("is-visible", "is-pressing");
  });
  document.addEventListener("pointerover", event => {
    const target = event.target instanceof Element ? event.target.closest(interactive) : null;
    cursor.classList.toggle("is-hovering", Boolean(target));
  }, { passive: true });
  document.addEventListener("pointerout", event => {
    if (!event.relatedTarget) cursor.classList.remove("is-hovering");
  }, { passive: true });
})();
