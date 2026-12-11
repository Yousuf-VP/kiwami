/* Lightweight KIWAMI hyperspace background — capped at 30 FPS. */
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

  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });
  if (!ctx) return;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mobile = window.matchMedia("(max-width: 700px)").matches;
  const stars = [];
  const count = mobile ? 52 : 132;
  const maxDepth = 220;
  let width = 0, height = 0, dpr = 1, frame = 0, last = 0, lastRender = 0;

  const random = (min, max) => min + Math.random() * (max - min);
  const seed = star => {
    star.x = random(-width * .72, width * .72);
    star.y = random(-height * .72, height * .72);
    star.z = random(8, maxDepth);
  };
  const resize = () => {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, mobile ? .85 : 1);
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    stars.forEach(seed);
    if (reduced) draw(performance.now(), true);
  };

  for (let i = 0; i < count; i++) stars.push({});
  resize();
  window.addEventListener("resize", resize, { passive: true });

  function draw(time, staticFrame = false) {
    if (document.hidden && !staticFrame) { frame = 0; return; }
    if (!staticFrame && time - lastRender < 1000 / 30) {
      frame = requestAnimationFrame(draw);
      return;
    }
    lastRender = time;
    const step = last ? Math.min((time - last) / 16.67, 2.4) : 1;
    last = time;
    ctx.clearRect(0, 0, width, height);

    const cx = width * .5, cy = height * .5;
    const speed = reduced ? 0 : 6.2 * step;
    ctx.beginPath();
    ctx.lineCap = "round";
    for (const star of stars) {
      const oldZ = star.z;
      if (!staticFrame) star.z -= speed * (1 + (maxDepth - star.z) / maxDepth * .45);
      if (star.z < 3) { seed(star); star.z = maxDepth; }
      const scale = 500 / star.z;
      const x = cx + star.x * scale;
      const y = cy + star.y * scale;
      const oldScale = 500 / Math.max(oldZ, 3);
      const ox = cx + star.x * oldScale;
      const oy = cy + star.y * oldScale;
      if (x < -80 || x > width + 80 || y < -80 || y > height + 80) {
        seed(star);
        star.z = maxDepth;
        continue;
      }
      if (!reduced && star.z < oldZ) {
        ctx.moveTo(ox, oy);
        ctx.lineTo(x, y);
      }
    }
    ctx.strokeStyle = "rgba(255,255,255,.72)";
    ctx.lineWidth = mobile ? .72 : .9;
    ctx.globalAlpha = .82;
    ctx.stroke();

    ctx.beginPath();
    for (const star of stars) {
      const scale = 500 / Math.max(star.z, 3);
      const x = cx + star.x * scale;
      const y = cy + star.y * scale;
      if (x < -80 || x > width + 80 || y < -80 || y > height + 80) continue;
      const depth = 1 - star.z / maxDepth;
      ctx.moveTo(x + .7 + depth * .45, y);
      ctx.arc(x, y, .55 + depth * .65, 0, Math.PI * 2);
    }
    ctx.fillStyle = "#fff";
    ctx.globalAlpha = .9;
    ctx.fill();
    ctx.globalAlpha = 1;

    if (!reduced && !staticFrame) frame = requestAnimationFrame(draw);
  }

  resize();
  if (!reduced) frame = requestAnimationFrame(draw);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !reduced && !frame) {
      last = 0;
      lastRender = 0;
      frame = requestAnimationFrame(draw);
    }
  });
})();