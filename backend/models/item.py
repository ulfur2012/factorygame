from sqlalchemy import ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.database import Base


class Item(Base):
    __tablename__ = "items"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(64), unique=True)
    display_name: Mapped[str] = mapped_column(String(64))
    sprite_index: Mapped[int] = mapped_column(default=0)
    stackable: Mapped[bool] = mapped_column(default=True)
    max_stack: Mapped[int] = mapped_column(default=100)


class Recipe(Base):
    __tablename__ = "recipes"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(64), unique=True)
    building_type: Mapped[str] = mapped_column(String(32))
    duration_ticks: Mapped[int] = mapped_column(default=5)
    output_item_id: Mapped[int] = mapped_column(ForeignKey("items.id"))
    output_quantity: Mapped[int] = mapped_column(default=1)

    output_item: Mapped["Item"] = relationship(lazy="selectin")
    ingredients: Mapped[list["RecipeIngredient"]] = relationship(
        back_populates="recipe", lazy="selectin"
    )


class RecipeIngredient(Base):
    __tablename__ = "recipe_ingredients"

    id: Mapped[int] = mapped_column(primary_key=True)
    recipe_id: Mapped[int] = mapped_column(ForeignKey("recipes.id"))
    item_id: Mapped[int] = mapped_column(ForeignKey("items.id"))
    quantity: Mapped[int] = mapped_column(default=1)

    recipe: Mapped["Recipe"] = relationship(back_populates="ingredients")
    item: Mapped["Item"] = relationship(lazy="selectin")
