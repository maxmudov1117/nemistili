import type { Locale } from './types';

export interface PricingCopy {
  promo: string;
  intro: string;
  renewal: string;
  plans: string;
  selected: string;
  cardKicker: string;
  cardNumber: string;
  copied: string;
  copy: string;
  cardHolder: string;
  amount: string;
  howToPay: string;
  sent: string;
  sentBody: string;
  another: string;
  file: string;
  chosen: string;
  note: string;
  notePh: string;
  review: string;
  uploading: string;
  submit: string;
  needFile: string;
  failed: string;
  mine: string;
  refresh: string;
  none: string;
  date: string;
  plan: string;
  sum: string;
  comment: string;
  status: string;
  pending: string;
  approved: string;
  rejected: string;
}

export const PRICING_COPY: Record<Locale, PricingCopy> = {
  'uz-Latn': {
    promo: '3 oylik Premium: bitta to‘lov, oyiga arzonroq',
    intro: 'Tarifni tanlang, ko‘rsatilgan kartaga o‘tkazma qiling va chekni yuklang. Chek tasdiqlangach, tarif yoqiladi.',
    renewal: 'Muddatidan oldin yangilasangiz, qolgan kunlaringiz saqlanadi, ishlatilmagan tarif daqiqalari esa saqlanmaydi.',
    plans: 'Tariflar',
    selected: 'Tanlandi',
    cardKicker: 'KARTAGA O‘TKAZMA (UZCARD / HUMO)',
    cardNumber: 'KARTA RAQAMI',
    copied: 'Nusxalandi',
    copy: 'Nusxalash',
    cardHolder: 'KARTA EGASI',
    amount: 'TO‘LOV SUMMASI',
    howToPay: 'Payme, Click, Uzum Bank yoki istalgan bank ilovasidan o‘tkazma qiling va chek rasmini shu sahifada yuklang.',
    sent: 'CHEK YUBORILDI',
    sentBody: 'Chekingiz qabul qilindi. Tasdiqlangach, tarifingiz yoqiladi.',
    another: 'Yana chek yuklash',
    file: 'To‘lov cheki (rasm yoki PDF)',
    chosen: 'Tanlangan fayl',
    note: 'Ixtiyoriy izoh',
    notePh: 'Masalan: Click orqali soat 14:25 da o‘tkazildi',
    review: 'Chekni admin tekshiradi.',
    uploading: 'Yuklanmoqda...',
    submit: 'Chekni yuborish',
    needFile: 'Iltimos, to‘lov cheki rasmini yoki PDF faylini tanlang.',
    failed: 'Chekni yuklashda xatolik yuz berdi. Qaytadan urinib ko‘ring.',
    mine: 'Mening to‘lov cheklarim',
    refresh: 'Yangilash',
    none: 'Hozircha yuborilgan to‘lov cheklaringiz yo‘q.',
    date: 'Sana',
    plan: 'Tarif',
    sum: 'Summa',
    comment: 'Izoh',
    status: 'Holat',
    pending: 'Kutilmoqda',
    approved: 'Tasdiqlandi',
    rejected: 'Rad etildi',
  },
  ru: {
    promo: 'Premium на 3 месяца: один платёж, дешевле за месяц',
    intro: 'Выберите тариф, переведите сумму на указанную карту и загрузите чек. После проверки чека тариф включится.',
    renewal: 'При досрочном продлении оставшиеся дни сохраняются, а неиспользованные минуты тарифа — нет.',
    plans: 'Тарифы',
    selected: 'Выбрано',
    cardKicker: 'ПЕРЕВОД НА КАРТУ (UZCARD / HUMO)',
    cardNumber: 'НОМЕР КАРТЫ',
    copied: 'Скопировано',
    copy: 'Копировать',
    cardHolder: 'ВЛАДЕЛЕЦ КАРТЫ',
    amount: 'СУММА ОПЛАТЫ',
    howToPay: 'Сделайте перевод из Payme, Click, Uzum Bank или любого банковского приложения и загрузите снимок чека на этой странице.',
    sent: 'ЧЕК ОТПРАВЛЕН',
    sentBody: 'Чек получен. После проверки тариф включится.',
    another: 'Загрузить ещё один чек',
    file: 'Чек об оплате (изображение или PDF)',
    chosen: 'Выбранный файл',
    note: 'Комментарий (необязательно)',
    notePh: 'Например: перевод через Click в 14:25',
    review: 'Чек проверяет администратор.',
    uploading: 'Загрузка...',
    submit: 'Отправить чек',
    needFile: 'Выберите изображение или PDF чека.',
    failed: 'Не удалось загрузить чек. Попробуйте ещё раз.',
    mine: 'Мои чеки',
    refresh: 'Обновить',
    none: 'Вы ещё не отправляли чеки.',
    date: 'Дата',
    plan: 'Тариф',
    sum: 'Сумма',
    comment: 'Комментарий',
    status: 'Статус',
    pending: 'На проверке',
    approved: 'Подтверждён',
    rejected: 'Отклонён',
  },
  de: {
    promo: 'Premium für 3 Monate: eine Zahlung, günstiger pro Monat',
    intro: 'Wählen Sie einen Tarif, überweisen Sie den Betrag auf die angegebene Karte und laden Sie den Beleg hoch. Nach der Prüfung wird der Tarif aktiviert.',
    renewal: 'Bei vorzeitiger Verlängerung bleiben die restlichen Tage erhalten, nicht genutzte Tarifminuten jedoch nicht.',
    plans: 'Tarife',
    selected: 'Ausgewählt',
    cardKicker: 'ÜBERWEISUNG AUF KARTE (UZCARD / HUMO)',
    cardNumber: 'KARTENNUMMER',
    copied: 'Kopiert',
    copy: 'Kopieren',
    cardHolder: 'KARTENINHABER',
    amount: 'BETRAG',
    howToPay: 'Überweisen Sie aus Payme, Click, Uzum Bank oder einer anderen Bank-App und laden Sie den Beleg auf dieser Seite hoch.',
    sent: 'BELEG GESENDET',
    sentBody: 'Ihr Beleg ist eingegangen. Nach der Prüfung wird der Tarif aktiviert.',
    another: 'Weiteren Beleg hochladen',
    file: 'Zahlungsbeleg (Bild oder PDF)',
    chosen: 'Ausgewählte Datei',
    note: 'Notiz (optional)',
    notePh: 'Zum Beispiel: Überweisung über Click um 14:25 Uhr',
    review: 'Der Beleg wird von einem Admin geprüft.',
    uploading: 'Wird hochgeladen...',
    submit: 'Beleg senden',
    needFile: 'Bitte wählen Sie ein Bild oder PDF des Belegs.',
    failed: 'Der Beleg konnte nicht hochgeladen werden. Bitte versuchen Sie es erneut.',
    mine: 'Meine Belege',
    refresh: 'Aktualisieren',
    none: 'Sie haben noch keine Belege gesendet.',
    date: 'Datum',
    plan: 'Tarif',
    sum: 'Betrag',
    comment: 'Notiz',
    status: 'Status',
    pending: 'In Prüfung',
    approved: 'Bestätigt',
    rejected: 'Abgelehnt',
  },
};
