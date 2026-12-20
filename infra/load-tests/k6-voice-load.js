/**
 * Sprachwerk — k6 Load & Soak Test (TZ 8.4)
 *
 * Profiles (via -e TEST_PROFILE=...):
 *   - peak2x   (default): Ramps to 2x peak = 600 concurrent WS voice sessions + 600 RPS Core API
 *   - soak:     Sustained 30-minute soak at 1x peak = 300 WS voice sessions + 300 RPS Core API
 *   - ci_smoke: Fast CI performance regression gate (20 WS + 40 RPS for 30s)
 *
 * SLO Thresholds:
 *   - Core API p95 latency <= 300ms, 5xx error rate < 0.1%
 *   - Voice Gateway end-to-end turn latency p95 <= 2,500ms
 */

import http from "k6/http";
import ws from "k6/ws";
import { check, sleep } from "k6";
import { Trend, Counter, Rate } from "k6/metrics";
import encoding from "k6/encoding";

const API_BASE_URL = __ENV.API_BASE_URL || "http://localhost:8000";
const VOICE_WS_URL = __ENV.VOICE_WS_URL || "ws://localhost:8001";
const TEST_PROFILE = __ENV.TEST_PROFILE || "peak2x";

// Custom SLO metrics
const voiceTurnLatencyMs = new Trend("voice_turn_latency_ms", true);
const wsConnectSuccess = new Rate("ws_connect_success");
const voiceTurnsCompleted = new Counter("voice_turns_completed");

// 16kHz 16-bit mono PCM silence/tone frame (~320ms chunk = 10,240 bytes)
const SYNTHETIC_AUDIO_CHUNK_B64 = encoding.b64encode("A".repeat(4096));

function buildScenarios(profile) {
  if (profile === "ci_smoke") {
    return {
      voice_ws_sessions: {
        executor: "ramping-vus",
        exec: "voiceSessionFlow",
        startVUs: 2,
        stages: [
          { duration: "10s", target: 20 },
          { duration: "15s", target: 20 },
          { duration: "5s", target: 0 },
        ],
      },
      core_api_load: {
        executor: "constant-arrival-rate",
        exec: "coreApiFlow",
        rate: 40,
        timeUnit: "1s",
        duration: "30s",
        preAllocatedVUs: 20,
        maxVUs: 50,
      },
    };
  }

  if (profile === "soak") {
    return {
      voice_ws_sessions: {
        executor: "ramping-vus",
        exec: "voiceSessionFlow",
        startVUs: 10,
        stages: [
          { duration: "3m", target: 300 },
          { duration: "30m", target: 300 },
          { duration: "2m", target: 0 },
        ],
      },
      core_api_load: {
        executor: "constant-arrival-rate",
        exec: "coreApiFlow",
        rate: 300,
        timeUnit: "1s",
        duration: "35m",
        preAllocatedVUs: 100,
        maxVUs: 400,
      },
    };
  }

  // Default: peak2x (600 concurrent WS voice sessions + 600 RPS Core API)
  return {
    voice_ws_sessions: {
      executor: "ramping-vus",
      exec: "voiceSessionFlow",
      startVUs: 20,
      stages: [
        { duration: "1m", target: 300 }, // 1x peak
        { duration: "2m", target: 600 }, // 2x peak
        { duration: "3m", target: 600 }, // Hold 2x peak
        { duration: "1m", target: 0 },
      ],
    },
    core_api_load: {
      executor: "ramping-arrival-rate",
      exec: "coreApiFlow",
      startRate: 50,
      timeUnit: "1s",
      preAllocatedVUs: 150,
      maxVUs: 800,
      stages: [
        { duration: "1m", target: 300 }, // 1x peak RPS
        { duration: "2m", target: 600 }, // 2x peak RPS
        { duration: "3m", target: 600 },
        { duration: "1m", target: 0 },
      ],
    },
  };
}

export const options = {
  scenarios: buildScenarios(TEST_PROFILE),
  thresholds: {
    http_req_duration: ["p(95)<300"],
    http_req_failed: ["rate<0.001"],
    voice_turn_latency_ms: ["p(95)<2500"],
    ws_connect_success: ["rate>0.99"],
  },
};

export function coreApiFlow() {
  const healthRes = http.get(`${API_BASE_URL}/health`, {
    tags: { endpoint: "health" },
  });
  check(healthRes, {
    "core-api /health 200": (r) => r.status === 200,
  });

  const catalogRes = http.get(`${API_BASE_URL}/v1/catalog/profiles`, {
    tags: { endpoint: "catalog_profiles" },
  });
  check(catalogRes, {
    "catalog profiles ok": (r) => r.status === 200 || r.status === 401,
  });
}

export function voiceSessionFlow() {
  const sessionId = `k6-vu-${__VU}-iter-${__ITER}`;
  const url = `${VOICE_WS_URL}/ws/voice/${sessionId}?task_type=monologue&level=B1`;

  const res = ws.connect(url, { tags: { service: "voice-gateway" } }, (socket) => {
    let turnStartMs = 0;

    socket.on("open", () => {
      wsConnectSuccess.add(1);

      // Stream 3 audio chunks simulating a learner speaking in German, then end_turn
      socket.send(
        JSON.stringify({
          type: "session.start",
          session_id: sessionId,
          exam_profile: "goethe_b1_sprechen",
        })
      );

      for (let i = 0; i < 3; i++) {
        socket.send(
          JSON.stringify({
            type: "audio.chunk",
            seq: i + 1,
            encoding: "pcm_16k",
            data: SYNTHETIC_AUDIO_CHUNK_B64,
          })
        );
      }

      turnStartMs = Date.now();
      socket.send(JSON.stringify({ type: "turn.end", seq: 4 }));
    });

    socket.on("message", (raw) => {
      try {
        const msg = JSON.parse(raw);
        if (
          (msg.type === "examiner.audio" ||
            msg.type === "examiner.turn" ||
            msg.type === "turn.response") &&
          turnStartMs > 0
        ) {
          const elapsed = Date.now() - turnStartMs;
          voiceTurnLatencyMs.add(elapsed);
          voiceTurnsCompleted.add(1);
          turnStartMs = 0;
          socket.close();
        }
      } catch (_) {
        // Binary audio frame received
        if (turnStartMs > 0) {
          voiceTurnLatencyMs.add(Date.now() - turnStartMs);
          voiceTurnsCompleted.add(1);
          turnStartMs = 0;
          socket.close();
        }
      }
    });

    socket.on("error", () => {
      wsConnectSuccess.add(0);
    });

    // Hard timeout per virtual turn so VUs never hang
    socket.setTimeout(() => {
      socket.close();
    }, 8000);
  });

  if (!res || res.status !== 101) {
    wsConnectSuccess.add(0);
  }
  sleep(1);
}
