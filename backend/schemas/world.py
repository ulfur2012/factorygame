from typing import Optional

from pydantic import BaseModel


class TileOut(BaseModel):
    x: int
    y: int
    terrain: str
    ore_remaining: Optional[int]

    class Config:
        from_attributes = True


class BuildingPlace(BaseModel):
    x: int
    y: int
    building_type: str
    direction: int = 0


class BuildingSetRecipe(BaseModel):
    recipe_id: int


class BuildingOut(BaseModel):
    id: int
    player_id: int
    x: int
    y: int
    building_type: str
    direction: int
    recipe_id: Optional[int]
    progress_ticks: int
    input_buffer: str
    output_buffer: str

    class Config:
        from_attributes = True


class PowerConnectRequest(BaseModel):
    power_station_id: int
    building_id: int


class PowerConnectionOut(BaseModel):
    id: int
    power_station_id: int
    building_id: int

    class Config:
        from_attributes = True
