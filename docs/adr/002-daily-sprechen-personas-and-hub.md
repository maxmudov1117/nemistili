# ADR-002: Daily Sprechen («Gaplashish») 8 Persona & Main Page Hub

**Sana:** 2026-12-07  
**Holat:** Accepted  
**Muallif:** Sprachwerk Engineering & Product Owner (Bekmurod)

---

## Kontekst

Hozirgi `/sprechen` sahifasi faqat qat’iy bitta mavzudagi imtihon simulyatsiyasidan (`Wochenendausflug`) iborat bo‘lib, kundalik qaytib kelish (retention) mexanikasi, xarakterlar xilma-xilligi va har bir gapda darhol tuzatish (micro-feedback) yo‘q edi. Shuningdek, Main Page (`LearnerDashboard`) da 4 ta bir xil oq kartochka va MVPga kirmaydigan B2B / O‘qituvchi kartochkasi mavjud edi.

Product Owner qarorlari:
1. **Main Page Hub:** B2B kartasini olib tashlash va o‘rniga 2 ta asosiy Swiss karta qo‘yish — chapda to‘q `#111111` **Gaplashish** hero-kartasi (`#D9381E` urg‘u, 8 ta geometrik SVG avatar), o‘ngda **Mock** imtihon kartasi (`Sprechen Imtihon`, `Schreiben`, `Lesen & Hören`, `Daraja testi`). AI doska bo‘lmaydi.
2. **8 ta nemis personasi:** `Max`, `Oma Helga`, `Frau Weber`, `Dr. Klein`, `Jana`, `Lukas`, `Herr Schneider`, `Jonas` (har birida 2 tadan 3 shartli Kunlik missiya, xarakter uslubi, ovoz tezligi).
3. **Instant Micro-Feedback + «Nima desam ekan?» (Redemittel):** Har bir replikada persona javobi + xatoni tuzatish + ovozda eshitish + B2 variant taklifi + 3 ta tayyor yordamchi ibora.
4. **Imtihon rejimi (`/sprechen?mode=exam`):** Saqlanadi, `«Uzilishni sinash»` QA tugmasi olib tashlanadi va 5 ta B1/B2 mavzudan tanlash qo‘shiladi.
5. **STT:** Faqat brauzer `Web Speech API` (`de-DE`) va matn kiritish (Gemini multimodal audio yuklash qo‘shilmaydi).

---

## Qaror

### 1. Ma’lumotlar bazasi (`0004_daily_speaking_sessions`)
- `practice_daily_speaking_sessions`: kundalik suhbat sessiyasi (`persona_id`, `mission_id`, `cefr_level`, `status`, `turn_count`, `max_turns=12`, `completed_goals_json`, `xp_earned`, `duration_sec`, `current_redemittel_json`, `saved_phrases_json`, `summary_json`).
- `practice_daily_speaking_turns`: har bir foydalanuvchi replikasi va persona javobi + micro-feedback (`learner_text_de`, `persona_reply_de`, `is_natural`, `corrected_de`, `b2_upgrade_de`, `explanation_text`, `issue_tag`, `xp_delta`).
- `practice_live_results` jadvaliga ixtiyoriy `user_id` ustuni qo‘shiladi — bu Exam Sprechen/Schreiben natijalarini real foydalanuvchi dashboardida ko‘rsatish imkonini beradi.

### 2. FinOps va Freemium nazorati
- Freemium `free_daily_limit` (default `3`) Daily Speaking’da **har bir replikaga emas, kunlik sessiyalar soniga** qo‘llanadi (kuniga 3 ta to‘liq suhbat sessiyasi, har sessiyada maksimum 12 replika), shunda foydalanuvchi 1-suhbat o‘rtasida bloklanib qolmaydi.
- `free_tier_kill_switch` va `daily_budget_usd` esa har bir AI so‘rovida tekshiriladi va `AIRequestLog` da qayd etiladi.

### 3. API kontrakti (`/v1/practice/daily-speaking/...`)
- `GET /v1/practice/daily-speaking/personas`
- `POST /v1/practice/daily-speaking/sessions`
- `GET /v1/practice/daily-speaking/sessions/{session_id}`
- `POST /v1/practice/daily-speaking/sessions/{session_id}/turn`
- `POST /v1/practice/daily-speaking/sessions/{session_id}/complete`
Barcha endpointlar `require_parental_consent_cleared` va qat’iy egasi (IDOR `403`) tekshiruvi bilan himoyalanadi.

---

## Muqobillar

1. **Mavjud `live_ai.reply_sprechen_live` ga cheklovsiz qo‘shib yuborish:** Qabul qilinmadi — missiya shartlari, `completed_goals`, saqlangan iboralar va sessiya darajasidagi Freemium nazorati DBda saqlanmasdi.
2. **Gemini multimodal audio STT qo‘shish:** Product Owner qaroriga ko‘ra rad etildi; faqat `Web Speech API` (`de-DE`) + matn maydoni ishlatiladi.

---

## Oqibatlar

- DBga 2 ta yangi jadval va `practice_live_results.user_id` ustuni qo‘shiladi (`0004_daily_speaking` migratsiyasi, `upgrade` va `downgrade` bilan).
- Foydalanuvchi har yakunlangan Daily Sprechen sessiyasida `LearnerStreak`, `SkillState` va `GET /v1/practice/dashboard` yangilanadi.
- Barcha yakuniy ko‘rsatkichlarda *«Taxminiy baho — rasmiy imtihon natijasi emas»* izohi saqlanadi.
