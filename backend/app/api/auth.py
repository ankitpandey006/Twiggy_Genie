import secrets
import uuid
from decimal import Decimal

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.db import DbSession
from app.models import User
from app.schemas import (
    AuthResponse,
    EvalTokenRequest,
    EvalTokenResponse,
    LoginRequest,
    SignupRequest,
    UserOut,
)
from app.security import CurrentUser, create_access_token, hash_password, verify_password
from app.services.guardrails import normalize_allergens

router = APIRouter()
eval_router = APIRouter()


def _auth_response(user: User) -> AuthResponse:
    return AuthResponse(token=create_access_token(user.id), user=UserOut.model_validate(user))


@router.post("/signup", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
async def signup(payload: SignupRequest, db: DbSession) -> AuthResponse:
    existing = await db.scalar(select(User).where(User.email == payload.email))
    if existing is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Email is already registered")
    user = User(
        email=payload.email,
        password_hash=hash_password(payload.password),
        address=payload.address,
        city=payload.city,
        diet=payload.diet,
        allergens=sorted(normalize_allergens(payload.allergens)),
        default_budget=(
            Decimal(str(payload.default_budget)) if payload.default_budget is not None else None
        ),
        is_eval_user=False,
    )
    db.add(user)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Email is already registered") from None
    await db.refresh(user)
    return _auth_response(user)


@router.post("/login", response_model=AuthResponse)
async def login(payload: LoginRequest, db: DbSession) -> AuthResponse:
    user = await db.scalar(select(User).where(User.email == payload.email))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "Invalid email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return _auth_response(user)


@router.get("/me", response_model=UserOut)
async def me(user: CurrentUser) -> UserOut:
    return UserOut.model_validate(user)


@eval_router.post("/token", response_model=EvalTokenResponse)
async def eval_token(payload: EvalTokenRequest, db: DbSession) -> EvalTokenResponse:
    user = User(
        email=f"eval-{uuid.uuid4().hex}@eval.twiggy.local",
        password_hash=hash_password(secrets.token_urlsafe(24)),
        city=payload.city,
        diet=payload.diet,
        allergens=sorted(normalize_allergens(payload.allergens)),
        default_budget=Decimal(str(payload.budget)) if payload.budget is not None else None,
        is_eval_user=True,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return EvalTokenResponse(token=create_access_token(user.id))
