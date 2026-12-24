# WILDLAST — Phase 1 Architecture

## Runtime flow
`main.ts` creates the Phaser game and mounts the responsive shell. `GreenwoodScene` owns the world, player entities, Arcade Physics, and shared camera. `TouchJoysticks` is a device-input adapter that exposes a normalized movement vector for each player.

## Boundaries
- **Scene:** world lifecycle, player creation, collision setup, camera framing.
- **Input adapter:** keyboard and touch inputs are normalized into a vector; movement logic does not care which device produced it.
- **Player identity data:** names, colors, and key bindings are configuration, not hard-coded into movement updates.
- **Presentation shell:** HTML/CSS owns HUD, help panel, and mobile touch zones; Phaser owns the rendered world.

## Input contract
Each player provides an `{ x, y }` vector in the range -1..1. The scene normalizes diagonal input to prevent faster diagonal movement. Touch controls track independent pointer IDs so multiple players can move simultaneously.

## Camera contract
The shared camera targets the centroid of all four player positions. Maximum distance from that centroid determines a clamped zoom target. Both zoom and scroll are interpolated to avoid abrupt camera changes.

## Phase 1 limitations
The Greenwood field and character textures are generated placeholders. Obstacles and character collision are basic. There is no inventory, survival simulation, map streaming, persistence, online play, or final art yet.

## Local development
From this directory:
```bash
npm install
npm run dev
```
Production build:
```bash
npm run build
npm run preview
```

## Next engineering tasks
1. Validate TypeScript and test keyboard/touch input on desktop and a real phone.
2. Improve camera dead-zone and edge framing for the four-player group.
3. Add a proper tilemap pipeline and data-driven collision layers.
4. Replace generated placeholders with a coherent pixel-art character and environment set.
5. Add an interaction/action layer before gathering and crafting are introduced.
