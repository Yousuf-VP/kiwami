import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  // The extracted WILDLAST pack lives in ./assets, not ./public.
  // Copy it unchanged into dist/assets so Phaser's runtime URLs resolve in production.
  publicDir: "assets",
  server: { host: "0.0.0.0" },
  preview: { host: "0.0.0.0" }
});
