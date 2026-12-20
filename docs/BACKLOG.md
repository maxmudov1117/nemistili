# Sprachwerk — BACKLOG

Oxirgi yangilanish: 2026-12-06 · Yuritadi: `product-manager` · Tasdiqlaydi: Product Owner

Qoidalar: har element = muammo, egasi, qabul mezoni, holat. Sprintga ko'pi bilan 5 element. Metrikasiz funksiya qo'shilmaydi. Holat: `[ ]` boshlanmagan · `[~]` jarayonda · `[x]` tugagan (CI va review bilan).

---

## P0 — haqiqiy foydalanuvchi va pul kelishidan oldin (blokerlar)

| # | Muammo | Egasi | Qabul mezoni | Holat |
|---|---|---|---|---|
| 1 | Statik admin ulash kodi o'rniga bir martalik admin taklif tokeni; standart parollarni (Grafana va boshqalar) almashtirish; eski kodlarni bekor qilish | backend, devops | Token faqat tizimga kirgan super_admin tomonidan yaratiladi, 10 daqiqa, bir marta ishlaydi; eski kod ishlamaydi; repo va hisobotlarda sir yo'q | [~] *(kod/unit tayyor; prod secretlar/CI kutilmoqda)* |
| 2 | Telegram 6 xonali kod: brute-force himoyasi (kod, IP, qurilma bo'yicha limit, lockout), kodni chat_id ga bog'lash, CSPRNG; poller'ni API jarayonidan alohida worker/webhook'ga ajratish | backend | Limitdan oshganda bloklanadi (test bor); ko'p replikada poller to'qnashmaydi | [~] *(kod/unit tayyor; CI kutilmoqda)* |
| 3 | Yosh tasdig'i va ovoz/AI qayta ishlash roziligi yozuvi (`consent`); yurist ko'rigi | backend, frontend, legal-compliance-researcher | Ro'yxatdan o'tishda yosh va rozilik so'raladi va yoziladi; audio yozishdan oldin ogohlantirish; yurist xulosasi | [~] *(UI + consent jadvali tayyor; yurist ko'rigi kutilmoqda)* |
| 4 | AI bahosi haqiqiy ma'lumotda tasdiqlanmaguncha «beta, taxminiy» belgisi, ball va'dasiz | ai-ml, content-curriculum | UI'da belgi bor; Gold Set ≥300 javob/band, ≥2 inson rater, QWK va ±1 band mosligi hisoboti | [~] *(UI/guardrail tayyor; 300/band Gold Set va 2 rater kutilmoqda)* |
| 5 | Norasmiy `translate_tts` o'rniga rasmiy TTS adapteri (provayder konfiguratsiya orqali) | voice, backend | Rasmiy provayder ishlaydi, fallback bor, Hören audio sifati ekspert tomonidan ma'qullangan | [~] *(Azure/Deepgram adapter + S3 kesh tayyor; jonli `AZURE_SPEECH_KEY` va ekspert ko'rigi kutilmoqda)* |
| 6 | Chek firibgarligi himoyasi: fayl SHA-256 hash (takroriy chek), to'lov referens kodi (summa+foydalanuvchi), holat mashinasi, o'zgarmas audit log | backend, payments-finops | Takroriy chek rad etiladi; summa nomuvofiqligi belgilanadi; har admin amali auditda | [~] *(kod/unit tayyor; CI kutilmoqda)* |
| 7 | Startup `ALTER TABLE` (`_sync_schema_and_columns`) o'rniga Alembic migratsiyalari | backend | Barcha sxema o'zgarishi migratsiyada, `upgrade`/`downgrade` sinalgan | [~] *(Alembic 0002 tayyor/testlangan; CI kutilmoqda)* |
| 8 | Production: HTTPS domen, staging, secret manager, PITR backup va **tiklash mashqi**, CI/CD (lint, test, SAST, secret/dependency scan) | devops | Staging'ga avtomatik deploy; backup tiklash sinovdan o'tgan; CI majburiy | [ ] |
| 9 | `super_admin` ni kodga yozilgan emaildan ajratish (konfiguratsiya/DB), Google `email_verified`, admin 2FA | backend, frontend | Rol konfiguratsiyadan keladi; tasdiqlanmagan email rad etiladi; admin uchun fail-closed 2FA | [~] *(email_verified va role env tayyor; [HIGH-04] super_admin fail-closed 2FA + /admin 2FA UI va CI kutilmoqda)* |
| 10 | `ai-gateway` testlarini qayta ishga tushirish (so'nggi o'zgarishlardan keyin); contract testlar jonli Docker/CI'da 100% o'tishi (webhook secretlari test muhitida mos) | qa, ai-ml | 7/7 contract (jonli stack) va ai-gateway testlari CI'da yashil | [~] *(lokalda o'tgan; CI majburiy gate kutilmoqda)* |
| 11 | Admin amallari uchun audit log va RBAC tekshiruvi; broadcast va AI Kill Switch himoyasi | backend, security | Barcha admin amallari yoziladi; ruxsatsiz rol rad etiladi (test) | [~] *(kod/unit tayyor; CI kutilmoqda)* |
| 12 | `security-engineer` birinchi audit (STRIDE, OAuth, Telegram kod, admin, chek yuklash, MinIO bucket, IDOR, rate limit, secret scan) | security-engineer | Hisobot; Critical/High yopilgan | [~] *(HIGH-02/HIGH-03/MEDIUM-02 tuzatildi; production blokerlar: [HIGH-01] OAuth exchange_code ADR+frontend, [HIGH-04] admin 2FA fail-closed, [MEDIUM-01] <16 tug'ilgan yil UX)* |

---

## P1 — beta uchun

| # | Element | Egasi | Metrika / qabul mezoni |
|---|---|---|---|
| 1 | M0 STT sinovi haqiqiy o'rganuvchi nutqida (xatoni saqlash darajasi, WER) | ai-ml, voice | EPR chegaradan o'tgan; turn latency p95 ≤ 2.5 s |
| 2 | Yuklama testi 100 → 300 bir vaqtdagi ovoz sessiyasi (audio replay), admission control | voice, qa | SLO bajarilgan, raqamlar hisobotda |
| 3 | Kontent hajmi (B1: ≥60 Sprechen, ≥40 Schreiben, ≥20 Lesen/Hören) + ekspert tasdig'i; uz/ru matnlarni ona tili egasi ko'rigi | content-curriculum, growth-copywriter | Ekspert tasdig'i bilan publish |
| 4 | Analitika: GA4/Yandex Metrica (rozilikdan keyin), voqealar taksonomiyasi, voronka paneli, A/B framework | data-analytics | Voqealar QA'dan o'tgan; panel ishlaydi |
| 5 | SEO: hreflang, sitemap, schema.org, OG/Telegram preview, Yandex Webmaster | frontend, growth-copywriter | Core Web Vitals maqsadda |
| 6 | Payme / Click / Uzum merchant integratsiyasi (avval sandbox), reconciliation, qaytarish oqimi | payments-finops | Webhook idempotent, kunlik reconciliation |
| 7 | Sessiya narxi va tarif marjasi modeli (`AIRequestLog` asosida) | payments-finops, product-manager | Marja hisoblangan, xarajat ogohlantirishi bor |
| 8 | Prometheus alertlari (SLO yonish tezligi, navbat, AI xarajat), Sentry, uptime | devops | Alert qoidalari ishlaydi |
| 9 | Landing: mobil qisqartirish, persona bo'yicha hero (UTM), ulashiladigan Story natija kartochkasi, qisqa vertikal video | frontend, growth-copywriter | Landing TZ KPI bo'yicha o'lchanadi |
| 10 | Telegram bot-first / Mini App kirishni sinash (mikrofon ruxsati Telegram ichida) | frontend, backend | Texnik imkoniyat hujjatlashtirilgan |
| 11 | Brend va domen tekshiruvi («Sprachwerk»: mavjud kompaniyalar, tovar belgisi) | Product Owner, legal-compliance-researcher | Xulosa va qaror |
| 12 | Yuridik hujjatlar: maxfiylik siyosati, oferta, cookie, ma'lumot lokalizatsiyasi talablari | legal-compliance-researcher | Yurist tasdig'i |
| 13 | Matn va ID qoldig'i: `06 · KIMLAR UCHUN` izohida «ota-onalar va o'quv markazlari», `#audience-b2b` | frontend | Qoldiq yo'q |
| 14 | In-app brauzer, iOS Safari, past darajali Android, 3G, mikrofon rad etilishi tekshiruvi; Lighthouse va a11y hisoboti | browser | Nuqsonlar ro'yxati va tuzatilgan |

---

## P2 — keyin

- Ota-ona va B2B (maktab/markaz) bo'limlari, rozilik oqimi bilan
- Mobil ilova (React Native)
- Referral, jonli landing demo (xarajat va suiiste'mol himoyasi bilan)
- Qo'shimcha imtihon profillari (telc B2, TestDaF, Pflege/Beruf), A1–A2, C1

---

## Ochiq qarorlar (Product Owner)

1. Yosh chegarasi va rozilik siyosati (yurist bilan; `<16` tug'ilgan yil/sana kiritish UX `[MEDIUM-01]` va `[HIGH-01]` `exchange_code` ADR — keyingi sprintga tasdiqlangan)
2. Narx modeli va bepul daraja chegarasi (tasdiqlangan: Freemium kunlik AI limiti bilan + Standart 39 000 UZS/oy + Premium 3 oylik 99 000 UZS/3 oy, `trial_days=0`)
3. Demo: yozilgan yoki jonli
4. Rus tili ustuvorligi
5. Inson raterlar jamoasi: ichki yoki tashqi
6. Koordinator va merge huquqi kimda (tasdiqlangan: Product Owner — Bekmurod, inson)
