import asyncio
import logging

from sqlalchemy import select

from backend.config import settings
from backend.database import async_session
from backend.game.buildings import (
    get_output_pos,
    parse_buffer,
    process_conveyor,
    process_miner,
    process_power_station,
    process_smelter,
    transfer_output,
)
from backend.models.world import PlacedBuilding, PowerConnection, WorldMeta
from backend.ws.game import broadcast_tick

logger = logging.getLogger(__name__)


async def game_tick():
    """Process one game tick for all buildings in the current world."""
    from backend.database import get_current_world
    wn = get_current_world()

    async with async_session() as db:
        # Load all buildings for current world
        result = await db.execute(
            select(PlacedBuilding).where(PlacedBuilding.world_name == wn)
        )
        buildings = result.scalars().all()

        # Index buildings by position and id
        building_map: dict[tuple[int, int], PlacedBuilding] = {}
        building_by_id: dict[int, PlacedBuilding] = {}
        for b in buildings:
            building_map[(b.x, b.y)] = b
            building_by_id[b.id] = b

        # Load power connections
        pc_result = await db.execute(
            select(PowerConnection).where(PowerConnection.world_name == wn)
        )
        power_connections = pc_result.scalars().all()

        # Build adjacency graph from power connections (bidirectional)
        power_neighbors: dict[int, set[int]] = {}
        for pc in power_connections:
            power_neighbors.setdefault(pc.power_station_id, set()).add(pc.building_id)
            power_neighbors.setdefault(pc.building_id, set()).add(pc.power_station_id)

        # Find active power stations (seeds for BFS)
        active_stations: set[int] = set()
        for b in buildings:
            if b.building_type == "power_station":
                inp = parse_buffer(b.input_buffer)
                if b.progress_ticks > 0 or inp.get("coal", 0) > 0:
                    active_stations.add(b.id)

        # BFS/flood fill power through connections (max 5 hops from station)
        powered_building_ids: set[int] = set()
        queue: list[tuple[int, int]] = [(sid, 0) for sid in active_stations]
        visited: set[int] = set(active_stations)
        while queue:
            current, depth = queue.pop(0)
            powered_building_ids.add(current)
            if depth >= 5:
                continue  # max 5 hops from power station
            for neighbor in power_neighbors.get(current, set()):
                if neighbor not in visited:
                    visited.add(neighbor)
                    queue.append((neighbor, depth + 1))

        # Get world seed for terrain lookup
        from backend.game.terrain import get_tile_terrain
        meta_result = await db.execute(
            select(WorldMeta).where(WorldMeta.world_name == wn)
        )
        meta = meta_result.scalar_one_or_none()
        world_seed = meta.seed if meta else 0

        # Process miners (no power required for now)
        for b in buildings:
            if b.building_type == "miner":
                terrain = get_tile_terrain(b.x, b.y, settings.CHUNK_SIZE, world_seed)
                process_miner(b, terrain)

        # Process smelters and constructors
        for b in buildings:
            if b.building_type in ("smelter", "constructor"):
                process_smelter(b)

        # Process conveyors (move input to output)
        for b in buildings:
            if b.building_type == "conveyor":
                process_conveyor(b)

        # Process power stations
        for b in buildings:
            if b.building_type == "power_station":
                process_power_station(b)

        # Transfer outputs: all buildings push to the building in their direction
        for b in buildings:
            out_x, out_y = get_output_pos(b)
            target = building_map.get((out_x, out_y))
            if target:
                transfer_output(b, target)

        await db.commit()

        # Broadcast to connected clients
        await broadcast_tick(buildings, power_connections)


async def game_tick_loop():
    """Main game loop that runs ticks on an interval."""
    logger.info(f"Game tick loop started (rate: {settings.TICK_RATE}s)")
    while True:
        try:
            await game_tick()
        except Exception:
            logger.exception("Error in game tick")
        await asyncio.sleep(settings.TICK_RATE)
