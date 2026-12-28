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

## Opening the app from your phone

1. Connect the phone and the computer to the same wifi, and run `make dev`.
2. Find the computer's local IP address: `ipconfig` on Windows (the wifi adapter's
   "IPv4 Address"), `ipconfig getifaddr en0` on macOS, `hostname -I` on Linux. Vite also
   prints it as "Network" when it starts.
3. On the phone, open `http://<that address>:5173`, for example `http://192.168.1.20:5173`.

If it doesn't load, the computer's firewall is probably blocking it. On Windows, allow
Node.js on private networks, and check that the wifi is set as a private network. Some
guest networks also keep devices from reaching each other.

**The app has no login.** While `make dev` runs, anyone on the same network can see and
change your data, so don't run it on a network you don't trust.

The phone needs no CORS setup, since it reaches the API through Vite like the computer does.
To let pages from another origin call the API directly, list them in `CORS_ORIGINS` in
`.env`, separated by commas, and restart the API.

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
