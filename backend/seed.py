import asyncio
import random

from sqlalchemy import select

from backend.config import settings
from backend.database import async_session, init_db
from backend.models.item import Item, Recipe, RecipeIngredient
from backend.models.world import WorldMeta


async def seed(world_name: str = "default", world_seed: int | None = None):
    await init_db()

    if world_seed is None:
        world_seed = random.randint(0, 2**31 - 1)

    # Use the seed for reproducible world generation
    rng = random.Random(world_seed)

    async with async_session() as db:
        # Check if this world already exists
        result = await db.execute(
            select(WorldMeta).where(WorldMeta.world_name == world_name)
        )
        if result.first():
            print(f"World '{world_name}' already exists, skipping.")
            return

        # Store world metadata
        meta = WorldMeta(world_name=world_name, seed=world_seed)
        db.add(meta)

        # Ensure shared items/recipes exist
        result = await db.execute(select(Item))
        if result.first():
            # Items already seeded by another world
            await db.commit()
            print(f"World '{world_name}' created (seed={world_seed}), items already exist")
            return

        # Items
        items = {
            "iron_ore": Item(name="iron_ore", display_name="Iron Ore", sprite_index=0),
            "copper_ore": Item(name="copper_ore", display_name="Copper Ore", sprite_index=1),
            "coal": Item(name="coal", display_name="Coal", sprite_index=2),
            "iron_plate": Item(name="iron_plate", display_name="Iron Plate", sprite_index=3),
            "copper_plate": Item(name="copper_plate", display_name="Copper Plate", sprite_index=4),
            "iron_gear": Item(name="iron_gear", display_name="Iron Gear", sprite_index=5),
            "copper_wire": Item(name="copper_wire", display_name="Copper Wire", sprite_index=6),
        }
        for item in items.values():
            db.add(item)
        await db.flush()

        # Smelter recipes
        smelt_iron = Recipe(
            name="smelt_iron",
            building_type="smelter",
            duration_ticks=5,
            output_item_id=items["iron_plate"].id,
            output_quantity=1,
        )
        smelt_copper = Recipe(
            name="smelt_copper",
            building_type="smelter",
            duration_ticks=5,
            output_item_id=items["copper_plate"].id,
            output_quantity=1,
        )

        # Constructor recipes
        craft_gear = Recipe(
            name="craft_gear",
            building_type="constructor",
            duration_ticks=8,
            output_item_id=items["iron_gear"].id,
            output_quantity=1,
        )
        craft_wire = Recipe(
            name="craft_wire",
            building_type="constructor",
            duration_ticks=6,
            output_item_id=items["copper_wire"].id,
            output_quantity=2,
        )
        db.add_all([smelt_iron, smelt_copper, craft_gear, craft_wire])
        await db.flush()

        # Recipe ingredients
        db.add(RecipeIngredient(recipe_id=smelt_iron.id, item_id=items["iron_ore"].id, quantity=1))
        db.add(RecipeIngredient(recipe_id=smelt_copper.id, item_id=items["copper_ore"].id, quantity=1))
        db.add(RecipeIngredient(recipe_id=craft_gear.id, item_id=items["iron_plate"].id, quantity=2))
        db.add(RecipeIngredient(recipe_id=craft_wire.id, item_id=items["copper_plate"].id, quantity=1))

        # No tile generation — terrain is procedural from the seed
        await db.commit()
        print(f"Seeded world '{world_name}' (seed={world_seed}): {len(items)} items, terrain is procedural")


if __name__ == "__main__":
    asyncio.run(seed())
