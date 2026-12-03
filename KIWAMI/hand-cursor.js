import { FilesetResolver, HandLandmarker } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm";

(() => {
  const button = document.getElementById("handCursorToggle");
  if (!button) return;

  let detector = null;
  let stream = null;
  let video = null;
  let layer = null;
  let cursor = null;
  let animationFrame = 0;
  let lastInference = 0;
  let lastVideoTime = -1;
  let active = false;
  let previousFrame = 0;
  let hoveredElement = null;
  let pinchWasClosed = false;
  let lastClickAt = 0;
  let cursorX = innerWidth / 2;
  let cursorY = innerHeight / 2;

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  function buildOverlay() {
    layer = document.createElement("div");
    layer.className = "hand-cursor-layer";
    layer.innerHTML = '<div class="hand-cursor" aria-hidden="true">☝</div><div class="hand-cursor-hint" role="status">MOVE INDEX FINGER · PINCH TO CLICK · REACH SCREEN EDGE TO SCROLL</div>';
    document.body.appendChild(layer);
    cursor = layer.querySelector(".hand-cursor");

    video = document.createElement("video");
    video.className = "hand-cursor-video";
    video.autoplay = true;
    video.muted = true;
    video.playsInline = true;
    video.setAttribute("aria-hidden", "true");
    document.body.appendChild(video);
  }

  function setButtonState(on, label) {
    button.setAttribute("aria-pressed", String(on));
    button.querySelector(".cursor-toggle-label").textContent = label || (on ? "ON" : "CURSOR");
    button.setAttribute("aria-label", on ? "Disable hand cursor controls" : "Enable hand cursor controls");
  }

  function stopTracking() {
    active = false;
    document.documentElement.classList.remove("hand-cursor-active");
    if (animationFrame) cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    previousFrame = 0;
    if (stream) stream.getTracks().forEach(track => track.stop());
    stream = null;
    if (video) {
      video.pause();
      video.srcObject = null;
      video.remove();
      video = null;
    }
    if (detector) {
      detector.close();
      detector = null;
    }
    if (layer) {
      layer.remove();
      layer = null;
      cursor = null;
    }
    if (hoveredElement) hoveredElement.classList.remove("hand-cursor-hover");
    hoveredElement = null;
    pinchWasClosed = false;
    setButtonState(false, "CURSOR");
  }

  function setHint(message) {
    const hint = layer && layer.querySelector(".hand-cursor-hint");
    if (hint) hint.textContent = message;
  }

  function getInteractiveTarget(x, y) {
    const element = document.elementFromPoint(x, y);
    if (!element) return null;
    const target = element.closest("a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),summary,[role='button'],label");
    if (!target || target === button || target.closest(".hand-cursor-layer")) return null;
    if (target.getAttribute("aria-hidden") === "true" || target.closest("[inert]")) return null;
    return target;
  }

  function updateHover(target) {
    if (target === hoveredElement) return;
    if (hoveredElement) hoveredElement.classList.remove("hand-cursor-hover");
    hoveredElement = target;
    if (hoveredElement) hoveredElement.classList.add("hand-cursor-hover");
    if (cursor) cursor.classList.toggle("hovering", Boolean(target));
  }

  function clickTarget(target) {
    if (!target || target.matches(":disabled") || target.getAttribute("aria-disabled") === "true") return;
    const now = performance.now();
    if (now - lastClickAt < 650) return;
    lastClickAt = now;
    cursor.classList.add("pressing");
    window.setTimeout(() => cursor && cursor.classList.remove("pressing"), 140);

    if (target.matches("input[type='range']")) {
      const rect = target.getBoundingClientRect();
      const ratio = clamp((cursorX - rect.left) / Math.max(rect.width, 1), 0, 1);
      const min = Number(target.min || 0);
      const max = Number(target.max || 100);
      target.value = String(min + ratio * (max - min));
      target.dispatchEvent(new Event("input", { bubbles: true }));
      target.dispatchEvent(new Event("change", { bubbles: true }));
    } else if (target.matches("input,textarea,select")) {
      target.focus({ preventScroll: true });
      if (target.matches("select")) target.click();
    } else {
      target.click();
    }
  }

  function scrollFromEdge(deltaSeconds) {
    const height = window.innerHeight;
    const edge = Math.max(72, height * 0.15);
    let direction = 0;
    let strength = 0;
    if (cursorY > height - edge) {
      direction = 1;
      strength = clamp((cursorY - (height - edge)) / edge, 0, 1);
    } else if (cursorY < edge) {
      direction = -1;
      strength = clamp((edge - cursorY) / edge, 0, 1);
    }
    if (!direction) return;
    const speed = 560 * strength * strength;
    window.scrollBy(0, direction * speed * deltaSeconds);
  }

  function processFrame(now) {
    if (!active || !video || !detector) return;
    animationFrame = requestAnimationFrame(processFrame);

    const delta = previousFrame ? Math.min((now - previousFrame) / 1000, 0.05) : 0;
    previousFrame = now;
    scrollFromEdge(delta);

    if (document.hidden || video.readyState < 2 || video.currentTime === lastVideoTime) return;
    if (now - lastInference < 1000 / 30) return;
    lastInference = now;
    lastVideoTime = video.currentTime;

    let result;
    try {
      result = detector.detectForVideo(video, now);
    } catch (error) {
      console.warn("KIWAMI hand cursor frame skipped.", error);
      return;
    }

    if (!result.landmarks || !result.landmarks.length) {
      cursor.classList.remove("visible", "hovering", "pressing");
      updateHover(null);
      pinchWasClosed = false;
      return;
    }

    const hand = result.landmarks[0];
    const indexTip = hand[8];
    const thumbTip = hand[4];
    const wrist = hand[0];
    const middleBase = hand[9];
    const palmScale = Math.hypot(middleBase.x - wrist.x, middleBase.y - wrist.y) || 0.1;
    const pinchDistance = Math.hypot(indexTip.x - thumbTip.x, indexTip.y - thumbTip.y) / palmScale;
    const pinching = pinchDistance < 0.34;

    // Mirrored mapping matches a front-facing webcam preview.
    cursorX = clamp((1 - indexTip.x) * window.innerWidth, 0, window.innerWidth);
    cursorY = clamp(indexTip.y * window.innerHeight, 0, window.innerHeight);
    cursor.style.left = cursorX + "px";
    cursor.style.top = cursorY + "px";
    cursor.classList.add("visible");

    const target = getInteractiveTarget(cursorX, cursorY);
    updateHover(target);
    if (pinching && !pinchWasClosed) clickTarget(target);
    pinchWasClosed = pinching;
  }

  async function startTracking() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error("Camera access requires a supported browser over HTTPS.");
    }

    setButtonState(false, "LOADING");
    button.disabled = true;
    buildOverlay();

    try {
      const vision = await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
      const options = {
        runningMode: "VIDEO",
        numHands: 1,
        minHandDetectionConfidence: 0.55,
        minHandPresenceConfidence: 0.55,
        minTrackingConfidence: 0.5
      };

      try {
        detector = await HandLandmarker.createFromOptions(vision, {
          ...options,
          baseOptions: {
            modelAssetPath: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
            delegate: "GPU"
          }
        });
      } catch (gpuError) {
        console.warn("KIWAMI hand cursor GPU unavailable; using CPU.", gpuError);
        detector = await HandLandmarker.createFromOptions(vision, {
          ...options,
          baseOptions: {
            modelAssetPath: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
            delegate: "CPU"
          }
        });
      }

      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "user" },
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30, max: 30 }
        }
      });
      video.srcObject = stream;
      await video.play();

      active = true;
      document.documentElement.classList.add("hand-cursor-active");
      button.disabled = false;
      setButtonState(true, "ON");
      layer.classList.add("active");
      setHint("MOVE INDEX FINGER · PINCH TO CLICK · REACH TOP/BOTTOM EDGE TO SCROLL");
      lastVideoTime = -1;
      lastInference = 0;
      animationFrame = requestAnimationFrame(processFrame);
    } catch (error) {
      stopTracking();
      console.error("KIWAMI hand cursor could not start:", error);
      window.alert(error.name === "NotAllowedError"
        ? "Camera permission was denied. Allow camera access and try again."
        : "Could not start hand controls. Check camera access and connection.");
    } finally {
      button.disabled = false;
    }
  }

  button.addEventListener("click", () => {
    if (active) stopTracking();
    else startTracking();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && active) stopTracking();
  });

  window.addEventListener("pagehide", stopTracking);
})();