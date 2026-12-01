import { FilesetResolver, HandLandmarker } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm";

const toggle = document.getElementById("handCursorToggle");
const status = document.getElementById("handCursorStatus");
const cursor = document.getElementById("handCursor");

const video = document.createElement("video");
video.autoplay = true;
video.muted = true;
video.playsInline = true;
video.setAttribute("aria-hidden", "true");
video.style.cssText = "position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;left:-10px;bottom:-10px";
document.body.appendChild(video);

let stream = null;
let landmarker = null;
let running = false;
let frameRequest = 0;
let lastVideoTime = -1;
let smoothX = innerWidth / 2;
let smoothY = innerHeight / 2;
let pinching = false;
let lastClickAt = 0;
let previousPalmY = null;
let scrollGestureActive = false;
let lastScrollAt = 0;

function setStatus(message) {
  if (status) status.textContent = message;
}

function clickInteractiveAt(x, y) {
  const element = document.elementFromPoint(x, y);
  if (!element) return;
  const target = element.closest("a, button, [role='button'], input, select, textarea, summary, [tabindex]:not([tabindex='-1'])");
  if (!target || target.disabled || target.getAttribute("aria-disabled") === "true") return;
  if (target.id === "handCursorToggle") return;
  target.click();
}

function stopHandCursor() {
  running = false;
  cancelAnimationFrame(frameRequest);
  if (stream) stream.getTracks().forEach(track => track.stop());
  stream = null;
  video.srcObject = null;
  cursor.classList.remove("visible", "pinched");
  toggle.textContent = "ENABLE HAND CURSOR ↗";
  toggle.disabled = false;
  setStatus("CAMERA OFF · ENABLE TO START");
  pinching = false;
  previousPalmY = null;
  scrollGestureActive = false;
}

async function startHandCursor() {
  if (!navigator.mediaDevices?.getUserMedia) {
    setStatus("CAMERA NEEDS HTTPS");
    return;
  }

  toggle.disabled = true;
  toggle.textContent = "STARTING CAMERA…";
  setStatus("REQUESTING CAMERA PERMISSION");

  try {
    if (!landmarker) {
      const vision = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
      );
      try {
        landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
            delegate: "GPU"
          },
          runningMode: "VIDEO",
          numHands: 1,
          minHandDetectionConfidence: .62,
          minHandPresenceConfidence: .58,
          minTrackingConfidence: .62
        });
      } catch (gpuError) {
        landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
            delegate: "CPU"
          },
          runningMode: "VIDEO",
          numHands: 1,
          minHandDetectionConfidence: .62,
          minHandPresenceConfidence: .58,
          minTrackingConfidence: .62
        });
      }
    }

    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30, max: 30 } }
    });
    video.srcObject = stream;
    await video.play();

    running = true;
    toggle.disabled = false;
    toggle.textContent = "DISABLE HAND CURSOR";
    setStatus("POINT TO MOVE · OPEN PALM TO SCROLL · PINCH TO CLICK");
    lastVideoTime = -1;
    frameRequest = requestAnimationFrame(trackFrame);
  } catch (error) {
    console.error("KIWAMI hand cursor:", error);
    if (stream) stream.getTracks().forEach(track => track.stop());
    stream = null;
    video.srcObject = null;
    toggle.disabled = false;
    toggle.textContent = "ENABLE HAND CURSOR ↗";
    setStatus(error?.name === "NotAllowedError" ? "CAMERA PERMISSION DENIED" : "COULD NOT START CAMERA");
  }
}

function trackFrame() {
  if (!running) return;

  if (video.readyState >= 2 && video.currentTime !== lastVideoTime) {
    lastVideoTime = video.currentTime;
    const result = landmarker.detectForVideo(video, performance.now());
    const landmarks = result.landmarks?.[0];

    if (landmarks) {
      const indexTip = landmarks[8];
      const thumbTip = landmarks[4];
      const targetX = (1 - indexTip.x) * innerWidth;
      const targetY = indexTip.y * innerHeight;

      smoothX += (targetX - smoothX) * .42;
      smoothY += (targetY - smoothY) * .42;
      cursor.style.left = smoothX + "px";
      cursor.style.top = smoothY + "px";
      cursor.classList.add("visible");

      const pinchDistance = Math.hypot(indexTip.x - thumbTip.x, indexTip.y - thumbTip.y);

      // Detect an open hand from the four non-thumb fingers.
      // Comparing tip-to-wrist distance with PIP-to-wrist distance
      // works more reliably than relying on screen Y alone.
      const wrist = landmarks[0];
      const distance2D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
      const fingerPairs = [[8, 6], [12, 10], [16, 14], [20, 18]];
      const extendedCount = fingerPairs.reduce((count, [tipIndex, pipIndex]) => {
        const tipReach = distance2D(landmarks[tipIndex], wrist);
        const pipReach = distance2D(landmarks[pipIndex], wrist);
        return count + (tipReach > pipReach * 1.13 ? 1 : 0);
      }, 0);
      const openPalm = extendedCount >= 3 && pinchDistance > .075;

      // Open-palm scrolling uses the palm centre, not the cursor fingertip.
      const palmY = (landmarks[0].y + landmarks[5].y + landmarks[9].y + landmarks[13].y + landmarks[17].y) / 5;
      if (openPalm && !pinching) {
        if (previousPalmY !== null) {
          const movement = previousPalmY - palmY;
          if (Math.abs(movement) > .0014) {
            const now = performance.now();
            const elapsed = Math.max(1, now - lastScrollAt);
            const scrollAmount = movement * innerHeight * 2.15;
            window.scrollBy({ top: scrollAmount, left: 0, behavior: "auto" });
            lastScrollAt = now;
          }
        }
        previousPalmY = palmY;
        scrollGestureActive = true;
        cursor.classList.add("scrolling");
      } else {
        previousPalmY = null;
        scrollGestureActive = false;
        cursor.classList.remove("scrolling");
      }

      if (!pinching && !openPalm && pinchDistance < .045) {
        pinching = true;
        cursor.classList.add("pinched");
        const now = performance.now();
        if (now - lastClickAt > 420) {
          lastClickAt = now;
          clickInteractiveAt(smoothX, smoothY);
        }
      } else if (pinching && pinchDistance > .075) {
        pinching = false;
        cursor.classList.remove("pinched");
      }

      if (pinching) setStatus("PINCH DETECTED · CLICK");
      else if (openPalm) setStatus("OPEN PALM · MOVE HAND TO SCROLL");
      else setStatus("HAND ACTIVE · PINCH TO CLICK");
    } else {
      cursor.classList.remove("visible", "pinched");
      pinching = false;
      previousPalmY = null;
      scrollGestureActive = false;
      cursor.classList.remove("scrolling");
      setStatus("SEARCHING FOR YOUR HAND…");
    }
  }

  frameRequest = requestAnimationFrame(trackFrame);
}

toggle.addEventListener("click", () => {
  if (running) stopHandCursor();
  else startHandCursor();
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden && running) stopHandCursor();
});
