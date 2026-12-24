# WILDLAST — Implementation Specification

**Status:** Approved design baseline  
**Branch:** wildlast  
**Target:** Browser + mobile, four-player local co-op  
**Engine:** Phaser 3 + TypeScript + Vite  
**Rendering model:** One world simulation with 1–4 adaptive camera viewports

## 1. Locked decisions

| Area | Decision |
|---|---|
| Players | Four local players on one device |
| Camera | Top-down 3/4 perspective |
| Art | Modern HD pixel art |
| World | Large seamless open world |
| Gameplay | Balanced exploration, survival, story, crafting and building |
| Combat | Optional fantasy encounters |
| Platforms | Desktop and mobile browsers |
| Camera grouping | Adaptive viewports based on nearby player groups |
| Main base | Exactly one active shared main base |
| Outposts | Unlimited logical outposts, subject to world/building rules |
| Characters | Four distinct authored characters; customization comes later |

These decisions supersede the earlier single-camera-only design. Phase 1 remains a playable foundation, but the camera architecture must be designed for adaptive grouping from the beginning.

## 2. Product goals
1. Four people can play simultaneously on one device.
2. Players may cooperate, split tasks, and explore independently without separate game sessions.
3. Nearby players share a viewport; distant groups receive separate viewports.
4. Viewports merge again when groups reunite.
5. Players can establish one shared main base at a chosen valid location and create outposts elsewhere.
6. The game remains readable and performant on ordinary phones and desktop browsers.

## 3. Runtime architecture
Use one Phaser game instance and one authoritative world simulation. Do not create separate game instances for split-screen.

Suggested modules:
- players/PlayerEntity.ts: player state, movement body, identity and animation state.
- players/PlayerRegistry.ts: stable player IDs and active player references.
- input/KeyboardInput.ts: keyboard-to-vector adapter.
- input/TouchInputManager.ts: multi-pointer ownership and joystick vectors.
- camera/PlayerClusterManager.ts: grouping, hysteresis and stable group IDs.
- camera/ViewportLayoutManager.ts: pixel-space viewport rectangles and transitions.
- camera/GroupCameraController.ts: one Phaser camera per active group.
- world/WorldChunkManager.ts: chunk activation and deactivation around active groups.
- building/BaseManager.ts: main-base identity, placement validation and outpost registry.
- characters/CharacterCatalog.ts: four character definitions and future cosmetic slots.

Keep simulation coordinates in world space. Camera viewports are presentation only; they must never duplicate player entities, physics bodies, inventories, or world state.

## 4. Adaptive camera and viewport system

### 4.1 Grouping model
Each player has a stable ID and world position. The cluster manager computes groups from player positions at a low fixed cadence (initial target: 5–8 evaluations per second), while cameras render every frame.

Use distance-based agglomerative grouping with a maximum group diameter constraint. Avoid simple connected-components clustering because a chain of nearby players could incorrectly join two groups whose outer members are very far apart.

Initial tunable values (not final balance values):
- Split distance: 900 world pixels between group members, measured by maximum group diameter.
- Merge distance: 650 world pixels.
- Split persistence: 1.0 second beyond split threshold.
- Merge persistence: 1.25 seconds within merge threshold.
- Camera zoom floor: device/profile dependent; never zoom out past the minimum readable character size.
- Re-evaluate immediately after player join/leave, then continue at the fixed cadence.

Use hysteresis: split and merge thresholds differ. This prevents rapid oscillation when players hover near a boundary. Preserve existing groups where possible; use deterministic tie-breaking by player ID so the layout does not flicker.

### 4.2 Group camera
For each group:
- Compute a target center from the group's player positions, weighted equally.
- Compute a framing radius from the farthest member.
- Ease camera scroll and zoom toward the target.
- Keep all group members inside a safe viewport margin.
- Clamp zoom to a readable range.
- If the group cannot fit at minimum zoom for the split persistence duration, request a split.
- Do not let camera motion affect player movement or physics.

### 4.3 Layout rules
The layout manager chooses a layout from active group count and display aspect ratio.

| Groups | Default layout |
|---|---|
| 1 | Full canvas |
| 2 | Side-by-side in landscape; stacked in portrait |
| 3 | One half plus two stacked panes in landscape; three stacked panes in portrait |
| 4 | 2×2 grid |

Allow the layout manager to rotate or reorder panes to minimize abrupt changes, but never change a player's group assignment merely to improve visual symmetry. Assign a small consistent player/group label to each pane.

Each viewport must have:
- A camera viewport rectangle in canvas pixel coordinates.
- A matching clip/scissor region so no camera draws outside its pane.
- A subtle separator and optional group/player labels.
- Correct resize handling for device-pixel ratio and browser orientation changes.

### 4.4 Split and merge transitions
- Split only after the group's camera reaches its minimum zoom and the group remains too spread out for the split persistence duration.
- Animate pane bounds from the previous layout to the new layout over approximately 300–500 ms.
- Create or activate a camera for each new group without recreating world entities.
- Merge only after all members satisfy the lower merge threshold for the merge persistence duration.
- Blend camera targets and animate pane bounds during merges.
- If players briefly cross paths, do not merge/split immediately.
- On orientation change, recompute pane geometry without changing group membership unless player distances require it.

### 4.5 Performance and fallback
Four cameras may increase rendering cost. Profile before optimizing. Prefer:
- Shared texture atlases and shared world objects.
- One world simulation and one physics step.
- Chunk visibility based on the union of active camera bounds.
- Reduced update rates for distant decorative entities.
- A quality setting that can lower effects and render scale without changing gameplay.

If a device cannot sustain multiple viewports, provide a configurable fallback: keep one shared camera at its minimum readable zoom and display edge indicators for off-screen players. Do not silently drop players or their simulation.

## 5. Input specification

### Desktop defaults
| Player | Keys |
|---|---|
| P1 | WASD |
| P2 | Arrow keys |
| P3 | IJKL |
| P4 | TFGH |

Keep key bindings data-driven and allow remapping later.

### Mobile touch
- Support four simultaneous pointer IDs.
- Each player's joystick is independent and has a stable player assignment.
- On touch-down in a player's assigned corner zone, show a joystick centered at the touch point or at a safe corner anchor.
- Track the pointer until release/cancel; ignore additional pointers assigned to an already-controlled player.
- Normalize output to [-1, 1] and normalize diagonal movement.
- Keep joystick overlays above camera panes so they remain easy to reach after split-screen.
- Recalculate safe areas on orientation change and account for browser/system gesture edges.
- Provide a landscape-first hint for four-player play, while keeping portrait usable.

## 6. Character specification
Create four original, visually distinct characters with:
- Unique silhouette and palette.
- Clear face/hair/clothing read at normal gameplay scale.
- Matching sprite proportions and pixel density.
- Directional idle and walk animation sets.
- Shared animation timing conventions and consistent pivot/foot placement.

Do not hard-lock characters into gameplay classes. Any starting tools or story traits should be data-driven and balance-neutral until the user approves a class system. Cosmetic customization is a later feature: palette variants, hair, clothing layers, accessories and equipment appearance.

### Initial animation requirements
- Idle: 4 directions.
- Walk: 4 directions, 6–8 frames per direction as an art target.
- Interaction: reusable action animation hooks.
- Additional gather/build/action animations are added when those systems arrive.

Use sprite atlases with metadata; avoid one image request per frame at runtime. Validate animation readability at actual device scale.

## 7. World and streaming
The world is one continuous coordinate space divided into deterministic chunks. Active chunks are the union of the areas visible to all active group cameras plus a preload margin.
- Keep chunk IDs deterministic for save/load.
- Separate visual layers, collision layers and interaction objects.
- Use data-driven biome definitions and tile metadata.
- Do not unload chunks containing active players, active base structures, or persistent quest state.
- Stream art and decorative assets asynchronously where possible.
- First playable biome: Greenwood.
- Planned biomes: Frostpeak, Sunken Sands, Hollow Marsh, Forgotten Kingdom.

## 8. Main base and outposts

### Main base
- Exactly one active shared main base per local save.
- Players jointly choose a valid location.
- Main base has a persistent identity and shared storage/crafting access.
- Building permissions are cooperative; all local players can contribute.
- Relocation is a deliberate later feature, not automatic.

### Outposts
- Unlimited logical outposts, subject to performance and world placement constraints.
- Outposts are smaller than the main base and may contain a campfire, marker, storage cache or simple shelter.
- Outposts do not become additional main bases.
- Structures have placement validation: terrain suitability, collision, spacing, region rules and chunk persistence.
- Building state is shared by all players and saved once in the common world state.

## 9. Cooperation and decision-making
Players can independently choose tasks. Shared decisions (main-base location, major upgrades, expedition choices) should use a simple local proposal/vote interaction. Avoid blocking ordinary exploration behind unanimous approval.

Shared resources and personal inventory must be clearly distinguished. The initial prototype does not need a full economy; implement the data boundaries before adding crafting.

## 10. Development milestones

### M1 — Stable local co-op
- Four distinct player entities.
- Keyboard and simultaneous touch input.
- Collision and world bounds.
- One shared camera.
- Responsive HUD and player identity.

### M2 — Adaptive camera
- Player clustering and hysteresis.
- One to four cameras.
- Adaptive viewport layouts.
- Smooth split/merge transitions.
- Portrait/landscape resize tests.
- Low-end fallback.

### M3 — Art foundation
- Four character designs.
- Directional idle/walk sprite atlases.
- Greenwood tileset and environment atlas.
- Animation state controller.

### M4 — Shared world systems
- Chunk streaming.
- Interactions and resource nodes.
- Inventory boundaries.
- Main base and outpost placement prototype.

### M5 — Full adventure loop
- Crafting, survival, quests, NPCs and region progression.
- Optional non-graphic fantasy encounters.
- Save/load and recovery.

### M6 — Production readiness
- Device matrix testing.
- Performance profiling.
- Accessibility and input remapping.
- Audio, lighting, polish and deployment.

## 11. Acceptance tests
1. Four keyboard players can move independently.
2. Four simultaneous touch pointers control four different players.
3. One group uses one full-screen viewport.
4. Two separated groups use two panes; two pairs can regroup independently.
5. Three groups produce a stable three-pane layout.
6. Four separated players receive four panes.
7. Two or three players regroup and merge without flicker.
8. All four regroup and return to one viewport.
9. Split/merge never duplicates or resets world entities.
10. Orientation and browser resize preserve player assignments and input ownership.
11. One shared main base persists; multiple outposts can be placed and loaded.
12. All players see the same construction and world changes.
13. Performance fallback preserves all player simulation and controls.

## 12. Out of scope until later approval
- Online multiplayer.
- Competitive modes.
- Complex class/skill trees.
- Procedural generation of the entire world.
- Advanced combat systems.
- Unlimited high-detail structures without performance limits.

## 13. Definition of done for the next implementation pass
The next code milestone is M1 plus the camera-ready interfaces required by M2. The build must pass TypeScript and Vite production compilation. Test keyboard input, four simultaneous touch pointers, camera framing, and responsive resizing before calling the prototype playable. Do not deploy the branch as a playable release until the production bundle and runtime have been verified.
