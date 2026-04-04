from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import and_, select, delete as sql_delete, or_, func
from sqlalchemy.ext.asyncio import AsyncSession

from backend.database import get_db, get_current_world, set_current_world
from backend.models.world import PlacedBuilding, PowerConnection, WorldMeta
from backend.schemas.world import (
    BuildingOut,
    BuildingPlace,
    BuildingSetRecipe,
    PowerConnectRequest,
    PowerConnectionOut,
    TileOut,
)

router = APIRouter(tags=["world"])


def _wn():
    return get_current_world()


@router.get("/world/tiles")
async def get_tiles(
    x1: int = 0,
    y1: int = 0,
    x2: int = 64,
    y2: int = 64,
    db: AsyncSession = Depends(get_db),
):
    from backend.config import settings
    from backend.game.terrain import generate_tiles_for_area

    width = min(x2 - x1, 128)
    height = min(y2 - y1, 128)
    x2 = x1 + width
    y2 = y1 + height

    result = await db.execute(
        select(WorldMeta).where(WorldMeta.world_name == _wn())
    )
    meta = result.scalar_one_or_none()
    world_seed = meta.seed if meta else 0

    return generate_tiles_for_area(x1, y1, x2, y2, settings.CHUNK_SIZE, world_seed)


@router.get("/world/buildings", response_model=list[BuildingOut])
async def get_buildings(db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(PlacedBuilding).where(PlacedBuilding.world_name == _wn())
    )
    return result.scalars().all()


@router.post("/world/buildings", response_model=BuildingOut)
async def place_building(
    data: BuildingPlace,
    player_id: int = 1,
    db: AsyncSession = Depends(get_db),
):
    from backend.config import settings as cfg
    from backend.game.terrain import get_tile_terrain

    result = await db.execute(
        select(WorldMeta).where(WorldMeta.world_name == _wn())
    )
    meta = result.scalar_one_or_none()
    world_seed = meta.seed if meta else 0
    terrain = get_tile_terrain(data.x, data.y, cfg.CHUNK_SIZE, world_seed)

    result = await db.execute(
        select(PlacedBuilding).where(
            and_(PlacedBuilding.world_name == _wn(),
                 PlacedBuilding.x == data.x, PlacedBuilding.y == data.y)
        )
    )
    if result.scalar_one_or_none():
        raise HTTPException(409, "Building already exists at this position")

    if data.building_type == "miner" and terrain in ("grass", "stone"):
        raise HTTPException(400, "Miners must be placed on ore tiles")

    building = PlacedBuilding(
        world_name=_wn(),
        player_id=player_id,
        x=data.x,
        y=data.y,
        building_type=data.building_type,
        direction=data.direction,
    )
    db.add(building)
    await db.commit()
    await db.refresh(building)
    return building


@router.put("/world/buildings/{building_id}/recipe", response_model=BuildingOut)
async def set_recipe(
    building_id: int,
    data: BuildingSetRecipe,
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(PlacedBuilding).where(PlacedBuilding.id == building_id)
    )
    building = result.scalar_one_or_none()
    if not building:
        raise HTTPException(404, "Building not found")
    if building.building_type not in ("smelter", "constructor"):
        raise HTTPException(400, "This building type does not use recipes")

    building.recipe_id = data.recipe_id
    building.progress_ticks = 0
    await db.commit()
    await db.refresh(building)
    return building


@router.delete("/world/buildings/{building_id}")
async def remove_building(building_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(PlacedBuilding).where(PlacedBuilding.id == building_id)
    )
    building = result.scalar_one_or_none()
    if not building:
        raise HTTPException(404, "Building not found")
    await db.delete(building)
    await db.commit()
    return {"ok": True}


@router.post("/world/power-connect", response_model=PowerConnectionOut)
async def create_power_connection(
    data: PowerConnectRequest,
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(PlacedBuilding).where(PlacedBuilding.id == data.power_station_id)
    )
    building_a = result.scalar_one_or_none()
    if not building_a:
        raise HTTPException(404, "Building A not found")

    result = await db.execute(
        select(PlacedBuilding).where(PlacedBuilding.id == data.building_id)
    )
    building_b = result.scalar_one_or_none()
    if not building_b:
        raise HTTPException(404, "Building B not found")

    if data.power_station_id == data.building_id:
        raise HTTPException(400, "Cannot connect a building to itself")

    dup_result = await db.execute(
        select(PowerConnection).where(
            and_(PowerConnection.world_name == _wn()),
            or_(
                and_(
                    PowerConnection.power_station_id == data.power_station_id,
                    PowerConnection.building_id == data.building_id,
                ),
                and_(
                    PowerConnection.power_station_id == data.building_id,
                    PowerConnection.building_id == data.power_station_id,
                ),
            )
        )
    )
    if dup_result.scalar_one_or_none():
        raise HTTPException(400, "Already connected")

    dist = abs(building_a.x - building_b.x) + abs(building_a.y - building_b.y)
    if dist > 5:
        raise HTTPException(400, f"Too far apart ({dist} blocks, max 5)")

    count_result = await db.execute(
        select(func.count()).select_from(PowerConnection).where(
            and_(PowerConnection.world_name == _wn()),
            or_(
                PowerConnection.power_station_id == data.power_station_id,
                PowerConnection.building_id == data.power_station_id,
            )
        )
    )
    if count_result.scalar() >= 3:
        raise HTTPException(400, "Building A already has 3 connections (max)")

    count_result = await db.execute(
        select(func.count()).select_from(PowerConnection).where(
            and_(PowerConnection.world_name == _wn()),
            or_(
                PowerConnection.power_station_id == data.building_id,
                PowerConnection.building_id == data.building_id,
            )
        )
    )
    if count_result.scalar() >= 3:
        raise HTTPException(400, "Building B already has 3 connections (max)")

    conn = PowerConnection(
        world_name=_wn(),
        power_station_id=data.power_station_id,
        building_id=data.building_id,
    )
    db.add(conn)
    await db.commit()
    await db.refresh(conn)
    return conn


@router.delete("/world/power-connect/{connection_id}")
async def delete_power_connection(
    connection_id: int,
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(PowerConnection).where(PowerConnection.id == connection_id)
    )
    conn = result.scalar_one_or_none()
    if not conn:
        raise HTTPException(404, "Power connection not found")
    await db.delete(conn)
    await db.commit()
    return {"ok": True}


@router.get("/world/power-connections", response_model=list[PowerConnectionOut])
async def get_power_connections(db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(PowerConnection).where(PowerConnection.world_name == _wn())
    )
    return result.scalars().all()


# --- World management ---

@router.get("/world/list")
async def list_worlds_endpoint(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(WorldMeta))
    worlds = result.scalars().all()
    return {
        "worlds": [{"name": w.world_name, "seed": w.seed} for w in worlds],
        "current": _wn(),
    }


@router.post("/world/new")
async def new_world(
    name: str = "unnamed",
    seed_value: int | None = None,
    db: AsyncSession = Depends(get_db),
):
    import re
    from backend.seed import seed

    name = re.sub(r'[^a-zA-Z0-9_-]', '_', name.strip())[:32]
    if not name:
        name = "unnamed"

    # Check if world already exists
    result = await db.execute(
        select(WorldMeta).where(WorldMeta.world_name == name)
    )
    if result.scalar_one_or_none():
        raise HTTPException(409, f"World '{name}' already exists")

    set_current_world(name)
    await seed(world_name=name, world_seed=seed_value)
    return {"ok": True, "name": name}


@router.get("/world/info")
async def world_info(db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(WorldMeta).where(WorldMeta.world_name == _wn())
    )
    meta = result.scalar_one_or_none()
    return {
        "name": meta.world_name if meta else _wn(),
        "seed": meta.seed if meta else 0,
    }


@router.post("/world/load")
async def load_world(name: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(WorldMeta).where(WorldMeta.world_name == name)
    )
    if not result.scalar_one_or_none():
        raise HTTPException(404, f"World '{name}' not found")

    set_current_world(name)
    return {"ok": True, "name": name}


@router.delete("/world/delete")
async def delete_world_endpoint(name: str, db: AsyncSession = Depends(get_db)):
    """Instantly delete a world — just SQL DELETEs."""
    # Delete all data for this world
    await db.execute(
        sql_delete(PowerConnection).where(PowerConnection.world_name == name)
    )
    await db.execute(
        sql_delete(PlacedBuilding).where(PlacedBuilding.world_name == name)
    )
    await db.execute(
        sql_delete(WorldMeta).where(WorldMeta.world_name == name)
    )
    await db.commit()

    # If we deleted the active world, switch to default
    if name == _wn():
        set_current_world("default")

    return {"ok": True}
