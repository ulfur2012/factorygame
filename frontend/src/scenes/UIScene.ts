import Phaser from "phaser";
import { gameState } from "../state/GameState";
import { fetchInventory, transferToBuilding, takeFromBuilding, setRecipe } from "../network/api";

const TOOLS = [
  { key: "miner", label: "Miner [1]", color: 0x666666 },
  { key: "smelter", label: "Smelter [2]", color: 0x994400 },
  { key: "constructor", label: "Constr [3]", color: 0x1a3366 },
  { key: "conveyor", label: "Belt [4]", color: 0x555555 },
  { key: "container", label: "Crate [5]", color: 0x8b6b3e },
  { key: "power_pole", label: "Pole [6]", color: 0x885533 },
  { key: "power_station", label: "Power [7]", color: 0x333333 },
  { key: "power_line", label: "PwrLine [8]", color: 0x888800 },
  { key: "delete", label: "Delete [9]", color: 0x990000 },
];

const BUILDING_COLORS: Record<string, number> = {
  miner: 0x8b6914,
  smelter: 0xff4400,
  constructor: 0x2288ff,
  container: 0x8b6b3e,
  power_pole: 0xffaa00,
  power_station: 0xffdd00,
  conveyor: 0x888888,
};

const BUILDING_NAMES: Record<string, string> = {
  miner: "Miner",
  smelter: "Smelter",
  constructor: "Constructor",
  container: "Container",
  power_pole: "Power Pole",
  power_station: "Power Station",
  conveyor: "Conveyor",
};

const DIR_NAMES = ["North", "East", "South", "West"];

export class UIScene extends Phaser.Scene {
  private toolButtons: Phaser.GameObjects.Container[] = [];
  private infoText!: Phaser.GameObjects.Text;
  private directionText!: Phaser.GameObjects.Text;

  // Inventory panel
  private inventoryContainer!: Phaser.GameObjects.Container;
  private inventoryBg!: Phaser.GameObjects.Rectangle;
  private inventoryTitle!: Phaser.GameObjects.Text;
  private inventoryDynamic: Phaser.GameObjects.GameObject[] = [];
  private selectedItemText!: Phaser.GameObjects.Text;

  // Building GUI (fullscreen overlay)
  private guiContainer!: Phaser.GameObjects.Container;
  private guiDynamicObjects: Phaser.GameObjects.GameObject[] = [];
  private guiLastBuildingId: number | null = null;
  private guiLastTickTime = 0;

  // Pause menu
  private pauseContainer!: Phaser.GameObjects.Container;
  private pauseDynamic: Phaser.GameObjects.GameObject[] = [];
  private pauseBuilt = false;

  constructor() {
    super("UIScene");
  }

  create() {
    // Toolbar at bottom
    const barY = this.scale.height - 60;

    TOOLS.forEach((tool, i) => {
      const x = 20 + i * 130;
      const container = this.add.container(x, barY);

      const bg = this.add
        .rectangle(0, 0, 120, 50, tool.color, 0.8)
        .setOrigin(0, 0)
        .setStrokeStyle(2, 0xffffff, 0.5)
        .setInteractive({ useHandCursor: true });

      const label = this.add
        .text(60, 25, tool.label, {
          fontSize: "14px",
          color: "#ffffff",
          fontFamily: "monospace",
        })
        .setOrigin(0.5, 0.5);

      container.add([bg, label]);
      this.toolButtons.push(container);

      bg.on("pointerdown", () => {
        if (gameState.selectedTool === tool.key) {
          gameState.selectedTool = null;
        } else {
          gameState.selectedTool = tool.key;
          gameState.powerLineSource = null;
        }
        this.updateToolHighlights();
      });
    });

    // Info text top-left
    this.infoText = this.add
      .text(10, 10, "", {
        fontSize: "14px",
        color: "#ffffff",
        fontFamily: "monospace",
        backgroundColor: "#000000aa",
        padding: { x: 8, y: 4 },
      })
      .setDepth(200);

    // Direction indicator
    this.directionText = this.add
      .text(10, 40, "", {
        fontSize: "12px",
        color: "#cccccc",
        fontFamily: "monospace",
        backgroundColor: "#000000aa",
        padding: { x: 8, y: 4 },
      })
      .setDepth(200);

    // Keyboard shortcuts
    this.input.keyboard!.on("keydown-ONE", () => {
      gameState.selectedTool =
        gameState.selectedTool === "miner" ? null : "miner";
      gameState.powerLineSource = null;
      this.updateToolHighlights();
    });
    this.input.keyboard!.on("keydown-TWO", () => {
      gameState.selectedTool =
        gameState.selectedTool === "smelter" ? null : "smelter";
      gameState.powerLineSource = null;
      this.updateToolHighlights();
    });
    this.input.keyboard!.on("keydown-THREE", () => {
      gameState.selectedTool =
        gameState.selectedTool === "constructor" ? null : "constructor";
      gameState.powerLineSource = null;
      this.updateToolHighlights();
    });
    this.input.keyboard!.on("keydown-FOUR", () => {
      gameState.selectedTool =
        gameState.selectedTool === "conveyor" ? null : "conveyor";
      gameState.powerLineSource = null;
      this.updateToolHighlights();
    });
    this.input.keyboard!.on("keydown-FIVE", () => {
      gameState.selectedTool =
        gameState.selectedTool === "container" ? null : "container";
      gameState.powerLineSource = null;
      this.updateToolHighlights();
    });
    this.input.keyboard!.on("keydown-SIX", () => {
      gameState.selectedTool =
        gameState.selectedTool === "power_pole" ? null : "power_pole";
      gameState.powerLineSource = null;
      this.updateToolHighlights();
    });
    this.input.keyboard!.on("keydown-SEVEN", () => {
      gameState.selectedTool =
        gameState.selectedTool === "power_station" ? null : "power_station";
      gameState.powerLineSource = null;
      this.updateToolHighlights();
    });
    this.input.keyboard!.on("keydown-EIGHT", () => {
      gameState.selectedTool =
        gameState.selectedTool === "power_line" ? null : "power_line";
      gameState.powerLineSource = null;
      this.updateToolHighlights();
    });
    this.input.keyboard!.on("keydown-NINE", () => {
      gameState.selectedTool =
        gameState.selectedTool === "delete" ? null : "delete";
      gameState.powerLineSource = null;
      this.updateToolHighlights();
    });
    this.input.keyboard!.on("keydown-ESC", () => {
      if (gameState.pauseMenuOpen) {
        gameState.pauseMenuOpen = false;
      } else if (gameState.guiBuilding) {
        gameState.guiBuilding = null;
      } else if (gameState.inventoryOpen) {
        gameState.inventoryOpen = false;
      } else if (gameState.selectedTool) {
        gameState.selectedTool = null;
        gameState.powerLineSource = null;
        this.updateToolHighlights();
      } else {
        gameState.pauseMenuOpen = true;
      }
    });

    // Toggle inventory with I or Tab
    this.input.keyboard!.on("keydown-I", () => {
      gameState.inventoryOpen = !gameState.inventoryOpen;
      if (gameState.inventoryOpen) {
        this.refreshInventory();
      }
    });
    this.input.keyboard!.on("keydown-TAB", (event: KeyboardEvent) => {
      event.preventDefault();
      gameState.inventoryOpen = !gameState.inventoryOpen;
      if (gameState.inventoryOpen) {
        this.refreshInventory();
      }
    });

    // Create inventory panel (initially hidden)
    this.createInventoryPanel();

    // Create GUI container (initially hidden)
    this.guiContainer = this.add.container(0, 0).setDepth(500).setVisible(false);

    // Create pause menu container (initially hidden)
    this.pauseContainer = this.add.container(0, 0).setDepth(600).setVisible(false);

    this.updateToolHighlights();
  }

  update() {
    const dirs = ["N", "E", "S", "W"];
    const tool = gameState.selectedTool || "none";
    const pwrSrc = gameState.powerLineSource
      ? ` | PwrSrc: ${gameState.powerLineSource.id}`
      : "";
    this.infoText.setText(
      `Tool: ${tool} | Buildings: ${gameState.buildings.size}${pwrSrc}`
    );
    this.directionText.setText(
      `Direction: ${dirs[gameState.selectedDirection]} [R to rotate]`
    );

    // Update inventory visibility
    this.inventoryContainer.setVisible(gameState.inventoryOpen);
    if (gameState.inventoryOpen) {
      this.updateInventoryDisplay();
    }

    // Update GUI visibility — only rebuild every 500ms or on building change
    const guiOpen = gameState.guiBuilding !== null;
    this.guiContainer.setVisible(guiOpen);
    if (guiOpen) {
      const now = this.time.now;
      const buildingChanged = gameState.guiBuilding!.id !== this.guiLastBuildingId;
      if (buildingChanged || now - this.guiLastTickTime > 500) {
        this.guiLastBuildingId = gameState.guiBuilding!.id;
        this.guiLastTickTime = now;
        this.rebuildGui();
      }
    } else {
      this.guiLastBuildingId = null;
    }

    // Pause menu
    if (gameState.pauseMenuOpen) {
      if (!this.pauseBuilt) {
        this.buildPauseMenu();
        this.pauseBuilt = true;
      }
      this.pauseContainer.setVisible(true);
    } else {
      if (this.pauseBuilt) {
        for (const obj of this.pauseDynamic) obj.destroy();
        this.pauseDynamic = [];
        this.pauseBuilt = false;
      }
      this.pauseContainer.setVisible(false);
    }
  }

  // --- Inventory Panel ---

  private createInventoryPanel() {
    const panelW = 250;
    const panelX = this.scale.width - panelW - 10;
    const panelY = 10;

    this.inventoryContainer = this.add.container(panelX, panelY).setDepth(300);

    this.inventoryBg = this.add
      .rectangle(0, 0, panelW, 60, 0x111122, 0.92)
      .setOrigin(0, 0)
      .setStrokeStyle(2, 0x5555aa, 0.8);

    this.inventoryTitle = this.add
      .text(10, 8, "Inventory [I]", {
        fontSize: "14px",
        color: "#8888cc",
        fontFamily: "monospace",
        fontStyle: "bold",
      });

    this.inventoryContainer.add([this.inventoryBg, this.inventoryTitle]);
    this.inventoryContainer.setVisible(false);

    // Selected item indicator (bottom of screen, next to toolbar)
    this.selectedItemText = this.add
      .text(this.scale.width / 2, this.scale.height - 70, "", {
        fontSize: "12px",
        color: "#ffcc44",
        fontFamily: "monospace",
        backgroundColor: "#000000aa",
        padding: { x: 6, y: 3 },
      })
      .setOrigin(0.5, 1)
      .setDepth(200);
  }

  private async refreshInventory() {
    try {
      const items = await fetchInventory(gameState.playerId);
      gameState.setInventory(items);
    } catch (e) {
      console.warn("Failed to fetch inventory:", e);
    }
  }

  private updateInventoryDisplay() {
    for (const obj of this.inventoryDynamic) obj.destroy();
    this.inventoryDynamic = [];

    const slotSize = 44;
    const cols = 5;
    const padX = 10;
    const startY = 30;

    if (gameState.inventory.size === 0) {
      const t = this.add.text(10, startY, "(empty)", {
        fontSize: "12px", color: "#555566", fontFamily: "monospace",
      });
      this.inventoryContainer.add(t);
      this.inventoryDynamic.push(t);
      this.inventoryBg.setSize(250, startY + 30);
      return;
    }

    const items = Array.from(gameState.inventory.values()).filter(i => i.quantity > 0);
    const rows = Math.ceil(items.length / cols);

    items.forEach((item, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const sx = padX + col * slotSize;
      const sy = startY + row * slotSize;
      const isSelected = gameState.selectedItem === item.item_name;

      // Slot background
      const bg = this.add
        .rectangle(sx, sy, slotSize - 2, slotSize - 2, isSelected ? 0x334400 : 0x1a1a2e, 1)
        .setOrigin(0, 0)
        .setStrokeStyle(isSelected ? 2 : 1, isSelected ? 0x88ff00 : 0x444466, isSelected ? 1 : 0.5)
        .setInteractive({ useHandCursor: true });
      this.inventoryContainer.add(bg);
      this.inventoryDynamic.push(bg);

      bg.on("pointerdown", () => {
        if (gameState.selectedItem === item.item_name) {
          gameState.selectedItem = null;
        } else {
          gameState.selectedItem = item.item_name;
        }
      });

      // Item icon
      const texKey = `item_${item.item_name}`;
      if (this.textures.exists(texKey)) {
        const icon = this.add.sprite(
          sx + (slotSize - 2) / 2,
          sy + (slotSize - 2) / 2 - 4,
          texKey
        ).setOrigin(0.5, 0.5).setScale(1.8);
        this.inventoryContainer.add(icon);
        this.inventoryDynamic.push(icon);
      }

      // Quantity text
      const qtyText = this.add.text(
        sx + slotSize - 6, sy + slotSize - 14,
        `${item.quantity}`, {
          fontSize: "10px",
          color: "#ccccdd",
          fontFamily: "monospace",
          fontStyle: "bold",
        }
      ).setOrigin(1, 0);
      this.inventoryContainer.add(qtyText);
      this.inventoryDynamic.push(qtyText);

      // Item name (short)
      const shortName = item.item_name.replace(/_/g, " ").split(" ").map(w => w[0]).join("");
      const nameText = this.add.text(
        sx + 3, sy + 2,
        shortName, {
          fontSize: "8px",
          color: "#888899",
          fontFamily: "monospace",
        }
      );
      this.inventoryContainer.add(nameText);
      this.inventoryDynamic.push(nameText);
    });

    this.inventoryBg.setSize(250, startY + rows * slotSize + 8);

    // Update selected item indicator
    if (gameState.selectedItem) {
      const name = gameState.selectedItem.replace(/_/g, " ");
      this.selectedItemText.setText(`Selected: ${name} (click machine to transfer)`);
      this.selectedItemText.setVisible(true);
    } else {
      this.selectedItemText.setVisible(false);
    }
  }

  // --- Building GUI (fullscreen overlay) ---

  private clearGuiDynamic() {
    for (const obj of this.guiDynamicObjects) {
      obj.destroy();
    }
    this.guiDynamicObjects = [];
  }

  private addGuiObj<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.guiDynamicObjects.push(obj);
    this.guiContainer.add(obj);
    return obj;
  }

  private rebuildGui() {
    this.clearGuiDynamic();
    const b = gameState.guiBuilding;
    if (!b) return;

    const live = gameState.buildings.get(b.id);
    if (!live) return;

    const w = this.scale.width;
    const h = this.scale.height;
    const accentColor = BUILDING_COLORS[live.building_type] ?? 0xaaaaaa;
    const accentHex = `#${accentColor.toString(16).padStart(6, "0")}`;

    // Dim background overlay
    this.addGuiObj(
      this.add.rectangle(w / 2, h / 2, w, h, 0x000000, 0.7)
        .setInteractive() // block clicks through
    );

    // Panel
    const panelW = 420;
    const panelH = 460;
    const px = (w - panelW) / 2;
    const py = (h - panelH) / 2;

    // Panel shadow
    this.addGuiObj(
      this.add.rectangle(px + 4, py + 4, panelW, panelH, 0x000000, 0.4)
        .setOrigin(0, 0)
    );

    // Panel bg
    this.addGuiObj(
      this.add.rectangle(px, py, panelW, panelH, 0x1a1a2e, 0.97)
        .setOrigin(0, 0)
        .setStrokeStyle(2, accentColor, 0.9)
    );

    // Accent bar at top
    this.addGuiObj(
      this.add.rectangle(px, py, panelW, 4, accentColor, 1)
        .setOrigin(0, 0)
    );

    // Title
    const title = BUILDING_NAMES[live.building_type] ?? live.building_type;
    this.addGuiObj(
      this.add.text(px + 20, py + 16, title, {
        fontSize: "22px",
        color: accentHex,
        fontFamily: "monospace",
        fontStyle: "bold",
      })
    );

    // ID & position
    this.addGuiObj(
      this.add.text(px + panelW - 20, py + 20, `#${live.id}`, {
        fontSize: "13px",
        color: "#555566",
        fontFamily: "monospace",
      }).setOrigin(1, 0)
    );

    // Direction
    this.addGuiObj(
      this.add.text(px + 20, py + 46, `Facing: ${DIR_NAMES[live.direction]}`, {
        fontSize: "13px",
        color: "#8888aa",
        fontFamily: "monospace",
      })
    );

    // Separator
    this.addGuiObj(
      this.add.rectangle(px + 20, py + 68, panelW - 40, 1, 0x333355, 1)
        .setOrigin(0, 0)
    );

    let contentY = py + 82;
    const showInput = live.building_type !== "miner";
    const bufferCap = live.building_type === "container" ? 50
      : live.building_type === "conveyor" ? 3 : 10;

    // -- Buffers section (left side) — click bars to take items
    const inputItems = live.input_buffer ?? {};
    const outputItems = live.output_buffer ?? {};
    const hasInput = Object.values(inputItems).some(v => v > 0);
    const hasOutput = Object.values(outputItems).some(v => v > 0);
    const bufferBarW = 170;

    // Hint for take buttons
    if (hasInput || hasOutput) {
      this.addGuiObj(
        this.add.text(px + panelW - 20, contentY - 2, "Ctrl = take 10", {
          fontSize: "9px",
          color: "#555577",
          fontFamily: "monospace",
        }).setOrigin(1, 0)
      );
    }

    // Input buffer (skip for miners)
    if (showInput) {
      this.addGuiObj(
        this.add.text(px + 20, contentY, "INPUT", {
          fontSize: "11px",
          color: "#666688",
          fontFamily: "monospace",
          fontStyle: "bold",
        })
      );
      contentY += 18;

      if (hasInput) {
        for (const [name, qty] of Object.entries(inputItems)) {
          if (qty <= 0) continue;
          this.drawBufferBar(px + 20, contentY, bufferBarW, name, qty, bufferCap, 0x4488cc);
          contentY += 26;
        }
      } else {
        this.addGuiObj(
          this.add.text(px + 20, contentY, "Empty", {
            fontSize: "12px",
            color: "#444455",
            fontFamily: "monospace",
          })
        );
        contentY += 22;
      }
      contentY += 6;
    }

    // Output buffer
    this.addGuiObj(
      this.add.text(px + 20, contentY, "OUTPUT", {
        fontSize: "11px",
        color: "#666688",
        fontFamily: "monospace",
        fontStyle: "bold",
      })
    );
    contentY += 18;

    if (hasOutput) {
      for (const [name, qty] of Object.entries(outputItems)) {
        if (qty <= 0) continue;
        this.drawBufferBar(px + 20, contentY, bufferBarW, name, qty, bufferCap, accentColor);
        contentY += 26;
      }
    } else {
      this.addGuiObj(
        this.add.text(px + 20, contentY, "Empty", {
          fontSize: "12px",
          color: "#444455",
          fontFamily: "monospace",
        })
      );
      contentY += 22;
    }

    contentY += 6;

    // -- Player Inventory (right side) --
    const invX = px + panelW / 2 + 10;
    let invY = py + 82;
    this.addGuiObj(
      this.add.text(invX, invY, "INVENTORY", {
        fontSize: "11px",
        color: "#666688",
        fontFamily: "monospace",
        fontStyle: "bold",
      })
    );
    invY += 18;

    if (gameState.inventory.size === 0) {
      this.addGuiObj(
        this.add.text(invX, invY, "Empty", {
          fontSize: "12px",
          color: "#444455",
          fontFamily: "monospace",
        })
      );
    } else {
      for (const [, item] of gameState.inventory) {
        if (item.quantity <= 0) continue;
        const displayName = item.item_name.replace(/_/g, " ");
        this.addGuiObj(
          this.add.text(invX, invY, `${displayName}: ${item.quantity}`, {
            fontSize: "12px",
            color: "#bbbbcc",
            fontFamily: "monospace",
          })
        );
        invY += 18;
      }
    }

    contentY = Math.max(contentY, invY) + 10;

    // Separator
    this.addGuiObj(
      this.add.rectangle(px + 20, contentY, panelW - 40, 1, 0x333355, 1)
        .setOrigin(0, 0)
    );
    contentY += 14;

    // -- Building-specific content --
    if (live.building_type === "miner") {
      this.buildMinerGui(px, contentY, panelW, live);
    } else if (live.building_type === "smelter" || live.building_type === "constructor") {
      this.buildSmelterGui(px, contentY, panelW, live);
    } else if (live.building_type === "power_station") {
      this.buildPowerStationGui(px, contentY, panelW, live);
    }

    // --- Action buttons area (fixed at bottom of panel) ---
    const actionsY = py + panelH - 100;
    const btnW = panelW - 40;

    // Separator
    this.addGuiObj(
      this.add.rectangle(px + 20, actionsY - 6, btnW, 1, 0x333355, 1)
        .setOrigin(0, 0)
    );

    // Take all button - takes all items from the building
    const hasAny = hasInput || hasOutput;
    if (hasAny) {
      // Collect all items from both buffers (don't merge — same item can be in both)
      const takeList: { name: string; qty: number }[] = [];
      for (const [name, qty] of Object.entries(outputItems)) {
        if (qty > 0) takeList.push({ name, qty });
      }
      for (const [name, qty] of Object.entries(inputItems)) {
        if (qty > 0) takeList.push({ name, qty });
      }

      const takeBtn = this.addGuiObj(
        this.add.rectangle(px + 20, actionsY, btnW, 28, 0x222233, 1)
          .setOrigin(0, 0)
          .setStrokeStyle(1, 0x4488cc, 0.7)
          .setInteractive({ useHandCursor: true })
      );
      const takeLbl = this.addGuiObj(
        this.add.text(px + panelW / 2, actionsY + 14, "Take 1  (Ctrl = take all)", {
          fontSize: "11px",
          color: "#4488cc",
          fontFamily: "monospace",
        }).setOrigin(0.5, 0.5)
      );

      const buildingId = live.id;
      (takeBtn as Phaser.GameObjects.Rectangle).on("pointerdown", async () => {
        const ctrlDown = this.input.keyboard!.addKey("CTRL").isDown;
        const maxAmount = ctrlDown ? 100 : 1;
        for (const { name, qty } of takeList) {
          const take = Math.min(qty, maxAmount);
          try {
            await takeFromBuilding(gameState.playerId, buildingId, name, take);
          } catch (e: any) { console.warn("Take failed:", e); }
        }
        await this.refreshInventory();
      });
    }

    // Transfer button when item selected
    if (gameState.selectedItem && live.building_type !== "miner" && live.building_type !== "conveyor") {
      const itemName = gameState.selectedItem.replace(/_/g, " ");
      const hasItem = gameState.inventory.has(gameState.selectedItem) &&
        (gameState.inventory.get(gameState.selectedItem)?.quantity ?? 0) > 0;
      const transferY = actionsY + 34;

      const transferBtn = this.addGuiObj(
        this.add.rectangle(px + 20, transferY, btnW, 28, hasItem ? 0x223322 : 0x222222, 1)
          .setOrigin(0, 0)
          .setStrokeStyle(1, hasItem ? 0x44cc44 : 0x444444, 0.7)
          .setInteractive({ useHandCursor: hasItem })
      );
      this.addGuiObj(
        this.add.text(px + panelW / 2, transferY + 14,
          hasItem ? `Transfer 1 ${itemName}` : `No ${itemName} in inventory`, {
          fontSize: "11px",
          color: hasItem ? "#44cc44" : "#666666",
          fontFamily: "monospace",
        }).setOrigin(0.5, 0.5)
      );
      if (hasItem) {
        (transferBtn as Phaser.GameObjects.Rectangle).on("pointerdown", async () => {
          try {
            await transferToBuilding(gameState.playerId, live.id, gameState.selectedItem!, 1);
            await this.refreshInventory();
          } catch (e: any) {
            console.warn("Transfer failed:", e.message);
          }
        });
      }
    }

    // Close hint at bottom
    this.addGuiObj(
      this.add.text(px + panelW / 2, py + panelH - 18, "Press E or ESC to close", {
        fontSize: "11px",
        color: "#555566",
        fontFamily: "monospace",
      }).setOrigin(0.5, 0.5)
    );
  }

  private drawTakeButton(x: number, y: number, buildingId: number, itemName: string) {
    const btn = this.addGuiObj(
      this.add.rectangle(x, y, 36, 18, 0x223322, 1)
        .setOrigin(0, 0)
        .setStrokeStyle(1, 0x44aa44, 0.7)
        .setInteractive({ useHandCursor: true })
    );
    this.addGuiObj(
      this.add.text(x + 18, y + 9, "Take", {
        fontSize: "9px",
        color: "#44cc44",
        fontFamily: "monospace",
      }).setOrigin(0.5, 0.5)
    );
    (btn as Phaser.GameObjects.Rectangle).on("pointerdown", async () => {
      const amount = this.input.keyboard!.addKey("CTRL").isDown ? 10 : 1;
      try {
        await takeFromBuilding(gameState.playerId, buildingId, itemName, amount);
        await this.refreshInventory();
      } catch (e: any) {
        console.warn("Take failed:", e.message);
      }
    });
  }

  private drawBufferBar(
    x: number, y: number, width: number,
    itemName: string, qty: number, max: number, color: number
  ) {
    const fill = Math.min(qty / max, 1);
    const displayName = itemName.replace(/_/g, " ");

    // Bar background
    this.addGuiObj(
      this.add.rectangle(x, y, width, 18, 0x222233, 1)
        .setOrigin(0, 0)
    );
    // Bar fill
    if (fill > 0) {
      this.addGuiObj(
        this.add.rectangle(x, y, width * fill, 18, color, 0.6)
          .setOrigin(0, 0)
      );
    }
    // Bar border
    this.addGuiObj(
      this.add.rectangle(x, y, width, 18)
        .setOrigin(0, 0)
        .setFillStyle(0x000000, 0)
        .setStrokeStyle(1, 0x444466, 0.5)
    );
    // Label
    this.addGuiObj(
      this.add.text(x + 6, y + 2, `${displayName}`, {
        fontSize: "11px",
        color: "#ddddee",
        fontFamily: "monospace",
      })
    );
    // Quantity
    this.addGuiObj(
      this.add.text(x + width - 6, y + 2, `${qty}/${max}`, {
        fontSize: "11px",
        color: "#aaaacc",
        fontFamily: "monospace",
      }).setOrigin(1, 0)
    );
  }

  private buildMinerGui(
    px: number, y: number, panelW: number,
    live: { id: number; x: number; y: number; progress_ticks: number }
  ) {
    // Show what ore this miner is on
    const tile = gameState.getTile(live.x, live.y);
    const oreName = tile ? tile.terrain.replace(/_/g, " ") : "unknown";
    this.addGuiObj(
      this.add.text(px + 20, y, "Mining:", {
        fontSize: "11px",
        color: "#666688",
        fontFamily: "monospace",
        fontStyle: "bold",
      })
    );
    this.addGuiObj(
      this.add.text(px + 80, y, `${oreName}  (infinite)`, {
        fontSize: "13px",
        color: "#88cc88",
        fontFamily: "monospace",
      })
    );
    y += 22;

    // Power status
    const powered = this.isBuildingPowered(live.id);
    this.addGuiObj(
      this.add.text(px + 20, y, "Power:", {
        fontSize: "11px",
        color: "#666688",
        fontFamily: "monospace",
        fontStyle: "bold",
      })
    );
    this.addGuiObj(
      this.add.text(px + 80, y, powered ? "CONNECTED" : "NO POWER", {
        fontSize: "13px",
        color: powered ? "#44cc44" : "#cc4444",
        fontFamily: "monospace",
        fontStyle: "bold",
      })
    );
  }

  private buildSmelterGui(
    px: number, y: number, panelW: number,
    live: { id: number; building_type: string; recipe_id: number | null; progress_ticks: number }
  ) {
    // Current recipe
    const smelterRecipes = gameState.recipes.filter(r => r.building_type === live.building_type);

    this.addGuiObj(
      this.add.text(px + 20, y, "RECIPE", {
        fontSize: "11px",
        color: "#666688",
        fontFamily: "monospace",
        fontStyle: "bold",
      })
    );
    y += 20;

    // Recipe buttons
    for (const recipe of smelterRecipes) {
      const isActive = live.recipe_id === recipe.id;
      const btnColor = isActive ? 0x443300 : 0x222233;
      const borderColor = isActive ? 0xff8800 : 0x444466;
      const btnW = panelW - 40;

      const btn = this.addGuiObj(
        this.add.rectangle(px + 20, y, btnW, 30, btnColor, 1)
          .setOrigin(0, 0)
          .setStrokeStyle(isActive ? 2 : 1, borderColor, isActive ? 0.9 : 0.5)
          .setInteractive({ useHandCursor: true })
      );

      // Recipe name - resolve item IDs to names
      const itemById = (id: number) => {
        const item = gameState.items.find(it => it.id === id);
        return item ? item.name.replace(/_/g, " ") : "?";
      };
      const ingredients = recipe.ingredients?.map(
        (i) => `${i.quantity}x ${itemById(i.item_id)}`
      ).join(" + ") ?? "";
      const outputName = itemById(recipe.output_item_id);
      const label = `${ingredients}  ->  ${outputName}`;

      this.addGuiObj(
        this.add.text(px + 30, y + 8, label, {
          fontSize: "11px",
          color: isActive ? "#ffcc66" : "#aaaacc",
          fontFamily: "monospace",
        })
      );

      if (isActive) {
        this.addGuiObj(
          this.add.text(px + btnW + 8, y + 8, "ACTIVE", {
            fontSize: "10px",
            color: "#ff8800",
            fontFamily: "monospace",
            fontStyle: "bold",
          })
        );
      }

      btn.on("pointerdown", async () => {
        try {
          await setRecipe(live.id, recipe.id);
          live.recipe_id = recipe.id;
        } catch (e: any) {
          console.warn("Set recipe failed:", e.message);
        }
      });

      y += 36;
    }

    // Progress
    if (live.progress_ticks > 0) {
      y += 6;
      this.addGuiObj(
        this.add.text(px + 20, y, `Progress: ${live.progress_ticks} ticks`, {
          fontSize: "12px",
          color: "#aaaacc",
          fontFamily: "monospace",
        })
      );
    }
  }

  private buildPowerStationGui(
    px: number, y: number, panelW: number,
    live: { id: number; input_buffer: Record<string, number>; progress_ticks: number }
  ) {
    const coal = live.input_buffer?.["coal"] ?? 0;

    // Fuel remaining time
    // Each coal lasts 12 ticks (12 seconds at 1s tick rate)
    // Current coal is partially burned: remaining ticks = (12 - progress) + (coal-1)*12
    const ticksLeft = coal > 0
      ? (12 - live.progress_ticks) + (coal - 1) * 12
      : 0;
    const secondsLeft = ticksLeft; // 1 tick = 1 second
    const minutes = Math.floor(secondsLeft / 60);
    const secs = secondsLeft % 60;
    const timeStr = minutes > 0 ? `${minutes}m ${secs}s` : `${secs}s`;

    this.addGuiObj(
      this.add.text(px + 20, y, "Fuel:", {
        fontSize: "11px",
        color: "#666688",
        fontFamily: "monospace",
        fontStyle: "bold",
      })
    );
    this.addGuiObj(
      this.add.text(px + 70, y, `${coal} coal  (${timeStr} remaining)  |  1 coal = 12s`, {
        fontSize: "13px",
        color: coal > 0 ? "#ffcc44" : "#cc4444",
        fontFamily: "monospace",
      })
    );
    y += 24;

    // Burn progress bar
    this.addGuiObj(
      this.add.text(px + 20, y, "Burning:", {
        fontSize: "11px",
        color: "#666688",
        fontFamily: "monospace",
        fontStyle: "bold",
      })
    );
    this.drawBufferBar(px + 90, y, 120, "progress", live.progress_ticks, 12, 0xff6600);
    y += 28;

    // Connected buildings
    const connections = gameState.powerConnections.filter(
      c => c.power_station_id === live.id || c.building_id === live.id
    );
    this.addGuiObj(
      this.add.text(px + 20, y, "Powering:", {
        fontSize: "11px",
        color: "#666688",
        fontFamily: "monospace",
        fontStyle: "bold",
      })
    );
    this.addGuiObj(
      this.add.text(px + 90, y, `${connections.length} building${connections.length !== 1 ? "s" : ""}`, {
        fontSize: "13px",
        color: connections.length > 0 ? "#88cc88" : "#888888",
        fontFamily: "monospace",
      })
    );
    y += 30;

    // Transfer coal button
    const btnW = panelW - 40;
    const hasCoal = gameState.inventory.has("coal") &&
      (gameState.inventory.get("coal")?.quantity ?? 0) > 0;

    const btn = this.addGuiObj(
      this.add.rectangle(px + 20, y, btnW, 36, hasCoal ? 0x333300 : 0x222222, 1)
        .setOrigin(0, 0)
        .setStrokeStyle(1, hasCoal ? 0xffdd00 : 0x444444, 0.7)
        .setInteractive({ useHandCursor: hasCoal })
    );
    this.addGuiObj(
      this.add.text(px + panelW / 2, y + 18,
        hasCoal ? "Transfer 1 coal from inventory" : "No coal in inventory", {
        fontSize: "12px",
        color: hasCoal ? "#ffdd00" : "#666666",
        fontFamily: "monospace",
      }).setOrigin(0.5, 0.5)
    );

    if (hasCoal) {
      btn.on("pointerdown", async () => {
        try {
          await transferToBuilding(gameState.playerId, live.id, "coal", 1);
          await this.refreshInventory();
        } catch (e: any) {
          console.warn("Transfer failed:", e.message);
        }
      });
    }
  }

  private isBuildingPowered(buildingId: number): boolean {
    return gameState.powerConnections.some(c => c.building_id === buildingId);
  }

  // Public method for GameScene to open GUI
  public openGuiForBuilding() {
    this.refreshInventory();
  }

  public closeGui() {
    gameState.guiBuilding = null;
  }

  private updateToolHighlights() {
    TOOLS.forEach((tool, i) => {
      const container = this.toolButtons[i];
      const bg = container.list[0] as Phaser.GameObjects.Rectangle;
      if (gameState.selectedTool === tool.key) {
        bg.setStrokeStyle(3, 0x00ff00, 1);
      } else {
        bg.setStrokeStyle(2, 0xffffff, 0.5);
      }
    });
  }

  private buildPauseMenu() {
    const w = this.scale.width;
    const h = this.scale.height;

    const addObj = <T extends Phaser.GameObjects.GameObject>(obj: T): T => {
      this.pauseDynamic.push(obj);
      this.pauseContainer.add(obj);
      return obj;
    };

    // Dim overlay
    addObj(
      this.add.rectangle(w / 2, h / 2, w, h, 0x000000, 0.75)
        .setInteractive()
    );

    // Panel
    const panelW = 320;
    const panelH = 345;
    const px = (w - panelW) / 2;
    const py = (h - panelH) / 2;

    addObj(
      this.add.rectangle(px + 3, py + 3, panelW, panelH, 0x000000, 0.4)
        .setOrigin(0, 0)
    );
    addObj(
      this.add.rectangle(px, py, panelW, panelH, 0x1a1a2e, 0.97)
        .setOrigin(0, 0)
        .setStrokeStyle(2, 0x5555aa, 0.8)
    );
    addObj(
      this.add.rectangle(px, py, panelW, 4, 0x5555aa, 1)
        .setOrigin(0, 0)
    );

    // Title
    addObj(
      this.add.text(px + panelW / 2, py + 28, "PAUSED", {
        fontSize: "24px",
        color: "#8888cc",
        fontFamily: "monospace",
        fontStyle: "bold",
      }).setOrigin(0.5, 0.5)
    );

    // Buttons
    const buttons = [
      { label: "Resume", color: 0x44aa44, action: () => { gameState.pauseMenuOpen = false; } },
      { label: "Save", color: 0x4488cc, action: () => { console.log("Save - auto-saved"); } },
      { label: "World Data", color: 0x557788, action: () => { this.showWorldData(addObj); } },
      { label: "Settings", color: 0x666666, action: () => { console.log("Settings - coming soon"); } },
      { label: "Quit to Menu", color: 0x886644, action: () => {
        gameState.pauseMenuOpen = false;
        this.scene.stop("GameScene");
        this.scene.stop("UIScene");
        this.scene.start("MainMenuScene");
      }},
      { label: "Quit to Desktop", color: 0x993333, action: () => { window.close(); } },
    ];

    const btnW = panelW - 60;
    const btnH = 36;
    const startY = py + 60;
    const gap = 8;

    buttons.forEach((btn, i) => {
      const by = startY + i * (btnH + gap);

      const bg = addObj(
        this.add.rectangle(px + 30, by, btnW, btnH, btn.color, 0.8)
          .setOrigin(0, 0)
          .setStrokeStyle(1, 0xffffff, 0.2)
          .setInteractive({ useHandCursor: true })
      );

      addObj(
        this.add.text(px + panelW / 2, by + btnH / 2, btn.label, {
          fontSize: "15px",
          color: "#ffffff",
          fontFamily: "monospace",
          fontStyle: "bold",
        }).setOrigin(0.5, 0.5)
      );

      bg.on("pointerover", () => {
        bg.setStrokeStyle(2, 0xffffff, 0.8);
      });
      bg.on("pointerout", () => {
        bg.setStrokeStyle(1, 0xffffff, 0.2);
      });
      bg.on("pointerdown", btn.action);
    });

    // Hint
    addObj(
      this.add.text(px + panelW / 2, py + panelH - 16, "ESC to resume", {
        fontSize: "10px",
        color: "#444466",
        fontFamily: "monospace",
      }).setOrigin(0.5, 0.5)
    );
  }

  private async showWorldData(addObj: <T extends Phaser.GameObjects.GameObject>(obj: T) => T) {
    // Fetch world info
    let worldName = "unknown";
    let worldSeed = 0;
    try {
      const res = await fetch("/api/world/info");
      const data = await res.json();
      worldName = data.name;
      worldSeed = data.seed;
    } catch (e) {
      console.warn("Failed to fetch world info:", e);
    }

    const w = this.scale.width;
    const h = this.scale.height;
    const panelW = 340;
    const panelH = 200;
    const px = (w - panelW) / 2;
    const py = (h - panelH) / 2;

    // Overlay on top of pause menu
    addObj(
      this.add.rectangle(w / 2, h / 2, w, h, 0x000000, 0.5)
        .setInteractive()
    );

    addObj(
      this.add.rectangle(px, py, panelW, panelH, 0x111128, 0.98)
        .setOrigin(0, 0)
        .setStrokeStyle(2, 0x557788, 0.9)
    );
    addObj(
      this.add.rectangle(px, py, panelW, 4, 0x557788, 1)
        .setOrigin(0, 0)
    );

    addObj(
      this.add.text(px + panelW / 2, py + 24, "WORLD DATA", {
        fontSize: "20px", color: "#88aacc", fontFamily: "monospace", fontStyle: "bold",
      }).setOrigin(0.5, 0.5)
    );

    // World name
    addObj(this.add.text(px + 20, py + 55, "Name:", {
      fontSize: "13px", color: "#666688", fontFamily: "monospace", fontStyle: "bold",
    }));
    addObj(this.add.text(px + 90, py + 55, worldName, {
      fontSize: "15px", color: "#ddddee", fontFamily: "monospace",
    }));

    // Seed
    addObj(this.add.text(px + 20, py + 82, "Seed:", {
      fontSize: "13px", color: "#666688", fontFamily: "monospace", fontStyle: "bold",
    }));
    addObj(this.add.text(px + 90, py + 82, `${worldSeed}`, {
      fontSize: "15px", color: "#ffcc44", fontFamily: "monospace",
    }));

    // Building count
    addObj(this.add.text(px + 20, py + 109, "Buildings:", {
      fontSize: "13px", color: "#666688", fontFamily: "monospace", fontStyle: "bold",
    }));
    addObj(this.add.text(px + 120, py + 109, `${gameState.buildings.size}`, {
      fontSize: "15px", color: "#ddddee", fontFamily: "monospace",
    }));

    // Close button
    const closeBtn = addObj(
      this.add.rectangle(px + panelW / 2, py + panelH - 30, 120, 30, 0x555555, 0.8)
        .setStrokeStyle(1, 0xffffff, 0.3)
        .setInteractive({ useHandCursor: true })
    );
    addObj(
      this.add.text(px + panelW / 2, py + panelH - 30, "Close", {
        fontSize: "13px", color: "#ffffff", fontFamily: "monospace",
      }).setOrigin(0.5, 0.5)
    );
    closeBtn.on("pointerdown", () => {
      // Rebuild pause menu to clear overlay
      for (const obj of this.pauseDynamic) obj.destroy();
      this.pauseDynamic = [];
      this.pauseBuilt = false;
    });
  }
}
