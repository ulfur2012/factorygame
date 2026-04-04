from pydantic import BaseModel


class ItemOut(BaseModel):
    id: int
    name: str
    display_name: str
    sprite_index: int
    stackable: bool
    max_stack: int

    class Config:
        from_attributes = True


class RecipeIngredientOut(BaseModel):
    item_id: int
    quantity: int

    class Config:
        from_attributes = True


class RecipeOut(BaseModel):
    id: int
    name: str
    building_type: str
    duration_ticks: int
    output_item_id: int
    output_quantity: int
    ingredients: list[RecipeIngredientOut]

    class Config:
        from_attributes = True
