.PHONY: help setup dev db migrate down test test-backend test-frontend lint lint-backend lint-frontend format

UV_BACKEND := uv run --directory backend
NPM_FRONTEND := npm --prefix frontend

help: ## List the available commands
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  %-15s %s\n", $$1, $$2}'

setup: ## Install dependencies and the git pre-commit hooks
	uv sync --directory backend
	$(NPM_FRONTEND) ci
	$(UV_BACKEND) pre-commit install

dev: db migrate ## Start PostgreSQL, apply migrations and run the API on :8000 (web app joins in 0.3)
	$(UV_BACKEND) uvicorn app.main:app --reload

db: ## Start PostgreSQL and wait until it is healthy
	docker compose up -d --wait db

migrate: ## Apply Alembic migrations to the main database
	$(UV_BACKEND) alembic upgrade head

down: ## Stop PostgreSQL (data is kept in a volume)
	docker compose down

test: test-backend test-frontend ## Run every test

test-backend:
	$(UV_BACKEND) pytest

test-frontend:
	$(NPM_FRONTEND) test

lint: lint-backend lint-frontend ## Run every linter and type checker

lint-backend:
	$(UV_BACKEND) ruff check .
	$(UV_BACKEND) ruff format --check .
	$(UV_BACKEND) mypy

lint-frontend:
	$(NPM_FRONTEND) run lint

format: ## Auto-fix formatting and lint issues where possible
	$(UV_BACKEND) ruff format .
	$(UV_BACKEND) ruff check --fix .
	$(NPM_FRONTEND) run format
