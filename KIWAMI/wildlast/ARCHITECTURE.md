# WILDLAST — Architecture

## Runtime flow
One Phaser game instance mounts the responsive shell. Scenes own world lifecycle and Arcade Physics. Player entities are simulated once, regardless of how many cameras display them. Input adapters normalize keyboard and touch input into per-player movement vectors.

## Architectural boundaries
- **Scene/world:** world lifecycle, chunks, collision layers, interactions.
- **Player entity:** movement body, identity, animation state and player-local state.
- **Player registry:** stable player IDs and references.
- **Input adapters:** keyboard and touch input normalized into vectors; movement does not depend on input device.
- **Camera cluster manager:** computes player groups with hysteresis and stable assignments.
- **Viewport layout manager:** computes pane rectangles and transitions for 1–4 groups.
- **Group camera controller:** one Phaser camera per active group.
- **Base manager:** one main-base record plus an outpost registry.
- **Presentation shell:** HTML/CSS owns HUD and touch overlays; Phaser owns the rendered world.

## Input contract
Each player provides an { x, y } vector in the range -1..1. Normalize diagonal input to prevent faster diagonal movement. Touch controls track independent pointer IDs so multiple players can move simultaneously. Each pointer is assigned to one stable player control slot until release or cancellation.

## Camera contract
One world simulation is rendered through one to four Phaser cameras. The cluster manager groups players by proximity using a maximum group diameter constraint, not simple transitive connectivity. This prevents a chain of nearby players from joining a group whose outer members are far apart.

Initial camera tuning values:
- Split diameter: 900 world pixels.
- Merge diameter: 650 world pixels.
- Split persistence: 1.0 second.
- Merge persistence: 1.25 seconds.
- Values are configuration and must be tuned through playtesting.

The group camera targets the centroid of its players, computes framing from the farthest member, and eases scroll/zoom. A group splits only after reaching minimum readable zoom and remaining outside the split threshold for the split delay. Groups merge only after remaining inside the lower merge threshold for the merge delay.

## Viewport layout
- One group: full canvas.
- Two groups: side-by-side in landscape; stacked in portrait.
- Three groups: one half plus two stacked panes in landscape; three stacked panes in portrait.
- Four groups: 2×2 grid.

Each camera receives a viewport rectangle in canvas pixel coordinates and is clipped to that rectangle. Layout transitions animate pane bounds over approximately 300–500 ms. Resize/orientation changes recompute rectangles without resetting player grouping or input ownership.

## World simulation and rendering
Do not instantiate separate Phaser games for split-screen. Physics, player state, inventory, structures, quests and world state remain authoritative and shared. Active world chunks are the union of all camera bounds plus a preload margin. Never unload chunks containing active players, the main base, outposts or persistent quest state.

## Touch controls
Four touch zones map to four player IDs. Each pointer ID controls at most one joystick. Joystick overlays remain in screen space above the viewport layout. Controls adapt to safe areas and orientation; landscape is recommended for four-player sessions.

## Base data model
- mainBaseId: exactly one active main base per local save.
- outposts: zero or more outpost records.
- Every structure has a stable ID, world position, region/chunk ID, type and shared ownership metadata.
- Placement validates terrain, collision, spacing, region rules and persistence constraints.
- All players observe the same structures and construction changes.

## Character data model
Four authored character definitions have stable IDs, palettes, sprite atlas references and animation metadata. Gameplay stats should remain data-driven; do not introduce fixed classes without design approval. Cosmetic customization is a later layer over the base character identity.

## Phase 1 limitations
The Greenwood field and character textures are generated placeholders. Obstacles and character collision are basic. There is no inventory, survival simulation, map streaming, persistence, online play, or final art yet.

## Local development
From this directory:
npm install
npm run dev

Production build:
npm run build
npm run preview

## Implementation order
1. Validate TypeScript and test keyboard/touch input on desktop and a real phone.
2. Extract player registry and input contracts.
3. Implement cluster manager and deterministic group IDs.
4. Implement one-to-four camera viewport layout and transitions.
5. Add resize/orientation and low-end fallback tests.
6. Add tilemap/chunk pipeline.
7. Replace placeholders with coherent character and environment sprite atlases.
8. Add interaction, base/outpost and survival systems.
