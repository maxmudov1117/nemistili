# =============================================================================
# Sprachwerk — Developer & SRE Makefile
# =============================================================================
SHELL := /bin/bash
COMPOSE := docker compose
CORE_API_DIR := services/core-api
AI_GATEWAY_DIR := services/ai-gateway
VOICE_GATEWAY_DIR := services/voice-gateway
WEB_DIR := apps/web

.PHONY: help up up-build down restart logs ps migrate seed \
        test-backend test-ai test-voice test-web test-all \
        ai-regress load-test soak-test chaos-test lint security-scan

help: ## Show available targets
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | sort | \
		awk 'BEGIN {FS = ":.*?## "}; {printf "\033[36m%-18s\033[0m %s\n", $$1, $$2}'

# --- Local Stack Lifecycle ---------------------------------------------------
up: ## Start all services in detached mode
	@test -f .env || (cp .env.example .env && echo "Created .env from .env.example")
	$(COMPOSE) up -d

up-build: ## Build images and start all services
	@test -f .env || (cp .env.example .env && echo "Created .env from .env.example")
	$(COMPOSE) up -d --build

down: ## Stop and remove containers (preserves volumes)
	$(COMPOSE) down

down-clean: ## Stop containers and remove all volumes
	$(COMPOSE) down -v --remove-orphans

restart: ## Restart all services
	$(COMPOSE) restart

logs: ## Tail logs from all services
	$(COMPOSE) logs -f --tail=100

ps: ## Show running containers and health status
	$(COMPOSE) ps

# --- Database Operations -----------------------------------------------------
migrate: ## Run Alembic database migrations inside core-api
	$(COMPOSE) exec core-api alembic upgrade head

seed: ## Seed Exam Profiles (Goethe/telc B1/B2) and sample tasks
	$(COMPOSE) exec core-api python -m app.db.seed

# --- Test Suites -------------------------------------------------------------
test-backend: ## Run Core API unit & integration tests with >=80% coverage gate
	cd $(CORE_API_DIR) && PYTHONPATH=".:../ai-gateway" pytest --cov=app --cov-report=term-missing --cov-fail-under=80

test-ai: ## Run AI Gateway unit & contract tests
	cd $(AI_GATEWAY_DIR) && PYTHONPATH="." pytest --cov=ai_gateway --cov-report=term-missing

test-voice: ## Run Voice Gateway unit & WebSocket state-machine tests
	cd $(VOICE_GATEWAY_DIR) && PYTHONPATH=".:../ai-gateway" pytest --cov=app --cov-report=term-missing

test-web: ## Run Next.js frontend unit & typecheck tests
	cd $(WEB_DIR) && npm run typecheck && npm test -- --watchAll=false

test-all: test-backend test-ai test-voice test-web ## Run all service test suites

# --- AI Quality, Load & Chaos Engineering ------------------------------------
ai-regress: ## Run AI Gold Set regression gate (rubric accuracy + evidence validation)
	cd $(AI_GATEWAY_DIR) && PYTHONPATH="." pytest tests/ -k "gold_set or regression" -v

load-test: ## Run k6 load test (2x peak: 600 WS voice sessions + 600 RPS Core API)
	k6 run \
		-e API_BASE_URL=$${API_BASE_URL:-http://localhost:8000} \
		-e VOICE_WS_URL=$${VOICE_WS_URL:-ws://localhost:8001} \
		-e TEST_PROFILE=peak2x \
		infra/load-tests/k6-voice-load.js

soak-test: ## Run k6 30-minute soak test at peak load (300 WS + 300 RPS)
	k6 run \
		-e API_BASE_URL=$${API_BASE_URL:-http://localhost:8000} \
		-e VOICE_WS_URL=$${VOICE_WS_URL:-ws://localhost:8001} \
		-e TEST_PROFILE=soak \
		infra/load-tests/k6-voice-load.js

chaos-test: ## Run AI provider outage & latency failover chaos test
	bash infra/load-tests/chaos-failover.sh

# --- Lint & Security ---------------------------------------------------------
lint: ## Run linters across Python, Web, and Terraform
	ruff check $(CORE_API_DIR) $(AI_GATEWAY_DIR) $(VOICE_GATEWAY_DIR)
	cd $(WEB_DIR) && npm run lint
	terraform -chdir=infra/terraform fmt -check -recursive

security-scan: ## Run local SAST (bandit) and container/FS scan (trivy)
	bandit -r $(CORE_API_DIR)/app $(AI_GATEWAY_DIR) $(VOICE_GATEWAY_DIR)/app -ll
	trivy fs --severity HIGH,CRITICAL --exit-code 1 .
