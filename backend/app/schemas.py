import re
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

Diet = Literal["veg", "jain", "eggetarian", "nonveg"]
_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _clean_email(value: str) -> str:
    email = value.strip().lower()
    if not _EMAIL_RE.match(email):
        raise ValueError("Invalid email address")
    return email


class HealthResponse(BaseModel):
    status: str


class SignupRequest(BaseModel):
    email: str = Field(max_length=255)
    password: str = Field(min_length=6, max_length=72)
    address: str | None = None
    city: str | None = Field(default=None, max_length=64)
    diet: Diet | None = None
    allergens: list[str] = Field(default_factory=list)
    default_budget: float | None = Field(default=None, ge=0)

    @field_validator("email")
    @classmethod
    def _validate_email(cls, value: str) -> str:
        return _clean_email(value)


class LoginRequest(BaseModel):
    email: str = Field(max_length=255)
    password: str = Field(max_length=72)

    @field_validator("email")
    @classmethod
    def _validate_email(cls, value: str) -> str:
        return _clean_email(value)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    address: str | None
    lat: float | None
    lng: float | None
    city: str | None
    diet: str | None
    allergens: list[str]
    default_budget: float | None
    is_eval_user: bool
    created_at: datetime


class AuthResponse(BaseModel):
    token: str
    token_type: str = "bearer"
    user: UserOut


class EvalTokenRequest(BaseModel):
    diet: Diet
    allergens: list[str] = Field(default_factory=list)
    city: str | None = Field(default=None, max_length=64)
    budget: float | None = Field(default=None, ge=0)


class EvalTokenResponse(BaseModel):
    token: str


class OrderPlaceRequest(BaseModel):
    confirmation_id: str
    confirm_high_value: bool = False


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    history: list[ChatMessage] = Field(default_factory=list)
