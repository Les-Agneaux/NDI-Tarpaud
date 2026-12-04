import Phaser from "phaser";
import "./ui/styles.css";
import { buildGameConfig } from "./config/gameConfig";
import { BootScene } from "./scenes/BootScene";
import { MuseumScene } from "./scenes/MuseumScene";

declare const __APP_VERSION__: string;

const versionEl = document.getElementById("app-version");
if (versionEl) {
  versionEl.textContent = __APP_VERSION__;
}

const config = buildGameConfig([BootScene, MuseumScene]);
new Phaser.Game(config);

