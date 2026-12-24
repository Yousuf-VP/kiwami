# WILDLAST — Architecture

## Runtime flow
One Phaser game instance mounts the responsive shell. The Greenwood scene owns world lifecycle and Arcade Physics. Four player entities are simulated once. A single full-screen camera follows the group and adjusts zoom based on group spread. Input adapters normalize keyboard and independent touch controls into per-player movement vectors.

## Architectural boundaries
- **Scene/world:** world lifecycle, authored map data, chunk loading, collision layers and interactions.
- **Player entity:** movement body, identity, animation state, survival meters, inventory reference and downed state.
- **Player registry:** stable player IDs and active player references.
- **Input adapters:** keyboard and touch input normalized into vectors; movement does not depend on input device.
- **Shared camera controller:** follows player-group centroid, adjusts zoom and displays off-screen teammate indicators.
- **World map catalog:** handcrafted biome layouts, landmarks, routes, resource locations and encounter spaces.
- **World chunk manager:** loads/unloads authored map chunks without generating or rearranging geography.
- **Depth/collision manager:** ground-anchor depth sorting and physical collision footprints for trees, props and buildings.
- **Survival system:** health, hunger, thirst, stamina and temperature.
- **Downed/rescue system:** player incapacitation, teammate rescue, interruption and group recovery.
- **Interaction system:** contextual gathering, building, cooking, storage and rescue actions.
- **Inventory/crafting:** personal inventory, shared base storage, recipes and stations.
- **Base manager:** one main-base record plus an outpost registry.
- **Save manager:** versioned persistence for world and player state.
- **Presentation shell:** HTML/CSS owns HUD and touch overlays; Phaser owns the rendered world.

## Input contract
Each player provides an { x, y } vector in the range -1..1. Normalize diagonal input to prevent faster diagonal movement. Touch controls track independent pointer IDs so four players can move simultaneously. Each pointer is assigned to one stable player control slot until release or cancellation. Joysticks are hidden until touched and translucent while active.

## Shared camera contract
- Exactly one Phaser camera renders the game world.
- The camera viewport always occupies the full game canvas.
- Camera target follows the centroid of active player positions with smooth interpolation.
- Zoom out as player spread increases and zoom in as players regroup.
- Clamp zoom to a readable range.
- When a teammate is outside the visible area, show a screen-space edge indicator.
- Never create separate player cameras, viewport groups, split-screen panes or divider overlays.
- Camera updates do not affect world simulation, movement or interaction ranges.
- Resize/orientation changes recompute camera bounds and HUD safe areas without resetting player state.

## Handcrafted world and streaming
The map layout is authored and versioned. Biome boundaries, paths, rivers, landmarks, resource nodes, structures, caves and encounter spaces have deliberate positions. The chunk manager only streams those authored map sections around the camera bounds plus a preload margin. It must not randomly generate or rearrange essential geography. Chunk IDs remain deterministic for persistence. Never unload chunks containing players, the main base, outposts, placed structures or persistent quest/discovery state.

## Depth and collision
- Sort characters and tall scenery by world-space ground anchor.
- Use separate canopy/trunk layers when needed for correct occlusion.
- A character behind a tree must be obscured by the canopy; a character in front must render over the appropriate lower tree layer.
- Collision footprints represent physical trunks/bases, not transparent sprite bounds.
- Solid trunks, rocks, walls and buildings block movement; grass and non-solid foliage may be passable.
- Resource nodes and buildings have stable depth anchors and collision footprints.

## Touch controls
Four touch zones map to four stable player IDs. Each pointer ID controls at most one joystick. Joysticks appear on touch, remain translucent while active and disappear on release/cancel. Controls adapt to safe areas and orientation; landscape is recommended for four-player sessions. Touch overlays remain in screen space above the single world camera.

## Campfire spawn contract
- All four players spawn in deterministic positions around the Greenwood starting campfire.
- Spawn positions are checked against terrain, collision footprints and one another.
- The initial camera frames the campfire and all players.
- The campfire is a shared regrouping/preparation landmark.
- Campfire upgrades are represented as shared persistent world state.

## Survival and rescue contracts
Each player has health, hunger, thirst, stamina, temperature/comfort and a downed state. Survival thresholds are configurable and warnings precede penalties.

State transitions:
- Active → Downed when health reaches zero.
- Downed → Rescuing when a teammate starts a valid nearby rescue interaction.
- Rescuing → Downed if interrupted or invalidated.
- Rescuing → Active when completed; restore limited health and apply a brief recovery effect.
- If all players are downed, recover the group at the main campfire with a configurable expedition penalty.

The rescue system must not delete the shared base, world map, unlocked discoveries or entire save. Exact timers and penalties are balance data, not hardcoded in scene logic.

## Base data model
- mainBaseId: exactly one active main-base record per local save.
- outposts: zero or more outpost records.
- Every structure has a stable ID, world position, region/chunk ID, type and shared ownership metadata.
- Placement validates terrain, collision, spacing, region rules and persistence constraints.
- All players observe the same structures and construction changes.

## Character data model
Four authored character definitions have stable IDs, palettes, sprite atlas references and animation metadata. Gameplay stats remain data-driven. No fixed classes until explicitly approved. Cosmetic customization layers are separate from the base character identity.

## Save data
Persist save version, handcrafted map version, world time/weather, player states, personal inventories, main base, outposts, structures, shared storage, discoveries, recipes and resource-node state. Include safe validation and migration for schema changes.

## Phase limitations
The current prototype may still use procedural placeholder graphics and partial world data. Production geography must be authored. Survival meters, rescue, inventory, crafting, persistent base upgrades and full save/load are planned systems until implemented and tested.

## Local development
From this directory:
npm install
npm run dev

Production build:
npm run build
npm run preview

## Implementation order
1. Verify four-player input, one shared camera and campfire spawn.
2. Stabilize character registry, animation controller and depth sorting.
3. Convert Greenwood to an authored map with chunk streaming.
4. Implement survival state and HUD.
5. Implement downed/rescue/group recovery.
6. Implement inventory, gathering and crafting.
7. Implement main-base upgrades and outposts.
8. Add wildlife, encounters, weather and day/night.
9. Add remaining handcrafted biomes.
10. Validate save/load, mobile performance and production deployment.
