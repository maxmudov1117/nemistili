"""Full-duplex Gemini Multimodal Live Audio WebSocket proxy for Daily Sprechen ('Gaplashish')."""

from __future__ import annotations

import asyncio
import json
import time
import uuid
from typing import Any

from fastapi import WebSocket, WebSocketDisconnect
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.errors import AppError
from app.core.logging import get_logger
from app.core.security import decode_token
from app.modules.analytics_events.schemas import AIRequestLogCreate
from app.modules.analytics_events.service import AnalyticsService
from app.modules.billing.service import BillingService
from app.modules.billing.quota import (
    MAX_LIVE_CALL_SECONDS,
    deduct_speaking_overflow_bonus,
    get_user_quota_summary,
    is_unlimited_admin,
    speaking_quota_message,
)
from app.modules.identity.models import User
from app.modules.identity.service import IdentityService
from app.modules.learning_plan.topics import topic_coaching, with_topic
from app.modules.practice.daily_personas import (
    DAILY_PERSONAS,
    compute_target_reply_level,
    get_mission,
    get_persona,
    get_recommended_vocab,
    localize_text,
)
from app.modules.practice.daily_speaking_service import _detect_vocab_usage
from app.modules.practice.live_ai import _enforce_ai_guardrails
from app.modules.practice.models import DailySpeakingSession, DailySpeakingTurn

logger = get_logger("sprachwerk.practice.live_ws")

# Users with an open paid call. Per process: with several API replicas this needs Redis.
_active_live_users: set[uuid.UUID] = set()

GEMINI_LIVE_MODEL = "models/gemini-2.5-flash-native-audio-latest"
GEMINI_LIVE_WS_BASE = (
    "wss://generativelanguage.googleapis.com/ws/"
    "google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent"
)

# Official Gemini 2.5 Flash Native Audio pricing (USD per 1M tokens; 1 USD ~= 12,800 UZS = 1,280,000 tiyin)
AUDIO_IN_USD_PER_M = 3.00
TEXT_IN_USD_PER_M = 0.50
AUDIO_OUT_USD_PER_M = 12.00
TEXT_OUT_USD_PER_M = 2.00
USD_TO_TIYIN = 1_280_000.0


def _compute_live_cost_tiyin(
    *,
    audio_in: int,
    text_in: int,
    audio_out: int,
    text_out: int,
    total_in: int,
    total_out: int,
) -> int:
    # If modality breakdown is present, price each modality precisely; otherwise price as audio.
    if audio_in + text_in > 0:
        in_usd = (audio_in * AUDIO_IN_USD_PER_M + text_in * TEXT_IN_USD_PER_M) / 1_000_000.0
    else:
        in_usd = (total_in * AUDIO_IN_USD_PER_M) / 1_000_000.0

    if audio_out + text_out > 0:
        out_usd = (audio_out * AUDIO_OUT_USD_PER_M + text_out * TEXT_OUT_USD_PER_M) / 1_000_000.0
    else:
        out_usd = (total_out * AUDIO_OUT_USD_PER_M) / 1_000_000.0

    return max(0, int(round((in_usd + out_usd) * USD_TO_TIYIN)))


def build_bilingual_live_instruction(
    *,
    persona: dict[str, Any],
    mission: dict[str, Any],
    dialogue_mode: str,
    learner_level: str,
    target_reply_level: str,
    learner_name: str,
    locale: str = "uz",
    focus_topic: str | None = None,
) -> str:
    """Build a natural bilingual system prompt matching warm Uzbek+German live coaching."""
    low = (locale or "uz").lower()
    first_name = (learner_name or "").strip().split()[0] if (learner_name or "").strip() else ""
    name_hint = f"The learner's first name is '{first_name}'. Use it naturally once in a while." if first_name else ""
    recommended = get_recommended_vocab(target_reply_level, locale)
    vocab_words = ", ".join(item["word"] for item in recommended)
    scenario_de = localize_text(mission.get("scenario", {}), "de")

    mode_rules = {
        "mission": f"Roleplay this everyday scenario together: {scenario_de}",
        "free_chat": "Have a fun, relaxed everyday conversation about hobbies, daily life, weekend plans, dreams, or culture.",
        "grammar_topic": "Coach practical German grammar in context (Perfekt, weil/obwohl word order, Konjunktiv II) naturally inside conversation.",
        "exam_prep": f"Playfully prepare the learner for Goethe / telc {learner_level} speaking tasks (opinions, planning together, pros & cons).",
    }
    mode_block = mode_rules.get(dialogue_mode, mode_rules["free_chat"])
    if focus_topic:
        mode_block = f"{topic_coaching(focus_topic)}Open the call with this question: {scenario_de}"

    lvl = (learner_level or "B1").upper().strip()
    if low.startswith("ru"):
        if lvl == "A1":
            ratio_rule = "Use a ~50% Russian / ~50% German rhythm to reduce speaking anxiety and scaffold meaning clearly."
        elif lvl == "A2":
            ratio_rule = "Use a ~25% Russian / ~75% German rhythm: brief Russian praise or hint, mostly clear German."
        elif lvl == "B1":
            ratio_rule = "Use a ~10% Russian / ~90% German rhythm: stay in German almost the entire time; use Russian only for a 1-sentence correction when needed."
        else:
            ratio_rule = "Speak 100% German! Switch briefly to Russian ONLY if the learner explicitly asks in Russian OR still does not understand after you rephrase once in simpler German."
        native_lang_block = (
            "You speak FLUENT, warm, natural spoken Russian AND authentic German.\n"
            f"- {ratio_rule}\n"
            "- Understand BOTH spoken Russian and German seamlessly. If the learner asks how to say something in German, teach the exact natural German phrase and encourage them to say it.\n"
        )
    elif low.startswith("de"):
        native_lang_block = (
            f"You speak natural, friendly, expressive German calibrated to {target_reply_level} (one step above the learner's {learner_level} level).\n"
            "- React warmly, briefly praise good phrasing or give a gentle natural recast, and keep the conversation flowing.\n"
        )
    else:
        if lvl == "A1":
            ratio_rule = "Use a ~50% Uzbek / ~50% German rhythm: react warmly in Uzbek (1–2 short lively sentences), then give simple clear German at A2 (1–2 short sentences + 1 easy question)."
        elif lvl == "A2":
            ratio_rule = "Use a ~25% Uzbek / ~75% German rhythm: brief warm Uzbek encouragement or grammar tip (1 short sentence), then mostly clear German at B1."
        elif lvl == "B1":
            ratio_rule = "Use a ~10% Uzbek / ~90% German rhythm: keep almost the entire call in natural German; use Uzbek ONLY for a brief praise or 1-sentence grammar correction."
        else:
            ratio_rule = "Speak 100% German! Switch briefly to Uzbek ONLY if the learner explicitly speaks Uzbek, asks 'buni nemischada qanday aytaman?', OR still does not understand after you rephrase once in simpler German."
        native_lang_block = (
            "You speak FLUENT, warm, completely natural spoken Uzbek (O'zbek tili — Toshkent / standard lively spoken style, NOT stiff textbook translation) AND authentic German.\n"
            f"- {ratio_rule}\n"
            "- Always check Perfekt auxiliary verbs ('bin gegangen/gefahren', never 'habe gegangen/gefahren') and use correct Uzbek terms ('Dativ = jo'nalish kelishigi', 'egalik olmoshi').\n"
            "- You MUST directly understand BOTH spoken Uzbek and spoken German effortlessly. If the learner asks a question in Uzbek, answer immediately in warm fluent Uzbek, give the exact natural German sentence clearly, and encourage them to repeat it.\n"
            "- Never pronounce Uzbek with awkward literal English pauses — speak Uzbek fluently, warmly, and naturally.\n"
        )

    return (
        f"{persona['personality_prompt_en']}\n"
        f"{name_hint}\n"
        f"Conversation mode: {dialogue_mode}. {mode_block}\n"
        f"Learner current CEFR level: {learner_level}. Calibrate your German to {target_reply_level} (i+1 growth).\n"
        f"Bonus target words for the learner to try: {vocab_words}.\n"
        f"{native_lang_block}"
        "Respond quickly and concisely: keep each spoken turn to 1–2 short, natural sentences (roughly 4–8 seconds) "
        "so it feels like a snappy, real-time phone call.\n"
        "Output ONLY natural spoken dialogue — never markdown, asterisks, bullet lists, emojis, or JSON."
    )


async def _refuse_call(websocket: WebSocket, *, message: str, reason: str) -> None:
    """Tell an authenticated learner why the call cannot start, then close."""
    await websocket.send_json({"type": "error", "message": message})
    await websocket.close(code=1013, reason=reason)


async def handle_daily_live_websocket(
    websocket: WebSocket,
    *,
    session_id: uuid.UUID,
    token: str,
    locale: str,
    db: AsyncSession,
) -> None:
    """Authenticate learner, verify session ownership, and proxy Gemini Live audio bidirectionally."""
    # 1. Authenticate JWT access token
    try:
        payload = decode_token((token or "").strip(), expected_type="access")
        user_id = uuid.UUID(payload["sub"])
        device_session_id = uuid.UUID(payload["sid"])
    except Exception:
        await websocket.close(code=4401, reason="Unauthorized")
        return

    device_session = await IdentityService(db).get_active_session(device_session_id)
    if not device_session or device_session.user_id != user_id:
        await websocket.close(code=4401, reason="Session revoked")
        return

    # 2. Verify session exists & belongs to caller (IDOR protection)
    stmt = select(DailySpeakingSession).where(
        DailySpeakingSession.id == session_id,
        DailySpeakingSession.deleted_at.is_(None),
    )
    session = (await db.execute(stmt)).scalar_one_or_none()
    if not session:
        await websocket.close(code=4404, reason="Session not found")
        return
    if session.user_id != user_id:
        await websocket.close(code=4403, reason="Forbidden")
        return

    user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if not user or not user.is_active or user.deleted_at is not None:
        await websocket.close(code=4401, reason="User not found")
        return
    if user.requires_parental_consent and not user.parental_consent_granted:
        await websocket.close(code=4403, reason="Parental consent required")
        return

    settings = get_settings()
    api_key = (settings.GEMINI_API_KEY or "").strip()
    if not api_key:
        await websocket.close(code=4503, reason="GEMINI_API_KEY not configured")
        return

    # Free-tier kill switch and daily AI budget apply to voice calls like any other AI request
    try:
        await _enforce_ai_guardrails(
            db,
            user_id=user_id,
            is_premium=is_unlimited_admin(user) or await BillingService(db).is_user_premium(user_id),
            skip_per_request_free_limit=True,
        )
    except AppError as exc:
        await websocket.accept()
        await _refuse_call(websocket, message=exc.message, reason=exc.code)
        return

    # Check real speaking minutes quota before opening paid Gemini Live connection
    quota = await get_user_quota_summary(db, user)
    if not quota["is_unlimited"] and int(quota["speaking_total_remaining_sec"]) <= 5:
        await websocket.accept()
        await websocket.send_json(
            {
                "type": "quota_exceeded",
                "message": speaking_quota_message(quota),
            }
        )
        await websocket.close(code=4402, reason="Speaking quota exceeded")
        return

    max_call_sec = (
        MAX_LIVE_CALL_SECONDS
        if quota["is_unlimited"]
        else min(MAX_LIVE_CALL_SECONDS, max(15, int(quota["speaking_total_remaining_sec"])))
    )

    await websocket.accept()

    persona = get_persona(session.persona_id) or DAILY_PERSONAS[0]
    mission = with_topic(get_mission(persona, session.mission_id), session.focus_topic)
    dialogue_mode = getattr(session, "dialogue_mode", "mission") or "mission"
    learner_level = getattr(session, "learner_level", "B1") or "B1"
    target_reply_level = compute_target_reply_level(learner_level)
    recommended_vocab = get_recommended_vocab(target_reply_level, locale)
    voice_name = "Kore" if (session.voice_gender or "").lower() == "female" else "Puck"

    system_instruction = build_bilingual_live_instruction(
        persona=persona,
        mission=mission,
        dialogue_mode=dialogue_mode,
        learner_level=learner_level,
        target_reply_level=target_reply_level,
        learner_name=user.full_name or "",
        locale=locale,
        focus_topic=session.focus_topic,
    )

    try:
        import websockets
    except ImportError:
        await websocket.send_json({"type": "error", "message": "websockets package missing"})
        await websocket.close(code=1011)
        return

    upstream_url = f"{GEMINI_LIVE_WS_BASE}?key={api_key}"

    call_started_mono: float | None = None
    usage_totals = {
        "prompt_tokens": 0,
        "response_tokens": 0,
        "audio_in": 0,
        "text_in": 0,
        "audio_out": 0,
        "text_out": 0,
    }

    # Return the DB connection to the pool; a call can last minutes before the first saved turn.
    await db.commit()

    if user_id in _active_live_users:
        await _refuse_call(
            websocket,
            message="Sizda boshqa jonli suhbat ochiq. Avval uni yakunlang.",
            reason="LIVE_CALL_ALREADY_ACTIVE",
        )
        return
    _active_live_users.add(user_id)

    try:
        async with websockets.connect(
            upstream_url,
            max_size=16 * 1024 * 1024,
            ping_interval=20,
            ping_timeout=20,
        ) as upstream_ws:
            setup_msg = {
                "setup": {
                    "model": GEMINI_LIVE_MODEL,
                    "generationConfig": {
                        "responseModalities": ["AUDIO"],
                        "speechConfig": {
                            "voiceConfig": {
                                "prebuiltVoiceConfig": {
                                    "voiceName": voice_name,
                                }
                            }
                        },
                    },
                    "systemInstruction": {"parts": [{"text": system_instruction}]},
                    "realtimeInputConfig": {
                        "automaticActivityDetection": {
                            "disabled": False,
                            "startOfSpeechSensitivity": "START_SENSITIVITY_HIGH",
                            "endOfSpeechSensitivity": "END_SENSITIVITY_HIGH",
                            "prefixPaddingMs": 120,
                            "silenceDurationMs": 500,
                        }
                    },
                    "outputAudioTranscription": {},
                    "inputAudioTranscription": {},
                }
            }
            await upstream_ws.send(json.dumps(setup_msg))

            # Wait for setupComplete
            setup_raw = await asyncio.wait_for(upstream_ws.recv(), timeout=15.0)
            setup_data = json.loads(setup_raw if isinstance(setup_raw, str) else setup_raw.decode("utf-8"))
            if "setupComplete" not in setup_data:
                logger.warning("Unexpected Gemini Live setup response", extra={"keys": list(setup_data.keys())})

            call_started_mono = time.monotonic()

            await websocket.send_json(
                {
                    "type": "ready",
                    "voice": voice_name,
                    "persona_id": persona["id"],
                    "max_duration_sec": max_call_sec,
                    "remaining_minutes": quota["speaking_total_remaining_min"],
                }
            )

            # Trigger immediate warm bilingual greeting
            greeting_trigger = (
                "Start the conversation right now: greet the learner warmly in fluent Russian, then ask one engaging German question."
                if (locale or "uz").lower().startswith("ru")
                else "Starte das Gespräch jetzt freundlich auf Deutsch mit einer kurzen offenen Frage."
                if (locale or "uz").lower().startswith("de")
                else (
                    "Start the conversation right now: greet the learner warmly and naturally in fluent spoken Uzbek "
                    "(1 short lively sentence, friendly tone), then seamlessly ask your first engaging question in German."
                )
            )
            await upstream_ws.send(
                json.dumps(
                    {
                        "clientContent": {
                            "turns": [{"role": "user", "parts": [{"text": greeting_trigger}]}],
                            "turnComplete": True,
                        }
                    }
                )
            )

            user_buf: list[str] = []
            model_buf: list[str] = []

            async def browser_to_gemini() -> None:
                while True:
                    raw_msg = await websocket.receive_text()
                    try:
                        msg = json.loads(raw_msg)
                    except json.JSONDecodeError:
                        continue

                    if msg.get("type") == "end":
                        return

                    if "realtimeInput" in msg:
                        await upstream_ws.send(raw_msg)
                    elif isinstance(msg.get("text"), str) and msg["text"].strip():
                        txt = msg["text"].strip()
                        user_buf.append(txt)
                        await upstream_ws.send(
                            json.dumps(
                                {
                                    "clientContent": {
                                        "turns": [{"role": "user", "parts": [{"text": txt}]}],
                                        "turnComplete": True,
                                    }
                                }
                            )
                        )

            async def gemini_to_browser() -> None:
                async for raw_upstream in upstream_ws:
                    text_frame = (
                        raw_upstream
                        if isinstance(raw_upstream, str)
                        else raw_upstream.decode("utf-8", errors="ignore")
                    )
                    await websocket.send_text(text_frame)

                    try:
                        ev = json.loads(text_frame)
                    except json.JSONDecodeError:
                        continue

                    sc = ev.get("serverContent") or {}
                    in_tx = (sc.get("inputTranscription") or {}).get("text")
                    if in_tx:
                        user_buf.append(in_tx)

                    out_tx = (sc.get("outputTranscription") or {}).get("text")
                    if out_tx:
                        model_buf.append(out_tx)

                    # Capture real Gemini usageMetadata tokens for accurate Admin Unit Economics
                    um = ev.get("usageMetadata")
                    if isinstance(um, dict):
                        p_tok = int(um.get("promptTokenCount") or 0)
                        r_tok = int(um.get("responseTokenCount") or 0)
                        if p_tok > usage_totals["prompt_tokens"]:
                            usage_totals["prompt_tokens"] = p_tok
                        if r_tok > usage_totals["response_tokens"]:
                            usage_totals["response_tokens"] = r_tok
                        for d in um.get("promptTokensDetails") or []:
                            mod = str(d.get("modality") or "").upper()
                            cnt = int(d.get("tokenCount") or 0)
                            if "AUDIO" in mod and cnt > usage_totals["audio_in"]:
                                usage_totals["audio_in"] = cnt
                            elif "TEXT" in mod and cnt > usage_totals["text_in"]:
                                usage_totals["text_in"] = cnt
                        for d in um.get("responseTokensDetails") or []:
                            mod = str(d.get("modality") or "").upper()
                            cnt = int(d.get("tokenCount") or 0)
                            if "AUDIO" in mod and cnt > usage_totals["audio_out"]:
                                usage_totals["audio_out"] = cnt
                            elif "TEXT" in mod and cnt > usage_totals["text_out"]:
                                usage_totals["text_out"] = cnt

                    if sc.get("turnComplete"):
                        learner_text = " ".join("".join(user_buf).split()).strip()
                        model_text = " ".join("".join(model_buf).split()).strip()
                        user_buf.clear()
                        model_buf.clear()

                        if learner_text and model_text:
                            try:
                                used_words = _detect_vocab_usage(learner_text, recommended_vocab)
                                existing_vocab = list(session.used_vocab_json or [])
                                new_vocab = [w for w in used_words if w not in existing_vocab]
                                merged_vocab = existing_vocab + new_vocab
                                xp_delta = 15 + len(new_vocab) * 10
                                next_idx = int(session.turn_count or 0) + 1

                                turn_row = DailySpeakingTurn(
                                    session_id=session.id,
                                    user_id=user.id,
                                    turn_index=next_idx,
                                    learner_text_de=learner_text,
                                    persona_reaction_local=model_text,
                                    persona_reply_de=model_text,
                                    persona_reply_translation="",
                                    emotion=str(persona.get("default_emotion", "happy")),
                                    used_vocab_words_json=used_words,
                                    is_natural=True,
                                    corrected_de=learner_text,
                                    b2_upgrade_de=None,
                                    explanation_text="",
                                    issue_tag=None,
                                    xp_delta=xp_delta,
                                )
                                db.add(turn_row)
                                session.turn_count = next_idx
                                session.xp_earned = int(session.xp_earned or 0) + xp_delta
                                session.used_vocab_json = merged_vocab
                                await db.commit()

                                await websocket.send_json(
                                    {
                                        "type": "turn_saved",
                                        "turn_count": session.turn_count,
                                        "xp_earned": session.xp_earned,
                                        "xp_delta": xp_delta,
                                        "used_vocab_words": merged_vocab,
                                        "newly_earned_vocab": new_vocab,
                                    }
                                )
                            except Exception as exc:
                                await db.rollback()
                                logger.warning("Failed to persist live speaking turn", extra={"error": str(exc)})

            async def call_duration_watchdog() -> None:
                if max_call_sec >= 60:
                    await asyncio.sleep(max_call_sec - 30)
                    try:
                        await websocket.send_json(
                            {
                                "type": "time_warning",
                                "seconds_left": 30,
                                "message": "Suhbat yakunlanishiga 30 soniya qoldi.",
                            }
                        )
                    except Exception:
                        return
                    await asyncio.sleep(30)
                else:
                    await asyncio.sleep(max_call_sec)

                elapsed = int(time.monotonic() - (call_started_mono or time.monotonic()))
                try:
                    await websocket.send_json(
                        {
                            "type": "time_limit_reached",
                            "duration_sec": elapsed,
                            "message": (
                                "6 daqiqalik jonli sessiya yakunlandi. "
                                "Natijani ko'rib, yangi suhbat boshlashingiz mumkin."
                            ),
                        }
                    )
                except Exception:
                    pass

            t1 = asyncio.create_task(browser_to_gemini())
            t2 = asyncio.create_task(gemini_to_browser())
            t3 = asyncio.create_task(call_duration_watchdog())
            done, pending = await asyncio.wait({t1, t2, t3}, return_when=asyncio.FIRST_COMPLETED)
            for task in pending:
                task.cancel()
            for task in done:
                exc = task.exception()
                if exc and not isinstance(exc, (WebSocketDisconnect, asyncio.CancelledError)):
                    logger.info("Live WS task closed", extra={"error": str(exc)})
    except WebSocketDisconnect:
        pass
    except Exception as exc:
        logger.warning("Gemini Live WebSocket error", extra={"error": str(exc)})
        try:
            await websocket.send_json({"type": "error", "message": "Jonli ovozli aloqa uzildi."})
            await websocket.close(code=1011)
        except Exception:
            pass
    finally:
        try:
            if call_started_mono is not None:
                elapsed_sec = max(1, int(time.monotonic() - call_started_mono))
                try:
                    session.duration_sec = int(session.duration_sec or 0) + elapsed_sec
                    await deduct_speaking_overflow_bonus(db, user, elapsed_sec)

                    total_in = usage_totals["prompt_tokens"]
                    total_out = usage_totals["response_tokens"]
                    # If Gemini closed before emitting usageMetadata, estimate from 25 tok/sec baseline
                    if total_in == 0 and total_out == 0:
                        total_in = int(elapsed_sec * 12)
                        total_out = int(elapsed_sec * 13)

                    cost_tiyin = _compute_live_cost_tiyin(
                        audio_in=usage_totals["audio_in"],
                        text_in=usage_totals["text_in"],
                        audio_out=usage_totals["audio_out"],
                        text_out=usage_totals["text_out"],
                        total_in=total_in,
                        total_out=total_out,
                    )

                    await AnalyticsService(db).log_ai_request(
                        user.id,
                        AIRequestLogCreate(
                            trace_id=f"live:{session.id}",
                            module_code="daily_speaking",
                            model_name=GEMINI_LIVE_MODEL,
                            prompt_version="live_v2",
                            latency_ms=elapsed_sec * 1000,
                            input_tokens=total_in,
                            output_tokens=total_out,
                            estimated_cost_tiyin=cost_tiyin,
                            status="success",
                        ),
                    )
                    await db.commit()
                except Exception as fin_exc:
                    await db.rollback()
                    logger.warning("Failed to finalize live WS telemetry/quota", extra={"error": str(fin_exc)})
        finally:
            _active_live_users.discard(user_id)
