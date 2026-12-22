#!/usr/bin/env python3
"""Generate uniform, silence-trimmed, loudness-normalized audio for d01-14 v2 (15-20s standard)."""

from __future__ import annotations

import asyncio
import json
import math
import struct
import subprocess
import tempfile
import wave
from pathlib import Path

import edge_tts

ROOT_DIR = Path(__file__).resolve().parents[3]
OUT_AUDIO_DIR = ROOT_DIR / "marketing" / "video" / "public" / "audio"
OUT_TIMING_PATH = ROOT_DIR / "marketing" / "video" / "src" / "data" / "d01-14-timing.json"
FFMPEG_DIR = ROOT_DIR / "marketing" / "video" / "node_modules" / "@remotion" / "compositor-darwin-arm64"

FPS = 30
GAP_FRAMES = 6  # 0.20s natural tight pause (strictly <= 0.4s)

UZ_VOICE = "uz-UZ-SardorNeural"
DE_VOICE = "de-DE-KatjaNeural"

# Subtitles intentionally complement (do NOT repeat) the main card headline.
CLIPS = [
    {
        "id": "s1_uz",
        "scene": 1,
        "lang": "uz",
        "file": "d01-14-v2-s1-uz.wav",
        "text": "Nemischa uch yil o'qidingiz, kassir Hallo dedi.",
        "subtitle": "Uch yil o‘qidingiz, kassir esa bitta so‘z aytdi…",
        "rate": "+4%",
    },
    {
        "id": "s2_de_hallo",
        "scene": 2,
        "lang": "de",
        "file": "d01-14-v2-s2-de-hallo.wav",
        "text": "Hallo!",
        "subtitle": "Oddiy salomlashish — ammo…",
        "rate": "+0%",
    },
    {
        "id": "s2_uz",
        "scene": 2,
        "lang": "uz",
        "file": "d01-14-v2-s2-uz.wav",
        "text": "Siz esa joyingizda qotib qoldingiz.",
        "subtitle": "Siz esa joyingizda qotib qoldingiz.",
        "rate": "+4%",
    },
    {
        "id": "s3_uz",
        "scene": 3,
        "lang": "uz",
        "file": "d01-14-v2-s3-uz.wav",
        "text": "Boshda der, die, das, dativ, akkusativ aylanadi.",
        "subtitle": "Boshda butun grammatika aylanib ketadi…",
        "rate": "+4%",
    },
    {
        "id": "s4_de_tschuss",
        "scene": 4,
        "lang": "de",
        "file": "d01-14-v2-s4-de-tschuss.wav",
        "text": "Tschüss.",
        "subtitle": "Pichirlab aytilgan yagona so‘z…",
        "rate": "+0%",
    },
    {
        "id": "s4_uz",
        "scene": 4,
        "lang": "uz",
        "file": "d01-14-v2-s4-uz.wav",
        "text": "Va pichirlab do'kondan chiqib ketdingiz.",
        "subtitle": "Va tezda do‘kondan chiqib ketdingiz 😅",
        "rate": "+4%",
    },
    {
        "id": "s5_uz_tip",
        "scene": 5,
        "lang": "uz",
        "file": "d01-14-v2-s5-uz-tip.wav",
        "text": "Aslida shuni aytish kifoya:",
        "subtitle": "Aslida kassada shuni aytish kifoya:",
        "rate": "+4%",
    },
    {
        "id": "s5_de_tip",
        "scene": 5,
        "lang": "de",
        "file": "d01-14-v2-s5-de-tip.wav",
        "text": "Hallo! Mit Karte, bitte.",
        "subtitle": "Ma’nosi: «Salom! Karta bilan, iltimos.»",
        "rate": "-8%",
    },
    {
        "id": "s6_uz_outro",
        "scene": 6,
        "lang": "uz",
        "file": "d01-14-v2-s6-uz-outro.wav",
        "text": "Do'stga yuboring! doycha.uz",
        "subtitle": "",
        "rate": "+6%",
    },
]


def get_wav_metrics(path: Path) -> tuple[float, float, float]:
    with wave.open(str(path), "rb") as wf:
        frames = wf.getnframes()
        rate = wf.getframerate()
        raw = wf.readframes(frames)
    dur = frames / float(rate)
    count = len(raw) // 2
    if count == 0:
        return dur, 0.0, -96.0
    samples = struct.unpack(f"<{count}h", raw[: count * 2])
    peak = max(abs(s) for s in samples) / 32768.0
    rms = math.sqrt(sum((s / 32768.0) ** 2 for s in samples) / count)
    rms_db = 20.0 * math.log10(max(rms, 1e-5))
    return dur, peak, rms_db


def trim_silence_wav(path: Path, threshold: float = 0.015, max_inner_sec: float = 0.22, pad_sec: float = 0.025) -> None:
    """Trim leading/trailing silence and compress any internal silence longer than max_inner_sec."""
    with wave.open(str(path), "rb") as wf:
        params = wf.getparams()
        raw = wf.readframes(wf.getnframes())
    rate = params.framerate
    count = len(raw) // 2
    if count == 0:
        return
    samples = struct.unpack(f"<{count}h", raw[: count * 2])
    thresh_int = int(threshold * 32768.0)

    # Find first and last active sample
    first_idx = 0
    while first_idx < count and abs(samples[first_idx]) < thresh_int:
        first_idx += 1
    last_idx = count - 1
    while last_idx > first_idx and abs(samples[last_idx]) < thresh_int:
        last_idx -= 1

    pad = int(pad_sec * rate)
    start = max(0, first_idx - pad)
    end = min(count, last_idx + 1 + pad)

    # Compress internal silence runs > max_inner_sec
    max_silent = int(max_inner_sec * rate)
    out_samples: list[int] = []
    silent_run = 0
    for s in samples[start:end]:
        if abs(s) < thresh_int:
            silent_run += 1
            if silent_run <= max_silent:
                out_samples.append(s)
        else:
            silent_run = 0
            out_samples.append(s)

    packed = struct.pack(f"<{len(out_samples)}h", *out_samples)
    with wave.open(str(path), "wb") as wf:
        wf.setparams(params)
        wf.writeframes(packed)


async def synth_and_clean(clip: dict) -> Path:
    out_path = OUT_AUDIO_DIR / clip["file"]
    voice = DE_VOICE if clip["lang"] == "de" else UZ_VOICE
    with tempfile.TemporaryDirectory() as tmpdir:
        raw_mp3 = Path(tmpdir) / "raw.mp3"
        comm = edge_tts.Communicate(text=clip["text"], voice=voice, rate=clip["rate"])
        await comm.save(str(raw_mp3))

        proc = subprocess.run(
            [
                str(FFMPEG_DIR / "ffmpeg"),
                "-y",
                "-i",
                str(raw_mp3),
                "-af",
                "loudnorm=I=-16:TP=-1.5:LRA=9",
                "-ar",
                "48000",
                "-ac",
                "1",
                str(out_path),
            ],
            cwd=str(FFMPEG_DIR),
            capture_output=True,
            text=True,
            check=False,
        )
        if proc.returncode != 0 or not out_path.exists():
            raise RuntimeError(f"ffmpeg failed for {clip['id']}: {proc.stderr[-300:]}")
    trim_silence_wav(out_path)
    return out_path


async def main() -> None:
    OUT_AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    OUT_TIMING_PATH.parent.mkdir(parents=True, exist_ok=True)

    results = []
    for clip in CLIPS:
        out_path = await synth_and_clean(clip)
        dur, peak, rms_db = get_wav_metrics(out_path)
        print(f"OK {clip['id']}: {dur:.2f}s (peak={peak:.3f}, rms={rms_db:.1f} dBFS)")
        results.append(
            {
                "id": clip["id"],
                "scene": clip["scene"],
                "lang": clip["lang"],
                "file": clip["file"],
                "text": clip["text"],
                "subtitle": clip["subtitle"],
                "provider": f"edge-tts:{DE_VOICE if clip['lang'] == 'de' else UZ_VOICE}",
                "durationSec": round(dur, 3),
                "durationFrames": max(1, round(dur * FPS)),
                "peak": round(peak, 3),
                "rmsDb": round(rms_db, 1),
            }
        )

    # Start audio strictly at frame 0 (0-second start, zero end silence!)
    cursor_frame = 0
    for idx, item in enumerate(results):
        item["startFrame"] = cursor_frame
        item["endFrame"] = cursor_frame + item["durationFrames"]
        cursor_frame = item["endFrame"] + (GAP_FRAMES if idx < len(results) - 1 else 0)

    total_frames = results[-1]["endFrame"]

    scenes = {}
    for s_num in [1, 2, 3, 4, 5, 6]:
        s_clips = [c for c in results if c["scene"] == s_num]
        start = 0 if s_num == 1 else s_clips[0]["startFrame"] - (GAP_FRAMES // 2)
        end = total_frames if s_num == 6 else s_clips[-1]["endFrame"] + (GAP_FRAMES - GAP_FRAMES // 2)
        scenes[str(s_num)] = {
            "startFrame": start,
            "endFrame": end,
            "durationFrames": end - start,
            "durationSec": round((end - start) / FPS, 2),
            "clipIds": [c["id"] for c in s_clips],
        }

    total_sec = round(total_frames / FPS, 2)
    outro_sec = scenes["6"]["durationSec"]
    has_bgm = (OUT_AUDIO_DIR / "bgm.mp3").exists()

    payload = {
        "id": "d01-14",
        "fps": FPS,
        "width": 1080,
        "height": 1920,
        "totalFrames": total_frames,
        "totalSec": total_sec,
        "outroSec": outro_sec,
        "hasBgm": has_bgm,
        "clips": results,
        "scenes": scenes,
    }
    OUT_TIMING_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"\nTOTAL: {total_frames} frames = {total_sec:.2f}s | outro = {outro_sec:.2f}s | bgm = {has_bgm}")
    if not (10.0 <= total_sec <= 45.0):
        print(f"WARNING: totalSec {total_sec:.2f}s is outside 10-45s standard!")
    if outro_sec > 2.5:
        print(f"WARNING: outroSec {outro_sec:.2f}s exceeds 2.5s limit!")


if __name__ == "__main__":
    asyncio.run(main())
