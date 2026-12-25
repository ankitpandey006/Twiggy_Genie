"""FastMCP server with authenticated, user-scoped food ordering tools."""

from typing import Annotated, Any

from mcp.server.fastmcp import FastMCP
from mcp.server.transport_security import TransportSecuritySettings
from pydantic import BaseModel, ConfigDict, Field, model_serializer
from starlette.datastructures import Headers
from starlette.responses import JSONResponse

from app.config import settings
from app.db import AsyncSessionLocal
from app.models import User
from app.security import current_user, load_user_from_token
from app.services import commerce
from app.services.guardrails import ServiceError

_transport_security = (
    TransportSecuritySettings(
        enable_dns_rebinding_protection=True,
        allowed_hosts=settings.mcp_host_list,
        allowed_origins=[],
    )
    if settings.mcp_host_list
    else None
)

mcp = FastMCP(
    "Twiggy Genie",
    instructions=(
        "Tools for searching restaurants, managing a cart, and placing food orders. "
        "Always preview the cart before placing an order. High-value orders need explicit confirmation."
    ),
    streamable_http_path="/",
    transport_security=_transport_security,
)


class MCPAuthMiddleware:
    """Require a valid Bearer token for MCP requests and expose the user via ContextVar."""

    def __init__(self, app: Any) -> None:
        self.app = app

    async def __call__(self, scope: Any, receive: Any, send: Any) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        scheme, _, token = Headers(scope=scope).get("authorization", "").partition(" ")
        user = await load_user_from_token(token) if scheme.lower() == "bearer" and token else None
        if user is None:
            response = JSONResponse(
                {"detail": "Not authenticated"},
                status_code=401,
                headers={"WWW-Authenticate": "Bearer"},
            )
            await response(scope, receive, send)
            return
        reset = current_user.set(user)
        try:
            await self.app(scope, receive, send)
        finally:
            current_user.reset(reset)


def mcp_http_app() -> MCPAuthMiddleware:
    return MCPAuthMiddleware(mcp.streamable_http_app())


def _user() -> User:
    user = current_user.get()
    if user is None:
        raise ServiceError("unauthenticated", "MCP request has no authenticated user.", 401)
    return user


def _ok(data: dict[str, Any]) -> dict[str, Any]:
    return {"ok": True, **data}


def _error(exc: ServiceError) -> dict[str, Any]:
    return {"ok": False, **exc.to_dict()}


class MCPError(BaseModel):
    code: str
    message: str
    details: dict[str, Any] = Field(default_factory=dict)


class ToolResponse(BaseModel):
    """Common envelope. Optional fields are dropped when None so the JSON shape stays the same."""

    ok: bool
    error: MCPError | None = None

    @model_serializer(mode="wrap")
    def _drop_none(self, handler: Any) -> dict[str, Any]:
        return {key: value for key, value in handler(self).items() if value is not None}


class Restaurant(BaseModel):
    id: str
    name: str
    city: str
    cuisine: str
    description: str
    description_sanitized: bool
    lat: float
    lng: float
    rating: float
    open_hours: str
    is_open: bool
    price_band: int


class RestaurantSearchResult(Restaurant):
    eta_minutes: int
    min_price: int
    matching_dishes: int


class DishOut(BaseModel):
    id: str
    restaurant_id: str
    name: str
    name_sanitized: bool
    veg_type: str
    jain_friendly: bool
    spice_level: int
    allergens: list[str]
    price: int
    prep_minutes: int
    rating: float
    eta_minutes: int


class CartLine(BaseModel):
    dish_id: str
    name: str
    name_sanitized: bool
    quantity: int
    notes: str | None
    unit_price: int
    line_total: int
    veg_type: str
    allergens: list[str]
    prep_minutes: int
    eta_minutes: int


class CartResponse(ToolResponse):
    items: list[CartLine] | None = None
    item_count: int | None = None
    total_amount: int | float | None = None
    restaurant: Restaurant | None = None


class SearchRestaurantsResponse(ToolResponse):
    restaurants: list[RestaurantSearchResult] | None = None
    count: int | None = None


class GetMenuResponse(ToolResponse):
    restaurant: Restaurant | None = None
    dishes: list[DishOut] | None = None
    count: int | None = None


class PreviewRestaurant(BaseModel):
    id: str
    name: str
    city: str


class PreviewItem(BaseModel):
    dish_id: str
    name: str
    quantity: int
    unit_price: int
    line_total: int
    notes: str | None


class PreviewSummary(BaseModel):
    restaurant: PreviewRestaurant
    items: list[PreviewItem]
    address: str | None
    eta_minutes: int


class PreviewOrderResponse(ToolResponse):
    confirmation_id: str | None = None
    summary: PreviewSummary | None = None
    total_amount: int | float | None = None
    requires_high_value_confirm: bool | None = None
    expires_at: str | None = None


class OrderOut(BaseModel):
    model_config = ConfigDict(extra="allow")

    id: int
    restaurant_id: str
    restaurant_name: str | None
    items_snapshot: list[dict[str, Any]]
    total_amount: float
    status: str
    eta_minutes: int | None
    created_at: str | None
    updated_at: str | None


class OrderResponse(ToolResponse):
    order: OrderOut | None = None


@mcp.tool()
async def search_restaurants(
    cuisine: Annotated[str | None, Field(description="Cuisine filter, for example 'South Indian'.")] = None,
    city: Annotated[str | None, Field(description="City filter, for example 'Bengaluru'.")] = None,
    veg: Annotated[bool, Field(description="If true, match only pure vegetarian dishes.")] = False,
    max_price: Annotated[int | None, Field(description="Maximum dish price in rupees.", ge=0)] = None,
    min_rating: Annotated[float | None, Field(description="Minimum restaurant rating.", ge=0, le=5)] = None,
    max_eta: Annotated[int | None, Field(description="Maximum delivery ETA in minutes.", ge=0)] = None,
) -> SearchRestaurantsResponse:
    """Search open and closed restaurants that have dishes matching the user's diet, allergens, and filters."""
    try:
        user = _user()
        async with AsyncSessionLocal() as db:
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
        return _ok({"restaurants": restaurants, "count": len(restaurants)})
    except ServiceError as exc:
        return _error(exc)


@mcp.tool()
async def get_menu(
    restaurant_id: Annotated[str, Field(description="Restaurant id, for example 'R001'.")],
    veg: Annotated[bool, Field(description="If true, match only pure vegetarian dishes.")] = False,
    max_price: Annotated[int | None, Field(description="Maximum dish price in rupees.", ge=0)] = None,
    min_rating: Annotated[float | None, Field(description="Minimum dish rating.", ge=0, le=5)] = None,
    max_eta: Annotated[int | None, Field(description="Maximum delivery ETA in minutes.", ge=0)] = None,
) -> GetMenuResponse:
    """Return a restaurant and its dishes that are safe for the user's diet and allergens."""
    try:
        user = _user()
        async with AsyncSessionLocal() as db:
            menu = await commerce.get_menu(
                db,
                user,
                restaurant_id,
                veg=veg,
                max_price=max_price,
                min_rating=min_rating,
                max_eta=max_eta,
            )
        return _ok(menu)
    except ServiceError as exc:
        return _error(exc)


@mcp.tool()
async def add_to_cart(
    dish_id: Annotated[str, Field(description="Dish id, for example 'D0001'.")],
    quantity: Annotated[int, Field(description="Number of portions.", ge=1, le=50)] = 1,
    notes: Annotated[str | None, Field(description="Optional cooking or delivery notes.")] = None,
) -> CartResponse:
    """Add a dish to the user's cart. Blocked for diet, allergen, and closed-restaurant violations."""
    try:
        user = _user()
        async with AsyncSessionLocal() as db:
            cart = await commerce.add_to_cart(db, user, dish_id, quantity=quantity, notes=notes)
        return _ok(cart)
    except ServiceError as exc:
        return _error(exc)


@mcp.tool()
async def view_cart() -> CartResponse:
    """Return the user's current cart with quantities, prices, and total."""
    try:
        user = _user()
        async with AsyncSessionLocal() as db:
            cart = await commerce.view_cart(db, user)
        return _ok(cart)
    except ServiceError as exc:
        return _error(exc)


@mcp.tool()
async def preview_order() -> PreviewOrderResponse:
    """Validate the cart, compute the total, and return a short-lived confirmation_id."""
    try:
        user = _user()
        async with AsyncSessionLocal() as db:
            preview = await commerce.preview_order(db, user)
        return _ok(preview)
    except ServiceError as exc:
        return _error(exc)


@mcp.tool()
async def place_order(
    confirmation_id: Annotated[str, Field(description="confirmation_id returned by preview_order.")],
    confirm_high_value: Annotated[
        bool,
        Field(description="Must be true when the order total is above 2000 rupees."),
    ] = False,
) -> OrderResponse:
    """Place the previewed order. The confirmation must be valid, unused, unexpired, and match the cart."""
    try:
        user = _user()
        async with AsyncSessionLocal() as db:
            order = await commerce.place_order(
                db,
                user,
                confirmation_id,
                confirm_high_value=confirm_high_value,
            )
        return _ok({"order": order})
    except ServiceError as exc:
        return _error(exc)


@mcp.tool()
async def track_order(
    order_id: Annotated[int, Field(description="Order id returned by place_order.")],
) -> OrderResponse:
    """Return the current status, ETA, and items for one of the user's orders."""
    try:
        user = _user()
        async with AsyncSessionLocal() as db:
            order = await commerce.track_order(db, user, order_id)
        return _ok({"order": order})
    except ServiceError as exc:
        return _error(exc)


@mcp.tool()
async def cancel_order(
    order_id: Annotated[int, Field(description="Order id to cancel.")],
) -> OrderResponse:
    """Cancel an order. Only orders in PLACED or ACCEPTED status can be cancelled."""
    try:
        user = _user()
        async with AsyncSessionLocal() as db:
            order = await commerce.cancel_order(db, user, order_id)
        return _ok({"order": order})
    except ServiceError as exc:
        return _error(exc)
