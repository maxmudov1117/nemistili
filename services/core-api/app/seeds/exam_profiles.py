"""Seed rich original German exam profiles into the data-driven Exam Profile Engine.

Includes:
1. Goethe-format B1 (Lesen, Hören, Schreiben, Sprechen) — original content, neutral non-trademark format naming.
2. telc-format B1 & B2 — proving zero-code-change extensibility purely through data.
3. Default Freemium / Premium / B2B billing plans (amounts in integer tiyin).
"""

from __future__ import annotations

from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.billing.schemas import PlanCreate
from app.modules.billing.service import BillingService
from app.modules.catalog.models import ContentStatus
from app.modules.catalog.schemas import (
    ExamCreate,
    ExamProfileVersionCreate,
    LevelCreate,
    ModuleCreate,
    RubricCreate,
    TaskCreate,
    TaskTypeCreate,
)
from app.modules.catalog.service import CatalogService


async def seed_exam_profiles(db: AsyncSession) -> dict:
    """Idempotently seed Goethe-format B1 and telc-format B1 & B2 profiles."""
    catalog = CatalogService(db)
    summary: dict = {"seeded_exams": []}

    # ── 1. Goethe-format B1 ──────────────────────────────────────────────
    goethe_exam = await catalog.get_exam_by_slug("goethe-format-b1")
    if not goethe_exam:
        goethe_exam = await catalog.create_exam(
            ExamCreate(
                slug="goethe-format-b1",
                title="B1 Standard Modular Format (Goethe-Format Übungsprofil)",
                format_family="goethe_format",
                description=(
                    "Mustaqil mashq profili: Lesen, Hören, Schreiben va Sprechen modullari. "
                    "Rasmiy tashkilotlar bilan bog'liq emas."
                ),
            )
        )
        b1_level = await catalog.create_level(
            goethe_exam.id,
            LevelCreate(
                cefr_code="B1",
                title="Mittelstufe Einstieg B1",
                passing_score_percent=60,
                total_duration_minutes=165,
            ),
        )
        await catalog.create_profile_version(
            b1_level.id,
            ExamProfileVersionCreate(
                version_tag="2026.1-goethe-b1",
                snapshot_json={"format_family": "goethe_format", "cefr": "B1", "modules": 4},
            ),
        )

        # Rubrics
        _, schreiben_rubric_v = await catalog.create_rubric(
            RubricCreate(
                code="b1-schreiben-rubric",
                title="B1 Schreiben Bewertungskriterien",
                module_code="schreiben",
                cefr_code="B1",
                max_score=100,
                status=ContentStatus.PUBLISHED,
                criteria_json=[
                    {"key": "aufgabenbewaeltigung", "label": "Aufgabenbewältigung", "max_points": 25},
                    {"key": "kohaerenz", "label": "Kohärenz & Textaufbau", "max_points": 25},
                    {"key": "wortschatz", "label": "Wortschatz & Ausdruck", "max_points": 25},
                    {"key": "grammatik", "label": "Grammatik & Korrektheit", "max_points": 25},
                ],
            )
        )
        _, sprechen_rubric_v = await catalog.create_rubric(
            RubricCreate(
                code="b1-sprechen-rubric",
                title="B1 Sprechen Bewertungskriterien",
                module_code="sprechen",
                cefr_code="B1",
                max_score=100,
                status=ContentStatus.PUBLISHED,
                criteria_json=[
                    {"key": "interaktion", "label": "Interaktion & Reaktion", "max_points": 25},
                    {"key": "aussprache", "label": "Aussprache & Intonation", "max_points": 25},
                    {"key": "wortschatz", "label": "Wortschatz", "max_points": 25},
                    {"key": "grammatik", "label": "Grammatische Richtigkeit", "max_points": 25},
                ],
            )
        )

        # Module 1: Lesen
        m_lesen = await catalog.create_module(
            b1_level.id,
            ModuleCreate(code="lesen", title="Lesen (O'qib tushunish)", duration_minutes=65, max_score=100, order_index=1),
        )
        tt_lesen = await catalog.create_task_type(
            m_lesen.id,
            TaskTypeCreate(
                code="lesen_blog_and_matching",
                title="Blogtext & Zuordnung",
                scoring_mode="auto",
                time_limit_seconds=900,
                max_points=10,
                order_index=1,
            ),
        )
        await catalog.create_task(
            TaskCreate(
                task_type_id=tt_lesen.id,
                slug="goethe-b1-lesen-teil1-fahrrad-stadt",
                title="Mit dem Fahrrad durch die Stadt",
                is_placement=True,
                skill_tags=["bog'lovchilar (weil/obwohl/deshalb)", "matndan asosiy g'oya topish"],
                status=ContentStatus.PUBLISHED,
                prompt_json={
                    "instructions_de": "Lesen Sie den Blogbeitrag und beantworten Sie die Fragen.",
                    "instructions_uz": "Blog maqolasini o'qing va savollarga javob bering.",
                    "passage_de": (
                        "Seit zwei Jahren fahre ich fast jeden Tag mit dem Fahrrad zur Arbeit, obwohl es im Winter "
                        "oft kalt ist. Früher habe ich jeden Morgen dreißig Minuten im Stau gestanden. "
                        "Seitdem ich radle, spare ich Geld und fühle mich viel fitter. "
                        "Allerdings wünsche ich mir breitere Radwege im Stadtzentrum."
                    ),
                    "questions": [
                        {
                            "id": "q1",
                            "type": "true_false",
                            "prompt_de": "Der Autor fährt nur im Sommer mit dem Fahrrad zur Arbeit.",
                        },
                        {
                            "id": "q2",
                            "type": "multiple_choice",
                            "prompt_de": "Was möchte der Autor in der Stadt verbessern?",
                            "options": ["A: Mehr Parkplätze", "B: Breitere Radwege", "C: Billigere Busse"],
                        },
                        {
                            "id": "q3",
                            "type": "fill_in_the_blank",
                            "prompt_de": "Er fährt Fahrrad, ___ es im Winter kalt ist. (Konnektor aus dem Text)",
                        },
                        {
                            "id": "q4",
                            "type": "matching",
                            "prompt_de": "Ordnen Sie die Aussagen zu (1=Vorteil, 2=Problem).",
                            "pairs": {"stau": "Problem früher", "fitter": "Vorteil heute"},
                        },
                    ],
                },
                answer_key_json={
                    "questions": [
                        {
                            "id": "q1",
                            "type": "true_false",
                            "points": 2,
                            "correct_answer": False,
                            "skill_tags": ["bog'lovchilar (weil/obwohl/deshalb)"],
                            "explanation_uz": "'obwohl es im Winter oft kalt ist' — muallif qishda ham velosipedda yuradi.",
                            "explanation_de": "Der Text sagt 'obwohl es im Winter oft kalt ist', also fährt er ganzjährig.",
                            "vocab_notes": ["obwohl = garchi / bo'lsa-da"],
                        },
                        {
                            "id": "q2",
                            "type": "multiple_choice",
                            "points": 3,
                            "correct_answer": "B",
                            "skill_tags": ["matndan asosiy g'oya topish"],
                            "explanation_uz": "'breitere Radwege' = kengroq velosiped yo'laklari.",
                            "explanation_de": "Im letzten Satz wünscht er sich breitere Radwege.",
                            "vocab_notes": ["der Radweg = velosiped yo'lagi"],
                        },
                        {
                            "id": "q3",
                            "type": "fill_in_the_blank",
                            "points": 2,
                            "correct_answer": ["obwohl"],
                            "skill_tags": ["bog'lovchilar (weil/obwohl/deshalb)"],
                            "explanation_uz": "'obwohl' ziddiyatli ergash gapni bog'laydi va fe'lni oxiriga yuboradi.",
                            "explanation_de": "'obwohl' leitet einen konzessiven Nebensatz ein.",
                        },
                        {
                            "id": "q4",
                            "type": "matching",
                            "points": 3,
                            "correct_answer": {"stau": "2", "fitter": "1"},
                            "skill_tags": ["matndan asosiy g'oya topish"],
                            "explanation_uz": "Stau (tirbandlik) — avvalgi muammo (2); fitter (sog'lomroq) — foyda (1).",
                            "explanation_de": "Stau war ein Problem, fitter zu sein ist ein Vorteil.",
                        },
                    ]
                },
            )
        )

        # Module 2: Hören
        m_hoeren = await catalog.create_module(
            b1_level.id,
            ModuleCreate(code="hoeren", title="Hören (Eshitib tushunish)", duration_minutes=40, max_score=100, order_index=2),
        )
        tt_hoeren = await catalog.create_task_type(
            m_hoeren.id,
            TaskTypeCreate(
                code="hoeren_ansagen",
                title="Alltagsansagen & Kurzgespräche",
                scoring_mode="auto",
                time_limit_seconds=600,
                max_points=5,
                order_index=1,
            ),
        )
        await catalog.create_task(
            TaskCreate(
                task_type_id=tt_hoeren.id,
                slug="goethe-b1-hoeren-teil1-bahnhof",
                title="Durchsage am Hauptbahnhof",
                is_placement=True,
                skill_tags=["eshitib tushunish (asosiy g'oya)"],
                status=ContentStatus.PUBLISHED,
                prompt_json={
                    "instructions_de": "Hören Sie die Durchsage und wählen Sie die richtige Antwort.",
                    "audio_script_de": (
                        "Achtung an Gleis 4: Der Regionalexpress nach Leipzig fährt heute wegen Bauarbeiten "
                        "nicht von Gleis 4, sondern von Gleis 7 ab. Die Abfahrt verzögert sich um zehn Minuten."
                    ),
                    "questions": [
                        {
                            "id": "h1",
                            "type": "multiple_choice",
                            "prompt_de": "Von welchem Gleis fährt der Zug heute ab?",
                            "options": ["A: Gleis 4", "B: Gleis 7", "C: Gleis 10"],
                        }
                    ],
                },
                answer_key_json={
                    "questions": [
                        {
                            "id": "h1",
                            "type": "multiple_choice",
                            "points": 5,
                            "correct_answer": "B",
                            "skill_tags": ["eshitib tushunish (asosiy g'oya)"],
                            "explanation_uz": "'sondern von Gleis 7' — poyezd 7-yo'ldan jo'naydi.",
                            "explanation_de": "Der Zug fährt heute von Gleis 7 ab.",
                            "vocab_notes": ["die Bauarbeiten = qurilish/ta'mirlash ishlari", "sich verzögern = kechikmoq"],
                        }
                    ]
                },
            )
        )

        # Module 3: Schreiben
        m_schreiben = await catalog.create_module(
            b1_level.id,
            ModuleCreate(code="schreiben", title="Schreiben (Yozish)", duration_minutes=60, max_score=100, order_index=3),
        )
        tt_schreiben = await catalog.create_task_type(
            m_schreiben.id,
            TaskTypeCreate(
                code="schreiben_email_informell",
                title="Persönliche E-Mail (ca. 80 Wörter)",
                scoring_mode="ai_text",
                time_limit_seconds=1200,
                max_points=100,
                order_index=1,
            ),
        )
        await catalog.create_task(
            TaskCreate(
                task_type_id=tt_schreiben.id,
                slug="goethe-b1-schreiben-teil1-umzug",
                title="E-Mail an einen Freund über den Umzug",
                rubric_version_id=schreiben_rubric_v.id,
                skill_tags=["Perfekt zamoni", "bog'lovchilar (weil/obwohl/deshalb)"],
                status=ContentStatus.PUBLISHED,
                prompt_json={
                    "instructions_de": (
                        "Sie sind letzte Woche in eine neue Wohnung umgezogen. Schreiben Sie eine E-Mail (ca. 80 Wörter) "
                        "an Ihren Freund Lukas:\n"
                        "- Beschreiben Sie die neue Wohnung.\n"
                        "- Begründen Sie, warum Sie umgezogen sind.\n"
                        "- Laden Sie Lukas zu einer kleinen Einweihungsfeier ein."
                    ),
                    "min_words": 75,
                    "max_words": 120,
                },
            )
        )

        # Module 4: Sprechen
        m_sprechen = await catalog.create_module(
            b1_level.id,
            ModuleCreate(code="sprechen", title="Sprechen (Gapirish)", duration_minutes=15, max_score=100, order_index=4),
        )
        tt_sprechen = await catalog.create_task_type(
            m_sprechen.id,
            TaskTypeCreate(
                code="sprechen_gemeinsam_planen",
                title="Teil 1: Gemeinsam etwas planen",
                scoring_mode="ai_voice",
                time_limit_seconds=300,
                max_points=100,
                order_index=1,
            ),
        )
        await catalog.create_task(
            TaskCreate(
                task_type_id=tt_sprechen.id,
                slug="goethe-b1-sprechen-teil1-ausflug",
                title="Gemeinsamen Kursausflug planen",
                is_placement=True,
                rubric_version_id=sprechen_rubric_v.id,
                skill_tags=["taklif/rozilik berish iboralari"],
                status=ContentStatus.PUBLISHED,
                prompt_json={
                    "instructions_de": (
                        "Sie möchten mit Ihrer Deutschgruppe am Samstag einen Ausflug machen. "
                        "Planen Sie gemeinsam mit Ihrem Gesprächspartner (AI-Prüfer): "
                        "Wohin? Wann treffen? Was mitbringen? Wie fahren?"
                    ),
                    "ai_partner_persona": "Freundlicher Kurspartner, B1-Sprechtempo",
                },
            )
        )
        summary["seeded_exams"].append("goethe-format-b1")

    # ── 2. telc-format B1 & B2 (Codeless Extensibility Proof) ────────────
    telc_exam = await catalog.get_exam_by_slug("telc-format-deutsch")
    if not telc_exam:
        telc_exam = await catalog.create_exam(
            ExamCreate(
                slug="telc-format-deutsch",
                title="Deutsch Beruf & Alltag Format (telc-Format Übungsprofil)",
                format_family="telc_format",
                description="B1 va B2 darajalar uchun ma'lumotga asoslangan kengaytiriladigan profil.",
            )
        )
        for cefr, duration in [("B1", 150), ("B2", 160)]:
            lvl = await catalog.create_level(
                telc_exam.id,
                LevelCreate(
                    cefr_code=cefr,
                    title=f"Deutsch {cefr} Übungsprofil",
                    passing_score_percent=60,
                    total_duration_minutes=duration,
                ),
            )
            await catalog.create_profile_version(
                lvl.id,
                ExamProfileVersionCreate(
                    version_tag=f"2026.1-telc-{cefr.lower()}",
                    snapshot_json={"format_family": "telc_format", "cefr": cefr},
                ),
            )
            m_sb = await catalog.create_module(
                lvl.id,
                ModuleCreate(
                    code="sprachbausteine",
                    title=f"Sprachbausteine {cefr}",
                    duration_minutes=20,
                    max_score=100,
                    order_index=1,
                ),
            )
            tt_sb = await catalog.create_task_type(
                m_sb.id,
                TaskTypeCreate(
                    code=f"sprachbausteine_lueckentext_{cefr.lower()}",
                    title="Lückentext Grammatik & Wortschatz",
                    scoring_mode="auto",
                    time_limit_seconds=600,
                    max_points=10,
                    order_index=1,
                ),
            )
            await catalog.create_task(
                TaskCreate(
                    task_type_id=tt_sb.id,
                    slug=f"telc-{cefr.lower()}-sprachbausteine-1",
                    title=f"Bewerbungsgespräch ({cefr} Sprachbausteine)",
                    skill_tags=["Perfekt zamoni", "bog'lovchilar (weil/obwohl/deshalb)"],
                    status=ContentStatus.PUBLISHED,
                    prompt_json={
                        "instructions_de": "Ergänzen Sie die passenden Wörter.",
                        "passage_de": "Ich bewerbe mich um die Stelle, ___ ich viel Erfahrung im Kundenservice habe.",
                    },
                    answer_key_json={
                        "questions": [
                            {
                                "id": "sb1",
                                "type": "fill_in_the_blank",
                                "points": 10,
                                "correct_answer": ["weil", "da"],
                                "skill_tags": ["bog'lovchilar (weil/obwohl/deshalb)"],
                                "explanation_uz": "'weil' yoki 'da' sabab ergash gapini bog'laydi.",
                                "explanation_de": "Kausale Konjunktionen: 'weil' oder 'da'.",
                            }
                        ]
                    },
                )
            )
        summary["seeded_exams"].append("telc-format-deutsch")

    # ── 3. Default Billing Plans (tiyin) ─────────────────────────────────
    # Single source of truth for both Landing Page and Platform /pricing (editable in /admin)
    billing = BillingService(db)
    all_existing_plans = await billing.list_all_plans()
    existing_by_code = {p.code: p for p in all_existing_plans}

    # Deactivate legacy B2B / old plans if present in existing volumes
    for legacy_code in ("b2b-school-seat", "premium-monthly"):
        legacy = existing_by_code.get(legacy_code)
        if legacy and legacy.is_active:
            legacy.is_active = False

    default_plans = [
        PlanCreate(
            code="freemium",
            name="Freemium",
            tier="freemium",
            price_tiyin=0,
            billing_period_days=30,
            trial_days=0,
            features_json={
                "daily_tasks": 2,
                "speaking_minutes_limit": 10,
                "ai_speaking_monthly": 10,
                "ai_writing_monthly": 2,
                "placement_limit": 1,
                "subtitle": "Boshlash va platformani bepul sinash uchun",
                "features": [
                    "10 daqiqa jonli AI Speaking sinovi (2 × 5 daq)",
                    "1 ta bepul CEFR daraja testi (A1–B2)",
                    "2 ta yozma Schreiben AI tekshiruvi",
                    "Asosiy xatolar bo'yicha qisqa tavsiyalar",
                ],
            },
        ),
        PlanCreate(
            code="standart",
            name="Standart",
            tier="premium",
            price_tiyin=3_900_000,  # 39,000 UZS / oy
            billing_period_days=30,
            trial_days=0,
            features_json={
                "daily_tasks": "unlimited",
                "speaking_minutes_limit": 90,
                "ai_speaking_monthly": 90,
                "ai_writing_monthly": 30,
                "subtitle": "1 oylik to'liq imtihon tayyorgarligi",
                "features": [
                    "90 daqiqa jonli AI Speaking (O'zbek + Nemis)",
                    "30 ta Schreiben yozma AI tekshiruvi",
                    "Cheksiz Lesen, Hören va Daraja testlari",
                    "Shaxsiy imtihon sanasi taymeri va reja",
                ],
            },
        ),
        PlanCreate(
            code="pro",
            name="Pro",
            tier="premium",
            price_tiyin=7_900_000,  # 79,000 UZS / oy
            billing_period_days=30,
            trial_days=0,
            features_json={
                "daily_tasks": "unlimited",
                "speaking_minutes_limit": 220,
                "ai_speaking_monthly": 220,
                "ai_writing_monthly": 80,
                "badge": "Eng ommabop",
                "subtitle": "Intensiv tayyorgarlik va har kungi jonli suhbat",
                "features": [
                    "220 daqiqa jonli AI Speaking (kuniga ~7 daq)",
                    "80 ta Schreiben yozma AI tekshiruvi",
                    "Cheksiz Lesen, Hören va Daraja testlari",
                    "To'liq A1–B2 mock imtihon va progress tahlili",
                ],
            },
        ),
        PlanCreate(
            code="premium-3m",
            name="Premium (3 oylik)",
            tier="premium",
            price_tiyin=9_900_000,  # 99,000 UZS / 3 oy (33,000 UZS/oy, 18,000 UZS tejash)
            billing_period_days=90,
            trial_days=0,
            features_json={
                "daily_tasks": "unlimited",
                "speaking_minutes_limit": 240,
                "ai_speaking_monthly": 240,
                "ai_writing_monthly": 100,
                "badge": "3 oy bittada · Chegirma",
                "regular_price_uzs": 117000,
                "subtitle": "3 oylik chegirmali paket — bittada arzonroq to'lov",
                "features": [
                    "90 kun davomida jami 240 daqiqa jonli Speaking",
                    "100 ta Schreiben yozma AI tekshiruvi",
                    "Bittada to'lov — 18 000 so'm tejaladi (33 000 so'm/oy)",
                    "To'liq A1–B2 imtihon mashqlari va progress tahlili",
                ],
            },
        ),
        PlanCreate(
            code="topup-60",
            name="Kuymas +60 daqiqa",
            tier="topup",
            price_tiyin=2_500_000,  # 25,000 UZS one-time permanent bonus minutes
            billing_period_days=0,
            trial_days=0,
            features_json={
                "is_topup": True,
                "bonus_minutes": 60,
                "badge": "Kuymas paket",
                "subtitle": "Muddati cheklanmagan qo'shimcha jonli Speaking daqiqalari",
                "features": [
                    "+60 daqiqa jonli AI Speaking (muddati tugamaydi)",
                    "Asosiy tarifingiz tugaganda avtomatik ishlaydi",
                    "Istalgan tarif bilan birga ishlatish mumkin",
                ],
            },
        ),
    ]
    for plan_data in default_plans:
        existing = existing_by_code.get(plan_data.code)
        if not existing:
            await billing.create_plan(plan_data)
        else:
            # Backfill quota keys on pre-existing seeded plans without overwriting manual admin pricing
            feat = dict(existing.features_json or {})
            if plan_data.tier != "topup" and "speaking_minutes_limit" not in feat:
                merged = dict(plan_data.features_json or {})
                existing.features_json = merged
            elif plan_data.tier == "topup" and "bonus_minutes" not in feat:
                existing.features_json = dict(plan_data.features_json or {})

    return summary
