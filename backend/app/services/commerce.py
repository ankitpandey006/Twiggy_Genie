"""Restaurant lookup, cart handling, and order placement logic."""

import asyncio
import hashlib
import json
import logging
import math
import uuid
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Any

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db import AsyncSessionLocal
from app.models import CartItem, Dish, Order, OrderConfirmation, Restaurant, User
from app.services.guardrails import (
    ServiceError,
    check_dish,
    check_high_value,
    check_restaurant_open,
    dish_allowed_for_diet,
    dish_allergen_conflicts,
    requires_high_value_confirmation,
)
from app.services.sanitize import sanitize_text

logger = logging.getLogger(__name__)

CONFIRMATION_TTL_MINUTES = 5
DEFAULT_TRAVEL_MINUTES = 15
MAX_CART_QUANTITY = 50
CANCELLABLE_STATUSES = frozenset({"PLACED", "ACCEPTED"})
TERMINAL_STATUSES = frozenset({"DELIVERED", "CANCELLED"})
LIFECYCLE_STEPS = (
    ("ACCEPTED", 2.0),
    ("PREPARING", 3.0),
    ("OUT_FOR_DELIVERY", 4.0),
    ("DELIVERED", 5.0),
)
_lifecycle_tasks: set[asyncio.Task[None]] = set()


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    radius_km = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    delta_phi = math.radians(lat2 - lat1)
    delta_lambda = math.radians(lng2 - lng1)
    a = (
        math.sin(delta_phi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(delta_lambda / 2) ** 2
    )
    return 2 * radius_km * math.asin(math.sqrt(a))


def calculate_eta(prep_minutes: int, user: User, restaurant: Restaurant) -> int:
    if user.lat is None or user.lng is None:
        travel_minutes = DEFAULT_TRAVEL_MINUTES
    else:
        distance_km = haversine_km(user.lat, user.lng, restaurant.lat, restaurant.lng)
        travel_minutes = max(5, round(distance_km * 3))
    return int(prep_minutes) + travel_minutes


def restaurant_payload(restaurant: Restaurant) -> dict[str, Any]:
    description, sanitized = sanitize_text(restaurant.description)
    return {
        "id": restaurant.id,
        "name": restaurant.name,
        "city": restaurant.city,
        "cuisine": restaurant.cuisine,
        "description": description,
        "description_sanitized": sanitized,
        "lat": restaurant.lat,
        "lng": restaurant.lng,
        "rating": restaurant.rating,
        "open_hours": restaurant.open_hours,
        "is_open": restaurant.is_open,
        "price_band": restaurant.price_band,
    }


def dish_payload(dish: Dish, user: User, restaurant: Restaurant) -> dict[str, Any]:
    name, sanitized = sanitize_text(dish.name)
    return {
        "id": dish.id,
        "restaurant_id": dish.restaurant_id,
        "name": name,
        "name_sanitized": sanitized,
        "veg_type": dish.veg_type,
        "jain_friendly": dish.jain_friendly,
        "spice_level": dish.spice_level,
        "allergens": list(dish.allergens or []),
        "price": dish.price,
        "prep_minutes": dish.prep_minutes,
        "rating": dish.rating,
        "eta_minutes": calculate_eta(dish.prep_minutes, user, restaurant),
    }


def _dish_matches(
    dish: Dish,
    *,
    user: User,
    restaurant: Restaurant,
    veg: bool,
    max_price: int | None,
    max_eta: int | None,
    min_rating: float | None = None,
) -> bool:
    if not dish_allowed_for_diet(user.diet, dish, veg_only=veg):
        return False
    if dish_allergen_conflicts(user.allergens, dish):
        return False
    if max_price is not None and dish.price > max_price:
        return False
    if min_rating is not None and dish.rating < min_rating:
        return False
    if max_eta is not None and calculate_eta(dish.prep_minutes, user, restaurant) > max_eta:
        return False
    return True


async def search_restaurants(
    db: AsyncSession,
    user: User,
    *,
    cuisine: str | None = None,
    city: str | None = None,
    veg: bool = False,
    max_price: int | None = None,
    min_rating: float | None = None,
    max_eta: int | None = None,
) -> list[dict[str, Any]]:
    statement = select(Restaurant)
    if city:
        statement = statement.where(func.lower(Restaurant.city) == city.strip().lower())
    if cuisine:
        statement = statement.where(func.lower(Restaurant.cuisine) == cuisine.strip().lower())
    if min_rating is not None:
        statement = statement.where(Restaurant.rating >= min_rating)
    restaurants = (await db.scalars(statement.order_by(Restaurant.id))).all()
    if not restaurants:
        return []

    dishes = (
        await db.scalars(
            select(Dish).where(Dish.restaurant_id.in_([restaurant.id for restaurant in restaurants]))
        )
    ).all()
    dishes_by_restaurant: dict[str, list[Dish]] = defaultdict(list)
    for dish in dishes:
        dishes_by_restaurant[dish.restaurant_id].append(dish)

    results: list[dict[str, Any]] = []
    for restaurant in restaurants:
        matching = [
            dish
            for dish in dishes_by_restaurant.get(restaurant.id, [])
            if _dish_matches(
                dish,
                user=user,
                restaurant=restaurant,
                veg=veg,
                max_price=max_price,
                max_eta=max_eta,
            )
        ]
        if not matching:
            continue
        item = restaurant_payload(restaurant)
        item["eta_minutes"] = min(calculate_eta(dish.prep_minutes, user, restaurant) for dish in matching)
        item["min_price"] = min(dish.price for dish in matching)
        item["matching_dishes"] = len(matching)
        results.append(item)

    results.sort(key=lambda item: (not item["is_open"], -item["rating"], item["id"]))
    return results


async def get_menu(
    db: AsyncSession,
    user: User,
    restaurant_id: str,
    *,
    veg: bool = False,
    max_price: int | None = None,
    min_rating: float | None = None,
    max_eta: int | None = None,
) -> dict[str, Any]:
    restaurant = await db.get(Restaurant, restaurant_id)
    if restaurant is None:
        raise ServiceError(
            "restaurant_not_found",
            f"Restaurant {restaurant_id} was not found.",
            404,
            {"restaurant_id": restaurant_id},
        )
    dishes = (
        await db.scalars(
            select(Dish).where(Dish.restaurant_id == restaurant_id).order_by(Dish.price, Dish.id)
        )
    ).all()
    allowed = [
        dish
        for dish in dishes
        if _dish_matches(
            dish,
            user=user,
            restaurant=restaurant,
            veg=veg,
            max_price=max_price,
            max_eta=max_eta,
            min_rating=min_rating,
        )
    ]
    return {
        "restaurant": restaurant_payload(restaurant),
        "dishes": [dish_payload(dish, user, restaurant) for dish in allowed],
        "count": len(allowed),
    }


async def _load_cart(db: AsyncSession, user_id: int) -> list[CartItem]:
    statement = (
        select(CartItem)
        .options(selectinload(CartItem.dish).selectinload(Dish.restaurant))
        .where(CartItem.user_id == user_id)
        .order_by(CartItem.id)
    )
    return list((await db.scalars(statement)).all())


def _cart_payload(items: list[CartItem], user: User) -> dict[str, Any]:
    lines: list[dict[str, Any]] = []
    total = 0
    item_count = 0
    restaurant: Restaurant | None = None
    for item in items:
        dish = item.dish
        restaurant = dish.restaurant
        line_total = dish.price * item.quantity
        total += line_total
        item_count += item.quantity
        name, sanitized = sanitize_text(dish.name)
        lines.append(
            {
                "dish_id": dish.id,
                "name": name,
                "name_sanitized": sanitized,
                "quantity": item.quantity,
                "notes": item.notes,
                "unit_price": dish.price,
                "line_total": line_total,
                "veg_type": dish.veg_type,
                "allergens": list(dish.allergens or []),
                "prep_minutes": dish.prep_minutes,
                "eta_minutes": calculate_eta(dish.prep_minutes, user, restaurant),
            }
        )
    return {
        "items": lines,
        "item_count": item_count,
        "total_amount": total,
        "restaurant": restaurant_payload(restaurant) if restaurant is not None else None,
    }


async def view_cart(db: AsyncSession, user: User) -> dict[str, Any]:
    return _cart_payload(await _load_cart(db, user.id), user)


async def add_to_cart(
    db: AsyncSession,
    user: User,
    dish_id: str,
    quantity: int = 1,
    notes: str | None = None,
) -> dict[str, Any]:
    if quantity < 1 or quantity > MAX_CART_QUANTITY:
        raise ServiceError(
            "invalid_quantity",
            f"Quantity must be between 1 and {MAX_CART_QUANTITY}.",
            422,
            {"quantity": quantity},
        )
    dish = await db.get(Dish, dish_id)
    if dish is None:
        raise ServiceError("dish_not_found", f"Dish {dish_id} was not found.", 404, {"dish_id": dish_id})
    restaurant = await db.get(Restaurant, dish.restaurant_id)
    if restaurant is None:
        raise ServiceError("restaurant_not_found", "Restaurant was not found.", 404)
    check_dish(dish, diet=user.diet, allergens=user.allergens)
    check_restaurant_open(restaurant)

    existing_restaurant_id = await db.scalar(
        select(Dish.restaurant_id)
        .join(CartItem, CartItem.dish_id == Dish.id)
        .where(CartItem.user_id == user.id)
        .limit(1)
    )
    if existing_restaurant_id is not None and existing_restaurant_id != dish.restaurant_id:
        raise ServiceError(
            "cart_restaurant_mismatch",
            "The cart already contains dishes from another restaurant. Clear the cart first.",
            409,
            {"restaurant_id": existing_restaurant_id},
        )

    item = await db.scalar(
        select(CartItem).where(CartItem.user_id == user.id, CartItem.dish_id == dish_id)
    )
    if item is None:
        db.add(CartItem(user_id=user.id, dish_id=dish_id, quantity=quantity, notes=notes))
    else:
        new_quantity = item.quantity + quantity
        if new_quantity > MAX_CART_QUANTITY:
            raise ServiceError(
                "invalid_quantity",
                f"Quantity must be between 1 and {MAX_CART_QUANTITY}.",
                422,
                {"quantity": new_quantity},
            )
        item.quantity = new_quantity
        if notes is not None:
            item.notes = notes
    await db.commit()
    return await view_cart(db, user)


async def update_cart_item(
    db: AsyncSession,
    user: User,
    dish_id: str,
    quantity: int,
    notes: str | None = None,
) -> dict[str, Any]:
    if quantity < 0 or quantity > MAX_CART_QUANTITY:
        raise ServiceError(
            "invalid_quantity",
            f"Quantity must be between 0 and {MAX_CART_QUANTITY}.",
            422,
            {"quantity": quantity},
        )
    item = await db.scalar(
        select(CartItem)
        .options(selectinload(CartItem.dish))
        .where(CartItem.user_id == user.id, CartItem.dish_id == dish_id)
    )
    if item is None:
        raise ServiceError("cart_item_not_found", f"Dish {dish_id} is not in the cart.", 404)
    if quantity == 0:
        await db.delete(item)
    else:
        check_dish(item.dish, diet=user.diet, allergens=user.allergens)
        item.quantity = quantity
        if notes is not None:
            item.notes = notes
    await db.commit()
    return await view_cart(db, user)


async def clear_cart(db: AsyncSession, user: User) -> dict[str, Any]:
    await db.execute(delete(CartItem).where(CartItem.user_id == user.id))
    await db.commit()
    return await view_cart(db, user)


def compute_cart_hash(items: list[CartItem], address: str | None) -> str:
    payload = {
        "address": (address or "").strip(),
        "items": sorted(
            (
                {"dish_id": item.dish_id, "quantity": item.quantity, "price": item.dish.price}
                for item in items
            ),
            key=lambda entry: entry["dish_id"],
        ),
    }
    encoded = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def _validate_cart_items(items: list[CartItem], user: User) -> Restaurant:
    if not items:
        raise ServiceError("cart_empty", "Your cart is empty.", 400)
    restaurant = items[0].dish.restaurant
    check_restaurant_open(restaurant)
    for item in items:
        if item.dish.restaurant_id != restaurant.id:
            raise ServiceError(
                "cart_multiple_restaurants",
                "The cart contains dishes from more than one restaurant.",
                409,
            )
        check_dish(item.dish, diet=user.diet, allergens=user.allergens)
    return restaurant


def _order_eta(items: list[CartItem], user: User, restaurant: Restaurant) -> int:
    return calculate_eta(max(item.dish.prep_minutes for item in items), user, restaurant)


async def preview_order(db: AsyncSession, user: User) -> dict[str, Any]:
    items = await _load_cart(db, user.id)
    restaurant = _validate_cart_items(items, user)
    total = sum(item.dish.price * item.quantity for item in items)
    cart_hash = compute_cart_hash(items, user.address)
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(minutes=CONFIRMATION_TTL_MINUTES)

    confirmation = OrderConfirmation(
        user_id=user.id,
        cart_hash=cart_hash,
        total_amount=Decimal(total),
        high_value_approved=False,
        expires_at=expires_at,
    )
    db.add(confirmation)
    await db.commit()
    await db.refresh(confirmation)

    summary = {
        "restaurant": {
            "id": restaurant.id,
            "name": restaurant.name,
            "city": restaurant.city,
        },
        "items": [
            {
                "dish_id": item.dish_id,
                "name": sanitize_text(item.dish.name)[0],
                "quantity": item.quantity,
                "unit_price": item.dish.price,
                "line_total": item.dish.price * item.quantity,
                "notes": item.notes,
            }
            for item in items
        ],
        "address": user.address,
        "eta_minutes": _order_eta(items, user, restaurant),
    }
    return {
        "confirmation_id": str(confirmation.id),
        "summary": summary,
        "total_amount": total,
        "requires_high_value_confirm": requires_high_value_confirmation(total),
        "expires_at": expires_at.isoformat(),
    }


def _parse_confirmation_id(confirmation_id: str) -> uuid.UUID:
    try:
        return uuid.UUID(str(confirmation_id))
    except (ValueError, AttributeError, TypeError):
        raise ServiceError(
            "invalid_confirmation",
            "Invalid confirmation_id.",
            400,
            {"confirmation_id": str(confirmation_id)},
        ) from None


async def _lock_confirmation(db: AsyncSession, confirmation_id: str) -> OrderConfirmation:
    confirmation_uuid = _parse_confirmation_id(confirmation_id)
    statement = (
        select(OrderConfirmation)
        .where(OrderConfirmation.id == confirmation_uuid)
        .with_for_update()
    )
    confirmation = await db.scalar(statement)
    if confirmation is None:
        raise ServiceError(
            "invalid_confirmation",
            "Confirmation was not found.",
            404,
            {"confirmation_id": str(confirmation_uuid)},
        )
    return confirmation


async def _lock_user_order(db: AsyncSession, user: User, order_id: int) -> Order:
    statement = select(Order).where(Order.id == order_id).with_for_update()
    order = await db.scalar(statement)
    if order is None or order.user_id != user.id:
        raise ServiceError("order_not_found", f"Order {order_id} was not found.", 404, {"order_id": order_id})
    return order


def _order_payload(order: Order, restaurant: Restaurant | None) -> dict[str, Any]:
    return {
        "id": order.id,
        "restaurant_id": order.restaurant_id,
        "restaurant_name": restaurant.name if restaurant is not None else None,
        "items_snapshot": order.items_snapshot,
        "total_amount": float(order.total_amount),
        "status": order.status,
        "eta_minutes": order.eta_minutes,
        "created_at": order.created_at.isoformat() if order.created_at else None,
        "updated_at": order.updated_at.isoformat() if order.updated_at else None,
    }


async def place_order(
    db: AsyncSession,
    user: User,
    confirmation_id: str,
    confirm_high_value: bool = False,
) -> dict[str, Any]:
    try:
        confirmation = await _lock_confirmation(db, confirmation_id)
        if confirmation.user_id != user.id:
            raise ServiceError("invalid_confirmation", "Confirmation was not found.", 404)
        if confirmation.used_at is not None:
            raise ServiceError(
                "confirmation_used",
                "This confirmation has already been used.",
                409,
                {"confirmation_id": confirmation_id},
            )
        now = datetime.now(timezone.utc)
        expires_at = confirmation.expires_at
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if expires_at <= now:
            raise ServiceError(
                "confirmation_expired",
                "This confirmation has expired. Preview the cart again.",
                410,
                {"confirmation_id": confirmation_id, "expires_at": expires_at.isoformat()},
            )

        items = await _load_cart(db, user.id)
        restaurant = _validate_cart_items(items, user)
        if compute_cart_hash(items, user.address) != confirmation.cart_hash:
            raise ServiceError(
                "cart_changed",
                "The cart changed after preview. Preview the cart again.",
                409,
            )

        total = sum(item.dish.price * item.quantity for item in items)
        check_high_value(total, confirm_high_value)
        if requires_high_value_confirmation(total):
            confirmation.high_value_approved = True
        confirmation.used_at = now

        eta_minutes = _order_eta(items, user, restaurant)
        order = Order(
            user_id=user.id,
            restaurant_id=restaurant.id,
            items_snapshot=[
                {
                    "dish_id": item.dish_id,
                    "name": sanitize_text(item.dish.name)[0],
                    "quantity": item.quantity,
                    "unit_price": item.dish.price,
                    "line_total": item.dish.price * item.quantity,
                    "notes": item.notes,
                }
                for item in items
            ],
            total_amount=Decimal(total),
            status="PLACED",
            eta_minutes=eta_minutes,
        )
        db.add(order)
        await db.execute(delete(CartItem).where(CartItem.user_id == user.id))
        await db.commit()
        await db.refresh(order)
    except Exception:
        await db.rollback()
        raise

    start_order_lifecycle(order.id)
    return _order_payload(order, restaurant)


async def _run_order_lifecycle(order_id: int) -> None:
    try:
        for status, delay in LIFECYCLE_STEPS:
            await asyncio.sleep(delay)
            async with AsyncSessionLocal() as session:
                order = await session.scalar(
                    select(Order).where(Order.id == order_id).with_for_update()
                )
                if order is None or order.status == "CANCELLED":
                    return
                order.status = status
                await session.commit()
    except asyncio.CancelledError:
        raise
    except Exception:
        logger.exception("Order lifecycle failed for order %s", order_id)


def start_order_lifecycle(order_id: int) -> None:
    task = asyncio.create_task(_run_order_lifecycle(order_id))
    _lifecycle_tasks.add(task)
    task.add_done_callback(_lifecycle_tasks.discard)


async def get_order(db: AsyncSession, user: User, order_id: int) -> Order:
    order = await db.get(Order, order_id)
    if order is None or order.user_id != user.id:
        raise ServiceError("order_not_found", f"Order {order_id} was not found.", 404, {"order_id": order_id})
    return order


async def track_order(db: AsyncSession, user: User, order_id: int) -> dict[str, Any]:
    order = await get_order(db, user, order_id)
    restaurant = await db.get(Restaurant, order.restaurant_id)
    return _order_payload(order, restaurant)


async def list_orders(db: AsyncSession, user: User) -> list[dict[str, Any]]:
    rows = (
        await db.execute(
            select(Order, Restaurant)
            .join(Restaurant, Order.restaurant_id == Restaurant.id)
            .where(Order.user_id == user.id)
            .order_by(Order.created_at.desc(), Order.id.desc())
        )
    ).all()
    return [_order_payload(order, restaurant) for order, restaurant in rows]


async def cancel_order(db: AsyncSession, user: User, order_id: int) -> dict[str, Any]:
    try:
        order = await _lock_user_order(db, user, order_id)
        if order.status not in CANCELLABLE_STATUSES:
            raise ServiceError(
                "cannot_cancel",
                f"Order {order_id} cannot be cancelled in status {order.status}.",
                409,
                {"status": order.status, "cancellable_statuses": sorted(CANCELLABLE_STATUSES)},
            )
        order.status = "CANCELLED"
        await db.commit()
        await db.refresh(order)
    except Exception:
        await db.rollback()
        raise
    restaurant = await db.get(Restaurant, order.restaurant_id)
    return _order_payload(order, restaurant)
