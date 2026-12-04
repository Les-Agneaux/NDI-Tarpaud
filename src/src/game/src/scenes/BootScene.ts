import Phaser from "phaser";
import { generateAllMuseumTextures } from "../utils/pixelSprites";

/** Generates all procedural pixel & trixel art textures before starting the museum scene. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: "BootScene" });
  }

  public create(): void {
    generateAllMuseumTextures(this);
    this.registerAnimations();
    this.scene.start("MuseumScene");
  }

  private registerAnimations(): void {
    const dirs = ["down", "up", "left", "right"] as const;
    for (const dir of dirs) {
      const animKey = `player_walk_${dir}`;
      if (!this.anims.exists(animKey)) {
        this.anims.create({
          key: animKey,
          frames: [{ key: `player_${dir}_0` }, { key: `player_${dir}_1` }],
          frameRate: 6,
          repeat: -1,
        });
      }
    }

    if (!this.anims.exists("archibald_idle")) {
      this.anims.create({
        key: "archibald_idle",
        frames: [{ key: "archibald_0" }, { key: "archibald_1" }],
        frameRate: 2,
        repeat: -1,
      });
    }
  }
}
