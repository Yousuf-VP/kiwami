# LIVEBOX — Generated Boxer Model Analysis

**Source:** `KIWAMI/assets/boxer1.glb` through `boxer4.glb`  
**Runtime copies:** `KIWAMI/livebox/public/Models/boxer1.glb` through `boxer4.glb`  
**Integration commit:** `de7c2ebaecac4257457de6a57caea8eabd93701a`

## Roster

| File | Character | Difficulty |
|---|---|---|
| `boxer1.glb` | Adrian Cross | Easy |
| `boxer2.glb` | Marcus Vale | Normal |
| `boxer3.glb` | Luca Reyes | Hard |
| `boxer4.glb` | Victor Kane | Impossible |

## Asset and rig findings

- Binary glTF 2.0 assets; each model contains one skinned mesh/skeleton.
- 163 joints per character, with a shared canonical naming scheme.
- Units are metres; +Y is up; the ground plane is Y=0; the scene origin is between the boots.
- Five vertex-coloured PBR materials; no external texture images or buffers are required.
- No Draco compression or external buffer dependency is specified.
- The model files include their animation clips, so separate animation files are not required.

## Animation inventory

The rig notes document 21 clips per model:

`Idle`, `Guard`, `Jab`, `Cross`, `Left Hook`, `Right Hook`, `Left Uppercut`, `Right Uppercut`, `Block`, `Left block`, `Right block`, `Left lean`, `Right lean`, `Duck`, `Recovery`, `Breathing`, `Weight shift`, `Stance adjustment`, `Hit reaction`, `Return to idle`, and `Showcase entrance`.

The LIVEBOX animation adapter maps its punch, defence, lean, duck, and movement requests to the available named clips. One-shot actions use `LoopOnce`; idle/guard loops use `LoopRepeat`; transitions crossfade over approximately 0.16 seconds.

## Skeleton compatibility

The generated rig uses names such as `root`, `spine01`, `head`, and `wrist_L/R`. The LIVEBOX rig adapter provides legacy logical-name aliases:

- `Hips` → `root`
- `Chest` → `spine01`
- `Head` → `head`
- `Hand_L` / `Hand_R` → `wrist_L` / `wrist_R`

This lets the shared opponent and glove-point code address both the older slim boxer and the generated models.

## Deployment verification

- All four runtime GLBs were checked in GitHub and their blob hashes match the uploaded source assets.
- The LIVEBOX production build commit is `de7c2ebaecac4257457de6a57caea8eabd93701a`.
- Render deployment for that commit is marked **live**.
- The original `boxer-red.glb` remains the default opponent; the four generated characters remain selectable in Developer settings.

## Remaining visual QA

A successful build and a live deployment verify delivery, not the quality of every animation in the running scene. Still perform an in-game visual pass for scale/floor contact, animation crossfades, punch/defence timing, and any mesh deformation or clipping. The source rig notes explicitly state that visual sign-off against the legacy game was not supplied.

## Visual companion

See [boxer-roster.svg](./boxer-roster.svg). It is a schematic roster graphic, not a screenshot/render of the GLB geometry.
