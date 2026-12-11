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

  const count = mobile ? 220 : 520;
  const maxDepth = 220;
  const random = (min, max) => min + Math.random() * (max - min);
  const seed = star => {
    star.x = random(-width * .72, width * .72);
    star.y = random(-height * .72, height * .72);
    star.z = random(5, maxDepth);
    star.pz = star.z;
    star.size = random(.45, 1.65);
    star.twinkle = random(0.55, 1);
    star.phase = random(0, Math.PI * 2);
    const colorRoll = Math.random();
    star.hue = colorRoll < .28 ? 195 : colorRoll < .52 ? 275 : colorRoll < .7 ? 42 : 215;
  };
  const resize = () => {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 1.1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    stars.forEach(seed);
  };
  for (let i = 0; i < count; i++) { const s = {}; stars.push(s); }
  resize();
  window.addEventListener("resize", resize, { passive: true });
  const draw = time => {
    if (document.hidden) { frame = 0; return; }
    if (time - lastRender < 1000 / 30) { frame = requestAnimationFrame(draw); return; }
    lastRender = time;
    const dt = Math.min((time - (last || time)) / 16.67, 2.2);
    last = time;
    ctx.clearRect(0, 0, width, height);
    const cx = width * .5, cy = height * .5;
    const speed = reduced ? 0 : (mobile ? 7.5 : 10.5) * dt;

    // Dimensional warp tunnel: restrained concentric energy ripples around the vanishing point.
    if (!reduced) {
      const pulse = (time * .085) % 1;
      for (let ring = 0; ring < 3; ring++) {
        const phase = (pulse + ring / 3) % 1;
        const radius = 28 + phase * Math.max(width, height) * .72;
        ctx.beginPath();
        ctx.ellipse(cx, cy, radius * 1.12, radius * .68, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(111, 164, 255, ${(1 - phase) * .075})`;
        ctx.lineWidth = 1 + (1 - phase) * 2;
        ctx.shadowBlur = 18;
        ctx.shadowColor = "rgba(117, 105, 255, .24)";
        ctx.stroke();
      }
      ctx.shadowBlur = 0;
      const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.min(width, height) * .32);
      core.addColorStop(0, "rgba(205, 224, 255, .20)");
      core.addColorStop(.16, "rgba(105, 143, 255, .075)");
      core.addColorStop(1, "rgba(50, 75, 180, 0)");
      ctx.fillStyle = core;
      ctx.fillRect(0, 0, width, height);
    }

    for (const s of stars) {
      s.pz = s.z;
      s.z -= speed * (1 + (maxDepth - s.z) / maxDepth * .55);
      if (s.z < 1.8) { seed(s); s.z = maxDepth; s.pz = maxDepth; }
      const scale = 520 / s.z;
      const x = cx + s.x * scale;
      const y = cy + s.y * scale;
      const oldScale = 520 / Math.max(s.pz, 1.8);
      const ox = cx + s.x * oldScale;
      const oy = cy + s.y * oldScale;
      if (x < -120 || x > width + 120 || y < -120 || y > height + 120) {
        seed(s);
        s.z = maxDepth;
        s.pz = maxDepth;
        continue;
      }
      const depth = 1 - s.z / maxDepth;
      const twinkle = .78 + Math.sin(time * .0012 + s.phase) * .18;
      const alpha = Math.min((.22 + depth * .68) * twinkle * s.twinkle, .88);
      const radius = s.size * (.55 + depth * 1.55);
      if (depth > .12 && !reduced) {
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(x, y);
        ctx.strokeStyle = `hsla(${s.hue}, 92%, 88%, ${alpha * Math.min(.92, .2 + depth * 1.05)})`;
        ctx.lineWidth = Math.max(.7, radius * (depth > .72 ? 1.7 : .95));
        ctx.shadowBlur = depth > .55 ? 13 : 2;
        ctx.shadowColor = `hsla(${s.hue}, 100%, 78%, ${alpha * .65})`;
        ctx.stroke();
        ctx.shadowBlur = 0;
      }
      ctx.beginPath();
      ctx.fillStyle = `hsla(${s.hue}, 72%, ${78 + depth * 18}%, ${alpha})`;
      ctx.shadowBlur = depth > .68 ? 7 : 2;
      ctx.shadowColor = `hsla(${s.hue}, 90%, 82%, ${alpha * .65})`;
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      if (depth > .88 && s.size > 1.25) {
        ctx.strokeStyle = `rgba(225, 235, 255, ${alpha * .3})`;
        ctx.lineWidth = .55;
        ctx.beginPath(); ctx.moveTo(x - 3, y); ctx.lineTo(x + 3, y); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x, y - 3); ctx.lineTo(x, y + 3); ctx.stroke();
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