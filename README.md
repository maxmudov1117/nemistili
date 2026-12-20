# Sprachwerk — Nemis tili imtihonlariga AI tayyorgarlik platformasi

Goethe-Zertifikat va telc formati bo'yicha (B1, B2 va boshqalar) nemis tili imtihonlariga AI asosida tayyorgarlik beruvchi platforma (o'zbek va rus tilli o'rganuvchilar uchun).

> **Huquqiy eslatma (TZ 1.4):** Ushbu platforma Goethe-Institut, telc GmbH yoki ÖSD bilan bog'liq emas. Barcha baholar **taxminiy baho bo'lib, rasmiy imtihon natijasi hisoblanmaydi**. Barcha topshiriqlar original kontentdir.

## Arxitektura

- **`services/core-api`** — FastAPI modulli monolit (`identity`, `catalog` / Exam Profile engine, `practice`, `assessment`, `learning_plan`, `billing`, `classroom`, `notifications`, `admin_cms`, `analytics_events`), PostgreSQL 15+, Redis, Celery.
- **`services/ai-gateway`** — Provayderdan mustaqil AI Gateway (Gemini `.env` orqali asosiy provayder + zaxira/mock adapterlar), verbatim STT benchmark, 3× mustaqil rubrika baholash pipeline, dalil (iqtibos + vaqt belgisi) validatsiyasi, Gold Set regressiya, prompt in'ektsiyasidan himoya.
- **`services/voice-gateway`** — Stateless Python FastAPI WebSocket Voice Gateway, streaming STT → Examiner LLM → TTS, `TaskType` holat mashinasi, Redis 30 soniyalik reconnect/resume, admission control va failover.
- **`apps/web`** — Mobil-birinchi Next.js + TypeScript PWA. Shveytsariya tipografiyasi / Bauhaus / Dieter Rams dizayn tizimi, `uz-Latn` / `ru` / `de` i18n, WCAG 2.1 AA.
- **`infra/`** — Docker Compose, Kubernetes, Terraform IaC (data-residency-ready), OpenTelemetry / Prometheus / Grafana / Langfuse, GitHub Actions CI, k6 load/chaos testlar.
- **`tests/`** — Playwright E2E, skriptlangan audio va tarmoq throttle testlari, OpenAPI kontrakt va AI regressiya testlari.

## Tezkor ishga tushirish

```bash
cp .env.example .env
# .env fayliga GEMINI_API_KEY, GOOGLE_CLIENT_ID va TELEGRAM_BOT_TOKEN kiriting
docker compose up --build
```
