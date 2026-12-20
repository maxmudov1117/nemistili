# Sprachwerk Incident Response Runbook (TZ 10)

> **On-Call Escalation:** Primary SRE -> Secondary Platform Eng -> AI/ML Lead -> CTO
> **SLOs:** Core API 99.9% / p95 ≤ 300ms | Voice Turn Latency p95 ≤ 2.5s | RPO ≤ 15m / RTO ≤ 4h

---

## 1. AI Provider Outage & Failover

**Trigger Alerts:** `AIProviderHighErrorRate`, `VoiceTurnLatencyP95Breach`

### Triage (< 2 minutes)
1. Open Grafana **Sprachwerk — Platform Overview** -> **AI Gateway** row.
2. Inspect OpenTelemetry traces by `trace_id` to isolate stage (`stt`, `llm`, `tts`).
3. Check primary provider (`GEMINI_API_KEY` / Google Gemini status) and Langfuse error logs.

### Immediate Mitigation (< 5 minutes)
1. Verify automatic circuit breaker in `ai-gateway` transitioned to `AI_FALLBACK_PROVIDER`.
2. If primary provider is flapping (high tail latency > 2.5s without hard 5xx), force failover via Vault/Kubernetes ConfigMap:
   ```bash
   kubectl -n sprachwerk set env deployment/voice-gateway deployment/core-api deployment/celery-worker \
     AI_PRIMARY_PROVIDER=fallback_provider \
     AI_CIRCUIT_BREAKER_FORCE_OPEN=true
   ```
3. Verify `voice_turn_latency_seconds` p95 drops below `2.5s` and `ai_provider_requests_total{status="error"}` stabilizes.
4. If both providers degrade, enable graceful degradation feature flag (`VOICE_DEGRADED_TEXT_FALLBACK=true`) so active exams preserve progress and switch to text/async audio upload.

### Recovery
1. Run `bash infra/load-tests/chaos-failover.sh --verify-primary` against staging.
2. Restore `AI_CIRCUIT_BREAKER_FORCE_OPEN=false` via canary rollout (10% -> 50% -> 100%).

---

## 2. Celery Queue Backlog & Backpressure

**Trigger Alerts:** `CeleryHighPriorityQueueBacklog`, `CeleryDefaultQueueBacklog`

### Triage
1. Inspect Redis queue depths:
   ```bash
   kubectl -n sprachwerk exec deploy/celery-worker -- \
     python -c "import redis, os; r=redis.from_url(os.environ['CELERY_BROKER_URL']); print({q: r.llen(q) for q in ['high','default','low']})"
   ```
2. Check if backlog is caused by slow 3× rubric LLM grading or worker OOM/restarts (`kubectl -n sprachwerk get pods -l app=celery-worker`).

### Mitigation
1. Scale `high` priority workers immediately (paid & exam traffic always preempts free practice):
   ```bash
   kubectl -n sprachwerk scale deployment/celery-worker-high --replicas=12
   ```
2. Apply backpressure to `low` queue (pause free-tier non-exam re-grading until `high` depth < 5):
   ```bash
   kubectl -n sprachwerk scale deployment/celery-worker-low --replicas=1
   ```
3. Confirm `high` queue drains within 5 minutes and `assessment_duration_seconds` p95 normalizes.

---

## 3. PostgreSQL PITR Restore Drill (Quarterly — RPO ≤ 15m, RTO ≤ 4h)

> **Data Residency Requirement:** Primary DB, Read Replica, WAL archives, and restore target MUST remain inside Uzbekistan region (`uz-tashkent-1`).

### Quarterly Drill Procedure
1. Record drill start timestamp `T0`.
2. Pick a target recovery timestamp `T_target` (at least 10 minutes before `T0` to validate continuous WAL archiving / RPO ≤ 15m).
3. Provision an isolated restore instance in `uz-tashkent-1` from latest automated snapshot + WAL replay:
   ```bash
   terraform -chdir=infra/terraform workspace select staging
   terraform -chdir=infra/terraform apply \
     -var="pitr_restore_enabled=true" \
     -var="pitr_restore_timestamp=${T_target}" \
     -target=module.data_uz.null_resource.pitr_restore_drill
   ```
4. Point staging PgBouncer to the restored instance and run integrity checks:
   - Verify row counts on `users`, `exam_attempts`, `assessments`, `payment_transactions`.
   - Verify Alembic migration head (`alembic current`).
   - Run smoke test suite (`make test-backend`).
5. Record completion timestamp `T1`. Assert `(T1 - T0) <= 4 hours` and data loss window `<= 15 minutes`.
6. Destroy temporary drill instance and log results in the Compliance & SRE Audit Log.

---

## 4. Payment Webhook Failures (Payme / Click / Uzum)

**Trigger Alert:** `PaymentWebhookFailureRate`

### Triage
1. Check `core-api` logs filtered by `module=billing` and `trace_id` (PII-masked).
2. Distinguish between:
   - `invalid_signature`: Verify Vault secret rotation (`PAYME_SECRET_KEY`, `CLICK_SECRET_KEY`, `UZUM_SECRET_KEY`).
   - `5xx` / timeout: Check PostgreSQL/PgBouncer connection pool saturation.

### Mitigation & Reconciliation
1. Confirm idempotency keys (`provider_tx_id`) are intact — never double-credit entitlements.
2. Replay failed webhooks from provider merchant portal or run reconciliation job:
   ```bash
   kubectl -n sprachwerk exec deploy/core-api -- python -m app.billing.reconcile --hours=2
   ```

---

## 5. Blameless Postmortem Template

```markdown
# Incident Postmortem: [INC-YYYY-MMDD] <Short Title>

- **Date / Time (UTC+5 Tashkent):** YYYY-MM-DD HH:MM – HH:MM (Duration: Xm)
- **Severity:** SEV-1 / SEV-2 / SEV-3
- **Incident Commander:** @handle
- **SLO Impact:** Core API availability impact: X.XXX% | Voice turn latency breach: Xm | Users affected: N

## 1. Executive Summary
Brief 2–3 sentence summary of what happened, user impact, and how it was resolved.

## 2. Timeline (Asia/Tashkent)
| Time | Event |
|------|-------|
| HH:MM | Alert fired / customer report received |
| HH:MM | Incident declared, triage started |
| HH:MM | Mitigation applied |
| HH:MM | Metrics returned to SLO; incident resolved |

## 3. Root Cause & Contributing Factors (5 Whys)
1. Why did the failure occur?
2. ...
(Focus on systems, tooling, and guardrails — never individuals.)

## 4. What Went Well / What Got Lucky / Where We Can Improve
- **Went well:** ...
- **Improve:** ...

## 5. Action Items
| Priority | Action | Owner | Due Date | Ticket |
|----------|--------|-------|----------|--------|
| P0 | Add automated circuit-breaker test to CI | @sre | YYYY-MM-DD | PROJ-123 |
```
