import Phaser from "phaser";
import {
  fetchTiles,
  fetchBuildings,
  placeBuilding,
  removeBuilding,
  fetchItems,
  fetchRecipes,
  createPlayer,
  setRecipe,
  manualMine,
  fetchInventory,
  connectPower,
  disconnectPower,
  fetchPowerConnections,
} from "../network/api";
import { GameWebSocket } from "../network/ws";
import { gameState } from "../state/GameState";
import type { UIScene } from "./UIScene";

const TILE_SIZE = 32;
const ORE_TERRAINS = ["iron_ore", "copper_ore", "coal"];

const TERRAIN_TEXTURES: Record<string, string> = {
  grass: "tile_grass",
  stone: "tile_stone",
  iron_ore: "tile_iron_ore",
  copper_ore: "tile_copper_ore",
  coal: "tile_coal",
};

const BUILDING_TEXTURES: Record<string, string> = {
  miner: "building_miner",
  smelter: "building_smelter",
  constructor: "building_constructor",
  conveyor: "building_conveyor",
  container: "building_container",
  power_pole: "building_power_pole",
  power_station: "building_power_station",
};

const CHUNK_SIZE = 64; // tiles per chunk to load at once
const VIEW_RADIUS = 40; // tiles around player to keep loaded

export class GameScene extends Phaser.Scene {
  private buildingSprites: Map<number, Phaser.GameObjects.Sprite> = new Map();
  private buildingItemSprites: Map<number, Phaser.GameObjects.Sprite[]> = new Map();
  private prevInputBuffers: Map<number, Record<string, number>> = new Map();
  private tileSprites: Map<string, Phaser.GameObjects.Sprite> = new Map();
  private loadedChunks: Set<string> = new Set();
  private lastChunkX = -999;
  private lastChunkY = -999;
  private hoverInputArrow!: Phaser.GameObjects.Sprite;
  private hoverArrow!: Phaser.GameObjects.Sprite;
  private hoverRect!: Phaser.GameObjects.Rectangle;
  private ws!: GameWebSocket;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: Record<string, Phaser.Input.Keyboard.Key>;
  private playerSprite!: Phaser.GameObjects.Sprite;
  private powerLineGfx!: Phaser.GameObjects.Graphics;
  private eKey!: Phaser.Input.Keyboard.Key;

  // Mining cooldown
  private isMining = false;
  private miningProgress = 0;
  private miningDuration = 800; // ms
  private miningStartTime = 0;
  private miningBarBg!: Phaser.GameObjects.Rectangle;
  private miningBarFill!: Phaser.GameObjects.Rectangle;
  private miningTileX = 0;
  private miningTileY = 0;

  constructor() {
    super("GameScene");
  }

  create() {
    this.init_game().catch((err) => {
      console.error("GameScene init failed:", err);
      this.add.text(100, 100, `ERROR: ${err.message}`, {
        fontSize: "20px",
        color: "#ff0000",
      });
    });
  }

  async init_game() {
    const w = this.scale.width;
    const h = this.scale.height;

    // Loading screen
    const loadBg = this.add.rectangle(w / 2, h / 2, w, h, 0x0a0a1a).setDepth(999);
    const loadTitle = this.add.text(w / 2, h * 0.38, "Loading World...", {
      fontSize: "24px", color: "#8888cc", fontFamily: "monospace", fontStyle: "bold",
    }).setOrigin(0.5, 0.5).setDepth(999);
    const loadStatus = this.add.text(w / 2, h * 0.46, "", {
      fontSize: "13px", color: "#666688", fontFamily: "monospace",
    }).setOrigin(0.5, 0.5).setDepth(999);

    // Bar
    const barW = 300, barH = 16;
    const barBg = this.add.rectangle(w / 2, h * 0.53, barW, barH, 0x222233)
      .setStrokeStyle(1, 0x444466).setDepth(999);
    const barFill = this.add.rectangle(
      w / 2 - barW / 2, h * 0.53, 0, barH, 0x4488cc
    ).setOrigin(0, 0.5).setDepth(999);

    const setProgress = (pct: number, status: string) => {
      barFill.setSize(barW * pct, barH);
      loadStatus.setText(status);
    };

    // Helper to yield a frame so the loading bar actually renders
    const nextFrame = () => new Promise<void>(resolve => this.time.delayedCall(1, resolve));

    // Step 1: Create player
    setProgress(0.05, "Connecting...");
    await nextFrame();
    const player = await createPlayer("player1");
    gameState.playerId = player.id;

    // Step 2: Load game data
    setProgress(0.15, "Loading items & recipes...");
    await nextFrame();
    const [buildings, items, recipes] = await Promise.all([
      fetchBuildings(),
      fetchItems(),
      fetchRecipes(),
    ]);

    gameState.items = items;
    gameState.recipes = recipes;

    // Step 3: Load chunks
    setProgress(0.35, "Generating terrain...");
    await nextFrame();
    await this.loadChunksAround(250, 250);

    setProgress(0.85, "Placing buildings...");
    await nextFrame();

    // Clean up loading screen
    const cleanup = () => {
      loadBg.destroy();
      loadTitle.destroy();
      loadStatus.destroy();
      barBg.destroy();
      barFill.destroy();
    };

    // Render existing buildings
    for (const b of buildings) {
      this.addBuildingSprite(b.id, b.x, b.y, b.building_type, b.direction);
      gameState.addBuilding({
        id: b.id,
        x: b.x,
        y: b.y,
        building_type: b.building_type,
        direction: b.direction,
        recipe_id: b.recipe_id,
        progress_ticks: b.progress_ticks,
        input_buffer: JSON.parse(b.input_buffer || "{}"),
        output_buffer: JSON.parse(b.output_buffer || "{}"),
      });
    }

    // Hover indicator
    this.hoverRect = this.add
      .rectangle(0, 0, TILE_SIZE, TILE_SIZE)
      .setOrigin(0, 0)
      .setStrokeStyle(2, 0xffffff, 0.6)
      .setFillStyle(0xffffff, 0.1)
      .setDepth(100);

    // Direction arrow on hover
    const ag = this.add.graphics();
    const s = TILE_SIZE;
    ag.fillStyle(0xffff00);
    ag.fillTriangle(s / 2, 2, s / 2 - 6, 14, s / 2 + 6, 14);
    ag.generateTexture("hover_arrow", s, s);
    ag.destroy();
    this.hoverArrow = this.add.sprite(0, 0, "hover_arrow")
      .setOrigin(0.5, 0.5).setScale(0.6).setDepth(101).setVisible(false);
    this.hoverInputArrow = this.add.sprite(0, 0, "input_arrow")
      .setOrigin(0.5, 0.5).setScale(0.6).setDepth(101).setVisible(false);

    // Player sprite - start at 250,250
    this.playerSprite = this.add
      .sprite(250 * TILE_SIZE, 250 * TILE_SIZE, "player")
      .setOrigin(0.5, 0.5)
      .setDepth(50);

    // Mining cooldown bar (vertical, next to player)
    this.miningBarBg = this.add
      .rectangle(0, 0, 4, 24, 0x333333, 0.8)
      .setOrigin(0.5, 1)
      .setDepth(51)
      .setVisible(false);
    this.miningBarFill = this.add
      .rectangle(0, 0, 4, 24, 0x00ff00, 1)
      .setOrigin(0.5, 1)
      .setDepth(52)
      .setVisible(false);

    // Camera follows player (huge world bounds)
    this.cameras.main.setBounds(0, 0, 500000 * TILE_SIZE, 500000 * TILE_SIZE);
    this.cameras.main.setZoom(1);
    this.cameras.main.startFollow(this.playerSprite, true, 0.1, 0.1);

    // Input
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.wasd = {
      W: this.input.keyboard!.addKey("W"),
      A: this.input.keyboard!.addKey("A"),
      S: this.input.keyboard!.addKey("S"),
      D: this.input.keyboard!.addKey("D"),
      R: this.input.keyboard!.addKey("R"),
    };
    this.eKey = this.input.keyboard!.addKey("E");

    // Power line graphics
    this.powerLineGfx = this.add.graphics().setDepth(200);

    // Load power connections
    const connections = await fetchPowerConnections();
    gameState.setPowerConnections(connections);

    // Mouse click to place/remove
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      this.handleClick(pointer);
    });

    // Scroll to zoom
    this.input.on(
      "wheel",
      (
        _pointer: Phaser.Input.Pointer,
        _gameObjects: Phaser.GameObjects.GameObject[],
        _dx: number,
        dy: number
      ) => {
        const cam = this.cameras.main;
        const newZoom = Phaser.Math.Clamp(cam.zoom - dy * 0.001, 0.25, 3);
        cam.setZoom(newZoom);
      }
    );

    // WebSocket for live updates
    this.ws = new GameWebSocket(gameState.playerId);
    this.ws.onTick((data) => {
      // Index new data by position for lookups
      const buildingByPos = new Map<string, typeof data.buildings[0]>();
      for (const b of data.buildings) {
        buildingByPos.set(`${b.x},${b.y}`, b);
      }

      for (const b of data.buildings) {
        if (b.building_type === "conveyor") {
          // Detect conveyor output decreasing = item left into next building
          const prevOut = this.prevInputBuffers.get(-b.id) ?? {}; // use negative id for output tracking
          for (const [item, prevQty] of Object.entries(prevOut)) {
            const newQty = b.output_buffer[item] ?? 0;
            if (newQty < prevQty) {
              // Find the building in the output direction
              const dxArr = [0, 1, 0, -1];
              const dyArr = [-1, 0, 1, 0];
              const dir = b.direction;
              const targetKey = `${b.x + dxArr[dir]},${b.y + dyArr[dir]}`;
              const target = buildingByPos.get(targetKey);
              if (target && target.building_type !== "conveyor") {
                this.playAbsorbAnimation(target.x, target.y, target.direction, item);
              }
            }
          }
          this.prevInputBuffers.set(-b.id, { ...b.output_buffer });
        }
      }
      gameState.updateBuildings(data.buildings);
      for (const b of data.buildings) {
        this.updateBuildingItems(b.id, b.x, b.y, b.output_buffer, b.input_buffer);
      }
    });

    // Done loading
    setProgress(1, "Ready!");
    this.time.delayedCall(200, cleanup);

    // Start UI scene on top
    this.scene.launch("UIScene");
  }

  update() {
    if (!this.playerSprite) return;
    // Player movement
    const speed = 3;
    let dx = 0;
    let dy = 0;

    if (this.cursors.left.isDown || this.wasd.A.isDown) dx -= 1;
    if (this.cursors.right.isDown || this.wasd.D.isDown) dx += 1;
    if (this.cursors.up.isDown || this.wasd.W.isDown) dy -= 1;
    if (this.cursors.down.isDown || this.wasd.S.isDown) dy += 1;

    // Normalize diagonal movement
    if (dx !== 0 && dy !== 0) {
      const len = Math.sqrt(dx * dx + dy * dy);
      dx /= len;
      dy /= len;
    }

    this.playerSprite.x += dx * speed;
    this.playerSprite.y += dy * speed;

    // Clamp to world bounds
    this.playerSprite.x = Phaser.Math.Clamp(this.playerSprite.x, 0, 500000 * TILE_SIZE);
    this.playerSprite.y = Phaser.Math.Clamp(this.playerSprite.y, 0, 500000 * TILE_SIZE);

    // Load chunks around player
    this.checkChunkLoading();

    // Rotate direction with R
    if (Phaser.Input.Keyboard.JustDown(this.wasd.R)) {
      gameState.selectedDirection = (gameState.selectedDirection + 1) % 4;
    }

    // E key: manual mine or open power station GUI
    if (Phaser.Input.Keyboard.JustDown(this.eKey)) {
      this.handleEKey();
    }

    // Update mining cooldown bar
    if (this.isMining) {
      const elapsed = this.time.now - this.miningStartTime;
      const progress = Math.min(elapsed / this.miningDuration, 1);
      const barHeight = 24;
      this.miningBarBg.setPosition(
        this.miningTileX * TILE_SIZE + TILE_SIZE / 2 + 12,
        this.miningTileY * TILE_SIZE + TILE_SIZE / 2 + barHeight / 2
      );
      this.miningBarFill.setPosition(
        this.miningTileX * TILE_SIZE + TILE_SIZE / 2 + 12,
        this.miningTileY * TILE_SIZE + TILE_SIZE / 2 + barHeight / 2
      );
      this.miningBarFill.setSize(4, barHeight * progress);
      this.miningBarBg.setVisible(true);
      this.miningBarFill.setVisible(true);
    } else {
      this.miningBarBg.setVisible(false);
      this.miningBarFill.setVisible(false);
    }

    // Draw power lines
    this.drawPowerLines();
    this.updateConveyorItemDrift();

    // Update hover rect position
    const worldPoint = this.cameras.main.getWorldPoint(
      this.input.activePointer.x,
      this.input.activePointer.y
    );
    const gridX = Math.floor(worldPoint.x / TILE_SIZE);
    const gridY = Math.floor(worldPoint.y / TILE_SIZE);
    this.hoverRect.setPosition(gridX * TILE_SIZE, gridY * TILE_SIZE);

    // Color hover and show arrow based on whether we can place
    const ctrlHeld = this.input.keyboard!.addKey("CTRL").isDown;
    if (gameState.selectedTool === "delete" && !ctrlHeld) {
      this.hoverRect.setStrokeStyle(2, 0xff0000, 0.8);
      this.hoverRect.setFillStyle(0xff0000, 0.15);
      this.hoverArrow.setVisible(false);
      this.hoverInputArrow.setVisible(false);
    } else if (gameState.selectedTool === "delete" && ctrlHeld) {
      // Ctrl+delete mode: hide rect, power lines turn red via drawPowerLines
      this.hoverRect.setStrokeStyle(0, 0x000000, 0);
      this.hoverRect.setFillStyle(0x000000, 0);
      this.hoverArrow.setVisible(false);
      this.hoverInputArrow.setVisible(false);
    } else if (gameState.selectedTool && gameState.selectedTool !== "power_line") {
      this.hoverRect.setStrokeStyle(2, 0x00ff00, 0.8);
      this.hoverRect.setFillStyle(0xffffff, 0.1);
      const cx = gridX * TILE_SIZE + TILE_SIZE / 2;
      const cy = gridY * TILE_SIZE + TILE_SIZE / 2;
      const dir = gameState.selectedDirection;
      // Direction offsets: 0=N(0,-1), 1=E(1,0), 2=S(0,1), 3=W(-1,0)
      const dxArr = [0, 1, 0, -1];
      const dyArr = [-1, 0, 1, 0];
      const offset = 10;

      const tool = gameState.selectedTool!;
      const noArrows = tool === "power_pole";
      const hasOutput = !noArrows && tool !== "power_station";
      const hasInput = !noArrows && tool !== "miner";

      // Yellow output arrow
      if (hasOutput) {
        this.hoverArrow.setVisible(true);
        this.hoverArrow.setPosition(
          cx + dxArr[dir] * offset,
          cy + dyArr[dir] * offset
        );
        this.hoverArrow.setAngle(dir * 90);
      } else {
        this.hoverArrow.setVisible(false);
      }

      // Green input arrow
      if (hasInput) {
        const inputDir = (dir + 2) % 4;
        this.hoverInputArrow.setVisible(true);
        this.hoverInputArrow.setPosition(
          cx + dxArr[inputDir] * offset,
          cy + dyArr[inputDir] * offset
        );
        this.hoverInputArrow.setAngle(inputDir * 90 + 180);
      } else {
        this.hoverInputArrow.setVisible(false);
      }
    } else if (gameState.selectedTool === "power_line") {
      this.hoverRect.setStrokeStyle(2, 0xffdd00, 0.8);
      this.hoverArrow.setVisible(false);
      this.hoverInputArrow.setVisible(false);
    } else {
      this.hoverRect.setStrokeStyle(2, 0xffffff, 0.6);
      this.hoverRect.setFillStyle(0xffffff, 0.1);
      this.hoverArrow.setVisible(false);
      this.hoverInputArrow.setVisible(false);
    }
  }

  private async handleClick(pointer: Phaser.Input.Pointer) {
    const worldPoint = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const gridX = Math.floor(worldPoint.x / TILE_SIZE);
    const gridY = Math.floor(worldPoint.y / TILE_SIZE);

    if (pointer.rightButtonDown()) {
      // Right click with power_line tool: disconnect power lines from building
      if (gameState.selectedTool === "power_line") {
        gameState.powerLineSource = null;
        for (const [, b] of gameState.buildings) {
          if (b.x === gridX && b.y === gridY) {
            const toRemove = gameState.powerConnections.filter(
              c => c.power_station_id === b.id || c.building_id === b.id
            );
            for (const conn of toRemove) {
              try {
                await disconnectPower(conn.id);
                gameState.removePowerConnection(conn.id);
              } catch (e: any) {
                console.warn("Disconnect failed:", e.message);
              }
            }
            return;
          }
        }
        return;
      }

      // Right click: remove building or set recipe
      for (const [id, b] of gameState.buildings) {
        if (b.x === gridX && b.y === gridY) {
          // If smelter without recipe, try setting one
          if (b.building_type === "smelter" && !b.input_buffer) {
            const smelterRecipes = gameState.recipes.filter(
              (r) => r.building_type === "smelter"
            );
            if (smelterRecipes.length > 0) {
              // Cycle through recipes
              const currentIdx = smelterRecipes.findIndex(
                (r) => r.id === (b as any).recipe_id
              );
              const nextRecipe =
                smelterRecipes[(currentIdx + 1) % smelterRecipes.length];
              await setRecipe(id, nextRecipe.id);
            }
          } else {
            await removeBuilding(id);
            const sprite = this.buildingSprites.get(id);
            sprite?.destroy();
            this.buildingSprites.delete(id);
            const itemSprites = this.buildingItemSprites.get(id);
            if (itemSprites) itemSprites.forEach(s => s.destroy());
            this.buildingItemSprites.delete(id);
            gameState.removeBuilding(id);
          }
          return;
        }
      }
      return;
    }

    // Power line tool: connect any two buildings (daisy chain)
    if (gameState.selectedTool === "power_line") {
      for (const [, b] of gameState.buildings) {
        if (b.x === gridX && b.y === gridY) {
          if (!gameState.powerLineSource) {
            gameState.powerLineSource = b;
          } else {
            try {
              const conn = await connectPower(gameState.powerLineSource.id, b.id);
              gameState.addPowerConnection(conn);
            } catch (e: any) {
              console.warn("Power connect failed:", e.message);
            }
            gameState.powerLineSource = null;
          }
          return;
        }
      }
      return;
    }

    // Left click with no tool: open building GUI or mine ore
    if (!gameState.selectedTool) {
      // Check if clicking a building to open its GUI
      for (const [, b] of gameState.buildings) {
        if (b.x === gridX && b.y === gridY) {
          gameState.guiBuilding = b;
          const uiScene = this.scene.get("UIScene") as UIScene;
          uiScene.openGuiForBuilding();
          return;
        }
      }
      this.tryManualMine(gridX, gridY);
      return;
    }

    // Delete tool
    if (gameState.selectedTool === "delete") {
      const ctrlHeld = this.input.keyboard!.addKey("CTRL").isDown;
      if (ctrlHeld) {
        // Ctrl+click: delete power line
        const hoveredLine = this.getHoveredPowerLine(worldPoint.x, worldPoint.y);
        if (hoveredLine !== null) {
          try {
            await disconnectPower(hoveredLine);
            gameState.removePowerConnection(hoveredLine);
          } catch (e: any) {
            console.warn("Disconnect failed:", e.message);
          }
        }
        return;
      }
      // Normal click: delete building
      for (const [id, b] of gameState.buildings) {
        if (b.x === gridX && b.y === gridY) {
          await removeBuilding(id);
          const sprite = this.buildingSprites.get(id);
          sprite?.destroy();
          this.buildingSprites.delete(id);
          const itemSprites = this.buildingItemSprites.get(id);
          if (itemSprites) itemSprites.forEach(s => s.destroy());
          this.buildingItemSprites.delete(id);
          gameState.removeBuilding(id);
          return;
        }
      }
      return;
    }

    try {
      const building = await placeBuilding(
        gridX,
        gridY,
        gameState.selectedTool,
        gameState.selectedDirection,
        gameState.playerId
      );
      this.addBuildingSprite(
        building.id,
        building.x,
        building.y,
        building.building_type,
        building.direction
      );
      gameState.addBuilding({
        id: building.id,
        x: building.x,
        y: building.y,
        building_type: building.building_type,
        direction: building.direction,
        recipe_id: building.recipe_id,
        progress_ticks: 0,
        input_buffer: {},
        output_buffer: {},
      });

      // Auto-set recipe for smelters and constructors
      if (building.building_type === "smelter" || building.building_type === "constructor") {
        const recipes = gameState.recipes.filter(
          (r) => r.building_type === building.building_type
        );
        if (recipes.length > 0) {
          await setRecipe(building.id, recipes[0].id);
        }
      }
    } catch (e: any) {
      console.warn("Cannot place:", e.message);
    }
  }

  private addBuildingSprite(
    id: number,
    x: number,
    y: number,
    type: string,
    direction: number
  ) {
    const texture = BUILDING_TEXTURES[type] || "building_miner";
    const sprite = this.add
      .sprite(
        x * TILE_SIZE + TILE_SIZE / 2,
        y * TILE_SIZE + TILE_SIZE / 2,
        texture
      )
      .setOrigin(0.5, 0.5)
      .setDisplaySize(TILE_SIZE, TILE_SIZE)
      .setAngle(type === "power_pole" || type === "power_station" || type === "container" ? 0 : direction * 90)
      .setDepth(10);

    this.buildingSprites.set(id, sprite);
  }

  private updateBuildingItems(
    id: number,
    x: number,
    y: number,
    outputBuffer: Record<string, number>,
    inputBuffer: Record<string, number>
  ) {
    const building = gameState.buildings.get(id);
    const isConveyor = building?.building_type === "conveyor";

    // Only show items on conveyors — other buildings show items in GUI
    if (!isConveyor) {
      const old = this.buildingItemSprites.get(id) ?? [];
      old.forEach(s => s.destroy());
      this.buildingItemSprites.set(id, []);
      return;
    }

    // Count items
    const inCount = Object.values(inputBuffer).reduce((a, b) => a + b, 0);
    const outCount = Object.values(outputBuffer).reduce((a, b) => a + b, 0);
    const needed = Math.min(inCount + outCount, 3);

    // Build texture list: output first (front), input last (back)
    const textures: string[] = [];
    for (const [name, qty] of Object.entries(outputBuffer)) {
      for (let k = 0; k < qty && textures.length < 3; k++) textures.push(`item_${name}`);
    }
    for (const [name, qty] of Object.entries(inputBuffer)) {
      for (let k = 0; k < qty && textures.length < 3; k++) textures.push(`item_${name}`);
    }

    const old = this.buildingItemSprites.get(id) ?? [];
    while (old.length > needed) old.pop()!.destroy();

    const cx = x * TILE_SIZE + TILE_SIZE / 2;
    const cy = y * TILE_SIZE + TILE_SIZE / 2;
    const dir = building?.direction ?? 0;
    const dxArr = [0, 1, 0, -1];
    const dyArr = [-1, 0, 1, 0];
    const half = TILE_SIZE / 2 - 3;

    const sprites: Phaser.GameObjects.Sprite[] = [];

    for (let idx = 0; idx < needed; idx++) {
      const texture = textures[idx];

      if (idx < old.length) {
        const spr = old[idx];
        spr.setTexture(texture);
        sprites.push(spr);
      } else {
        // New sprite at input edge
        const startX = cx - dxArr[dir] * half;
        const startY = cy - dyArr[dir] * half;
        const spr = this.add.sprite(startX, startY, texture)
          .setOrigin(0.5, 0.5).setScale(0.7).setDepth(55);
        sprites.push(spr);
      }
    }

    this.buildingItemSprites.set(id, sprites);
  }

  private updateConveyorItemDrift() {
    const speed = 0.5;

    for (const [buildingId, sprites] of this.buildingItemSprites) {
      const building = gameState.buildings.get(buildingId);
      if (!building || building.building_type !== "conveyor") continue;
      if (sprites.length === 0) continue;

      const dir = building.direction;
      const cx = building.x * TILE_SIZE + TILE_SIZE / 2;
      const cy = building.y * TILE_SIZE + TILE_SIZE / 2;
      const half = TILE_SIZE / 2 - 3;
      const spacing = 7;

      // Work on one axis based on direction
      // 0=North(-y), 1=East(+x), 2=South(+y), 3=West(-x)
      const horizontal = dir === 1 || dir === 3;
      const sign = (dir === 1 || dir === 2) ? 1 : -1; // +1 = increasing, -1 = decreasing

      const edge = horizontal ? cx + sign * half : cy + sign * half;
      const inputEdge = horizontal ? cx - sign * half : cy - sign * half;

      for (let idx = 0; idx < sprites.length; idx++) {
        const spr = sprites[idx];

        if (horizontal) {
          spr.y = cy;
          spr.x += sign * speed;
          // Always clamp to tile edge
          if (sign > 0) spr.x = Math.min(spr.x, edge);
          else spr.x = Math.max(spr.x, edge);
          // Behind previous item
          if (idx > 0) {
            const limit = sprites[idx - 1].x - sign * spacing;
            if (sign > 0) spr.x = Math.min(spr.x, limit);
            else spr.x = Math.max(spr.x, limit);
          }
          // Don't go behind input edge
          if (sign > 0) spr.x = Math.max(spr.x, inputEdge);
          else spr.x = Math.min(spr.x, inputEdge);
        } else {
          spr.x = cx;
          spr.y += sign * speed;
          if (sign > 0) spr.y = Math.min(spr.y, edge);
          else spr.y = Math.max(spr.y, edge);
          if (idx > 0) {
            const limit = sprites[idx - 1].y - sign * spacing;
            if (sign > 0) spr.y = Math.min(spr.y, limit);
            else spr.y = Math.max(spr.y, limit);
          }
          if (sign > 0) spr.y = Math.max(spr.y, inputEdge);
          else spr.y = Math.min(spr.y, inputEdge);
        }
      }
    }
  }

  private playAbsorbAnimation(bx: number, by: number, direction: number, itemName: string) {
    const cx = bx * TILE_SIZE + TILE_SIZE / 2;
    const cy = by * TILE_SIZE + TILE_SIZE / 2;
    const dxArr = [0, 1, 0, -1];
    const dyArr = [-1, 0, 1, 0];
    const inputDir = (direction + 2) % 4;
    // Start from one tile away on the input side
    const startX = cx + dxArr[inputDir] * TILE_SIZE;
    const startY = cy + dyArr[inputDir] * TILE_SIZE;

    const texture = `item_${itemName}`;
    const spr = this.add.sprite(startX, startY, texture)
      .setOrigin(0.5, 0.5)
      .setScale(0.7)
      .setDepth(55);

    // Glide smoothly to center of machine, then shrink and vanish
    this.tweens.chain({
      targets: spr,
      tweens: [
        {
          x: cx,
          y: cy,
          duration: 500,
          ease: "Linear",
        },
        {
          scale: 0,
          alpha: 0,
          duration: 200,
          ease: "Power2",
        },
      ],
      onComplete: () => spr.destroy(),
    });
  }

  private tryManualMine(gridX: number, gridY: number) {
    if (this.isMining) return;

    // Check if player is close enough (within 2 tiles)
    const playerGridX = Math.floor(this.playerSprite.x / TILE_SIZE);
    const playerGridY = Math.floor(this.playerSprite.y / TILE_SIZE);
    const dist = Math.abs(gridX - playerGridX) + Math.abs(gridY - playerGridY);
    if (dist > 2) return;

    // Check if tile has ore
    const tile = gameState.getTile(gridX, gridY);
    if (!tile || !ORE_TERRAINS.includes(tile.terrain)) return;
    if (tile.ore_remaining !== null && tile.ore_remaining <= 0) return;

    // Start mining with cooldown
    this.isMining = true;
    this.miningStartTime = this.time.now;
    this.miningTileX = gridX;
    this.miningTileY = gridY;

    this.time.delayedCall(this.miningDuration, async () => {
      try {
        await manualMine(gameState.playerId, gridX, gridY);
        const inv = await fetchInventory(gameState.playerId);
        gameState.setInventory(inv);
        if (tile.ore_remaining !== null) tile.ore_remaining--;
        // Flash feedback
        const flash = this.add.rectangle(
          gridX * TILE_SIZE + TILE_SIZE / 2,
          gridY * TILE_SIZE + TILE_SIZE / 2,
          TILE_SIZE, TILE_SIZE, 0xffffff, 0.5
        ).setDepth(200);
        this.time.delayedCall(150, () => flash.destroy());
      } catch (e: any) {
        console.warn("Mine failed:", e.message);
      }
      this.isMining = false;
    });
  }

  private async handleEKey() {
    // If GUI is open, close it
    if (gameState.guiBuilding) {
      gameState.guiBuilding = null;
      return;
    }

    // Check if cursor is hovering over a building — open its GUI from any distance
    const worldPoint = this.cameras.main.getWorldPoint(
      this.input.activePointer.x,
      this.input.activePointer.y
    );
    const cursorGridX = Math.floor(worldPoint.x / TILE_SIZE);
    const cursorGridY = Math.floor(worldPoint.y / TILE_SIZE);
    for (const [, b] of gameState.buildings) {
      if (b.x === cursorGridX && b.y === cursorGridY) {
        gameState.guiBuilding = b;
        const uiScene = this.scene.get("UIScene") as UIScene;
        uiScene.openGuiForBuilding();
        return;
      }
    }

    const playerGridX = Math.floor(this.playerSprite.x / TILE_SIZE);
    const playerGridY = Math.floor(this.playerSprite.y / TILE_SIZE);

    // Try manual mining - find nearest ore tile
    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = -2; dy <= 2; dy++) {
        const tx = playerGridX + dx;
        const ty = playerGridY + dy;
        const tile = gameState.getTile(tx, ty);
        if (tile && ORE_TERRAINS.includes(tile.terrain)) {
          this.tryManualMine(tx, ty);
          return;
        }
      }
    }
  }

  private getHoveredPowerLine(wx: number, wy: number): number | null {
    // Find the power connection closest to world point (within 6px)
    let bestDist = 6;
    let bestId: number | null = null;
    for (const conn of gameState.powerConnections) {
      const a = gameState.buildings.get(conn.power_station_id);
      const b = gameState.buildings.get(conn.building_id);
      if (!a || !b) continue;
      const ax = a.x * TILE_SIZE + TILE_SIZE / 2;
      const ay = a.y * TILE_SIZE + TILE_SIZE / 2;
      const bx = b.x * TILE_SIZE + TILE_SIZE / 2;
      const by = b.y * TILE_SIZE + TILE_SIZE / 2;
      // Point-to-segment distance
      const dx = bx - ax, dy = by - ay;
      const len2 = dx * dx + dy * dy;
      if (len2 === 0) continue;
      const t = Math.max(0, Math.min(1, ((wx - ax) * dx + (wy - ay) * dy) / len2));
      const px = ax + t * dx, py = ay + t * dy;
      const dist = Math.sqrt((wx - px) * (wx - px) + (wy - py) * (wy - py));
      if (dist < bestDist) {
        bestDist = dist;
        bestId = conn.id;
      }
    }
    return bestId;
  }

  private checkChunkLoading() {
    const gridX = Math.floor(this.playerSprite.x / TILE_SIZE);
    const gridY = Math.floor(this.playerSprite.y / TILE_SIZE);
    const chunkX = Math.floor(gridX / CHUNK_SIZE);
    const chunkY = Math.floor(gridY / CHUNK_SIZE);

    // Only reload when player moves to a new chunk
    if (chunkX === this.lastChunkX && chunkY === this.lastChunkY) return;
    this.lastChunkX = chunkX;
    this.lastChunkY = chunkY;

    this.loadChunksAround(gridX, gridY);
  }

  private async loadChunksAround(centerX: number, centerY: number) {
    const chunkCX = Math.floor(centerX / CHUNK_SIZE);
    const chunkCY = Math.floor(centerY / CHUNK_SIZE);

    // Load 3x3 chunks around the player's chunk
    const neededChunks: string[] = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const key = `${chunkCX + dx},${chunkCY + dy}`;
        if (!this.loadedChunks.has(key)) {
          neededChunks.push(key);
        }
      }
    }

    // Unload distant chunks
    for (const key of this.loadedChunks) {
      const [cx, cy] = key.split(",").map(Number);
      if (Math.abs(cx - chunkCX) > 2 || Math.abs(cy - chunkCY) > 2) {
        this.unloadChunk(cx, cy);
        this.loadedChunks.delete(key);
      }
    }

    // Load needed chunks in parallel
    const promises = neededChunks.map((key) => {
      const [cx, cy] = key.split(",").map(Number);
      this.loadedChunks.add(key);
      return this.loadChunk(cx, cy);
    });
    await Promise.all(promises);
  }

  private async loadChunk(chunkX: number, chunkY: number) {
    const x1 = chunkX * CHUNK_SIZE;
    const y1 = chunkY * CHUNK_SIZE;
    const x2 = x1 + CHUNK_SIZE;
    const y2 = y1 + CHUNK_SIZE;

    try {
      const tiles = await fetchTiles(x1, y1, x2, y2);
      for (const tile of tiles) {
        const key = `${tile.x},${tile.y}`;
        if (this.tileSprites.has(key)) continue;
        const texture = TERRAIN_TEXTURES[tile.terrain] || "tile_grass";
        const spr = this.add
          .sprite(tile.x * TILE_SIZE, tile.y * TILE_SIZE, texture)
          .setOrigin(0, 0)
          .setDepth(0);
        this.tileSprites.set(key, spr);
        gameState.tiles.set(key, tile);
      }
    } catch (e) {
      console.warn(`Failed to load chunk ${chunkX},${chunkY}:`, e);
      this.loadedChunks.delete(`${chunkX},${chunkY}`);
    }
  }

  private unloadChunk(chunkX: number, chunkY: number) {
    const x1 = chunkX * CHUNK_SIZE;
    const y1 = chunkY * CHUNK_SIZE;
    for (let y = y1; y < y1 + CHUNK_SIZE; y++) {
      for (let x = x1; x < x1 + CHUNK_SIZE; x++) {
        const key = `${x},${y}`;
        const spr = this.tileSprites.get(key);
        if (spr) {
          spr.destroy();
          this.tileSprites.delete(key);
        }
        gameState.tiles.delete(key);
      }
    }
  }

  private drawPowerLines() {
    this.powerLineGfx.clear();

    const worldPoint = this.cameras.main.getWorldPoint(
      this.input.activePointer.x,
      this.input.activePointer.y
    );
    const ctrlHeld = this.input.keyboard!.addKey("CTRL").isDown;
    const hoveredLineId = (gameState.selectedTool === "delete" && ctrlHeld)
      ? this.getHoveredPowerLine(worldPoint.x, worldPoint.y)
      : null;

    for (const conn of gameState.powerConnections) {
      const station = gameState.buildings.get(conn.power_station_id);
      const target = gameState.buildings.get(conn.building_id);
      if (station && target) {
        const sx = station.x * TILE_SIZE + TILE_SIZE / 2;
        const sy = station.y * TILE_SIZE + TILE_SIZE / 2;
        const tx = target.x * TILE_SIZE + TILE_SIZE / 2;
        const ty = target.y * TILE_SIZE + TILE_SIZE / 2;
        if (conn.id === hoveredLineId) {
          this.powerLineGfx.lineStyle(3, 0xff3333, 0.9);
        } else {
          this.powerLineGfx.lineStyle(2, 0xffaa00, 0.5);
        }
        this.powerLineGfx.lineBetween(sx, sy, tx, ty);
      }
    }

    // Preview line from selected source to mouse cursor
    if (gameState.selectedTool === "power_line" && gameState.powerLineSource) {
      const src = gameState.powerLineSource;
      const sx = src.x * TILE_SIZE + TILE_SIZE / 2;
      const sy = src.y * TILE_SIZE + TILE_SIZE / 2;
      const worldPoint = this.cameras.main.getWorldPoint(
        this.input.activePointer.x,
        this.input.activePointer.y
      );
      const cursorGridX = Math.floor(worldPoint.x / TILE_SIZE);
      const cursorGridY = Math.floor(worldPoint.y / TILE_SIZE);
      const dist = Math.abs(cursorGridX - src.x) + Math.abs(cursorGridY - src.y);
      const color = dist <= 5 ? 0xffdd00 : 0xff3333;
      this.powerLineGfx.lineStyle(1, color, 0.6);
      this.powerLineGfx.lineBetween(sx, sy, worldPoint.x, worldPoint.y);
    }
  }
}
