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

> Placeholder: describe the chat request flow from UI to agent to commerce tools.

## Data Model

> Placeholder: list tables and relationships.

## Security

> Placeholder: describe auth, CORS, secrets, and guardrails.

## Evaluation

> Placeholder: describe how `evals/run.py` calls the API and scores responses.
