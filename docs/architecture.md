# Architecture

N-tracker is a **modular monolith with a separate single-page frontend**. It runs as one FastAPI process backed by one PostgreSQL database. A React app talks to that process over a typed HTTP API.

This document describes the current structure and the rules that hold it together. For *what* gets built and *when*, see [implementation-plan.md](../implementation-plan.md).

> **Status:** Phase 0 (foundation) is complete. Anything marked *(planned, stage X.Y)* doesn't exist yet. It is described here because it shapes decisions you make today.

## Overview

```
┌──────────────────────────── Browser ─────────────────────────────┐
│  React + TypeScript  (Vite dev server, :5173)                    │
│   pages/ ──► TanStack Query ──► api/client.ts (openapi-fetch)    │
│   format/   display-only helpers (currency formatting)            │
└───────────────────────────────┬──────────────────────────────────┘
                                │  /api/*  (proxied by Vite, no CORS)
┌───────────────────────────────▼──────────────────────────────────┐
│  FastAPI  (:8000)                                                │
│   api/      HTTP routers: validation, serialization              │
│   domain/   pure business rules              (planned, 2.1)      │
│   models    SQLAlchemy 2.0 ORM, on db.Base   (planned, 1.1+)     │
│   config.py settings from environment / .env                     │
└───────────────────────────────┬──────────────────────────────────┘
                                │  psycopg
┌───────────────────────────────▼──────────────────────────────────┐
│  PostgreSQL (Docker)  ·  schema versioned with Alembic           │
└──────────────────────────────────────────────────────────────────┘
```

| Layer | Technology |
|---|---|
| Database | PostgreSQL, run with `docker-compose.yml` |
| Migrations | Alembic |
| Backend | Python, FastAPI, SQLAlchemy 2.0, pydantic-settings, managed with uv |
| Frontend | React 19, TypeScript, Vite, React Router, TanStack Query, openapi-fetch |
| Tooling | ruff, mypy (strict), pytest · eslint, prettier, tsc, vitest · pre-commit · GitHub Actions |

## Architectural rules

These rules apply to every stage. Most of the structure below exists to enforce them.

1. **Calculations live only in the backend.** Lot status (green / amber / red), gains, averages and summaries are computed in the backend's `domain/` module. The frontend displays and formats values; it never derives them. The "is this lot worth selling?" rule therefore exists in exactly one place.
2. **Decimals never become floating-point numbers.** Money and quantities follow one path end to end:
   ```
   PostgreSQL NUMERIC → Python Decimal → JSON string "2235.00" → Intl.NumberFormat("2235.00")
   ```
   No step calls `parseFloat`, `Number()` or any other float conversion.
3. **The API contract is generated, not hand-written.** FastAPI's OpenAPI schema is the source of truth. `make api-types` turns it into `frontend/src/api/schema.d.ts`, and that file is never edited by hand.
4. **Dependencies point inward.** `api/` may use `domain/` and the models, but `domain/` imports neither FastAPI nor SQLAlchemy.

## Backend (`backend/app/`)

| File / module | Responsibility |
|---|---|
| [main.py](../backend/app/main.py) | Creates the `FastAPI` app and registers routers. Holds no logic. |
| [config.py](../backend/app/config.py) | `Settings` (pydantic-settings) reads the repo-root `.env`, the same file `docker-compose.yml` uses. Cached as a singleton via `get_settings()`. |
| [db.py](../backend/app/db.py) | Engine, `SessionLocal`, the declarative `Base`, and the `get_db()` dependency (one session per request). |
| [api/](../backend/app/api/) | One `APIRouter` per resource. Currently only [health.py](../backend/app/api/health.py) (`GET /health`, which also checks the database). |
| [export_openapi.py](../backend/app/export_openapi.py) | Dumps the OpenAPI schema for frontend type generation. |
| `domain/` *(planned, 2.1)* | Pure functions: lot status, unrealized and realized gain, average price, per-stock summary, lot ordering. No I/O, so it can be tested with plain tables of cases. |

### Request flow (target design)

```
HTTP request
  → api/ router            parse and validate input (Pydantic)
  → SQLAlchemy session     load rows (from get_db)
  → domain/                compute status, gains and summaries from plain values
  → api/ router            serialize; decimals become strings
HTTP response
```

### Database and migrations

- `Base.metadata` sets a **naming convention** for indexes and constraints. Constraint names are therefore deterministic, and later migrations can alter or drop them by name.
- [migrations/env.py](../backend/migrations/env.py) builds the database URL from `Settings`, not from `alembic.ini`. It also accepts an existing connection, which the test suite uses.
- A model and its migration ship in the same stage.
- Planned data integrity features: foreign keys with `ON DELETE CASCADE` (deleting a stock removes its lots, prices and sales), and row locking with `SELECT … FOR UPDATE` when recording a sale, so concurrent sales can't oversell a lot (stage 3.1).

## Frontend (`frontend/src/`)

| Path | Responsibility |
|---|---|
| [main.tsx](../frontend/src/main.tsx) | Mounts the app inside `QueryClientProvider` and `BrowserRouter`. |
| [App.tsx](../frontend/src/App.tsx) | Route table: Portfolio (`/`), Stock detail (`/stocks/:stockId`), Sales, Settings, and a 404 page, all inside `Layout`. |
| [components/](../frontend/src/components/) | Shared UI, starting with `Layout` (the navigation bar). |
| [pages/](../frontend/src/pages/) | One component per route. |
| [api/client.ts](../frontend/src/api/client.ts) | `openapi-fetch` client typed against the generated `schema.d.ts`, with base URL `/api`. |
| [format/](../frontend/src/format/) | Display formatting only. [money.ts](../frontend/src/format/money.ts) formats decimal strings per currency (US formatting; CLP and COP with 0 decimals; plain `$` symbol; typographic minus). |

**Data fetching:** pages call the typed client through TanStack Query, which handles caching and refetching. If an endpoint changes, the client stops type-checking until the frontend is updated.

**Dev proxy:** [vite.config.ts](../frontend/vite.config.ts) forwards `/api/*` to `http://localhost:8000` and strips the prefix. The browser only sees one origin, so no CORS configuration is needed in development.

## Testing

- **Backend** ([tests/conftest.py](../backend/tests/conftest.py)):
  - A separate `<POSTGRES_DB>_test` database is created if missing and migrated to `head` with the real Alembic migrations, once per test session.
  - Each test runs inside an outer transaction that is rolled back at the end. Session commits become `SAVEPOINT`s, so tests are isolated without recreating tables.
  - `TestClient` overrides `get_db` to use that per-test session.
- **Domain logic** *(planned, 2.1)*: table-driven tests against the worked example from the mockup, plus edge cases (price exactly at the margin, a fully sold lot, no price logged yet).
- **Frontend:** Vitest unit tests next to the code, e.g. [money.test.ts](../frontend/src/format/money.test.ts).
- **CI** ([.github/workflows/ci.yml](../.github/workflows/ci.yml)): runs lint and tests on every push. The same checks run locally through pre-commit.

## Why a modular monolith

- **Scale:** a personal, single-user app. Microservices would add network calls, partial failures and deployment overhead with no benefit.
- **Consistency:** cascading deletes and oversell protection need a single transactional database. In one process with one session this is trivial; across services it would require sagas or distributed locks.
- **Clear seams:** `domain/` is isolated from HTTP and persistence, so the core rule can be reviewed and tested on its own. If any part ever needs to be split out, its boundary is already drawn.

## Related documents

- [implementation-plan.md](../implementation-plan.md): phases, stages and the business rules (status table, mockup-derived formulas).
- [trading_lots_app_mockup_english.html](trading_lots_app_mockup_english.html): visual reference for the UI.
- [CLAUDE.md](../CLAUDE.md) and [README.md](../README.md): commands and setup.
