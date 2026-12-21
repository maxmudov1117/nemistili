"""AI-powered Mock Exam generator for Lesen, Hören, Schreiben, and Sprechen."""

from __future__ import annotations

import json
import re
from typing import Any

import httpx

from app.core.config import get_settings
from app.core.logging import get_logger

logger = get_logger("sprachwerk.admin_cms.mock_generator")


def _extract_json(text: str) -> dict[str, Any] | None:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    try:
        data = json.loads(cleaned)
        return data if isinstance(data, dict) else None
    except Exception:
        match = re.search(r"\{[\s\S]*\}", cleaned)
        if not match:
            return None
        try:
            data = json.loads(match.group(0))
            return data if isinstance(data, dict) else None
        except Exception:
            return None


def _build_fallback(module_code: str, cefr_code: str, topic: str) -> dict[str, Any]:
    clean_topic = topic.strip() or "Alltag und Beruf in Deutschland"
    slug_part = re.sub(r"[^a-z0-9]+", "-", clean_topic.lower()).strip("-")[:18] or "mock"

    if module_code == "lesen":
        return {
            "source": "fallback",
            "title": f"{cefr_code} Lesen: {clean_topic}",
            "prompt_json": {
                "mock_pack": True,
                "category": "Alltag",
                "passageDe": (
                    f"Das Thema „{clean_topic}“ spielt für viele Menschen in Deutschland eine immer wichtigere Rolle. "
                    f"Wer sich frühzeitig informiert und verschiedene Angebote vergleicht, kann im Alltag deutlich Zeit und Kosten sparen. "
                    f"Experten empfehlen außerdem, offizielle Beratungsstellen zu nutzen und wichtige Termine rechtzeitig schriftlich zu bestätigen. "
                    f"So lassen sich Missverständnisse vermeiden und neue Chancen gezielt nutzen."
                ),
                "questions": [
                    {
                        "id": f"l-{slug_part}-q1",
                        "type": "mc",
                        "promptDe": "Was empfehlen Experten laut Text?",
                        "options": [
                            {"id": "a", "label": "Offizielle Beratungsstellen zu nutzen"},
                            {"id": "b", "label": "Alle Termine ohne Bestätigung zu ignorieren"},
                            {"id": "c", "label": "Informationen niemals zu vergleichen"},
                        ],
                        "correctAnswer": "a",
                        "explanationUz": "Matnda rasmiy maslahat markazlaridan foydalanish tavsiya etilgan.",
                    },
                    {
                        "id": f"l-{slug_part}-q2",
                        "type": "tf",
                        "promptDe": "Laut Text kann man durch gute Information Zeit und Kosten sparen.",
                        "correctAnswer": "richtig",
                        "explanationUz": "«deutlich Zeit und Kosten sparen» — vaqt va mablag‘ni tejash mumkinligi aytilgan.",
                    },
                    {
                        "id": f"l-{slug_part}-q3",
                        "type": "fill",
                        "promptDe": "Ergänzen Sie die Konjunktion: Man vergleicht Angebote, ___ man Geld sparen möchte.",
                        "correctAnswer": "weil",
                        "explanationUz": "Sabab bildiruvchi ergash gap bog‘lovchisi: «weil».",
                    },
                ],
            },
        }

    if module_code == "hoeren":
        return {
            "source": "fallback",
            "title": f"{cefr_code} Hören: {clean_topic}",
            "prompt_json": {
                "mock_pack": True,
                "speakerNote": "Durchsage · Info-Hotline",
                "audioScriptDe": (
                    f"Guten Tag! Hier ist die Informationsansage zum Thema {clean_topic}. "
                    "Die nächste kostenlose Beratung findet am Donnerstag um fünfzehn Uhr im Raum dreihundertzwölf statt. "
                    "Bitte melden Sie sich bis Mittwochabend telefonisch oder online an. Vielen Dank für Ihren Anruf."
                ),
                "maxReplays": 2,
                "questions": [
                    {
                        "id": f"h-{slug_part}-q1",
                        "type": "mc",
                        "promptDe": "Wann findet die kostenlose Beratung statt?",
                        "options": [
                            {"id": "a", "label": "Am Dienstag um 10 Uhr"},
                            {"id": "b", "label": "Am Donnerstag um 15 Uhr"},
                            {"id": "c", "label": "Am Freitag um 18 Uhr"},
                        ],
                        "correctAnswer": "b",
                        "explanationUz": "E’londa payshanba soat 15:00 da («am Donnerstag um fünfzehn Uhr») deb aytilgan.",
                    },
                    {
                        "id": f"h-{slug_part}-q2",
                        "type": "tf",
                        "promptDe": "Man muss sich bis Mittwochabend anmelden.",
                        "options": [
                            {"id": "richtig", "label": "Richtig"},
                            {"id": "falsch", "label": "Falsch"},
                        ],
                        "correctAnswer": "richtig",
                        "explanationUz": "Chorshanba kechqurungacha ro‘yxatdan o‘tish so‘ralgan.",
                    },
                ],
            },
        }

    if module_code == "schreiben":
        return {
            "source": "fallback",
            "title": f"{cefr_code} Schreiben: {clean_topic}",
            "prompt_json": {
                "mock_pack": True,
                "promptDe": (
                    f"Schreiben Sie einen Beitrag oder eine E-Mail zum Thema „{clean_topic}“. "
                    "Gehen Sie dabei klar und strukturiert auf alle drei Leitpunkte ein."
                ),
                "leitpunkte": [
                    "Beschreiben Sie Ihre eigene Erfahrung oder Meinung zu diesem Thema.",
                    "Nennen Sie mindestens zwei Vor- oder Nachteile.",
                    "Machen Sie einen konkreten Vorschlag für die Zukunft.",
                ],
                "minWords": 80 if cefr_code in {"A2", "B1"} else 140,
            },
        }

    # sprechen
    return {
        "source": "fallback",
        "title": f"{cefr_code} Sprechen: {clean_topic}",
        "prompt_json": {
            "mock_pack": True,
            "introDe": (
                f"Guten Tag! In unserer {cefr_code}-Prüfungssimulation sprechen wir heute über das Thema "
                f"„{clean_topic}“. Bitte stellen Sie zunächst Ihre Meinung dazu kurz vor."
            ),
            "leitpunkte": [
                "Eigene Erfahrung kurz schildern",
                "Argumente für und gegen abwägen",
                "Gemeinsamen Vorschlag oder Fazit formulieren",
            ],
        },
    }


def _build_prompt(module_code: str, cefr_code: str, topic: str, instructions: str) -> str:
    extra = f"\nZusätzliche Hinweise: {instructions.strip()}" if instructions.strip() else ""
    if module_code == "lesen":
        return (
            f"Create an original German {cefr_code} Goethe/telc-style Lesen task about: '{topic}'.{extra}\n"
            "Return STRICT JSON ONLY (no markdown):\n"
            "{\n"
            '  "title": "Short title in German",\n'
            '  "prompt_json": {\n'
            '    "mock_pack": true,\n'
            '    "category": "Single German category word",\n'
            '    "passageDe": "Original 75-105 word German text appropriate for CEFR level",\n'
            '    "questions": [\n'
            '      {"id": "q1", "type": "mc", "promptDe": "...", "options": [{"id": "a", "label": "..."}, {"id": "b", "label": "..."}, {"id": "c", "label": "..."}], "correctAnswer": "b", "explanationUz": "Short Uzbek explanation"},\n'
            '      {"id": "q2", "type": "tf", "promptDe": "...", "correctAnswer": "richtig", "explanationUz": "Short Uzbek explanation"},\n'
            '      {"id": "q3", "type": "fill", "promptDe": "Sentence with ___ blank", "correctAnswer": "singleword", "explanationUz": "Short Uzbek explanation"}\n'
            "    ]\n"
            "  }\n"
            "}\n"
            "Note: tf correctAnswer must be strictly 'richtig' or 'falsch'. mc correctAnswer must be 'a', 'b', or 'c'."
        )

    if module_code == "hoeren":
        return (
            f"Create an original German {cefr_code} Goethe/telc-style Hören task about: '{topic}'.{extra}\n"
            "Return STRICT JSON ONLY (no markdown):\n"
            "{\n"
            '  "title": "Short title in German",\n'
            '  "prompt_json": {\n'
            '    "mock_pack": true,\n'
            '    "speakerNote": "Durchsage · Radio / Bahnhof / Praxis",\n'
            '    "audioScriptDe": "Natural spoken German announcement or short monologue, 55-85 words",\n'
            '    "maxReplays": 2,\n'
            '    "questions": [\n'
            '      {"id": "q1", "type": "mc", "promptDe": "...", "options": [{"id": "a", "label": "..."}, {"id": "b", "label": "..."}, {"id": "c", "label": "..."}], "correctAnswer": "b", "explanationUz": "Short Uzbek explanation"},\n'
            '      {"id": "q2", "type": "tf", "promptDe": "...", "options": [{"id": "richtig", "label": "Richtig"}, {"id": "falsch", "label": "Falsch"}], "correctAnswer": "falsch", "explanationUz": "Short Uzbek explanation"}\n'
            "    ]\n"
            "  }\n"
            "}"
        )

    if module_code == "schreiben":
        min_w = 80 if cefr_code in {"A2", "B1"} else 140
        return (
            f"Create an original German {cefr_code} Goethe/telc-style Schreiben task about: '{topic}'.{extra}\n"
            "Return STRICT JSON ONLY (no markdown):\n"
            "{\n"
            '  "title": "Short title in German",\n'
            '  "prompt_json": {\n'
            '    "mock_pack": true,\n'
            '    "promptDe": "Clear exam writing prompt in German",\n'
            '    "leitpunkte": ["Point 1 in German", "Point 2 in German", "Point 3 in German"],\n'
            f'    "minWords": {min_w}\n'
            "  }\n"
            "}"
        )

    return (
        f"Create an original German {cefr_code} Goethe/telc-style Sprechen exam simulation topic about: '{topic}'.{extra}\n"
        "Return STRICT JSON ONLY (no markdown):\n"
        "{\n"
        '  "title": "Short German exam topic title",\n'
        '  "prompt_json": {\n'
        '    "mock_pack": true,\n'
        '    "introDe": "Polite examiner opening question in German (2 sentences)",\n'
        '    "leitpunkte": ["Point 1 in German", "Point 2 in German", "Point 3 in German"]\n'
        "  }\n"
        "}"
    )


async def generate_mock_with_ai(
    module_code: str,
    cefr_code: str,
    topic: str,
    instructions: str = "",
) -> dict[str, Any]:
    norm_mod = (module_code or "lesen").strip().lower()
    if norm_mod == "horen":
        norm_mod = "hoeren"
    if norm_mod not in {"lesen", "hoeren", "schreiben", "sprechen"}:
        norm_mod = "lesen"

    norm_cefr = (cefr_code or "B1").strip().upper()
    if norm_cefr not in {"A2", "B1", "B2", "C1"}:
        norm_cefr = "B1"

    settings = get_settings()
    api_key = (settings.GEMINI_API_KEY or "").strip()
    if not api_key:
        return _build_fallback(norm_mod, norm_cefr, topic)

    model = (settings.GEMINI_LLM_MODEL or "gemini-2.5-flash").strip()
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    prompt = _build_prompt(norm_mod, norm_cefr, topic, instructions)

    try:
        async with httpx.AsyncClient(timeout=25.0) as client:
            resp = await client.post(
                url,
                params={"key": api_key},
                json={
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {
                        "temperature": 0.5,
                        "responseMimeType": "application/json",
                    },
                },
            )
        if resp.status_code != 200:
            logger.warning("Gemini mock generator non-200", extra={"status": resp.status_code})
            return _build_fallback(norm_mod, norm_cefr, topic)

        data = resp.json()
        text = (
            data.get("candidates", [{}])[0]
            .get("content", {})
            .get("parts", [{}])[0]
            .get("text", "")
        )
        parsed = _extract_json(text)
        if not parsed or not isinstance(parsed.get("prompt_json"), dict):
            return _build_fallback(norm_mod, norm_cefr, topic)

        pjson = dict(parsed["prompt_json"])
        pjson["mock_pack"] = True
        title = str(parsed.get("title") or f"{norm_cefr} {norm_mod.capitalize()}: {topic}").strip()[:255]
        return {
            "source": "gemini",
            "title": title,
            "module_code": norm_mod,
            "cefr_code": norm_cefr,
            "prompt_json": pjson,
        }
    except Exception as exc:
        logger.warning("Gemini mock generator failed, using fallback", extra={"error": str(exc)})
        return _build_fallback(norm_mod, norm_cefr, topic)
