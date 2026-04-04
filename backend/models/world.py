from typing import Optional

from sqlalchemy import ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.database import Base


class WorldMeta(Base):
    __tablename__ = "world_meta"

    id: Mapped[int] = mapped_column(primary_key=True)
    world_name: Mapped[str] = mapped_column(String(64), unique=True)
    seed: Mapped[int] = mapped_column(default=0)


class PlacedBuilding(Base):
    __tablename__ = "placed_buildings"

    id: Mapped[int] = mapped_column(primary_key=True)
    world_name: Mapped[str] = mapped_column(String(64), default="default")
    player_id: Mapped[int] = mapped_column(ForeignKey("players.id"))
    x: Mapped[int]
    y: Mapped[int]
    building_type: Mapped[str] = mapped_column(String(32))
    direction: Mapped[int] = mapped_column(default=0)
    recipe_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("recipes.id"), nullable=True, default=None
    )
    progress_ticks: Mapped[int] = mapped_column(default=0)
    input_buffer: Mapped[str] = mapped_column(Text, default="{}")
    output_buffer: Mapped[str] = mapped_column(Text, default="{}")

    recipe: Mapped[Optional["Recipe"]] = relationship(lazy="selectin")

    __table_args__ = (UniqueConstraint("world_name", "x", "y"),)


class PowerConnection(Base):
    __tablename__ = "power_connections"

    id: Mapped[int] = mapped_column(primary_key=True)
    world_name: Mapped[str] = mapped_column(String(64), default="default")
    power_station_id: Mapped[int] = mapped_column(
        ForeignKey("placed_buildings.id", ondelete="CASCADE")
    )
    building_id: Mapped[int] = mapped_column(
        ForeignKey("placed_buildings.id", ondelete="CASCADE")
    )

    __table_args__ = (UniqueConstraint("world_name", "power_station_id", "building_id"),)
