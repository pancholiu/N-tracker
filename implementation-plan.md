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
- **Language:** English UI. Numbers use US formatting (`$2,235.00`) and are formatted per currency: CLP and COP with no decimals, the rest with 2.
- **Sales:** the "Sales" page stays in the menu.
- **Adding and deleting records:** part of the MVP for stocks, lots, prices and sales. Editing waits for phase 5.
- **How deletes work:** records are removed for good (hard delete), always after a confirmation dialog. Deleting a record also deletes what depends on it, and the dialog says what that is:
  - Deleting a stock deletes its lots, prices and sales.
  - Deleting a lot deletes its sales.
  - Deleting a sale gives its units back to the lot.

## UI reference

The mockup in [docs/trading_lots_app_mockup_english.html](docs/trading_lots_app_mockup_english.html) is the visual reference for every frontend stage. Open it in a browser. It has four numbered sections, and each frontend stage below says which ones it implements:

1. **Portfolio**: per-currency totals, stock cards with the color bar.
2. **Stock detail**: header, price chart, lots table, sales list.
3. **Sell lot**: the modal.
4. **Mobile**: the detail page on a phone.

Treat it as a reference, not a pixel-perfect spec: follow its layout, labels and the information each screen shows. Where the mockup and this plan disagree, this plan wins. The plan adds things the mockup leaves out, such as the price history list and the delete actions.

Some rules are only visible in the mockup's numbers. They are written down in the stages that need them, marked **(mockup)**, so a stage with no screen (like 2.1) doesn't depend on someone reading the image.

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
- Fill in the "Commands" section of `CLAUDE.md` with the real commands.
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
- Layout with the navigation bar, as in the mockup header: "My lots" on the left, then Portfolio, Sales and Settings.
- Currency formatting helpers built on `Intl.NumberFormat`, with tests. **(mockup)** Every currency shows a plain `$` symbol (not `US$` or `CLP$`), and the currency code appears next to it in headers instead. Gains and losses always carry a sign: `+$40.00`, `−$335.00`.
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

*Mockup:* sections 1 and 2, the parts that don't need prices.

- The portfolio shows cards with only symbol, exchange and currency, plus the "New stock" button.
- The detail page shows the lots table without colors, and the "Buy" form.
- "Delete stock" on the detail page and a delete action on each lot. The mockup has neither, so put them somewhere unobtrusive, such as a menu in the detail header.
- A reusable confirmation dialog that lists what else will be deleted. Later stages reuse it.
- *How to review:* create ABC with its 2 purchases from the example (20 units at $10, 50 units at $30). Delete one lot, then delete the stock.

## Phase 2: Prices and status colors

This is the core of the app.

### Stage 1: Calculation logic, as pure functions

**Purpose:** define, in one isolated and well-tested place, the rule that decides whether a lot is worth selling, along with the figures derived from it.

- A `domain/` module with no FastAPI and no database.
- It computes each lot's status (green, amber or red, based on the margin), unrealized gain or loss, average price, and the per-stock summary.
- **(mockup)** Every per-stock figure counts only the units still held, not the ones already sold:
  - Invested = Σ (units left × purchase price). For ABC that is 15 × 10 + 50 × 30 + 30 × 19.50 = $2,235.00.
  - Average price = invested ÷ units left = $23.53.
  - Unrealized gain of a lot = units left × (current price − purchase price). The Dec 1 lot gives 15 × 10 = +$150.00.
  - Unrealized % = unrealized gain ÷ invested. Per currency, ABC's −$335 ÷ $2,235 = −15.0%.
- **(mockup)** Lot order: green first, then amber, then red, and by purchase date within each status. The ABC table reads Dec 1, Dec 5, Dec 2.
- **(mockup)** Per-stock counts: how many lots are green out of those with units left ("1 of 3 green"), and each status's share of the units left. The color bar's segment widths come from those shares: 15, 30 and 50 out of 95.
- Fully sold lots are left out of the order, the counts and the shares.
- Table-driven tests covering the ABC example from the mockup and edge cases: a price exactly at the margin, a fully sold lot, no price logged yet.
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
- Lot and stock responses include status and summary, using stage 2.1: lots already sorted, the green count, the color bar shares, and the date of the current price ("Updated Dec 13").
- `GET /portfolio` returns totals grouped by currency.

### Stage 3: Prices and status colors frontend

**Purpose:** show the user which lots are green. This is the core value of the app.

*Mockup:* sections 1 and 2 complete, except the chart, the "Left" column, sales and realized gain. Also the legend at the bottom.

- "Log price" button.
- Price history list on the detail page, with a delete action on each entry. It's not in the mockup: place it below the lots table.
- Color pills on lots showing the % gain or loss, with the P/L amount next to them.
- Portfolio cards with all the figures, the "1 of 3 green" badge, "Updated Dec 13" and the color bar.
- Per-currency totals at the top of the portfolio: unrealized amount and %.
- "Minimum margin: 5%" above the cards, and "5% margin (global)" in the detail header.
- Color legend (green / amber / red and what each one means) at the bottom of the page.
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

*Mockup:* section 3, plus the "Left" column, the sales list in section 2 and "realized" in section 1.

- "Sell" modal with a preview of the realized gain. Its fields start filled in: quantity = units left, sale price = current price, date = today.
- "15 / 20" column in the lots table.
- Sales list on each stock's detail page.
- "Sales" page.
- Delete action on each sale, in both the detail page and the "Sales" page.
- Realized gain on the portfolio cards.

## Phase 4: Chart and mobile

### Stage 1: Price chart

**Purpose:** show at a glance how the price has moved against each purchase price.

*Mockup:* the chart in section 2.

- Price history with Recharts.
- A dashed line for each purchase price, in the color of its status, labeled with the price on the Y axis.
- The X axis shows only the first and last dates, and the latest price is marked with a dot.

### Stage 2: Mobile layout and local network access

**Purpose:** make the app comfortable to use on a phone, and reachable from it.

*Mockup:* section 4.

- Lots shown as cards with a colored edge on narrow screens, and buttons big enough for a finger. "Log price" spans the full width.
- Swiping a lot card reveals "Sell". Tapping the card also opens the modal, for users who don't know about the swipe.
- Uvicorn and Vite listening on `0.0.0.0`, with configurable CORS.
- README instructions for opening the app from your phone.
- *How to review:* open it from your phone on the same wifi.

## Milestones

- **After phase 2:** the MVP of the original idea. You can add and delete purchases and prices and see which lots are green.
- **After phase 3:** the app covers everything in the original scope.
