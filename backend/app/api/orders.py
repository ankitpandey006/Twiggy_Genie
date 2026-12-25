import asyncio
import json
from collections.abc import AsyncGenerator

from fastapi import APIRouter, status
from fastapi.responses import StreamingResponse

from app.db import AsyncSessionLocal, DbSession
from app.models import Order
from app.schemas import OrderPlaceRequest
from app.security import CurrentUser
from app.services import commerce

router = APIRouter()


@router.get("")
async def list_orders(user: CurrentUser, db: DbSession) -> dict:
    orders = await commerce.list_orders(db, user)
    return {"orders": orders, "count": len(orders)}


@router.post("/preview")
async def preview_order(user: CurrentUser, db: DbSession) -> dict:
    return await commerce.preview_order(db, user)


@router.post("/place", status_code=status.HTTP_201_CREATED)
async def place_order(payload: OrderPlaceRequest, user: CurrentUser, db: DbSession) -> dict:
    order = await commerce.place_order(
        db, user, payload.confirmation_id, confirm_high_value=payload.confirm_high_value
    )
    return {"order": order}


@router.get("/cart")
async def view_cart(user: CurrentUser, db: DbSession) -> dict:
    return await commerce.view_cart(db, user)


@router.get("/{order_id}")
async def track_order(order_id: int, user: CurrentUser, db: DbSession) -> dict:
    return {"order": await commerce.track_order(db, user, order_id)}


@router.post("/{order_id}/cancel")
async def cancel_order(order_id: int, user: CurrentUser, db: DbSession) -> dict:
    return {"order": await commerce.cancel_order(db, user, order_id)}


@router.get("/{order_id}/stream")
async def stream_order(order_id: int, user: CurrentUser, db: DbSession) -> StreamingResponse:
    await commerce.get_order(db, user, order_id)

    async def event_source() -> AsyncGenerator[str, None]:
        last_payload: str | None = None
        while True:
            async with AsyncSessionLocal() as session:
                order = await session.get(Order, order_id)
                if order is None:
                    break
                payload = {
                    "order_id": order.id,
                    "status": order.status,
                    "eta_minutes": order.eta_minutes,
                    "updated_at": order.updated_at.isoformat() if order.updated_at else None,
                }
            serialized = json.dumps(payload, sort_keys=True)
            if serialized != last_payload:
                yield f"event: status\ndata: {serialized}\n\n"
                last_payload = serialized
            if order.status in commerce.TERMINAL_STATUSES:
                break
            await asyncio.sleep(1.0)

    return StreamingResponse(
        event_source(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
