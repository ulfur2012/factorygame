"""Factory Game - A factory automation game."""

import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket
from fastapi.staticfiles import StaticFiles

from backend.database import init_db
from backend.game.tick import game_tick_loop
from backend.routes.items import router as items_router
from backend.routes.player import router as player_router
from backend.routes.world import router as world_router
from backend.ws.game import websocket_handler

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    # Seed default world if it doesn't exist
    from backend.seed import seed
    await seed(world_name="default")
    task = asyncio.create_task(game_tick_loop())
    yield
    task.cancel()


app = FastAPI(title="Factory Game", lifespan=lifespan)

# API routes
app.include_router(items_router, prefix="/api")
app.include_router(player_router, prefix="/api")
app.include_router(world_router, prefix="/api")


# WebSocket
@app.websocket("/ws/{player_id}")
async def ws_endpoint(websocket: WebSocket, player_id: int):
    await websocket_handler(websocket, player_id)


# Serve frontend (after building)
try:
    app.mount("/", StaticFiles(directory="frontend/dist", html=True), name="frontend")
except Exception:
    pass  # frontend not built yet


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=8000)
