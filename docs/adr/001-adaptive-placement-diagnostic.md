# ADR-001: Adaptive Real-Exam Placement Diagnostic (Daraja testi)

**Sana:** 2026-12-07  
**Holat:** Accepted  
**Muallif:** Sprachwerk Engineering & Product Owner (Bekmurod)

---

## Kontekst

Hozirgi `/placement` sahifasi faqat frontenddagi 3 ta statik savol (`1 Lesen`, `1 Hören`, soxta timer bilan `1 Sprechen`) orqali taxminiy raqam hisoblab ko‘rsatar edi. Unda:
- `Sprachbausteine` va `Schreiben` bo‘limlari yo‘q edi;
- `Hören` audio ssenariysi brauzer kodida ochiq turar edi;
- `Sprechen` mikrofoni haqiqiy audio/transkript yozmasdan statik ball qaytarar edi;
- Natijalar DBga saqlanmas, `LearningPlanService` ga zaif ko‘nikmalar uzatilmas va `A1` yoki `B2` darajalari chiqmas edi.

Product Owner qarorlari:
1. Yagona **15–20 daqiqalik adaptiv diagnostika** (`A2` / `B1` / `B2` yo‘naltirish, `A1.2–B2.2` diapazon).
2. **5 ta ko‘nikma bo‘limi + Natija:** `1 · Lesen` → `2 · Sprachbausteine` → `3 · Hören` → `4 · Schreiben` → `5 · Sprechen` → `6 · Natija`.
3. **Faqat tizimga kirgan foydalanuvchilar** (`require_parental_consent_cleared`, rozilik oqimini chetlab o‘tmasdan).
4. **100% original nemischa kontent** (rasmiy nashrlardan ko‘chirilmaydi; tovar belgisi ishlatilmaydi).

---

## Qaror

### 1. Ma’lumotlar bazasi sxemasi (`services/core-api`)
Ikkita yangi jadval qo‘shiladi (`0003_adaptive_placement_sessions` Alembic migratsiyasi orqali, `upgrade` va `downgrade` bilan):
- `practice_placement_sessions`: foydalanuvchi adaptiv diagnostika sessiyasi (`self_reported_goal`, `variant_code`, `stage1_cefr`, `adaptive_tier`, `current_section`, `status`, `replays_used_json`, `telemetry_json`, `scores_json`, `estimated_cefr`, `confidence_margin`, `weak_skills_json`, `result_summary_json`).
- `practice_placement_item_responses`: har bir topshiriq/savol darajasidagi real javob, sarflangan vaqt (`time_spent_ms`), ball, xato tahlili, zaif ko‘nikma teglari va ixtiyoriy `audio_ref` + `audio_expires_at` (30 kunlik saqlash muddati).

### 2. API kontrakti (`/v1/practice/placement/...`)
Mavjud `/v1/practice/placement/start` va `/result` endpointlari orqaga moslik (backward compatibility) uchun saqlanadi. Yangi endpointlar:
- `POST /v1/practice/placement/sessions` — yangi adaptiv sessiya boshlash (yoki faol `in_progress` sessiyani davom ettirish; `A`/`B` variant almashinuvi).
- `GET /v1/practice/placement/sessions/latest` — oxirgi faol/yakunlangan sessiyani olish.
- `GET /v1/practice/placement/sessions/{session_id}` — sessiya holatini olish (qat’iy egasi tekshiruvi bilan; javob kalitlari va `Hören` audio ssenariysi mijozga yuborilmaydi).
- `POST /v1/practice/placement/sessions/{session_id}/sections/{section_code}` — bo‘lim javoblarini tartib bilan yuborish (`lesen` → `sprachbausteine` → `hoeren` → `schreiben` → `sprechen`).
- `POST /v1/practice/placement/sessions/{session_id}/audio-play` — server tomonda `Hören` trek tinglash sonini qat’iy cheklash (`429 REPLAY_LIMIT_REACHED`).
- `GET /v1/practice/placement/sessions/{session_id}/tracks/{track_id}/audio` — `audio_script_de` ni brauzerga ochmasdan Azure Neural TTS + S3 kesh orqali MP3 oqimini berish.
- `POST /v1/practice/placement/sessions/{session_id}/sprechen-reply` — `Sprechen` 2-qism (*Gemeinsam etwas planen*) uchun AI imtihonchi javobi.
- `GET /v1/practice/placement/history` — foydalanuvchining avvalgi yakunlangan diagnostika natijalari (faqat o‘zi bilan solishtirish).

### 3. Adaptiv yo‘naltirish va Dual-Gate baholash
- **1-bosqich (B1 tayanch):** `Lesen` (8 savol) + `Sprachbausteine` (8 savol). Natija `<45%` → `A2` yo‘nalish; `45–79.9%` → `B1` yo‘nalish; `>=80%` → `B2` yo‘nalish.
- **2-bosqich (`adaptive_tier` ga mos):** `Hören` (3 trek, 6 savol), `Schreiben` (1 xat), `Sprechen` (1-qism monolog + 2-qism rejalashtirish dialogi).
- **Dual-Gate (Ikkita eshik):** Yozma qism (`Lesen` 25%, `Sprachbausteine` 10%, `Hören` 25%, `Schreiben` 15%; o‘tish >=60%) va Og‘zaki qism (`Sprechen` 25%; o‘tish >=60%) mustaqil hisoblanadi.
- **Sprechen halolligi:** `<5` so‘zli bo‘sh javobga `0.0` ball va `insufficient_evidence=true` beriladi.
- **Majburiy eslatma:** Barcha natijalarda *«Taxminiy baho — rasmiy imtihon natijasi emas»* ko‘rsatiladi.

---

## Muqobillar

1. **Frontenddagi statik testni ko‘paytirish:** Qabul qilinmadi — javob kalitlari va audio matnlari brauzerda ko‘rinib qoladi, telemetriya va o‘quv rejasiga ulanmaydi.
2. **To‘liq 160 daqiqalik imtihon:** Qabul qilinmadi — onboarding konversiyasini tushiradi; Product Owner 15–20 daqiqalik adaptiv diagnostikani tanladi.

---

## Oqibatlar

- DBga 2 ta yangi jadval qo‘shiladi; mavjud jadvallar o‘zgarmaydi.
- `LearningPlanService.record_skill_signals()` har tugallangan daraja testidan keyin real zaif ko‘nikmalarni oladi.
- Ovozli javoblar uchun mikrofon ruxsati bo‘lmaganda faqat yozma zaxira (`text_fallback`) ishlaydi va ishonch oralig‘i (`confidence_margin`) kengaytiriladi.
