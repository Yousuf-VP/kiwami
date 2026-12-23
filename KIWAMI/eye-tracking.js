(() => {
  const button = document.getElementById("eyeCursorToggle");
  if (!button) return;

  let active = false, starting = false, stream = null, video = null, detector = null;
  let raf = 0, lastInference = 0, lastVideoTime = -1, lastRender = 0;
  let cursor = null, hint = null, hovered = null, visionPromise = null;
  let targetX = innerWidth / 2, targetY = innerHeight / 2;
  let x = targetX, y = targetY, lastPose = 0, lastUi = 0;
  let hoveredSince = 0, winkSince = 0, lastWinkClick = 0;
  let winkLatched = false;
  let filteredGazeX = 0.5, filteredGazeY = 0.5, hasGazeSample = false;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (v, previous, amount) => previous + (v - previous) * amount;

  function setButton(on, label) {
    button.setAttribute("aria-pressed", String(on));
    button.querySelector(".eye-toggle-label").textContent = label || (on ? "EYE CONTROL ON" : "EYE CONTROL");
    button.title = on ? "Disable eye tracking" : "Enable eye tracking";
  }

  function buildOverlay() {
    cursor = document.createElement("div");
    cursor.className = "eye-gaze-cursor";
    cursor.setAttribute("aria-hidden", "true");
    cursor.innerHTML = '<span class="eye-gaze-core"></span><span class="eye-gaze-orbit"></span>';
    document.body.appendChild(cursor);
    hint = document.createElement("div");
    hint.className = "eye-gaze-hint";
    hint.textContent = "GAZE TO MOVE · WINK TO CLICK";
    document.body.appendChild(hint);
    video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.setAttribute("aria-hidden", "true");
    video.className = "eye-gaze-video";
    document.body.appendChild(video);
  }

  function clearHover() {
    if (hovered) hovered.classList.remove("eye-gaze-hover");
    hovered = null;
  }

  function updateHover() {
    const el = document.elementFromPoint(x, y);
    const next = el && el.closest("a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),summary,[role='button'],[tabindex]:not([tabindex='-1'])");
    const target = next && !next.closest(".eye-gaze-cursor,.eye-gaze-hint,[inert]") ? next : null;
    if (target === hovered) return;
    clearHover();
    hovered = target;
    hoveredSince = performance.now();
    if (hovered) hovered.classList.add("eye-gaze-hover");
  }

  function render(now) {
    if (!active || !cursor) return;
    const dt = lastRender ? Math.min((now - lastRender) / 1000, 0.05) : 1 / 60;
    lastRender = now;
    // A slower, frame-rate-independent follow removes the twitchy cursor feel.
    const alpha = 1 - Math.exp(-8.5 * dt);
    x += (targetX - x) * alpha;
    y += (targetY - y) * alpha;
    cursor.style.transform = "translate3d(" + x + "px," + y + "px,0) translate(-50%,-50%)";
    // Keep the cursor visible through brief eyelid closures and missed camera frames.
    cursor.classList.toggle("visible", now - lastPose < 1200);
    if (now - lastUi > 80) {
      lastUi = now;
      if (now - lastPose < 1200) {
        updateHover();
        document.dispatchEvent(new CustomEvent("kiwami:virtual-pointer", {
          detail: { x, y, target: hovered?.closest(".kiwami-3d-panel") || hovered, source: "eye" }
        }));
      } else {
        clearHover();
        document.dispatchEvent(new CustomEvent("kiwami:virtual-pointer", { detail: { x, y, target: null, source: "eye" } }));
      }
    }
  }

  function eyeRatio(landmarks, irisIndex, cornerA, cornerB) {
    const iris = landmarks[irisIndex], a = landmarks[cornerA], b = landmarks[cornerB];
    const width = b.x - a.x;
    return Math.abs(width) < 0.0001 ? 0.5 : (iris.x - a.x) / width;
  }

  function eyeVertical(landmarks, irisIndex, upperIndex, lowerIndex) {
    const iris = landmarks[irisIndex], upper = landmarks[upperIndex], lower = landmarks[lowerIndex];
    const height = lower.y - upper.y;
    return Math.abs(height) < 0.0001 ? 0.5 : (iris.y - upper.y) / height;
  }

  function eyeOpenness(landmarks, upperIndex, lowerIndex, cornerA, cornerB) {
    const upper = landmarks[upperIndex], lower = landmarks[lowerIndex];
    const a = landmarks[cornerA], b = landmarks[cornerB];
    const width = Math.hypot(b.x - a.x, b.y - a.y);
    const height = Math.hypot(lower.x - upper.x, lower.y - upper.y);
    return width < 0.0001 ? 0 : height / width;
  }

  function handleWink(face, now) {
    // Require one eye clearly closed while the other remains open.
    const leftOpen = eyeOpenness(face, 159, 145, 33, 133);
    const rightOpen = eyeOpenness(face, 386, 374, 362, 263);
    const leftWink = leftOpen < 0.145 && rightOpen > 0.205;
    const rightWink = rightOpen < 0.145 && leftOpen > 0.205;
    const winking = leftWink || rightWink;

    if (!winking) {
      winkSince = 0;
      winkLatched = false;
      return;
    }
    if (!winkSince) winkSince = now;
    if (winkLatched || now - winkSince < 160 || now - lastWinkClick < 950) return;

    // Only activate a deliberate, stable link/button target.
    const target = hovered;
    if (!target || now - hoveredSince < 220) return;
    const clickable = target.matches("a[href],button:not(:disabled),summary,[role='button']");
    if (!clickable || !target.isConnected || target.closest("[inert],[aria-disabled='true']")) return;

    winkLatched = true;
    lastWinkClick = now;
    target.click();
    if (cursor) {
      cursor.classList.add("wink-click");
      setTimeout(() => cursor?.classList.remove("wink-click"), 180);
    }
    console.info("[KIWAMI] Eye wink activated a stable gaze target.");
  }

  function process(now) {
    if (!active || !video || !detector) return;
    raf = requestAnimationFrame(process);
    if (document.hidden || video.readyState < 2) return;
    render(now);
    if (video.currentTime === lastVideoTime || now - lastInference < 80) return;
    lastInference = now;
    lastVideoTime = video.currentTime;

    let result;
    try { result = detector.detectForVideo(video, now); }
    catch (error) { console.warn("[KIWAMI] Eye frame skipped:", error); return; }

    const face = result.faceLandmarks && result.faceLandmarks[0];
    if (!face || face.length < 478) {
      winkSince = 0;
      winkLatched = false;
      return;
    }
    handleWink(face, now);

    const leftX = eyeRatio(face, 468, 33, 133);
    const rightX = eyeRatio(face, 473, 362, 263);
    const gazeX = 1 - (leftX + rightX) * 0.5;
    const leftY = eyeVertical(face, 468, 159, 145);
    const rightY = eyeVertical(face, 473, 386, 374);
    const gazeY = (leftY + rightY) * 0.5;

    // Expand the small natural iris travel into a useful screen range.
    // Filter noisy iris landmarks before mapping them to screen coordinates.
    if (!hasGazeSample) {
      filteredGazeX = gazeX;
      filteredGazeY = gazeY;
      hasGazeSample = true;
    } else {
      filteredGazeX = smooth(gazeX, filteredGazeX, 0.22);
      filteredGazeY = smooth(gazeY, filteredGazeY, 0.22);
    }

    const nx = clamp(0.5 + (filteredGazeX - 0.5) * 2.65, 0, 1);
    // The iris/eyelid estimate tends to bias the pointer down; apply a small
    // upward screen-space correction while keeping the mapping responsive.
    const ny = clamp(0.5 + (filteredGazeY - 0.5) * 2.65 - 0.045, 0, 1);
    targetX = nx * innerWidth;
    targetY = ny * innerHeight;
    lastPose = now;
  }

  async function stop() {
    active = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (stream) stream.getTracks().forEach(track => track.stop());
    stream = null;
    if (video) { video.pause(); video.srcObject = null; video.remove(); video = null; }
    if (detector) { detector.close(); detector = null; }
    clearHover();
    if (cursor) cursor.remove();
    if (hint) hint.remove();
    cursor = hint = null;
    document.documentElement.classList.remove("eye-gaze-active");
    document.dispatchEvent(new CustomEvent("kiwami:virtual-pointer", { detail: { x, y, target: null, source: "eye" } }));
    setButton(false);
  }

  async function start() {
    if (active || starting) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      window.alert("Camera access requires a supported browser over HTTPS.");
      return;
    }
    starting = true;
    button.disabled = true;
    setButton(false, "STARTING");
    try {
      // Eye and hand controls share the camera: switch off hand control first.
      const handButton = document.getElementById("handCursorToggle");
      if (handButton?.getAttribute("aria-pressed") === "true") handButton.click();

      buildOverlay();
      visionPromise ||= import("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm");
      const { FilesetResolver, FaceLandmarker } = await visionPromise;
      const vision = await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
      const options = {
        runningMode: "VIDEO",
        numFaces: 1,
        outputFaceBlendshapes: false,
        outputFacialTransformationMatrixes: false,
        baseOptions: {
          modelAssetPath: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
          delegate: "GPU"
        }
      };
      try {
        detector = await FaceLandmarker.createFromOptions(vision, options);
      } catch (gpuError) {
        console.warn("[KIWAMI] Eye tracking GPU unavailable; switching to CPU.", gpuError);
        detector = await FaceLandmarker.createFromOptions(vision, {
          ...options,
          baseOptions: { ...options.baseOptions, delegate: "CPU" }
        });
      }

      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "user" },
          width: { ideal: 320 },
          height: { ideal: 240 },
          frameRate: { ideal: 15, max: 15 }
        }
      });
      video.srcObject = stream;
      await video.play();
      active = true;
      document.documentElement.classList.add("eye-gaze-active");
      x = targetX = innerWidth / 2;
      y = targetY = innerHeight / 2;
      lastInference = 0;
      lastVideoTime = -1;
      lastRender = 0;
      lastPose = 0;
      lastUi = 0;
      hoveredSince = 0;
      winkSince = 0;
      winkLatched = false;
      lastWinkClick = 0;
      hasGazeSample = false;
      filteredGazeX = filteredGazeY = 0.5;
      setButton(true);
      raf = requestAnimationFrame(process);
      console.info("[KIWAMI] Eye tracking active — 320×240 camera, 12.5 FPS inference cap.");
    } catch (error) {
      console.error("[KIWAMI] Eye tracking could not start:", error);
      await stop();
      window.alert(error.name === "NotAllowedError"
        ? "Camera permission was denied. Allow camera access and try again."
        : "Eye tracking could not start. Check camera access and your connection.");
    } finally {
      starting = false;
      button.disabled = false;
    }
  }

  button.addEventListener("click", () => active ? stop() : start());
  document.addEventListener("visibilitychange", () => { if (document.hidden && active) stop(); });
  window.addEventListener("pagehide", () => { if (active) stop(); });
  window.addEventListener("resize", () => {
    if (!active) return;
    targetX = clamp(targetX, 0, innerWidth);
    targetY = clamp(targetY, 0, innerHeight);
  });
})();
