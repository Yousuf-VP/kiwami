# Boxer Injury Lab

From `KIWAMI/livebox`:

```sh
npm ci
npm run dev:injury
npm run test:injury
npm run build:injury
```

Open the dev server root. Click the head to punch; drag to orbit. Repeated punches near the same point deepen and widen the bruise. Select **Sharp** and set force to at least 65% for cuts; heavy hits at 78% or more also launch droplets that mark the floor. Reset clears skin damage, swelling, and floor marks. The demo builds separately to `dist/injury-demo/` and doesn't change the Livebox game entry point.

## Integrating the module

```js
import { BoxerInjurySystem } from './src/injury/BoxerInjurySystem.js';

const injuries = new BoxerInjurySystem({
  mesh: boxerSkin,
  scene,
  baseImage: loadedSkinCanvasOrImage,
  floorY: 0,
  zones: [{ name: 'swollenLeftEye', u: 0.31, v: 0.58, radius: 0.085 }],
});

// From a Three.js raycast against boxerSkin:
injuries.applyRaycastHit(intersection, 0.85, 'sharp');
// Or from a collision resolver that already supplies interpolated UVs:
injuries.applyImpact(uv, 0.85, 'sharp', { point: worldPoint });
// Once per frame, in seconds:
injuries.update(deltaSeconds);
// When the boxer is removed:
injuries.dispose();
```

- Use a single standard or physical material and a non-overlapping primary UV layout. The system clones the material and replaces its color, roughness and bump inputs for the lifetime of the effect, disabling any original normal map. Supply a loaded, canvas-readable base image to retain the skin albedo. Dry roughness starts at 0.55. Bump scale and UV brush radii may need tuning for your asset.
- Raycasts supply evaluated triangle vertices for the initial gravity projection. Without `flowAtUV`, short drips approximate the surface using that hit triangle for their lifetime. For curved surfaces or collision hits supplied as UVs only, provide `flowAtUV(uv, mesh)` returning a `Vector2` of UV motion per world unit (or `null` to stop). The demo computes this from the ellipsoid tangents at the current UV. On a UV atlas, use the current island's surface tangents and stop at island boundaries; arbitrary atlas seam traversal is not automatic. Enable `wrapU` only for a continuous cylindrical U seam.
- Name your mesh's morph targets to match the zone definitions. Missing morph targets are skipped. Particle positions and `floorY` are world-space; add the effects to an untransformed scene. Floor marks are a bounded reusable pool over a flat floor.
- The permanent trail is painted darker and less glossy toward its drying tip. Idle frames don't upload any injury maps; multiple hits or drip strokes between renders are batched into one upload per changed map.

## In the main Livebox game

Select **Enter the ring → Yes · Injuries and blood**, or choose **Clean visuals** to disable injury effects. For a quick test, enable keyboard fallback, choose Free Training, and press **F/J** after the countdown. Injuries follow the animated opponent, persist between rounds, pause with the match, and clear when a new match starts. Reduced motion preserves skin marks but suppresses moving blood. The game maps accepted punches to facial targets by hand and power; this is visual feedback, not a change to hit detection or scoring.

The main game still uses its existing asset setup: from `KIWAMI`, extract `src/livebox/arms/*` from `assets/realistic-hand-glove-system.zip` into `livebox` before running the main `npm run build`. The existing Livebox GitHub workflow performs that extraction and rebuilds the static entry after merge.
