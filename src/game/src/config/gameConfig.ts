import Phaser from "phaser";

export type ExhibitWing = "past" | "future";

/** Stable identifiers for the five themed exhibition rooms (2006–2046). */
export type RoomId = "informatique" | "energie" | "vivant" | "architecture" | "pizza";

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
		title: "NUMÉRIQUE & COMMUNS",
		subtitle: "2006–2046 · De l'Open Source à la sobriété optique",
		accent: "#38bdf8",
		description: "L'évolution du logiciel libre, de la science ouverte et des datacenters frugaux.",
		spawn: { tileX: 7, tileY: 10 },
	},
	energie: {
		id: "energie",
		title: "ÉNERGIE & CLIMAT",
		subtitle: "2006–2046 · Transition solaire & micro-réseaux",
		accent: "#fbbf24",
		description: "Du basculement renouvelable aux quartiers coopératifs à énergie positive.",
		spawn: { tileX: 37, tileY: 10 },
	},
	vivant: {
		id: "vivant",
		title: "SANTÉ & VIVANT",
		subtitle: "2006–2046 · Biotechnologies & océans régénérés",
		accent: "#34d399",
		description: "Comment la recherche ouverte et le biomimétisme ont soigné corps et écosystèmes.",
		spawn: { tileX: 7, tileY: 46 },
	},
	architecture: {
		id: "architecture",
		title: "ARCHITECTURE & VILLES",
		subtitle: "2006–2046 · Du béton aux façades vivantes",
		accent: "#c084fc",
		description: "L'essor des cités-jardins bioclimatiques, du bois local et du mycélium.",
		spawn: { tileX: 22, tileY: 46 },
	},
	pizza: {
		id: "pizza",
		title: "GASTRONOMIE & PIZZAS",
		subtitle: "2006–2046 · Circuits courts & fours solaires",
		accent: "#fb923c",
		description: "De la pizza du codeur de minuit à la gastronomie locale zéro-déchet.",
		spawn: { tileX: 37, tileY: 46 },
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
	INDOOR_ROWS: 20,
	GARDEN_END_ROW: 38,
	ROWS: 54,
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
	scenes:
		| Phaser.Types.Scenes.SettingsConfig[]
		| Phaser.Scene[]
		| (typeof Phaser.Scene)[],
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

