"""Shared cached German Neural TTS synthesis helper (Azure Neural TTS + MinIO/S3 cache + fallback)."""

from __future__ import annotations

import base64
import hashlib
import re
import struct
from typing import Any
from xml.sax.saxutils import escape as xml_escape

import httpx

from app.core.config import get_settings
from app.core.errors import AppError
from app.core.storage import StorageService
from app.modules.practice.live_ai import strip_prompt_pii


def split_tts_chunks(text: str, max_len: int = 200) -> list[str]:
    """Split text into <=max_len chunks at sentence or word boundaries."""
    cleaned = " ".join(text.split())
    if len(cleaned) <= max_len:
        return [cleaned]
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", cleaned) if s.strip()]
    chunks: list[str] = []
    current = ""
    for sentence in sentences:
        if len(sentence) > max_len:
            if current:
                chunks.append(current)
                current = ""
            words = sentence.split(" ")
            part = ""
            for word in words:
                candidate = f"{part} {word}".strip() if part else word
                if len(candidate) <= max_len:
                    part = candidate
                else:
                    if part:
                        chunks.append(part)
                    part = word[:max_len]
            if part:
                chunks.append(part)
        else:
            candidate = f"{current} {sentence}".strip() if current else sentence
            if len(candidate) <= max_len:
                current = candidate
            else:
                if current:
                    chunks.append(current)
                current = sentence
    if current:
        chunks.append(current)
    return chunks or [cleaned[:max_len]]


async def synthesize_azure_neural_tts(
    text: str,
    *,
    api_key: str,
    region: str,
    voice: str,
    async_client_cls: Any = None,
) -> bytes:
    ssml = (
        f"<speak version='1.0' xml:lang='de-DE'>"
        f"<voice name='{xml_escape(voice)}'>{xml_escape(text)}</voice>"
        f"</speak>"
    )
    url = f"https://{region}.tts.speech.microsoft.com/cognitiveservices/v1"
    client_cls = async_client_cls or httpx.AsyncClient
    async with client_cls(timeout=15.0) as client:
        resp = await client.post(
            url,
            headers={
                "Ocp-Apim-Subscription-Key": api_key,
                "Content-Type": "application/ssml+xml",
                "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
                "User-Agent": "Sprachwerk-CoreAPI/1.0",
            },
            content=ssml.encode("utf-8"),
        )
    if resp.status_code != 200 or not resp.content:
        raise AppError(
            code="TTS_UPSTREAM_ERROR",
            message=f"Azure Neural TTS returned HTTP {resp.status_code}.",
            status_code=502,
        )
    return resp.content


async def synthesize_fallback_chunked_tts(text: str, *, async_client_cls: Any = None) -> bytes:
    chunks = split_tts_chunks(text, max_len=200)
    audio_parts: list[bytes] = []
    client_cls = async_client_cls or httpx.AsyncClient
    async with client_cls(timeout=15.0) as client:
        for chunk in chunks:
            try:
                resp = await client.get(
                    "https://translate.google.com/translate_tts",
                    params={
                        "ie": "UTF-8",
                        "tl": "de",
                        "client": "tw-ob",
                        "q": chunk,
                    },
                    headers={"User-Agent": "Mozilla/5.0"},
                )
            except httpx.HTTPError as exc:
                raise AppError(
                    code="TTS_UPSTREAM_ERROR",
                    message="Audio xizmatiga ulanib bo'lmadi.",
                    status_code=502,
                ) from exc
            if resp.status_code != 200 or not resp.content:
                raise AppError(
                    code="TTS_UPSTREAM_ERROR",
                    message="Nemischa audio yaratib bo'lmadi.",
                    status_code=502,
                )
            audio_parts.append(resp.content)
    return b"".join(audio_parts)


async def synthesize_cached_german_tts(text: str, *, async_client_cls: Any = None) -> tuple[bytes, str, str]:
    """Synthesize or fetch cached German MP3 bytes. Returns (audio_bytes, cache_status, provider_name)."""
    cleaned_text = strip_prompt_pii(text).strip()
    if not cleaned_text:
        raise AppError(code="EMPTY_TTS_TEXT", message="Audio matni bo'sh.", status_code=400)

    settings = get_settings()
    voice_name = (settings.AZURE_TTS_VOICE or "de-DE-KatjaNeural").strip()
    text_hash = hashlib.sha256(cleaned_text.encode("utf-8")).hexdigest()
    cache_key = f"tts_cache/de/{voice_name}/{text_hash}.mp3"

    storage = StorageService()
    cached_bytes = storage.get_bytes(cache_key)
    if cached_bytes:
        return cached_bytes, "HIT", "s3-cache"

    audio_bytes: bytes | None = None
    provider_name = "fallback-tts"
    azure_key = (settings.AZURE_SPEECH_KEY or "").strip()
    if azure_key:
        try:
            audio_bytes = await synthesize_azure_neural_tts(
                cleaned_text,
                api_key=azure_key,
                region=(settings.AZURE_SPEECH_REGION or "germanywestcentral").strip(),
                voice=voice_name,
                async_client_cls=async_client_cls,
            )
            provider_name = "azure-neural-tts"
        except AppError:
            audio_bytes = None

    if audio_bytes is None:
        audio_bytes = await synthesize_fallback_chunked_tts(cleaned_text, async_client_cls=async_client_cls)
        provider_name = "fallback-tts"

    storage.upload_bytes(cache_key, audio_bytes, content_type="audio/mpeg")
    return audio_bytes, "MISS", provider_name


def _pcm24k_to_wav(pcm_bytes: bytes, sample_rate: int = 24000) -> bytes:
    """Wrap raw 16-bit mono PCM audio in a standard 44-byte RIFF/WAVE header."""
    num_channels = 1
    bits_per_sample = 16
    byte_rate = sample_rate * num_channels * (bits_per_sample // 8)
    block_align = num_channels * (bits_per_sample // 8)
    data_size = len(pcm_bytes)
    header = struct.pack(
        "<4sI4s4sIHHIIHH4sI",
        b"RIFF",
        36 + data_size,
        b"WAVE",
        b"fmt ",
        16,
        1,
        num_channels,
        sample_rate,
        byte_rate,
        block_align,
        bits_per_sample,
        b"data",
        data_size,
    )
    return header + pcm_bytes


async def synthesize_gemini_bilingual_tts(
    text: str,
    *,
    api_key: str,
    voice_name: str,
    async_client_cls: Any = None,
) -> bytes:
    """Synthesize natural bilingual Uzbek/Russian + German speech via Gemini 2.5 Flash TTS."""
    url = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        "gemini-2.5-flash-preview-tts:generateContent"
    )
    payload = {
        "contents": [{"parts": [{"text": text}]}],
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
    client_cls = async_client_cls or httpx.AsyncClient
    async with client_cls(timeout=25.0) as client:
        resp = await client.post(url, headers={"x-goog-api-key": api_key}, json=payload)

    if resp.status_code != 200:
        raise AppError(
            code="TTS_UPSTREAM_ERROR",
            message=f"Gemini TTS returned HTTP {resp.status_code}.",
            status_code=502,
        )

    try:
        data = resp.json()
        part = data["candidates"][0]["content"]["parts"][0]["inlineData"]
        pcm_bytes = base64.b64decode(part["data"])
    except (KeyError, IndexError, ValueError, TypeError) as exc:
        raise AppError(
            code="TTS_UPSTREAM_ERROR",
            message="Gemini TTS audio ma'lumoti noto'g'ri formatda.",
            status_code=502,
        ) from exc

    if not pcm_bytes:
        raise AppError(
            code="TTS_UPSTREAM_ERROR",
            message="Gemini TTS bo'sh audio qaytardi.",
            status_code=502,
        )

    return _pcm24k_to_wav(pcm_bytes, sample_rate=24000)


async def synthesize_cached_bilingual_tts(
    text: str,
    *,
    voice_gender: str = "male",
    async_client_cls: Any = None,
) -> tuple[bytes, str, str, str]:
    """Synthesize or fetch cached bilingual (Uzbek/Russian + German) audio.

    Returns (audio_bytes, media_type, cache_status, provider_name).
    """
    cleaned_text = strip_prompt_pii(text).strip()
    if not cleaned_text:
        raise AppError(code="EMPTY_TTS_TEXT", message="Audio matni bo'sh.", status_code=400)

    settings = get_settings()
    voice_name = "Kore" if (voice_gender or "").lower() == "female" else "Puck"
    text_hash = hashlib.sha256(cleaned_text.encode("utf-8")).hexdigest()
    cache_key = f"tts_cache/bilingual/{voice_name}/{text_hash}.wav"

    storage = StorageService()
    cached_bytes = storage.get_bytes(cache_key)
    if cached_bytes:
        return cached_bytes, "audio/wav", "HIT", "s3-cache"

    gemini_key = (settings.GEMINI_API_KEY or "").strip()
    if gemini_key:
        try:
            wav_bytes = await synthesize_gemini_bilingual_tts(
                cleaned_text,
                api_key=gemini_key,
                voice_name=voice_name,
                async_client_cls=async_client_cls,
            )
            storage.upload_bytes(cache_key, wav_bytes, content_type="audio/wav")
            return wav_bytes, "audio/wav", "MISS", "gemini-tts"
        except (AppError, httpx.HTTPError):
            pass

    audio_bytes = await synthesize_fallback_chunked_tts(cleaned_text, async_client_cls=async_client_cls)
    return audio_bytes, "audio/mpeg", "MISS", "fallback-tts"
