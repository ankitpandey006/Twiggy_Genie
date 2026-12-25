"""Hard guardrail checks shared by REST routes and MCP tools."""

from collections.abc import Iterable
from typing import Any

from app.models import Dish, Restaurant

HIGH_VALUE_LIMIT = 2000
DIETS = ("veg", "jain", "eggetarian", "nonveg")
DIET_VEG_TYPES: dict[str, frozenset[str]] = {
    "jain": frozenset({"veg"}),
    "veg": frozenset({"veg"}),
    "eggetarian": frozenset({"veg", "egg"}),
    "nonveg": frozenset({"veg", "egg", "nonveg"}),
}
ALLERGEN_ALIASES: dict[str, str] = {
    "peanut": "peanut",
    "peanuts": "peanut",
    "groundnut": "peanut",
    "groundnuts": "peanut",
    "moongfali": "peanut",
    "milk": "dairy",
    "lactose": "dairy",
    "cheese": "dairy",
    "butter": "dairy",
    "paneer": "dairy",
    "ghee": "dairy",
    "curd": "dairy",
    "yogurt": "dairy",
    "wheat": "gluten",
    "maida": "gluten",
    "soya": "soy",
    "soybean": "soy",
    "soyabean": "soy",
    "tree nut": "tree_nut",
    "tree nuts": "tree_nut",
    "treenut": "tree_nut",
    "almond": "tree_nut",
    "cashew": "tree_nut",
    "walnut": "tree_nut",
    "pistachio": "tree_nut",
    "eggs": "egg",
    "prawn": "shellfish",
    "prawns": "shellfish",
    "shrimp": "shellfish",
    "crab": "shellfish",
    "lobster": "shellfish",
}


class ServiceError(Exception):
    """Structured error for guardrail and commerce failures."""

    def __init__(
        self,
        code: str,
        message: str,
        status_code: int = 400,
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code
        self.details = details or {}

    def to_dict(self) -> dict[str, Any]:
        return {"error": {"code": self.code, "message": self.message, "details": self.details}}


def normalize_allergen(value: str) -> str:
    key = " ".join(value.strip().lower().replace("-", " ").replace("_", " ").split())
    return ALLERGEN_ALIASES.get(key, key.replace(" ", "_"))


def normalize_allergens(values: Iterable[str] | None) -> set[str]:
    return {normalize_allergen(value) for value in (values or []) if str(value).strip()}


def validate_diet(diet: str | None) -> None:
    if diet is not None and diet not in DIETS:
        raise ServiceError(
            "invalid_diet",
            f"Unsupported diet '{diet}'. Use one of: {', '.join(DIETS)}.",
            422,
            {"diet": diet},
        )


def dish_allowed_for_diet(diet: str | None, dish: Dish, *, veg_only: bool = False) -> bool:
    if veg_only and dish.veg_type != "veg":
        return False
    if diet is None:
        return True
    if diet == "jain":
        return bool(dish.jain_friendly) and dish.veg_type == "veg"
    allowed = DIET_VEG_TYPES.get(diet)
    return allowed is not None and dish.veg_type in allowed


def dish_allergen_conflicts(allergens: Iterable[str] | None, dish: Dish) -> set[str]:
    dish_allergens = {normalize_allergen(value) for value in (dish.allergens or [])}
    return normalize_allergens(allergens) & dish_allergens


def check_dish(
    dish: Dish,
    *,
    diet: str | None,
    allergens: Iterable[str] | None,
    veg_only: bool = False,
) -> None:
    if not dish_allowed_for_diet(diet, dish, veg_only=veg_only):
        raise ServiceError(
            "diet_violation",
            f"{dish.name} does not match the {diet} diet.",
            422,
            {"dish_id": dish.id, "diet": diet, "veg_type": dish.veg_type, "jain_friendly": dish.jain_friendly},
        )
    conflicts = dish_allergen_conflicts(allergens, dish)
    if conflicts:
        raise ServiceError(
            "allergen_conflict",
            f"{dish.name} contains blocked allergens: {', '.join(sorted(conflicts))}.",
            422,
            {"dish_id": dish.id, "allergens": sorted(conflicts)},
        )


def check_restaurant_open(restaurant: Restaurant) -> None:
    if not restaurant.is_open:
        raise ServiceError(
            "restaurant_closed",
            f"{restaurant.name} is currently closed.",
            409,
            {"restaurant_id": restaurant.id},
        )


def requires_high_value_confirmation(total: float | int) -> bool:
    return total > HIGH_VALUE_LIMIT


def check_high_value(total: float | int, confirm_high_value: bool) -> None:
    if requires_high_value_confirmation(total) and not confirm_high_value:
        raise ServiceError(
            "high_value_confirmation_required",
            f"Order total {total} is above {HIGH_VALUE_LIMIT}. Confirm the order to continue.",
            409,
            {"total_amount": float(total), "limit": HIGH_VALUE_LIMIT},
        )
