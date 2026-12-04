import Phaser from "phaser";

export type ExhibitWing = "past" | "future";

/** Stable identifiers for the three independently loaded exhibition rooms. */
export type RoomId = "informatique" | "inventions" | "pizza";

export interface MuseumRoomDefinition {
  id: RoomId;
  title: string;
  subtitle: string;
  accent: string;
  description: string;
  /** Player spawn point, expressed in 16px tiles. */
  spawn: { tileX: number; tileY: number };
}

/** Room metadata is kept separate from Phaser scenes so the roulette and room scenes share one source of truth. */
export const MUSEUM_ROOMS: Record<RoomId, MuseumRoomDefinition> = {
  informatique: {
    id: "informatique",
    title: "PROGRÈS INFORMATIQUES",
    subtitle: "2006–2046 · Du numérique au Solarpunk",
    accent: "#70b7d8",
    description: "Des premières révolutions numériques à un futur où la technologie soutient le vivant.",
    spawn: { tileX: 3, tileY: 10 },
  },
  inventions: {
    id: "inventions",
    title: "INVENTIONS LOUFOQUES",
    subtitle: "Le génie humain… parfois discutable",
    accent: "#c69be8",
    description: "Les inventions dont personne n'avait besoin, mais que quelqu'un a quand même fabriquées.",
    spawn: { tileX: 3, tileY: 10 },
  },
  pizza: {
    id: "pizza",
    title: "MUSÉE DE LA PIZZA",
    subtitle: "Science, tradition et débats culinaires",
    accent: "#e9ad55",
    description: "Une exploration sérieuse d'un sujet qui mérite beaucoup trop de sérieux : la pizza.",
    spawn: { tileX: 3, tileY: 10 },
  },
};

export interface Exhibit {
  id: string;
  roomId: RoomId;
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
