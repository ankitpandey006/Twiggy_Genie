"""Create tables and upsert the restaurant and dish datasets.

Run from backend/: `python seed.py`
Uses Base.metadata.create_all for local setup. Use Alembic migrations in production.
"""

import asyncio
import json
from pathlib import Path
from typing import Any

from sqlalchemy.dialects.postgresql import insert

from app.db import Base, engine
from app.models import Dish, Restaurant

DATA_DIR = Path(__file__).resolve().parent / "data"
CHUNK_SIZE = 500


def load_json(filename: str) -> list[dict[str, Any]]:
    with (DATA_DIR / filename).open(encoding="utf-8") as file:
        return json.load(file)


async def upsert(table: type[Restaurant] | type[Dish], rows: list[dict[str, Any]]) -> None:
    if not rows:
        return
    columns = [column for column in rows[0] if column != "id"]
    async with engine.begin() as connection:
        for start in range(0, len(rows), CHUNK_SIZE):
            chunk = rows[start : start + CHUNK_SIZE]
            statement = insert(table).values(chunk)
            statement = statement.on_conflict_do_update(
                index_elements=["id"],
                set_={column: statement.excluded[column] for column in columns},
            )
            await connection.execute(statement)


async def seed() -> None:
    restaurants = load_json("restaurants.json")
    dishes = load_json("dishes.json")

    if len(restaurants) != 120 or len(dishes) != 3000:
        raise ValueError(f"Expected 120 restaurants and 3000 dishes, got {len(restaurants)} and {len(dishes)}")

    restaurant_ids = {row["id"] for row in restaurants}
    unknown = sorted({row["restaurant_id"] for row in dishes} - restaurant_ids)
    if unknown:
        raise ValueError(f"Dishes reference unknown restaurants: {unknown}")

    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)

    await upsert(Restaurant, restaurants)
    await upsert(Dish, dishes)
    await engine.dispose()
    print(f"Seeded {len(restaurants)} restaurants and {len(dishes)} dishes.")


if __name__ == "__main__":
    asyncio.run(seed())
