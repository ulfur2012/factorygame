from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    DATABASE_URL: str = "sqlite+aiosqlite:///factorygame.db"
    REDIS_URL: str = "redis://localhost:6379"
    TICK_RATE: float = 1.0
    WORLD_SIZE: int = 500000
    CHUNK_SIZE: int = 500

    class Config:
        env_file = ".env"


settings = Settings()
