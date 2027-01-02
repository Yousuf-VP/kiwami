#!/usr/bin/env bash
set -euo pipefail
KIWAMI_ROOT="$PWD"
mkdir -p livebox/src/boxer-kit livebox/public/Models livebox/public/assets
if [ -f assets/kiwami-logo.png ]; then cp assets/kiwami-logo.png livebox/public/assets/kiwami-logo.png; else echo "Missing KIWAMI studio logo: assets/kiwami-logo.png" >&2; exit 1; fi
if [ -f assets/backdrop.jpg ]; then cp assets/backdrop.jpg livebox/public/assets/backdrop.jpg; else echo "Missing selector backdrop: assets/backdrop.jpg" >&2; exit 1; fi
if [ -f assets/liveboxin.jpg ]; then cp assets/liveboxin.jpg livebox/public/assets/liveboxin.jpg; else echo "Missing LIVEBOX sign-in background: assets/liveboxin.jpg" >&2; exit 1; fi
if [ -f assets/spectators.gif ]; then mkdir -p livebox/public/assets && cp assets/spectators.gif livebox/public/assets/spectators.gif; fi
unzip -o realistic-boxer-character-system.zip 'LIVEBOX/Source/*' 'LIVEBOX/Models/*' -d /tmp/livebox-boxer
# Keep committed boxer-kit sources authoritative; only fill files that are not already present.
for source in /tmp/livebox-boxer/LIVEBOX/Source/*.ts; do
  target="livebox/src/boxer-kit/$(basename "$source")"
  if [ ! -f "$target" ]; then cp "$source" "$target"; fi
done
cp /tmp/livebox-boxer/LIVEBOX/Models/*.glb livebox/public/Models/
# Install the authored first-person player arms and embedded PBR materials/animations.
if [ -f assets/player-arms.glb ]; then
  cp assets/player-arms.glb livebox/public/Models/player-arms.glb
else
  echo "Missing player arm model: assets/player-arms.glb" >&2
  exit 1
fi
# Install the four difficulty-specific opponent models uploaded to KIWAMI/assets.
for i in 1 2 3 4; do
  if [ -f "assets/boxer${i}.glb" ]; then
    cp "assets/boxer${i}.glb" "livebox/public/Models/boxer${i}.glb"
  else
    echo "Missing opponent model: assets/boxer${i}.glb" >&2
    exit 1
  fi
done
unzip -o assets/realistic-hand-glove-system.zip 'src/livebox/arms/*' -d livebox
# Extract the eight authored cosmetic glove GLBs and preview thumbnails.
rm -rf /tmp/livebox-glove-pack
mkdir -p /tmp/livebox-glove-pack livebox/public/Gloves livebox/public/GloveThumbnails
unzip -o assets/3d-boxing-glove-generation.zip 'public/GLB/*' 'public/THUMBNAILS/*' -d /tmp/livebox-glove-pack
cp /tmp/livebox-glove-pack/public/GLB/*.glb livebox/public/Gloves/
cp /tmp/livebox-glove-pack/public/THUMBNAILS/*.png livebox/public/GloveThumbnails/
echo "[LIVEBOX] Cosmetic glove models extracted: 8"
echo "[LIVEBOX] Glove preview thumbnails extracted: 8"
cd livebox
npm run build
# Keep the user-provided panoramic crowd GIF in the Vite output even when
# the single-file plugin changes how public assets are emitted.
if [ -f public/assets/spectators.gif ]; then
  mkdir -p dist/assets
  cp public/assets/spectators.gif dist/assets/spectators.gif
fi
if [ -f public/assets/backdrop.jpg ]; then
  mkdir -p dist/assets
  cp public/assets/backdrop.jpg dist/assets/backdrop.jpg
fi
cp dist/index.template.html index.html
if [ -f dist/assets/spectators.gif ]; then mkdir -p assets && cp dist/assets/spectators.gif assets/spectators.gif; fi
# Render publishes ./livebox as the site root, so copy the selector backdrop
# from Vite output into the root-level assets directory used by /assets/... .
if [ -f dist/assets/backdrop.jpg ]; then mkdir -p assets && cp dist/assets/backdrop.jpg assets/backdrop.jpg; fi
if [ -f public/assets/kiwami-logo.png ]; then mkdir -p assets && cp public/assets/kiwami-logo.png assets/kiwami-logo.png; fi
if [ -f dist/assets/liveboxin.jpg ]; then mkdir -p assets && cp dist/assets/liveboxin.jpg assets/liveboxin.jpg; fi
if [ -d dist/Models ]; then mkdir -p Models && cp -R dist/Models/. Models/; fi
if [ -d dist/Gloves ]; then mkdir -p Gloves && cp -R dist/Gloves/. Gloves/; fi
if [ -d dist/GloveThumbnails ]; then mkdir -p GloveThumbnails && cp -R dist/GloveThumbnails/. GloveThumbnails/; fi

# Build the WILDLAST game from its actual source project and publish it inside KIWAMI.
# The source app and supplied asset pack live together on the wildlast branch.
curl -fL --retry 3 "https://codeload.github.com/Yousuf-VP/kiwami/zip/refs/heads/wildlast" -o /tmp/kiwami-wildlast.zip
rm -rf /tmp/kiwami-wildlast
mkdir -p /tmp/kiwami-wildlast
unzip -q /tmp/kiwami-wildlast.zip -d /tmp/kiwami-wildlast
WILDLAST_SOURCE="/tmp/kiwami-wildlast/kiwami-wildlast/KIWAMI/wildlast"
test -f "$WILDLAST_SOURCE/package.json"
cd "$WILDLAST_SOURCE"
npm install --no-audit --no-fund
npm run build -- --base=./
rm -rf "$KIWAMI_ROOT/wildlast"
mkdir -p "$KIWAMI_ROOT/wildlast"
cp -R dist/. "$KIWAMI_ROOT/wildlast/"
echo "[WILDLAST] Actual game source built with Vite."
echo "[WILDLAST] Published as a first-party KIWAMI game at /wildlast/."

# Publish the restored, known-stable HAND NINJA baseline alongside LIVEBOX.
# Keep the optional GLB archive out of the served build until each model is
# integrated and verified independently. Copy every runtime dependency used
# by the baseline page into the published site's root-level asset paths.
mkdir -p "$KIWAMI_ROOT/livebox/hand-ninja" "$KIWAMI_ROOT/livebox/shared" "$KIWAMI_ROOT/livebox/assets"
mkdir -p "$KIWAMI_ROOT/livebox/shoot-streak"
cp "$KIWAMI_ROOT/shoot-streak/supabase-config.js" "$KIWAMI_ROOT/livebox/shoot-streak/supabase-config.js"
cp -R "$KIWAMI_ROOT/hand-ninja/." "$KIWAMI_ROOT/livebox/hand-ninja/"
cp -R "$KIWAMI_ROOT/shared/." "$KIWAMI_ROOT/livebox/shared/"

# Publish the user's photorealistic fruit GLB pack with a runtime manifest.
FRUIT_MODEL_DIR="$KIWAMI_ROOT/livebox/hand-ninja/models"
FRUIT_PACK_TMP="/tmp/kiwami-hand-ninja-fruit-pack"
rm -rf "$FRUIT_PACK_TMP" "$FRUIT_MODEL_DIR"
mkdir -p "$FRUIT_PACK_TMP" "$FRUIT_MODEL_DIR"
unzip -q "$KIWAMI_ROOT/assets/photorealistic-fruit-asset-pack.zip" -d "$FRUIT_PACK_TMP"
find "$FRUIT_PACK_TMP" -type f -iname '*.glb' -print0 | while IFS= read -r -d '' model; do
  cp "$model" "$FRUIT_MODEL_DIR/$(basename "$model")"
done
node -e 'const fs=require("fs"),p=process.argv[1],files=fs.readdirSync(p).filter(f=>f.toLowerCase().endsWith(".glb")).sort();if(!files.length)throw new Error("No GLB files found in photorealistic fruit archive");fs.writeFileSync(p+"/manifest.json",JSON.stringify(files));console.log("[HAND NINJA] Published "+files.length+" GLB assets:",files.join(", "));' "$FRUIT_MODEL_DIR"

test -f "$KIWAMI_ROOT/assets/kiwami-logo.png"
test -f "$KIWAMI_ROOT/assets/handninja.mp3"
cp "$KIWAMI_ROOT/assets/kiwami-logo.png" "$KIWAMI_ROOT/livebox/assets/kiwami-logo.png"
cp "$KIWAMI_ROOT/assets/handninja.mp3" "$KIWAMI_ROOT/livebox/assets/handninja.mp3"
echo "[HAND NINJA] Original dojo and supplied fruit GLBs published at /hand-ninja/."
