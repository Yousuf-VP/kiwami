import Phaser from "phaser";
import { IslandTestScene } from "./scenes/IslandTestScene";
import "../src/style.css";

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game-root",
  backgroundColor: "#193d4b",
  pixelArt: true,
  roundPixels: true,
  antialias: false,
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: 960,
    height: 640
  },
  physics: { default: "arcade", arcade: { debug: false } },
  render: { pixelArt: true, antialias: false, roundPixels: true },
  scene: [IslandTestScene]
});

const lobby = document.querySelector<HTMLElement>("#lobby");
document.querySelector<HTMLButtonElement>("#start-world")?.addEventListener("click", () => {
  if (lobby) lobby.hidden = true;
  game.scene.start("IslandTest");
});
document.querySelector<HTMLButtonElement>("#help-button")?.addEventListener("click", () => {
  const panel = document.querySelector<HTMLElement>("#help-panel");
  if (panel) panel.hidden = !panel.hidden;
});
window.addEventListener("pagehide", () => game.destroy(true));
