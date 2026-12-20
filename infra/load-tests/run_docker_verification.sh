#!/usr/bin/env bash
# =============================================================================
# Sprachwerk — Live Docker Stack Smoke, Security & Latency Verification Script
# =============================================================================
# Verifies HTTP + WebSocket health, trace propagation, and p50/p95 latencies
# against the live Docker Compose stack:
#   - Core API:      http://localhost:8000
#   - Voice Gateway: ws://localhost:8001  (and HTTP health/ready/metrics)
#   - Web Frontend:  http://localhost:3000
#   - Prometheus:    http://localhost:9090
#   - Grafana:       http://localhost:3001
# =============================================================================

set -euo pipefail

CORE_API_URL="${CORE_API_URL:-http://localhost:8000}"
VOICE_HTTP_URL="${VOICE_HTTP_URL:-http://localhost:8001}"
VOICE_WS_URL="${VOICE_WS_URL:-ws://localhost:8001}"
WEB_URL="${WEB_URL:-http://localhost:3000}"
PROMETHEUS_URL="${PROMETHEUS_URL:-http://localhost:9090}"
GRAFANA_URL="${GRAFANA_URL:-http://localhost:3001}"
ITERATIONS="${ITERATIONS:-15}"
WS_ITERATIONS="${WS_ITERATIONS:-5}"
TIMEOUT_SECONDS="${TIMEOUT_SECONDS:-5}"

if ! command -v python3 >/dev/null 2>&1; then
  echo "ERROR: python3 is required to run this verification script." >&2
  exit 2
fi

echo "==========================================================================="
echo " Sprachwerk Live Docker Verification (HTTP + WebSocket + p50/p95 Latency)"
echo "==========================================================================="
echo " Core API      : ${CORE_API_URL}"
echo " Voice WS      : ${VOICE_WS_URL}/ws/v1/voice"
echo " Web Frontend  : ${WEB_URL}"
echo " Prometheus    : ${PROMETHEUS_URL}"
echo " Grafana       : ${GRAFANA_URL}"
echo " Iterations    : HTTP=${ITERATIONS}, WS=${WS_ITERATIONS}, Timeout=${TIMEOUT_SECONDS}s"
echo "---------------------------------------------------------------------------"

python3 - \
  "${CORE_API_URL}" \
  "${VOICE_HTTP_URL}" \
  "${VOICE_WS_URL}" \
  "${WEB_URL}" \
  "${PROMETHEUS_URL}" \
  "${GRAFANA_URL}" \
  "${ITERATIONS}" \
  "${WS_ITERATIONS}" \
  "${TIMEOUT_SECONDS}" <<'PYEOF'
import base64
import hashlib
import json
import math
import os
import socket
import struct
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid

(
    core_api_url,
    voice_http_url,
    voice_ws_url,
    web_url,
    prometheus_url,
    grafana_url,
    iterations_s,
    ws_iterations_s,
    timeout_s,
) = sys.argv[1:10]

ITERATIONS = max(1, int(iterations_s))
WS_ITERATIONS = max(1, int(ws_iterations_s))
TIMEOUT = float(timeout_s)


def percentile(values: list[float], pct: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    idx = (len(ordered) - 1) * (pct / 100.0)
    lo = math.floor(idx)
    hi = math.ceil(idx)
    if lo == hi:
        return ordered[lo]
    return ordered[lo] + (ordered[hi] - ordered[lo]) * (idx - lo)


def probe_http(name: str, url: str, expected_header: str | None = None) -> dict:
    latencies: list[float] = []
    ok = 0
    last_error = ""
    header_seen = expected_header is None

    for _ in range(ITERATIONS):
        trace_id = f"verify-{uuid.uuid4().hex[:12]}"
        req = urllib.request.Request(
            url,
            headers={"X-Trace-Id": trace_id, "User-Agent": "sprachwerk-docker-verify/1.0"},
        )
        t0 = time.perf_counter()
        try:
            with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
                resp.read(4096)
                elapsed_ms = (time.perf_counter() - t0) * 1000.0
                if 200 <= resp.status < 400:
                    ok += 1
                    latencies.append(elapsed_ms)
                    if expected_header and resp.headers.get(expected_header):
                        header_seen = True
                else:
                    last_error = f"HTTP {resp.status}"
        except urllib.error.HTTPError as exc:
            last_error = f"HTTP {exc.code}"
        except Exception as exc:
            last_error = str(exc)

    passed = ok == ITERATIONS and header_seen
    if ok == ITERATIONS and not header_seen:
        last_error = f"Missing expected header: {expected_header}"

    return {
        "name": name,
        "url": url,
        "ok": ok,
        "total": ITERATIONS,
        "p50": percentile(latencies, 50),
        "p95": percentile(latencies, 95),
        "passed": passed,
        "error": last_error,
    }


def _ws_send_text(sock: socket.socket, payload: str) -> None:
    data = payload.encode("utf-8")
    mask_key = os.urandom(4)
    header = bytearray([0x81])  # FIN + text frame
    length = len(data)
    if length < 126:
        header.append(0x80 | length)
    elif length < 65536:
        header.append(0x80 | 126)
        header.extend(struct.pack("!H", length))
    else:
        header.append(0x80 | 127)
        header.extend(struct.pack("!Q", length))
    masked = bytes(b ^ mask_key[i % 4] for i, b in enumerate(data))
    sock.sendall(bytes(header) + mask_key + masked)


def _recv_exact(sock: socket.socket, n: int) -> bytes:
    buf = bytearray()
    while len(buf) < n:
        chunk = sock.recv(n - len(buf))
        if not chunk:
            raise ConnectionError("Unexpected EOF reading WebSocket frame")
        buf.extend(chunk)
    return bytes(buf)


def _ws_recv_text(sock: socket.socket) -> str:
    while True:
        hdr = _recv_exact(sock, 2)
        opcode = hdr[0] & 0x0F
        masked = bool(hdr[1] & 0x80)
        length = hdr[1] & 0x7F
        if length == 126:
            length = struct.unpack("!H", _recv_exact(sock, 2))[0]
        elif length == 127:
            length = struct.unpack("!Q", _recv_exact(sock, 8))[0]
        mask_key = _recv_exact(sock, 4) if masked else b""
        payload = _recv_exact(sock, length)
        if masked:
            payload = bytes(b ^ mask_key[i % 4] for i, b in enumerate(payload))
        if opcode == 0x1:  # text
            return payload.decode("utf-8")
        if opcode == 0x8:  # close
            raise ConnectionError("WebSocket closed by server")
        if opcode == 0x9:  # ping -> pong
            sock.sendall(bytes([0x8A, 0x80]) + os.urandom(4))


def probe_voice_ws(ws_base_url: str) -> dict:
    full_url = f"{ws_base_url.rstrip('/')}/ws/v1/voice"
    parsed = urllib.parse.urlparse(full_url)
    host = parsed.hostname or "localhost"
    port = parsed.port or (443 if parsed.scheme == "wss" else 80)
    path = parsed.path or "/ws/v1/voice"

    latencies: list[float] = []
    ok = 0
    last_error = ""

    for _ in range(WS_ITERATIONS):
        t0 = time.perf_counter()
        sock = None
        try:
            sock = socket.create_connection((host, port), timeout=TIMEOUT)
            sock.settimeout(TIMEOUT)
            key = base64.b64encode(os.urandom(16)).decode("ascii")
            handshake = (
                f"GET {path} HTTP/1.1\r\n"
                f"Host: {host}:{port}\r\n"
                f"Upgrade: websocket\r\n"
                f"Connection: Upgrade\r\n"
                f"Sec-WebSocket-Key: {key}\r\n"
                f"Sec-WebSocket-Version: 13\r\n\r\n"
            )
            sock.sendall(handshake.encode("ascii"))

            resp_buf = b""
            while b"\r\n\r\n" not in resp_buf:
                chunk = sock.recv(1024)
                if not chunk:
                    raise ConnectionError("WebSocket handshake closed early")
                resp_buf += chunk
            status_line = resp_buf.split(b"\r\n", 1)[0].decode("ascii", errors="replace")
            if "101" not in status_line:
                raise RuntimeError(f"Handshake failed: {status_line}")

            expected_accept = base64.b64encode(
                hashlib.sha1((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode("ascii")).digest()
            ).decode("ascii")
            if expected_accept.encode("ascii") not in resp_buf:
                raise RuntimeError("Invalid Sec-WebSocket-Accept header")

            trace_id = f"ws-verify-{uuid.uuid4().hex[:12]}"
            start_msg = {
                "type": "session.start",
                "version": "1.0",
                "trace_id": trace_id,
                "task_type_id": "goethe_b1_sprechen_teil1",
                "mode": "practice",
                "level": "B1",
                "audio_codec": "opus",
                "user_id": "docker-verifier",
            }
            _ws_send_text(sock, json.dumps(start_msg))
            first = json.loads(_ws_recv_text(sock))
            if first.get("type") != "session.ready":
                raise RuntimeError(f"Expected session.ready, got {first.get('type')}")

            # Consume initial session.state
            _ws_recv_text(sock)

            end_msg = {
                "type": "session.end",
                "version": "1.0",
                "trace_id": trace_id,
                "reason": "verification_complete",
            }
            _ws_send_text(sock, json.dumps(end_msg))
            ended = json.loads(_ws_recv_text(sock))
            if ended.get("type") != "session.ended":
                raise RuntimeError(f"Expected session.ended, got {ended.get('type')}")

            elapsed_ms = (time.perf_counter() - t0) * 1000.0
            latencies.append(elapsed_ms)
            ok += 1
        except Exception as exc:
            last_error = str(exc)
        finally:
            if sock is not None:
                try:
                    sock.close()
                except Exception:
                    pass

    return {
        "name": "Voice Gateway WS",
        "url": full_url,
        "ok": ok,
        "total": WS_ITERATIONS,
        "p50": percentile(latencies, 50),
        "p95": percentile(latencies, 95),
        "passed": ok == WS_ITERATIONS,
        "error": last_error,
    }


results = [
    probe_http("Core API /health", f"{core_api_url.rstrip('/')}/health", expected_header="X-Trace-Id"),
    probe_http("Core API /metrics", f"{core_api_url.rstrip('/')}/metrics"),
    probe_http("Voice GW /health", f"{voice_http_url.rstrip('/')}/health"),
    probe_http("Voice GW /ready", f"{voice_http_url.rstrip('/')}/ready"),
    probe_voice_ws(voice_ws_url),
    probe_http("Web Frontend /", f"{web_url.rstrip('/')}/"),
    probe_http("Prometheus", f"{prometheus_url.rstrip('/')}/-/healthy"),
    probe_http("Grafana", f"{grafana_url.rstrip('/')}/api/health"),
]

print(f"{'CHECK':<20} {'STATUS':<8} {'PASS':<8} {'p50 (ms)':>10} {'p95 (ms)':>10}  NOTES")
print("-" * 79)
failures = 0
for r in results:
    status = "PASS" if r["passed"] else "FAIL"
    if not r["passed"]:
        failures += 1
    note = r["error"] if r["error"] else "ok"
    print(
        f"{r['name']:<20} {status:<8} {r['ok']}/{r['total']:<6} "
        f"{r['p50']:>10.2f} {r['p95']:>10.2f}  {note}"
    )

print("-" * 79)
if failures:
    print(f"RESULT: FAILED ({failures} check(s) failed)")
    sys.exit(1)
print("RESULT: ALL CHECKS PASSED")
PYEOF
