# WILDLAST — Game Design Document

**Studio:** KIWAMI  
**Genre:** Open-world adventure / cooperative survival RPG  
**Players:** Four local players on one device  
**Platforms:** Desktop and mobile browsers  
**Camera:** Adaptive top-down 3/4 viewports  
**Art direction:** Modern HD pixel art  
**Tone:** Peaceful exploration with dangerous survival elements  
**Status:** Approved design baseline; implementation in phases

## High concept
Four explorers become stranded in an unfamiliar wilderness. They can travel together or divide tasks, establish one shared main base, create outposts across the wilderness, explore interconnected regions, gather resources, craft useful equipment, and uncover the history of the land. The world should feel inviting and alive, with danger emerging from weather, terrain, scarce supplies, and mysterious places rather than constant combat.

## Locked design decisions
- Four-player local co-op on one device.
- Top-down 3/4 camera and modern HD pixel-art presentation.
- Large seamless world, streamed in chunks.
- Balanced mix of exploration, survival, story, crafting and building.
- Optional fantasy encounters; combat is not mandatory for progression.
- Browser + mobile support.
- Adaptive camera grouping: nearby players share a viewport; distant groups split into separate viewports; regrouping merges them again.
- Exactly one active shared main base per save, plus unlimited logical outposts subject to placement and performance rules.
- Four distinct original characters; cosmetic customization is planned later.

## Design pillars
1. **Together or apart:** Players share one simulation and can cooperate or pursue separate tasks.
2. **A world worth wandering:** Strong environmental composition, landmarks, secrets, and a gentle sense of discovery.
3. **Readable pixel art:** Crisp silhouettes, restrained palettes, layered scenery, and lighting that supports gameplay.
4. **Cooperative survival:** Players divide tasks, share discoveries, and make camp decisions together.
5. **A camera that follows the group:** Viewports adapt to player proximity and merge naturally when groups reunite.
6. **Browser-first performance:** Responsive controls, modest draw calls, scalable rendering, and no required account for local play.

## Core loop
Explore → discover → gather → return to camp → craft and prepare → unlock new routes → explore further.

## Player systems
Each player has a stable identity, distinct character art, independent movement, inventory, equipment, health, hunger, and energy. Phase 1 implements identity and movement first. Survival meters and inventories arrive in later milestones. Characters are not locked into gameplay classes at launch; cosmetic customization can be added later.

## Local multiplayer and input
- Desktop keyboard mapping: P1 WASD, P2 Arrow keys, P3 IJKL, P4 TFGH.
- Mobile: four independently tracked virtual joysticks; simultaneous touches must work.
- Each joystick belongs to a stable player ID and remains usable during split-screen.
- All players share one world state. Separate viewports do not create separate game sessions.

## Adaptive camera
Nearby players are grouped into shared viewports. The group camera centers on its members and eases outward as their spread increases. If the group reaches its minimum readable zoom and remains too spread out, it splits into multiple viewports. If groups remain close for a sustained period, their viewports merge. Split and merge use different distance thresholds and persistence delays to prevent flicker.

Default layout:
- 1 group: full canvas.
- 2 groups: side-by-side in landscape, stacked in portrait.
- 3 groups: one half plus two stacked panes in landscape; stacked panes in portrait.
- 4 groups: 2×2 grid.

The detailed grouping algorithm, initial tunable thresholds, transition behavior, resize rules and low-end fallback are specified in IMPLEMENTATION_SPEC.md.

## World structure
The first region is Greenwood: a welcoming forest clearing with paths, a small pond, tree clusters, and a camp site. Later regions:
- Frostpeak — cold highlands and mountain paths.
- Sunken Sands — desert ruins and buried history.
- Hollow Marsh — wetlands, fog, and unusual flora.
- Forgotten Kingdom — story-focused ruins and major discoveries.

The world uses a continuous coordinate space divided into deterministic chunks. Active chunks cover the union of all active viewports plus a preload margin.

## Main base and outposts
- One active shared main base per local save.
- Players jointly choose a valid location.
- The main base supports shared storage, crafting and upgrades.
- Players may establish unlimited logical outposts, subject to terrain, placement, save and performance rules.
- Outposts are smaller support sites and do not count as additional main bases.
- All players see the same placed structures and world changes.
- Moving the main base is a deliberate future feature.

## Cooperation and decisions
Players can choose tasks independently. Major shared decisions can use a local proposal/vote interaction: main-base location, major upgrades and expedition choices. Ordinary exploration should not require unanimous approval. Shared resources and personal inventory must be clearly distinguished.

## Survival and progression
- Resources: wood, stone, fiber, food, and region-specific materials.
- Camp: shelter, storage, crafting stations, cooking, and upgrades.
- Environmental challenges: temperature, storms, darkness, difficult terrain, and limited supplies.
- Quests: exploration discoveries, NPC requests, map landmarks, and narrative clues.
- Progression: tools and camp upgrades unlock routes and new interactions.
- Optional fantasy encounters should remain optional and non-graphic.

## Characters and animation
Create four original characters with distinct silhouettes and palettes but consistent proportions and pixel density. Initial production art targets directional idle and walk animations, followed by interaction, gathering and building actions. Use sprite atlases and a shared animation controller. Cosmetic customization is planned after the four base designs are stable.

## Visual and audio direction
Use a readable 3/4 tile scale, consistent pixel density, limited palette families, subtle animated foliage, layered parallax only where it adds depth, and restrained day/night color grading. UI should feel like a field journal: compact, legible, warm, and unobtrusive. Audio direction: wind, leaves, water, distant wildlife, soft camp ambience, and location-specific music.

## Milestones
1. M1 — Stable local co-op: four players, keyboard/touch input, collisions, world bounds, HUD.
2. M2 — Adaptive camera: player grouping, one to four viewports, split/merge transitions, responsive layouts.
3. M3 — Art foundation: four character designs, directional sprite atlases, Greenwood tileset.
4. M4 — Shared world systems: chunk streaming, interactions, resources, main base and outposts.
5. M5 — Full adventure loop: crafting, survival, quests, NPCs, optional encounters, save/load.
6. M6 — Production polish: device testing, performance, accessibility, audio, lighting and deployment.

## Phase 1 acceptance criteria
- Game boots in a browser through Vite.
- Four distinct local characters spawn in Greenwood.
- Each character moves independently with its keyboard mapping.
- Four simultaneous touch joysticks work on touch devices.
- Shared camera works for grouped players; camera-ready architecture supports the adaptive viewport milestone.
- World boundaries and basic obstacles prevent walking through them.
- HUD clearly identifies all four players and shows control hints.
- Layout adapts to portrait and landscape; landscape is recommended for four-player play.
- No external art assets are required for the first prototype; placeholder pixel art is generated in code.

## Technical architecture
- Phaser 3 for 2D rendering, input, physics, scenes and multiple cameras.
- TypeScript for game systems and data contracts.
- Vite for local development and production bundling.
- Arcade Physics for top-down movement and collision.
- One Phaser game instance and one authoritative world simulation; multiple cameras only affect presentation.
- Chunk-based world architecture planned; Phase 1 uses a generated test field.
- Local saves will use IndexedDB in a later milestone.
- Online multiplayer is out of scope until local co-op is stable.

## Non-goals for the first playable foundation
No online networking, complex crafting economy, procedural world generation, final production art, or advanced progression systems. The first goal is reliable four-player local movement, followed by the adaptive camera system.
