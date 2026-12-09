/* KIWAMI warp-speed star tunnel — independent decorative canvas. */
(() => {
  if (document.getElementById("kwmWarpStars")) return;
  const haze = document.createElement("div");
  haze.className = "kwm-space-haze";
  haze.setAttribute("aria-hidden", "true");
  const canvas = document.createElement("canvas");
  canvas.id = "kwmWarpStars";
  canvas.setAttribute("aria-hidden", "true");
  document.body.prepend(canvas);
  document.body.prepend(haze);

  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mobile = window.matchMedia("(max-width: 700px)").matches;
  const stars = [];
  let width = 0, height = 0, dpr = 1, frame = 0, last = 0, lastRender = 0;
  let pointerX = 0, pointerY = 0, driftX = 0, driftY = 0;
  const count = mobile ? 96 : 240;
  const maxDepth = 170;
  const random = (min, max) => min + Math.random() * (max - min);
  const seed = star => {
    star.x = random(-width * .8, width * .8);
    star.y = random(-height * .8, height * .8);
    star.z = random(5, maxDepth);
    star.pz = star.z;
    star.size = random(.45, 1.7);
    star.hue = Math.random() < .18 ? 190 : (Math.random() < .5 ? 260 : 220);
  };
  const resize = () => {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    stars.forEach(seed);
  };
  for (let i = 0; i < count; i++) { const s = {}; stars.push(s); }
  resize();
  window.addEventListener("resize", resize, { passive: true });
  window.addEventListener("pointermove", e => {
    pointerX = (e.clientX / Math.max(width, 1) - .5) * 2;
    pointerY = (e.clientY / Math.max(height, 1) - .5) * 2;
  }, { passive: true });

  const draw = time => {
    if (document.hidden) { frame = 0; return; }
    if (time - lastRender < 1000 / 30) { frame = requestAnimationFrame(draw); return; }
    lastRender = time;
    const dt = Math.min((time - (last || time)) / 16.67, 2.2);
    last = time;
    driftX += (pointerX * 22 - driftX) * .025;
    driftY += (pointerY * 16 - driftY) * .025;
    ctx.clearRect(0, 0, width, height);
    const cx = width * .5 + driftX, cy = height * .5 + driftY;
    const speed = reduced ? 0 : (mobile ? 1.35 : 2.45) * dt;
    for (const s of stars) {
      s.pz = s.z;
      s.z -= speed * (1 + (maxDepth - s.z) / maxDepth * .55);
      if (s.z < 1.8) { seed(s); s.z = maxDepth; s.pz = maxDepth; }
      const scale = 430 / s.z;
      const x = cx + s.x * scale;
      const y = cy + s.y * scale;
      const oldScale = 430 / Math.max(s.pz, 1.8);
      const ox = cx + s.x * oldScale;
      const oy = cy + s.y * oldScale;
      if (x < -80 || x > width + 80 || y < -80 || y > height + 80) {
        if (s.z < 12) seed(s);
        continue;
      }
      const depth = 1 - s.z / maxDepth;
      const alpha = Math.min(.18 + depth * .82, .94);
      const tail = reduced ? 0 : Math.min((speed * 430 / (s.z * s.z)) * 2.8, 90);
      const dx = x - cx, dy = y - cy;
      const len = Math.hypot(dx, dy) || 1;
      const tx = x - dx / len * tail;
      const ty = y - dy / len * tail;
      ctx.strokeStyle = `hsla(${s.hue}, 92%, ${72 + depth * 20}%, ${alpha})`;
      ctx.lineWidth = s.size * (.55 + depth * 1.25);
      ctx.beginPath();
      ctx.moveTo(reduced ? x : Math.min(ox, tx), reduced ? y : Math.min(oy, ty));
      ctx.lineTo(x, y);
      ctx.stroke();
      if (depth > .72) {
        ctx.fillStyle = `rgba(220, 228, 255, ${alpha * .7})`;
        ctx.fillRect(x - 1, y - 1, 2, 2);
      }
    }
    if (!reduced) frame = requestAnimationFrame(draw);
  };
  if (reduced) { stars.forEach(s => { s.z = maxDepth; }); draw(0); }
  else frame = requestAnimationFrame(draw);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !reduced && !frame) { last = 0; frame = requestAnimationFrame(draw); }
  });
})();