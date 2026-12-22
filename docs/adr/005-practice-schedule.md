# ADR-005: Mashq jadvali — haftada necha kun va kuniga necha daqiqa

**Sana:** 2026-12-23
**Holat:** Accepted (Product Owner, 2026-12-23)

## Kontekst

- Haftalik reja hammaga bir xil: dushanbadan boshlab ketma-ket kunlarga bittadan mashq, har biri 20 daqiqa.
- Mini app kirishda «kuniga 5, 10 yoki 15 daqiqa» deb so'raydi, lekin javob saqlanmaydi.
- Hafta o'rtasida kelgan yangi foydalanuvchiga o'tib ketgan kunlarga ham mashq yoziladi, u birinchi kunidayoq «qoldirgan» bo'lib ko'rinadi.
- Sayt bosh sahifasidagi «Haftalik reja: 4/6» haqiqiy rejadan olinmaydi: 6 doim bir xil, 4 esa shu haftaning emas, jami mashqlar soni.

## Qaror

1. Kirishda ikkita savol: haftada **3, 5 yoki 7 kun** va kuniga **5, 10 yoki 15 daqiqa**. Keyin profilda o'zgartirsa bo'ladi.
2. Reja shu javoblarga qarab tuziladi, kunlar hafta bo'ylab teng taqsimlanadi: 3 kun — dushanba, chorshanba, juma; 5 kun — dushanba-juma; 7 kun — har kuni.
3. Hafta o'rtasida tuzilgan reja faqat bugundan yakshanbagacha bo'lgan kunlarga tushadi.
4. Jadval o'zgarsa yoki reja yangilansa, bajarilgan mashqlar saqlanadi.
5. Zaif mavzular kunlardan kam bo'lsa, eng zaifidan boshlab takrorlanadi.
6. Javob bermagan foydalanuvchida standart qiymat: 5 kun, 20 daqiqa.
7. Bosh sahifadagi haftalik son haqiqiy rejadan hisoblanadi.

## O'zgarishlar

- **Baza (migratsiya 0009):** `identity_users` ga `practice_days_per_week` va `daily_practice_minutes`, ikkalasi ham bo'sh bo'lishi mumkin.
- **API:** `PATCH /auth/me` shu ikki maydonni qabul qiladi (1–7 kun, 5–60 daqiqa), foydalanuvchi ma'lumotida ham qaytadi. Boshqa maydonlar o'zgarmaydi.

## Muqobillar

- **Aniq kunlarni tanlatish** (masalan, seshanba va shanba): moslashuvchanroq, lekin kirish uzayadi. Keyin profilga qo'shish mumkin.
- **Faqat telefonda saqlash:** boshqa qurilmada yo'qoladi, server rejani moslay olmaydi.

## Oqibatlar

- Mavjud foydalanuvchilarning joriy rejasi o'zgarmaydi. Yangi jadval ular profilda tanlaganda yoki keyingi haftadan ishlaydi.
- Telegram eslatmalari hozircha jadvalga bog'lanmaydi.
