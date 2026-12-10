// config.js — every tunable in one place. Pass a partial object to `new SpellRealmHands({...})`
// or call hands.setConfig({...}) at runtime. Units: metres in "world units" (see mapping.worldScale).
export const DEFAULT_CONFIG = {
  debug: false,                 // verbose console diagnostics (never per-frame spam)
  debugOverlay: false,          // small DOM status panel
  cameraPreview: false,         // mirrored webcam thumbnail so players can see themselves

  camera: {
    width: 640, height: 480, frameRate: 60,
    facingMode: 'user', deviceId: null,
    // We never flip the video. If YOU feed an already-mirrored video, set this to true.
    mirroredInput: false,
  },

  mediapipe: {
    module: null,   // optional: pass { HandLandmarker, FilesetResolver } if the game already bundles tasks-vision
    bundleUrl: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs',
    wasmRoot: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm',
    modelUrl: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
    delegate: 'GPU',                // falls back to CPU automatically
    numHands: 2,
    minHandDetectionConfidence: 0.42,
    minHandPresenceConfidence: 0.4,
    minTrackingConfidence: 0.4,
    maxInferenceFps: 60,            // upper bound; real rate = camera rate or inference speed, whichever is lower
    swapHandedness: false,          // flip if left/right turn out reversed on your device
    maxConsecutiveErrors: 5,
  },

  tracking: {
    holdMs: 550,            // tolerate brief missed camera frames without dropping the visible hand
    fadeMs: 650,            // only fade after a sustained loss of detection
    fadeInMs: 45,
    reacquireResetMs: 300,  // gap after which filters are re-seeded (no streaking on re-detect)
    continuityDist: 0.2,    // normalised image distance used to stop left/right swapping
    minHandednessScore: 0.28,
    latencyCompMs: 25,      // extra look-ahead covering camera+inference latency
    maxPredictMs: 60,       // hard cap for prediction horizon (prevents overshoot)
    predictGain: 0.8,
    renderTauMs: 10,        // render-side smoothing time constant
    lockBoneLengths: true,  // keep finger bone lengths constant (no stretching)
    boneLengthAlpha: 0.03,
    filter: {               // One-Euro filter parameters (lower minCutoff = smoother, higher beta = less lag)
      posMinCutoff: 1.25, posBeta: 10,
      depthMinCutoff: 0.75, depthBeta: 5,
      shapeMinCutoff: 1.8, shapeBeta: 25,
      dCutoff: 1.0,
    },
  },

  mapping: {
    worldScale: 1,            // game units per metre
    handScale: 1.3,          // visual size multiplier of the hand
    webcamVFovDeg: 50,        // vertical FOV of the physical webcam (50 ≈ typical laptop camera)
    // Pitches the tracked pose about the wrist so a hand held "up to the webcam" reads as reaching into the
    // scene. 0 = physically faithful camera-frame pose. Calibration knob, not a per-pose hack.
    tiltDeg: 20,
    nearGuard: 0.12,          // no landmark may be closer than this to the camera plane
    frustumMargin: 0.85,      // fraction of the visible half-extent the wrist may use
    depth: {
      neutralDistance: 0.5,   // webcam->hand distance (m) that maps to restZ (overridden by calibrate())
      gain: 2.2,              // game metres of reach per real metre of hand travel
      restZ: 0.55,            // forward distance of the wrist at neutral
      minZ: 0.28, maxZ: 1.5,
      minTracked: 0.15, maxTracked: 1.2,
      maxJumpRatio: 0.35,     // per-measurement outlier clamp on estimated distance
    },
    lateral: { gain: 1.6, restY: -0.2, neutralImageX: 0.5, neutralImageY: 0.62 },
  },

  render: {
    leftColor: 0x1fe9ff,      // cyan / turquoise
    rightColor: 0xa855ff,     // violet
    onTop: true,              // draw over scenery (depthTest off). false = normal depth test
    renderOrder: 1000,
    layer: 0,                 // enable an extra layer on hand meshes (e.g. for selective bloom)
    glow: 1.2,                // stronger landmark visibility
    haloScale: 2.1, coreScale: 0.42,
    jointSegments: 16, boneSegments: 10,
    palmSurface: true,
  },

  gestures: {
    enterMs: 60, exitMs: 90,
    pinchEnterRatio: 0.32, pinchExitRatio: 0.5,   // thumb-tip/index-tip distance ÷ palm length
    pinchEnterMs: 40, pinchExitMs: 70,
    twoHandEnterMs: 150, twoHandExitMs: 150,
    minConfidence: 0.55,
  },

  interaction: {
    armMs: 250,               // window after a grab gesture starts in which a nearby object can be picked up
    grabTolerance: 0.05,      // metres beyond an object's bounding sphere that still counts
    hoverTolerance: 0.1,
    fistGrabRadius: 0.1,
    followTauMs: 35,          // smoothing of held objects
    maxSpeed: 12,             // m/s cap on held-object motion (no teleporting / flying away)
    breakDistance: 1.4,       // if a held object lags this far behind the hand it is dropped
    releaseGraceMs: 600,      // hand lost while holding: keep holding this long before dropping
    throwEnabled: true, maxThrowSpeed: 7,
    gravity: -9.8, drag: 0.4, restitution: 0.25, floorY: 0,
    collisionResolver: null,  // (position:Vector3, radius:number, velocity:Vector3|null, entry) => void — mutate position
  },
};
