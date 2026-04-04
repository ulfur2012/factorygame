export interface TileData {
  x: number;
  y: number;
  terrain: string;
  ore_remaining: number | null;
}

export interface BuildingData {
  id: number;
  player_id: number;
  x: number;
  y: number;
  building_type: string;
  direction: number;
  recipe_id: number | null;
  progress_ticks: number;
  input_buffer: string;
  output_buffer: string;
}

export interface ItemData {
  id: number;
  name: string;
  display_name: string;
  sprite_index: number;
}

export interface RecipeData {
  id: number;
  name: string;
  building_type: string;
  duration_ticks: number;
  output_item_id: number;
  output_quantity: number;
  ingredients: { item_id: number; quantity: number }[];
}

export async function fetchTiles(
  x1 = 0,
  y1 = 0,
  x2 = 64,
  y2 = 64
): Promise<TileData[]> {
  const res = await fetch(`/api/world/tiles?x1=${x1}&y1=${y1}&x2=${x2}&y2=${y2}`);
  return res.json();
}

export async function fetchBuildings(): Promise<BuildingData[]> {
  const res = await fetch("/api/world/buildings");
  return res.json();
}

export async function placeBuilding(
  x: number,
  y: number,
  building_type: string,
  direction = 0,
  player_id = 1
): Promise<BuildingData> {
  const res = await fetch(`/api/world/buildings?player_id=${player_id}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ x, y, building_type, direction }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.detail || "Failed to place building");
  }
  return res.json();
}

export async function removeBuilding(buildingId: number): Promise<void> {
  await fetch(`/api/world/buildings/${buildingId}`, { method: "DELETE" });
}

export async function setRecipe(
  buildingId: number,
  recipeId: number
): Promise<BuildingData> {
  const res = await fetch(`/api/world/buildings/${buildingId}/recipe`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ recipe_id: recipeId }),
  });
  return res.json();
}

export async function fetchItems(): Promise<ItemData[]> {
  const res = await fetch("/api/items");
  return res.json();
}

export async function fetchRecipes(): Promise<RecipeData[]> {
  const res = await fetch("/api/recipes");
  return res.json();
}

export async function createPlayer(name: string): Promise<{ id: number; name: string }> {
  const res = await fetch("/api/player", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  return res.json();
}

export async function manualMine(
  playerId: number,
  x: number,
  y: number
): Promise<any> {
  const res = await fetch(`/api/player/${playerId}/mine`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ x, y }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.detail || "Failed to mine");
  }
  return res.json();
}

export async function transferToBuilding(
  playerId: number,
  buildingId: number,
  itemName: string,
  quantity: number
): Promise<any> {
  const res = await fetch(`/api/player/${playerId}/transfer`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ building_id: buildingId, item_name: itemName, quantity }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.detail || "Failed to transfer");
  }
  return res.json();
}

export async function takeFromBuilding(
  playerId: number,
  buildingId: number,
  itemName: string,
  quantity: number
): Promise<any> {
  const res = await fetch(`/api/player/${playerId}/take`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ building_id: buildingId, item_name: itemName, quantity }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.detail || "Failed to take");
  }
  return res.json();
}

export interface InventoryItem {
  item_name: string;
  quantity: number;
}

export async function fetchInventory(playerId: number): Promise<InventoryItem[]> {
  const res = await fetch(`/api/player/${playerId}/inventory`);
  return res.json();
}

export interface PowerConnection {
  id: number;
  power_station_id: number;
  building_id: number;
}

export async function connectPower(
  powerStationId: number,
  buildingId: number
): Promise<PowerConnection> {
  const res = await fetch("/api/world/power-connect", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ power_station_id: powerStationId, building_id: buildingId }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.detail || "Failed to connect power");
  }
  return res.json();
}

export async function disconnectPower(connectionId: number): Promise<void> {
  const res = await fetch(`/api/world/power-connect/${connectionId}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.detail || "Failed to disconnect power");
  }
}

export async function fetchPowerConnections(): Promise<PowerConnection[]> {
  const res = await fetch("/api/world/power-connections");
  return res.json();
}
