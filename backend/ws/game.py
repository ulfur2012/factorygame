import json
import logging

from fastapi import WebSocket, WebSocketDisconnect

from backend.game.buildings import parse_buffer

logger = logging.getLogger(__name__)

# Connected clients: {player_id: WebSocket}
connected_clients: dict[int, WebSocket] = {}


async def websocket_handler(websocket: WebSocket, player_id: int):
    await websocket.accept()
    connected_clients[player_id] = websocket
    logger.info(f"Player {player_id} connected via WebSocket")

    try:
        while True:
            data = await websocket.receive_text()
            # Handle client commands if needed
            msg = json.loads(data)
            logger.debug(f"WS message from player {player_id}: {msg}")
    except WebSocketDisconnect:
        connected_clients.pop(player_id, None)
        logger.info(f"Player {player_id} disconnected")


async def broadcast_tick(buildings, power_connections=None):
    """Send tick update to all connected clients."""
    if not connected_clients:
        return

    building_data = []
    for b in buildings:
        building_data.append({
            "id": b.id,
            "x": b.x,
            "y": b.y,
            "building_type": b.building_type,
            "direction": b.direction,
            "recipe_id": b.recipe_id,
            "progress_ticks": b.progress_ticks,
            "input_buffer": parse_buffer(b.input_buffer),
            "output_buffer": parse_buffer(b.output_buffer),
        })

    pc_data = []
    if power_connections:
        for pc in power_connections:
            pc_data.append({
                "id": pc.id,
                "power_station_id": pc.power_station_id,
                "building_id": pc.building_id,
            })

    message = json.dumps({
        "type": "tick_update",
        "buildings": building_data,
        "power_connections": pc_data,
    })

    disconnected = []
    for pid, ws in connected_clients.items():
        try:
            await ws.send_text(message)
        except Exception:
            disconnected.append(pid)

    for pid in disconnected:
        connected_clients.pop(pid, None)
