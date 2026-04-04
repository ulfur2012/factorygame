# Factory Game

## Quick Start
```
python main.py          # Backend on :8000
cd frontend && npm run dev  # Frontend on :5180
```

## Stack
- Backend: FastAPI + SQLAlchemy async + aiosqlite (single `factorygame.db`)
- Frontend: Phaser 3 + TypeScript + Vite
- Vite proxies `/api` and `/ws` to backend

## Key Files
- `main.py` — FastAPI app, lifespan, WebSocket
- `backend/game/tick.py` — Game loop (1s ticks)
- `backend/game/terrain.py` — Procedural terrain from seed
- `backend/game/buildings.py` — Miner, smelter, conveyor, power logic
- `backend/routes/world.py` — World CRUD, tiles, buildings, power
- `backend/routes/player.py` — Player, inventory, mining, transfers
- `frontend/src/scenes/` — BootScene, MainMenuScene, GameScene, UIScene
- `frontend/src/state/GameState.ts` — Client state singleton

## Architecture
- Multi-world: single DB, `world_name` column separates worlds
- Terrain: procedural from seed (32x32 sub-regions), no tiles in DB
- Chunks: frontend loads 64x64 around player, unloads distant
- Power: BFS flood fill, max 5 hops, daisy chaining

## Type Check
```
cd frontend && npx tsc --noEmit
```
