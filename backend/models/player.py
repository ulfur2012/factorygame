from datetime import datetime

from sqlalchemy import ForeignKey, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.database import Base


class Player(Base):
    __tablename__ = "players"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(64), unique=True)
    created_at: Mapped[datetime] = mapped_column(default=func.now())

    inventory: Mapped[list["PlayerInventory"]] = relationship(
        back_populates="player", lazy="selectin"
    )


class PlayerInventory(Base):
    __tablename__ = "player_inventory"

    id: Mapped[int] = mapped_column(primary_key=True)
    player_id: Mapped[int] = mapped_column(ForeignKey("players.id"))
    item_id: Mapped[int] = mapped_column(ForeignKey("items.id"))
    quantity: Mapped[int] = mapped_column(default=0)

    player: Mapped["Player"] = relationship(back_populates="inventory")
    item: Mapped["Item"] = relationship(lazy="selectin")

    __table_args__ = (UniqueConstraint("player_id", "item_id"),)
