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
  const shootingStars = [];
  let nextShooterAt = 0;
  let width = 0, height = 0, dpr = 1, frame = 0, last = 0, lastRender = 0;
  let pointerX = 0, pointerY = 0, driftX = 0, driftY = 0;
  const count = mobile ? 150 : 360;
  const maxDepth = 170;
  const random = (min, max) => min + Math.random() * (max - min);
  const seed = star => {
    star.x = random(-width * .8, width * .8);
    star.y = random(-height * .8, height * .8);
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
    driftX += (pointerX * 58 - driftX) * .045;
    driftY += (pointerY * 42 - driftY) * .045;
    ctx.clearRect(0, 0, width, height);
    const cx = width * .5 + driftX, cy = height * .5 + driftY;
    const speed = reduced ? 0 : (mobile ? 2.65 : 3.8) * dt;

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
      const twinkle = .78 + Math.sin(time * .0012 + s.phase) * .18;
      const alpha = Math.min((.22 + depth * .68) * twinkle * s.twinkle, .88);
      const radius = s.size * (.55 + depth * 1.55);
      if (depth > .12 && !reduced) {
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(x, y);
        ctx.strokeStyle = `hsla(${s.hue}, 92%, 88%, ${alpha * Math.min(.92, .2 + depth * 1.05)})`;
        ctx.lineWidth = Math.max(.55, radius * (depth > .72 ? 1.25 : .72));
        ctx.shadowBlur = depth > .7 ? 9 : 0;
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
    // Short-lived streaks cross the view at irregular intervals, like debris and meteors outside a fast ship.
    if (!reduced) {
      if (time >= nextShooterAt && shootingStars.length < (mobile ? 5 : 9)) {
        const angle = random(0, Math.PI * 2);
        const radius = random(35, Math.min(width, height) * .48);
        const cx0 = width * .5 + driftX;
        const cy0 = height * .5 + driftY;
        shootingStars.push({
          x: cx0 + Math.cos(angle) * radius,
          y: cy0 + Math.sin(angle) * radius,
          vx: Math.cos(angle) * random(7, 15),
          vy: Math.sin(angle) * random(7, 15),
          life: 0,
          maxLife: random(22, 42),
          length: random(24, 68),
          hue: Math.random() < .5 ? 195 : 275
        });
        nextShooterAt = time + random(180, 520);
      }
      for (let i = shootingStars.length - 1; i >= 0; i--) {
        const meteor = shootingStars[i];
        meteor.life += dt;
        meteor.x += meteor.vx * dt;
        meteor.y += meteor.vy * dt;
        const fade = Math.min(1, meteor.life / 4, (meteor.maxLife - meteor.life) / 7);
        const tailX = meteor.x - meteor.vx * meteor.length * .12;
        const tailY = meteor.y - meteor.vy * meteor.length * .12;
        const grad = ctx.createLinearGradient(tailX, tailY, meteor.x, meteor.y);
        grad.addColorStop(0, `hsla(${meteor.hue}, 95%, 75%, 0)`);
        grad.addColorStop(1, `rgba(245, 250, 255, ${Math.max(0, fade) * .95})`);
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(meteor.x, meteor.y);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.4 + Math.max(0, fade) * 1.5;
        ctx.shadowBlur = 12;
        ctx.shadowColor = `hsla(${meteor.hue}, 100%, 78%, .9)`;
        ctx.stroke();
        ctx.shadowBlur = 0;
        if (meteor.life >= meteor.maxLife) shootingStars.splice(i, 1);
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