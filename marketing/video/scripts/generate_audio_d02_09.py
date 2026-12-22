#!/usr/bin/env python3
"""Generate trimmed, loudness-normalized audio and the timing manifest for d02-09."""

from __future__ import annotations

import asyncio
import json

import generate_audio_d01_14 as base

OUT_TIMING_PATH = base.OUT_TIMING_PATH.with_name("d02-09-timing.json")
KATJA = "de-DE-KatjaNeural"
CONRAD = "de-DE-ConradNeural"
SARDOR = base.UZ_VOICE
GAP = base.GAP_FRAMES

# id, scene, voice, spoken text, subtitle, rate
CLIPS = [
    ("s1_de", 1, KATJA, "Wie geht's?", "Javobga faqat «gut» demang!", "+0%"),
    ("s1_uz", 1, SARDOR, "Har safar gut deb javob berasizmi?", "Javobingiz doim bir xilmi?", "+4%"),
    ("s2_uz", 2, SARDOR, "Mana uchta jonli javob.", "«gut» xato emas, lekin jonliroqlari bor", "+4%"),
    ("s3_de", 3, KATJA, "Super!", "Zo‘r!", "+0%"),
    ("s3_uz", 3, SARDOR, "Zo'r!", "Zo‘r!", "+0%"),
    ("s3_rep", 3, KATJA, "Super!", "Ovoz chiqarib takrorlang", "-18%"),
    ("s4_de", 4, KATJA, "Es geht.", "O‘rtacha, bo‘ladi", "-6%"),
    ("s4_uz", 4, SARDOR, "O'rtacha, bo'ladi.", "O‘rtacha, bo‘ladi", "+4%"),
    ("s4_rep", 4, KATJA, "Es geht.", "Ovoz chiqarib takrorlang", "-18%"),
    ("s5_de", 5, KATJA, "Nicht so gut.", "Unchalik yaxshi emas", "-6%"),
    ("s5_uz", 5, SARDOR, "Unchalik yaxshi emas.", "Unchalik yaxshi emas", "+4%"),
    ("s5_rep", 5, KATJA, "Nicht so gut.", "Ovoz chiqarib takrorlang", "-18%"),
    ("s6_de_a", 6, KATJA, "Hallo! Wie geht's?", "Endi suhbatda sinaymiz", "+0%"),
    ("s6_de_b", 6, CONRAD, "Es geht. Und dir?", "Endi suhbatda sinaymiz", "-4%"),
    ("s6_uz", 6, SARDOR, "Senda-chi, deb so'rashni unutmang.", "«Senda-chi?» deb so‘rashni unutmang", "+4%"),
    ("s7_uz", 7, SARDOR, "Javobingizni nemischa yozing!", "", "+6%"),
]


async def main() -> None:
    clips = []
    cursor = 0
    for cid, scene, voice, text, subtitle, rate in CLIPS:
        lang = voice[:2]
        if lang == "de":
            base.DE_VOICE = voice  # synth_and_clean picks the voice by language
        clip = {"id": cid, "scene": scene, "lang": lang, "text": text, "subtitle": subtitle, "rate": rate}
        clip["file"] = f"d02-09-{cid.replace('_', '-')}.wav"
        dur, peak, rms = base.get_wav_metrics(await base.synth_and_clean(clip))
        frames = max(1, round(dur * base.FPS))
        clip.update(
            provider=f"edge-tts:{voice}", durationSec=round(dur, 3), durationFrames=frames,
            peak=round(peak, 3), rmsDb=round(rms, 1), startFrame=cursor, endFrame=cursor + frames,
        )
        cursor += frames + GAP
        clips.append(clip)
        print(f"{cid}: {dur:.2f}s peak={peak:.2f} rms={rms:.1f}")

    total = clips[-1]["endFrame"]
    starts = {}
    for c in clips:
        starts.setdefault(c["scene"], c["startFrame"] - (GAP // 2 if c["scene"] > 1 else 0))
    scenes = {str(s): {"startFrame": f, "endFrame": starts.get(s + 1, total)} for s, f in starts.items()}
    outro = (total - starts[7]) / base.FPS
    payload = {
        "id": "d02-09", "fps": base.FPS, "width": 1080, "height": 1920, "totalFrames": total,
        "totalSec": round(total / base.FPS, 2), "outroSec": round(outro, 2), "clips": clips, "scenes": scenes,
    }
    OUT_TIMING_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"TOTAL {payload['totalSec']}s, outro {payload['outroSec']}s")


if __name__ == "__main__":
    asyncio.run(main())
