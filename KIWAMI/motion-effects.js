/* KIWAMI — motion interactions (progressive enhancement) */
(() => {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const root = document.documentElement;

  // Scroll progress is passive and does not interfere with the hand-scroll controller.
  const progress = document.createElement("div");
  progress.className = "kiwami-scroll-progress";
  progress.setAttribute("aria-hidden", "true");
  document.body.appendChild(progress);

  let scrollQueued = false;
  const updateScrollProgress = () => {
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(() => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      const amount = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
      root.style.setProperty("--motion-scroll", amount.toFixed(4));
      scrollQueued = false;
    });
  };
  window.addEventListener("scroll", updateScrollProgress, { passive: true });
  window.addEventListener("resize", updateScrollProgress, { passive: true });
  updateScrollProgress();

  // Add small, staggered entrance offsets to existing reveal groups.
  if (!reducedMotion) {
    document.querySelectorAll(".section-heading, .games-toolbar, .games-footer").forEach((group) => {
      group.querySelectorAll(".eyebrow, h2, p, .carousel-controls, span").forEach((child, index) => {
        child.style.transitionDelay = Math.min(index * 65, 260) + "ms";
      });
    });
  }

  // Pointer tilt is deliberately desktop-only; touch and webcam interaction stay untouched.
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  if (!reducedMotion && finePointer) {
    document.querySelectorAll(".game-card").forEach((card) => {
      let rect = null;
      let frame = 0;
      let latestX = 0;
      let latestY = 0;

      const paint = () => {
        frame = 0;
        if (!rect) return;
        const x = Math.max(0, Math.min(1, (latestX - rect.left) / rect.width));
        const y = Math.max(0, Math.min(1, (latestY - rect.top) / rect.height));
        const rotateY = (x - .5) * 13;
        const rotateX = (.5 - y) * 10;
        card.style.setProperty("--card-rx", rotateX.toFixed(2) + "deg");
        card.style.setProperty("--card-ry", rotateY.toFixed(2) + "deg");
        card.style.setProperty("--pointer-x", (x * 100).toFixed(1) + "%");
        card.style.setProperty("--pointer-y", (y * 100).toFixed(1) + "%");
        card.classList.add("is-pointer-active");
      };

      card.addEventListener("pointerenter", (event) => {
        rect = card.getBoundingClientRect();
        latestX = event.clientX;
        latestY = event.clientY;
        card.classList.add("is-pointer-active");
      });
      card.addEventListener("pointermove", (event) => {
        latestX = event.clientX;
        latestY = event.clientY;
        rect = card.getBoundingClientRect();
        if (!frame) frame = requestAnimationFrame(paint);
      });
      const reset = () => {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        rect = null;
        card.classList.remove("is-pointer-active");
        card.style.setProperty("--card-rx", "2deg");
        card.style.setProperty("--card-ry", "-2deg");
        card.style.setProperty("--pointer-x", "50%");
        card.style.setProperty("--pointer-y", "50%");
      };
      card.addEventListener("pointerleave", reset);
      card.addEventListener("pointercancel", reset);
    });
  }

  // MotionVerse: lightweight CSS 3D atmosphere behind the existing homepage.
  const scene=document.createElement("div");scene.className="motionverse-scene";scene.setAttribute("aria-hidden","true");
  const orbA=document.createElement("span"),orbB=document.createElement("span"),orbC=document.createElement("span");
  orbA.className="motionverse-orb motionverse-orb-a";orbB.className="motionverse-orb motionverse-orb-b";orbC.className="motionverse-orb motionverse-orb-c";
  const particleLayer=document.createElement("div");particleLayer.className="motionverse-particles";
  const particleColors=["#00f0ff","#547cff","#ff007f"];
  for(let i=0;i<34;i++){const p=document.createElement("i");p.className="motionverse-particle";p.style.setProperty("--particle-x",((i*37.7)%100)+"%");p.style.setProperty("--particle-y",((i*61.3)%100)+"%");p.style.setProperty("--particle-size",(i%5===0?3:1.5)+"px");p.style.setProperty("--particle-color",particleColors[i%3]);p.style.setProperty("--particle-opacity",(0.2+(i%5)*.09).toFixed(2));p.style.setProperty("--particle-duration",(9+(i%8)*1.7)+"s");p.style.setProperty("--particle-delay",(-((i*1.37)%16))+"s");p.style.setProperty("--particle-drift",((i%2?1:-1)*(12+(i%7)*4))+"px");particleLayer.appendChild(p)}
  scene.append(orbA,orbB,orbC,particleLayer);document.body.prepend(scene);
  if(!reducedMotion){let queued=0,px=0,py=0;const paint=()=>{queued=0;scene.style.setProperty("--scene-x",px.toFixed(1)+"px");scene.style.setProperty("--scene-y",py.toFixed(1)+"px")};window.addEventListener("pointermove",e=>{px=(e.clientX/innerWidth-.5)*-22;py=(e.clientY/innerHeight-.5)*-16;if(!queued)queued=requestAnimationFrame(paint)},{passive:true});let scrollFrame=0;window.addEventListener("scroll",()=>{if(scrollFrame)return;scrollFrame=requestAnimationFrame(()=>{scene.style.setProperty("--scene-scroll",(scrollY*-.035).toFixed(1)+"px");scrollFrame=0})},{passive:true})}

})();
