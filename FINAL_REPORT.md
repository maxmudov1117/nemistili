# Sprachwerk — Yakuniy Texnik, Xavfsizlik (P0) va Funksional Hisobot (Final Report)

**Sana:** 2026-12-04  
**Loyiha joylashuvi:** `/Users/furb-x/Desktop/nemis tili`  
**Boshqaruv hujjati:** `AGENTS.md` (12 ta global qoida, 9-bosqichli ish oqimi, 8-bo‘lim dalilli hisobot standarti)  
**Platforma yo‘nalishi:** Nemis tili imtihonlariga (Goethe / telc formati, A1–C1, asosiy fokus B1/B2) AI yordamida mustaqil tayyorlanish platformasi (`uz-Latn`, `ru`, `de`).

> **Xavfsizlik eslatmasi (`AGENTS.md` §2.3):** Ushbu hisobotda hech qanday parol, token, admin kodi, karta raqami yoki shaxsiy email/telefon ma’lumotlari saqlanmaydi; barcha konfiguratsiya faqat `.env` / Secret Manager orqali boshqariladi.

---

## 1. Loyiha Umumiy Ko‘rinishi va Qoidalar

- **Asosiy maqsad:** Yoshlar, talabalar va mustaqil til o‘rganuvchilar (shuningdek Germaniyaga ish/viza bilan ketuvchilar) uchun nemis tilida gapirish (*Sprechen*), yozish (*Schreiben*), o‘qish (*Lesen*) va tinglab tushunish (*Hören*) ko‘nikmalarini imtihon formatida mashq qilish hamda tezkor AI izohli tahlil olish.
- **Auditoriya fokusi:** Landing page’dan ota-ona va o‘quv markazlari (B2B) bo‘limlari hamda qoldiq matnlar to‘liq olib tashlandi (`#audience-b2b` → `#audience`).
- **Huquqiy va brend mezonlari (TZ 1.4):**
  - *Goethe*, *telc*, *ÖSD* nomlari savdo belgisi sifatida emas, neytral tayyorgarlik formati sifatida ishlatiladi.
  - Barcha baholash ekranlari va ulashiladigan 9:16 Story kartochkasida **«Taxminiy baho — rasmiy imtihon natijasi emas»** izohi ko‘rsatiladi.

---

## 2. Multi-Agent Tuzilmasi (`AGENTS.md` · 10 Yo‘nalish)

Loyihada global qoidalar ([AGENTS.md](file:///Users/furb-x/Desktop/nemis%20tili/AGENTS.md)) joriy qilindi va 3 ta yangi mustaqil boshqaruv/audit agenti qo‘shildi:

| Yo‘nalish | Turi / Egaligi | Asosiy vazifasi |
|---|---|---|
| `backend-engineer` | `services/core-api` | FastAPI 10 modul, Auth, Billing, MinIO S3, Admin API, Alembic migratsiyalari |
| `frontend-engineer` | `apps/web` | Next.js 15 PWA, Dieter Rams/Swiss dizayn tizimi, Auth, Admin Suite, Story kartochka |
| `ai-ml-engineer` | `services/ai-gateway` | Gemini 3× baholash, `low_confidence` navbati, byudjet nazorati, Gold Set regressiya |
| `realtime-voice-engineer` | `services/voice-gateway` | WebSocket Voice Gateway (`ws://localhost:8001/ws/v1/voice`) |
| `devops-sre-engineer` | `docker-compose*`, `infra/` | 10-konteynerli Docker Compose, Postgres, Redis, MinIO, OTel, Prometheus, Grafana |
| `qa-engineer` | `tests/` | OpenAPI kontrakt, Playwright E2E, xavfsizlik va yuklama testlari |
| `browser` | Read-only jonli UI | `http://localhost:3000` jonli brauzer tekshiruvi |
| `security-engineer` *(yangi)* | Read-only AppSec | STRIDE tahdid modeli, P0 auth/to‘lov/IDOR/PII xavfsizlik auditi |
| `code-reviewer` *(yangi)* | Read-only Staff Review | Mustaqil kod ko‘rigi (`APPROVE` / `REQUEST CHANGES`) |
| `product-manager` *(yangi)* | Read-only PM | Ma’lumotlarga asoslangan voronka, RICE backlog (≤5/sprint), PO qarorlari |

---

## 3. P0 Xavfsizlik va Arxitektura Mustahkamlash (Bajarilgan Ishlar)

### 3.1 Backend (`services/core-api`)
1. **Bir martalik Admin Bot Taklif Tokeni:**
   - `POST /v1/admin/telegram-invite` (`SUPER_ADMIN` ruxsati bilan) 10 daqiqalik single-use CSPRNG taklif tokenini yaratadi va `AdminAuditLog` ga faqat prefiks/hash yozadi.
   - `telegram_poller.py` dagi `/admin <token>` statik parolni qabul qilmaydi, faqat bir martalik taklif tokenini ishlatadi.
2. **Telegram 6 Xonali Kod Brute-Force Himoyasi va Ajratilgan Poller:**
   - CSPRNG (`secrets.randbelow`) orqali 6 xonali kod, 5 ta xato urinishdan keyin IP bo‘yicha `429 TOO_MANY_ATTEMPTS` lockout (boshqa foydalanuvchilar kodlarini o‘chirmaydi).
   - `TELEGRAM_POLLER_ENABLED` bayrog‘i va `python -m app.modules.identity.telegram_poller` mustaqil worker entrypointi qo‘shildi.
3. **Google OAuth & `super_admin` Qattiqlashtirish:**
   - `state` parametri HMAC-SHA256 bilan imzolanadi va callbackda qat’iy tekshiriladi (`invalid_oauth_state`).
   - `SUPER_ADMIN_EMAILS` kodda qattiq yozilmagan (`""` default, faqat `.env` dan), hamda `super_admin` roli faqat Google `email_verified is True` bo‘lgandagina beriladi.
   - `mock-google:` faqat `APP_ENV == "test"` / `pytest` muhitida ishlaydi (runtime Docker’da o‘chirilgan).
4. **JWT, Webhook va Billing Himoyasi:**
   - `config.py` `SECRET_KEY` → `JWT_SECRET_KEY` sinxronizatsiyasi va bo‘sh webhook secretlarni bloklash.
   - Pullik tariflar (`price_tiyin > 0`, `trial_days=0`) `POST /v1/billing/subscriptions` orqali to‘lovsiz faol Premium huquqini bermaydi (`get_active_subscription_for_user` va `is_user_premium` to‘lov tasdiqlanmaguncha `None`/`False` qaytaradi).
   - Yagona bazaviy 3 ta tarif (Admin Panel ↔ Landing ↔ `/pricing`): `freemium` (0 UZS), `standart` (39 000 UZS / 30 kun), `premium-3m` (99 000 UZS / 90 kun chegirma bilan).
5. **Chek Anti-Fraud, Audit Log va Alembic Migratsiyalari:**
   - `POST /v1/billing/receipts`: 10 MB hajm chegarasi (`413`), JPEG/PNG/WebP/PDF magic-byte tekshiruvi (`400`), `file_sha256` dublikat aniqlash (`409 DUPLICATE_RECEIPT_FILE`), unikal `SW-...` to‘lov referens kodi va `AdminAuditLog` yozuvi (Web + Telegram).
   - `alembic/versions/0002_p0_security_and_receipt_hash.py` (qaytariladigan `upgrade`/`downgrade`) startupda `asyncpg` orqali PostgreSQL 15 ga muvaffaqiyatli qo‘llandi.
6. **IDOR, Path Traversal, Idempotency va PII Himoyasi:**
   - `GET /v1/assessments/attempts/{attempt_id}` da foydalanuvchi egaligi (`403 FORBIDDEN`) tekshiruvi.
   - `submit_speaking_attempt` va `delete_user_audio_recordings` da `audio_ref` traversal (`..`, `/`, `receipts/`) bloklandi.
   - `IdempotencyMiddleware` keshi `Authorization` sarlavhasi xeshiga bog‘landi (foydalanuvchilararo kesh to‘qnashuvi yo‘q).
   - `identity_user_consents` (`UserConsent`) jadvali va Telegram/Google kirishda rozilik saqlash.
   - Koddan karta raqami/egasi standart qiymatlari va loglardan to‘liq telefon raqamlari olib tashlandi.
7. **Gibrid Deepgram Nova-2 + Azure Neural TTS (MinIO S3 Kesh) + Freemium Kunlik AI Limit:**
   - `GET /v1/practice/tts`: faqat `de`/`de-DE` til cheklovi (`400 UNSUPPORTED_TTS_LOCALE`), PII tozalash, rasmiy **Azure Cognitive Services Neural TTS** (`de-DE-KatjaNeural`, `germanywestcentral`) integratsiyasi va **MinIO S3 MP3 keshi** (`tts_cache/de/.../*.mp3`, `X-TTS-Cache: HIT/MISS`) — bir marta yaratilgan audio S3 dan nol xarajat bilan beriladi (`AZURE_SPEECH_KEY` bo‘sh bo‘lsa gracefull fallback ishlaydi).
   - `live_ai.py`: `AnalyticsService.get_user_today_ai_requests` orqali **Freemium** foydalanuvchilar uchun kunlik `free_daily_limit` (standart `3` ta/kun, `/admin` dan sozlanadi) majburiy cheklovi (`429 AI_FREE_DAILY_LIMIT_REACHED`); Pullik **Standart** va **Premium (3 oylik)** tariflar cheklovdan ozod va to‘lovsiz faol bo‘lmaydi (`trial_days=0`).

### 3.2 Voice Gateway (`services/voice-gateway`)
- `failover.py` va `config.py`: rasmiy **Deepgram Nova-2 (`smart_format=false`, `language=de`)** *verbatim* STT adapteri (`DeepgramVerbatimSTTProvider` — o‘quvchi grammatik xatolarini avto-to‘g‘rilamaydi) hamda **Azure Neural TTS (`AzureNeuralTTSProvider`)** adapteri avtomatik fallback (`MockStreamingSTTProvider` / `MockStreamingTTSProvider`) bilan ulandi.

### 3.3 AI Gateway (`services/ai-gateway`)
- `AssessmentPipeline` da `min_confidence_threshold = 0.60` joriy qilindi (`low_confidence` → `human_review_queued`, `needs_human_review=True`).
- `stream_generate` va `assess_audio` metodlarida `SessionBudgetTracker` xarajat yozuvi va `BudgetExceededError` to‘liq ulandi.
- **Ochiq cheklov:** Hozirgi Gold Set atigi **12 ta sintetik namunadan** iborat (`run_ai_regression.py` oflayn mock ustida `QWK=1.0`). Haqiqiy o‘quvchi nutqi (≥300 javob/band, 2 rater, ≥10 soat M0 audio EPR) yig‘ilmaguncha barcha baholar «beta, taxminiy baho» sifatida qolishi shart.

### 3.3 Frontend (`apps/web`)
- `AuthModalCard.tsx`: majburiy yosh (16+ / ota-ona ruxsati) va AI/ovoz tahlili roziligi checkboxi (`uz-Latn`/`ru`/`de`); soxta `2005` tug‘ilgan yil yuborish olib tashlandi; Google OAuth ga rozilik parametrlari uzatiladi.
- `LandingPage.tsx` & `landingCopy.ts`: `06 · KIMLAR UCHUN` qoldiq ota-ona/markaz matni tozalandi va `#audience-b2b` → `#audience` qilindi.
- `admin/page.tsx`: hardcode admin email olib tashlandi, `AdminAuditLog` jadvali qo‘shildi, `approveAdminReceipt`/`rejectAdminReceipt` dagi `{ admin_note }` kontrakti tuzatildi.
- `results/[id]/page.tsx`: Dieter Rams / Swiss uslubida ulashiladigan **9:16 Story** natija kartochkasi («Taxminiy baho — rasmiy imtihon natijasi emas» izohi bilan).

---

## 4. Docker Compose Infratuzilmasi (10 ta Konteyner)

| Konteyner | Xizmat | Portlar |
|---|---|---|
| `sprachwerk-postgres` | PostgreSQL 15 (Alembic `0002` head) | `5432` |
| `sprachwerk-redis` | Redis 7 | `6379` |
| `sprachwerk-minio` | MinIO S3 (`sprachwerk-audio`, 30 kun lifecycle) | `9000`, `9001` |
| `sprachwerk-core-api` | Core API (FastAPI + Telegram Poller) | `8000` |
| `sprachwerk-celery-worker` | Celery Worker | `8000/tcp` |
| `sprachwerk-voice-gateway` | Voice WebSocket Gateway | `8001` |
| `sprachwerk-web` | Next.js 15 Frontend | `3000` |
| `sprachwerk-otel-collector` | OpenTelemetry Collector | `4317`, `4318`, `8889` |
| `sprachwerk-prometheus` | Prometheus | `9090` |
| `sprachwerk-grafana` | Grafana | `3001` |

---

## 5. Dalilli Test va Audit Natijalari (8-bo‘lim standarti)

| Suite / Tekshiruv | Buyruq / Agent | Natija |
|---|---|---|
| `services/core-api` unit, P0 security & TTS/Freemium | `pytest -q` | **43/43 passed** (`5.55s`) |
| `services/voice-gateway` WebSocket & Deepgram/Azure | `pytest -q` | **12/12 passed** (`0.38s`) |
| `services/ai-gateway` unit | `PYTHONPATH=. pytest -q` | **27/27 passed** (`0.18s`) |
| AI Gold Set regressiya | `python tests/ai_regression/run_ai_regression.py` | **PASS** (12/12 namuna, 8/8 prompt injection) |
| OpenAPI & Webhook Kontrakt (jonli Docker) | `CORE_API_URL=http://localhost:8000 pytest -v tests/contract/test_openapi_contract.py` | **7/7 passed** (`0.49s`) |
| PostgreSQL 15 Alembic migratsiya | `docker logs sprachwerk-core-api` | `0001_initial_schema -> 0002_p0_security_and_receipt_hash` **OK** |
| Frontend TypeScript | `npm run typecheck` | **0 errors** |
| Jonli Brauzer QA | `browser` (`Live Auth & Pricing QA Verifier`) | `/auth` 6 xonali kod va `/` 3 ta tarif **PASS** |
| Mustaqil AppSec Audit | `security-engineer` | STRIDE auditi bajarildi; asosiy P0 bo‘shliqlar yopildi |
| Mustaqil Code Review | `code-reviewer` | 4 ta P0 izoh berildi → 4 tasi ham tuzatildi va 41/41 test o‘tdi |

---

## 6. Production (Real Foydalanuvchilar) Oldidan Qolgan Vazifalar

Quyidagilar mahalliy Docker muhitidan haqiqiy production serverga chiqishdan oldin bajarilishi shart:
1. **Infratuzilma (DevOps P0):** HTTPS domen, staging muhit, Secret Manager/Vault (Postgres, Redis `--requirepass`, MinIO, Grafana parollarini almashtirish va ichki portlarni yopish), CI/CD (`gitleaks`, `pip-audit`, `npm audit`, `trivy`), PITR backup va tiklash mashqi.
2. **Ko‘p-worker masshtablash:** Telegram login/invite/lockout store va `IdempotencyMiddleware` keshini xotiradan (`dict`) Redis’ga ko‘chirish; Admin TOTP 2FA (`pyotp`) + OAuth tokenlarini URL query o‘rniga `HttpOnly` cookie / bir martalik exchange code orqali uzatish.
3. **AI & Ovoz (P0/P1):** Rasmiy SLA-backed TTS/STT adapteri (`translate_tts` o‘rniga), `live_ai.py` ni `ai-gateway` prompt izolyatsiyasidan o‘tkazish, M0 verbatim audio (≥10 soat) va ≥300 javob/band real Gold Set kalibrlash.
4. **To‘lovlar & Huquqiy:** Real Payme/Click/Uzum merchant kalitlari, `SELECT ... FOR UPDATE` chek tasdiqlash qulfi va yurist tomonidan yosh/rozilik matni tasdig‘i.
