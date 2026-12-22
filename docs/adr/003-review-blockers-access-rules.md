# ADR-003: Review blokerlari — kirish qoidalarining o'zgarishi

**Sana:** 2026-12-22
**Holat:** Accepted (Product Owner, 2026-12-22)

## Kontekst

2026-12 review'da ikkita endpoint kerakligidan ko'proq ruxsat berishi aniqlandi: `GET /v1/attempts/{id}` foydalanuvchi matnini loginsiz ko'rsatardi, `POST /v1/analytics/ai-requests` esa har bir o'quvchiga umumiy AI byudjet hisobiga yozish imkonini berardi. Voice-gateway production'da ham imzosiz tokenni qabul qilardi.

## Qaror

So'rov va javob sxemalari o'zgarmaydi, faqat kimga ruxsat borligi o'zgaradi:

| Joy | Oldin | Endi |
|---|---|---|
| `GET /v1/attempts/{id}` | loginsiz | egasi, super admin, shuningdek 2FA'dan o'tgan support va rater; 2FA'siz xodimga 403, boshqalarga 404 |
| `POST /v1/analytics/ai-requests` | har bir foydalanuvchi | faqat super admin |
| `POST /v1/auth/2fa/enable` | har bir sessiya | 2FA yoqilgan bo'lsa, faqat 2FA'dan o'tgan sessiya |
| `WS /practice/daily-speaking/live-ws` | faqat JWT va egalik | qo'shimcha: faol sessiya va hisob, ota-ona roziligi, AI byudjeti, bir vaqtda bitta suhbat. Rad etish: mavjud `error` xabari va 1013 kodi |
| voice-gateway (`APP_ENV=production`) | istalgan token | faqat imzolangan token; standart `SECRET_KEY` bilan ishga tushmaydi |

## Muqobillar

- Natija havolasini ochiq qoldirib, ID'ni uzunroq qilish: havola tarqalsa, matn baribir ochiq qoladi.
- Ulashish kerak bo'lsa, alohida, muddati cheklangan ulashish tokeni qilish (keyingi bosqich).

## Oqibatlar

- Egasi yozilmagan eski natijalar faqat super admin, support va raterga ko'rinadi.
- Bitta suhbat cheklovi jarayon xotirasida. Bir nechta API replikasi uchun Redis kerak.
- Core API bergan voice token (JWT) formati gateway kutgan formatga mos emas. Production'da voice-gateway ishlatishdan oldin formatni birlashtirish kerak (alohida ADR).
