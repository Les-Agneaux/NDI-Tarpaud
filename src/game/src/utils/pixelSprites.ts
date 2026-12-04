import Phaser from "phaser";

type PaletteMap = Record<string, string>;

function createCanvasTexture(
	scene: Phaser.Scene,
	key: string,
	width: number,
	height: number,
	draw: (ctx: CanvasRenderingContext2D) => void,
): void {
	if (scene.textures.exists(key)) return;
	const texture = scene.textures.createCanvas(key, width, height);
	if (!texture) return;
	const ctx = texture.getContext();
	ctx.imageSmoothingEnabled = false;
	draw(ctx);
	texture.refresh();
	texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
}

function createTrixelCanvasTexture(
	scene: Phaser.Scene,
	key: string,
	logicalWidth: number,
	logicalHeight: number,
	draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
	scale = 4,
): void {
	if (scene.textures.exists(key)) return;
	const w = logicalWidth * scale;
	const h = logicalHeight * scale;
	const texture = scene.textures.createCanvas(key, w, h);
	if (!texture) return;
	const ctx = texture.getContext();
	ctx.imageSmoothingEnabled = true;
	draw(ctx, w, h);
	texture.refresh();
	texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
}

export const TRIXEL_TILE_PALETTES: Record<
	string,
	[number, number, number, number]
> = {
	tile_wood_past: [0x76492e, 0x855336, 0x6a4027, 0x7d4e31],
	tile_wood_hall: [0x8c5a3c, 0x9c6747, 0x7e4f33, 0x946041],
	tile_carpet: [0x8e2a3b, 0x9f3144, 0x7b2231, 0xb5485b],
	tile_carpet_gold: [0x8e2a3b, 0xb5485b, 0xe9c46a, 0x9f3144],
	tile_stone_past: [0xb5a68e, 0xc6b79f, 0x9e8f79, 0xbfb19a],
	tile_solarpunk_floor: [0xe8e0cc, 0xf4efe2, 0xd8ceb6, 0xdfe9dc],
	tile_water_0: [0x4ecdc4, 0x70ded6, 0x37b6ad, 0x9ef2ec],
	tile_water_1: [0x37b6ad, 0x4ecdc4, 0x9ef2ec, 0x5ed7ce],
	tile_grass_lush: [0x3b8c52, 0x4ca666, 0x2d7341, 0x62bd7b],
	tile_grass_clover: [0x42995b, 0x56b370, 0x327d47, 0x8ee09e],
	tile_garden_path: [0xd9c59a, 0xe8d8b5, 0xc2ab7e, 0xc9d49d],
	tile_flower_bed_1: [0x3b7a4a, 0xfbbf24, 0x52b788, 0xc084fc],
	tile_flower_bed_2: [0x356e43, 0xfb7185, 0x4ca666, 0x60a5fa],
	tile_solar_panel: [0x1e3a8a, 0x2563eb, 0x172554, 0x60a5fa],
	tile_hedge_lush: [0x1b4332, 0x2d6a4f, 0x143325, 0x40916c],
	tile_museum_facade: [0xf4ead5, 0xdfd0b4, 0xc7b28a, 0x52b788],
	tile_greenhouse_glass: [0x7dd3fc, 0xbae6fd, 0x38bdf8, 0xe0f2fe],
	tile_floor_cyber: [0x1e293b, 0x26354d, 0x172030, 0x2d4a6e],
	tile_floor_bio: [0xdbe7d5, 0xe9f2e4, 0xc7d9bf, 0xb8d4b0],
	tile_floor_archi: [0xc98a63, 0xd69a74, 0xb57751, 0xe3b18d],
	tile_floor_bistro: [0xf3e8d2, 0xd96b43, 0xe6d5b8, 0xc45833],
	tile_rug_entry: [0x2d6a4f, 0x52b788, 0xffd166, 0x1b4332],
};

function drawPixelGrid(
	ctx: CanvasRenderingContext2D,
	rows: string[],
	palette: PaletteMap,
	offsetX = 0,
	offsetY = 0,
	pixelSize = 1,
): void {
	for (let y = 0; y < rows.length; y++) {
		const row = rows[y];
		for (let x = 0; x < row.length; x++) {
			const ch = row[x];
			if (ch === "." || ch === " ") continue;
			const color = palette[ch];
			if (!color) continue;
			ctx.fillStyle = color;
			ctx.fillRect(
				offsetX + x * pixelSize,
				offsetY + y * pixelSize,
				pixelSize,
				pixelSize,
			);
		}
	}
}

/** Splits a square cell into two triangular pixels (trixels) inspired by PlanetSmith. */
function drawTrixelCell(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	size: number,
	colorA: string,
	colorB: string,
	flipDiagonal: boolean,
): void {
	ctx.fillStyle = colorA;
	ctx.beginPath();
	if (!flipDiagonal) {
		ctx.moveTo(x, y);
		ctx.lineTo(x + size, y);
		ctx.lineTo(x, y + size);
	} else {
		ctx.moveTo(x, y);
		ctx.lineTo(x + size, y);
		ctx.lineTo(x + size, y + size);
	}
	ctx.closePath();
	ctx.fill();

	ctx.fillStyle = colorB;
	ctx.beginPath();
	if (!flipDiagonal) {
		ctx.moveTo(x + size, y);
		ctx.lineTo(x + size, y + size);
		ctx.lineTo(x, y + size);
	} else {
		ctx.moveTo(x, y);
		ctx.lineTo(x + size, y + size);
		ctx.lineTo(x, y + size);
	}
	ctx.closePath();
	ctx.fill();
}

/** Draws a tile tessellated with upright equilateral triangles (trixels). */
function drawTrixelMosaicTile(
	ctx: CanvasRenderingContext2D,
	colors: [string, string, string, string],
	sideLength = 24,
	tileSize = 64,
): void {
	const s = sideLength;
	const h = (s * Math.sqrt(3)) / 2;
	const rows = Math.ceil(tileSize / h) + 1;
	const cols = Math.ceil((tileSize * 2) / s) + 2;

	for (let r = 0; r < rows; r++) {
		const y0 = r * h;
		const y1 = y0 + h;
		const xOffset = r % 2 === 1 ? s / 2 : 0;

		for (let c = -1; c < cols; c++) {
			const x = c * (s / 2) + xOffset;
			const upright = (c + 100) % 2 === 0;
			const idx = (r * 3 + c + 100) % colors.length;
			ctx.fillStyle = colors[idx];
			ctx.beginPath();
			if (upright) {
				ctx.moveTo(x + s / 2, y0);
				ctx.lineTo(x + s, y1);
				ctx.lineTo(x, y1);
			} else {
				ctx.moveTo(x, y0);
				ctx.lineTo(x + s, y0);
				ctx.lineTo(x + s / 2, y1);
			}
			ctx.closePath();
			ctx.fill();
		}
	}
}

/** Adds triangular facet accents over a pixel sprite for the PlanetSmith trixel look. */
function overlayTrixelHighlights(
	ctx: CanvasRenderingContext2D,
	width: number,
	height: number,
	lightColor: string,
	shadowColor: string,
): void {
	const step = 4;
	for (let y = 2; y < height - 2; y += step) {
		for (let x = 2; x < width - 2; x += step) {
			const img = ctx.getImageData(x + 1, y + 1, 1, 1).data;
			if (img[3] < 40) continue;
			const isUpperLeft = x + y < (width + height) * 0.45;
			ctx.fillStyle = isUpperLeft ? lightColor : shadowColor;
			ctx.beginPath();
			if ((x / step + y / step) % 2 === 0) {
				ctx.moveTo(x, y);
				ctx.lineTo(x + step, y);
				ctx.lineTo(x, y + step);
			} else {
				ctx.moveTo(x + step, y);
				ctx.lineTo(x + step, y + step);
				ctx.lineTo(x, y + step);
			}
			ctx.closePath();
			ctx.fill();
		}
	}
}

function generateFloorAndWallTextures(scene: Phaser.Scene): void {
	// Warm parquet tiles (West & Hall)
	createCanvasTexture(scene, "tile_wood_past", 16, 16, (ctx) => {
		ctx.fillStyle = "#76492e";
		ctx.fillRect(0, 0, 16, 16);
		ctx.fillStyle = "#865436";
		ctx.fillRect(0, 0, 16, 3);
		ctx.fillRect(0, 8, 16, 3);
		ctx.fillStyle = "#5f3922";
		ctx.fillRect(0, 7, 16, 1);
		ctx.fillRect(0, 15, 16, 1);
		ctx.fillRect(7, 0, 1, 7);
		ctx.fillRect(15, 8, 1, 7);
	});

	createTrixelCanvasTexture(
		scene,
		"tile_wood_past_trixel",
		16,
		16,
		(ctx, w) => {
			drawTrixelMosaicTile(
				ctx,
				["#76492e", "#855336", "#6a4027", "#7d4e31"],
				w / 4,
				w,
			);
			ctx.fillStyle = "rgba(42, 24, 14, 0.35)";
			ctx.fillRect(0, Math.floor(w * 0.44), w, 2);
			ctx.fillRect(0, w - 2, w, 2);
		},
	);

	createCanvasTexture(scene, "tile_wood_hall", 16, 16, (ctx) => {
		ctx.fillStyle = "#8c5a3c";
		ctx.fillRect(0, 0, 16, 16);
		ctx.fillStyle = "#9c6747";
		ctx.fillRect(1, 1, 6, 6);
		ctx.fillRect(9, 9, 6, 6);
		ctx.fillStyle = "#73462c";
		ctx.fillRect(0, 7, 16, 1);
		ctx.fillRect(0, 15, 16, 1);
		ctx.fillRect(8, 0, 1, 8);
		ctx.fillRect(0, 8, 1, 8);
	});

	createTrixelCanvasTexture(
		scene,
		"tile_wood_hall_trixel",
		16,
		16,
		(ctx, w) => {
			drawTrixelMosaicTile(
				ctx,
				["#8c5a3c", "#9c6747", "#7e4f33", "#946041"],
				w / 4,
				w,
			);
			ctx.fillStyle = "rgba(75, 42, 24, 0.3)";
			ctx.fillRect(0, Math.floor(w * 0.44), w, 2);
			ctx.fillRect(0, w - 2, w, 2);
		},
	);

	// Burgundy carpet
	createCanvasTexture(scene, "tile_carpet", 16, 16, (ctx) => {
		ctx.fillStyle = "#8e2a3b";
		ctx.fillRect(0, 0, 16, 16);
		ctx.fillStyle = "#a13346";
		ctx.fillRect(2, 2, 4, 4);
		ctx.fillRect(10, 10, 4, 4);
		ctx.fillStyle = "#741f2e";
		ctx.fillRect(10, 2, 4, 4);
		ctx.fillRect(2, 10, 4, 4);
	});

	createTrixelCanvasTexture(scene, "tile_carpet_trixel", 16, 16, (ctx, w) => {
		drawTrixelMosaicTile(
			ctx,
			["#8e2a3b", "#9f3144", "#7b2231", "#b5485b"],
			w / 4,
			w,
		);
		ctx.fillStyle = "rgba(233, 196, 106, 0.25)";
		const c = w / 2;
		ctx.beginPath();
		ctx.moveTo(c, c - 6);
		ctx.lineTo(c + 6, c + 4);
		ctx.lineTo(c - 6, c + 4);
		ctx.closePath();
		ctx.fill();
	});

	createCanvasTexture(scene, "tile_carpet_gold", 16, 16, (ctx) => {
		ctx.fillStyle = "#8e2a3b";
		ctx.fillRect(0, 0, 16, 16);
		ctx.fillStyle = "#e9c46a";
		ctx.fillRect(0, 0, 16, 2);
		ctx.fillRect(0, 14, 16, 2);
		ctx.fillStyle = "#ffd166";
		ctx.fillRect(3, 7, 2, 2);
		ctx.fillRect(11, 7, 2, 2);
	});

	// Stone museum border (West)
	createCanvasTexture(scene, "tile_stone_past", 16, 16, (ctx) => {
		ctx.fillStyle = "#b5a68e";
		ctx.fillRect(0, 0, 16, 16);
		ctx.fillStyle = "#c8b9a1";
		ctx.fillRect(1, 1, 6, 6);
		ctx.fillRect(9, 9, 6, 6);
		ctx.fillStyle = "#8f806b";
		ctx.fillRect(0, 7, 16, 1);
		ctx.fillRect(7, 0, 1, 16);
	});

	createTrixelCanvasTexture(
		scene,
		"tile_stone_past_trixel",
		16,
		16,
		(ctx, w) => {
			drawTrixelMosaicTile(
				ctx,
				["#b5a68e", "#c6b79f", "#9e8f79", "#bfb19a"],
				w / 4,
				w,
			);
		},
	);

	// Solarpunk floor (East wing)
	createCanvasTexture(scene, "tile_solarpunk_floor", 16, 16, (ctx) => {
		ctx.fillStyle = "#e8e0cc";
		ctx.fillRect(0, 0, 16, 16);
		ctx.fillStyle = "#f2ecdc";
		ctx.fillRect(1, 1, 14, 6);
		ctx.fillRect(1, 9, 14, 6);
		ctx.fillStyle = "#cbbda0";
		ctx.fillRect(0, 7, 16, 1);
		ctx.fillRect(0, 15, 16, 1);
		ctx.fillStyle = "#95d5b2";
		ctx.fillRect(14, 14, 2, 2);
	});

	createTrixelCanvasTexture(
		scene,
		"tile_solarpunk_floor_trixel",
		16,
		16,
		(ctx, w) => {
			drawTrixelMosaicTile(
				ctx,
				["#e8e0cc", "#f4efe2", "#d8ceb6", "#dfe9dc"],
				w / 4,
				w,
			);
		},
	);

	// Turquoise canal water (2 animation frames + trixel versions)
	for (let frame = 0; frame < 2; frame++) {
		createCanvasTexture(scene, `tile_water_${frame}`, 16, 16, (ctx) => {
			ctx.fillStyle = "#4ecdc4";
			ctx.fillRect(0, 0, 16, 16);
			ctx.fillStyle = "#2b9e96";
			ctx.fillRect(0, 0, 16, 2);
			ctx.fillStyle = "#a8f5ef";
			const shift = frame * 4;
			ctx.fillRect((2 + shift) % 12, 5, 4, 1);
			ctx.fillRect((8 - shift + 12) % 12, 11, 5, 1);
		});

		createTrixelCanvasTexture(
			scene,
			`tile_water_${frame}_trixel`,
			16,
			16,
			(ctx, w) => {
				const cols: [string, string, string, string] =
					frame === 0
						? ["#4ecdc4", "#70ded6", "#37b6ad", "#9ef2ec"]
						: ["#37b6ad", "#4ecdc4", "#9ef2ec", "#5ed7ce"];
				drawTrixelMosaicTile(ctx, cols, w / 4, w);
			},
		);
	}

	// Walls
	createCanvasTexture(scene, "tile_wall_past", 16, 16, (ctx) => {
		ctx.fillStyle = "#dfd0b4";
		ctx.fillRect(0, 0, 16, 10);
		ctx.fillStyle = "#c9b693";
		ctx.fillRect(0, 9, 16, 1);
		ctx.fillStyle = "#5c3924";
		ctx.fillRect(0, 10, 16, 6);
		ctx.fillStyle = "#472a18";
		ctx.fillRect(0, 15, 16, 1);
		ctx.fillStyle = "#774b30";
		ctx.fillRect(2, 11, 5, 3);
		ctx.fillRect(9, 11, 5, 3);
	});

	createCanvasTexture(scene, "tile_wall_past_art", 16, 16, (ctx) => {
		ctx.fillStyle = "#dfd0b4";
		ctx.fillRect(0, 0, 16, 10);
		ctx.fillStyle = "#5c3924";
		ctx.fillRect(0, 10, 16, 6);
		// Framed mini artwork
		ctx.fillStyle = "#c79a42";
		ctx.fillRect(3, 2, 10, 7);
		ctx.fillStyle = "#2b4560";
		ctx.fillRect(4, 3, 8, 5);
		ctx.fillStyle = "#f4c95d";
		ctx.fillRect(5, 4, 3, 2);
		ctx.fillStyle = "#52b788";
		ctx.fillRect(4, 6, 8, 2);
	});

	createCanvasTexture(scene, "tile_wall_hall", 16, 16, (ctx) => {
		ctx.fillStyle = "#f4ead5";
		ctx.fillRect(0, 0, 16, 10);
		ctx.fillStyle = "#d9c9a8";
		ctx.fillRect(0, 9, 16, 1);
		ctx.fillStyle = "#8c5a3c";
		ctx.fillRect(0, 10, 16, 6);
		ctx.fillStyle = "#ffd166";
		ctx.fillRect(7, 4, 2, 3);
	});

	createCanvasTexture(scene, "tile_wall_hall_vitrine", 16, 16, (ctx) => {
		ctx.fillStyle = "#f4ead5";
		ctx.fillRect(0, 0, 16, 10);
		ctx.fillStyle = "#8c5a3c";
		ctx.fillRect(0, 10, 16, 6);
		// Illuminated vitrine
		ctx.fillStyle = "#5c3a24";
		ctx.fillRect(2, 1, 12, 9);
		ctx.fillStyle = "#bde0fe";
		ctx.fillRect(3, 2, 10, 7);
		ctx.fillStyle = "#ffd166";
		ctx.fillRect(4, 2, 8, 1);
		ctx.fillStyle = "#e07a5f";
		ctx.fillRect(7, 5, 3, 3);
	});

	createCanvasTexture(scene, "tile_wall_future", 16, 16, (ctx) => {
		ctx.fillStyle = "#f8f6ef";
		ctx.fillRect(0, 0, 16, 10);
		ctx.fillStyle = "#c7b28a";
		ctx.fillRect(0, 10, 16, 6);
		// Golden glass skylight window
		ctx.fillStyle = "#ffd166";
		ctx.fillRect(2, 1, 12, 8);
		ctx.fillStyle = "#9be7e2";
		ctx.fillRect(3, 2, 10, 6);
		ctx.fillStyle = "#ffffff";
		ctx.fillRect(4, 3, 2, 4);
	});

	createCanvasTexture(scene, "tile_wall_future_vine", 16, 16, (ctx) => {
		ctx.fillStyle = "#f8f6ef";
		ctx.fillRect(0, 0, 16, 10);
		ctx.fillStyle = "#c7b28a";
		ctx.fillRect(0, 10, 16, 6);
		// Pixel hanging vines
		ctx.fillStyle = "#2d6a4f";
		ctx.fillRect(2, 0, 2, 12);
		ctx.fillRect(11, 0, 2, 9);
		ctx.fillStyle = "#52b788";
		ctx.fillRect(1, 3, 4, 3);
		ctx.fillRect(10, 2, 4, 3);
		ctx.fillRect(4, 8, 3, 3);
		ctx.fillStyle = "#95d5b2";
		ctx.fillRect(2, 4, 2, 2);
		ctx.fillStyle = "#ffd166";
		ctx.fillRect(12, 6, 2, 2);
	});

	createCanvasTexture(scene, "tile_arch_pillar", 16, 16, (ctx) => {
		ctx.fillStyle = "#d9ccb4";
		ctx.fillRect(1, 0, 14, 16);
		ctx.fillStyle = "#f4ead5";
		ctx.fillRect(3, 1, 10, 14);
		ctx.fillStyle = "#8c5a3c";
		ctx.fillRect(2, 13, 12, 3);
	});

	createCanvasTexture(scene, "tile_arch_vine", 16, 16, (ctx) => {
		ctx.fillStyle = "#e7dfd0";
		ctx.fillRect(1, 0, 14, 16);
		ctx.fillStyle = "#2d6a4f";
		ctx.fillRect(2, 1, 4, 10);
		ctx.fillStyle = "#52b788";
		ctx.fillRect(1, 3, 5, 4);
		ctx.fillRect(10, 6, 4, 4);
		ctx.fillStyle = "#ffd166";
		ctx.fillRect(3, 9, 2, 2);
		ctx.fillStyle = "#c7b28a";
		ctx.fillRect(2, 13, 12, 3);
	});

	createCanvasTexture(scene, "tile_rug_entry", 16, 16, (ctx) => {
		ctx.fillStyle = "#8c5a3c";
		ctx.fillRect(0, 0, 16, 16);
		ctx.fillStyle = "#2d6a4f";
		ctx.fillRect(1, 3, 14, 10);
		ctx.fillStyle = "#ffd166";
		ctx.fillRect(2, 4, 12, 8);
		ctx.fillStyle = "#52b788";
		ctx.fillRect(3, 5, 10, 6);
	});

	// --- Solarpunk Outdoor Garden & Museum Exterior Tiles ---
	createCanvasTexture(scene, "tile_grass_lush", 16, 16, (ctx) => {
		ctx.fillStyle = "#3b8c52";
		ctx.fillRect(0, 0, 16, 16);
		ctx.fillStyle = "#4ca666";
		ctx.fillRect(2, 2, 2, 3);
		ctx.fillRect(10, 6, 2, 3);
		ctx.fillRect(5, 12, 2, 2);
		ctx.fillStyle = "#62bd7b";
		ctx.fillRect(3, 2, 1, 2);
		ctx.fillRect(11, 6, 1, 2);
		ctx.fillStyle = "#2d7341";
		ctx.fillRect(13, 12, 2, 2);
		ctx.fillRect(7, 3, 1, 2);
	});

	createCanvasTexture(scene, "tile_grass_clover", 16, 16, (ctx) => {
		ctx.fillStyle = "#42995b";
		ctx.fillRect(0, 0, 16, 16);
		ctx.fillStyle = "#56b370";
		ctx.fillRect(2, 4, 3, 3);
		ctx.fillRect(10, 10, 3, 3);
		ctx.fillStyle = "#8ee09e";
		ctx.fillRect(3, 5, 1, 1);
		ctx.fillRect(11, 11, 1, 1);
		// Tiny golden buttercups
		ctx.fillStyle = "#ffd166";
		ctx.fillRect(12, 3, 2, 2);
		ctx.fillRect(4, 12, 2, 2);
	});

	createCanvasTexture(scene, "tile_garden_path", 16, 16, (ctx) => {
		ctx.fillStyle = "#8ab17d";
		ctx.fillRect(0, 0, 16, 16);
		ctx.fillStyle = "#d9c59a";
		ctx.fillRect(1, 1, 6, 6);
		ctx.fillRect(9, 1, 6, 7);
		ctx.fillRect(1, 9, 7, 6);
		ctx.fillRect(10, 10, 5, 5);
		ctx.fillStyle = "#efe3c6";
		ctx.fillRect(2, 2, 4, 2);
		ctx.fillRect(10, 2, 4, 2);
		ctx.fillRect(2, 10, 4, 2);
		ctx.fillStyle = "#bfa77a";
		ctx.fillRect(1, 6, 6, 1);
		ctx.fillRect(9, 7, 6, 1);
	});

	createCanvasTexture(scene, "tile_flower_bed_1", 16, 16, (ctx) => {
		ctx.fillStyle = "#2f6b3f";
		ctx.fillRect(0, 0, 16, 16);
		ctx.fillStyle = "#52b788";
		ctx.fillRect(1, 2, 4, 4);
		ctx.fillRect(9, 8, 5, 5);
		ctx.fillRect(3, 10, 4, 4);
		// Marigolds & lavender
		ctx.fillStyle = "#fbbf24";
		ctx.fillRect(2, 2, 3, 3);
		ctx.fillRect(11, 10, 3, 3);
		ctx.fillStyle = "#fff7ed";
		ctx.fillRect(3, 3, 1, 1);
		ctx.fillStyle = "#c084fc";
		ctx.fillRect(10, 2, 3, 4);
		ctx.fillRect(4, 11, 2, 2);
	});

	createCanvasTexture(scene, "tile_flower_bed_2", 16, 16, (ctx) => {
		ctx.fillStyle = "#2d633c";
		ctx.fillRect(0, 0, 16, 16);
		ctx.fillStyle = "#4ca666";
		ctx.fillRect(2, 1, 5, 4);
		ctx.fillRect(8, 9, 6, 5);
		// Poppies & bluebells
		ctx.fillStyle = "#fb7185";
		ctx.fillRect(3, 2, 3, 3);
		ctx.fillRect(10, 10, 3, 3);
		ctx.fillStyle = "#60a5fa";
		ctx.fillRect(11, 2, 3, 3);
		ctx.fillRect(2, 10, 3, 3);
		ctx.fillStyle = "#fef08a";
		ctx.fillRect(4, 3, 1, 1);
		ctx.fillRect(11, 11, 1, 1);
	});

	// --- Themed Exhibition Room Tiles ---
	createCanvasTexture(scene, "tile_floor_cyber", 16, 16, (ctx) => {
		ctx.fillStyle = "#1e293b";
		ctx.fillRect(0, 0, 16, 16);
		ctx.fillStyle = "#26354d";
		ctx.fillRect(1, 1, 14, 14);
		ctx.fillStyle = "#172030";
		ctx.fillRect(0, 15, 16, 1);
		ctx.fillRect(15, 0, 1, 16);
		// Subtle optical-fiber traces
		ctx.fillStyle = "#38bdf8";
		ctx.fillRect(3, 7, 10, 1);
		ctx.fillRect(7, 3, 1, 10);
		ctx.fillStyle = "#a5f3fc";
		ctx.fillRect(7, 7, 2, 2);
	});

	createCanvasTexture(scene, "tile_wall_cyber", 16, 16, (ctx) => {
		ctx.fillStyle = "#0f172a";
		ctx.fillRect(0, 0, 16, 11);
		ctx.fillStyle = "#334155";
		ctx.fillRect(0, 11, 16, 5);
		ctx.fillStyle = "#1e3a5f";
		ctx.fillRect(2, 2, 12, 7);
		ctx.fillStyle = "#38bdf8";
		ctx.fillRect(3, 3, 6, 1);
		ctx.fillRect(3, 5, 9, 1);
		ctx.fillStyle = "#34d399";
		ctx.fillRect(3, 7, 4, 1);
	});

	createCanvasTexture(scene, "tile_floor_bio", 16, 16, (ctx) => {
		ctx.fillStyle = "#dbe7d5";
		ctx.fillRect(0, 0, 16, 16);
		ctx.fillStyle = "#e9f2e4";
		ctx.fillRect(1, 1, 6, 6);
		ctx.fillRect(9, 9, 6, 6);
		ctx.fillStyle = "#b8d4b0";
		ctx.fillRect(0, 7, 16, 1);
		ctx.fillRect(7, 0, 1, 16);
		ctx.fillStyle = "#52b788";
		ctx.fillRect(12, 3, 2, 2);
	});

	createCanvasTexture(scene, "tile_wall_bio", 16, 16, (ctx) => {
		ctx.fillStyle = "#e6efe0";
		ctx.fillRect(0, 0, 16, 10);
		ctx.fillStyle = "#95b89a";
		ctx.fillRect(0, 10, 16, 6);
		ctx.fillStyle = "#2d6a4f";
		ctx.fillRect(3, 0, 2, 12);
		ctx.fillStyle = "#52b788";
		ctx.fillRect(2, 3, 4, 3);
		ctx.fillRect(10, 2, 4, 4);
	});

	createCanvasTexture(scene, "tile_floor_archi", 16, 16, (ctx) => {
		ctx.fillStyle = "#c98a63";
		ctx.fillRect(0, 0, 16, 16);
		ctx.fillStyle = "#d69a74";
		ctx.fillRect(1, 1, 6, 6);
		ctx.fillRect(9, 9, 6, 6);
		ctx.fillStyle = "#a86c48";
		ctx.fillRect(0, 7, 16, 1);
		ctx.fillRect(7, 0, 1, 16);
	});

	createCanvasTexture(scene, "tile_wall_archi", 16, 16, (ctx) => {
		ctx.fillStyle = "#f4ead5";
		ctx.fillRect(0, 0, 16, 10);
		ctx.fillStyle = "#8c5a3c";
		ctx.fillRect(0, 10, 16, 6);
		// Blueprint poster on wall
		ctx.fillStyle = "#1d4ed8";
		ctx.fillRect(3, 2, 10, 6);
		ctx.fillStyle = "#bfdbfe";
		ctx.fillRect(4, 3, 8, 1);
		ctx.fillRect(4, 5, 5, 2);
	});

	createCanvasTexture(scene, "tile_floor_bistro", 16, 16, (ctx) => {
		ctx.fillStyle = "#f3e8d2";
		ctx.fillRect(0, 0, 8, 8);
		ctx.fillRect(8, 8, 8, 8);
		ctx.fillStyle = "#d96b43";
		ctx.fillRect(8, 0, 8, 8);
		ctx.fillRect(0, 8, 8, 8);
	});

	createCanvasTexture(scene, "tile_wall_bistro", 16, 16, (ctx) => {
		ctx.fillStyle = "#b55239";
		ctx.fillRect(0, 0, 16, 11);
		ctx.fillStyle = "#e6d5b8";
		ctx.fillRect(0, 4, 16, 1);
		ctx.fillRect(0, 9, 16, 1);
		ctx.fillStyle = "#6a4129";
		ctx.fillRect(0, 11, 16, 5);
	});

	// Glowing server rack prop (16x24)
	createCanvasTexture(scene, "prop_server_rack", 16, 24, (ctx) => {
		ctx.fillStyle = "#0f172a";
		ctx.fillRect(2, 1, 12, 22);
		ctx.fillStyle = "#1e293b";
		ctx.fillRect(3, 2, 10, 20);
		ctx.fillStyle = "#38bdf8";
		ctx.fillRect(4, 4, 6, 2);
		ctx.fillRect(4, 9, 6, 2);
		ctx.fillStyle = "#34d399";
		ctx.fillRect(11, 4, 1, 2);
		ctx.fillRect(11, 14, 1, 2);
		ctx.fillStyle = "#fbbf24";
		ctx.fillRect(4, 14, 5, 2);
	});

	// Santé & Vivant: Lab desk with microscope & vials (24x16)
	createCanvasTexture(scene, "prop_lab_desk", 24, 16, (ctx) => {
		ctx.fillStyle = "#6a4129";
		ctx.fillRect(1, 7, 22, 8);
		ctx.fillStyle = "#8c5a3c";
		ctx.fillRect(2, 7, 20, 4);
		ctx.fillStyle = "#4b2d1b";
		ctx.fillRect(2, 11, 3, 5);
		ctx.fillRect(19, 11, 3, 5);
		// Microscope
		ctx.fillStyle = "#cbd5e1";
		ctx.fillRect(5, 2, 3, 5);
		ctx.fillRect(4, 6, 6, 2);
		ctx.fillStyle = "#38bdf8";
		ctx.fillRect(6, 1, 2, 2);
		// Glowing bio-vials
		ctx.fillStyle = "#34d399";
		ctx.fillRect(14, 3, 2, 4);
		ctx.fillStyle = "#fb7185";
		ctx.fillRect(18, 4, 2, 3);
	});

	// Santé & Vivant: Bio-aquarium / coral tank (16x24)
	createCanvasTexture(scene, "prop_bio_tank", 16, 24, (ctx) => {
		ctx.fillStyle = "#334155";
		ctx.fillRect(2, 1, 12, 22);
		ctx.fillStyle = "#0ea5e9";
		ctx.fillRect(3, 3, 10, 15);
		ctx.fillStyle = "#38bdf8";
		ctx.fillRect(4, 4, 8, 12);
		ctx.fillStyle = "#34d399";
		ctx.fillRect(5, 11, 3, 5);
		ctx.fillStyle = "#fb7185";
		ctx.fillRect(9, 12, 2, 4);
		ctx.fillStyle = "#e0f2fe";
		ctx.fillRect(5, 6, 1, 2);
		ctx.fillRect(9, 8, 1, 1);
	});

	// Architecture: Drafting table with Solarpunk blueprint (24x16)
	createCanvasTexture(scene, "prop_drafting_table", 24, 16, (ctx) => {
		ctx.fillStyle = "#7c4d2b";
		ctx.fillRect(2, 10, 3, 6);
		ctx.fillRect(19, 10, 3, 6);
		ctx.fillStyle = "#b45309";
		ctx.fillRect(1, 3, 22, 8);
		ctx.fillStyle = "#1d4ed8";
		ctx.fillRect(3, 4, 18, 6);
		ctx.fillStyle = "#bfdbfe";
		ctx.fillRect(5, 5, 10, 1);
		ctx.fillRect(5, 7, 6, 2);
		ctx.fillStyle = "#fde68a";
		ctx.fillRect(17, 5, 2, 4);
	});

	// Architecture: Miniature green-building maquette (24x16)
	createCanvasTexture(scene, "prop_city_model", 24, 16, (ctx) => {
		ctx.fillStyle = "#52b788";
		ctx.fillRect(1, 9, 22, 6);
		ctx.fillStyle = "#2d6a4f";
		ctx.fillRect(2, 13, 20, 2);
		// Mini green towers
		ctx.fillStyle = "#f4ead5";
		ctx.fillRect(4, 4, 5, 7);
		ctx.fillRect(11, 2, 6, 9);
		ctx.fillStyle = "#38bdf8";
		ctx.fillRect(12, 4, 4, 5);
		ctx.fillStyle = "#52b788";
		ctx.fillRect(4, 3, 5, 2);
		ctx.fillRect(11, 1, 6, 2);
		ctx.fillRect(18, 6, 3, 5);
	});

	// Gastronomie: Brick & solar-copper pizza oven (24x24)
	createCanvasTexture(scene, "prop_pizza_oven", 24, 24, (ctx) => {
		ctx.fillStyle = "#9a3412";
		ctx.fillRect(2, 4, 20, 18);
		ctx.fillStyle = "#c2410c";
		ctx.fillRect(4, 2, 16, 18);
		// Chimney
		ctx.fillStyle = "#7c2d12";
		ctx.fillRect(10, 0, 4, 4);
		// Glowing oven arch
		ctx.fillStyle = "#1e293b";
		ctx.fillRect(7, 11, 10, 9);
		ctx.fillStyle = "#f97316";
		ctx.fillRect(8, 13, 8, 6);
		ctx.fillStyle = "#fde047";
		ctx.fillRect(10, 15, 4, 3);
	});

	// Gastronomie: Checkered bistro table with pizza (24x16)
	createCanvasTexture(scene, "prop_bistro_table", 24, 16, (ctx) => {
		ctx.fillStyle = "#6a4129";
		ctx.fillRect(10, 10, 4, 6);
		ctx.fillStyle = "#f8fafc";
		ctx.fillRect(2, 4, 20, 7);
		ctx.fillStyle = "#ef4444";
		ctx.fillRect(2, 4, 5, 3);
		ctx.fillRect(12, 4, 5, 3);
		ctx.fillRect(7, 7, 5, 4);
		ctx.fillRect(17, 7, 5, 4);
		// Pixel pizza on plate
		ctx.fillStyle = "#fbbf24";
		ctx.fillRect(9, 5, 6, 4);
		ctx.fillStyle = "#dc2626";
		ctx.fillRect(10, 6, 4, 2);
	});

	createCanvasTexture(scene, "tile_solar_panel", 16, 16, (ctx) => {
		ctx.fillStyle = "#3b8c52";
		ctx.fillRect(0, 0, 16, 16);
		// Timber support stand
		ctx.fillStyle = "#7c4d2b";
		ctx.fillRect(3, 12, 2, 4);
		ctx.fillRect(11, 12, 2, 4);
		// Silver frame
		ctx.fillStyle = "#cbd5e1";
		ctx.fillRect(1, 2, 14, 11);
		// Deep blue photovoltaic cells
		ctx.fillStyle = "#172554";
		ctx.fillRect(2, 3, 12, 9);
		ctx.fillStyle = "#1e40af";
		ctx.fillRect(2, 3, 5, 4);
		ctx.fillRect(9, 3, 5, 4);
		ctx.fillRect(2, 8, 5, 4);
		ctx.fillRect(9, 8, 5, 4);
		// Grid lines & sun reflection
		ctx.fillStyle = "#93c5fd";
		ctx.fillRect(7, 3, 1, 9);
		ctx.fillRect(2, 7, 12, 1);
		ctx.fillStyle = "#fef08a";
		ctx.fillRect(3, 4, 2, 1);
		ctx.fillRect(10, 9, 2, 1);
	});

	createCanvasTexture(scene, "tile_hedge_lush", 16, 16, (ctx) => {
		ctx.fillStyle = "#1b4332";
		ctx.fillRect(0, 0, 16, 16);
		ctx.fillStyle = "#2d6a4f";
		ctx.fillRect(1, 1, 14, 12);
		ctx.fillStyle = "#40916c";
		ctx.fillRect(2, 2, 5, 4);
		ctx.fillRect(9, 3, 5, 4);
		ctx.fillRect(4, 7, 7, 4);
		// Tiny hedge blossoms
		ctx.fillStyle = "#fde68a";
		ctx.fillRect(4, 3, 2, 2);
		ctx.fillRect(11, 8, 2, 2);
	});

	createCanvasTexture(scene, "tile_museum_facade", 16, 16, (ctx) => {
		ctx.fillStyle = "#f4ead5";
		ctx.fillRect(0, 0, 16, 12);
		ctx.fillStyle = "#8c5a3c";
		ctx.fillRect(0, 0, 2, 16);
		ctx.fillRect(14, 0, 2, 16);
		ctx.fillStyle = "#c7b28a";
		ctx.fillRect(0, 12, 16, 4);
		// Climbing ivy
		ctx.fillStyle = "#2d6a4f";
		ctx.fillRect(3, 0, 2, 9);
		ctx.fillStyle = "#52b788";
		ctx.fillRect(2, 2, 4, 3);
		ctx.fillRect(10, 5, 4, 3);
	});

	createCanvasTexture(scene, "tile_greenhouse_glass", 16, 16, (ctx) => {
		ctx.fillStyle = "#92623a";
		ctx.fillRect(0, 0, 16, 16);
		ctx.fillStyle = "#38bdf8";
		ctx.fillRect(2, 2, 12, 12);
		ctx.fillStyle = "#bae6fd";
		ctx.fillRect(3, 3, 4, 9);
		ctx.fillStyle = "#e0f2fe";
		ctx.fillRect(4, 4, 2, 6);
		ctx.fillStyle = "#52b788";
		ctx.fillRect(8, 8, 5, 5);
		ctx.fillStyle = "#ffd166";
		ctx.fillRect(0, 0, 16, 2);
	});

	// Solarpunk Tree (24x32)
	createCanvasTexture(scene, "prop_solar_tree", 24, 32, (ctx) => {
		// Trunk
		ctx.fillStyle = "#6a4129";
		ctx.fillRect(9, 18, 6, 12);
		ctx.fillStyle = "#8c5a3c";
		ctx.fillRect(10, 19, 3, 10);
		// Canopy shadow & layers
		ctx.fillStyle = "#1b4332";
		ctx.fillRect(3, 5, 18, 15);
		ctx.fillRect(5, 2, 14, 18);
		ctx.fillStyle = "#2d6a4f";
		ctx.fillRect(4, 4, 16, 13);
		ctx.fillStyle = "#52b788";
		ctx.fillRect(6, 3, 12, 9);
		ctx.fillStyle = "#95d5b2";
		ctx.fillRect(8, 4, 6, 4);
		// Golden bioluminescent blossoms
		ctx.fillStyle = "#ffd166";
		ctx.fillRect(6, 9, 2, 2);
		ctx.fillRect(15, 7, 2, 2);
		ctx.fillRect(11, 13, 2, 2);
	});

	// Solarpunk Fountain (32x32)
	createCanvasTexture(scene, "prop_fountain", 32, 32, (ctx) => {
		ctx.fillStyle = "#94a3b8";
		ctx.fillRect(2, 10, 28, 18);
		ctx.fillStyle = "#e2e8f0";
		ctx.fillRect(4, 12, 24, 14);
		ctx.fillStyle = "#2b9e96";
		ctx.fillRect(5, 13, 22, 12);
		ctx.fillStyle = "#4ecdc4";
		ctx.fillRect(6, 14, 20, 10);
		// Center pedestal & water spout
		ctx.fillStyle = "#f4ead5";
		ctx.fillRect(13, 8, 6, 12);
		ctx.fillStyle = "#a8f5ef";
		ctx.fillRect(14, 3, 4, 6);
		ctx.fillRect(11, 5, 3, 2);
		ctx.fillRect(18, 5, 3, 2);
	});

	// Solar Pergola (32x24)
	createCanvasTexture(scene, "prop_pergola_solar", 32, 24, (ctx) => {
		ctx.fillStyle = "#6a4129";
		ctx.fillRect(2, 8, 3, 15);
		ctx.fillRect(27, 8, 3, 15);
		ctx.fillStyle = "#cbd5e1";
		ctx.fillRect(1, 2, 30, 8);
		ctx.fillStyle = "#1e3a8a";
		ctx.fillRect(2, 3, 28, 6);
		ctx.fillStyle = "#60a5fa";
		ctx.fillRect(8, 3, 1, 6);
		ctx.fillRect(16, 3, 1, 6);
		ctx.fillRect(24, 3, 1, 6);
		ctx.fillStyle = "#52b788";
		ctx.fillRect(2, 10, 4, 5);
		ctx.fillRect(26, 10, 4, 5);
	});

	// Micro Wind Turbine (24x32)
	createCanvasTexture(scene, "prop_wind_turbine", 24, 32, (ctx) => {
		ctx.fillStyle = "#cbd5e1";
		ctx.fillRect(11, 12, 2, 18);
		ctx.fillStyle = "#94a3b8";
		ctx.fillRect(9, 28, 6, 3);
		// Blades
		ctx.fillStyle = "#f8fafc";
		ctx.fillRect(11, 2, 2, 10);
		ctx.fillRect(4, 10, 7, 2);
		ctx.fillRect(13, 10, 7, 2);
		ctx.fillStyle = "#34d399";
		ctx.fillRect(10, 9, 4, 4);
	});

	// Potted plant (16x20)
	createCanvasTexture(scene, "prop_plant", 16, 20, (ctx) => {
		const map = [
			"......gg.gg.....",
			"....ggLLgLLgg...",
			"...gLLGGGGLLg...",
			"..gLGDDDDDDGLg..",
			"...gGGDDDDGGg...",
			"....gggggggg....",
			"......gggg......",
			".....tttttt.....",
			"....tTTTTTTt....",
			"....tmmmmmmt....",
			".....tmmmmt.....",
			".....tttttt.....",
		];
		drawPixelGrid(
			ctx,
			map,
			{
				g: "#2d6a4f",
				G: "#52b788",
				L: "#95d5b2",
				D: "#1b4332",
				t: "#9e5134",
				T: "#c86d49",
				m: "#7f3f26",
			},
			0,
			5,
		);
	});

	// Museum bench (32x16)
	createCanvasTexture(scene, "prop_bench", 32, 16, (ctx) => {
		ctx.fillStyle = "#5c3924";
		ctx.fillRect(2, 4, 28, 8);
		ctx.fillStyle = "#8c5a3c";
		ctx.fillRect(3, 5, 26, 5);
		ctx.fillStyle = "#a6704e";
		ctx.fillRect(4, 6, 24, 2);
		ctx.fillStyle = "#3f2414";
		ctx.fillRect(4, 12, 4, 3);
		ctx.fillRect(24, 12, 4, 3);
	});

	// Progress board (24x24)
	createCanvasTexture(scene, "prop_board", 24, 24, (ctx) => {
		ctx.fillStyle = "#5c3924";
		ctx.fillRect(2, 2, 20, 16);
		ctx.fillStyle = "#f4ead5";
		ctx.fillRect(4, 4, 16, 12);
		ctx.fillStyle = "#2d6a4f";
		ctx.fillRect(5, 5, 14, 3);
		ctx.fillStyle = "#8c5a3c";
		ctx.fillRect(7, 18, 2, 5);
		ctx.fillRect(15, 18, 2, 5);
	});
}

function generateCharacterTextures(scene: Phaser.Scene): void {
	const playerPalette: PaletteMap = {
		h: "#2d6a4f", // green explorer beret
		H: "#52b788",
		s: "#ffd6b0", // skin
		e: "#1f2937", // eyes / hair / boots
		c: "#f4ead5", // cream shirt
		j: "#8c5a3c", // brown jacket
		k: "#ffd166", // gold scarf
		p: "#355070", // trousers
	};

	const down0 = [
		"....hhhhhh......",
		"...hHHHHHHh.....",
		"...eeeeeeee.....",
		"..esssssssse....",
		"..eseesssese....",
		"..esssssssse....",
		"....kkkkkk......",
		"...jccccccj.....",
		"..jjccccccjj....",
		"..jjjjjjjjjj....",
		"....pppppp......",
		"....pp..pp......",
		"....ee..ee......",
	];
	const down1 = [
		"....hhhhhh......",
		"...hHHHHHHh.....",
		"...eeeeeeee.....",
		"..esssssssse....",
		"..eseesssese....",
		"..esssssssse....",
		"....kkkkkk......",
		"...jccccccj.....",
		"..jjccccccjj....",
		"..jjjjjjjjjj....",
		"....pppppp......",
		"...pp....pp.....",
		"...ee....ee.....",
	];
	const up0 = [
		"....hhhhhh......",
		"...hHHHHHHh.....",
		"...hhhhhhhh.....",
		"..eeeeeeeeee....",
		"..eeeeeeeeee....",
		"...eeeeeeee.....",
		"....kkkkkk......",
		"...jjjjjjjj.....",
		"..jjjjjjjjjj....",
		"..jjjjjjjjjj....",
		"....pppppp......",
		"....pp..pp......",
		"....ee..ee......",
	];
	const up1 = [
		"....hhhhhh......",
		"...hHHHHHHh.....",
		"...hhhhhhhh.....",
		"..eeeeeeeeee....",
		"..eeeeeeeeee....",
		"...eeeeeeee.....",
		"....kkkkkk......",
		"...jjjjjjjj.....",
		"..jjjjjjjjjj....",
		"..jjjjjjjjjj....",
		"....pppppp......",
		"...pp....pp.....",
		"...ee....ee.....",
	];
	const left0 = [
		"....hhhhhh......",
		"...hHHHHHHh.....",
		"...eeeeeeee.....",
		"..eesssssss.....",
		"..eesesssss.....",
		"...ssssssss.....",
		"....kkkkkk......",
		"...jjccccj......",
		"...jjjjjjj......",
		"....pppppp......",
		"....pp..pp......",
		"....ee..ee......",
	];
	const left1 = [
		"....hhhhhh......",
		"...hHHHHHHh.....",
		"...eeeeeeee.....",
		"..eesssssss.....",
		"..eesesssss.....",
		"...ssssssss.....",
		"....kkkkkk......",
		"...jjccccj......",
		"...jjjjjjj......",
		"....pppppp......",
		"...pp...pp......",
		"...ee...ee......",
	];
	const right0 = left0.map((r) => r.split("").reverse().join(""));
	const right1 = left1.map((r) => r.split("").reverse().join(""));

	const frames: Record<string, string[]> = {
		player_down_0: down0,
		player_down_1: down1,
		player_up_0: up0,
		player_up_1: up1,
		player_left_0: left0,
		player_left_1: left1,
		player_right_0: right0,
		player_right_1: right1,
	};

	for (const [key, map] of Object.entries(frames)) {
		createCanvasTexture(scene, key, 16, 16, (ctx) => {
			drawPixelGrid(ctx, map, playerPalette, 0, 2);
		});
	}

	// Archibald the Owl-Automaton (20x24)
	const owlPalette: PaletteMap = {
		b: "#7f5539", // warm brown feathers
		B: "#b08968",
		c: "#f4ead5", // cream belly / face disc
		g: "#ffd166", // brass / gold monocle & beak
		k: "#1f2937", // dark pupils
		t: "#4ecdc4", // glowing turquoise automaton heart
		r: "#8e2a3b", // burgundy bow tie
	};

	const archibald0 = [
		"....bb........bb....",
		"...bBBb..bb..bBBb...",
		"..bBBBBbbbbbbBBBBb..",
		"..bBccccBbbBccccBb..",
		"..bBckgcBggBcgkcBb..",
		"..bBccccggggccccBb..",
		"...bBBBBBBBBBBBBb...",
		"....bbbrrrrrrbbb....",
		"..bbBBBBccccBBBBbb..",
		".bBBbBcccttcBccBbBB.",
		".bBBbBccttttcBcBbBB.",
		"..bbBBccccccccBBbb..",
		"...bBBccccccccBBb...",
		"....bbBBBBBBBBbb....",
		".....gg......gg.....",
		"....ggg......ggg....",
	];

	const archibald1 = [
		"....bb........bb....",
		"...bBBb..bb..bBBb...",
		"..bBBBBbbbbbbBBBBb..",
		"..bBccccBbbBccccBb..",
		"..bBckgcBggBcgkcBb..",
		"..bBccccggggccccBb..",
		"...bBBBBBBBBBBBBb...",
		"....bbbrrrrrrbbb....",
		".bbbBBBBccccBBBBbbb.",
		"bBBBbBcccttcBccBbBBb",
		"bBBBbBccttttcBcBbBBb",
		".bbbBBccccccccBBbbb.",
		"...bBBccccccccBBb...",
		"....bbBBBBBBBBbb....",
		".....gg......gg.....",
		"....ggg......ggg....",
	];

	createCanvasTexture(scene, "archibald_0", 20, 20, (ctx) => {
		drawPixelGrid(ctx, archibald0, owlPalette, 0, 3);
	});
	createCanvasTexture(scene, "archibald_1", 20, 20, (ctx) => {
		drawPixelGrid(ctx, archibald1, owlPalette, 0, 3);
	});
}

function generatePedestalAndArtTextures(scene: Phaser.Scene): void {
	// Pedestal intact (16x24)
	createCanvasTexture(scene, "pedestal_intact", 16, 24, (ctx) => {
		ctx.fillStyle = "#5c3924";
		ctx.fillRect(2, 12, 12, 11);
		ctx.fillStyle = "#8c5a3c";
		ctx.fillRect(3, 13, 10, 9);
		ctx.fillStyle = "#f4ead5";
		ctx.fillRect(1, 10, 14, 3);
		ctx.fillStyle = "#e9c46a";
		ctx.fillRect(5, 16, 6, 3);
	});

	// Pedestal faded (16x24)
	createCanvasTexture(scene, "pedestal_faded", 16, 24, (ctx) => {
		ctx.fillStyle = "#64748b";
		ctx.fillRect(2, 12, 12, 11);
		ctx.fillStyle = "#94a3b8";
		ctx.fillRect(3, 13, 10, 9);
		ctx.fillStyle = "#cbd5e1";
		ctx.fillRect(1, 10, 14, 3);
		ctx.fillStyle = "#4ecdc4";
		ctx.fillRect(5, 16, 6, 2);
	});

	// Pedestal restored (16x24)
	createCanvasTexture(scene, "pedestal_restored", 16, 24, (ctx) => {
		ctx.fillStyle = "#2d6a4f";
		ctx.fillRect(2, 12, 12, 11);
		ctx.fillStyle = "#f4ead5";
		ctx.fillRect(3, 13, 10, 9);
		ctx.fillStyle = "#ffd166";
		ctx.fillRect(1, 10, 14, 3);
		// Living vines & gem
		ctx.fillStyle = "#52b788";
		ctx.fillRect(2, 13, 3, 6);
		ctx.fillRect(11, 14, 3, 5);
		ctx.fillStyle = "#4ecdc4";
		ctx.fillRect(6, 16, 4, 3);
	});

	// 9 Exhibit artworks (24x24) with trixel highlight facets
	const artworks: Record<string, { map: string[]; palette: PaletteMap }> = {
		art_computer: {
			palette: {
				c: "#e2e8f0",
				d: "#475569",
				g: "#52b788",
				G: "#95d5b2",
				b: "#8c5a3c",
				w: "#ffffff",
			},
			map: [
				"........",
				".cccccc.",
				".cddddc.",
				".cdGGdc.",
				".cdggdc.",
				".cccccc.",
				"..dddd..",
				".bbbbbb.",
			],
		},
		art_dna: {
			palette: {
				c: "#4ecdc4",
				p: "#e07a5f",
				g: "#ffd166",
				w: "#f4ead5",
			},
			map: [
				".c....p.",
				"..cwwp..",
				"...cp...",
				"..pwwc..",
				".p....c.",
				"..pwwc..",
				"..g..g..",
				".g....g.",
			],
		},
		art_vaccine: {
			palette: {
				g: "#94a3b8",
				b: "#4ecdc4",
				B: "#a8f5ef",
				e: "#52b788",
				w: "#ffffff",
			},
			map: [
				"...gg...",
				"...ee...",
				"..gBBg..",
				"..gbwg..",
				"..gbbg..",
				"..gbbg..",
				"..gggg..",
				"........",
			],
		},
		art_solar: {
			palette: {
				y: "#ffd166",
				b: "#1d4ed8",
				c: "#60a5fa",
				s: "#64748b",
				w: "#f8fafc",
			},
			map: [
				".....yy.",
				".w...yy.",
				"www.....",
				".w.bbbb.",
				".s.bccb.",
				".s.bbbb.",
				".s..ss..",
				"sss.ss..",
			],
		},
		art_battery: {
			palette: {
				g: "#2d6a4f",
				G: "#52b788",
				l: "#95d5b2",
				y: "#ffd166",
			},
			map: [
				"...yy...",
				"..gGGg..",
				".gGllGg.",
				".gGyGGg.",
				".gGyyGg.",
				".gGyGGg.",
				"..gGGg..",
				"...gg...",
			],
		},
		art_myco: {
			palette: {
				w: "#f4ead5",
				c: "#d4a373",
				g: "#2d6a4f",
				G: "#52b788",
				y: "#ffd166",
			},
			map: [
				"..GGGG..",
				".gwwwwg.",
				".gwywcg.",
				"..wwww..",
				".gGwwGg.",
				".gwwwwg.",
				".gccccg.",
				".gggggg.",
			],
		},
		art_coral: {
			palette: {
				p: "#f28482",
				o: "#f6bd60",
				c: "#4ecdc4",
				b: "#2b9e96",
				y: "#ffd166",
			},
			map: [
				".p...o..",
				".pp.oo..",
				"..p.o.p.",
				"..ppoop.",
				".y.pp...",
				"cccccccc",
				"bbbbbbbb",
				"........",
			],
		},
		art_server: {
			palette: {
				l: "#bae6fd",
				p: "#a855f7",
				c: "#4ecdc4",
				g: "#52b788",
				y: "#ffd166",
			},
			map: [
				"..llll..",
				".lppppl.",
				".lpccpl.",
				".lpyypl.",
				".lggggl.",
				".gGGGGg.",
				".gggggg.",
				"........",
			],
		},
		art_commons: {
			palette: {
				g: "#2d6a4f",
				G: "#52b788",
				l: "#95d5b2",
				y: "#ffd166",
				c: "#4ecdc4",
				b: "#8c5a3c",
			},
			map: [
				"..yGGy..",
				".GllllG.",
				"ylGGGGly",
				".GccccG.",
				"..gbbg..",
				"..ybbg..",
				".cccccc.",
				"........",
			],
		},
	};

	for (const [key, spec] of Object.entries(artworks)) {
		createCanvasTexture(scene, key, 24, 24, (ctx) => {
			drawPixelGrid(ctx, spec.map, spec.palette, 0, 0, 3);
			overlayTrixelHighlights(
				ctx,
				24,
				24,
				"rgba(255, 255, 255, 0.14)",
				"rgba(15, 23, 42, 0.14)",
			);
		});
	}
}

function generateUiAndParticleTextures(scene: Phaser.Scene): void {
	// Floating [E] prompt bubble (18x14)
	createCanvasTexture(scene, "prompt_e", 18, 14, (ctx) => {
		ctx.fillStyle = "#1f2937";
		ctx.fillRect(0, 0, 18, 12);
		ctx.fillStyle = "#ffd166";
		ctx.fillRect(1, 1, 16, 10);
		ctx.fillStyle = "#1f2937";
		ctx.fillRect(2, 2, 14, 8);
		// Letter E in cream
		ctx.fillStyle = "#f4ead5";
		ctx.fillRect(7, 3, 4, 1);
		ctx.fillRect(7, 3, 1, 6);
		ctx.fillRect(7, 6, 3, 1);
		ctx.fillRect(7, 8, 4, 1);
		// Little pointer triangle
		ctx.fillStyle = "#ffd166";
		ctx.fillRect(7, 12, 4, 1);
		ctx.fillRect(8, 13, 2, 1);
	});

	// Checkmark / restored star badge (8x8)
	createCanvasTexture(scene, "check_badge", 8, 8, (ctx) => {
		ctx.fillStyle = "#2d6a4f";
		ctx.fillRect(1, 1, 6, 6);
		ctx.fillStyle = "#ffd166";
		ctx.fillRect(3, 1, 2, 6);
		ctx.fillRect(1, 3, 6, 2);
		ctx.fillStyle = "#ffffff";
		ctx.fillRect(3, 3, 2, 2);
	});

	// Particles
	createCanvasTexture(scene, "particle_gold", 6, 6, (ctx) => {
		drawTrixelCell(ctx, 0, 0, 6, "#ffd166", "#ffe89e", false);
	});

	createCanvasTexture(scene, "particle_leaf", 6, 6, (ctx) => {
		drawTrixelCell(ctx, 0, 0, 6, "#52b788", "#95d5b2", true);
	});

	createCanvasTexture(scene, "particle_spark", 6, 6, (ctx) => {
		drawTrixelCell(ctx, 0, 0, 6, "#4ecdc4", "#a8f5ef", false);
	});
}

/** Generates all procedural pixel and trixel textures required by the museum. */
export function generateAllMuseumTextures(scene: Phaser.Scene): void {
	generateFloorAndWallTextures(scene);
	generateCharacterTextures(scene);
	generatePedestalAndArtTextures(scene);
	generateUiAndParticleTextures(scene);
}

/** Extracts a crisp base64 data URL from an existing Phaser texture for HTML dialogs. */
export function getTextureDataUrl(scene: Phaser.Scene, key: string): string {
	const texture = scene.textures.get(key);
	if (!texture) return "";
	const source = texture.getSourceImage();
	if (source instanceof HTMLCanvasElement) {
		return source.toDataURL("image/png");
	}
	return "";
}

