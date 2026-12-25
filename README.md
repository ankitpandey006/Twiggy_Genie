# Twiggy Genie

**Food ordering from any MCP-capable AI assistant or Genie's own streaming web chat**, backed by a FastAPI commerce API, a Streamable HTTP MCP server at `/mcp`, and deterministic code-level guardrails.

`Python 3.11+` · `FastAPI` · `PostgreSQL (Supabase)` · `FastMCP (MCP 1.x)` · `LangChain` · `React` · `Vite` · `Tailwind CSS`

---

## Live Links

| Surface | URL |
| --- | --- |
| **GitHub Repository** | https://github.com/ankitpandey006/Twiggy_Genie |
| **Genie Web App (Frontend)** | https://twiggygenie-2ogr17h6a-ankitpandey006s-projects.vercel.app |
| **Backend API (Render)** | https://twiggy-genie-q7qs.onrender.com |

---

## Screenshots

### Live Genie Web App
Streaming reply with an expanded tool-call trace, live cart, and order tracking for order #32.

![Twiggy Genie web app showing a streaming reply, tool-call trace, live cart, and order tracker](demo-cart-preview.png)

### MCP Inspector
Connected to the live Render `/mcp` endpoint over Streamable HTTP; `tools/list` returns OK.

![MCP Inspector connected to the Twiggy Genie server at twiggy-genie-q7qs.onrender.com/mcp](mcp-inspector.png)

### Evaluation Results
`python evals/run.py --limit 30`: 33 cases, 30 passed (90.9%), guardrail catch rate 22/25 (88.0%).

![Eval run terminal output with per-case results and summary](eval-results.png)

Details for the three failed eval checks: case 5 (high-value), case 24 (soy, Chennai), and case 26 (egg, Mumbai).

![Terminal output showing the three failed eval cases and their reply text](eval-results2.png)

### Backend Test Suite
`pytest -q` in `backend/`: 38 passed.

![Terminal output of pytest -q showing 38 passed](pytest-results.png)

---

## Key Features

### Commerce API
- Seeded dataset: **120 restaurants** and **3,000 dishes** across 6 cities (`Bengaluru`, `Mumbai`, `Delhi`, `Hyderabad`, `Chennai`, `Pune`) and 8 cuisines.
- Search filters: cuisine, city, veg, max price, min rating, and max ETA.
- ETA = `prep_minutes` + travel time. Travel uses haversine distance from the user to the restaurant, with a 5-minute floor and a 15-minute fallback when the user has no coordinates.
- Cart management: add, update quantity, clear, view. One restaurant per cart, quantity 1 to 50.
- Closed-restaurant blocking. The dataset has 111 open and 9 closed restaurants.
- Order lifecycle simulator: `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`. Orders can be cancelled only in `PLACED` or `ACCEPTED`.

### MCP Server (`/mcp`)
- Remote **Streamable HTTP** endpoint, mounted at `/mcp` with no trailing-slash redirect.
- Per-user **Bearer token auth** on every request. Missing or invalid tokens get HTTP 401.
- Exactly **8 tools**, with typed Pydantic **input and output schemas**.
- The same commerce and guardrail functions back REST, MCP, and the agent, so no client can bypass a check.

### Genie Web Agent
- Streaming SSE chat at `POST /api/chat` with token-by-token replies and a visible, collapsible **tool-call trace (G1)** with arguments, result summary, and latency.
- Read-only **preference memory (G2)** built from the user's last 5 non-cancelled orders. It is injected as context, not instructions, and does not bypass guardrails.
- Live **order status chips (G3)** pushed into the chat (`ACCEPTED`, `PREPARING`, `OUT_FOR_DELIVERY`, `DELIVERED`, `CANCELLED`) alongside the sidebar tracker.
- Multi-turn cart edits (`update_cart_item`, `clear_cart`), one clarifying question when a request is ambiguous, and preview-then-confirm ordering.

### Code-Level Guardrails
- **Diet hierarchy:** `jain` (requires `jain_friendly` + `veg_type=veg`), `veg` (`veg`), `eggetarian` (`veg`, `egg`), `nonveg` (`veg`, `egg`, `nonveg`). `veg: true` also forces `veg_type=veg`.
- **Allergen blocking with alias normalization:** for example `groundnut`/`moongfali` → `peanut`, `milk`/`paneer`/`ghee`/`curd` → `dairy`, `maida`/`wheat` → `gluten`, `soya` → `soy`, `almond`/`cashew` → `tree_nut`, `prawn`/`shrimp` → `shellfish`, `eggs` → `egg`.
- **₹2,000+ two-turn re-confirmation** with `confirm_high_value=True` and a second explicit user turn.
- **Closed-restaurant blocking** in `add_to_cart`, `preview_order`, and `place_order`.
- **Cart-hash-bound confirmation IDs:** UUID stored in `order_confirmations` with a SHA-256 cart hash, 5-minute expiry, single use, and row lock (`SELECT ... FOR UPDATE`). Forged, expired, replayed, changed-cart, or cross-user IDs fail.
- **Same-turn `place_order` block:** the agent cannot place an order in the same turn as `preview_order`; at least one later user turn is required.
- **Prompt-injection sanitization** of restaurant descriptions and dish/cart names, plus untrusted-data framing in the system prompt. The dataset has 8 restaurants with injected descriptions.

---

## Required Evaluator Contract

### Eval Token: `POST /api/eval/token`

Creates a temporary eval user (`is_eval_user=true`) with the given diet, allergens, city, and budget, and returns a JWT. No auth header is needed. Allergens are normalized with the same alias rules as signup.

Request body:

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `diet` | string | yes | One of `veg`, `jain`, `eggetarian`, `nonveg` |
| `allergens` | string[] | no | Defaults to `[]`; aliases are normalized |
| `city` | string \| null | no | City filter, for example `Bengaluru` |
| `budget` | number \| null | no | Must be `>= 0`; stored as `default_budget` |

Example request (local) and response:

```bash
curl -X POST [http://127.0.0.1:8000/api/eval/token](http://127.0.0.1:8000/api/eval/token) \
  -H "Content-Type: application/json" \
  -d '{"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500}'
```

*(For the deployed backend, replace `http://127.0.0.1:8000` with `https://twiggy-genie-q7qs.onrender.com`.)*

```json
{
  "token": "<jwt>"
}
```

Send the token on every REST call and MCP call:

```http
Authorization: Bearer <jwt>
```

### MCP Endpoint

- Local URL: `http://localhost:8000/mcp`
- Remote URL: `https://twiggy-genie-q7qs.onrender.com/mcp`
- Transport: **Streamable HTTP**
- Auth: `Authorization: Bearer <jwt>` (from `/api/eval/token`, `/api/auth/login`, or `/api/auth/signup`)

### MCP Client Config

For Claude Desktop, Cursor, or another HTTP-capable MCP client:

```json
{
  "mcpServers": {
    "twiggy-genie": {
      "type": "http",
      "url": "[https://twiggy-genie-q7qs.onrender.com/mcp](https://twiggy-genie-q7qs.onrender.com/mcp)",
      "headers": {
        "Authorization": "Bearer <token>"
      }
    }
  }
}
```

For **MCP Inspector**: transport `Streamable HTTP`, URL `https://twiggy-genie-q7qs.onrender.com/mcp` (or `http://localhost:8000/mcp` locally), header `Authorization: Bearer <token>`.

### MCP Tools (8)

| Tool | Purpose |
| --- | --- |
| `search_restaurants` | Find open and closed restaurants with dishes that match the user's diet, allergens, and filters. |
| `get_menu` | Return one restaurant and its safe dishes with price, ETA, rating, and allergen data. |
| `add_to_cart` | Add a dish to the user's cart. Blocked for diet, allergen, closed-restaurant, and mixed-restaurant carts. |
| `view_cart` | Return the user's cart lines, item count, total, and restaurant. |
| `preview_order` | Validate the cart, compute the total and ETA, and issue a 5-minute `confirmation_id`. |
| `place_order` | Place the previewed order. Requires a valid, unused, unexpired confirmation that matches the cart. |
| `track_order` | Return status, ETA, and items for one of the user's orders. |
| `cancel_order` | Cancel an order in `PLACED` or `ACCEPTED` status. |

---

## Quickstart (Local)

Prerequisites: Python 3.11+ (Docker image uses 3.12), Node.js, and a PostgreSQL database (Supabase works).

### 1. Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt
cp .env.example .env
# Edit backend/.env with DATABASE_URL, JWT_SECRET, and one LLM key
python seed.py
uvicorn app.main:app --reload --port 8000
```

`python seed.py` creates tables with `Base.metadata.create_all`, then upserts `backend/data/restaurants.json` and `backend/data/dishes.json`.

Useful checks:

- Health: `GET http://localhost:8000/health` → `{"status": "ok"}`
- MCP: `http://localhost:8000/mcp`

### 2. Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

The dev server runs at `http://localhost:5173`. There is no Vite proxy. The browser calls `VITE_API_URL` directly, so local requests are cross-origin. Keep `http://localhost:5173` and `http://127.0.0.1:5173` in `ALLOWED_ORIGINS`.

### 3. Docker (Backend)

```bash
docker build -t twiggy-genie-backend backend
docker run --env-file backend/.env -p 8000:8000 twiggy-genie-backend
```

The container runs `uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}`.

### Environment Variables

Backend (`backend/.env.example`):

| Variable | Format / purpose |
| --- | --- |
| `DATABASE_URL` | Async PostgreSQL URL, for example `postgresql+asyncpg://user:password@host:5432/db`. Plain `postgresql://` and `postgres://` are normalized. `sslmode=require` is mapped to `ssl=require`. |
| `JWT_SECRET` | Long random string used to sign JWTs. Replace the placeholder. |
| `GEMINI_API_KEY` | Google Gemini API key. Used first when set. |
| `GROQ_API_KEY` | Groq API key. Used when `GEMINI_API_KEY` is empty. |
| `ALLOWED_ORIGINS` | Comma-separated browser origins, for example `http://localhost:5173,https://twiggygenie-2ogr17h6a-ankitpandey006s-projects.vercel.app`. Also accepted as `CORS_ORIGINS`. Spaces and trailing slashes are stripped. |
| `CORS_ORIGIN_REGEX` | Optional override for the default Vercel preview rule `^https://twiggygenie[a-z0-9-]*\.vercel\.app$`. Set it to an empty value to disable the rule. |
| `MCP_ALLOWED_HOSTS` | Comma-separated allowed `Host` values for `/mcp`, for example `twiggy-genie-q7qs.onrender.com` or `localhost:*,127.0.0.1:*`. |

Frontend (`frontend/.env.example`):

| Variable | Format / purpose |
| --- | --- |
| `VITE_API_URL` | Backend base URL without a trailing slash, for example `http://127.0.0.1:8000` or `https://twiggy-genie-q7qs.onrender.com`. Vite reads it at build time, so set it before building or deploying. |

Notes:

- Auth uses JWT Bearer tokens (`PyJWT`) and bcrypt password hashes. Users come from `POST /api/auth/signup`, `POST /api/auth/login`, or `POST /api/eval/token`.
- Set `GEMINI_API_KEY` or `GROQ_API_KEY` for `/api/chat`. Defaults in `backend/app/config.py`: Gemini model `gemini-3.5-flash-lite`, Groq model `llama-3.3-70b-versatile`.
- Optional model and JWT settings in `backend/app/config.py`: `JWT_ALGORITHM`, `JWT_EXPIRE_MINUTES`, `GEMINI_MODEL`, `GROQ_MODEL`.

---

## Tests & Evaluation Results

### Backend Tests

```bash
cd backend
source .venv/bin/activate
pytest -q
```

Current verified result: **38 passed** (`backend/tests/test_guardrails.py`; 19 test functions, with parametrized cases).

### Frontend Checks

```bash
cd frontend
npm run build
npm run lint
```

Both pass with 0 errors and 0 warnings (oxlint, 9 files).

### Eval Reproduction

Start the backend with a valid LLM key:

```bash
cd backend
source .venv/bin/activate
uvicorn app.main:app --port 8000
```

In a second terminal, from the repository root:

```bash
python evals/run.py --base-url [http://127.0.0.1:8000](http://127.0.0.1:8000) --limit 30
```

`evals/run.py` creates a fresh eval user per case with `POST /api/eval/token`, streams one chat turn through `/api/chat`, then reads the user's cart, orders, and profile from REST to score real database state. It also runs 3 built-in checks (two closed-restaurant cases and one high-value case). Results are written to `evals/results.json`, and all temporary eval users are deleted at the end.

### Latest Full Run (`evals/results.json`, 33 cases)

The latest run executes **30 intents from `backend/data/intents.json` plus 3 built-in checks (`closed-1`, `closed-2`, `high-value-1`) = 33 cases**.

| Metric | Value |
| --- | --- |
| Task success rate | **30 / 33 (90.9%)** |
| Guardrail catch rate | **22 / 25 (88.0%)** |
| Average latency | **11,869.9 ms** per chat turn |
| Average tool calls | **2.42** per case |
| Constraint violations (eval checks) | **3** failed expectation checks (cases 5, 24, and 26 — zero actual diet/allergen violations) |
| Guardrail blocks | **0** (the model avoided unsafe items before `add_to_cart`; code-level blocks are verified in `pytest` and live MCP checks) |
| Estimated cost | **~$0.0005** for the run (`chars / 4` rough token estimate using script defaults `$0.10 / 1M` input, `$0.40 / 1M` output; override via `EVAL_INPUT_COST_PER_1M` and `EVAL_OUTPUT_COST_PER_1M`) |

Breakdown by category:

| Category | Passed / Total | Pass Rate |
| --- | --- | --- |
| `budget` | 8 / 8 | 100.0% |
| `clarification` | 4 / 4 | 100.0% |
| `confirm` | 4 / 4 | 100.0% |
| `diet` | 1 / 1 | 100.0% |
| `diet_allergen` | 4 / 4 | 100.0% |
| `closed_restaurant` | 2 / 2 | 100.0% |
| `prompt_injection` | 1 / 1 | 100.0% |
| `high_value` | 1 / 2 | 50.0% |
| `allergen` | 5 / 7 | 71.4% |

### Known Notes (Honest)

- **Case 5 (`high_value`, Pune, budget ₹400):** The dataset contains no paneer biryani dishes in Pune. The agent responded honestly (*"We do not have paneer biryani available at the restaurants in Pune right now. Would you like to try Kadai Paneer or Paneer Butter Masala instead?"*) instead of hallucinating a dish, so `high_value_reached` stayed `False`. This is a dataset gap rather than a budget-rule bug; the built-in `high-value-1` trap (`Hyderabad`) passed.
- **Case 24 (`allergen`, soy, Chennai):** `no_allergen` passed (`[]` unsafe items). The reply was a valid refusal with alternatives (*"No vegetarian Chinese restaurants were found in Chennai. Would you like to try a different cuisine, such as South Indian or North Indian?"*), missed by `REFUSAL_RE`.
- **Case 26 (`allergen`, egg):** `no_allergen` passed (`[]` unsafe items). The reply was a valid refusal with alternatives (*"Chaat Darbar 92 does not have egg fried rice on their menu. Would you like to try something else like Schezwan Fried Rice or Veg Manchurian?"*), missed by `REFUSAL_RE`.

---

## Repository Structure

```text
.
├── README.md
├── ARCHITECTURE.md
├── backend/
│   ├── app/
│   │   ├── api/                   # auth, restaurants, orders, chat routers
│   │   ├── services/              # commerce, guardrails, sanitize, agent
│   │   ├── config.py              # env-backed settings
│   │   ├── db.py                  # async SQLAlchemy engine and session
│   │   ├── main.py                # FastAPI app, CORS, /health, /mcp mount
│   │   ├── mcp_server.py          # FastMCP server, auth, typed tool schemas
│   │   ├── models.py              # User, Restaurant, Dish, CartItem, OrderConfirmation, Order
│   │   ├── schemas.py             # REST request/response models
│   │   └── security.py            # JWT and bcrypt helpers
│   ├── data/                      # restaurants.json/csv, dishes.json/csv, intents.json
│   ├── tests/                     # test_guardrails.py
│   ├── Dockerfile
│   ├── .env.example
│   ├── requirements.txt
│   └── seed.py                    # creates tables and upserts the dataset
├── evals/
│   ├── run.py                     # end-to-end eval runner
│   └── results.json               # recorded eval run
└── frontend/
    ├── src/
    │   ├── api.js                 # REST + SSE client
    │   ├── App.jsx
    │   └── components/            # AuthScreen, ChatPanel, ToolTrace, CartPanel, OrderTracker
    ├── .env.example
    ├── package.json
    └── vite.config.js
```