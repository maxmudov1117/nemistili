# doycha — Video Standarti (Reels / Shorts / TikTok)

Oxirgi yangilanish: 2026-12-22
Bog'langan qoidalar: [AGENTS.md](../../AGENTS.md)
Reja manbasi: `marketing/reja.xlsx` (*«SMM 30 kun»* va *«Video standarti»* varaqlari). *Eslatma: hozircha `marketing/reja.xlsx` mahalliy workspace'da mavjud emas; yangi fayl berilganda yoki eski bo'lganda foydalanuvchidan so'raladi.*

---

## 1. Texnik va ritm talablari

- **O'lcham va kadr chastotasi:** `1080×1920` (9:16), `30 fps`, codec `h264` + `aac`
- **Davomiyligi:** **`10–45 soniya`** (mazmunga qarab; ortiqcha soniya bo'lmasin)
- **Yakuniy kadr (outro):** ko'pi bilan **`2.5 soniya`**
- **Boshlanish:** harakat **va** ovoz **`0-soniyadan`** boshlanadi (bo'sh kirish yo'q)
- **Birinchi o'zgarish:** **`1.5 soniya`** ichida
- **Ritm:** har **`2–3 soniyada`** kadrda aniq o'zgarish; **harakatsiz kadr `2 soniya`dan oshmasin**
- **Pauzalar:** **`0.4 soniya`dan oshmasin** (komik pauza ko'pi bilan `1.0 soniya`)
- **Oxirgi jimlik:** **yo'q** (video audio tugashi bilan tugaydi)

## 2. Joylashuv (Safe-zone) va subtitr

- **Muhim matn va kartalar chegarasi:**
  - Yuqoridan: **`220 px`**
  - Pastdan: **`450 px`**
  - O'ngdan: **`140 px`**
  - Chapdan: **`68 px`**
- **Subtitr:** bitta ixcham subtitr, safe-zone ichida. **Ekrandagi asosiy kartaning matnini takrorlamasin** (karta nemischa/vizual urg'uni, subtitr o'zbekcha hikoyani beradi — yoki aksincha).

## 3. Mazmun va brend

- **Foyda:** har videoda **bitta aniq nemischa foyda** (ibora, qoida yoki to'g'ri javob).
- **Brend:** hamma joyda **`doycha`** (sobiq `doycho` / `Sprachwerk` ishlatilmaydi).
  - Butun video davomida `DoychaLogoMark` va kichik `doycha.uz`.
  - Yakunda **`doycha.uz`** va **`@doychabot`**.
- **Halollik:** faqat ishlaydigan funksiyalar ko'rsatiladi; real foydalanuvchi ma'lumoti va ruxsatsiz musiqa ishlatilmaydi (`bgm.mp3` bo'lmasa — musiqasiz).
- **Caption `.txt`:** kuchli birinchi qator, 2–3 qator qisqa izoh, bitta savol/CTA, `👉 doycha.uz`, `@doychabot`, ko'pi bilan **5 ta mos hashtag**.

## 4. Majburiy ish tartibi

1. **Storyboard:** avval qisqa jadval (`vaqt`, `kadr`, `matn`, `ovoz`).
2. **Ovoz:** TTS/ovozni yarat, ortiqcha jimlikni kes (`ffmpeg silenceremove`), balandlikni tenglashtir (`loudnorm`/peak), sahna va kadr davomiyligini audioga moslashtir.
3. **Render va avtomatik QA:** render qil, **`ffmpeg -vf fps=1`** bilan har 1 soniyadan kadr ol va **`ffmpeg silencedetect`** bilan pauza/jimlikni tekshir. Buzilgan joyni tuzatib qayta render qil.
4. **Topshirish:** MP4, muqova PNG, caption `.txt` (≤5 hashtag) va QA natijasini (jumladan, tekshirib bo'lmagan narsalarni ochiq) yoz.
