# ADR-004: Admin panelga alohida parol

**Sana:** 2026-12-22
**Holat:** Accepted (Product Owner, 2026-12-22)

## Kontekst

Admin panel hozir faqat Google hisobi bilan ochiladi. Ikkinchi himoyaning boshlang'ich qismi (`/auth/2fa/*`) bor, lekin u majburiy emas va sahifasi yo'q: 2FA yoqilmagan admin hamma narsaga kira oladi. Product Owner «Admin» tugmasi bosilganda parol so'ralishini tanladi.

## Qaror

1. «Admin» bosilganda parol so'raladi. Login so'ralmaydi, chunki shaxsni Google allaqachon tasdiqlagan.
2. Tekshiruv serverda: parol kiritilmagan sessiyaning har bir admin so'rovi `403 ADMIN_PASSWORD_REQUIRED` oladi. Himoya `require_roles` ichida, shuning uchun hamma admin endpoint'iga tegishli.
3. Parolni admin birinchi kirishda o'zi o'rnatadi (kamida 12 belgi). Bazada faqat scrypt hash saqlanadi.
4. Tasdiq 8 soat amal qiladi va faqat shu qurilma sessiyasiga tegishli.
5. 5 marta xato yozilsa, hisobning admin kirishi 15 daqiqaga bloklanadi. Hisoblagich bazada turadi.
6. Parolni almashtirish uchun eskisi kerak. Unutilsa, faqat serverdagi buyruq bilan tiklanadi, email yoki sayt orqali emas.
7. O'rnatish, almashtirish, kirish va bloklash audit logga yoziladi, parolning o'zi hech qayerga yozilmaydi.

## O'zgarishlar

- **Baza (migratsiya 0008):** `identity_users` ga parol hash'i, xatolar soni va blok muddati; `identity_device_sessions` ga tasdiqlangan vaqt.
- **API:** `GET /auth/admin-password` (holat), `POST /auth/admin-password` (o'rnatish yoki almashtirish), `POST /auth/admin-password/verify`.
- Mavjud `/auth/2fa/*` o'zgarmaydi.

## Muqobillar

- **Telefon kodi (TOTP):** kuchliroq, chunki kod 30 soniyada eskiradi. Product Owner qulaylik uchun parolni tanladi; keyin shu tekshiruv ustiga qo'shish mumkin.
- **Faqat tugmada oyna chiqarish:** himoya bermaydi, serverga to'g'ridan-to'g'ri so'rov yuborib chetlab o'tiladi.
- **Parolni `.env` da saqlash:** hamma adminlarga bitta parol bo'lib qoladi va kim kirgani bilinmaydi.

## Oqibatlar

- Yangilanishdan keyin har bir admin birinchi kirishda parol o'rnatadi.
- Birinchi o'rnatish Google sessiyasiga ishonadi, shuning uchun parolni sayt ommaga ochilishidan oldin o'rnatish kerak.
- Telegram bot orqali chek tasdiqlash bu parolga bog'liq emas, o'z chat ID tekshiruvi bilan qoladi.
