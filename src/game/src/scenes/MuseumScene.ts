import Phaser from "phaser";
import { MAP_CONFIG, type Exhibit } from "../config/gameConfig";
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
  id: "informatique" | "inventions" | "pizza";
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
  | { kind: "return"; x: number; y: number };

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
  private wheelSpinning = false;
  private transitioning = false;
  private currentRoom: "hall" | MuseumRoomPortal["id"] = "hall";
  private readonly roomPortals: MuseumRoomPortal[] = [
    { id: "informatique", label: "INFORMATIQUE", doorX: 17 * 16 + 8, doorY: 13 * 16 + 8, destX: 7 * 16 + 8, destY: 10 * 16 + 8, color: 0x4f8fc8 },
    { id: "inventions", label: "INVENTIONS", doorX: 22 * 16 + 8, doorY: 13 * 16 + 8, destX: 22 * 16 + 8, destY: 16 * 16 + 8, color: 0x9b75b8 },
    { id: "pizza", label: "PIZZAS", doorX: 27 * 16 + 8, doorY: 13 * 16 + 8, destX: 37 * 16 + 8, destY: 10 * 16 + 8, color: 0xd99a42 },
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
    const { COLS, ROWS } = MAP_CONFIG;

    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const isNorthFrame = row <= 1;
        const isNorthWall = row === 2;
        const isSouthWall = row === ROWS - 1;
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
            this.addColliderTile(col, row, wallKey, isSouthWall ? 999 : 2);
          }
          continue;
        }

        // North gallery wall (row 2)
        if (isNorthWall) {
          if (col < MAP_CONFIG.CENTER_START_X) {
            const key = col % 3 === 0 ? "tile_wall_past_art" : "tile_wall_past";
            this.addColliderTile(col, row, key, 2);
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
        if (row === ROWS - 2 && col >= 21 && col <= 23) {
          this.addFloorTile(col, row, "tile_rug_entry");
          continue;
        }

        this.addFloorTile(col, row, this.pickWingFloor(col, row));
      }
    }

    // Short room header tags over the arches / halls (no long text in canvas)
    const tagStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: '"Press Start 2P", monospace',
      fontSize: "6px",
      color: "#f4ead5",
      backgroundColor: "#2b1d16",
      padding: { x: 4, y: 2 },
    };
    this.add.text(7.5 * 16, 3.2 * 16, "2006–2026 FONDATIONS", tagStyle).setOrigin(0.5).setDepth(5);
    this.add.text(22.5 * 16, 3.2 * 16, "HALL D'ACCUEIL", tagStyle).setOrigin(0.5).setDepth(5);
    this.add
      .text(37 * 16, 3.2 * 16, "2026–2046 SOLARPUNK", {
        ...tagStyle,
        color: "#ffd166",
        backgroundColor: "#1b4332",
      })
      .setOrigin(0.5)
      .setDepth(5);
  }

  private pickWingFloor(col: number, row: number): string {
    // Center corridor burgundy carpet connecting West <-> Hall <-> East
    if (row >= 9 && row <= 11 && col >= 12 && col <= 32) {
      return row === 9 || row === 11 ? "tile_carpet_gold" : "tile_carpet";
    }

    if (col < MAP_CONFIG.WEST_END_X) {
      if (col === 1 || row === 3 || row === MAP_CONFIG.ROWS - 2) {
        return "tile_stone_past";
      }
      return "tile_wood_past";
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

    // Cozy museum benches
    const benchCoords: Array<[number, number]> = [
      [7.5, 16],
      [18.5, 15.5],
      [26.5, 15.5],
    ];
    for (const [col, row] of benchCoords) {
      const bench = this.colliders.create(col * T, row * T, "prop_bench") as Phaser.Physics.Arcade.Image;
      bench.setSize(28, 10).setOffset(2, 4);
      bench.setDepth(row * T);
      bench.refreshBody();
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

    // Three-sector room roulette, placed on a wooden-and-brass pedestal in the hub.
    const wheelX = 26 * T + 8;
    const wheelY = 7 * T + 8;
    this.wheelContainer = this.add.container(wheelX, wheelY).setDepth(30);
    const wheelArt = this.add.graphics();
    const wheelColors = [0x4f8fc8, 0x9b75b8, 0xd99a42];
    for (let i = 0; i < 3; i++) {
      const start = Phaser.Math.DegToRad(-90 + i * 120);
      const end = Phaser.Math.DegToRad(-90 + (i + 1) * 120);
      const points: Phaser.Geom.Point[] = [new Phaser.Geom.Point(0, 0)];
      for (let step = 0; step <= 24; step++) {
        const angle = start + ((end - start) * step) / 24;
        points.push(new Phaser.Geom.Point(Math.cos(angle) * 39, Math.sin(angle) * 39));
      }
      wheelArt.fillStyle(wheelColors[i], 1);
      wheelArt.lineStyle(2, 0xf4ead5, 1);
      wheelArt.fillPoints(points, true);
      wheelArt.strokePoints(points, true);
    }
    wheelArt.lineStyle(4, 0x8c5a3c, 1);
    wheelArt.strokeCircle(0, 0, 41);
    wheelArt.fillStyle(0xf4ead5, 1);
    wheelArt.fillCircle(0, 0, 7);
    this.wheelContainer.add(wheelArt);
    const wheelLabels = ["INFO", "INVENTIONS", "PIZZAS"];
    wheelLabels.forEach((label, index) => {
      const angle = Phaser.Math.DegToRad(-30 + index * 120);
      const labelText = this.add.text(Math.cos(angle) * 24, Math.sin(angle) * 24, label, {
        fontFamily: '"Press Start 2P", monospace', fontSize: "4px", color: "#fffaf0",
        stroke: "#263b32", strokeThickness: 2, align: "center",
      }).setOrigin(0.5);
      this.wheelContainer.add(labelText);
    });
    const pointer = this.add.triangle(wheelX, wheelY - 49, 0, 0, 12, 0, 6, 11, 0xf4ead5);
    pointer.setStrokeStyle(2, 0x4b3828).setDepth(31);
    this.add.text(wheelX, wheelY + 49, "ROULETTE DES SALLES", {
      fontFamily: '"Press Start 2P", monospace', fontSize: "5px", color: "#f4ead5",
      backgroundColor: "#244b3b", padding: { x: 4, y: 3 },
    }).setOrigin(0.5).setDepth(31);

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
      const door = this.add.graphics().setPosition(portal.doorX, portal.doorY).setDepth(portal.doorY);
      door.fillStyle(0x244b3b, 1);
      door.fillRoundedRect(-13, -22, 26, 42, 5);
      door.lineStyle(2, portal.color, 1);
      door.strokeRoundedRect(-13, -22, 26, 42, 5);
      door.fillStyle(portal.color, 0.9);
      door.fillRoundedRect(-8, -17, 16, 32, 3);
      door.fillStyle(0xf4ead5, 1);
      door.fillCircle(5, 1, 1.5);
      this.add.text(portal.doorX, portal.doorY + 25, portal.label, {
        fontFamily: '"Press Start 2P", monospace', fontSize: "4px", color: "#f4ead5",
        backgroundColor: "#244b3b", padding: { x: 3, y: 2 },
      }).setOrigin(0.5).setDepth(portal.doorY + 1);
    }

    // Return markers are placed inside each exhibition wing.
    const returnPoints = [
      { x: 13 * 16 + 8, y: 10 * 16 + 8 },
      { x: 22 * 16 + 8, y: 18 * 16 + 8 },
      { x: 31 * 16 + 8, y: 10 * 16 + 8 },
    ];
    for (const point of returnPoints) {
      const marker = this.add.graphics().setPosition(point.x, point.y).setDepth(point.y);
      marker.fillStyle(0x244b3b, 0.95);
      marker.fillRoundedRect(-12, -15, 24, 30, 4);
      marker.lineStyle(2, 0x95d5b2, 1);
      marker.strokeRoundedRect(-12, -15, 24, 30, 4);
      marker.lineStyle(2, 0xf4ead5, 1);
      marker.lineBetween(-5, 0, 5, 0);
      marker.lineBetween(1, -4, 5, 0);
      marker.lineBetween(1, 4, 5, 0);
      this.add.text(point.x, point.y + 20, "RETOUR AU HALL", {
        fontFamily: '"Press Start 2P", monospace', fontSize: "4px", color: "#f4ead5",
        backgroundColor: "#244b3b", padding: { x: 3, y: 2 },
      }).setOrigin(0.5).setDepth(point.y + 1);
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

      const yearTag = this.add
        .text(worldX, worldY + 13, String(exhibit.year), {
          fontFamily: '"Press Start 2P", monospace',
          fontSize: "5px",
          color: "#f4ead5",
          backgroundColor: "#241914",
          padding: { x: 2, y: 1 },
        })
        .setOrigin(0.5)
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
    const roomH = MAP_CONFIG.ROWS * T;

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

  private drawTrixelTileTriangles(
    graphics: Phaser.GameObjects.Graphics,
    col: number,
    row: number,
    colors: [number, number, number, number]
  ): void {
    const T = MAP_CONFIG.TILE_SIZE;
    const sub = 2;
    const cell = T / sub;
    const baseX = col * T;
    const baseY = row * T;

    for (let r = 0; r < sub; r++) {
      for (let c = 0; c < sub; c++) {
        const x = baseX + c * cell;
        const y = baseY + r * cell;
        const idxA = (row * 3 + col + r * 2 + c) % colors.length;
        const idxB = (idxA + 1) % colors.length;
        const flip = (row + col + r + c) % 2 === 1;

        if (!flip) {
          graphics.fillStyle(colors[idxA], 1);
          graphics.fillTriangle(x, y, x + cell, y, x, y + cell);
          graphics.fillStyle(colors[idxB], 1);
          graphics.fillTriangle(x + cell, y, x + cell, y + cell, x, y + cell);
        } else {
          graphics.fillStyle(colors[idxA], 1);
          graphics.fillTriangle(x, y, x + cell, y, x + cell, y + cell);
          graphics.fillStyle(colors[idxB], 1);
          graphics.fillTriangle(x, y, x + cell, y + cell, x, y + cell);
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

    if (this.currentRoom === "hall") {
      const wheelX = 26 * 16 + 8;
      const wheelY = 7 * 16 + 8;
      const wheelDist = Phaser.Math.Distance.Between(this.player.x, this.player.y, wheelX, wheelY);
      if (wheelDist <= 58) {
        candidates.push({ target: { kind: "roulette", x: wheelX, y: wheelY - 54 }, dist: wheelDist });
      }
      for (const portal of this.roomPortals) {
        const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, portal.doorX, portal.doorY);
        if (dist <= 30) {
          candidates.push({ target: { kind: "portal", portal, x: portal.doorX, y: portal.doorY - 30 }, dist });
        }
      }
    } else {
      const returnPoint = this.getReturnPoint(this.currentRoom);
      const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, returnPoint.x, returnPoint.y);
      if (dist <= 30) {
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
    } else {
      this.modalManager.showQuickGuide(true);
    }
  }

  private getReturnPoint(room: MuseumRoomPortal["id"]): { x: number; y: number } {
    if (room === "informatique") return { x: 13 * 16 + 8, y: 10 * 16 + 8 };
    if (room === "inventions") return { x: 22 * 16 + 8, y: 18 * 16 + 8 };
    return { x: 31 * 16 + 8, y: 10 * 16 + 8 };
  }

  private spinRoomRoulette(): void {
    if (this.wheelSpinning || this.transitioning) return;
    this.wheelSpinning = true;
    this.player.setVelocity(0, 0);
    this.promptBubble.setVisible(false);
    const selectedIndex = Phaser.Math.Between(0, this.roomPortals.length - 1);
    const targetOffsets = [-60, -180, 60];
    const currentAngle = this.wheelContainer.angle;
    const desired = targetOffsets[selectedIndex];
    const correction = Phaser.Math.Wrap(desired - currentAngle, 0, 360);
    this.tweens.add({
      targets: this.wheelContainer,
      angle: currentAngle + 360 * 5 + correction,
      duration: 3600,
      ease: "Cubic.easeOut",
      onComplete: () => {
        this.wheelSpinning = false;
        this.enterRoom(this.roomPortals[selectedIndex]);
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
      fontFamily: '"Press Start 2P", monospace', fontSize: "9px", color: "#fffaf0",
      backgroundColor: "#244b3b", padding: { x: 9, y: 7 },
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
