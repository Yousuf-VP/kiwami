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
      // Keep the glow values in this scope so every star head can render safely.
      const glowAlpha = alpha * Math.min(1, .35 + depth * 1.1);
      const glowColor = `hsla(${s.hue}, 100%, 66%, ${glowAlpha})`;
      if (depth > .12 && !reduced) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.lineCap = "round";

        // Wide saturated bloom: this creates a visible light aura, not an outline.
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(x, y);
        ctx.strokeStyle = `hsla(${s.hue}, 100%, 58%, ${glowAlpha * .34})`;
        ctx.lineWidth = Math.max(3, radius * 6.5);
        ctx.shadowBlur = 30;
        ctx.shadowColor = glowColor;
        ctx.stroke();

        // Tighter colored energy around the bright center of each streak.
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(x, y);
        ctx.strokeStyle = `hsla(${s.hue}, 100%, 72%, ${glowAlpha * .72})`;
        ctx.lineWidth = Math.max(1.8, radius * 2.3);
        ctx.shadowBlur = 18;
        ctx.shadowColor = glowColor;
        ctx.stroke();

        // Hot near-white center keeps the streak crisp while the bloom stays soft.
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(x, y);
        ctx.strokeStyle = `rgba(238, 249, 255, ${glowAlpha * .92})`;
        ctx.lineWidth = Math.max(.8, radius * .72);
        ctx.shadowBlur = 10;
        ctx.shadowColor = "rgba(180, 225, 255, .95)";
        ctx.stroke();
        ctx.restore();
      }

      // Bright star head with a radial light halo.
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const haloRadius = radius * (depth > .72 ? 7 : 4.5);
      const halo = ctx.createRadialGradient(x, y, 0, x, y, haloRadius);
      halo.addColorStop(0, `hsla(${s.hue}, 100%, 86%, ${alpha * .82})`);
      halo.addColorStop(.22, `hsla(${s.hue}, 100%, 68%, ${alpha * .34})`);
      halo.addColorStop(1, `hsla(${s.hue}, 100%, 55%, 0)`);
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y, haloRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(245, 250, 255, ${alpha})`;
      ctx.shadowBlur = 12;
      ctx.shadowColor = glowColor;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(.8, radius * .72), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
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