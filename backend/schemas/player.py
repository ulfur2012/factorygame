from pydantic import BaseModel


class PlayerCreate(BaseModel):
    name: str


class PlayerOut(BaseModel):
    id: int
    name: str

    class Config:
        from_attributes = True


class InventoryItemOut(BaseModel):
    item_id: int
    item_name: str
    quantity: int


class MineRequest(BaseModel):
    x: int
    y: int


class TransferRequest(BaseModel):
    building_id: int
    item_name: str
    quantity: int
