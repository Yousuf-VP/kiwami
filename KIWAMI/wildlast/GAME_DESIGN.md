# WILDLAST — Game Design Document

**Studio:** KIWAMI  
**Genre:** Open-world exploration / cooperative survival RPG  
**Players:** 1–4 local players on one device  
**Platforms:** Desktop and mobile browsers  
**Camera:** Shared top-down 3/4 perspective  
**Art direction:** Cinematic pixel art  
**Tone:** Peaceful exploration with dangerous survival elements  
**Status:** Phase 1 — playable foundation

## High concept
Four explorers become stranded in an unfamiliar wilderness. Together they establish a camp, explore interconnected regions, gather resources, craft useful equipment, and uncover the history of the land. The wilderness should feel inviting and alive, with danger emerging from weather, terrain, scarce supplies, and mysterious places rather than constant combat.

## Design pillars
1. **Together on one screen:** All four characters inhabit one simulation and remain visible whenever practical.
2. **A world worth wandering:** Strong environmental composition, landmarks, secrets, and a gentle sense of discovery.
3. **Readable pixel art:** Crisp silhouettes, restrained palettes, layered scenery, and lighting that supports gameplay.
4. **Cooperative survival:** Players divide tasks, share discoveries, and make camp decisions together.
5. **Browser-first performance:** Responsive controls, modest draw calls, scalable rendering, and no required account for local play.

## Core loop
Explore → discover → gather → return to camp → craft and prepare → unlock new routes → explore further.

## Player systems
Each player has a unique color identity, independent movement, inventory, equipment, health, hunger, and energy. Phase 1 implements movement and identity only. Survival meters and inventories are later milestones.

## Local multiplayer and input
- Desktop keyboard mapping:
  - P1: WASD
  - P2: Arrow keys
  - P3: IJKL
  - P4: TFGH
- Mobile: four independently tracked virtual joysticks; simultaneous touches must work.
- Touch controls are positioned in four screen quadrants around the shared playfield.
- A future controller mapping may be added without changing the player movement API.
- All players share one world state. There is no split-screen in the initial release.

## Camera
A single camera tracks the average position of active players. Zoom eases outward as group spread increases and returns inward when players regroup. Clamp zoom to a readable range and keep the group inside a safe framing margin. Camera motion must be smoothed and must not snap during normal movement.

## World structure
The first region is Greenwood: a welcoming forest clearing with paths, a small pond, tree clusters, and a camp site. Later regions:
- Frostpeak — cold highlands and mountain paths.
- Sunken Sands — desert ruins and buried history.
- Hollow Marsh — wetlands, fog, and unusual flora.
- Forgotten Kingdom — story-focused ruins and major discoveries.

## Survival and progression (post-Phase 1)
- Resources: wood, stone, fiber, food, and region-specific materials.
- Camp: shelter, storage, crafting stations, cooking, and upgrades.
- Environmental challenges: temperature, storms, darkness, difficult terrain, and limited supplies.
- Quests: exploration discoveries, NPC requests, map landmarks, and narrative clues.
- Progression: tools and camp upgrades unlock routes and new interactions.

## Visual and audio direction
Use a readable 3/4 tile scale, consistent pixel density, limited palette families, subtle animated foliage, layered parallax only where it adds depth, and restrained day/night color grading. UI should feel like a field journal: compact, legible, warm, and unobtrusive. Audio direction: wind, leaves, water, distant wildlife, soft camp ambience, and location-specific music.

## Phase 1 acceptance criteria
- Game boots in a browser through Vite.
- Four distinct local characters spawn in Greenwood.
- Each character moves independently with its keyboard mapping.
- Four simultaneous touch joysticks work on touch devices.
- One shared camera follows the group and adjusts zoom smoothly.
- World boundaries and basic obstacles prevent walking through them.
- HUD clearly identifies all four players and shows control hints.
- Layout adapts to portrait and landscape; landscape is recommended for four-player play.
- No external art assets are required for the first prototype; placeholder pixel art is generated in code.

## Milestones
1. **Phase 1 — Playable foundation:** scene, four players, controls, collisions, camera, responsive HUD.
2. **Phase 2 — Survival:** gathering, inventory, hunger/energy, crafting, camp.
3. **Phase 3 — Exploration:** region transitions, landmarks, day/night, weather, NPCs and quests.
4. **Phase 4 — Polish:** production sprites, animation, audio, lighting, accessibility, save/load.
5. **Phase 5 — Expansion:** optional online co-op, more regions, events, and story content.

## Technical architecture
- Phaser 3 for 2D rendering, input, physics, and scene lifecycle.
- TypeScript for game systems and data contracts.
- Vite for local development and production bundling.
- Arcade Physics for top-down movement and collision.
- Tiled-compatible map architecture planned; Phase 1 uses a generated test field.
- Local saves will use IndexedDB in a later milestone.
- Online multiplayer is explicitly out of scope until local co-op is stable.

## Non-goals for Phase 1
No online networking, combat progression, crafting economy, complex AI, procedural world generation, or final production art. The goal is a stable four-player movement and camera prototype.
