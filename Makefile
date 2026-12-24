.PHONY: setup dev dev-full stop logs test test-integration lint migrate reset-dev security-scan

COMPOSE := docker compose -f compose.yaml -f compose.dev.yaml

setup:
	@if [ ! -f .env ]; then cp .env.example .env; fi
	cd services/prediction && uv sync

dev:
	$(COMPOSE) up -d postgres redis nats prediction

dev-full:
	$(COMPOSE) up --build

stop:
	$(COMPOSE) down

logs:
	$(COMPOSE) logs -f

test:
	cd services/backend && go test ./...
	cd services/prediction && uv run pytest -q

test-integration:
	cd services/backend && go test -tags=integration ./...

lint:
	cd services/backend && go vet ./...
	cd services/prediction && uv run pytest -q

migrate:
	cd services/backend && go run ./cmd/migrate

reset-dev:
	@if [ "$(LOBA_ENV)" = "production" ]; then echo "Refusing reset-dev in production"; exit 1; fi
	$(COMPOSE) down -v

security-scan:
	@echo "Run trivy/gitleaks in CI or local security environment"
