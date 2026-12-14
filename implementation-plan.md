# Implementation plan

The plan has **12 stages in 5 phases**, plus a phase for later work. Each stage becomes one PR: it does one thing, ships its own tests, and leaves something you can try or see working.

Stage numbers restart at 1 in every phase. To refer to a stage from elsewhere, this document uses `phase.stage`: **2.3** means phase 2, stage 3.

## Stack

- **Backend:** FastAPI, SQLAlchemy 2.0, Alembic, PostgreSQL
- **Frontend:** React, Vite, TypeScript

## Assumptions

Some questions are still open, so the plan assumes the following:

- **Access:** local network to start. Login and an internet deployment wait for phase 5.
- **Margin:** one global margin to start (5% by default). A per-stock margin waits for phase 5.
- **Quantities:** decimals allowed.
- **Language:** English UI. Numbers are formatted per currency: CLP and COP with no decimals, the rest with 2.
- **Sales:** the "Sales" page stays in the menu.
- **Adding and deleting records:** part of the MVP for stocks, lots, prices and sales. Editing waits for phase 5.
- **How deletes work:** records are removed for good (hard delete), always after a confirmation dialog. Deleting a record also deletes what depends on it, and the dialog says what that is:
  - Deleting a stock deletes its lots, prices and sales.
  - Deleting a lot deletes its sales.
  - Deleting a sale gives its units back to the lot.

## Rules for every stage

- **Size:** 200–400 lines of hand-written code, not counting lockfiles or generated code.
- **Contents:** every stage ships its own tests. A model's Alembic migration goes in the same stage as the model.
- **Description:** what changes, what's out of scope, and how to test it by hand (commands or clicks).
- **Calculations live only in the backend.** Lot status and gains are computed there. The frontend only displays and formats, so the green rule lives in one place.
- **Decimals:** stored as `NUMERIC` in the database and sent through the API as strings, so values never pass through JavaScript floating-point numbers.

## Phase 0: Project foundation

### Stage 1: Repo layout and tooling

**Purpose:** give every later stage the same tooling, database and automated checks, so reviews can focus on code instead of setup.

- `backend/` and `frontend/` folders.
- `docker-compose.yml` with PostgreSQL.
- `Makefile` with the usual commands: `make dev`, `make test`, `make lint`.
- Pre-commit checks: ruff and mypy for Python, eslint and prettier for the frontend.
- GitHub Actions CI that runs lint and tests.
- README explaining how to start it.
- *How to review:* `docker compose up` starts Postgres, and CI is green.

### Stage 2: Backend skeleton

**Purpose:** have a running API connected to PostgreSQL, with migrations and test setup ready, so feature stages only add models and endpoints.

- FastAPI with settings read from environment variables (pydantic-settings).
- Database connection with SQLAlchemy 2.0.
- Alembic set up, with no tables yet.
- `GET /health` endpoint that also checks the database connection.
- Test setup: pytest against a test database, with each test running inside a transaction that is rolled back at the end.
- *How to review:* `/health` responds, and `/docs` shows Swagger.

### Stage 3: Frontend skeleton

**Purpose:** have a running React app with routing, data fetching and a typed API client, so feature stages only add screens.

- Vite with React and TypeScript.
- React Router with empty routes: Portfolio, Detail, Sales and Settings.
- TanStack Query for fetching and caching data.
- API client with types generated from FastAPI's OpenAPI schema (openapi-typescript).
- Layout with the navigation bar.
- Currency formatting helpers built on `Intl.NumberFormat`, with tests.
- *How to review:* you can move between the empty pages, and the layout adapts to the screen width.

## Phase 1: Stocks and purchases

### Stage 1: Stocks and purchases backend

**Purpose:** store stocks and their purchases (lots), the base data that every later figure is computed from.

- `Asset` model (symbol, name, exchange, currency) and `Lot` model (date, quantity, price), with their migration.
- Currency is a database enum with CAD, CLP, COP, MXN and USD.
- Create, list and delete for `/assets` and `/assets/{id}/lots`.
- Foreign keys with `ON DELETE CASCADE`, so deleting a stock removes its lots.
- Validation: quantity and price greater than zero, and symbol unique per exchange.
- Tests for deleting, including the cascade.
- *Out of scope:* prices, statuses and sales.

### Stage 2: Stocks and purchases frontend

**Purpose:** let the user add and remove stocks and purchases from the UI.

- The portfolio shows cards with only symbol, exchange and currency, plus the "New stock" button.
- The detail page shows the lots table without colors, and the "Buy" form.
- "Delete stock" on the detail page and a delete action on each lot.
- A reusable confirmation dialog that lists what else will be deleted. Later stages reuse it.
- *How to review:* create ABC with its 2 purchases from the example (20 units at $10, 50 units at $30). Delete one lot, then delete the stock.

## Phase 2: Prices and status colors

This is the core of the app.

### Stage 1: Calculation logic, as pure functions

**Purpose:** define, in one isolated and well-tested place, the rule that decides whether a lot is worth selling, along with the figures derived from it.

- A `domain/` module with no FastAPI and no database.
- It computes each lot's status (green, amber or red, based on the margin), unrealized gain or loss, average price, and the per-stock summary.
- Table-driven tests covering the ABC example and edge cases: a price exactly at the margin, a fully sold lot, no price logged yet.
- *Why it's a separate stage:* this is the logic most worth reviewing carefully, without endpoint code around it.

Status rule:

| Status | Condition |
|---|---|
| Green | current price ≥ purchase price × (1 + margin) |
| Amber | purchase price < current price < purchase price × (1 + margin) |
| Red | current price ≤ purchase price |

### Stage 2: Prices, margin and summaries backend

**Purpose:** store current prices and the margin, and serve lots and the portfolio with their status and figures already computed.

- `PriceRecord` model with one price per stock per day: logging another price the same day replaces it.
- `POST /assets/{id}/prices` to log a price, `GET` for the history, and `DELETE /prices/{id}`.
- Deleting the latest price makes the previous one the current price again.
- `Settings` table with the margin (5% by default), plus `GET`/`PUT /settings`.
- Lot and stock responses include status and summary, using stage 2.1.
- `GET /portfolio` returns totals grouped by currency.

### Stage 3: Prices and status colors frontend

**Purpose:** show the user which lots are green. This is the core value of the app.

- "Log price" button.
- Price history list on the detail page, with a delete action on each entry.
- Color pills on lots.
- Portfolio cards with all the figures and the color bar.
- Per-currency totals at the top of the portfolio.
- Settings page with the margin.
- *How to review:* log ABC at $20 and see the Dec 1 lot turn green. Then raise the margin to 150% and watch it turn amber.

## Phase 3: Sales

### Stage 1: Sales backend

**Purpose:** record sales of whole or partial lots and compute realized gain, without ever selling more units than a lot has left.

- `Sale` model linked to a lot, with its migration.
- `POST /lots/{id}/sales`, which checks that the quantity sold doesn't exceed what's left in the lot.
- While it checks, it locks the lot's row (`SELECT … FOR UPDATE`), so two sales at the same time can't oversell.
- What's left in each lot is computed from its sales, not stored.
- Realized gain per stock and per currency.
- `GET /sales` with the full sales history.
- `DELETE /sales/{id}`: the lot gets those units back, since what's left is computed from its sales.
- Sale calculations are added to the `domain/` module.

### Stage 2: Sales frontend

**Purpose:** let the user sell from a specific lot and review or remove past sales.

- "Sell" modal with a preview of the realized gain.
- "15 / 20" column in the lots table.
- Sales list on each stock's detail page.
- "Sales" page.
- Delete action on each sale, in both the detail page and the "Sales" page.
- Realized gain on the portfolio cards.

## Phase 4: Chart and mobile

### Stage 1: Price chart

**Purpose:** show at a glance how the price has moved against each purchase price.

- Price history with Recharts.
- A dashed line for each purchase price, in the color of its status.

### Stage 2: Mobile layout and local network access

**Purpose:** make the app comfortable to use on a phone, and reachable from it.

- Lots shown as cards with a colored edge on narrow screens, and buttons big enough for a finger.
- Uvicorn and Vite listening on `0.0.0.0`, with configurable CORS.
- README instructions for opening the app from your phone.
- *How to review:* open it from your phone on the same wifi.

## Milestones

- **After phase 2:** the MVP of the original idea. You can add and delete purchases and prices and see which lots are green.
- **After phase 3:** the app covers everything in the original scope.
