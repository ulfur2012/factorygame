"""Procedural terrain generation using seed-based hashing.

Terrain is generated on-the-fly. Each backend chunk (500x500) gets
deterministic ore patches based on the world seed + chunk coordinates.
"""

import functools

# Fast hash using simple integer math (no hashlib overhead)
def _hash_ints(a: int, b: int, c: int = 0) -> int:
    """Fast deterministic hash from 2-3 integers."""
    h = a * 374761393 + b * 668265263 + c * 2147483647
    h = (h ^ (h >> 13)) * 1274126177
    h = h ^ (h >> 16)
    return h & 0x7FFFFFFF


def _hash_float(a: int, b: int, c: int = 0) -> float:
    return (_hash_ints(a, b, c) % 10000) / 10000.0


@functools.lru_cache(maxsize=256)
def _get_sub_patches(sub_x: int, sub_y: int, world_seed: int):
    """Get ore/stone patches for a 32x32 sub-region (cached).

    Patches are generated per 32x32 area so they're dense enough
    to always be near the player regardless of chunk size.
    """
    cs = _hash_ints(world_seed, sub_x, sub_y)
    ore_types = ["iron_ore", "copper_ore", "coal"]

    patches = []
    # Each 32x32 sub-region gets 1-2 ore patches
    for i in range(2):
        if (_hash_ints(cs, 100 + i) % 100) < 70:
            px = _hash_ints(cs, 200 + i) % 32
            py = _hash_ints(cs, 300 + i) % 32
            radius = 2 + (_hash_ints(cs, 500 + i) % 3)
            ore = ore_types[_hash_ints(cs, 400 + i) % 3]
            patches.append((px, py, radius, ore))

    # ~20% chance of stone
    if (_hash_ints(cs, 600) % 100) < 20:
        px = _hash_ints(cs, 700) % 32
        py = _hash_ints(cs, 800) % 32
        radius = 2 + (_hash_ints(cs, 900) % 2)
        patches.append((px, py, radius, "stone"))

    return tuple(patches)


def get_tile_terrain(x: int, y: int, chunk_size: int, world_seed: int) -> str:
    """Get terrain for a single tile."""
    # Use 32x32 sub-regions for dense, local patch distribution
    sub_x = x // 32
    sub_y = y // 32
    local_x = x % 32
    local_y = y % 32

    patches = _get_sub_patches(sub_x, sub_y, world_seed)

    result = "grass"
    for px, py, radius, terrain in patches:
        if abs(local_x - px) <= radius and abs(local_y - py) <= radius:
            if _hash_float(world_seed + x, y) < 0.7:
                if result == "grass" or (result == "stone" and terrain != "stone"):
                    result = terrain

    return result


def generate_tiles_for_area(
    x1: int, y1: int, x2: int, y2: int,
    chunk_size: int, world_seed: int
) -> list[dict]:
    """Generate tiles for a rectangular area. Fast batch method."""
    tiles = []
    for y in range(y1, y2):
        for x in range(x1, x2):
            terrain = get_tile_terrain(x, y, chunk_size, world_seed)
            tiles.append({"x": x, "y": y, "terrain": terrain, "ore_remaining": None})
    return tiles
