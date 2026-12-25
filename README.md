# Twiggy Genie

AI food ordering assistant with a FastAPI backend, an MCP server, a LangChain agent, and a React (Vite) frontend.

## Project Structure

```
Twiggy Genie/
├── backend/
│   ├── app/
│   │   ├── api/          # auth, restaurants, orders, chat routers
│   │   ├── services/     # guardrails, commerce, sanitize, agent
│   │   ├── config.py     # settings from .env
│   │   ├── db.py         # async SQLAlchemy setup
│   │   ├── main.py       # FastAPI app, /health, /mcp mount
│   │   └── mcp_server.py # FastMCP tools
│   ├── tests/
│   ├── data/             # dataset files (JSON/CSV)
│   ├── seed.py
│   └── requirements.txt
├── evals/
│   └── run.py
└── frontend/             # React + Vite + Tailwind CSS
```

## Backend Setup

Requires Python 3.11+ and a PostgreSQL database (Supabase or Neon work).

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt
cp .env.example .env
```

If you create the venv from the project root, use `source backend/.venv/bin/activate` instead.

Fill in `backend/.env`:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Async PostgreSQL URL (`postgresql+asyncpg://...`) |
| `JWT_SECRET` | Secret used to sign JWTs |
| `GEMINI_API_KEY` | Google Gemini API key |
| `GROQ_API_KEY` | Groq API key |
| `ALLOWED_ORIGINS` | Comma-separated CORS origins |
| `MCP_ALLOWED_HOSTS` | Comma-separated allowed Host headers for `/mcp` (optional; defaults to localhost only) |

Run the API:

```bash
cd backend
uvicorn app.main:app --reload --port 8000
```

- Health check: `GET http://localhost:8000/health`
- MCP endpoint (Streamable HTTP): `http://localhost:8000/mcp` (no trailing slash needed)
- MCP requires `Authorization: Bearer <token>` on every request.

`requirements.txt` pins `mcp` 1.x because the code uses the `FastMCP` class.
MCP allows only local hosts by default. Set `MCP_ALLOWED_HOSTS` (for example `api.example.com`) before you deploy behind a public domain.

Run tests:

```bash
cd backend
pytest
```

## Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

The dev server runs at `http://localhost:5173`.

## Eval Token (`/api/eval/token`)

`POST /api/eval/token` takes `{ "diet": "veg" | "jain" | "eggetarian" | "nonveg", "allergens": [...], "city": "...", "budget": 500 }`. It creates a temporary eval user (`is_eval_user=true`) and returns `{ "token": "..." }`. Send the token as `Authorization: Bearer <token>` to REST routes and to `/mcp`.

## Eval Results

> Placeholder: add evaluation scores and notes here after running `python evals/run.py`.
