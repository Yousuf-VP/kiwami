# WILDLAST — Implementation Specification

**Status:** Locked survival design baseline  
**Branch:** wildlast  
**Target:** Browser + mobile, four-player local co-op  
**Engine:** Phaser 3 + TypeScript + Vite  
**World model:** Handcrafted authored map, chunk-streamed at runtime  
**Camera:** One shared full-screen camera; no split-screen

## 1. Locked configuration

| Area | Decision |
|---|---|
| Players | Four local players on one device |
| Difficulty | Balanced survival |
| Defeat | Downed state; teammates can rescue |
| All-player defeat | Recover group at main campfire with a balanced expedition penalty |
| Spawn | All four players begin around the Greenwood campfire |
| World layout | Handcrafted geography, authored landmarks and routes |
| Streaming | Chunk loading only; does not procedurally generate or rearrange geography |
| Camera | One adaptive shared camera, full canvas |
| Split-screen | Removed; no panes, separators or independent cameras |
| Main base | One shared main base per save |
| Outposts | Unlimited logical outposts, subject to placement/persistence/performance rules |
| Art | Modern HD pixel art |
| Platforms | Desktop and mobile browsers |
| Online multiplayer | Out of scope for initial release |

## 2. Product goals
1. Four people can play simultaneously on one device.
2. Players can cooperate or divide tasks while sharing one simulation.
3. Players begin together at a central campfire and can regroup there.
4. A downed player can be rescued by another player.
5. Survival systems create preparation and teamwork without excessive punishment.
6. The world is handcrafted, readable and rich in authored points of interest.
7. One full-screen camera keeps the group framed and indicates off-screen teammates.
8. The game remains responsive on ordinary phones and desktop browsers.

## 3. Runtime architecture
Use one Phaser game instance and one authoritative world simulation. Use one main camera with full-canvas viewport. Do not instantiate multiple cameras for player groups or split the display.

Suggested modules:
- players/PlayerEntity.ts: player identity, position, physics body, animation and local survival state.
- players/PlayerRegistry.ts: stable player IDs and active references.
- input/KeyboardInput.ts: keyboard-to-vector adapter.
- input/TouchInputManager.ts: independent pointer ownership and joystick vectors.
- camera/SharedCameraController.ts: group-centroid follow, smooth zoom and edge indicators.
- world/WorldChunkManager.ts: load/unload authored map chunks.
- world/WorldMapCatalog.ts: authored biome, route, landmark and point-of-interest definitions.
- world/DepthLayerManager.ts: ground-anchor depth sorting for tall entities and scenery.
- survival/SurvivalSystem.ts: hunger, thirst, stamina, temperature and health.
- survival/DownedRescueSystem.ts: downed state, rescue progress, interruption and recovery.
- interaction/InteractionSystem.ts: contextual interaction targeting and progress.
- inventory/InventorySystem.ts: personal inventory, shared storage and item transfers.
- crafting/CraftingSystem.ts: recipe definitions and station requirements.
- building/BaseManager.ts: one main-base record and outpost registry.
- save/SaveManager.ts: versioned local persistence.
- characters/CharacterCatalog.ts: four authored character definitions and animation metadata.

Keep simulation coordinates in world space. Camera zoom and screen overlays must never affect player physics or world positions.

## 4. Shared camera

### 4.1 Camera behaviour
- Exactly one camera renders the world to the full game canvas.
- Target is the centroid of active player positions, with optional gentle weighting to reduce sudden camera shifts.
- Smoothly interpolate camera position and zoom.
- Zoom out as group spread increases, and zoom in as the group regroups.
- Clamp zoom between device-tuned readable limits. Never shrink characters below the minimum tested readable size.
- If the group spread exceeds the maximum framing range, keep a stable group-centred camera and show edge indicators for off-screen players.
- Do not split the screen, create panes, draw divider lines or assign separate cameras.
- Respect world bounds and resize/orientation changes.
- Camera motion must not change physics, movement speed or interaction ranges.

### 4.2 Initial tuning values
Treat values as configuration and tune through playtesting:
- Camera follow smoothing: configurable, initially 0.08–0.14 interpolation per frame at normalized timestep.
- Zoom range: initially 0.58–1.15, device profile dependent.
- Group framing margin: initially 12–18% of viewport dimensions.
- Edge indicator: show direction and player identity when a teammate is outside the visible world area.
- Camera should avoid rapid zoom oscillation with separate zoom-in/zoom-out smoothing or hysteresis.

## 5. Input specification

### Desktop defaults
| Player | Keys |
|---|---|
| P1 | WASD |
| P2 | Arrow keys |
| P3 | IJKL |
| P4 | TFGH |

Keep key bindings data-driven for future remapping.

### Mobile touch
- Support four simultaneous pointer IDs.
- Each player's joystick belongs to a stable player ID and assigned screen corner.
- Joysticks are hidden by default.
- On touch-down, show the relevant joystick at its touch origin or safe corner anchor and render it translucent.
- Track the pointer until release/cancel; one pointer cannot control multiple players.
- Normalize movement vectors and diagonal speed.
- Keep touch overlays in screen space above the shared camera.
- Recalculate safe areas on orientation change and account for browser/system gesture edges.
- Landscape is recommended for four-player play, while portrait remains usable.

## 6. Player and character specification
Four original characters have distinct silhouettes, palettes and stable identities. Do not hard-lock characters into gameplay classes.
- Stable player IDs: P1–P4.
- Individual health, hunger, thirst, stamina, temperature, inventory and downed state.
- Shared animation controller with consistent pivot/foot anchor.
- Initial art targets: idle and walk in four directions; run, gather, build, interact, rescue and hit/defeat presentation follow.
- Use atlas metadata; validate every animation at actual mobile display scale.
- Cosmetic customization is a later feature.

## 7. Campfire spawn hub
### 7.1 Spawn placement
- Spawn all four players in a clear ring around the authored Greenwood starting campfire.
- Spawn points must be fixed, deterministic and validated against terrain, collision and each other.
- Prevent players from spawning inside props, resource nodes, trees or building footprints.
- The camera begins framed on the campfire and all four players.
- The campfire must be visible immediately and recognizable as the starting hub.

### 7.2 Campfire interactions
Initial campfire interactions:
- Rest/regroup point.
- Cooking access when a cooking station is unlocked or placed.
- Shared supply access when storage is built.
- Expedition preparation and simple tutorial prompts.
- Camp upgrades add shelter, light, storage and crafting functionality.

The campfire is a safe starting landmark, not a global invulnerability field. Define a clear safe radius for initial onboarding and tune later.

## 8. Balanced survival model
Implement meters as data-driven systems with configurable rates and thresholds.
- Health: reduced by hazards and encounters; restored through recovery, food and assistance.
- Hunger: decreases gradually; low hunger first gives warning, then modest stamina/recovery penalties.
- Thirst: decreases gradually; low thirst warns the player and later affects stamina/recovery.
- Stamina: consumed by sprinting and demanding actions; recovers at rest.
- Temperature/comfort: affected by biome, weather, clothing, shelter and heat sources.
- Avoid sudden death from a meter crossing one threshold.
- Use clear HUD warnings and sound cues.
- Shareable consumables and supplies support co-op.
- Exact rates and values remain balance constants to be tuned with playtests.

## 9. Downed and rescue system

### 9.1 State machine
Player state transitions:
- Active → Downed when health reaches zero.
- Downed → Rescuing when a teammate starts a valid rescue interaction.
- Rescuing → Downed if interrupted, rescuer moves away, or target becomes invalid.
- Rescuing → Active when rescue completes; restore limited health and apply a short recovery debuff.
- If all active players are downed, trigger group recovery at the main campfire.

A downed player:
- Remains at the downed world position and is visible to teammates.
- Cannot move normally or use ordinary actions.
- Can receive a clear rescue indicator.
- May have a configurable bleedout/recovery timer, but should not be eliminated instantly.
- Can provide a ping/assist signal to teammates.

### 9.2 Rescue interaction
- A rescuer must be within a configured interaction radius.
- Rescue uses a hold/progress interaction with visible feedback.
- Rescue duration is configurable; initial target 3–5 seconds.
- Movement, taking a hit, leaving range or losing line of interaction can interrupt progress.
- Other players can protect the area or provide a recovery item.
- On success, restore a modest configurable health amount, apply brief movement/recovery limitations and grant short protection from immediate chain-downing if playtests show it is needed.
- Rescue must be accessible with keyboard and touch.

### 9.3 All-player defeat
If all four players are downed before a rescue can complete:
- Recover the group at the main campfire.
- Preserve the world, main base, buildings, unlocked discoveries and character identities.
- Apply a balanced expedition penalty. Initial proposal: some carried expedition resources are dropped at the defeat location or a small subset is lost; never delete the entire shared base or save.
- Provide a clear recovery summary and an optional expedition marker to revisit dropped supplies.
- Penalty values must be configurable and playtested.

## 10. Handcrafted world and chunk streaming
The geography is authored by designers. The world catalog defines biome boundaries, paths, rivers, elevation/terrain transitions, landmarks, resource zones, settlements, caves, encounter spaces and secrets.
- Store map data in versioned tilemaps, scene data or authored chunk files.
- Chunk IDs and coordinates are deterministic.
- Chunk streaming loads/unloads authored content around the single camera plus a preload margin.
- Streaming must never generate a different geography or move authored landmarks.
- Keep chunks containing players, main base, outposts, placed structures or persistent quest state loaded.
- Separate visual layers, collision layers, interaction layers and depth-sorted entities.
- Resource nodes use authored positions and data-driven respawn rules.
- Decorative variation may be selected from approved variants, but must not alter world topology or essential landmark positions.

### Biome content
1. Greenwood — starting forest, river, campfire clearing, berries, wood, stone, freshwater and common wildlife.
2. Frostpeak — cold highlands, frozen lakes, caves, rare minerals and snowstorm hazards.
3. Sunken Sands — desert ruins, oasis routes, heat exposure and water scarcity.
4. Hollow Marsh — wetlands, fog, reeds, deep water, unusual flora and dangerous wildlife.
5. Forgotten Kingdom — ancient ruins, underground spaces, rare materials and major discoveries.

## 11. Depth, collision and entity interaction
- Use ground-anchor depth keys for characters and tall props.
- A character behind a tree must render behind the canopy; a character in front must render over the lower trunk as appropriate to the art composition.
- Split tall scenery into back canopy/foreground canopy/trunk layers when a single sprite cannot provide correct occlusion.
- Collision zones must align with physical trunks/bases, not the full transparent sprite rectangle.
- Characters must not walk over solid trunks, rocks, walls or structures.
- Decorative grass and non-solid foliage can remain passable.
- Large resource nodes and buildings require stable depth anchors and collision footprints.
- Test movement around every tree from all four directions.

## 12. Gathering, inventory and crafting
- Personal inventory belongs to each player.
- Shared storage belongs to the main base and is accessible by all players.
- Outpost storage is local to each outpost.
- Gathering uses contextual interaction, progress feedback and tool requirements.
- Resources include wood, stone, fiber, food, water, herbs, clay, metals and biome-specific materials.
- Crafting stations: hand crafting, workbench, cooking station and forge.
- Recipes are data-driven and unlocked through discoveries, progression and station upgrades.
- Avoid infinite farming of rare resources; define per-node respawn and region availability.

## 13. Building and outposts
Main base:
- One main base record per save, initially anchored to the starting campfire site.
- Shared storage, crafting and upgrade access.
- All players can contribute to construction.
- Placement validates terrain, collision, spacing, region restrictions and save persistence.

Outposts:
- Unlimited logical records, subject to performance and placement constraints.
- Smaller than the main base.
- May contain a campfire, marker, shelter and limited storage.
- Must persist across save/load and remain visible to all players.

## 14. Wildlife and encounter AI
- Wildlife uses data-driven states such as idle, roam, seek food/water, flee, investigate and defend.
- Hostile creatures use readable states such as patrol, detect, approach, telegraph, act, recover and disengage.
- Use fair warning cues and clear silhouettes.
- Support retreat, route planning and environmental avoidance; not every encounter requires combat.
- Avoid graphic injury effects.
- Use lower update rates for distant entities and pause nonessential AI outside active simulation areas.

## 15. Day/night and weather
- Day/night cycle and weather are world-level shared state, not per-camera state.
- Biome-specific weather profiles.
- Weather and darkness affect visibility and comfort with clear warnings.
- Campfires, shelters, clothing and lighting provide practical mitigation.
- Use pooled particles and limited active animation counts for mobile performance.
- Time/weather state persists through save/load.

## 16. Save data and persistence
Save:
- Save version and handcrafted map version.
- World time and weather state.
- Four player states and personal inventories.
- Main base and outpost records.
- Placed structures and storage contents.
- Discovered landmarks and unlocked recipes.
- Persistent resource-node state and quest/discovery progress.
- Save atomically and validate before applying. Include migration for future schema versions.

## 17. UI and feedback
- Compact survival HUD for four players without permanent name labels over characters.
- Player indicators identify health and survival warnings.
- Edge indicators identify off-screen teammates in the shared camera.
- Contextual interaction prompt for gathering, building, cooking and rescue.
- Rescue progress must be obvious to both rescuer and downed player.
- Campfire and expedition status should be easy to understand.
- Touch controls remain hidden until touched and translucent while active.

## 18. Performance and fallback
- One Phaser game instance, one world simulation, one camera.
- Chunk culling around camera bounds plus preload margin.
- Texture atlases and shared materials where possible.
- Pool particles and transient effects.
- Reduce update cadence for distant wildlife and decorative animation.
- Scalable effects/render resolution for low-end phones.
- Never remove player simulation, rescue logic or persistent structures to improve frame rate.
- Target stable performance on ordinary mobile devices; profile before setting hard frame-rate promises.

## 19. Milestones

### M1 — Stable shared co-op
- Four distinct players and independent input.
- Single full-screen camera with group framing and edge indicators.
- Greenwood campfire spawn.
- Collision, tree depth sorting and responsive HUD.
- No split-screen UI or camera groups.

### M2 — Art and handcrafted Greenwood
- Four character sprite atlases and animation controller.
- Authored Greenwood tilemap/chunks and landmarks.
- Depth/collision layers for trees, rocks and structures.
- Campfire visual and interaction.

### M3 — Survival foundation
- Health, hunger, thirst, stamina and temperature.
- Day/night, weather and safe warnings.
- HUD and balancing configuration.

### M4 — Cooperative rescue
- Downed state and rescue progress.
- Interruptions, recovery effects and all-player defeat recovery.
- Team pings and rescue feedback.

### M5 — Gathering and crafting
- Personal inventory and shared storage.
- Resource interactions and respawn rules.
- Crafting recipes and stations.

### M6 — Building
- Campfire/base upgrades.
- Structure placement validation.
- Outposts and persistent shared construction.

### M7 — Wildlife and encounters
- Animal AI.
- Hostile encounter AI and telegraphs.
- Retreat and environmental avoidance.

### M8 — Remaining handcrafted biomes
- Frostpeak, Sunken Sands, Hollow Marsh and Forgotten Kingdom.
- Authored routes, landmarks, resource zones and encounters.

### M9 — Production readiness
- Save/load and migrations.
- Mobile/desktop testing and performance profiling.
- Accessibility, audio, lighting and deployment validation.

## 20. Acceptance tests
1. All four players spawn around the same starting campfire.
2. Four keyboard players move independently.
3. Four simultaneous mobile touch pointers control four independent players.
4. The camera always uses the full canvas; no split-screen panes or divider lines appear.
5. Camera framing smoothly adjusts to group spread and displays off-screen teammate indicators.
6. Characters correctly pass behind/in front of trees and collide with solid trunks.
7. Survival meters warn gradually and do not cause sudden defeat from minor depletion.
8. A downed player remains in the world and can be rescued by a teammate.
9. Rescue progress can be interrupted and restarted correctly.
10. A successful rescue restores the player with limited health and recovery feedback.
11. If all four are downed, the group returns to the main campfire with the configured expedition penalty; the base and save remain intact.
12. All players see the same campfire upgrades, structures, outposts and world changes.
13. The handcrafted map retains identical landmark positions across new sessions of the same map version.
14. Chunk streaming does not alter geography or unload persistent structures.
15. Save/load restores player, world, base, outpost and progression state.

## 21. Out of scope until separately approved
- Online multiplayer.
- Split-screen or multiple independent cameras.
- Randomly generated world geography.
- Permanent character death or deletion of the main base on defeat.
- Fixed character classes.
- Competitive modes.
- Complex skill trees.
- Advanced economy simulation.

## 22. Definition of done
A milestone is complete only when TypeScript and Vite production builds pass, relevant acceptance tests pass, keyboard and real multi-touch input are checked, and runtime behaviour is verified. Do not claim the game is playable or deployed based solely on a successful source update.
