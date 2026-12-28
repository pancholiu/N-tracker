# Architecture

N-tracker is a **modular monolith with a separate single-page frontend**. It runs as one FastAPI process backed by one PostgreSQL database. A React app talks to that process over a typed HTTP API.

This document describes the current structure and the rules that hold it together. For *what* gets built and *when*, see [implementation-plan.md](../implementation-plan.md).

> **Status:** Phases 0 (foundation) and 1 (stocks and purchases) are complete, and so is phase 2 (prices and status colors): the `domain/` rules, the API that serves their results, and the screens that show them. Phase 3 (sales) is complete too, and so is phase 4 (price chart, mobile layout and local network access). Anything marked *(planned, stage X.Y)* doesn't exist yet. It is described here because it shapes decisions you make today.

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
│   domain/   pure business rules: status, gains, summaries        │
│   models.py SQLAlchemy 2.0 ORM, on db.Base                       │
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
| Frontend | React 19, TypeScript, Vite, React Router, TanStack Query, openapi-fetch, Recharts |
| Tooling | ruff, mypy (strict), pytest · eslint, prettier, tsc, vitest · pre-commit · GitHub Actions |

## Architectural rules

These rules apply to every stage. Most of the structure below exists to enforce them.

1. **Calculations live only in the backend.** Lot status (green / amber / red), gains, averages and summaries are computed in the backend's `domain/` module. The frontend displays and formats values; it never derives them. The "is this lot worth selling?" rule therefore exists in exactly one place. The one exception is the Sell dialog's live preview of the realized gain, in [salePreview.ts](../frontend/src/salePreview.ts): it mirrors `sale_gain` with exact `BigInt` math, is only displayed, and is never sent. If `sale_gain` changes, change it too.
2. **Decimals never become floating-point numbers.** Money and quantities follow one path end to end:
   ```
   PostgreSQL NUMERIC → Python Decimal → JSON string "2235.00" → Intl.NumberFormat("2235.00")
   ```
   No step calls `parseFloat`, `Number()` or any other float conversion. The one exception is [PriceChart.tsx](../frontend/src/components/PriceChart.tsx): Recharts can only place numbers, so prices are converted there to position points and lines. The text it shows is still formatted from the API's strings. Columns use a fixed scale (quantity `NUMERIC(20,8)`, price `NUMERIC(20,6)`), so responses carry a predictable number of decimals. Requests must send decimals as strings too: JSON numbers are rejected with a 422 (see `api/decimals.py`).
3. **The API contract is generated, not hand-written.** FastAPI's OpenAPI schema is the source of truth. `make api-types` turns it into `frontend/src/api/schema.d.ts`, and that file is never edited by hand.
4. **Dependencies point inward.** `api/` may use `domain/` and the models, but `domain/` imports neither FastAPI nor SQLAlchemy.

## Backend (`backend/app/`)

| File / module | Responsibility |
|---|---|
| [main.py](../backend/app/main.py) | Creates the `FastAPI` app and registers routers. Holds no logic. |
| [config.py](../backend/app/config.py) | `Settings` (pydantic-settings) reads the repo-root `.env`, the same file `docker-compose.yml` uses. Cached as a singleton via `get_settings()`. `cors_origins` (`CORS_ORIGINS`, comma-separated) is empty by default, and then the API sends no CORS headers. |
| [db.py](../backend/app/db.py) | Engine, `SessionLocal`, the declarative `Base`, and the `get_db()` dependency (one session per request). |
| [models.py](../backend/app/models.py) | ORM models and database enums. `Asset` (symbol, name, exchange, currency; symbol unique per exchange), `Lot` (purchase date, quantity, price), `Sale` (sale date, quantity and price, linked to a lot), `PriceRecord` (one price per asset per day; the newest is the current price) and `AppSettings` (a single row, id 1, holding the margin as a percent). `Currency` and `Exchange` are PostgreSQL enums: adding a value takes a migration. |
| [api/](../backend/app/api/) | One `APIRouter` per resource, each with its own Pydantic request/response schemas: [health.py](../backend/app/api/health.py) (`GET /health`, which also checks the database), [assets.py](../backend/app/api/assets.py) (the list carries each stock's summary), [lots.py](../backend/app/api/lots.py) (the list comes back in display order, with status), [prices.py](../backend/app/api/prices.py) (logging a second price on the same day replaces the first, via `INSERT … ON CONFLICT`), [sales.py](../backend/app/api/sales.py) (recorded under a lot, listed for all stocks or one with `?asset_id=`), [settings.py](../backend/app/api/settings.py) and [portfolio.py](../backend/app/api/portfolio.py) (totals per currency). |
| [api/summaries.py](../backend/app/api/summaries.py) | Loads lots, their sales, current prices (`DISTINCT ON`) and the margin for a batch of assets, runs them through `domain/`, and shapes the summary response. Shared by assets, lots and portfolio. |
| [api/decimals.py](../backend/app/api/decimals.py) | `Quantity`, `Price` and `Margin` request types: string-only, in range, and limited to their column's digits. They are where rule 2 is enforced at the API boundary. `DecimalOut` writes computed figures in plain notation (never `0E-14`). **Percent convention:** `domain/` works in ratios (`0.05`), and the API speaks percents (`"5"`): the margin, every `*_pct` field and the status shares. `to_percent` converts at the boundary. |
| [export_openapi.py](../backend/app/export_openapi.py) | Dumps the OpenAPI schema for frontend type generation. |
| [domain/lots.py](../backend/app/domain/lots.py) | Pure functions over plain `Decimal` values: lot status (green / amber / red), unrealized gain and %, lot ordering, and the per-stock summary (invested, average price, current value, green count, each status's share of units left). No I/O, so it can be tested with plain tables of cases. Margins and percentages are ratios (`0.05` = 5%), and results are never rounded: display formatting rounds. With no price logged, status and unrealized figures are `None`. Lots with no units left are left out of the order, counts and shares. The stock's realized gain is the exception: it includes fully sold lots and needs no price. |
| [domain/sales.py](../backend/app/domain/sales.py) | Units left in a lot (computed from its sales, never stored) and the realized gain of a sale or of a whole lot. |
| [domain/portfolio.py](../backend/app/domain/portfolio.py) | Per-currency totals from per-stock summaries. Currencies are never mixed. A stock with no price counts toward invested, but not toward the current value, or the unrealized gain and its % base (`priced_invested`). Realized gain counts every stock. |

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
- A model and its migration ship in the same stage. Migrations are hand-written, use short sequential ids (`0001`, `0002`, …) and spell out constraint names matching the naming convention.
- [migrations/env.py](../backend/migrations/env.py) imports `app.models`, so `alembic check` can compare the models against the database.
- **Cascading deletes live in PostgreSQL**, not in ORM relationships: foreign keys use `ON DELETE CASCADE`, and routers simply delete the parent row. Deleting an asset removes its lots, prices and sales, and deleting a lot removes its sales, even from raw SQL.
- Integrity rules are also database constraints: `CHECK (quantity > 0)`, `CHECK (price > 0)` and `UNIQUE (symbol, exchange)`. The API validates first for clear 422 errors, and a unique violation becomes a 409.
- **Overselling is prevented with a row lock**, since a `CHECK` can't add up other rows. `POST /lots/{id}/sales` takes `SELECT … FOR UPDATE` on the lot before reading its sales, so sales of the same lot run one at a time. Selling more than what's left is a 409; a sale dated before the purchase is a 422.

## Frontend (`frontend/src/`)

| Path | Responsibility |
|---|---|
| [main.tsx](../frontend/src/main.tsx) | Mounts the app inside `QueryClientProvider` and `BrowserRouter`. |
| [App.tsx](../frontend/src/App.tsx) | Route table: Portfolio (`/`), Stock detail (`/stocks/:stockId`), Sales, Settings, and a 404 page, all inside `Layout`. |
| [components/](../frontend/src/components/) | Shared UI. `FormDialog` is the base of every modal (native `<dialog>`, form, error, buttons); `ConfirmDeleteDialog` builds on it and lists what else a delete removes. `Status.tsx` holds the status pill, the color legend and the gain/loss text color; `StockCard` is a portfolio card with its color bar; `PriceChart` draws the price history against each purchase price, using [spreadLabels.ts](../frontend/src/spreadLabels.ts) to keep close labels apart; `LotsTable` shows a stock's lots, and on narrow screens (see [useNarrowScreen.ts](../frontend/src/useNarrowScreen.ts)) hands them to `LotCards`, whose swipe is plain CSS scroll snapping; `SalesTable` lists sales on both the detail page and the Sales page. |
| [pages/](../frontend/src/pages/) | One component per route. |
| [api/client.ts](../frontend/src/api/client.ts) | `openapi-fetch` client typed against the generated `schema.d.ts`, with base URL `/api`. |
| [api/queries.ts](../frontend/src/api/queries.ts) | TanStack Query hooks for stocks, lots, sales, prices, the portfolio totals and the settings. Every mutation refetches all queries on success: almost any change moves figures on other screens, and only the backend can recompute them. HTTP errors become `Error`s carrying the API's message. |
| [format/](../frontend/src/format/) | Display formatting only. [money.ts](../frontend/src/format/money.ts) formats decimal strings per currency (US formatting; CLP and COP with 0 decimals; plain `$` symbol; typographic minus). [quantity.ts](../frontend/src/format/quantity.ts), [percent.ts](../frontend/src/format/percent.ts) and [date.ts](../frontend/src/format/date.ts) do the same for units, percents and dates. `signOf` reads a decimal string's sign from its text, to pick a color without doing math. |

**Data fetching:** pages call the hooks in `api/queries.ts`, which wrap the typed client in TanStack Query for caching and refetching. The detail page finds its stock in the cached `/assets` list, so there is no `GET /assets/{id}`. If an endpoint changes, the client stops type-checking until the frontend is updated.

**Dev proxy:** [vite.config.ts](../frontend/vite.config.ts) forwards `/api/*` to `http://localhost:8000` and strips the prefix. The browser only sees one origin, so no CORS configuration is needed in development, not even from a phone. Vite and Uvicorn listen on every network interface (`0.0.0.0`) so other devices on the local network can open the app. There is no login, so that network has to be trusted.

## Testing

- **Backend** ([tests/conftest.py](../backend/tests/conftest.py)):
  - A separate `<POSTGRES_DB>_test` database is created if missing and migrated to `head` with the real Alembic migrations, once per test session.
  - Each test runs inside an outer transaction that is rolled back at the end. Session commits become `SAVEPOINT`s, so tests are isolated without recreating tables.
  - `TestClient` overrides `get_db` to use that per-test session.
  - API tests go through `TestClient` (one file per resource, e.g. `test_assets.py`). Database-level guarantees, like the cascade, are also checked with raw SQL, so they don't depend on the ORM.
- **Domain logic** ([tests/test_domain_lots.py](../backend/tests/test_domain_lots.py)): table-driven tests against the worked example from the mockup (ABC), plus edge cases (price exactly at the margin, a fully sold lot, no price logged yet). They need no database.
- **Frontend:** Vitest unit tests next to the code, e.g. [money.test.ts](../frontend/src/format/money.test.ts). [App.test.tsx](../frontend/src/App.test.tsx) runs whole user flows with Testing Library and jsdom, against an in-memory API ([fakeApi.ts](../frontend/src/test/fakeApi.ts)). The fake stores what it receives and serves back seeded figures; it never computes statuses.
- **CI** ([.github/workflows/ci.yml](../.github/workflows/ci.yml)): runs lint and tests on every push. The same checks run locally through pre-commit.

## Why a modular monolith

- **Scale:** a personal, single-user app. Microservices would add network calls, partial failures and deployment overhead with no benefit.
- **Consistency:** cascading deletes and oversell protection need a single transactional database. In one process with one session this is trivial; across services it would require sagas or distributed locks.
- **Clear seams:** `domain/` is isolated from HTTP and persistence, so the core rule can be reviewed and tested on its own. If any part ever needs to be split out, its boundary is already drawn.

## Related documents

- [implementation-plan.md](../implementation-plan.md): phases, stages and the business rules (status table, mockup-derived formulas).
- [trading_lots_app_mockup_english.html](trading_lots_app_mockup_english.html): visual reference for the UI.
- [CLAUDE.md](../CLAUDE.md) and [README.md](../README.md): commands and setup.
