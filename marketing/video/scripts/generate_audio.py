#!/usr/bin/env python3
"""Generate clean TTS voiceover clips for d01-09 without reading or printing .env secrets."""

from __future__ import annotations

import asyncio
import base64
import json
import os
import sys
import wave
from pathlib import Path
from xml.sax.saxutils import escape as xml_escape

import httpx

ROOT_DIR = Path(__file__).resolve().parents[3]
CORE_API_DIR = ROOT_DIR / "services" / "core-api"
OUT_AUDIO_DIR = ROOT_DIR / "marketing" / "video" / "public" / "audio"
OUT_TIMING_PATH = ROOT_DIR / "marketing" / "video" / "src" / "data" / "d01-09-timing.json"

FPS = 30
GAP_SEC = 0.30

sys.path.insert(0, str(CORE_API_DIR))
os.chdir(CORE_API_DIR)

from app.core.config import get_settings  # noqa: E402
from app.modules.practice.tts_helper import _pcm24k_to_wav  # noqa: E402

CLIPS = [
    {
        "id": "s1_uz",
        "scene": 1,
        "lang": "uz",
        "file": "d01-09-s1-uz.wav",
        "text": "“Menga sovuq”ni nemischada “Ich bin kalt” demang!",
        "subtitle": "«Menga sovuq»ni «Ich bin kalt» demang!",
        "tts_prompt": (
            "Read the following Uzbek sentence naturally, energetically, and clearly like a short-form teacher. "
            "Pronounce the German phrase 'Ich bin kalt' with an authentic German accent. "
            "Return only the spoken sentence:\n\n"
            "Menga sovuqni nemischada Ich bin kalt demang!"
        ),
    },
    {
        "id": "s2_de_wrong",
        "scene": 2,
        "lang": "de",
        "file": "d01-09-s2-de-wrong.wav",
        "text": "Ich bin kalt.",
        "subtitle": "❌ Ich bin kalt.",
        "rate": "+0%",
        "tts_prompt": "Pronounce clearly in standard German (de-DE), normal pace:\n\nIch bin kalt.",
    },
    {
        "id": "s2_uz",
        "scene": 2,
        "lang": "uz",
        "file": "d01-09-s2-uz.wav",
        "text": "“Ich bin kalt” — bu “men sovuqqon, hissiyotsiz odamman” degani.",
        "subtitle": "Bu «men sovuqqon, hissiyotsiz odamman» degani.",
        "tts_prompt": (
            "Read the following Uzbek sentence clearly and warmly, with a slight playful smile on the literal meaning. "
            "Pronounce 'Ich bin kalt' accurately in German. Return only the spoken sentence:\n\n"
            "Ich bin kalt — bu men sovuqqon, hissiyotsiz odamman degani."
        ),
    },
    {
        "id": "s3_uz",
        "scene": 3,
        "lang": "uz",
        "file": "d01-09-s3-uz.wav",
        "text": "To‘g‘risi — “Mir ist kalt”.",
        "subtitle": "To‘g‘risi — ✅ Mir ist kalt.",
        "tts_prompt": (
            "Read the following short Uzbek phrase clearly and confidently. "
            "Pronounce 'Mir ist kalt' accurately in German. Return only the spoken phrase:\n\n"
            "To'g'risi — Mir ist kalt."
        ),
    },
    {
        "id": "s3_de_normal",
        "scene": 3,
        "lang": "de",
        "file": "d01-09-s3-de-normal.wav",
        "text": "Mir ist kalt.",
        "subtitle": "✅ Mir ist kalt. (oddiy)",
        "rate": "+0%",
        "tts_prompt": "Pronounce clearly in standard German (de-DE), natural normal speaking pace:\n\nMir ist kalt.",
    },
    {
        "id": "s3_de_slow",
        "scene": 3,
        "lang": "de",
        "file": "d01-09-s3-de-slow.wav",
        "text": "Mir ist kalt.",
        "subtitle": "✅ Mir ist kalt. (sekin · takrorlang)",
        "rate": "-28%",
        "tts_prompt": (
            "Pronounce very slowly and clearly in standard German (de-DE) for a beginner repeating after you, "
            "with slight separation between each word:\n\nMir ... ist ... kalt."
        ),
    },
    {
        "id": "s4_uz",
        "scene": 4,
        "lang": "uz",
        "file": "d01-09-s4-uz.wav",
        "text": "Xuddi shunday, “menga issiq” deyish uchun:",
        "subtitle": "Xuddi shunday, «menga issiq»:",
        "tts_prompt": (
            "Read the following short Uzbek sentence warmly and clearly. Return only the spoken sentence:\n\n"
            "Xuddi shunday, menga issiq deyish uchun:"
        ),
    },
    {
        "id": "s4_de",
        "scene": 4,
        "lang": "de",
        "file": "d01-09-s4-de.wav",
        "text": "Mir ist warm.",
        "subtitle": "✅ Mir ist warm.",
        "rate": "-10%",
        "tts_prompt": "Pronounce clearly in standard German (de-DE), slightly slow and crisp for a learner:\n\nMir ist warm.",
    },
    {
        "id": "s5_uz",
        "scene": 5,
        "lang": "uz",
        "file": "d01-09-s5-uz.wav",
        "text": "Saqlab qo‘ying! Gapirishni doycha.uz bilan mashq qiling.",
        "subtitle": "Saqlab qo‘ying! Gapirishni doycha.uz bilan mashq qiling.",
        "tts_prompt": (
            "Read the following short Uzbek call-to-action warmly, clearly, and enthusiastically. "
            "Pronounce 'doycha.uz' as 'doycha nuqta uz'. Return only the spoken text:\n\n"
            "Saqlab qo'ying! Gapirishni doycha nuqta uz bilan mashq qiling."
        ),
    },
]


def get_wav_duration_sec(path: Path) -> float:
    with wave.open(str(path), "rb") as wf:
        frames = wf.getnframes()
        rate = wf.getframerate()
        return frames / float(rate)


async def synth_azure_wav(
    text: str,
    *,
    api_key: str,
    region: str,
    voice: str,
    rate: str = "+0%",
) -> bytes:
    ssml = (
        f"<speak version='1.0' xml:lang='de-DE'>"
        f"<voice name='{xml_escape(voice)}'>"
        f"<prosody rate='{xml_escape(rate)}'>{xml_escape(text)}</prosody>"
        f"</voice></speak>"
    )
    url = f"https://{region}.tts.speech.microsoft.com/cognitiveservices/v1"
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(
            url,
            headers={
                "Ocp-Apim-Subscription-Key": api_key,
                "Content-Type": "application/ssml+xml",
                "X-Microsoft-OutputFormat": "riff-24khz-16bit-mono-pcm",
                "User-Agent": "doycha-video-builder/1.0",
            },
            content=ssml.encode("utf-8"),
        )
    if resp.status_code != 200 or not resp.content:
        raise RuntimeError(f"Azure TTS HTTP {resp.status_code}")
    return resp.content


async def synth_gemini_wav(prompt: str, *, api_key: str, voice_name: str = "Puck") -> bytes:
    url = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        "gemini-2.5-flash-preview-tts:generateContent"
    )
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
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
    }
    async with httpx.AsyncClient(timeout=40.0) as client:
        resp = await client.post(
            url,
            headers={"x-goog-api-key": api_key, "Content-Type": "application/json"},
            json=payload,
        )
    if resp.status_code != 200:
        raise RuntimeError(f"Gemini TTS HTTP {resp.status_code}: {resp.text[:200]}")
    data = resp.json()
    part = data["candidates"][0]["content"]["parts"][0]["inlineData"]
    pcm_bytes = base64.b64decode(part["data"])
    if not pcm_bytes:
        raise RuntimeError("Gemini TTS returned empty audio")
    return _pcm24k_to_wav(pcm_bytes, sample_rate=24000)


async def main() -> None:
    settings = get_settings()
    azure_key = (settings.AZURE_SPEECH_KEY or "").strip()
    azure_region = (settings.AZURE_SPEECH_REGION or "germanywestcentral").strip()
    azure_voice = (settings.AZURE_TTS_VOICE or "de-DE-KatjaNeural").strip()
    gemini_key = (settings.GEMINI_API_KEY or "").strip()

    print(
        f"Provider availability: azure={'yes' if bool(azure_key) else 'no'}, "
        f"gemini={'yes' if bool(gemini_key) else 'no'}"
    )
    if not azure_key and not gemini_key:
        print("ERROR: Neither AZURE_SPEECH_KEY nor GEMINI_API_KEY is configured.", file=sys.stderr)
        sys.exit(2)

    OUT_AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    OUT_TIMING_PATH.parent.mkdir(parents=True, exist_ok=True)

    results = []
    for clip in CLIPS:
        out_path = OUT_AUDIO_DIR / clip["file"]
        provider = None
        if out_path.exists() and out_path.stat().st_size > 1000:
            provider = "cached-wav"
            dur = get_wav_duration_sec(out_path)
            print(f"SKIP (exists) {clip['id']}: {clip['file']} ({dur:.2f}s)")
        elif clip["lang"] == "de" and azure_key:
            try:
                wav = await synth_azure_wav(
                    clip["text"],
                    api_key=azure_key,
                    region=azure_region,
                    voice=azure_voice,
                    rate=clip.get("rate", "+0%"),
                )
                out_path.write_bytes(wav)
                provider = f"azure:{azure_voice}"
            except Exception as exc:
                print(f"Azure failed for {clip['id']} ({exc}), falling back to Gemini...")

        if provider is None:
            if not gemini_key:
                raise RuntimeError(f"No available provider for {clip['id']}")
            voice = "Kore" if clip["lang"] == "de" else "Puck"
            last_err = None
            for attempt in range(4):
                try:
                    wav = await synth_gemini_wav(
                        clip["tts_prompt"], api_key=gemini_key, voice_name=voice
                    )
                    out_path.write_bytes(wav)
                    provider = f"gemini:{voice}"
                    break
                except Exception as exc:
                    last_err = exc
                    wait_sec = 25 if "429" in str(exc) else 3 * (attempt + 1)
                    print(f"Retry {attempt + 1}/4 for {clip['id']} after {wait_sec}s: {str(exc)[:120]}")
                    await asyncio.sleep(wait_sec)
            if provider is None:
                raise RuntimeError(f"Gemini failed for {clip['id']}: {last_err}")
            # Gentle pacing for Gemini TTS 3 RPM limit
            await asyncio.sleep(22)

        if provider != "cached-wav":
            dur = get_wav_duration_sec(out_path)
            print(f"OK {clip['id']}: {clip['file']} ({dur:.2f}s) via {provider}")
        results.append(
            {
                "id": clip["id"],
                "scene": clip["scene"],
                "lang": clip["lang"],
                "file": clip["file"],
                "text": clip["text"],
                "subtitle": clip["subtitle"],
                "provider": provider,
                "durationSec": round(dur, 3),
                "durationFrames": max(1, round(dur * FPS)),
            }
        )

    # Compute sequential timeline with breathing gaps
    gap_frames = round(GAP_SEC * FPS)
    cursor_frame = 6  # tiny 0.2s lead-in so hook text appears first
    for item in results:
        item["startFrame"] = cursor_frame
        item["endFrame"] = cursor_frame + item["durationFrames"]
        cursor_frame = item["endFrame"] + gap_frames

    # Scene boundaries
    scenes = {}
    for s_num in [1, 2, 3, 4, 5]:
        s_clips = [c for c in results if c["scene"] == s_num]
        start = 0 if s_num == 1 else s_clips[0]["startFrame"] - (gap_frames // 2)
        end = s_clips[-1]["endFrame"] + (gap_frames // 2)
        if s_num == 5:
            end += round(0.75 * FPS)  # extra hold on brand outro
        scenes[str(s_num)] = {
            "startFrame": start,
            "endFrame": end,
            "durationFrames": end - start,
            "clipIds": [c["id"] for c in s_clips],
        }

    total_frames = scenes["5"]["endFrame"]
    has_bgm = (OUT_AUDIO_DIR / "bgm.mp3").exists()

    payload = {
        "id": "d01-09",
        "fps": FPS,
        "width": 1080,
        "height": 1920,
        "totalFrames": total_frames,
        "totalSec": round(total_frames / FPS, 2),
        "hasBgm": has_bgm,
        "clips": results,
        "scenes": scenes,
    }
    OUT_TIMING_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote timing manifest: {OUT_TIMING_PATH} (total {total_frames} frames = {total_frames / FPS:.2f}s, bgm={has_bgm})")


if __name__ == "__main__":
    asyncio.run(main())
