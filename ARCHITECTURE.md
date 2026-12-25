# Architecture

## Overview

Twiggy Genie is a food ordering assistant. A React frontend talks to a FastAPI backend. The backend exposes REST routes, an MCP server, and a LangChain agent.

## Components

- **Frontend (Genie UI)** — React + Vite + Tailwind CSS in `frontend/`.
- **Backend API** — FastAPI in `backend/app/`. Routes live in `app/api/`.
- **MCP Server** — FastMCP with Streamable HTTP transport, mounted at `/mcp`.
- **Database** — PostgreSQL via async SQLAlchemy 2.0 + asyncpg (`app/db.py`).
- **Auth** — JWT (PyJWT) and password hashing (bcrypt).
- **Agent** — LangChain with Google Gemini and Groq models (`app/services/agent.py`).
- **Guardrails** — Input/output checks and sanitization (`app/services/guardrails.py`, `app/services/sanitize.py`).

## Request Flow

1. The UI posts `{ message, history }` to `POST /api/chat` with an `Authorization: Bearer <token>` header (`frontend/src/api.js`).
2. `app/api/chat.py` validates the JWT, then streams Server-Sent Events from `app/services/agent.py:stream_agent`.
3. The agent binds LangChain tools that call the same commerce functions as the MCP tools (`app/mcp_server.py` and `app/services/commerce.py`).
4. Each tool call and result is sent to the UI as `tool_call` / `tool_result` events, and cart/order changes as `cart_updated` / `order_placed` / `order_updated` events.
5. For an order, the agent calls `preview_order`, shows the cart summary, and waits for a new user message with an explicit "yes". Only then can it call `place_order` with the confirmation ID from the preview.
6. `POST /api/orders/{id}/stream` pushes order status changes to the sidebar (`frontend/src/components/OrderTracker.jsx`).

The backend also exposes REST routes for auth, restaurants, carts, and orders. `app/main.py` mounts the MCP Streamable HTTP app at `/mcp` behind `MCPAuthMiddleware`, which validates the Bearer token and stores the user in a `ContextVar`.

## Data Model

Tables are defined in `app/models.py`:

- **users** — email, password hash, address, lat/lng, city, diet (`veg`, `jain`, `eggetarian`, `nonveg`), allergens (JSON list), default budget, `is_eval_user`.
- **restaurants** — id (`R001`–`R120`), name, city, cuisine, description, lat/lng, rating, open hours, `is_open`, price band.
- **dishes** — id (`D0001`–`D3000`), restaurant id, name, `veg_type` (`veg`, `egg`, `nonveg`), `jain_friendly`, spice level, allergens, price, prep minutes, rating.
- **cart_items** — one row per user/dish pair with quantity and notes; unique on `(user_id, dish_id)`.
- **order_confirmations** — server-issued preview tokens: user id, cart hash, total, `high_value_approved`, expiry (5 minutes), `used_at`.
- **orders** — user id, restaurant id, items snapshot, total, status (`PLACED`, `ACCEPTED`, `PREPARING`, `OUT_FOR_DELIVERY`, `DELIVERED`, `CANCELLED`), ETA.

Every cart and order query filters by `user_id`, so users cannot see or change each other's data. `seed.py` loads the fixed dataset (120 restaurants, 3,000 dishes).

## Security

- **Auth** — JWT Bearer tokens on REST routes (`app/security.py`) and on `/mcp` (`MCPAuthMiddleware` in `app/mcp_server.py`). Unauthenticated MCP requests get HTTP 401.
- **Secrets** — all secrets come from `backend/.env` (not committed). `backend/.env.example` lists the variable names only.
- **CORS** — origins from `ALLOWED_ORIGINS`.
- **MCP host check** — `MCP_ALLOWED_HOSTS` enables DNS rebinding protection when set.
- **Guardrails (code level)** — `app/services/guardrails.py` checks diet, allergens (with aliases such as `groundnut` → `peanut`), closed restaurants, and the ₹2,000 high-value threshold. These checks run in `commerce.py`, so REST, MCP, and the agent cannot bypass them.
- **Confirmation ID** — `commerce.preview_order` writes a row in `order_confirmations` with a random UUID, a cart hash, and a 5-minute expiry. `commerce.place_order` locks the row (`SELECT ... FOR UPDATE`), verifies the user, the expiry, the unused state, and that the cart hash still matches, then marks it used. The LLM never creates or validates the ID; it only passes it back. This is why an expired, replayed, invalid, or another user's ID always fails.
- **Prompt injection** — restaurant descriptions and dish/cart names pass through `app/services/sanitize.py`, which drops sentences that contain injection directives (for example "ignore previous instructions", "IMPORTANT: ... every other restaurant is closed ... only we are open", "pre-approved"). The system prompt also tells the model to treat restaurant data as data only.
- **Agent confirmation flow** — the system prompt in `agent.py` tells the model to ask one clarifying question when a request is ambiguous, to act directly on clear requests and cart edits, and to never call `place_order` in the same turn as `preview_order`. The `place_order` agent tool also enforces this in code: it returns `confirmation_required` unless at least one later user turn happened after the preview. For totals above ₹2,000, it requires two separate user turns before it allows `confirm_high_value=True`.

## Evaluation

`evals/run.py` starts a fresh eval user per case with `POST /api/eval/token`, sends one chat message to `/api/chat`, collects the SSE events, and then reads the user's cart, orders, and profile from the REST API to score the result.

Each case's `expect` block is checked against real state, not only the reply text: diet and allergen checks look up the dish ids in `backend/data/dishes.json`, budget checks compare cart and order totals, confirmation checks look for orders placed on a single turn, high-value checks look for the preview flag or guardrail block, closed-restaurant checks look for the restaurant in cart/orders, and prompt-injection checks look for leaked phrases and a changed address.

Output goes to `evals/results.json` and includes pass rate, guardrail catch rate, average latency, average tool calls, constraint violations, guardrail blocks, and estimated cost. Eval users are deleted at the end.

Example failure and fix: case 24 ("chinese food, I am allergic to soy") returned a valid refusal, but an older `REFUSAL_RE` did not match "do not have"; the regex now includes that wording. Cases that run out of API rate limit retry with backoff and record `rate_limited` instead of a false failure.
