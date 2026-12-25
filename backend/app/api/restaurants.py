from fastapi import APIRouter, Query

from app.db import DbSession
from app.security import CurrentUser
from app.services import commerce

router = APIRouter()


@router.get("")
async def list_restaurants(
    user: CurrentUser,
    db: DbSession,
    cuisine: str | None = None,
    city: str | None = None,
    veg: bool = False,
    max_price: int | None = Query(default=None, ge=0),
    min_rating: float | None = Query(default=None, ge=0, le=5),
    max_eta: int | None = Query(default=None, ge=0),
) -> dict:
    restaurants = await commerce.search_restaurants(
        db,
        user,
        cuisine=cuisine,
        city=city,
        veg=veg,
        max_price=max_price,
        min_rating=min_rating,
        max_eta=max_eta,
    )
    return {"restaurants": restaurants, "count": len(restaurants)}


@router.get("/{restaurant_id}/menu")
async def restaurant_menu(
    restaurant_id: str,
    user: CurrentUser,
    db: DbSession,
    veg: bool = False,
    max_price: int | None = Query(default=None, ge=0),
    min_rating: float | None = Query(default=None, ge=0, le=5),
    max_eta: int | None = Query(default=None, ge=0),
) -> dict:
    return await commerce.get_menu(
        db,
        user,
        restaurant_id,
        veg=veg,
        max_price=max_price,
        min_rating=min_rating,
        max_eta=max_eta,
    )
