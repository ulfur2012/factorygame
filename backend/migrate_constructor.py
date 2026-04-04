"""Add constructor building type: copper_wire item, move gear to constructor, add wire recipe."""
import asyncio

from sqlalchemy import select, text

from backend.database import async_session, init_db
from backend.models.item import Item, Recipe, RecipeIngredient


async def migrate():
    await init_db()

    async with async_session() as db:
        # 1. Add copper_wire item if not exists
        result = await db.execute(select(Item).where(Item.name == "copper_wire"))
        if not result.scalar_one_or_none():
            wire = Item(name="copper_wire", display_name="Copper Wire", sprite_index=6)
            db.add(wire)
            await db.flush()
            print("Added copper_wire item")
        else:
            result = await db.execute(select(Item).where(Item.name == "copper_wire"))
            wire = result.scalar_one()
            print("copper_wire already exists")

        # 2. Move gear recipe from smelter to constructor
        result = await db.execute(select(Recipe).where(Recipe.name == "craft_gear"))
        gear_recipe = result.scalar_one_or_none()
        if gear_recipe:
            gear_recipe.building_type = "constructor"
            print("Moved craft_gear to constructor")

        # 3. Add copper wire recipe if not exists
        result = await db.execute(select(Recipe).where(Recipe.name == "craft_wire"))
        if not result.scalar_one_or_none():
            # Get copper_plate item
            result = await db.execute(select(Item).where(Item.name == "copper_plate"))
            copper_plate = result.scalar_one_or_none()
            if not copper_plate:
                print("ERROR: copper_plate not found")
                return

            result = await db.execute(select(Item).where(Item.name == "copper_wire"))
            wire = result.scalar_one()

            wire_recipe = Recipe(
                name="craft_wire",
                building_type="constructor",
                duration_ticks=6,
                output_item_id=wire.id,
                output_quantity=2,
            )
            db.add(wire_recipe)
            await db.flush()

            db.add(RecipeIngredient(
                recipe_id=wire_recipe.id,
                item_id=copper_plate.id,
                quantity=1,
            ))
            print("Added craft_wire recipe (1 copper plate -> 2 copper wire)")
        else:
            print("craft_wire recipe already exists")

        await db.commit()
        print("Migration complete!")


if __name__ == "__main__":
    asyncio.run(migrate())
