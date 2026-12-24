import Phaser from "phaser";
import { GreenwoodScene } from "./scenes/GreenwoodScene";
import "./style.css";

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game-root",
  backgroundColor: "#263b2d",
  pixelArt: true,
  roundPixels: true,
  antialias: false,
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: 1280,
    height: 720
  },
  physics: {
    default: "arcade",
    arcade: { debug: false }
  },
  render: {
    pixelArt: true,
    antialias: false,
    roundPixels: true
  },
  scene: [GreenwoodScene]
});

const lobby = document.querySelector<HTMLElement>("#lobby");
const seedInput = document.querySelector<HTMLInputElement>("#world-seed");
document.querySelector<HTMLButtonElement>("#start-world")?.addEventListener("click", () => {
  const seed = (seedInput?.value.trim() || "WILDLAST").slice(0, 24);
  if (lobby) lobby.hidden = true;
  window.dispatchEvent(new CustomEvent("wildlast:start", { detail: { seed } }));
});

const helpButton = document.querySelector<HTMLButtonElement>("#help-button");
const helpPanel = document.querySelector<HTMLElement>("#help-panel");
const actionButton = document.querySelector<HTMLButtonElement>("#action-button");\nconst attackButton = document.querySelector<HTMLButtonElement>("#attack-button");
actionButton?.addEventListener("click", () => window.dispatchEvent(new Event("wildlast:interact")));\nattackButton?.addEventListener("click", () => window.dispatchEvent(new Event("wildlast:attack")));
helpButton?.addEventListener("click", () => {
  if (!helpPanel) return;
  helpPanel.hidden = !helpPanel.hidden;
});

window.addEventListener("pagehide", () => game.destroy(true));
