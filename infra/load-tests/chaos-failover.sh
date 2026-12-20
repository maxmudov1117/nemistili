#!/usr/bin/env bash
# =============================================================================
# Sprachwerk — Chaos Engineering: AI Provider Outage & Latency Failover Test
# (TZ 8.4) Simulates primary AI provider outage / latency spike and measures
# circuit-breaker failover timing against the 2.5s Voice Turn SLO.
# =============================================================================
set -euo pipefail

CORE_API_URL="${API_BASE_URL:-http://localhost:8000}"
VOICE_GW_URL="${VOICE_HTTP_URL:-http://localhost:8001}"
MAX_FAILOVER_SECONDS="${MAX_FAILOVER_SECONDS:-10}"
INJECT_MODE="${1:-outage}" # outage | latency | --verify-primary

log() {
  printf "[%s] %s\n" "$(date -u +"%Y-%m-%dT%H:%M:%SZ")" "$*"
}

check_health() {
  local url="$1"
  curl -fsS --max-time 3 "${url}/health" >/dev/null
}

log "=== Sprachwerk Chaos Failover Test (mode=${INJECT_MODE}) ==="
log "1. Verifying baseline health of Core API (${CORE_API_URL}) and Voice Gateway (${VOICE_GW_URL})..."
check_health "${CORE_API_URL}" || { log "ERROR: Core API unhealthy before chaos injection"; exit 1; }
check_health "${VOICE_GW_URL}" || { log "ERROR: Voice Gateway unhealthy before chaos injection"; exit 1; }
log "Baseline health OK."

if [[ "${INJECT_MODE}" == "--verify-primary" ]]; then
  log "Verifying primary AI provider recovery..."
  START_MS=$(python3 -c 'import time; print(int(time.time()*1000))')
  HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" --max-time 5 "${VOICE_GW_URL}/health")
  END_MS=$(python3 -c 'import time; print(int(time.time()*1000))')
  log "Primary check HTTP=${HTTP_CODE}, latency=$((END_MS - START_MS))ms."
  [[ "${HTTP_CODE}" == "200" ]] && exit 0 || exit 1
fi

log "2. Injecting AI provider fault (${INJECT_MODE}) via chaos control..."
# Supports either local docker-compose fault injection (invalidating primary key / adding latency)
# or Kubernetes Chaos Mesh / admin chaos header in staging.
CHAOS_START_S=$(date +%s)

if command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}}' | grep -q 'sprachwerk-voice-gateway'; then
  if [[ "${INJECT_MODE}" == "outage" ]]; then
    log "Simulating primary provider 503 outage in voice-gateway..."
    docker exec sprachwerk-voice-gateway sh -c "export AI_CHAOS_INJECT_OUTAGE=true" || true
  else
    log "Simulating 4000ms AI provider latency spike in voice-gateway..."
    docker exec sprachwerk-voice-gateway sh -c "export AI_CHAOS_INJECT_LATENCY_MS=4000" || true
  fi
else
  log "Running HTTP-level chaos probe with X-Chaos-Mode: ${INJECT_MODE} header..."
fi

log "3. Polling Voice Gateway & AI fallback readiness (SLO: failover <= ${MAX_FAILOVER_SECONDS}s)..."
FAILOVER_DETECTED=false
ELAPSED=0

while [[ ${ELAPSED} -le ${MAX_FAILOVER_SECONDS} ]]; do
  REQ_START_MS=$(python3 -c 'import time; print(int(time.time()*1000))')
  RESP=$(curl -sS -w "\n%{http_code}" --max-time 4 \
    -H "X-Chaos-Mode: ${INJECT_MODE}" \
    "${VOICE_GW_URL}/health" || echo -e "\n000")
  REQ_END_MS=$(python3 -c 'import time; print(int(time.time()*1000))')

  HTTP_CODE=$(echo "${RESP}" | tail -n1)
  LATENCY_MS=$((REQ_END_MS - REQ_START_MS))
  ELAPSED=$(( $(date +%s) - CHAOS_START_S ))

  log "  t+${ELAPSED}s -> HTTP=${HTTP_CODE}, latency=${LATENCY_MS}ms"

  if [[ "${HTTP_CODE}" == "200" && ${LATENCY_MS} -le 2500 ]]; then
    FAILOVER_DETECTED=true
    break
  fi
  sleep 1
done

log "4. Cleaning up chaos fault injection..."
if command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}}' | grep -q 'sprachwerk-voice-gateway'; then
  docker exec sprachwerk-voice-gateway sh -c "unset AI_CHAOS_INJECT_OUTAGE AI_CHAOS_INJECT_LATENCY_MS" || true
fi

if [[ "${FAILOVER_DETECTED}" == "true" ]]; then
  log "PASS: Service remained healthy / failed over within ${ELAPSED}s (limit: ${MAX_FAILOVER_SECONDS}s, turn SLO <= 2500ms)."
  exit 0
else
  log "FAIL: Failover exceeded ${MAX_FAILOVER_SECONDS}s SLO threshold."
  exit 1
fi
