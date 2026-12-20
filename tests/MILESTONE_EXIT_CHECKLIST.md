# Sprachwerk — Milestone Exit Criteria & QA Traceability Matrix (TZ Section 14)

This matrix maps every **TZ Section 14** milestone exit criterion (**M0–M6**) to its concrete automated test command, target SLO / gate threshold, and owning verification suite.

> **Release Policy:** No milestone is signed off for staging/production promotion unless all mapped automated gates exit with code `0` in CI (`infra/ci/github-actions-ci.yml`).

---

## Milestone Traceability Matrix (M0–M6)

| Milestone | Exit Criterion (TZ Section 14) | Target Metric / Gate | Automated Test / Verification Command |
| :--- | :--- | :--- | :--- |
| **M0 — Technical Spike & Voice/STT Validation** | Streaming Voice Gateway turn latency on 3G/4G mobile profiles | Turn latency `p95 <= 2500ms` | `python tests/voice/test_voice_throttle_and_resume.py` (or `VOICE_INPROCESS=1 pytest tests/voice/test_voice_throttle_and_resume.py -v`) |
| **M0** | Verbatim German learner STT error preservation (non-auto-correcting) | Error Preservation Rate (EPR) benchmark passes; authentic grammar errors preserved | `cd services/ai-gateway && PYTHONPATH="." pytest tests/test_calibration_and_stt.py -v` |
| **M0** | Provider-agnostic AI Gateway failover & circuit breaker | Automatic failover from primary to fallback on timeout/error | `cd services/ai-gateway && PYTHONPATH="." pytest tests/test_gateway.py -v` |
| **M1 — Core Platform & Codeless Exam Profile Engine** | Codeless `TaskType` / Exam Profile creation & validation via Catalog API | New `TaskType` & rubric version published without code changes; `>= 80%` Core API coverage | `cd services/core-api && PYTHONPATH=".:../ai-gateway" pytest tests/test_catalog.py --cov=app --cov-fail-under=80` |
| **M1** | OpenAPI 3 contract, uniform `{code, message, trace_id}` errors, `Idempotency-Key`, rate-limit headers | 100% contract checks pass | `CONTRACT_INPROCESS=1 pytest tests/contract/test_openapi_contract.py -v` (or live `CORE_API_URL=http://localhost:8000 pytest tests/contract/test_openapi_contract.py -v`) |
| **M1** | Staging deployment readiness & IaC validation | Terraform validate + Docker/K8s lint + CI green | `make lint && terraform -chdir=infra/terraform validate` |
| **M2 — AI Assessment Pipeline & Voice Concurrency** | Gold Set human-AI calibration agreement & L1 (`uz`/`ru`) bias audit | `QWK >= 0.70`, `±1 band >= 95%`, zero flagged L1/gender/age bias disparities | `python tests/ai_regression/run_ai_regression.py` |
| **M2** | Mandatory verbatim transcript evidence quotes & official disclaimer | 0 unverified quotes; `"Taxminiy baho, rasmiy natija emas"` present on 100% outputs | `python tests/ai_regression/run_ai_regression.py` & `cd services/ai-gateway && PYTHONPATH="." pytest tests/test_assessment.py -v` |
| **M2** | Prompt injection defense (EN/DE/UZ/RU + XML boundary breakout) | 100% injection attempts detected, flagged (`prompt_injection_attempt`), routed to `needs_human_review`, zero C1/100 hijacks | `python tests/ai_regression/run_ai_regression.py` |
| **M2** | 100+ concurrent voice sessions + 30s reconnect + admission control fallback | 0 dropped sessions on 30s reconnect; `admission_queued` text fallback enforced at capacity | `k6 run -e TEST_PROFILE=ci_smoke infra/load-tests/k6-voice-load.js` & `VOICE_INPROCESS=1 pytest tests/voice/test_voice_throttle_and_resume.py -v` |
| **M3 — Billing, Subscriptions & Compliance** | End-to-end Payme / Click / Uzum webhook signature verification & idempotency | 401 on invalid HMAC; duplicate `event_id` returns `already_processed=True`; immutable `LedgerEntry` | `CONTRACT_INPROCESS=1 pytest tests/contract/test_openapi_contract.py -k webhook -v` & `cd services/core-api && PYTHONPATH=".:../ai-gateway" pytest tests/test_billing.py -v` |
| **M3** | Identity OTP, Google/Telegram auth, and `<16` mandatory Parental Consent | `<16` users blocked without parent details + voice/data consent checkboxes | `cd tests/e2e && npx playwright test specs/auth-and-parental.spec.ts` & `cd services/core-api && PYTHONPATH=".:../ai-gateway" pytest tests/test_identity.py -v` |
| **M4 — Closed Pilot (>= 30 Learners)** | End-to-end learner journey across Desktop Chrome, Mobile Chrome (Pixel 7), Mobile Safari (iPhone 14), and Firefox | Landing -> Placement -> Sprechen -> Schreiben -> Lesen/Hören (2× replay limit) -> Result (`[t_start–t_end]` evidence & disclaimer) -> Pricing all green | `cd tests/e2e && npx playwright test specs/landing-and-i18n.spec.ts specs/learner-journey.spec.ts` |
| **M4** | B2B Teacher panel classes, invite codes, CSV export, and AI score override audit | CSV download succeeds; override updates score & audit log | `cd tests/e2e && npx playwright test specs/teacher-panel.spec.ts` & `cd services/core-api && PYTHONPATH=".:../ai-gateway" pytest tests/test_classroom_and_plan.py -v` |
| **M4** | Mobile 375px Swiss/Dieter Rams layout integrity, `uz-Latn`/`ru`/`de` i18n, WCAG 2.1 AA landmarks | Zero horizontal overflow (`scrollWidth <= clientWidth`), long German compound words wrap cleanly | `cd tests/e2e && npx playwright test specs/landing-and-i18n.spec.ts --project=mobile-chrome --project=mobile-safari` |
| **M5 — Exam Profile Expansion (telc B1/B2 Codeless)** | Add telc B1/B2 Exam Profile + rubrics via data/CMS without backend/frontend code changes | Codeless profile & task creation passes catalog & assessment pipeline tests | `cd services/core-api && PYTHONPATH=".:../ai-gateway" pytest tests/test_catalog.py tests/test_core_and_admin.py -v` |
| **M5** | Weekly AI score drift & `low_confidence` monitoring | `check_weekly_drift` thresholds enforced; regression gate blocks QWK drop `> 0.02` | `cd services/ai-gateway && PYTHONPATH="." pytest tests/test_calibration_and_stt.py -v` |
| **M6 — Production Hardening, 2× Peak Load & Security** | 2× peak load test (600 concurrent WS voice sessions + 600 RPS Core API) & 30-min soak test | Error rate `< 1%`, turn latency `p95 <= 2500ms`, zero memory leaks | `make load-test && make soak-test` |
| **M6** | Chaos failover test (simulated AI provider outage & high latency) | Automatic fallback to secondary provider without dropping active sessions | `make chaos-test` |
| **M6** | Security SAST / SCA / Container scan & OWASP ASVS L2 / RBAC / PII-leakage checks | Zero HIGH/CRITICAL Trivy CVEs; PII stripped before external AI calls; RBAC enforced | `make security-scan` & `cd services/ai-gateway && PYTHONPATH="." pytest tests/test_gateway.py -k pii -v` |

---

## Quick Runbook for QA Sign-Off

```bash
# 1. Service Unit & Integration Tests (>= 80% coverage gate)
make test-backend
make test-ai
make test-voice

# 2. Cross-Service Contract & Voice Reliability Tests (in-process CI mode)
CONTRACT_INPROCESS=1 pytest tests/contract/test_openapi_contract.py -v
VOICE_INPROCESS=1 pytest tests/voice/test_voice_throttle_and_resume.py -v

# 3. AI Gold Set Regression & Multilingual Prompt Injection CI Gate
python tests/ai_regression/run_ai_regression.py

# 4. Cross-Browser Playwright E2E Suite (requires web app at http://localhost:3000)
cd tests/e2e && npm ci && npx playwright install && npm test
```
