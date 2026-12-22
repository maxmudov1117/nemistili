# ADR-006: Xatolarga mos mashq

**Sana:** 2026-12-23
**Holat:** Accepted (Product Owner, 2026-12-23)

## Kontekst

- Haftalik rejadagi mashqda mavzu yozilgan («Perfekt zamoni»), lekin «Boshlash» umumiy sahifani ochadi.
- AI xatoga erkin nom qo'yadi: «Perfekt», «Perfekt (sein)», «Satzklammer». Bitta mavzu bir nechta alohida zaiflik bo'lib yoziladi.
- Mavzu faqat yana xato qilinganda yangilanadi. Uni yaxshi o'zlashtirgan odamda ham mavzu «zaif» bo'lib qolaveradi.
- «Grammatika» suhbat turi bor, lekin u hammaga bir xil: Perfekt va weil.
- Mavzu nomlari faqat o'zbekcha.

## Qaror

1. **Doimiy mavzular ro'yxati** (10 ta): Perfekt; weil/obwohl/dass; so'z tartibi; Dativ va Akkusativ; artikllar; predloglar; Konjunktiv II; sifat qo'shimchalari; muloyim iltimos va taklif; fikrni bog'lash. Har birining nomi uz, ru va de tillarida.
2. Matnli suhbatda AI qo'ygan nom shu ro'yxatdagi mavzuga keltiriladi. Mos kelmasa, suhbatdagi izohda qoladi, lekin rejaga kirmaydi.
3. Rejadagi grammatik mashq **shu mavzudagi suhbatni** ochadi: persona mavzuga mos savol bilan boshlaydi, topshiriqlar va AI ko'rsatmasi ham shu mavzuga qaratiladi. Matnli va ovozli suhbatda ham.
4. Mavzuli suhbat yakunlansa (kamida 3 ta javob), rejadagi mashq o'zi «bajarildi» bo'ladi.
5. Suhbat natijasi mavzu bahosini oshiradi yoki tushiradi. Yaxshi o'zlashtirilgan mavzu rejadan chiqadi.
6. Reja faqat suhbatdan iborat bo'lmaydi: Lesen va Hören mashqlari ham aralashtiriladi. Bepul tarifda jami 5 daqiqa Speaking bor, daqiqa tugasa ham rejada qiladigan ish qoladi.

## O'zgarishlar

- **Baza (migratsiya 0010):** `practice_daily_speaking_sessions` ga `focus_topic`, reja mashqlari jadvaliga `topic_code`. Ikkalasi ham bo'sh bo'lishi mumkin.
- **API:** suhbat boshlashda ixtiyoriy `focus_topic`; suhbat va reja javoblarida mavzu kodi qaytadi. Mavjud maydonlar o'zgarmaydi.
- **Prompt:** mavzuli suhbatga alohida ko'rsatma va yangi versiya raqami. Oddiy suhbat promptlari o'zgarmaydi.

## Chegaralar

- Hozir xatolar faqat **matnli suhbatdan** olinadi. Ovozli suhbat xatolarni yozmaydi. Mock va Schreiben xatolarini mavzuga ajratish uchun baholash prompti o'zgaradi, bu alohida tekshiruv talab qiladi. Ikkalasi keyingi bosqich.
- Mavzu bahosi faqat mashq tanlash uchun, foydalanuvchiga daraja yoki ball sifatida ko'rsatilmaydi.

## Muqobillar

- **AI har safar mavzuni erkin tanlasin:** nomlar yana tarqalib ketadi, natijani solishtirib bo'lmaydi.
- **Tayyor testlar banki:** aniqroq, lekin har mavzuga o'qituvchi tasdiqlagan o'nlab savol kerak.

## Oqibatlar

- Personaning 10 ta boshlang'ich savoli va topshiriqlarini nemis tili o'qituvchisi tasdiqlashi kerak.
- Eski zaif mavzular yo'qolmaydi, o'qish paytida yangi ro'yxatga keltiriladi.
