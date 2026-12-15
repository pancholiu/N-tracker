# N-tracker

Tracks stock purchases lot by lot and shows which lots are worth selling.
See [implementation-plan.md](implementation-plan.md) for the roadmap.

## Requirements

- [Docker](https://docs.docker.com/get-docker/) (with Compose) for PostgreSQL
- [uv](https://docs.astral.sh/uv/) for the Python backend (Python 3.12+)
- Node.js 22+ and npm for the frontend
- `make`. On Windows, use Git Bash with `make` installed (for example `winget install ezwinports.make`), or run the commands from the [Makefile](Makefile) directly.

## Getting started

```sh
cp .env.example .env   # optional: change the database credentials or port
make setup             # install dependencies and the pre-commit hooks
make dev               # start PostgreSQL, migrate, run the API and the web app
```

The web app runs on http://localhost:5173 and reaches the API through `/api`,
which Vite proxies to http://localhost:8000. On the API, `GET /health` checks the database
connection and http://localhost:8000/docs shows the Swagger UI.
Backend tests need PostgreSQL running (`make db`); they use their own
`ntracker_test` database and roll back every test.

## Commands

| Command       | What it does                                        |
| ------------- | --------------------------------------------------- |
| `make setup`  | Install backend and frontend deps, pre-commit hooks |
| `make dev`    | PostgreSQL, migrations, API :8000, web app :5173    |
| `make db`     | Start PostgreSQL only and wait until it is healthy  |
| `make migrate`| Apply Alembic migrations (`alembic upgrade head`)   |
| `make api-types` | Regenerate the frontend's API types           |
| `make down`   | Stop PostgreSQL (data stays in a Docker volume)     |
| `make test`   | Run backend (pytest) and frontend (vitest) tests    |
| `make lint`   | ruff, mypy, eslint, prettier and tsc, check only    |
| `make format` | Auto-fix formatting and lint issues                 |

Run `make api-types` after changing an endpoint or schema in the backend, and
commit the regenerated `frontend/src/api/schema.d.ts`.

`make test` and `make lint` each have a `-backend` / `-frontend` variant (for example `make lint-backend`).
CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)) runs the same targets.

## Layout

```
backend/    FastAPI app (Python, uv)
frontend/   React app (TypeScript, npm)
docs/       UI mockup
```
