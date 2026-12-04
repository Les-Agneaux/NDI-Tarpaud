import Phaser from "phaser";
import { MAP_CONFIG, type Exhibit, type RoomId } from "../config/gameConfig";
import exhibitsRaw from "../data/exhibits.json";
import { ModalManager } from "../ui/ModalManager";
import { getTextureDataUrl, TRIXEL_TILE_PALETTES } from "../utils/pixelSprites";
import {
	loadProgress,
	markConsulted,
	markRestored,
	resetProgression,
	setEasyReading,
	setSeenIntro,
	setTrixelMode,
	type MuseumProgressState,
} from "../utils/storage";

interface FloorTileEntry {
	sprite: Phaser.GameObjects.Image;
	baseKey: string;
	isWater: boolean;
	col: number;
	row: number;
}

interface ExhibitDisplay {
	exhibit: Exhibit;
	pedestal: Phaser.Physics.Arcade.Image;
	artwork: Phaser.GameObjects.Image;
	badge: Phaser.GameObjects.Image;
	yearTag: Phaser.GameObjects.Text;
	baseArtY: number;
	phaseOffset: number;
}

interface MuseumRoomPortal {
  id: RoomId;
  label: string;
  doorX: number;
  doorY: number;
  destX: number;
  destY: number;
  color: number;
}

type InteractableTarget =
  | { kind: "exhibit"; display: ExhibitDisplay; x: number; y: number }
  | { kind: "archibald"; x: number; y: number }
  | { kind: "board"; x: number; y: number }
  | { kind: "roulette"; x: number; y: number }
  | { kind: "portal"; portal: MuseumRoomPortal; x: number; y: number }
  | { kind: "return"; x: number; y: number }
  | { kind: "outside"; x: number; y: number }
  | { kind: "inside"; x: number; y: number };

const EXHIBITS: Exhibit[] = exhibitsRaw as Exhibit[];

/** Main interactive 45x20 tilemap museum scene with Animal Crossing + Solarpunk progression. */
export class MuseumScene extends Phaser.Scene {
  private progressState: MuseumProgressState = loadProgress();
  private modalManager!: ModalManager;

  private player!: Phaser.Physics.Arcade.Sprite;
  private archibald!: Phaser.Physics.Arcade.Sprite;
  private progressBoard!: Phaser.Physics.Arcade.Image;
  private boardGems: Phaser.GameObjects.Rectangle[] = [];
  private wheelContainer!: Phaser.GameObjects.Container;
  private wheelValueLabel!: Phaser.GameObjects.Text;
  private wheelSpinning = false;
  private transitioning = false;
  private currentRoom: "hall" | RoomId | "outside" = "hall";
  private readonly outsideDoor = { x: 22 * 16 + 8, y: 18 * 16 + 4 };
  private readonly insideDoor = { x: 22 * 16 + 8, y: 21 * 16 + 8 };
  private readonly roomPortals: MuseumRoomPortal[] = [
    { id: "vivant", label: "VIVANT", doorX: 17 * 16 + 8, doorY: 13 * 16 + 8, destX: 7 * 16 + 8, destY: 46 * 16 + 8, color: 0x34d399 },
    { id: "architecture", label: "ARCHI", doorX: 22 * 16 + 8, doorY: 13 * 16 + 8, destX: 22 * 16 + 8, destY: 46 * 16 + 8, color: 0xc084fc },
    { id: "pizza", label: "PIZZAS", doorX: 27 * 16 + 8, doorY: 13 * 16 + 8, destX: 37 * 16 + 8, destY: 46 * 16 + 8, color: 0xfb923c },
  ];
  private readonly rouletteRooms: MuseumRoomPortal[] = [
    { id: "informatique", label: "NUMÉRIQUE", doorX: 0, doorY: 0, destX: 7 * 16 + 8, destY: 10 * 16 + 8, color: 0x38bdf8 },
    { id: "energie", label: "ÉNERGIE", doorX: 0, doorY: 0, destX: 37 * 16 + 8, destY: 10 * 16 + 8, color: 0xfbbf24 },
    { id: "vivant", label: "VIVANT", doorX: 0, doorY: 0, destX: 7 * 16 + 8, destY: 46 * 16 + 8, color: 0x34d399 },
    { id: "architecture", label: "ARCHI", doorX: 0, doorY: 0, destX: 22 * 16 + 8, destY: 46 * 16 + 8, color: 0xc084fc },
    { id: "pizza", label: "PIZZAS", doorX: 0, doorY: 0, destX: 37 * 16 + 8, destY: 46 * 16 + 8, color: 0xfb923c },
  ];

  private colliders!: Phaser.Physics.Arcade.StaticGroup;
  private floorTiles: FloorTileEntry[] = [];
  private trixelFloorGraphics?: Phaser.GameObjects.Graphics;
  private trixelWaterGraphics?: Phaser.GameObjects.Graphics;
  private exhibitDisplays: ExhibitDisplay[] = [];

  private promptBubble!: Phaser.GameObjects.Image;
  private currentTarget: InteractableTarget | null = null;
  private facing: "down" | "up" | "left" | "right" = "up";

  private eastMistOverlay!: Phaser.GameObjects.Rectangle;
  private eastSunOverlay!: Phaser.GameObjects.Rectangle;
  private sunBeamRects: Phaser.GameObjects.Rectangle[] = [];
  private pollenEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private waterFrame = 0;
  private waterTimer = 0;

  private keys!: {
    up: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
    w: Phaser.Input.Keyboard.Key;
    z: Phaser.Input.Keyboard.Key;
    s: Phaser.Input.Keyboard.Key;
    a: Phaser.Input.Keyboard.Key;
    q: Phaser.Input.Keyboard.Key;
    d: Phaser.Input.Keyboard.Key;
    e: Phaser.Input.Keyboard.Key;
    space: Phaser.Input.Keyboard.Key;
    enter: Phaser.Input.Keyboard.Key;
  };

  private touchVector = { x: 0, y: 0 };
  private modalOpen = false;

  constructor() {
    super({ key: "MuseumScene" });
  }

  public create(): void {
    this.progressState = loadProgress();
    const worldW = MAP_CONFIG.COLS * MAP_CONFIG.TILE_SIZE;
    const worldH = MAP_CONFIG.ROWS * MAP_CONFIG.TILE_SIZE;

    this.physics.world.setBounds(0, 0, worldW, worldH);
    this.colliders = this.physics.add.staticGroup();

    this.buildTilemap();
    this.buildPropsAndNpc();
    this.buildRoomPortals();
    this.buildExhibits();
    this.buildAtmosphereOverlays();
    this.buildPlayer();
    this.setupCamera(worldW, worldH);
    this.setupControls();
    this.setupModalManager();
    this.refreshExhibitVisuals();
    this.updateEastWingAtmosphere(true);
    this.applyTrixelModeToTiles();

    if (!this.progressState.seenIntro) {
      this.time.delayedCall(250, () => {
        this.modalManager.showIntro(true);
      });
    }
  }

  private addCrispLabel(
    x: number,
    y: number,
    text: string,
    color = "#f4ead5",
    bg = "#1e293b",
    fontSize = "8px"
  ): Phaser.GameObjects.Text {
    return this.add
      .text(x, y, text, {
        fontFamily: '"Atkinson Hyperlegible", "VT323", sans-serif',
        fontSize,
        fontStyle: "bold",
        color,
        backgroundColor: bg,
        padding: { x: 4, y: 2 },
        resolution: 4,
      })
      .setOrigin(0.5);
  }

  private resolveTileKey(baseKey: string): string {
    if (!this.progressState.trixelMode) return baseKey;
    const trixelKey = `${baseKey}_trixel`;
    return this.textures.exists(trixelKey) ? trixelKey : baseKey;
  }

  private addFloorTile(col: number, row: number, baseKey: string, isWater = false): void {
    const T = MAP_CONFIG.TILE_SIZE;
    const img = this.add.image(col * T + T / 2, row * T + T / 2, this.resolveTileKey(baseKey));
    img.setDisplaySize(T, T);
    img.setDepth(0);
    this.floorTiles.push({ sprite: img, baseKey, isWater, col, row });
  }

  private addColliderTile(col: number, row: number, key: string, depth = 2): Phaser.Physics.Arcade.Image {
    const T = MAP_CONFIG.TILE_SIZE;
    const tile = this.colliders.create(col * T + T / 2, row * T + T / 2, key) as Phaser.Physics.Arcade.Image;
    tile.setDepth(depth);
    tile.refreshBody();
    return tile;
  }

  private buildTilemap(): void {
    const { COLS, INDOOR_ROWS, ROWS } = MAP_CONFIG;

    for (let row = 0; row < INDOOR_ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const isNorthFrame = row <= 1;
        const isNorthWall = row === 2;
        const isSouthWall = row === INDOOR_ROWS - 1;
        const isOuterSide = col === 0 || col === COLS - 1;
        const isWestArchWall = col === MAP_CONFIG.WEST_END_X && (row < 8 || row > 12);
        const isEastArchWall = col === MAP_CONFIG.EAST_START_X && (row < 8 || row > 12);

        // North ceiling & outer border
        if (isNorthFrame || isSouthWall || isOuterSide) {
          this.addFloorTile(col, row, this.pickWingFloor(col, row));
          const wallKey =
            col < MAP_CONFIG.CENTER_START_X
              ? "tile_wall_past"
              : col <= MAP_CONFIG.CENTER_END_X
                ? "tile_wall_hall"
                : "tile_wall_future";
          if (isNorthFrame) {
            const cap = this.add.rectangle(
              col * 16 + 8,
              row * 16 + 8,
              16,
              16,
              col >= MAP_CONFIG.EAST_START_X ? 0x26463b : 0x2c1d15
            );
            cap.setDepth(2);
            if (row === 1) {
              const blocker = this.colliders.create(col * 16 + 8, row * 16 + 8, wallKey) as Phaser.Physics.Arcade.Image;
              blocker.setVisible(false);
              blocker.refreshBody();
            }
          } else {
            this.addColliderTile(col, row, wallKey, isSouthWall ? 19 * 16 : 2);
          }
          continue;
        }

        // North gallery wall (row 2)
        if (isNorthWall) {
          if (col < MAP_CONFIG.CENTER_START_X) {
            this.addColliderTile(col, row, "tile_wall_cyber", 2);
          } else if (col <= MAP_CONFIG.CENTER_END_X) {
            const key = col === 18 || col === 26 ? "tile_wall_hall_vitrine" : "tile_wall_hall";
            this.addColliderTile(col, row, key, 2);
          } else {
            const key = col % 2 === 0 ? "tile_wall_future_vine" : "tile_wall_future";
            this.addColliderTile(col, row, key, 2);
          }
          continue;
        }

        // Archway pillars separating rooms
        if (isWestArchWall) {
          this.addFloorTile(col, row, "tile_wood_hall");
          this.addColliderTile(col, row, "tile_arch_pillar", row * 16);
          continue;
        }
        if (isEastArchWall) {
          this.addFloorTile(col, row, "tile_solarpunk_floor");
          this.addColliderTile(col, row, "tile_arch_vine", row * 16);
          continue;
        }

        // Decorative turquoise water canals in East Wing (non-blocking for exhibits)
        const isNorthPool =
          row === 4 && ((col >= 32 && col <= 33) || (col >= 41 && col <= 42));
        const isSouthCanal = row === 17 && col >= 32 && col <= 42;
        if (isNorthPool || isSouthCanal) {
          this.addFloorTile(col, row, "tile_water_0", true);
          const waterBody = this.colliders.create(col * 16 + 8, row * 16 + 8, "tile_water_0") as Phaser.Physics.Arcade.Image;
          waterBody.setVisible(false);
          waterBody.refreshBody();
          continue;
        }

        // Welcome mat near south entrance
        if (row === INDOOR_ROWS - 2 && col >= 21 && col <= 23) {
          this.addFloorTile(col, row, "tile_rug_entry");
          continue;
        }

        this.addFloorTile(col, row, this.pickWingFloor(col, row));
      }
    }

    // --- Outdoor Solarpunk Museum Facade & Luxurious Gardens (rows 20..GARDEN_END_ROW-1) ---
    for (let row: number = INDOOR_ROWS; row < MAP_CONFIG.GARDEN_END_ROW; row++) {
      for (let col: number = 0; col < COLS; col++) {
        const isFacadeRow = row === INDOOR_ROWS;
        const isGardenSouthBorder = row === MAP_CONFIG.GARDEN_END_ROW - 1;
        const isGardenSideBorder = col === 0 || col === COLS - 1;

        if (isFacadeRow) {
          this.addFloorTile(col, row, "tile_garden_path");
          const isGlassWindow = (col >= 4 && col <= 12) || (col >= 18 && col <= 26) || (col >= 32 && col <= 40);
          const facadeKey = isGlassWindow ? "tile_greenhouse_glass" : "tile_museum_facade";
          this.addColliderTile(col, row, facadeKey, row * 16);
          continue;
        }

        if (isGardenSouthBorder || isGardenSideBorder) {
          this.addFloorTile(col, row, "tile_grass_lush");
          this.addColliderTile(col, row, "tile_hedge_lush", row * 16);
          continue;
        }

        // Reflecting ponds in west & east garden corners
        const isWestPond = row >= 24 && row <= 26 && col >= 4 && col <= 8;
        const isEastPond = row >= 24 && row <= 26 && col >= 36 && col <= 40;
        if (isWestPond || isEastPond) {
          this.addFloorTile(col, row, "tile_water_0", true);
          const pondBody = this.colliders.create(col * 16 + 8, row * 16 + 8, "tile_water_0") as Phaser.Physics.Arcade.Image;
          pondBody.setVisible(false);
          pondBody.refreshBody();
          continue;
        }

        // Solar panel orchards (west & east sunlit arrays)
        const isWestSolar = (row === 31 || row === 33) && col >= 5 && col <= 11 && col % 2 === 1;
        const isEastSolar = (row === 31 || row === 33) && col >= 33 && col <= 39 && col % 2 === 1;
        if (isWestSolar || isEastSolar) {
          this.addFloorTile(col, row, "tile_grass_lush");
          this.addColliderTile(col, row, "tile_solar_panel", row * 16);
          continue;
        }

        // Central plaza & main sandstone promenades
        const isMainVerticalPath = col >= 21 && col <= 23 && row >= 21 && row <= 34;
        const isPlaza = col >= 18 && col <= 26 && row >= 26 && row <= 30;
        const isCrossPromenade = row >= 27 && row <= 29 && col >= 10 && col <= 34;
        if (isMainVerticalPath || isPlaza || isCrossPromenade) {
          this.addFloorTile(col, row, "tile_garden_path");
          continue;
        }

        // Sculpted hedge borders around flower beds
        const isHedgeAccent =
          ((row === 22 || row === 34) && (col === 15 || col === 29)) ||
          ((row === 25 || row === 31) && (col === 16 || col === 28));
        if (isHedgeAccent) {
          this.addFloorTile(col, row, "tile_grass_lush");
          this.addColliderTile(col, row, "tile_hedge_lush", row * 16);
          continue;
        }

        // Luxurious flower beds
        const isFlowerPatch1 =
          (row >= 23 && row <= 25 && ((col >= 16 && col <= 18) || (col >= 26 && col <= 28))) ||
          (row >= 31 && row <= 33 && col >= 16 && col <= 19);
        const isFlowerPatch2 =
          (row >= 31 && row <= 33 && col >= 25 && col <= 28) ||
          (row === 22 && ((col >= 6 && col <= 10) || (col >= 34 && col <= 38)));

        if (isFlowerPatch1) {
          this.addFloorTile(col, row, "tile_flower_bed_1");
          continue;
        }
        if (isFlowerPatch2) {
          this.addFloorTile(col, row, "tile_flower_bed_2");
          continue;
        }

        const useClover = (col * 7 + row * 13) % 5 === 0;
        this.addFloorTile(col, row, useClover ? "tile_grass_clover" : "tile_grass_lush");
      }
    }

    // --- 3 Dedicated Themed Galleries (rows 38..53): Vivant, Architecture, Pizzas ---
    for (let row: number = MAP_CONFIG.GARDEN_END_ROW; row < ROWS; row++) {
      for (let col: number = 0; col < COLS; col++) {
        const isTopWall = row === MAP_CONFIG.GARDEN_END_ROW;
        const isBottomWall = row === ROWS - 1;
        const isSideDivider =
          col === 0 ||
          col === COLS - 1 ||
          col === MAP_CONFIG.WEST_END_X ||
          col === MAP_CONFIG.EAST_START_X;

        const floorKey =
          col < MAP_CONFIG.CENTER_START_X
            ? "tile_floor_bio"
            : col <= MAP_CONFIG.CENTER_END_X
              ? "tile_floor_archi"
              : "tile_floor_bistro";
        const wallKey =
          col < MAP_CONFIG.CENTER_START_X
            ? "tile_wall_bio"
            : col <= MAP_CONFIG.CENTER_END_X
              ? "tile_wall_archi"
              : "tile_wall_bistro";

        if (isTopWall || isBottomWall || isSideDivider) {
          this.addFloorTile(col, row, floorKey);
          this.addColliderTile(col, row, wallKey, isBottomWall ? row * 16 : 2);
          continue;
        }

        // Botanical reflecting pool in Vivant room
        if (col >= 6 && col <= 8 && row === 45) {
          this.addFloorTile(col, row, "tile_water_0", true);
          const pond = this.colliders.create(col * 16 + 8, row * 16 + 8, "tile_water_0") as Phaser.Physics.Arcade.Image;
          pond.setVisible(false);
          pond.refreshBody();
          continue;
        }

        this.addFloorTile(col, row, floorKey);
      }
    }

    // Crisp room header tags
    this.addCrispLabel(7.5 * 16, 3.2 * 16, "NUMÉRIQUE (2006–2046)", "#bae6fd", "#0f172a").setDepth(5);
    this.addCrispLabel(22.5 * 16, 3.2 * 16, "HALL D'ACCUEIL", "#f4ead5", "#2b1d16").setDepth(5);
    this.addCrispLabel(37 * 16, 3.2 * 16, "ÉNERGIE & CLIMAT (2006–2046)", "#ffd166", "#1b4332").setDepth(5);
    this.addCrispLabel(7.5 * 16, 39.2 * 16, "SANTÉ & VIVANT (2006–2046)", "#d1fae5", "#1b4332").setDepth(5);
    this.addCrispLabel(22.5 * 16, 39.2 * 16, "ARCHITECTURE (2006–2046)", "#f3e8ff", "#4c1d95").setDepth(5);
    this.addCrispLabel(37.5 * 16, 39.2 * 16, "GASTRONOMIE & PIZZAS (2006–2046)", "#ffedd5", "#7c2d12").setDepth(5);
  }

  private pickWingFloor(col: number, row: number): string {
    // Center corridor burgundy carpet connecting West <-> Hall <-> East
    if (row >= 9 && row <= 11 && col >= 12 && col <= 32) {
      return row === 9 || row === 11 ? "tile_carpet_gold" : "tile_carpet";
    }

    if (col < MAP_CONFIG.WEST_END_X) {
      if (col === 1 || row === 3 || row === MAP_CONFIG.INDOOR_ROWS - 2) {
        return "tile_stone_past";
      }
      return "tile_floor_cyber";
    }

    if (col <= MAP_CONFIG.CENTER_END_X) {
      if (col >= 19 && col <= 25 && row >= 6 && row <= 15) {
        return col === 19 || col === 25 || row === 6 || row === 15 ? "tile_carpet_gold" : "tile_carpet";
      }
      return "tile_wood_hall";
    }

    return "tile_solarpunk_floor";
  }

  private buildPropsAndNpc(): void {
    const T = MAP_CONFIG.TILE_SIZE;

    // Potted plants across all three wings
    const plantCoords: Array<[number, number]> = [
      [2, 4],
      [12, 4],
      [2, 17],
      [12, 17],
      [16, 4],
      [28, 4],
      [16, 17],
      [28, 17],
      [31, 4],
      [43, 4],
      [31, 17],
      [43, 17],
    ];
    for (const [col, row] of plantCoords) {
      const plant = this.colliders.create(col * T + 8, row * T + 6, "prop_plant") as Phaser.Physics.Arcade.Image;
      plant.setSize(12, 10).setOffset(2, 8);
      plant.setDepth(row * T + 8);
      plant.refreshBody();
    }

    // Cozy museum benches (indoor + outdoor gardens)
    const benchCoords: Array<[number, number]> = [
      [7.5, 16],
      [18.5, 15.5],
      [26.5, 15.5],
      [19.5, 25.5],
      [25.5, 25.5],
      [19.5, 31.5],
      [25.5, 31.5],
    ];
    for (const [col, row] of benchCoords) {
      const bench = this.colliders.create(col * T, row * T, "prop_bench") as Phaser.Physics.Arcade.Image;
      bench.setSize(28, 10).setOffset(2, 4);
      bench.setDepth(row * T);
      bench.refreshBody();
    }

    // Outdoor Solarpunk Garden Props
    const fountain = this.colliders.create(22 * T + 8, 28 * T + 8, "prop_fountain") as Phaser.Physics.Arcade.Image;
    fountain.setSize(26, 18).setOffset(3, 10);
    fountain.setDepth(28 * T + 8);
    fountain.refreshBody();

    const solarTrees: Array<[number, number]> = [
      [3, 22], [13, 23], [31, 23], [41, 22],
      [3, 29], [13, 30], [31, 30], [41, 29],
      [3, 35], [14, 35], [30, 35], [41, 35],
    ];
    for (const [col, row] of solarTrees) {
      const tree = this.colliders.create(col * T + 8, row * T + 4, "prop_solar_tree") as Phaser.Physics.Arcade.Image;
      tree.setSize(12, 10).setOffset(6, 20);
      tree.setDepth(row * T + 12);
      tree.refreshBody();
    }

    const pergolas: Array<[number, number]> = [
      [22.5, 20.5],
      [8.5, 28],
      [36.5, 28],
    ];
    for (const [col, row] of pergolas) {
      const pergola = this.add.image(col * T, row * T, "prop_pergola_solar");
      pergola.setDepth(row * T + 16);
    }

    const turbines: Array<[number, number]> = [
      [8, 35],
      [36, 35],
    ];
    for (const [col, row] of turbines) {
      const turbine = this.colliders.create(col * T + 8, row * T + 4, "prop_wind_turbine") as Phaser.Physics.Arcade.Image;
      turbine.setSize(10, 8).setOffset(7, 22);
      turbine.setDepth(row * T + 10);
      turbine.refreshBody();
    }

    // Central Hall Progress Board
    this.progressBoard = this.colliders.create(22 * T + 8, 4 * T + 8, "prop_board") as Phaser.Physics.Arcade.Image;
    this.progressBoard.setSize(20, 14).setOffset(2, 6);
    this.progressBoard.setDepth(4 * T + 8);
    this.progressBoard.refreshBody();

    for (let i = 0; i < 5; i++) {
      const gem = this.add.rectangle(22 * T + 2 + i * 3, 4 * T + 7, 2, 3, 0x64748b);
      gem.setDepth(4 * T + 10);
      this.boardGems.push(gem);
    }

    // Themed decorative props across the 5 galleries
    const serverCoords: Array<[number, number]> = [
      [2, 5], [12, 5], [2, 16], [12, 16],
    ];
    for (const [col, row] of serverCoords) {
      const rack = this.colliders.create(col * T + 8, row * T + 4, "prop_server_rack") as Phaser.Physics.Arcade.Image;
      rack.setSize(12, 10).setOffset(2, 12);
      rack.setDepth(row * T + 8);
      rack.refreshBody();
    }

    // Santé & Vivant themed props (lab desks & bio-tanks)
    const labDesks: Array<[number, number]> = [
      [2.5, 40],
      [11.5, 40],
    ];
    for (const [col, row] of labDesks) {
      const desk = this.colliders.create(col * T + 8, row * T + 4, "prop_lab_desk") as Phaser.Physics.Arcade.Image;
      desk.setSize(22, 10).setOffset(1, 5);
      desk.setDepth(row * T + 8);
      desk.refreshBody();
    }

    const bioTanks: Array<[number, number]> = [
      [2, 51],
      [12, 51],
    ];
    for (const [col, row] of bioTanks) {
      const tank = this.colliders.create(col * T + 8, row * T + 4, "prop_bio_tank") as Phaser.Physics.Arcade.Image;
      tank.setSize(12, 12).setOffset(2, 10);
      tank.setDepth(row * T + 8);
      tank.refreshBody();
    }

    // Architecture themed props (drafting tables & green-city models)
    const draftingTables: Array<[number, number]> = [
      [17.5, 40],
      [26.5, 40],
    ];
    for (const [col, row] of draftingTables) {
      const table = this.colliders.create(col * T + 8, row * T + 4, "prop_drafting_table") as Phaser.Physics.Arcade.Image;
      table.setSize(22, 10).setOffset(1, 5);
      table.setDepth(row * T + 8);
      table.refreshBody();
    }

    const cityModels: Array<[number, number]> = [
      [17.5, 51],
      [26.5, 51],
    ];
    for (const [col, row] of cityModels) {
      const model = this.colliders.create(col * T + 8, row * T + 4, "prop_city_model") as Phaser.Physics.Arcade.Image;
      model.setSize(22, 10).setOffset(1, 5);
      model.setDepth(row * T + 8);
      model.refreshBody();
    }

    // Gastronomie & Pizzas themed props (brick pizza oven & checkered bistro tables)
    const oven = this.colliders.create(37 * T + 8, 40 * T + 4, "prop_pizza_oven") as Phaser.Physics.Arcade.Image;
    oven.setSize(20, 14).setOffset(2, 9);
    oven.setDepth(40 * T + 8);
    oven.refreshBody();

    const bistroTables: Array<[number, number]> = [
      [33.5, 46],
      [41.5, 46],
    ];
    for (const [col, row] of bistroTables) {
      const table = this.colliders.create(col * T, row * T + 4, "prop_bistro_table") as Phaser.Physics.Arcade.Image;
      table.setSize(20, 10).setOffset(2, 5);
      table.setDepth(row * T + 8);
      table.refreshBody();
    }

    const extraBenches: Array<[number, number]> = [
      [22.5, 48.5],
    ];
    for (const [col, row] of extraBenches) {
      const bench = this.colliders.create(col * T, row * T, "prop_bench") as Phaser.Physics.Arcade.Image;
      bench.setSize(28, 10).setOffset(2, 4);
      bench.setDepth(row * T);
      bench.refreshBody();
    }

    // Compact five-sector room roulette, placed high up in the hall.
    const wheelX = 26 * T + 8;
    const wheelY = 5 * T + 6;
    const wheelRadius = 20;
    this.wheelContainer = this.add.container(wheelX, wheelY).setDepth(30);
    const wheelArt = this.add.graphics();
    const wheelColors = [0x38bdf8, 0xfbbf24, 0x34d399, 0xc084fc, 0xfb923c];
    const sectorDeg = 360 / wheelColors.length;
    for (let i = 0; i < wheelColors.length; i++) {
      const start = Phaser.Math.DegToRad(-90 + i * sectorDeg);
      const end = Phaser.Math.DegToRad(-90 + (i + 1) * sectorDeg);
      const points: Phaser.Geom.Point[] = [new Phaser.Geom.Point(0, 0)];
      for (let step = 0; step <= 16; step++) {
        const angle = start + ((end - start) * step) / 16;
        points.push(new Phaser.Geom.Point(Math.cos(angle) * wheelRadius, Math.sin(angle) * wheelRadius));
      }
      wheelArt.fillStyle(wheelColors[i], 1);
      wheelArt.lineStyle(1.5, 0xf4ead5, 1);
      wheelArt.fillPoints(points, true);
      wheelArt.strokePoints(points, true);
    }
    wheelArt.lineStyle(2.5, 0x8c5a3c, 1);
    wheelArt.strokeCircle(0, 0, wheelRadius + 2);
    wheelArt.fillStyle(0xf4ead5, 1);
    wheelArt.fillCircle(0, 0, 4);
    this.wheelContainer.add(wheelArt);

    const wheelHit = this.add
      .circle(wheelX, wheelY, wheelRadius + 4, 0x000000, 0)
      .setDepth(32)
      .setInteractive({ useHandCursor: true });
    wheelHit.on("pointerdown", () => {
      if (!this.modalOpen && this.isNear(wheelX, wheelY, 58)) {
        this.spinRoomRoulette();
      }
    });

    const pointer = this.add.triangle(wheelX, wheelY - (wheelRadius + 5), 0, 0, 8, 0, 4, 7, 0xf4ead5);
    pointer.setStrokeStyle(1.5, 0x4b3828).setDepth(31);
    this.addCrispLabel(wheelX, wheelY + wheelRadius + 8, "ROULETTE", "#f4ead5", "#244b3b", "7px").setDepth(31);
    this.wheelValueLabel = this.addCrispLabel(wheelX, wheelY - wheelRadius - 14, "▶ TOURNER [E]", "#ffd166", "#1e293b", "7px")
      .setDepth(32);

    // Archibald the Owl-Automaton Curator
    this.archibald = this.physics.add.sprite(22 * T + 8, 8 * T + 6, "archibald_0");
    this.archibald.setImmovable(true);
    this.archibald.setSize(14, 10).setOffset(3, 10);
    this.archibald.setDepth(8 * T + 6);
    this.archibald.play("archibald_idle");
    this.archibald.setInteractive({ useHandCursor: true });
    this.archibald.on("pointerdown", () => {
      if (!this.modalOpen && this.isNear(this.archibald.x, this.archibald.y, 44)) {
        this.modalManager.showCuratorDialogue(true);
      }
    });

    // Floating [E] interaction prompt bubble
    this.promptBubble = this.add.image(0, 0, "prompt_e");
    this.promptBubble.setDepth(1000);
    this.promptBubble.setVisible(false);
  }

  private buildRoomPortals(): void {
    // The three doors sit together in the hub. Each one leads to a distinct wing of the map.
    for (const portal of this.roomPortals) {
      const glow = this.add.circle(portal.doorX, portal.doorY, 18, portal.color, 0.22).setDepth(portal.doorY - 1);
      this.tweens.add({
        targets: glow,
        alpha: 0.45,
        scale: 1.15,
        duration: 1200,
        yoyo: true,
        repeat: -1,
      });

      const door = this.add.graphics().setPosition(portal.doorX, portal.doorY).setDepth(portal.doorY);
      door.fillStyle(0x244b3b, 1);
      door.fillRect(-13, -22, 26, 42);
      door.lineStyle(2, portal.color, 1);
      door.strokeRect(-13, -22, 26, 42);
      door.fillStyle(portal.color, 0.9);
      door.fillRect(-8, -17, 16, 32);
      door.fillStyle(0xf4ead5, 1);
      door.fillRect(4, 0, 2, 3);

      const hit = this.add
        .rectangle(portal.doorX, portal.doorY, 30, 44, 0x000000, 0)
        .setDepth(portal.doorY + 2)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => {
        if (!this.modalOpen && this.isNear(portal.doorX, portal.doorY, 44)) {
          this.enterRoom(portal);
        }
      });

      this.addCrispLabel(portal.doorX, portal.doorY + 25, portal.label, "#f4ead5", "#244b3b", "7px")
        .setDepth(portal.doorY + 1);
    }

    // Center-bottom portal to go outside into the Solarpunk Gardens
    const outGlow = this.add.circle(this.outsideDoor.x, this.outsideDoor.y, 20, 0x52b788, 0.28).setDepth(this.outsideDoor.y - 1);
    this.tweens.add({
      targets: outGlow,
      alpha: 0.55,
      scale: 1.18,
      duration: 1100,
      yoyo: true,
      repeat: -1,
    });
    const outDoor = this.add.graphics().setPosition(this.outsideDoor.x, this.outsideDoor.y).setDepth(this.outsideDoor.y);
    outDoor.fillStyle(0x1b4332, 1);
    outDoor.fillRect(-14, -18, 28, 32);
    outDoor.lineStyle(2, 0xffd166, 1);
    outDoor.strokeRect(-14, -18, 28, 32);
    outDoor.fillStyle(0x52b788, 0.92);
    outDoor.fillRect(-9, -13, 18, 22);
    const outHit = this.add
      .rectangle(this.outsideDoor.x, this.outsideDoor.y, 32, 36, 0x000000, 0)
      .setDepth(this.outsideDoor.y + 2)
      .setInteractive({ useHandCursor: true });
    outHit.on("pointerdown", () => {
      if (!this.modalOpen && this.isNear(this.outsideDoor.x, this.outsideDoor.y, 44)) {
        this.goOutside();
      }
    });
    this.addCrispLabel(this.outsideDoor.x, this.outsideDoor.y - 24, "JARDINS SOLARPUNK", "#ffd166", "#1b4332", "7px")
      .setDepth(this.outsideDoor.y + 1);

    // Outdoor return portal back inside the museum
    const inDoor = this.add.graphics().setPosition(this.insideDoor.x, this.insideDoor.y).setDepth(this.insideDoor.y);
    inDoor.fillStyle(0x244b3b, 0.95);
    inDoor.fillRect(-14, -15, 28, 30);
    inDoor.lineStyle(2, 0xffd166, 1);
    inDoor.strokeRect(-14, -15, 28, 30);
    inDoor.fillStyle(0x4ecdc4, 0.85);
    inDoor.fillRect(-9, -10, 18, 20);
    const inHit = this.add
      .rectangle(this.insideDoor.x, this.insideDoor.y, 32, 34, 0x000000, 0)
      .setDepth(this.insideDoor.y + 2)
      .setInteractive({ useHandCursor: true });
    inHit.on("pointerdown", () => {
      if (!this.modalOpen && this.isNear(this.insideDoor.x, this.insideDoor.y, 44)) {
        this.goInside();
      }
    });
    this.addCrispLabel(this.insideDoor.x, this.insideDoor.y + 20, "ENTRER AU MUSÉE", "#f4ead5", "#1b4332", "7px")
      .setDepth(this.insideDoor.y + 1);

    // Return markers are placed only inside the 3 isolated galleries (Numérique & Énergie connect directly to the hall).
    const returnPoints = (["vivant", "architecture", "pizza"] as const).map((id) =>
      this.getReturnPoint(id)
    );
    for (const point of returnPoints) {
      const marker = this.add.graphics().setPosition(point.x, point.y).setDepth(point.y);
      marker.fillStyle(0x244b3b, 0.95);
      marker.fillRect(-12, -15, 24, 30);
      marker.lineStyle(2, 0x95d5b2, 1);
      marker.strokeRect(-12, -15, 24, 30);
      marker.lineStyle(2, 0xf4ead5, 1);
      marker.lineBetween(-5, 0, 5, 0);
      marker.lineBetween(1, -4, 5, 0);
      marker.lineBetween(1, 4, 5, 0);
      const retHit = this.add
        .rectangle(point.x, point.y, 28, 34, 0x000000, 0)
        .setDepth(point.y + 2)
        .setInteractive({ useHandCursor: true });
      retHit.on("pointerdown", () => {
        if (!this.modalOpen && this.isNear(point.x, point.y, 44)) {
          this.returnToHall();
        }
      });
      this.addCrispLabel(point.x, point.y + 20, "RETOUR HALL", "#f4ead5", "#244b3b", "7px").setDepth(point.y + 1);
    }
  }

  private buildExhibits(): void {
    const T = MAP_CONFIG.TILE_SIZE;

    EXHIBITS.forEach((exhibit, index) => {
      const worldX = exhibit.tileX * T + T / 2;
      const worldY = exhibit.tileY * T + T / 2;

      const pedestal = this.colliders.create(worldX, worldY - 2, "pedestal_intact") as Phaser.Physics.Arcade.Image;
      pedestal.setSize(14, 12).setOffset(1, 11);
      pedestal.setDepth(worldY);
      pedestal.refreshBody();
      pedestal.setInteractive({ useHandCursor: true });

      const baseArtY = worldY - 14;
      const artwork = this.add.image(worldX, baseArtY, exhibit.spriteKey);
      artwork.setScale(0.65);
      artwork.setDepth(worldY + 1);
      artwork.setInteractive({ useHandCursor: true });

      const badge = this.add.image(worldX + 7, worldY - 16, "check_badge");
      badge.setDepth(worldY + 2);
      badge.setVisible(false);

      const yearTag = this.addCrispLabel(worldX, worldY + 13, String(exhibit.year), "#f4ead5", "#241914", "7px")
        .setDepth(worldY + 2);

      const display: ExhibitDisplay = {
        exhibit,
        pedestal,
        artwork,
        badge,
        yearTag,
        baseArtY,
        phaseOffset: index * 0.9,
      };

      const handleClick = () => {
        if (!this.modalOpen && this.isNear(worldX, worldY, 44)) {
          this.modalManager.showExhibit(exhibit, true, false);
        }
      };
      pedestal.on("pointerdown", handleClick);
      artwork.on("pointerdown", handleClick);

      this.exhibitDisplays.push(display);
    });
  }

  private buildAtmosphereOverlays(): void {
    const T = MAP_CONFIG.TILE_SIZE;
    const eastX = MAP_CONFIG.EAST_START_X * T;
    const eastW = (MAP_CONFIG.COLS - MAP_CONFIG.EAST_START_X) * T;
    const roomH = MAP_CONFIG.INDOOR_ROWS * T;

    // Mist/desaturation veil over East Wing (fades away as exhibits are restored)
    this.eastMistOverlay = this.add.rectangle(eastX + eastW / 2, roomH / 2, eastW, roomH, 0x6c7a89, 0.36);
    this.eastMistOverlay.setDepth(600);

    // Warm golden skylight tint
    this.eastSunOverlay = this.add.rectangle(eastX + eastW / 2, roomH / 2, eastW, roomH, 0xffd166, 0.03);
    this.eastSunOverlay.setDepth(601);

    // Skylight diagonal sunbeams
    const beamOffsets = [33, 37.5, 41.5];
    for (const col of beamOffsets) {
      const beam = this.add.rectangle(col * T, 10 * T, 28, 220, 0xffe8a3, 0.04);
      beam.setAngle(-14);
      beam.setDepth(602);
      this.sunBeamRects.push(beam);
    }

    // Golden pollen & leaf particles floating across the Solarpunk East Wing
    this.pollenEmitter = this.add.particles(0, 0, "particle_gold", {
      x: { min: (MAP_CONFIG.EAST_START_X + 1) * T, max: (MAP_CONFIG.COLS - 1) * T },
      y: { min: 4 * T, max: (MAP_CONFIG.ROWS - 2) * T },
      lifespan: 3600,
      speedX: { min: -6, max: 6 },
      speedY: { min: -10, max: -3 },
      scale: { start: 0.7, end: 0.2 },
      alpha: { start: 0, end: 0.85 },
      frequency: 650,
      quantity: 1,
    });
    this.pollenEmitter.setDepth(605);
  }

  private buildPlayer(): void {
    const T = MAP_CONFIG.TILE_SIZE;
    this.player = this.physics.add.sprite(22 * T + 8, 11 * T + 8, "player_up_0");
    this.player.setCollideWorldBounds(true);
    this.player.setSize(10, 8).setOffset(3, 8);
    this.player.setDepth(this.player.y);

    this.physics.add.collider(this.player, this.colliders);
    this.physics.add.collider(this.player, this.archibald);
  }

  private setupCamera(worldW: number, worldH: number): void {
    const cam = this.cameras.main;
    cam.setBounds(0, 0, worldW, worldH);
    cam.setZoom(MAP_CONFIG.CAMERA_ZOOM);
    cam.setRoundPixels(true);
    cam.startFollow(this.player, true, 0.14, 0.14);
  }

  private setupControls(): void {
    const kb = this.input.keyboard;
    if (!kb) return;

    // Note: capture=false lets browser/dialog Escape & Tab work seamlessly
    this.keys = kb.addKeys(
      {
        up: Phaser.Input.Keyboard.KeyCodes.UP,
        down: Phaser.Input.Keyboard.KeyCodes.DOWN,
        left: Phaser.Input.Keyboard.KeyCodes.LEFT,
        right: Phaser.Input.Keyboard.KeyCodes.RIGHT,
        w: Phaser.Input.Keyboard.KeyCodes.W,
        z: Phaser.Input.Keyboard.KeyCodes.Z,
        s: Phaser.Input.Keyboard.KeyCodes.S,
        a: Phaser.Input.Keyboard.KeyCodes.A,
        q: Phaser.Input.Keyboard.KeyCodes.Q,
        d: Phaser.Input.Keyboard.KeyCodes.D,
        e: Phaser.Input.Keyboard.KeyCodes.E,
        space: Phaser.Input.Keyboard.KeyCodes.SPACE,
        enter: Phaser.Input.Keyboard.KeyCodes.ENTER,
      },
      false
    ) as MuseumScene["keys"];

    // Wire optional touch D-pad & action button
    document.querySelectorAll<HTMLButtonElement>(".touch-btn[data-dir]").forEach((btn) => {
      const dir = btn.dataset.dir;
      const setDir = (active: boolean) => {
        if (!active) {
          this.touchVector = { x: 0, y: 0 };
          return;
        }
        if (dir === "up") this.touchVector = { x: 0, y: -1 };
        else if (dir === "down") this.touchVector = { x: 0, y: 1 };
        else if (dir === "left") this.touchVector = { x: -1, y: 0 };
        else if (dir === "right") this.touchVector = { x: 1, y: 0 };
      };
      btn.addEventListener("pointerdown", () => setDir(true));
      btn.addEventListener("pointerup", () => setDir(false));
      btn.addEventListener("pointerleave", () => setDir(false));
      btn.addEventListener("pointercancel", () => setDir(false));
    });

    const touchInteract = document.getElementById("touch-interact");
    touchInteract?.addEventListener("click", () => {
      if (!this.modalOpen && this.currentTarget) {
        this.triggerInteraction(this.currentTarget);
      }
    });
  }

  private setupModalManager(): void {
    this.modalManager = new ModalManager({
      getState: () => this.progressState,
      getExhibits: () => EXHIBITS,
      getSpriteUrl: (key) => getTextureDataUrl(this, key),
      onIntroFinished: () => {
        this.progressState = setSeenIntro(this.progressState, true);
      },
      onExhibitConsulted: (exhibitId) => {
        this.progressState = markConsulted(this.progressState, exhibitId);
        this.refreshExhibitVisuals();
      },
      onExhibitRestored: (exhibitId) => {
        const futureTotal = EXHIBITS.filter((e) => e.wing === "future").length;
        this.progressState = markRestored(this.progressState, exhibitId, futureTotal);
        this.refreshExhibitVisuals();
        this.updateEastWingAtmosphere(false);
        this.playRestorationParticles(exhibitId);
      },
      onToggleEasyReading: () => {
        this.progressState = setEasyReading(this.progressState, !this.progressState.easyReading);
      },
      onToggleTrixelMode: () => {
        this.progressState = setTrixelMode(this.progressState, !this.progressState.trixelMode);
        this.applyTrixelModeToTiles();
      },
      onResetConfirmed: () => {
        this.progressState = resetProgression(this.progressState);
        this.refreshExhibitVisuals();
        this.updateEastWingAtmosphere(false);
        this.modalManager.showIntro(false);
      },
      onModalVisibilityChange: (open) => {
        this.modalOpen = open;
        if (this.input.keyboard) {
          this.input.keyboard.resetKeys();
          this.input.keyboard.enabled = !open;
        }
        if (open && this.player?.body) {
          this.player.setVelocity(0, 0);
          this.player.anims.stop();
        }
      },
    });
  }

  /** Renders upright equilateral triangles (flat horizontal base, 60 deg sides) across the floor. */
  private drawTrixelTileTriangles(
    graphics: Phaser.GameObjects.Graphics,
    col: number,
    row: number,
    colors: [number, number, number, number]
  ): void {
    const T = MAP_CONFIG.TILE_SIZE;
    const baseX = col * T;
    const baseY = row * T;
    const s = 8; // Side length of each equilateral triangle (24px on screen at zoom 3)
    const h = (s * Math.sqrt(3)) / 2;

    const rMin = Math.floor(baseY / h);
    const rMax = Math.ceil((baseY + T) / h);
    const cMin = Math.floor(baseX / (s / 2)) - 2;
    const cMax = Math.ceil((baseX + T) / (s / 2)) + 1;

    for (let r = rMin; r <= rMax; r++) {
      const y0 = r * h;
      const y1 = y0 + h;
      const xOffset = r % 2 === 1 ? s / 2 : 0;

      for (let c = cMin; c <= cMax; c++) {
        const x = c * (s / 2) + xOffset;
        const upright = (c + 1000) % 2 === 0;
        const cx = x + s / 2;
        const cy = upright ? y0 + (2 * h) / 3 : y0 + h / 3;

        // Draw each equilateral triangle once, owned by the tile containing its centroid
        if (Math.floor(cx / T) !== col || Math.floor(cy / T) !== row) continue;

        const idx = Math.abs(r * 3 + c + col + row) % colors.length;
        graphics.fillStyle(colors[idx], 1);
        if (upright) {
          graphics.fillTriangle(x + s / 2, y0, x + s, y1, x, y1);
        } else {
          graphics.fillTriangle(x, y0, x + s, y0, x + s / 2, y1);
        }
      }
    }
  }

  private rebuildTrixelFloor(): void {
    if (!this.trixelFloorGraphics) {
      this.trixelFloorGraphics = this.add.graphics().setDepth(0);
    }
    this.trixelFloorGraphics.clear();
    for (const tile of this.floorTiles) {
      if (tile.isWater) continue;
      const palette = TRIXEL_TILE_PALETTES[tile.baseKey];
      if (!palette) continue;
      this.drawTrixelTileTriangles(this.trixelFloorGraphics, tile.col, tile.row, palette);
    }
    this.rebuildTrixelWater();
  }

  private rebuildTrixelWater(): void {
    if (!this.trixelWaterGraphics) {
      this.trixelWaterGraphics = this.add.graphics().setDepth(0);
    }
    this.trixelWaterGraphics.clear();
    const palette = TRIXEL_TILE_PALETTES[`tile_water_${this.waterFrame}`];
    if (!palette) return;
    for (const tile of this.floorTiles) {
      if (!tile.isWater) continue;
      this.drawTrixelTileTriangles(this.trixelWaterGraphics, tile.col, tile.row, palette);
    }
  }

  private applyTrixelModeToTiles(): void {
    const trixel = this.progressState.trixelMode;
    if (trixel && !this.trixelFloorGraphics) {
      this.rebuildTrixelFloor();
    }
    this.trixelFloorGraphics?.setVisible(trixel);
    this.trixelWaterGraphics?.setVisible(trixel);

    for (const tile of this.floorTiles) {
      const hasTrianglePalette = Boolean(TRIXEL_TILE_PALETTES[tile.baseKey]) || tile.isWater;
      if (trixel && hasTrianglePalette) {
        tile.sprite.setVisible(false);
      } else {
        const base = tile.isWater ? `tile_water_${this.waterFrame}` : tile.baseKey;
        tile.sprite.setVisible(true);
        tile.sprite.setTexture(this.resolveTileKey(base));
        tile.sprite.setDisplaySize(MAP_CONFIG.TILE_SIZE, MAP_CONFIG.TILE_SIZE);
      }
    }
  }

  private refreshExhibitVisuals(): void {
    for (const item of this.exhibitDisplays) {
      const { exhibit, pedestal, artwork, badge } = item;
      const isConsulted = this.progressState.consultedIds.includes(exhibit.id);
      const isRestored = this.progressState.restoredIds.includes(exhibit.id);

      if (exhibit.wing === "past") {
        pedestal.setTexture("pedestal_intact");
        pedestal.clearTint();
        pedestal.setAlpha(1);
        artwork.clearTint();
        artwork.setAlpha(1);
        badge.setVisible(isConsulted);
      } else if (isRestored) {
        pedestal.setTexture("pedestal_restored");
        pedestal.clearTint();
        pedestal.setAlpha(1);
        artwork.clearTint();
        artwork.setAlpha(1);
        badge.setVisible(true);
      } else {
        pedestal.setTexture("pedestal_faded");
        pedestal.setTint(0xb8c4d4);
        artwork.setTint(0x94a3b8);
        badge.setVisible(false);
      }
    }

    // Update Central Hall progress board indicator gems
    const restoredCount = this.progressState.restoredIds.length;
    this.boardGems.forEach((gem, idx) => {
      gem.setFillStyle(idx < restoredCount ? 0xffd166 : 0x64748b);
    });
  }

  private updateEastWingAtmosphere(immediate: boolean): void {
    const restoredCount = this.progressState.restoredIds.length;
    const mistLevels = [0.36, 0.27, 0.19, 0.11, 0.04, 0.0];
    const sunLevels = [0.02, 0.06, 0.1, 0.14, 0.18, 0.23];
    const beamLevels = [0.03, 0.07, 0.11, 0.15, 0.19, 0.24];
    const idx = Math.min(restoredCount, 5);

    const targetMist = mistLevels[idx];
    const targetSun = sunLevels[idx];
    const targetBeam = beamLevels[idx];

    if (immediate) {
      this.eastMistOverlay.setAlpha(targetMist);
      this.eastSunOverlay.setAlpha(targetSun);
      this.sunBeamRects.forEach((b) => b.setAlpha(targetBeam));
    } else {
      this.tweens.add({
        targets: this.eastMistOverlay,
        alpha: targetMist,
        duration: 700,
        ease: "Sine.easeOut",
      });
      this.tweens.add({
        targets: this.eastSunOverlay,
        alpha: targetSun,
        duration: 700,
        ease: "Sine.easeOut",
      });
      this.tweens.add({
        targets: this.sunBeamRects,
        alpha: targetBeam,
        duration: 700,
        ease: "Sine.easeOut",
      });
    }

    // Increase golden pollen density as Solarpunk memories awaken
    const frequencies = [900, 620, 420, 260, 160, 95];
    this.pollenEmitter.setFrequency(frequencies[idx], idx >= 4 ? 2 : 1);
  }

  private playRestorationParticles(exhibitId: string): void {
    const display = this.exhibitDisplays.find((d) => d.exhibit.id === exhibitId);
    if (!display) return;
    const { x, y } = display.artwork;

    const burstGold = this.add.particles(x, y, "particle_gold", {
      speed: { min: 18, max: 52 },
      lifespan: 850,
      scale: { start: 1.1, end: 0 },
      quantity: 14,
      emitting: false,
    });
    burstGold.setDepth(900);
    burstGold.explode(14);

    const burstLeaf = this.add.particles(x, y, "particle_leaf", {
      speed: { min: 16, max: 46 },
      lifespan: 950,
      scale: { start: 1.0, end: 0 },
      quantity: 12,
      emitting: false,
    });
    burstLeaf.setDepth(900);
    burstLeaf.explode(12);

    this.time.delayedCall(1200, () => {
      burstGold.destroy();
      burstLeaf.destroy();
    });
  }

  private isNear(x: number, y: number, radius: number = MAP_CONFIG.INTERACT_RADIUS): boolean {
    return Phaser.Math.Distance.Between(this.player.x, this.player.y, x, y) <= radius;
  }

  private findClosestInteractable(): InteractableTarget | null {
    const candidates: Array<{ target: InteractableTarget; dist: number }> = [];

    // Hub roulette & portals (always interactable when nearby)
    const wheelX = 26 * 16 + 8;
    const wheelY = 5 * 16 + 6;
    const wheelDist = Phaser.Math.Distance.Between(this.player.x, this.player.y, wheelX, wheelY);
    if (wheelDist <= 42) {
      candidates.push({ target: { kind: "roulette", x: wheelX, y: wheelY - 30 }, dist: wheelDist });
    }

    for (const portal of this.roomPortals) {
      const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, portal.doorX, portal.doorY);
      if (dist <= 32) {
        candidates.push({ target: { kind: "portal", portal, x: portal.doorX, y: portal.doorY - 30 }, dist });
      }
    }

    const outDist = Phaser.Math.Distance.Between(this.player.x, this.player.y, this.outsideDoor.x, this.outsideDoor.y);
    if (outDist <= 32) {
      candidates.push({ target: { kind: "outside", x: this.outsideDoor.x, y: this.outsideDoor.y - 26 }, dist: outDist });
    }

    const inDist = Phaser.Math.Distance.Between(this.player.x, this.player.y, this.insideDoor.x, this.insideDoor.y);
    if (inDist <= 32) {
      candidates.push({ target: { kind: "inside", x: this.insideDoor.x, y: this.insideDoor.y - 26 }, dist: inDist });
    }

    for (const roomId of ["vivant", "architecture", "pizza"] as const) {
      const returnPoint = this.getReturnPoint(roomId);
      const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, returnPoint.x, returnPoint.y);
      if (dist <= 32) {
        candidates.push({ target: { kind: "return", x: returnPoint.x, y: returnPoint.y - 24 }, dist });
      }
    }

    for (const display of this.exhibitDisplays) {
      const dist = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        display.pedestal.x,
        display.pedestal.y + 4
      );
      if (dist <= MAP_CONFIG.INTERACT_RADIUS) {
        candidates.push({
          target: {
            kind: "exhibit",
            display,
            x: display.pedestal.x,
            y: display.pedestal.y - 24,
          },
          dist,
        });
      }
    }

    const archDist = Phaser.Math.Distance.Between(
      this.player.x,
      this.player.y,
      this.archibald.x,
      this.archibald.y
    );
    if (archDist <= MAP_CONFIG.INTERACT_RADIUS) {
      candidates.push({
        target: {
          kind: "archibald",
          x: this.archibald.x,
          y: this.archibald.y - 22,
        },
        dist: archDist,
      });
    }

    const boardDist = Phaser.Math.Distance.Between(
      this.player.x,
      this.player.y,
      this.progressBoard.x,
      this.progressBoard.y
    );
    if (boardDist <= MAP_CONFIG.INTERACT_RADIUS) {
      candidates.push({
        target: {
          kind: "board",
          x: this.progressBoard.x,
          y: this.progressBoard.y - 20,
        },
        dist: boardDist,
      });
    }

    if (!candidates.length) return null;
    candidates.sort((a, b) => a.dist - b.dist);
    return candidates[0].target;
  }

  private triggerInteraction(target: InteractableTarget): void {
    if (target.kind === "exhibit") {
      this.modalManager.showExhibit(target.display.exhibit, true, false);
    } else if (target.kind === "archibald") {
      this.modalManager.showCuratorDialogue(true);
    } else if (target.kind === "roulette") {
      this.spinRoomRoulette();
    } else if (target.kind === "portal") {
      this.enterRoom(target.portal);
    } else if (target.kind === "return") {
      this.returnToHall();
    } else if (target.kind === "outside") {
      this.goOutside();
    } else if (target.kind === "inside") {
      this.goInside();
    } else {
      this.modalManager.showQuickGuide(true);
    }
  }

  private getReturnPoint(room: MuseumRoomPortal["id"]): { x: number; y: number } {
    if (room === "informatique") return { x: 13 * 16 + 8, y: 10 * 16 + 8 };
    if (room === "energie") return { x: 31 * 16 + 8, y: 10 * 16 + 8 };
    if (room === "vivant") return { x: 13 * 16 + 8, y: 46 * 16 + 8 };
    if (room === "architecture") return { x: 22 * 16 + 8, y: 50 * 16 + 8 };
    return { x: 31 * 16 + 8, y: 46 * 16 + 8 };
  }

  private goOutside(): void {
    if (this.transitioning) return;
    this.transitioning = true;
    this.currentRoom = "outside";
    this.player.setVelocity(0, 0);
    this.cameras.main.fadeOut(250, 20, 48, 32);
    this.time.delayedCall(270, () => {
      this.player.setPosition(22 * 16 + 8, 22 * 16 + 10);
      this.cameras.main.fadeIn(350, 20, 48, 32);
      this.showRoomNotice("JARDINS SOLARPUNK");
      this.transitioning = false;
    });
  }

  private goInside(): void {
    if (this.transitioning) return;
    this.transitioning = true;
    this.currentRoom = "hall";
    this.player.setVelocity(0, 0);
    this.cameras.main.fadeOut(250, 12, 24, 20);
    this.time.delayedCall(270, () => {
      this.player.setPosition(22 * 16 + 8, 17 * 16 + 4);
      this.cameras.main.fadeIn(350, 12, 24, 20);
      this.showRoomNotice("HALL CENTRAL");
      this.transitioning = false;
    });
  }

  private spinRoomRoulette(): void {
    if (this.wheelSpinning || this.transitioning) return;
    this.wheelSpinning = true;
    this.player.setVelocity(0, 0);
    this.promptBubble.setVisible(false);
    const rooms = this.rouletteRooms;
    const selectedIndex = Phaser.Math.Between(0, rooms.length - 1);
    const sectorDeg = 360 / rooms.length;
    const currentAngle = this.wheelContainer.angle;
    const desired = -(selectedIndex * sectorDeg + sectorDeg / 2);
    const correction = Phaser.Math.Wrap(desired - currentAngle, 0, 360);
    this.tweens.add({
      targets: this.wheelContainer,
      angle: currentAngle + 360 * 5 + correction,
      duration: 3600,
      ease: "Cubic.easeOut",
      onUpdate: () => {
        const norm = Phaser.Math.Wrap(-this.wheelContainer.angle, 0, 360);
        const idx = Math.floor(norm / sectorDeg) % rooms.length;
        this.wheelValueLabel.setText(`▶ ${rooms[idx].label}`);
      },
      onComplete: () => {
        this.wheelSpinning = false;
        this.wheelValueLabel.setText(`★ ${rooms[selectedIndex].label}`);
        this.enterRoom(rooms[selectedIndex]);
      },
    });
  }

  private enterRoom(portal: MuseumRoomPortal): void {
    if (this.transitioning || this.currentRoom === portal.id) return;
    this.transitioning = true;
    this.currentRoom = portal.id;
    this.player.setVelocity(0, 0);
    this.cameras.main.fadeOut(250, 12, 24, 20);
    this.time.delayedCall(270, () => {
      this.player.setPosition(portal.destX, portal.destY);
      this.cameras.main.fadeIn(350, 12, 24, 20);
      this.showRoomNotice(portal.label);
      this.transitioning = false;
    });
  }

  private returnToHall(): void {
    if (this.transitioning) return;
    this.transitioning = true;
    this.currentRoom = "hall";
    this.player.setVelocity(0, 0);
    this.cameras.main.fadeOut(250, 12, 24, 20);
    this.time.delayedCall(270, () => {
      this.player.setPosition(22 * 16 + 8, 11 * 16 + 8);
      this.cameras.main.fadeIn(350, 12, 24, 20);
      this.showRoomNotice("HALL CENTRAL");
      this.transitioning = false;
    });
  }

  private showRoomNotice(label: string): void {
    const notice = this.add.text(this.scale.width / 2, 24, label, {
      fontFamily: '"Atkinson Hyperlegible", "VT323", sans-serif',
      fontSize: "14px",
      fontStyle: "bold",
      color: "#fffaf0",
      backgroundColor: "#244b3b",
      padding: { x: 10, y: 6 },
      resolution: 4,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(2000).setAlpha(0);
    this.tweens.add({
      targets: notice, alpha: 1, y: 42, duration: 250, yoyo: true, hold: 900,
      onComplete: () => notice.destroy(),
    });
  }

  public update(time: number, delta: number): void {
    // Animate turquoise water ripples in East Wing
    this.waterTimer += delta;
    if (this.waterTimer >= 650) {
      this.waterTimer = 0;
      this.waterFrame = this.waterFrame === 0 ? 1 : 0;
      if (this.progressState.trixelMode) {
        this.rebuildTrixelWater();
      } else {
        for (const tile of this.floorTiles) {
          if (tile.isWater) {
            tile.sprite.setTexture(this.resolveTileKey(`tile_water_${this.waterFrame}`));
            tile.sprite.setDisplaySize(MAP_CONFIG.TILE_SIZE, MAP_CONFIG.TILE_SIZE);
          }
        }
      }
    }

    // Float & flicker exhibits
    for (const item of this.exhibitDisplays) {
      const bob = Math.sin(time * 0.003 + item.phaseOffset) * 1.4;
      item.artwork.y = item.baseArtY + bob;

      if (item.exhibit.wing === "future" && !this.progressState.restoredIds.includes(item.exhibit.id)) {
        const flicker = 0.52 + 0.28 * Math.sin(time * 0.0055 + item.phaseOffset * 2);
        item.artwork.setAlpha(flicker);
        item.pedestal.setAlpha(0.75 + 0.15 * Math.sin(time * 0.004 + item.phaseOffset));
      }
    }

    if (this.transitioning || this.wheelSpinning || this.modalOpen || this.modalManager.isOpen()) {
      this.player.setVelocity(0, 0);
      this.promptBubble.setVisible(false);
      return;
    }

    this.handleMovement();
    this.player.setDepth(this.player.y);

    this.currentTarget = this.findClosestInteractable();
    if (this.currentTarget) {
      this.promptBubble.setVisible(true);
      this.promptBubble.setPosition(
        Math.round(this.currentTarget.x),
        Math.round(this.currentTarget.y + Math.sin(time * 0.007) * 1.5)
      );
    } else {
      this.promptBubble.setVisible(false);
    }

    if (
      this.currentTarget &&
      (Phaser.Input.Keyboard.JustDown(this.keys.e) ||
        Phaser.Input.Keyboard.JustDown(this.keys.space) ||
        Phaser.Input.Keyboard.JustDown(this.keys.enter))
    ) {
      this.triggerInteraction(this.currentTarget);
    }
  }

  private handleMovement(): void {
    let vx = this.touchVector.x;
    let vy = this.touchVector.y;

    if (this.keys.left.isDown || this.keys.a.isDown || this.keys.q.isDown) vx -= 1;
    if (this.keys.right.isDown || this.keys.d.isDown) vx += 1;
    if (this.keys.up.isDown || this.keys.w.isDown || this.keys.z.isDown) vy -= 1;
    if (this.keys.down.isDown || this.keys.s.isDown) vy += 1;

    vx = Phaser.Math.Clamp(vx, -1, 1);
    vy = Phaser.Math.Clamp(vy, -1, 1);

    if (vx === 0 && vy === 0) {
      this.player.setVelocity(0, 0);
      this.player.anims.stop();
      this.player.setTexture(`player_${this.facing}_0`);
      return;
    }

    const len = Math.hypot(vx, vy);
    const speed = MAP_CONFIG.PLAYER_SPEED;
    this.player.setVelocity((vx / len) * speed, (vy / len) * speed);

    if (Math.abs(vx) > Math.abs(vy)) {
      this.facing = vx < 0 ? "left" : "right";
    } else {
      this.facing = vy < 0 ? "up" : "down";
    }

    this.player.play(`player_walk_${this.facing}`, true);
  }
}

