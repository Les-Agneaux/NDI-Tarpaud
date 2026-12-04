import Phaser from "phaser";

export type ExhibitWing = "past" | "future";

export interface Exhibit {
  id: string;
  wing: ExhibitWing;
  year: number;
  title: string;
  tileX: number;
  tileY: number;
  spriteKey: string;
  summary: string;
  curatorNote: string;
  restorePrompt?: string;
  choices?: string[];
  correctIndex?: number;
  hint?: string;
}

export const MAP_CONFIG = {
  TILE_SIZE: 16,
  COLS: 45,
  ROWS: 20,
  CAMERA_ZOOM: 3,
  PLAYER_SPEED: 88,
  INTERACT_RADIUS: 28,
  WEST_END_X: 14,
  CENTER_START_X: 15,
  CENTER_END_X: 29,
  EAST_START_X: 30,
} as const;

export const PALETTE = {
  woodWarm: "#8c5a3c",
  woodDark: "#6a4129",
  wallCream: "#f4ead5",
  carpetBurgundy: "#8e2a3b",
  carpetGold: "#e9c46a",
  waterTurquoise: "#4ecdc4",
  foliageDeep: "#2d6a4f",
  foliageMid: "#52b788",
  foliageLight: "#95d5b2",
  solarGold: "#ffd166",
} as const;

/** Builds the Phaser 3 configuration matching strict pixel-art rendering specs. */
export function buildGameConfig(
  scenes: Phaser.Types.Scenes.SettingsConfig[] | Phaser.Scene[] | typeof Phaser.Scene[]
): Phaser.Types.Core.GameConfig {
  return {
    type: Phaser.AUTO,
    parent: "game-container",
    width: window.innerWidth,
    height: window.innerHeight,
    backgroundColor: "#1a1412",
    pixelArt: true,
    antialias: false,
    roundPixels: true,
    render: {
      pixelArt: true,
      antialias: false,
      roundPixels: true,
    },
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    physics: {
      default: "arcade",
      arcade: {
        gravity: { x: 0, y: 0 },
        debug: false,
      },
    },
    scene: scenes,
  };
}
