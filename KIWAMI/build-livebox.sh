#!/usr/bin/env bash
set -euo pipefail
mkdir -p livebox/src/boxer-kit livebox/public/Models
if [ -f assets/spectators.gif ]; then mkdir -p livebox/public/assets && cp assets/spectators.gif livebox/public/assets/spectators.gif; fi
unzip -o realistic-boxer-character-system.zip 'LIVEBOX/Source/*' 'LIVEBOX/Models/*' -d /tmp/livebox-boxer
cp /tmp/livebox-boxer/LIVEBOX/Source/*.ts livebox/src/boxer-kit/
cp /tmp/livebox-boxer/LIVEBOX/Models/*.glb livebox/public/Models/
unzip -o assets/realistic-hand-glove-system.zip 'src/livebox/arms/*' -d livebox
cd livebox
npm run build
# Keep the user-provided panoramic crowd GIF in the Vite output even when
# the single-file plugin changes how public assets are emitted.
if [ -f public/assets/spectators.gif ]; then
  mkdir -p dist/assets
  cp public/assets/spectators.gif dist/assets/spectators.gif
fi
cp dist/index.template.html index.html
if [ -f dist/assets/spectators.gif ]; then mkdir -p assets && cp dist/assets/spectators.gif assets/spectators.gif; fi
if [ -d dist/Models ]; then mkdir -p Models && cp -R dist/Models/. Models/; fi
