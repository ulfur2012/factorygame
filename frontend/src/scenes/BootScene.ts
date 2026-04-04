import Phaser from "phaser";

const TILE_SIZE = 32;

export class BootScene extends Phaser.Scene {
  constructor() {
    super("BootScene");
  }

  preload() {
    // Grass tile - solid green with subtle grid lines
    this.createGrassTexture();
    this.createColorTexture("tile_iron_ore", 0x8b6914, TILE_SIZE);
    this.createColorTexture("tile_copper_ore", 0xb87333, TILE_SIZE);
    this.createColorTexture("tile_coal", 0x2c2c2c, TILE_SIZE);
    this.createStoneTexture();

    this.load.image("building_miner", "assets/building_miner.png");
    this.createBuildingTexture("building_smelter", 0x994400, 0xff4400);
    this.createBuildingTexture("building_constructor", 0x1a3366, 0x2288ff);
    this.load.image("building_conveyor", "assets/building_conveyor.png");
    this.createContainerTexture();
    this.createPowerPoleTexture();
    this.createPowerStationTexture();

    this.createPlayerTexture();
    this.createItemDots();
    this.createInputArrowTexture();
  }

  create() {
    this.scene.start("MainMenuScene");
  }

  private createColorTexture(key: string, color: number, size: number) {
    const g = this.add.graphics();
    g.fillStyle(color);
    g.fillRect(0, 0, size, size);
    g.lineStyle(1, 0x000000, 0.2);
    g.strokeRect(0, 0, size, size);
    g.generateTexture(key, size, size);
    g.destroy();
  }

  private createGrassTexture() {
    const s = TILE_SIZE;
    const g = this.add.graphics();
    g.fillStyle(0x4caf50);
    g.fillRect(0, 0, s, s);
    // Subtle grid lines on right and bottom edges
    g.lineStyle(1, 0x000000, 0.08);
    g.lineBetween(s - 1, 0, s - 1, s);
    g.lineBetween(0, s - 1, s, s - 1);
    g.generateTexture("tile_grass", s, s);
    g.destroy();
  }

  private createStoneTexture() {
    const s = TILE_SIZE;
    const g = this.add.graphics();
    g.fillStyle(0x808080);
    g.fillRect(0, 0, s, s);
    // Some darker speckles
    g.fillStyle(0x6b6b6b);
    g.fillRect(4, 6, 5, 4);
    g.fillRect(18, 3, 6, 3);
    g.fillRect(10, 20, 4, 5);
    g.fillRect(24, 22, 5, 4);
    g.fillStyle(0x909090);
    g.fillRect(14, 12, 4, 3);
    g.fillRect(2, 24, 3, 4);
    // Subtle grid line
    g.lineStyle(1, 0x000000, 0.08);
    g.lineBetween(s - 1, 0, s - 1, s);
    g.lineBetween(0, s - 1, s, s - 1);
    g.generateTexture("tile_stone", s, s);
    g.destroy();
  }

  private createPlayerTexture() {
    const s = TILE_SIZE;
    const g = this.add.graphics();
    // Body
    g.fillStyle(0x3399ff);
    g.fillCircle(s / 2, s / 2, s / 3);
    // Eyes direction indicator
    g.fillStyle(0xffffff);
    g.fillCircle(s / 2 + 3, s / 2 - 3, 3);
    g.fillCircle(s / 2 - 3, s / 2 - 3, 3);
    g.generateTexture("player", s, s);
    g.destroy();
  }

  private createContainerTexture() {
    const s = TILE_SIZE;
    const g = this.add.graphics();
    // Wooden crate look
    g.fillStyle(0x8b6b3e);
    g.fillRect(0, 0, s, s);
    // Planks
    g.lineStyle(1, 0x6b4e2e, 0.6);
    g.lineBetween(0, s / 3, s, s / 3);
    g.lineBetween(0, (s / 3) * 2, s, (s / 3) * 2);
    // Cross brace
    g.lineStyle(2, 0x5a3e1e, 0.5);
    g.lineBetween(2, 2, s - 2, s - 2);
    g.lineBetween(s - 2, 2, 2, s - 2);
    // Border
    g.lineStyle(2, 0x4a2e0e, 0.8);
    g.strokeRect(0, 0, s, s);
    g.generateTexture("building_container", s, s);
    g.destroy();
  }

  private createPowerPoleTexture() {
    const s = TILE_SIZE;
    const g = this.add.graphics();
    // Transparent-ish base
    g.fillStyle(0x222222, 0.3);
    g.fillRect(0, 0, s, s);
    // Wooden pole
    g.fillStyle(0x885533);
    g.fillRect(s / 2 - 2, 4, 4, s - 8);
    // Cross bar
    g.fillStyle(0x885533);
    g.fillRect(s / 2 - 8, 6, 16, 3);
    // Wire dots
    g.fillStyle(0xffaa00);
    g.fillCircle(s / 2 - 7, 7, 2);
    g.fillCircle(s / 2 + 7, 7, 2);
    g.generateTexture("building_power_pole", s, s);
    g.destroy();
  }

  private createPowerStationTexture() {
    const s = TILE_SIZE;
    const g = this.add.graphics();
    // Dark base
    g.fillStyle(0x333333);
    g.fillRect(0, 0, s, s);
    // Yellow lightning bolt center
    g.fillStyle(0xffdd00);
    g.fillTriangle(s / 2 - 2, 4, s / 2 + 6, 4, s / 2 - 1, s / 2);
    g.fillTriangle(s / 2 + 2, s / 2 - 2, s / 2 - 6, s - 4, s / 2 + 1, s / 2);
    // Border
    g.lineStyle(2, 0xffdd00, 0.6);
    g.strokeRect(1, 1, s - 2, s - 2);
    g.generateTexture("building_power_station", s, s);
    g.destroy();
  }

  private createItemDots() {
    const items: Record<string, number> = {
      iron_ore: 0x8b6914,
      copper_ore: 0xb87333,
      coal: 0x2c2c2c,
      iron_plate: 0xcccccc,
      copper_plate: 0xe08050,
      iron_gear: 0xaaaaaa,
      copper_wire: 0xdd8844,
    };
    for (const [name, color] of Object.entries(items)) {
      const g = this.add.graphics();
      g.fillStyle(color);
      g.fillCircle(4, 4, 4);
      g.lineStyle(1, 0x000000, 0.5);
      g.strokeCircle(4, 4, 4);
      g.generateTexture(`item_${name}`, 8, 8);
      g.destroy();
    }
  }

  private createInputArrowTexture() {
    const s = TILE_SIZE;
    const g = this.add.graphics();
    // Green arrow pointing north (into the building) - will be rotated per direction
    g.fillStyle(0x00ff00);
    g.fillTriangle(s / 2, 2, s / 2 - 6, 14, s / 2 + 6, 14);
    g.generateTexture("input_arrow", s, s);
    g.destroy();
  }

  private createBuildingTexture(
    key: string,
    bgColor: number,
    accentColor: number
  ) {
    const s = TILE_SIZE;
    const g = this.add.graphics();
    // Background
    g.fillStyle(bgColor);
    g.fillRect(0, 0, s, s);
    // Accent (inner detail)
    g.fillStyle(accentColor);
    g.fillRect(6, 6, s - 12, s - 12);
    // Border
    g.lineStyle(2, 0x000000, 0.5);
    g.strokeRect(0, 0, s, s);
    g.generateTexture(key, s, s);
    g.destroy();
  }
}
