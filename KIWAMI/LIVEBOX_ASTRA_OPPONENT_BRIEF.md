# Astra Brief — LIVEBOX Opponent Character Replacement

Create a replacement set of **four fully modelled, game-ready 3D boxing opponents** for LIVEBOX. The current four opponent GLBs are being retired from difficulty selection. Until the new set is integrated, LIVEBOX uses one temporary opponent model for every difficulty.

## Visual target

Use the supplied LIVEBOX in-game screenshot as the visual reference for the *type* of opponent: an athletic adult male boxer with realistic proportions, a strong but natural athletic build, close-cropped hair, clean-shaven face, boxing stance, gloves, trunks and boxing boots. Do not copy a real person or add facial hair.

## Non-negotiable geometry requirements

- The entire character must be real 3D geometry: head, skull, ears, nose bridge, nose tip, nostrils, cheeks, jaw, chin, lips, eyelids, brows and ears must have actual volume and silhouette.
- No face photographs, face cards, flat planes, billboard sprites, pasted-on facial images or texture-only facial features.
- Model the torso, shoulders, chest, back, abdomen, arms, elbows, forearms, hands, thighs, knees, calves and feet as complete connected anatomy.
- Hands and gloves must be attached to the wrists and correctly aligned with the boxing guard.
- Give the boxer realistic skin material response, subtle skin roughness variation and physically based shading. Do not rely on a flat skin-colour material.
- Add proper boxing clothing: fitted trunks/shorts, waistband, cloth seams, hems, folds, wrinkles, stitching and separate fabric materials. Include boxing boots and gloves.
- No beard, moustache or stubble.

## Four-character set

Create four distinct opponents that share the same modelling quality, scale, topology standards, rig structure and visual language. Differentiate them through face shape, hair, skin tone, build details, trunks colours and identity—not by changing the art style. They correspond to Easy, Normal, Hard and Impossible.

## Rigging and animation

- Production-ready humanoid skeleton with clean deformation at shoulders, elbows, wrists, hips, knees and ankles.
- Keep consistent bone names and hierarchy across all four characters.
- Include looping Idle/Guard, breathing, weight shift and stance adjustment.
- Include Jab, Cross, Hook, Block, Left Lean, Right Lean, Duck, Hit Reaction, Recovery and Showcase Entrance.
- Ensure feet remain grounded and hands stay connected to the forearms through every clip.
- Smooth transitions between clips; no snapping, limb twisting, sliding feet or detached body parts.

## Technical delivery

- Export four optimized GLB files: boxer1.glb, boxer2.glb, boxer3.glb and boxer4.glb.
- Embed all required PBR textures and animation clips in each GLB.
- Apply transforms, use consistent real-world scale and orient each character for the existing LIVEBOX opponent camera.
- Keep mesh and texture budgets suitable for a browser game; use efficient topology and texture atlases where practical.
- Provide a preview scene/render for each character and a short manifest listing clip names, bone names, material names, polygon counts and texture sizes.
- Validate every GLB in a clean Three.js GLTFLoader test before delivery.

**Acceptance test:** from the LIVEBOX first-person camera, the opponent must read as a complete, dimensional human boxer—not a photograph or a flat textured cutout. Face and nose must visibly project in silhouette and under side lighting. Clothing must show actual volume and fabric folds. All four models must share one consistent premium-realistic 3D art direction.
