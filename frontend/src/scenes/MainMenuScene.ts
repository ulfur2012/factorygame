import Phaser from "phaser";

type MenuState = "main" | "new_game" | "load_world";
type InputField = "name" | "seed";

interface WorldInfo {
  name: string;
  seed: number;
}

export class MainMenuScene extends Phaser.Scene {
  private state: MenuState = "main";
  private dynamicObjects: Phaser.GameObjects.GameObject[] = [];
  private worldName = "";
  private worldSeed = "";
  private activeField: InputField = "name";
  private worldNameText!: Phaser.GameObjects.Text;
  private worldSeedText!: Phaser.GameObjects.Text;
  private nameBoxBorder!: Phaser.GameObjects.Rectangle;
  private seedBoxBorder!: Phaser.GameObjects.Rectangle;
  private worlds: WorldInfo[] = [];

  constructor() {
    super("MainMenuScene");
  }

  create() {
    this.state = "main";
    this.worldName = "";
    this.buildMain();
  }

  private clearDynamic() {
    for (const obj of this.dynamicObjects) obj.destroy();
    this.dynamicObjects = [];
  }

  private addObj<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.dynamicObjects.push(obj);
    return obj;
  }

  private makeButton(x: number, y: number, w: number, h: number, label: string, color: number, action: () => void) {
    this.addObj(
      this.add.rectangle(x + 2, y + 2, w, h, 0x000000, 0.3).setOrigin(0.5, 0.5)
    );
    const bg = this.addObj(
      this.add.rectangle(x, y, w, h, color, 0.85)
        .setOrigin(0.5, 0.5)
        .setStrokeStyle(2, 0xffffff, 0.2)
        .setInteractive({ useHandCursor: true })
    );
    this.addObj(
      this.add.text(x, y, label, {
        fontSize: "18px",
        color: "#ffffff",
        fontFamily: "monospace",
        fontStyle: "bold",
      }).setOrigin(0.5, 0.5)
    );
    bg.on("pointerover", () => bg.setStrokeStyle(2, 0xffffff, 0.8));
    bg.on("pointerout", () => bg.setStrokeStyle(2, 0xffffff, 0.2));
    bg.on("pointerdown", action);
  }

  // --- Main Menu ---
  private buildMain() {
    this.clearDynamic();
    const w = this.scale.width;
    const h = this.scale.height;

    this.addObj(this.add.rectangle(w / 2, h / 2, w, h, 0x0a0a1a));

    this.addObj(this.add.text(w / 2, h * 0.18, "FACTORY GAME", {
      fontSize: "48px", color: "#ffcc44", fontFamily: "monospace", fontStyle: "bold",
    }).setOrigin(0.5, 0.5));

    this.addObj(this.add.text(w / 2, h * 0.26, "Build. Automate. Expand.", {
      fontSize: "16px", color: "#666688", fontFamily: "monospace",
    }).setOrigin(0.5, 0.5));

    const btnW = 280, btnH = 48, startY = h * 0.38, gap = 12;
    const buttons = [
      { label: "Continue", color: 0x44aa44, action: () => this.continueGame() },
      { label: "New Game", color: 0x4488cc, action: () => this.showNewGame() },
      { label: "Load World", color: 0x888844, action: () => this.showLoadWorld() },
      { label: "Settings", color: 0x666666, action: () => {} },
      { label: "Exit", color: 0x993333, action: () => window.close() },
    ];

    buttons.forEach((btn, i) => {
      this.makeButton(w / 2, startY + i * (btnH + gap), btnW, btnH, btn.label, btn.color, btn.action);
    });

    this.addObj(this.add.text(w / 2, h - 20, "v0.1.0", {
      fontSize: "11px", color: "#333344", fontFamily: "monospace",
    }).setOrigin(0.5, 0.5));
  }

  // --- New Game (name + seed input) ---
  private showNewGame() {
    this.clearDynamic();
    this.state = "new_game";
    this.worldName = "";
    this.worldSeed = "";
    this.activeField = "name";
    const w = this.scale.width;
    const h = this.scale.height;

    this.addObj(this.add.rectangle(w / 2, h / 2, w, h, 0x0a0a1a));

    this.addObj(this.add.text(w / 2, h * 0.15, "NEW GAME", {
      fontSize: "36px", color: "#4488cc", fontFamily: "monospace", fontStyle: "bold",
    }).setOrigin(0.5, 0.5));

    // World name field
    this.addObj(this.add.text(w / 2 - 160, h * 0.27, "World Name:", {
      fontSize: "14px", color: "#8888aa", fontFamily: "monospace",
    }).setOrigin(0, 0.5));

    this.addObj(
      this.add.rectangle(w / 2, h * 0.33, 320, 40, 0x111122, 1)
    );
    this.nameBoxBorder = this.addObj(
      this.add.rectangle(w / 2, h * 0.33, 320, 40)
        .setFillStyle(0x000000, 0)
        .setStrokeStyle(2, 0x5555aa, 1)
    );
    const nameClickArea = this.addObj(
      this.add.rectangle(w / 2, h * 0.33, 320, 40, 0x000000, 0)
        .setInteractive({ useHandCursor: true })
    );
    nameClickArea.on("pointerdown", () => { this.activeField = "name"; this.updateNewGameFields(); });

    this.worldNameText = this.addObj(
      this.add.text(w / 2, h * 0.33, "_", {
        fontSize: "20px", color: "#ffffff", fontFamily: "monospace",
      }).setOrigin(0.5, 0.5)
    );

    // Seed field
    this.addObj(this.add.text(w / 2 - 160, h * 0.42, "Seed (optional):", {
      fontSize: "14px", color: "#8888aa", fontFamily: "monospace",
    }).setOrigin(0, 0.5));

    this.addObj(
      this.add.rectangle(w / 2, h * 0.48, 320, 40, 0x111122, 1)
    );
    this.seedBoxBorder = this.addObj(
      this.add.rectangle(w / 2, h * 0.48, 320, 40)
        .setFillStyle(0x000000, 0)
        .setStrokeStyle(2, 0x333355, 0.6)
    );
    const seedClickArea = this.addObj(
      this.add.rectangle(w / 2, h * 0.48, 320, 40, 0x000000, 0)
        .setInteractive({ useHandCursor: true })
    );
    seedClickArea.on("pointerdown", () => { this.activeField = "seed"; this.updateNewGameFields(); });

    this.worldSeedText = this.addObj(
      this.add.text(w / 2, h * 0.48, "random", {
        fontSize: "20px", color: "#555566", fontFamily: "monospace",
      }).setOrigin(0.5, 0.5)
    );

    this.addObj(this.add.text(w / 2, h * 0.55, "Tab to switch fields", {
      fontSize: "10px", color: "#444455", fontFamily: "monospace",
    }).setOrigin(0.5, 0.5));

    // Keyboard listener
    this.input.keyboard!.on("keydown", (event: KeyboardEvent) => {
      if (this.state !== "new_game") return;
      if (event.key === "Escape") {
        this.input.keyboard!.removeAllListeners("keydown");
        this.buildMain();
        return;
      }
      if (event.key === "Tab") {
        event.preventDefault();
        this.activeField = this.activeField === "name" ? "seed" : "name";
        this.updateNewGameFields();
        return;
      }
      if (event.key === "Enter" && this.worldName.length > 0) {
        this.input.keyboard!.removeAllListeners("keydown");
        const seedNum = this.worldSeed.length > 0 ? parseInt(this.worldSeed) : undefined;
        this.createNewWorld(this.worldName, isNaN(seedNum as number) ? undefined : seedNum);
        return;
      }

      if (this.activeField === "name") {
        if (event.key === "Backspace") {
          this.worldName = this.worldName.slice(0, -1);
        } else if (event.key.length === 1 && this.worldName.length < 24) {
          this.worldName += event.key;
        }
        this.worldNameText.setText(this.worldName.length > 0 ? this.worldName + "_" : "_");
      } else {
        if (event.key === "Backspace") {
          this.worldSeed = this.worldSeed.slice(0, -1);
        } else if (/^\d$/.test(event.key) && this.worldSeed.length < 10) {
          this.worldSeed += event.key;
        }
        this.worldSeedText.setText(this.worldSeed.length > 0 ? this.worldSeed + "_" : "random");
        this.worldSeedText.setColor(this.worldSeed.length > 0 ? "#ffffff" : "#555566");
      }
    });

    // Create button
    this.makeButton(w / 2, h * 0.63, 220, 44, "Create World", 0x44aa44, () => {
      if (this.worldName.length > 0) {
        this.input.keyboard!.removeAllListeners("keydown");
        const seedNum = this.worldSeed.length > 0 ? parseInt(this.worldSeed) : undefined;
        this.createNewWorld(this.worldName, isNaN(seedNum as number) ? undefined : seedNum);
      }
    });

    // Back button
    this.makeButton(w / 2, h * 0.73, 160, 38, "Back", 0x555555, () => {
      this.input.keyboard!.removeAllListeners("keydown");
      this.buildMain();
    });
  }

  private updateNewGameFields() {
    if (this.activeField === "name") {
      this.nameBoxBorder.setStrokeStyle(2, 0x5555aa, 1);
      this.seedBoxBorder.setStrokeStyle(2, 0x333355, 0.6);
    } else {
      this.nameBoxBorder.setStrokeStyle(2, 0x333355, 0.6);
      this.seedBoxBorder.setStrokeStyle(2, 0x5555aa, 1);
    }
  }

  private async createNewWorld(name: string, seedValue?: number) {
    this.clearDynamic();
    const w = this.scale.width;
    const h = this.scale.height;

    this.addObj(this.add.rectangle(w / 2, h / 2, w, h, 0x0a0a1a));
    this.addObj(this.add.text(w / 2, h * 0.38, `Creating "${name}"...`, {
      fontSize: "22px", color: "#4488cc", fontFamily: "monospace", fontStyle: "bold",
    }).setOrigin(0.5, 0.5));

    const statusText = this.addObj(this.add.text(w / 2, h * 0.46, "Preparing world...", {
      fontSize: "13px", color: "#666688", fontFamily: "monospace",
    }).setOrigin(0.5, 0.5));

    // Loading bar
    const barW = 300, barH = 14;
    this.addObj(this.add.rectangle(w / 2, h * 0.52, barW, barH, 0x222233)
      .setStrokeStyle(1, 0x444466));
    const barFill = this.addObj(
      this.add.rectangle(w / 2 - barW / 2, h * 0.52, 0, barH, 0x4488cc)
        .setOrigin(0, 0.5)
    );

    // Yield a frame so the loading screen renders
    await new Promise<void>(r => this.time.delayedCall(16, r));

    barFill.setSize(barW * 0.2, barH);
    statusText.setText("Creating database...");
    await new Promise<void>(r => this.time.delayedCall(16, r));

    try {
      let url = `/api/world/new?name=${encodeURIComponent(name)}`;
      if (seedValue !== undefined) url += `&seed_value=${seedValue}`;
      const res = await fetch(url, { method: "POST" });

      barFill.setSize(barW * 0.7, barH);
      statusText.setText("Seeding items & recipes...");
      await new Promise<void>(r => this.time.delayedCall(16, r));

      if (!res.ok) {
        const err = await res.json();
        console.warn("New world failed:", err);
        statusText.setText("Failed to create world!");
        statusText.setColor("#ff4444");
        return;
      }
    } catch (e) {
      console.warn("New world failed:", e);
      statusText.setText("Failed to create world!");
      statusText.setColor("#ff4444");
      return;
    }

    barFill.setSize(barW, barH);
    statusText.setText("Loading world...");
    await new Promise<void>(r => this.time.delayedCall(16, r));

    this.scene.start("GameScene");
  }

  // --- Load World ---
  private async showLoadWorld() {
    this.clearDynamic();
    this.state = "load_world";
    const w = this.scale.width;
    const h = this.scale.height;

    this.addObj(this.add.rectangle(w / 2, h / 2, w, h, 0x0a0a1a));

    this.addObj(this.add.text(w / 2, h * 0.08, "LOAD WORLD", {
      fontSize: "36px", color: "#888844", fontFamily: "monospace", fontStyle: "bold",
    }).setOrigin(0.5, 0.5));

    // Back button (always visible at bottom)
    this.makeButton(w / 2, h - 50, 160, 38, "Back", 0x555555, () => {
      this.buildMain();
    });

    // ESC to go back
    this.input.keyboard!.on("keydown-ESC", () => {
      if (this.state === "load_world") {
        this.input.keyboard!.removeAllListeners("keydown-ESC");
        this.buildMain();
      }
    });

    // Loading text
    const loadingText = this.addObj(this.add.text(w / 2, h * 0.4, "Loading...", {
      fontSize: "16px", color: "#555566", fontFamily: "monospace",
    }).setOrigin(0.5, 0.5));

    // Fetch worlds
    try {
      const res = await fetch("/api/world/list");
      const data = await res.json();
      this.worlds = data.worlds;
    } catch (e) {
      this.worlds = [];
    }

    loadingText.destroy();

    if (this.worlds.length === 0) {
      this.addObj(this.add.text(w / 2, h * 0.4, "No saved worlds found", {
        fontSize: "16px", color: "#555566", fontFamily: "monospace",
      }).setOrigin(0.5, 0.5));
    } else {
      const listX = w / 2;
      const startY = h * 0.18;
      const itemH = 52;
      const listW = 380;
      const maxVisible = Math.floor((h - 140 - startY) / (itemH + 6));

      this.worlds.forEach((world, i) => {
        if (i >= maxVisible) return; // don't overflow past back button
        const y = startY + i * (itemH + 6);

        const rowBg = this.addObj(
          this.add.rectangle(listX, y, listW, itemH, 0x151528, 1)
            .setStrokeStyle(1, 0x444466, 0.5)
            .setInteractive({ useHandCursor: true })
        );

        this.addObj(
          this.add.text(listX - listW / 2 + 16, y - 10, world.name, {
            fontSize: "16px", color: "#ddddee", fontFamily: "monospace", fontStyle: "bold",
          }).setOrigin(0, 0.5)
        );

        this.addObj(
          this.add.text(listX - listW / 2 + 16, y + 10, `Seed: ${world.seed}`, {
            fontSize: "11px", color: "#666688", fontFamily: "monospace",
          }).setOrigin(0, 0.5)
        );

        const playBtn = this.addObj(
          this.add.rectangle(listX + listW / 2 - 50, y, 70, 32, 0x44aa44, 0.85)
            .setStrokeStyle(1, 0xffffff, 0.2)
            .setInteractive({ useHandCursor: true })
        );
        this.addObj(
          this.add.text(listX + listW / 2 - 50, y, "Play", {
            fontSize: "13px", color: "#ffffff", fontFamily: "monospace", fontStyle: "bold",
          }).setOrigin(0.5, 0.5)
        );
        playBtn.on("pointerover", () => playBtn.setStrokeStyle(2, 0xffffff, 0.8));
        playBtn.on("pointerout", () => playBtn.setStrokeStyle(1, 0xffffff, 0.2));
        playBtn.on("pointerdown", () => this.loadWorld(world.name));

        const delBtn = this.addObj(
          this.add.rectangle(listX + listW / 2 - 130, y, 50, 32, 0x993333, 0.85)
            .setStrokeStyle(1, 0xffffff, 0.2)
            .setInteractive({ useHandCursor: true })
        );
        this.addObj(
          this.add.text(listX + listW / 2 - 130, y, "Del", {
            fontSize: "12px", color: "#ffffff", fontFamily: "monospace",
          }).setOrigin(0.5, 0.5)
        );
        delBtn.on("pointerdown", () => this.confirmDeleteWorld(world.name));

        rowBg.on("pointerover", () => rowBg.setFillStyle(0x1a1a33, 1));
        rowBg.on("pointerout", () => rowBg.setFillStyle(0x151528, 1));
      });
    }
  }

  private async loadWorld(name: string) {
    try {
      await fetch(`/api/world/load?name=${encodeURIComponent(name)}`, { method: "POST" });
    } catch (e) {
      console.warn("Load failed:", e);
      return;
    }
    this.scene.start("GameScene");
  }

  private confirmDeleteWorld(name: string) {
    const w = this.scale.width;
    const h = this.scale.height;

    // Overlay
    const overlay = this.addObj(
      this.add.rectangle(w / 2, h / 2, w, h, 0x000000, 0.6)
        .setInteractive().setDepth(100)
    );

    // Dialog box
    const dw = 340, dh = 160;
    const dx = (w - dw) / 2, dy = (h - dh) / 2;

    this.addObj(this.add.rectangle(dx + dw / 2, dy + dh / 2, dw, dh, 0x1a1a2e, 0.98)
      .setStrokeStyle(2, 0x993333, 0.9).setDepth(101));

    this.addObj(this.add.text(dx + dw / 2, dy + 25, "Delete World?", {
      fontSize: "20px", color: "#ff6644", fontFamily: "monospace", fontStyle: "bold",
    }).setOrigin(0.5, 0.5).setDepth(101));

    this.addObj(this.add.text(dx + dw / 2, dy + 58, `"${name}" will be permanently deleted.`, {
      fontSize: "12px", color: "#aaaaaa", fontFamily: "monospace",
    }).setOrigin(0.5, 0.5).setDepth(101));

    // Yes button
    const yesBtn = this.addObj(
      this.add.rectangle(dx + dw / 2 - 60, dy + dh - 40, 100, 34, 0x993333, 0.9)
        .setStrokeStyle(1, 0xffffff, 0.3)
        .setInteractive({ useHandCursor: true }).setDepth(101)
    );
    this.addObj(this.add.text(dx + dw / 2 - 60, dy + dh - 40, "Delete", {
      fontSize: "14px", color: "#ffffff", fontFamily: "monospace", fontStyle: "bold",
    }).setOrigin(0.5, 0.5).setDepth(101));

    // No button
    const noBtn = this.addObj(
      this.add.rectangle(dx + dw / 2 + 60, dy + dh - 40, 100, 34, 0x555555, 0.9)
        .setStrokeStyle(1, 0xffffff, 0.3)
        .setInteractive({ useHandCursor: true }).setDepth(101)
    );
    this.addObj(this.add.text(dx + dw / 2 + 60, dy + dh - 40, "Cancel", {
      fontSize: "14px", color: "#ffffff", fontFamily: "monospace",
    }).setOrigin(0.5, 0.5).setDepth(101));

    yesBtn.on("pointerdown", async () => {
      try {
        await fetch(`/api/world/delete?name=${encodeURIComponent(name)}`, { method: "DELETE" });
      } catch (e) {
        console.warn("Delete failed:", e);
      }
      this.showLoadWorld();
    });

    noBtn.on("pointerdown", () => {
      this.showLoadWorld();
    });
  }

  private continueGame() {
    this.scene.start("GameScene");
  }
}
