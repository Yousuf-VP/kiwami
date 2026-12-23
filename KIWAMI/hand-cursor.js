(() => {
  const button = document.getElementById("handCursorToggle");
  if (!button) return;

  let detector = null, stream = null, video = null, layer = null, cursor = null;
  let visionModulePromise = null;
  let animationFrame = 0, lastInference = 0, lastVideoTime = -1;
  let active = false, previousFrame = 0, hoveredElement = null;
  let pointerTracking = false, lastRenderTime = 0, lastPointerPoseAt = 0, lastPointerUiUpdate = 0;
  let openPalmWasOpen = false, lastClickAt = 0;
  let cursorX = innerWidth / 2, cursorY = innerHeight / 2;
  let targetCursorX = cursorX, targetCursorY = cursorY;
  let scrollVelocity = 0;
  let originalScrollBehavior = "";
  let gestureCandidate = "", gestureSince = 0, activeScrollGesture = "", lastGestureSeenAt = 0;
  const clamp = (v,min,max) => Math.max(min,Math.min(max,v));
  const POINTER_SENSITIVITY = 1.22;
  const createAdaptiveFilter = (minCutoff = 2.2, beta = 0.12, derivativeCutoff = 1) => {
    let lastTime = 0, lastRaw = 0, filtered = 0, filteredDerivative = 0, initialized = false;
    const smoothingAlpha = (cutoff, dt) => {
      const tau = 1 / (2 * Math.PI * cutoff);
      return 1 / (1 + tau / Math.max(dt, 0.001));
    };
    return {
      reset() { lastTime = 0; lastRaw = 0; filtered = 0; filteredDerivative = 0; initialized = false; },
      filter(value, timestamp) {
        if (!initialized) {
          initialized = true; lastTime = timestamp; lastRaw = value; filtered = value;
          return value;
        }
        const dt = clamp((timestamp - lastTime) / 1000, 1 / 120, 0.1);
        const rawDerivative = (value - lastRaw) / dt;
        const derivativeAlpha = smoothingAlpha(derivativeCutoff, dt);
        filteredDerivative += derivativeAlpha * (rawDerivative - filteredDerivative);
        const cutoff = minCutoff + beta * Math.abs(filteredDerivative);
        const valueAlpha = smoothingAlpha(cutoff, dt);
        filtered += valueAlpha * (value - filtered);
        lastRaw = value; lastTime = timestamp;
        return filtered;
      }
    };
  };
  const pointerFilterX = createAdaptiveFilter(4.2, 0.18, 1.2);
  const pointerFilterY = createAdaptiveFilter(4.2, 0.18, 1.2);

  function buildOverlay() {
    layer = document.createElement("div");
    layer.className = "hand-cursor-layer";
    layer.innerHTML = '<div class="hand-cursor" aria-hidden="true"><svg viewBox="0 0 26 34" focusable="false"><path class="pointer-shape" d="M2.2 1.5 2.2 27.2 8.5 20.8 14.2 32 18.3 29.9 12.7 18.7 22.1 17.1Z"/></svg></div><div class="hand-cursor-hint" role="status">INDEX = MOVE <span>·</span> OPEN PALM = CLICK <span>·</span> PEACE = SCROLL DOWN <span>·</span> 3 FINGERS = SCROLL UP</div>';
    document.body.appendChild(layer);
    cursor = layer.querySelector(".hand-cursor");
    video = document.createElement("video");
    video.className = "hand-cursor-video";
    video.autoplay = true; video.muted = true; video.playsInline = true;
    video.setAttribute("aria-hidden","true");
    document.body.appendChild(video);
  }

  function setButtonState(on,label) {
    button.setAttribute("aria-pressed",String(on));
    button.querySelector(".cursor-toggle-label").textContent = label || "HAND CONTROL";
    button.querySelector(".cursor-toggle-sub").textContent = on ? "TRACKING ACTIVE" : "CAMERA POINTER";
    button.setAttribute("aria-label",on ? "Disable hand cursor controls" : "Enable hand cursor controls");
  }

  function dispatchHover(target, entering) {
    if (!target) return;
    const type = entering ? "pointerover" : "pointerout";
    const mouseType = entering ? "mouseover" : "mouseout";
    try {
      target.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:1,pointerType:"mouse",isPrimary:true,clientX:cursorX,clientY:cursorY}));
      target.dispatchEvent(new MouseEvent(mouseType,{bubbles:true,clientX:cursorX,clientY:cursorY,view:window}));
      target.dispatchEvent(new PointerEvent(entering?"pointerenter":"pointerleave",{bubbles:false,pointerId:1,pointerType:"mouse",isPrimary:true,clientX:cursorX,clientY:cursorY}));
      target.dispatchEvent(new MouseEvent(entering?"mouseenter":"mouseleave",{bubbles:false,clientX:cursorX,clientY:cursorY,view:window}));
    } catch (error) {
      target.dispatchEvent(new Event(entering?"mouseover":"mouseout",{bubbles:true}));
    }
  }

  function updateHover(target) {
    if (target === hoveredElement) {
      if (target) {
        target.dispatchEvent(new PointerEvent("pointermove",{bubbles:true,pointerId:1,pointerType:"mouse",isPrimary:true,clientX:cursorX,clientY:cursorY}));
        target.dispatchEvent(new MouseEvent("mousemove",{bubbles:true,clientX:cursorX,clientY:cursorY,view:window}));
      }
      return;
    }
    if (hoveredElement) {
      hoveredElement.classList.remove("hand-cursor-hover");
      dispatchHover(hoveredElement,false);
    }
    hoveredElement = target;
    if (hoveredElement) {
      hoveredElement.classList.add("hand-cursor-hover");
      dispatchHover(hoveredElement,true);
    }
    if (cursor) cursor.classList.toggle("hovering",Boolean(target));
  }

  function getTarget(x,y) {
    const element = document.elementFromPoint(x,y);
    if (!element) return null;
    const target = element.closest("a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),summary,[role='button'],[tabindex]:not([tabindex='-1']),label,.kiwami-3d-panel,.game-card");
    if (!target || target === button || target.closest(".hand-cursor-layer,[inert]")) return null;
    if (target.getAttribute("aria-hidden")==="true" || target.getAttribute("aria-disabled")==="true") return null;
    return target;
  }

  function clickTarget(target) {
    if (!target || target.matches(":disabled") || target.getAttribute("aria-disabled")==="true") return;
    const now = performance.now();
    if (now-lastClickAt < 550) return;
    lastClickAt = now;
    cursor.classList.add("pressing");
    window.setTimeout(()=>cursor && cursor.classList.remove("pressing"),150);

    if (target.matches("input[type='range']")) {
      const rect = target.getBoundingClientRect();
      const ratio = clamp((cursorX-rect.left)/Math.max(rect.width,1),0,1);
      const min = Number(target.min||0), max = Number(target.max||100);
      const step = Number(target.step||1);
      const raw = min + ratio*(max-min);
      target.value = String(Math.round((raw-min)/step)*step+min);
      target.dispatchEvent(new Event("input",{bubbles:true}));
      target.dispatchEvent(new Event("change",{bubbles:true}));
    } else if (target.matches("input[type='checkbox'],input[type='radio']")) {
      target.click();
    } else if (target.matches("input,textarea")) {
      target.focus({preventScroll:true});
    } else if (target.matches("select")) {
      target.focus({preventScroll:true});
      target.click();
    } else {
      target.click();
    }
  }

  function scrollFromEdge(deltaSeconds) {
    const height = innerHeight, edge = Math.max(84, height * 0.16);
    let direction = 0, strength = 0;
    if (cursorY > height - edge) {
      direction = 1;
      strength = clamp((cursorY - (height - edge)) / edge, 0, 1);
    } else if (cursorY < edge) {
      direction = -1;
      strength = clamp((edge - cursorY) / edge, 0, 1);
    }

    // Accelerate quickly near the screen edge, then ease the velocity so
    // scrolling feels continuous instead of issuing choppy inference-timed steps.
    const gestureDirection = activeScrollGesture === "peace" ? 1 : activeScrollGesture === "three" ? -1 : 0;
    const desiredVelocity = gestureDirection ? gestureDirection * 1250 : direction * 1900 * Math.pow(strength, 1.35);
    if (cursor) cursor.classList.toggle("scrolling", Boolean(gestureDirection));
    const response = 1 - Math.exp(-14 * deltaSeconds);
    scrollVelocity += (desiredVelocity - scrollVelocity) * response;
    if (Math.abs(scrollVelocity) > 2) window.scrollBy(0, scrollVelocity * deltaSeconds);
    else scrollVelocity = 0;
  }

  function renderVirtualPointer(now) {
    if (!pointerTracking || !cursor) return;
    const dt = lastRenderTime ? Math.min((now - lastRenderTime) / 1000, 0.05) : 1 / 60;
    lastRenderTime = now;
    const alpha = 1 - Math.exp(-48 * dt);
    cursorX += (targetCursorX - cursorX) * alpha;
    cursorY += (targetCursorY - cursorY) * alpha;
    cursor.style.setProperty("--hand-screen-x", cursorX + "px");
    cursor.style.setProperty("--hand-screen-y", cursorY + "px");
    cursor.classList.add("visible");
    // Keep the cursor visually smooth, but throttle DOM hit-testing and
    // synthetic pointer events to avoid repeated main-thread work each frame.
    if (now - lastPointerUiUpdate >= 50) {
      lastPointerUiUpdate = now;
      const target = getTarget(cursorX, cursorY);
      updateHover(target);
      document.dispatchEvent(new CustomEvent("kiwami:virtual-pointer", {
        detail: { x: cursorX, y: cursorY, target: target?.closest(".kiwami-3d-panel") || target }
      }));
    }
    scrollFromEdge(dt);
  }

  function processFrame(now) {
    if(!active||!video||!detector)return;
    animationFrame=requestAnimationFrame(processFrame);
    if(document.hidden||video.readyState<2)return;
    renderVirtualPointer(now);
    if(video.currentTime===lastVideoTime || now-lastInference<1000/24)return;
    previousFrame=now; lastInference=now; lastVideoTime=video.currentTime;

    let result;
    try{result=detector.detectForVideo(video,now);}
    catch(error){console.warn("KIWAMI hand cursor frame skipped.",error);return;}

    if(!result.landmarks||!result.landmarks.length){
      // Ignore short detection gaps so one missed camera frame cannot blink the cursor.
      if(now-lastPointerPoseAt>700){
        pointerTracking = false;
        scrollVelocity = 0;
        cursor.classList.remove("visible","hovering","pressing");
        updateHover(null);
        document.dispatchEvent(new CustomEvent("kiwami:virtual-pointer",{detail:{x:cursorX,y:cursorY,target:null}}));
      }
      if(now-lastPointerPoseAt>500)openPalmWasOpen=false;
      previousFrame=0;
      return;
    }

    const hand=result.landmarks[0], tip=hand[8], thumb=hand[4], wrist=hand[0];
    const palmScale=Math.hypot(hand[9].x-hand[0].x,hand[9].y-hand[0].y)||.1;
    const wristDistance = point => Math.hypot(point.x-wrist.x,point.y-wrist.y);
    const fingerExtended = (tipIndex,pipIndex) => wristDistance(hand[tipIndex]) > wristDistance(hand[pipIndex]) * 1.12;
    const indexExtended=fingerExtended(8,6);
    const middleExtended=fingerExtended(12,10);
    const ringExtended=fingerExtended(16,14);
    const pinkyExtended=fingerExtended(20,18);
    const thumbExtended=Math.hypot(thumb.x-hand[5].x,thumb.y-hand[5].y)>palmScale*.72;
    const openPalm=indexExtended&&middleExtended&&ringExtended&&pinkyExtended&&thumbExtended;

    // Index fingertip controls pointer position; a folded index finger pauses it.
    if(indexExtended){
      // Expand the usable hand-motion range slightly, then apply adaptive
      // low-jitter filtering that becomes more responsive during fast movement.
      const normalizedX = clamp(0.5 + ((1 - tip.x) - 0.5) * POINTER_SENSITIVITY, 0, 1);
      const normalizedY = clamp(0.5 + (tip.y - 0.5) * POINTER_SENSITIVITY, 0, 1);
      targetCursorX = pointerFilterX.filter(normalizedX, now) * innerWidth;
      targetCursorY = pointerFilterY.filter(normalizedY, now) * innerHeight;
      lastPointerPoseAt = now;
      pointerTracking = true;
    }else if(now-lastPointerPoseAt>450){
      pointerTracking = false;
      scrollVelocity = 0;
      cursor.classList.remove("visible","hovering");
      updateHover(null);
      document.dispatchEvent(new CustomEvent("kiwami:virtual-pointer",{detail:{x:cursorX,y:cursorY,target:null}}));
    }

    // Hold a stable two- or three-finger pose briefly to trigger continuous scrolling.
    const isPeace = indexExtended && middleExtended && !ringExtended && !pinkyExtended;
    const isThree = indexExtended && middleExtended && ringExtended && !pinkyExtended;
    const detectedGesture = isPeace ? "peace" : isThree ? "three" : "";
    if (detectedGesture) {
      lastGestureSeenAt = now;
      if (gestureCandidate !== detectedGesture) { gestureCandidate = detectedGesture; gestureSince = now; }
      if (now - gestureSince >= 160) {
        activeScrollGesture = detectedGesture;
        pointerTracking = true;
        lastPointerPoseAt = now;
        if (cursor) cursor.classList.add("visible");
      }
    } else {
      gestureCandidate = "";
      gestureSince = 0;
      if (now - lastGestureSeenAt > 180) activeScrollGesture = "";
    }

    // One click on the transition into an open palm; holding the palm does not repeat.
    if(openPalm&&!openPalmWasOpen&&indexExtended&&!activeScrollGesture)clickTarget(getTarget(cursorX,cursorY));
    openPalmWasOpen=openPalm;
  }

  function stopTracking() {
    active=false;
    document.documentElement.classList.remove("hand-cursor-active");
    if(animationFrame)cancelAnimationFrame(animationFrame);
    animationFrame=0; previousFrame=0; pointerTracking=false; lastRenderTime=0; lastPointerUiUpdate=0; scrollVelocity=0;
    document.documentElement.style.scrollBehavior = originalScrollBehavior;
    if(stream)stream.getTracks().forEach(track=>track.stop());
    stream=null;
    if(video){video.pause();video.srcObject=null;video.remove();video=null;}
    if(detector){detector.close();detector=null;}
    if(hoveredElement){hoveredElement.classList.remove("hand-cursor-hover");dispatchHover(hoveredElement,false);}
    hoveredElement=null;
    document.dispatchEvent(new CustomEvent("kiwami:virtual-pointer",{detail:{x:cursorX,y:cursorY,target:null}}));
    if(layer){layer.remove();layer=null;cursor=null;}
    openPalmWasOpen=false; gestureCandidate=""; activeScrollGesture=""; lastGestureSeenAt=0; if(cursor)cursor.classList.remove("scrolling"); setButtonState(false);
  }

  async function startTracking() {
    if(!navigator.mediaDevices?.getUserMedia)throw new Error("Camera access requires a supported browser over HTTPS.");
    originalScrollBehavior = document.documentElement.style.scrollBehavior;
    button.disabled=true; setButtonState(false,"STARTING"); buildOverlay();
    try {
      // Load MediaPipe only when the user enables hand control, not during initial page load.
      visionModulePromise ||= import("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm");
      const { FilesetResolver, HandLandmarker } = await visionModulePromise;
      const vision=await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
      const options={runningMode:"VIDEO",numHands:1,minHandDetectionConfidence:.38,minHandPresenceConfidence:.38,minTrackingConfidence:.38};
      try {
        detector=await HandLandmarker.createFromOptions(vision,{...options,baseOptions:{modelAssetPath:"https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",delegate:"GPU"}});
      } catch(gpuError) {
        console.warn("KIWAMI hand cursor GPU unavailable; using CPU.",gpuError);
        detector=await HandLandmarker.createFromOptions(vision,{...options,baseOptions:{modelAssetPath:"https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",delegate:"CPU"}});
      }
      // Lower inference load so the browser can keep cursor rendering smooth.
      stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:"user"},width:{ideal:480},height:{ideal:270},frameRate:{ideal:24,max:24}}});
      video.srcObject=stream; await video.play();
      document.documentElement.style.scrollBehavior = "auto";
      active=true; document.documentElement.classList.add("hand-cursor-active");
      layer.classList.add("active"); setButtonState(true);
      lastVideoTime=-1;lastInference=0;previousFrame=0;lastRenderTime=0;lastPointerPoseAt=0;pointerTracking=false;gestureCandidate="";gestureSince=0;activeScrollGesture="";lastGestureSeenAt=0;
      pointerFilterX.reset(); pointerFilterY.reset();
      targetCursorX=cursorX=innerWidth/2; targetCursorY=cursorY=innerHeight/2;
      cursor.style.setProperty("--hand-screen-x",cursorX+"px"); cursor.style.setProperty("--hand-screen-y",cursorY+"px");
      animationFrame=requestAnimationFrame(processFrame);
    } catch(error) {
      stopTracking(); console.error("KIWAMI hand cursor could not start:",error);
      window.alert(error.name==="NotAllowedError"?"Camera permission was denied. Allow camera access and try again.":"Could not start hand controls. Check camera access and connection.");
    } finally {button.disabled=false;}
  }

  button.addEventListener("click",()=>active?stopTracking():startTracking());
  document.addEventListener("visibilitychange",()=>{if(document.hidden&&active)stopTracking();});
  window.addEventListener("pagehide",stopTracking);
})();