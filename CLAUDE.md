# N-tracker

App that tracks stock purchases lot by lot and shows which lots are worth selling (green / amber / red against a minimum margin).

## Where things are

- **What to build and in which order:** [implementation-plan.md](implementation-plan.md). Work one stage at a time; one stage = one PR. Read the stage's section, and its "Rules for every stage", before starting.
- **What the UI looks like:** [docs/trading_lots_app_mockup_english.html](docs/trading_lots_app_mockup_english.html). A reference, not a pixel-perfect spec. Where it and the plan disagree, the plan wins.

## Rules that always apply

- **Calculations live only in the backend** (`domain/` module). The frontend displays and formats; it never computes status, gains or averages. One exception: the Sell dialog's live preview of the realized gain (`frontend/src/salePreview.ts`), which is display-only.
- **Decimals:** `NUMERIC` in PostgreSQL, strings in the API. Never convert money or quantities to JavaScript numbers. One exception: the price chart (`frontend/src/components/PriceChart.tsx`) converts prices to numbers to position points and lines, never for the text it shows.
- **UI language:** English, US number formatting.
- **Stage size:** 200–400 hand-written lines, tests included. Don't pull work forward from later stages; note it in the PR's "out of scope" instead.

## Commands

- `make setup`: install backend (uv) and frontend (npm) deps and the pre-commit hooks.
- `make dev`: start PostgreSQL in Docker, apply migrations, run the API with reload on :8000 and the Vite app on :5173, which proxies `/api` to the API. Both listen on `0.0.0.0`, so a phone on the same wifi can open the app (`make down` stops the database). `make db` starts only PostgreSQL; `make migrate` runs `alembic upgrade head`.
- Backend tests need PostgreSQL up; they create and migrate a separate `<POSTGRES_DB>_test` database.
- `make api-types`: regenerate `frontend/src/api/schema.d.ts` from FastAPI's OpenAPI schema. Run it after any API change and commit the result; never edit that file by hand.
- `make test`: pytest + vitest. `make test-backend` / `make test-frontend` run one side.
- `make lint`: ruff, ruff format check, mypy (strict), eslint, prettier check, tsc. Also has `-backend` / `-frontend` variants.
- `make format`: auto-fix formatting and lint issues.
- No `make` on Windows: run the Makefile's recipes directly, e.g. `uv run --directory backend pytest`, `npm --prefix frontend run lint`.
