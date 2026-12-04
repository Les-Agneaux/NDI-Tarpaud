import Phaser from "phaser";
import "./ui/styles.css";
import { buildGameConfig } from "./config/gameConfig";
import { BootScene } from "./scenes/BootScene";
import { MuseumScene } from "./scenes/MuseumScene";

const config = buildGameConfig([BootScene, MuseumScene]);
new Phaser.Game(config);

