from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from backend.config import settings

# Single database, worlds separated by world_name column
_current_world: str = "default"

engine = create_async_engine(settings.DATABASE_URL, echo=False)
async_session = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_current_world() -> str:
    return _current_world


def set_current_world(name: str):
    global _current_world
    _current_world = name


async def get_db():
    async with async_session() as session:
        yield session


async def init_db():
    from backend.models import __all__  # noqa: F401 - ensure models are imported
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
