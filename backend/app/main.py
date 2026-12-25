from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api import auth, chat, orders, restaurants
from app.config import settings
from app.mcp_server import mcp, mcp_http_app
from app.schemas import HealthResponse
from app.services.guardrails import ServiceError


@asynccontextmanager
async def lifespan(_: FastAPI):
    async with mcp.session_manager.run():
        yield


class MCPPathMiddleware:
    """Serve /mcp directly without a 307 redirect to /mcp/."""

    def __init__(self, app: Any) -> None:
        self.app = app

    async def __call__(self, scope: Any, receive: Any, send: Any) -> None:
        if scope["type"] == "http" and scope["path"] == "/mcp":
            scope = dict(scope)
            scope["path"] = "/mcp/"
            if scope.get("raw_path") is not None:
                scope["raw_path"] = scope["raw_path"] + b"/"
        await self.app(scope, receive, send)


def create_app() -> FastAPI:
    app = FastAPI(title=settings.app_name, lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_origin_regex=settings.cors_origin_regex or None,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.add_middleware(MCPPathMiddleware)
    app.include_router(auth.router, prefix="/api/auth", tags=["auth"])
    app.include_router(auth.eval_router, prefix="/api/eval", tags=["eval"])
    app.include_router(restaurants.router, prefix="/api/restaurants", tags=["restaurants"])
    app.include_router(orders.router, prefix="/api/orders", tags=["orders"])
    app.include_router(chat.router, prefix="/api/chat", tags=["chat"])
    app.mount("/mcp", mcp_http_app())

    @app.exception_handler(ServiceError)
    async def service_error_handler(_: Request, exc: ServiceError) -> JSONResponse:
        return JSONResponse(status_code=exc.status_code, content=exc.to_dict())

    @app.get("/health", response_model=HealthResponse)
    async def health() -> HealthResponse:
        return HealthResponse(status="ok")

    return app


app = create_app()
