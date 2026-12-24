# WILDLAST — Game Design Document

**Studio:** KIWAMI  
**Genre:** Open-world cooperative survival  
**Players:** Four local players on one device  
**Platforms:** Desktop and mobile browsers  
**Engine:** Phaser 3 + TypeScript + Vite  
**Camera:** One adaptive shared full-screen camera  
**Art direction:** Modern HD pixel art  
**Tone:** Adventurous wilderness survival, teamwork and escalating danger  
**Status:** Locked survival design baseline

## High concept
Four survivors begin together around a campfire in Greenwood. They explore a handcrafted wilderness, gather supplies, build shelter, craft equipment, establish outposts and help one another survive. The world contains five distinct biomes, each with its own resources, landmarks, wildlife and environmental challenges. Players may split up to complete different tasks, but they share one world and one camera that follows the group.

WILDLAST is first and foremost a survival game. Its action and cooperative encounters take inspiration from the readable, energetic feel of pixel-action survival games such as Zombie Rush, while retaining original characters, world design, systems and assets. Combat supports survival; it does not replace exploration, gathering, crafting or settlement building.

## Locked design decisions
- Four-player local co-op on one device; no online multiplayer in the first release.
- One shared world simulation and one full-screen camera. No split-screen panes or camera dividers.
- The shared camera follows the player group, smoothly zooming out when players spread apart and zooming in when they regroup, within readable limits.
- Four unique playable characters with cosmetic customization planned later.
- Balanced survival difficulty: meaningful resource and environmental pressure, fair recovery, no punishing survival meters.
- Defeat uses a cooperative downed-and-rescue system.
- All four players initially spawn together around the central Greenwood campfire.
- World layout is handcrafted, with authored biome boundaries, routes, landmarks, settlements and points of interest. Chunk streaming is a loading technique, not procedural world generation.
- Exactly one active shared main base per save, plus unlimited logical outposts subject to placement, save and performance constraints.
- Five planned biomes: Greenwood, Frostpeak, Sunken Sands, Hollow Marsh and Forgotten Kingdom.
- Desktop and mobile browser support; landscape is recommended for four-player sessions.
- Modern HD pixel art with consistent sprite scale, layered depth, animation, shadows and lighting.

## Design pillars
1. **Survive together:** Players can rescue, support, supply and protect one another.
2. **A meaningful home:** The starting campfire is the first gathering point and the foundation of the shared settlement.
3. **Handcrafted discovery:** Regions contain deliberate routes, landmarks, secrets and authored encounters.
4. **Readable action:** Responsive movement, clear enemy telegraphs, distinct silhouettes and satisfying feedback.
5. **One shared world:** Players can separate to do different jobs, but remain in one shared full-screen view.
6. **Living wilderness:** Weather, time, wildlife, terrain and resources make each region feel alive.
7. **Fair challenge:** Survival is demanding enough to encourage preparation but never relies on arbitrary punishment.

## Core gameplay loop
Prepare at campfire → choose an expedition → explore a handcrafted region → gather resources and discover landmarks → handle wildlife, hazards and encounters → help teammates when needed → return to camp → cook, craft, build and upgrade → unlock further expeditions.

## Campfire and spawn hub
- All four players spawn together around the starting campfire in a safe Greenwood clearing.
- The campfire is the first recognizable landmark and the initial shared preparation hub.
- Players can rest, cook, organize shared supplies and prepare expeditions at camp.
- The campfire provides a warm light source and a safe regrouping landmark; it does not make the entire surrounding world invulnerable or permanently safe.
- Camp upgrades can add shelter, storage, cooking and crafting facilities, lighting and visual improvements.
- Remote outposts can contain smaller campfires, markers, storage caches and basic shelter.
- The main base remains one persistent shared location per save.

## Survival systems
Each player has health, hunger, thirst, stamina and temperature/comfort state.
- Health is affected by hazards and encounters.
- Hunger and thirst decline gradually and are restored through food and clean water.
- Stamina supports demanding actions and recovers with rest.
- Temperature depends on biome, weather, clothing, shelter and nearby heat sources.
- Survival warnings appear before serious penalties. Slightly low meters never cause sudden defeat.
- Food variety, shelter and preparation provide useful benefits without requiring tedious micromanagement.
- Players can share food, water, supplies and recovery items.

## Downed state and cooperative rescue
When health reaches zero, a player enters a downed state instead of immediately respawning.
- The downed character remains visible at their location and cannot move normally.
- A teammate can approach and hold an interaction to perform a rescue.
- Rescue takes time and can be interrupted by danger or movement away from the target.
- Teammates can protect the area, distract threats or provide supplies while the rescue is underway.
- A rescued player returns with limited health and a brief recovery effect.
- If all four players become downed, the group is recovered at the main campfire with a balanced recovery penalty, such as some expedition supplies being lost or temporarily dropped. Permanent loss of the world, base or character is not part of the default rules.
- Exact timers, health values and recovery penalties are tuning values to be playtested.

## World structure — handcrafted
The world is designed by hand, not randomly assembled at runtime. Each region has authored geography, routes, landmarks, resource zones, settlements, points of interest and encounter spaces. Chunk streaming loads and unloads the authored world efficiently; it must not rearrange the geography or create a different map each save.

### Biomes
- **Greenwood:** Starting region; forests, rivers, grassland, berries, wood, stone, freshwater, wildlife and the first campfire.
- **Frostpeak:** Snowy highlands, frozen lakes, mountain routes, cold exposure, caves and rare minerals.
- **Sunken Sands:** Dunes, sandstone ruins, scarce water, heat exposure, oasis routes and buried materials.
- **Hollow Marsh:** Wetlands, deep water, fog, reeds, unusual flora, unstable paths and dangerous wildlife.
- **Forgotten Kingdom:** Ancient settlements, ruined castles, underground spaces, rare resources and major discoveries.

Each biome should have safe routes, optional risky routes, resource loops, recognizable landmarks and at least one reason to return after initial discovery.

## World time and weather
- A day/night cycle changes lighting, ambience, visibility and some wildlife behaviours.
- Weather is biome-aware: rain and wind in Greenwood, snowstorms in Frostpeak, heat and dust in Sunken Sands, dense fog and rain in Hollow Marsh.
- Weather communicates danger clearly and gives players time to prepare.
- Campfires, shelters, clothing and lighting have practical uses.
- Time and weather must be readable on the HUD without dominating the screen.

## Gathering, inventory and crafting
Resources include wood, stone, fiber, food, clean water, herbs, clay, metals and region-specific materials.
- Players have personal inventory for carried items.
- The main base has shared storage accessible to all players.
- Outposts can hold limited supplies.
- Gathering uses contextual interactions and clear progress feedback.
- Crafting is station-based: hand crafting, workbench, cooking station and forge.
- Recipes unlock through exploration, discoveries and station upgrades.
- Resource nodes have authored locations and respawn rules configured per resource type; rare materials should not be endlessly farmable.

## Building and settlement
- Exactly one main base is active per save.
- The initial campfire clearing is the natural starting location for the first base.
- Players can construct shelters, storage, workshops, cooking stations, farms, paths, fences, bridges, lights and other utility structures.
- Building placement validates terrain, collisions, spacing, biome rules and persistence.
- All players see the same construction and can contribute.
- Outposts are smaller remote support sites and do not become additional main bases.
- Main-base relocation is a later feature requiring an explicit design decision.

## Characters and cooperation
- Four original characters have distinct silhouettes, palettes and readable equipment.
- No fixed gameplay classes at launch; every player can gather, build, craft, explore and help.
- Players have individual health and survival state.
- Players can share supplies, assist with gathering/building, revive downed teammates and cooperate in encounters.
- Shared base inventory is separate from personal carried inventory.
- Ordinary exploration never requires a group vote. Major shared decisions can use a local proposal/confirmation interaction.

## Wildlife and encounters
Wildlife behaves as part of the ecosystem: animals roam, seek food or water, react to nearby players and may flee or defend themselves. Hostile encounters create pressure around dangerous locations and expeditions. Enemies should have readable silhouettes, clear telegraphs, distinct movement patterns and fair response windows. Avoid graphic injury presentation. Combat is one survival tool among several; players should be able to avoid some encounters through route choice, stealth, preparation or retreat.

## Camera and controls
- One full-screen camera only; never split the screen.
- Camera target follows the centre of the active player group with smooth interpolation.
- Zoom adjusts to keep the group visible, clamped to a minimum readable character size and maximum comfortable close-up.
- If players spread too far for the minimum zoom, keep the camera focused on the group centroid and show clear edge indicators for off-screen teammates.
- No viewport panes, split-screen separators or per-player camera groups.
- Desktop keyboard defaults: P1 WASD, P2 Arrow keys, P3 IJKL, P4 TFGH.
- Mobile: four independent corner touch controls. Joysticks remain hidden until touched and become translucent while active. Each pointer is assigned to one stable player ID until release.
- No visible character name labels during normal gameplay unless enabled in accessibility/settings.

## Visual and audio direction
Use crisp HD pixel art, consistent pixel density, deliberate silhouettes, layered foreground/background scenery and ground-anchor depth sorting. Characters must be able to pass behind tree canopies and appear in front of trunks when their world position requires it. Tall trees, buildings and large props need suitable collision zones and depth anchors. Animate player idle, walk, run, gathering, building, rescue and interaction states. Environment animation includes foliage sway, water, weather, campfire, shadows and lighting. Keep effects performant on mobile.

Audio includes wind, leaves, water, wildlife, footsteps, gathering, crafting, campfire ambience, warnings and biome-specific music. Audio cues should support situational awareness.

## Progression
1. Begin at the Greenwood campfire.
2. Establish a sustainable camp with storage, cooking and basic tools.
3. Explore Greenwood and map its landmarks.
4. Build the first outpost and unlock better equipment.
5. Prepare for Frostpeak and Sunken Sands.
6. Discover Hollow Marsh and the Forgotten Kingdom.
7. Expand the settlement network, complete major discoveries and continue in open-ended survival.

The game has no forced final ending that prevents continued sandbox survival.

## Save model
A local save stores world identity, handcrafted map version, player states, inventories, main base, outposts, placed structures, discovered landmarks, unlocked recipes, world time and persistent resource/quest state. Save data must be versioned so future updates can migrate older saves safely.

## Development milestones
1. **M1 — Stable local co-op:** four independent characters, keyboard/touch input, shared full-screen camera, collisions, campfire spawn and responsive HUD.
2. **M2 — World and character art:** four character sprite sets, animation controller, Greenwood tileset, authored map and depth/collision layers.
3. **M3 — Survival foundation:** health, hunger, thirst, stamina, temperature, day/night and weather.
4. **M4 — Cooperation:** downed state, rescue interaction, recovery rules, shared supplies and team feedback.
5. **M5 — Gathering and crafting:** resource nodes, personal inventory, shared storage, recipes and stations.
6. **M6 — Building:** campfire upgrades, main-base structures, placement validation and outposts.
7. **M7 — Wildlife and encounters:** animal behaviour, enemy behaviours, readable combat and retreat.
8. **M8 — World expansion:** Frostpeak, Sunken Sands, Hollow Marsh and Forgotten Kingdom.
9. **M9 — Production polish:** save/load, mobile performance, accessibility, sound, lighting and deployment.

## First playable acceptance criteria
- Four players spawn together around the Greenwood campfire.
- Four players can move independently using keyboard or four simultaneous mobile touch controls.
- The game always uses one shared full-screen camera; no split-screen UI or dividers.
- Camera smoothly follows and zooms to frame the group, with edge indicators when a player moves off-screen.
- Characters and tall scenery use correct depth sorting and collision so players can walk behind and in front of trees.
- The starting campfire is visually clear, animated and acts as a safe regrouping point.
- Player identities remain distinct; names are hidden during normal play.
- The build works in desktop and mobile browsers.

## Non-goals for the first playable foundation
No online multiplayer, randomly generated world geography, complex economy, final multi-biome content, large quest campaign or advanced enemy roster. Build the stable shared-world survival foundation first.
