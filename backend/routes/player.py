from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import and_, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.database import get_db
from backend.game.buildings import parse_buffer, serialize_buffer
from backend.models.item import Item
from backend.models.player import Player, PlayerInventory
from backend.models.world import PlacedBuilding
from backend.schemas.player import (
    InventoryItemOut,
    MineRequest,
    PlayerCreate,
    PlayerOut,
    TransferRequest,
)

router = APIRouter(tags=["player"])


@router.post("/player", response_model=PlayerOut)
async def create_or_get_player(data: PlayerCreate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Player).where(Player.name == data.name))
    player = result.scalar_one_or_none()
    if player:
        return player
    player = Player(name=data.name)
    db.add(player)
    await db.commit()
    await db.refresh(player)
    return player


@router.get("/player/{player_id}/inventory", response_model=list[InventoryItemOut])
async def get_inventory(player_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(PlayerInventory).where(PlayerInventory.player_id == player_id)
    )
    items = result.scalars().all()
    return [
        InventoryItemOut(
            item_id=inv.item_id,
            item_name=inv.item.name,
            quantity=inv.quantity,
        )
        for inv in items
    ]


@router.post("/player/{player_id}/mine", response_model=InventoryItemOut)
async def mine_tile(
    player_id: int,
    data: MineRequest,
    db: AsyncSession = Depends(get_db),
):
    # Get terrain procedurally
    from backend.config import settings as cfg
    from backend.game.terrain import get_tile_terrain
    from backend.models.world import WorldMeta
    from backend.database import get_current_world

    meta_result = await db.execute(
        select(WorldMeta).where(WorldMeta.world_name == get_current_world())
    )
    meta = meta_result.scalar_one_or_none()
    world_seed = meta.seed if meta else 0
    ore_name = get_tile_terrain(data.x, data.y, cfg.CHUNK_SIZE, world_seed)
    if ore_name in ("grass", "stone"):
        raise HTTPException(400, "No ore on this tile")

    # Find the item matching the terrain name (e.g. "iron_ore")
    result = await db.execute(select(Item).where(Item.name == ore_name))
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(400, f"No item found for terrain '{ore_name}'")

    # Add to player inventory (create or increment)
    result = await db.execute(
        select(PlayerInventory).where(
            and_(
                PlayerInventory.player_id == player_id,
                PlayerInventory.item_id == item.id,
            )
        )
    )
    inv = result.scalar_one_or_none()
    if inv:
        inv.quantity += 1
    else:
        inv = PlayerInventory(player_id=player_id, item_id=item.id, quantity=1)
        db.add(inv)

    await db.commit()
    await db.refresh(inv)
    return InventoryItemOut(
        item_id=inv.item_id,
        item_name=item.name,
        quantity=inv.quantity,
    )


@router.post("/player/{player_id}/transfer")
async def transfer_to_building(
    player_id: int,
    data: TransferRequest,
    db: AsyncSession = Depends(get_db),
):
    # Find the building
    result = await db.execute(
        select(PlacedBuilding).where(PlacedBuilding.id == data.building_id)
    )
    building = result.scalar_one_or_none()
    if not building:
        raise HTTPException(404, "Building not found")

    # Find the item by name
    result = await db.execute(select(Item).where(Item.name == data.item_name))
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(404, f"Item '{data.item_name}' not found")

    # Check player has enough
    result = await db.execute(
        select(PlayerInventory).where(
            and_(
                PlayerInventory.player_id == player_id,
                PlayerInventory.item_id == item.id,
            )
        )
    )
    inv = result.scalar_one_or_none()
    if not inv or inv.quantity < data.quantity:
        raise HTTPException(400, "Not enough items in inventory")

    # Deduct from player
    inv.quantity -= data.quantity

    # Add to building input_buffer
    buf = parse_buffer(building.input_buffer)
    buf[data.item_name] = buf.get(data.item_name, 0) + data.quantity
    building.input_buffer = serialize_buffer(buf)

    await db.commit()
    return {"ok": True}


@router.post("/player/{player_id}/take")
async def take_from_building(
    player_id: int,
    data: TransferRequest,
    db: AsyncSession = Depends(get_db),
):
    # Find the building
    result = await db.execute(
        select(PlacedBuilding).where(PlacedBuilding.id == data.building_id)
    )
    building = result.scalar_one_or_none()
    if not building:
        raise HTTPException(404, "Building not found")

    # Find the item by name
    result = await db.execute(select(Item).where(Item.name == data.item_name))
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(404, f"Item '{data.item_name}' not found")

    # Check building has enough (check both buffers)
    inp = parse_buffer(building.input_buffer)
    out = parse_buffer(building.output_buffer)

    taken = 0
    remaining = data.quantity

    # Take from output buffer first
    out_qty = out.get(data.item_name, 0)
    if out_qty > 0:
        take = min(out_qty, remaining)
        out[data.item_name] = out_qty - take
        taken += take
        remaining -= take

    # Then from input buffer
    if remaining > 0:
        inp_qty = inp.get(data.item_name, 0)
        if inp_qty > 0:
            take = min(inp_qty, remaining)
            inp[data.item_name] = inp_qty - take
            taken += take

    if taken == 0:
        raise HTTPException(400, "Building has no such items")

    building.input_buffer = serialize_buffer(inp)
    building.output_buffer = serialize_buffer(out)

    # Add to player inventory
    result = await db.execute(
        select(PlayerInventory).where(
            and_(
                PlayerInventory.player_id == player_id,
                PlayerInventory.item_id == item.id,
            )
        )
    )
    inv = result.scalar_one_or_none()
    if inv:
        inv.quantity += taken
    else:
        inv = PlayerInventory(player_id=player_id, item_id=item.id, quantity=taken)
        db.add(inv)

    await db.commit()
    return {"ok": True, "taken": taken}
