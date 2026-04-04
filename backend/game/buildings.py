import json


def parse_buffer(raw: str) -> dict[str, int]:
    return json.loads(raw) if raw else {}


def serialize_buffer(buf: dict[str, int]) -> str:
    # Remove zero entries
    return json.dumps({k: v for k, v in buf.items() if v > 0})


def process_miner(building, terrain: str):
    """Miner extracts ore from the tile it sits on (infinite ore)."""
    if terrain in ("grass", "stone"):
        return False

    output = parse_buffer(building.output_buffer)
    total_in_buffer = sum(output.values())
    if total_in_buffer >= 10:  # buffer cap
        return False

    output[terrain] = output.get(terrain, 0) + 1
    building.output_buffer = serialize_buffer(output)
    return True


def process_smelter(building):
    """Smelter processes recipe if it has ingredients."""
    if not building.recipe:
        return False

    recipe = building.recipe
    inp = parse_buffer(building.input_buffer)
    out = parse_buffer(building.output_buffer)

    # Check output buffer cap
    if sum(out.values()) >= 10:
        return False

    # Check if we have ingredients
    has_ingredients = all(
        inp.get(str(ing.item.name), 0) >= ing.quantity
        for ing in recipe.ingredients
    )

    if not has_ingredients:
        return False

    # Advance progress
    building.progress_ticks += 1

    if building.progress_ticks >= recipe.duration_ticks:
        # Consume ingredients
        for ing in recipe.ingredients:
            inp[ing.item.name] = inp.get(ing.item.name, 0) - ing.quantity
        building.input_buffer = serialize_buffer(inp)

        # Produce output
        out_name = recipe.output_item.name
        out[out_name] = out.get(out_name, 0) + recipe.output_quantity
        building.output_buffer = serialize_buffer(out)

        building.progress_ticks = 0

    return True


# Direction offsets: 0=N, 1=E, 2=S, 3=W
DIRECTION_OFFSETS = {
    0: (0, -1),
    1: (1, 0),
    2: (0, 1),
    3: (-1, 0),
}


def get_output_pos(building):
    """Get the tile position a building outputs to based on direction."""
    dx, dy = DIRECTION_OFFSETS.get(building.direction, (0, 0))
    return building.x + dx, building.y + dy


def process_conveyor(building):
    """Conveyor moves items from input_buffer to output_buffer (max 3 total)."""
    inp = parse_buffer(building.input_buffer)
    if not inp:
        return False

    out = parse_buffer(building.output_buffer)
    total = sum(inp.values()) + sum(out.values())
    if total > 3:
        # Drop excess from input
        pass
    if sum(out.values()) >= 3:
        return False

    for item_name, qty in list(inp.items()):
        if qty > 0 and sum(out.values()) < 3:
            move = min(qty, 1)
            out[item_name] = out.get(item_name, 0) + move
            inp[item_name] = inp[item_name] - move
            building.input_buffer = serialize_buffer(inp)
            building.output_buffer = serialize_buffer(out)
            return True
    return False


def process_power_station(building):
    """Power station consumes 1 coal every 12 ticks (5 coal/min at 1s ticks)."""
    inp = parse_buffer(building.input_buffer)
    coal = inp.get("coal", 0)

    if coal <= 0:
        building.progress_ticks = 0
        return False

    building.progress_ticks += 1

    if building.progress_ticks >= 12:  # consume 1 coal every 12 ticks
        inp["coal"] = coal - 1
        building.input_buffer = serialize_buffer(inp)
        building.progress_ticks = 0

    return True


def transfer_output(source, target):
    """Move items from source output_buffer to target input_buffer."""
    out = parse_buffer(source.output_buffer)
    if not out:
        return False

    inp = parse_buffer(target.input_buffer)
    # Buffer caps: conveyor=3, container=100, others=10
    if target.building_type == "conveyor":
        cap = 3
    elif target.building_type == "container":
        cap = 50
    else:
        cap = 10
    total = sum(inp.values())
    if target.building_type == "conveyor":
        total += sum(parse_buffer(target.output_buffer).values())
    if total >= cap:
        return False

    transferred = False
    speed = 5 if target.building_type == "container" else 1
    for item_name, qty in list(out.items()):
        if qty > 0 and total < cap:
            move = min(qty, speed, cap - total)
            inp[item_name] = inp.get(item_name, 0) + move
            out[item_name] = out[item_name] - move
            total += move
            transferred = True
            break  # one type per tick

    if transferred:
        source.output_buffer = serialize_buffer(out)
        target.input_buffer = serialize_buffer(inp)
    return transferred
