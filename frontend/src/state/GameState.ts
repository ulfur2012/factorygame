import type { TileData, ItemData, RecipeData, PowerConnection, InventoryItem } from "../network/api";
import type { TickBuilding } from "../network/ws";

export interface BuildingState {
  id: number;
  x: number;
  y: number;
  building_type: string;
  direction: number;
  recipe_id: number | null;
  progress_ticks: number;
  input_buffer: Record<string, number>;
  output_buffer: Record<string, number>;
}

class GameState {
  tiles: Map<string, TileData> = new Map();
  buildings: Map<number, BuildingState> = new Map();
  items: ItemData[] = [];
  recipes: RecipeData[] = [];
  playerId = 1;

  // Currently selected tool
  selectedTool: string | null = null;
  selectedDirection = 0; // for conveyors

  // Inventory
  inventory: Map<string, { item_name: string; quantity: number }> = new Map();
  inventoryOpen = false;
  selectedItem: string | null = null; // selected item name for transfers

  // Pause menu
  pauseMenuOpen = false;

  // Power connections
  powerConnections: PowerConnection[] = [];

  // GUI state for power station interaction
  guiBuilding: BuildingState | null = null;

  // Power line tool state
  powerLineSource: BuildingState | null = null;

  setTiles(tiles: TileData[]) {
    this.tiles.clear();
    for (const t of tiles) {
      this.tiles.set(`${t.x},${t.y}`, t);
    }
  }

  getTile(x: number, y: number): TileData | undefined {
    return this.tiles.get(`${x},${y}`);
  }

  updateBuildings(buildings: TickBuilding[]) {
    for (const b of buildings) {
      this.buildings.set(b.id, b);
    }
  }

  addBuilding(b: BuildingState) {
    this.buildings.set(b.id, b);
  }

  removeBuilding(id: number) {
    this.buildings.delete(id);
  }

  setInventory(items: InventoryItem[]) {
    this.inventory.clear();
    for (const item of items) {
      this.inventory.set(item.item_name, item);
    }
  }

  setPowerConnections(connections: PowerConnection[]) {
    this.powerConnections = connections;
  }

  addPowerConnection(conn: PowerConnection) {
    this.powerConnections.push(conn);
  }

  removePowerConnection(connectionId: number) {
    this.powerConnections = this.powerConnections.filter((c) => c.id !== connectionId);
  }
}

export const gameState = new GameState();
