'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth/context';
import {
  deleteMyAccount,
  deleteMyAudio,
  fetchMyQuota,
  fetchMySessions,
  linkTelegramMiniApp,
  requestTelegramLinkCode,
  revokeSession,
  updateMyProfile,
  type DeviceSession,
  type UserQuotaSummary,
} from '@/lib/api';
import { useTelegram } from '@/lib/telegram/context';
import { TmaIosProfile } from '@/components/TmaIosProfile';
import { useI18n } from '@/lib/i18n/context';
import { PRACTICE_DAYS, PRACTICE_MINUTES } from '@/lib/practiceSchedule';
import type { Locale } from '@/lib/i18n/types';

function intlLocale(locale: Locale): string {
  if (locale === 'ru') return 'ru-RU';
  if (locale === 'de') return 'de-DE';
  return 'uz-UZ';
}

function formatDateOnly(iso: string | null | undefined, locale: Locale): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString(intlLocale(locale), {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  } catch {
    return iso.slice(0, 10);
  }
}

function clampPercent(used: number, total: number): number {
  if (!Number.isFinite(used) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((used / total) * 100)));
}

function formatDateTime(iso: string | null | undefined, locale: Locale): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString(intlLocale(locale), {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso.slice(0, 16);
  }
}

const PROFILE_COPY: Record<
  Locale,
  {
    kicker: string;
    title: string;
    planKicker: string;
    loading: string;
    badgeUnlimited: string;
    badgeActive: string;
    badgeFree: string;
    validUntil: (date: string, days: number) => string;
    freeValidityNote: string;
    upgradePlan: string;
    speakingPractice: string;
    bonusMinutesBtn: string;
    speakingKicker: string;
    unlimited: string;
    minLeft: (n: number) => string;
    speakingUsed: (used: number, limit: number) => string;
    bonusTag: (n: number) => string;
    maxCallNote: (min: number) => string;
    writingKicker: string;
    writingLeft: (rem: number, lim: number) => string;
    writingUsed: (used: number) => string;
    placementKicker: string;
    placementLeft: (rem: number, lim: number) => string;
    placementUsed: (used: number) => string;
    lesenHorenUnlimited: string;
    adminNote: string;
    quotaErr: string;
    formKicker: string;
    fullNameLabel: string;
    fullNamePlaceholder: string;
    targetLevelLabel: string;
    examDateLabel: string;
    examDateHint: string;
    daysLabel: string;
    minutesLabel: string;
    scheduleDefault: string;
    msgScheduleSaved: string;
    activePlanInline: string;
    saving: string;
    saveChanges: string;
    audioKicker: string;
    audioDesc: string;
    audioConfirmText: string;
    deleting: string;
    yesDelete: string;
    cancel: string;
    deleteAudioBtn: string;
    dangerKicker: string;
    dangerDesc: string;
    deleteConfirmLabel: string;
    deleteAccountForever: string;
    deleteAccountBtn: string;
    tgKicker: string;
    tgTitle: string;
    tgUnlinked: string;
    tgLinkedDesc: string;
    tgUnlinkedDesc: string;
    tgLinking: string;
    tgLinkCurrent: string;
    tgGenerating: string;
    tgGetCode: string;
    tgCodeKicker: string;
    tgCodeHint: string;
    sessionsTitle: string;
    refresh: string;
    sessionsEmpty: string;
    colDevice: string;
    colIp: string;
    colTime: string;
    colAction: string;
    webBrowser: string;
    currentTag: string;
    revokeSession: string;
    msgProfileSaved: string;
    msgProfileErr: string;
    msgGoalSaved: (lvl: string) => string;
    msgSaveErr: string;
    msgSessionRevoked: string;
    msgSessionErr: string;
    msgAudioDeleted: string;
    msgAudioErr: string;
    msgDeleteKeywordErr: string;
    msgAccountErr: string;
    msgTgLinked: string;
    msgTgLinkErr: string;
    msgTgCodeErr: string;
  }
> = {
  'uz-Latn': {
    kicker: 'SHAXSIY SOZLAMALAR · MAXFIYLIK',
    title: 'Profil va ma’lumotlar nazorati',
    planKicker: 'FAOL TARIF VA LIMITLAR',
    loading: 'Yuklanmoqda...',
    badgeUnlimited: 'Cheksiz (Admin)',
    badgeActive: 'Faol obuna',
    badgeFree: 'Bepul sinov',
    validUntil: (date, days) => `Amal qilish muddati: ${date} (${days} kun qoldi)`,
    freeValidityNote: 'Muddatsiz sinov tarifi · muddat tugagach obuna avtomatik Freemium ga qaytadi',
    upgradePlan: 'Tarifni yangilash',
    speakingPractice: 'Sprechen mashqi',
    bonusMinutesBtn: '+60 kuymas daqiqa',
    speakingKicker: 'JONLI SPEAKING',
    unlimited: 'Cheksiz',
    minLeft: (n) => `${n} daq qoldi`,
    speakingUsed: (used, limit) => `Tarif: ${used} / ${limit} daq ishlatildi`,
    bonusTag: (n) => `+${n} kuymas daqiqa`,
    maxCallNote: (min) => `1 qo‘ng‘iroq maksimum ${min} daqiqa`,
    writingKicker: 'SCHREIBEN (AI TEKSHIRUV)',
    writingLeft: (rem, lim) => `${rem} / ${lim} ta qoldi`,
    writingUsed: (used) => `Bu davrda ishlatildi: ${used} ta`,
    placementKicker: 'DARAJA TESTI & LESEN / HÖREN',
    placementLeft: (rem, lim) => `${rem} / ${lim} ta qoldi`,
    placementUsed: (used) => `Daraja testi ishlatildi: ${used} ta`,
    lesenHorenUnlimited: 'Lesen / Hören: Cheksiz kirish',
    adminNote:
      'Admin hisobi barcha limitlardan ozod qilingan; oddiy mijoz cheklovlarini sinash uchun learner akkountdan foydalaning.',
    quotaErr: 'Tarif ma’lumotlarini yuklab bo‘lmadi.',
    formKicker: 'ASOSIY MA’LUMOTLAR VA IMTIHON REJASI',
    fullNameLabel: 'To‘liq ism',
    fullNamePlaceholder: 'Ismingiz va familiyangiz',
    targetLevelLabel: 'Maqsadli CEFR daraja',
    examDateLabel: 'Maqsadli imtihon sanasi',
    examDateHint: 'Telegram bot orqali imtihongacha qolgan kunlar eslatmasi yuboriladi.',
    daysLabel: 'Haftada necha kun',
    minutesLabel: 'Kuniga necha daqiqa',
    scheduleDefault: 'Tanlanmagan',
    msgScheduleSaved: 'Jadval saqlandi, haftalik reja yangilandi.',
    activePlanInline: 'Aktiv tarif:',
    saving: 'Saqlanmoqda...',
    saveChanges: 'O‘zgarishlarni saqlash',
    audioKicker: 'OVOZ YOZUVLARI MAXFIYLIGI',
    audioDesc:
      'Sprechen mashqlarida yozilgan barcha audio fayllaringizni istalgan vaqtda serverdan butunlay o‘chirishingiz mumkin.',
    audioConfirmText: 'Tasdiqlaysizmi? Barcha ovoz yozuvlari qaytarib bo‘lmaydigan tarzda o‘chiriladi.',
    deleting: 'O‘chirilmoqda...',
    yesDelete: 'Ha, o‘chirish',
    cancel: 'Bekor qilish',
    deleteAudioBtn: 'Ovoz yozuvlarimni o‘chirish',
    dangerKicker: 'XAVFLI ZONA · HISOBNI O‘CHIRISH',
    dangerDesc:
      'Hisobingiz, mashq tarixingiz va shaxsiy ma’lumotlaringiz to‘liq o‘chiriladi. Bu amalni bekor qilib bo‘lmaydi.',
    deleteConfirmLabel: 'Tasdiqlash uchun DELETE deb yozing',
    deleteAccountForever: 'Hisobni butunlay o‘chirish',
    deleteAccountBtn: 'Hisobni to‘liq o‘chirish',
    tgKicker: 'TELEGRAM MINI APP',
    tgTitle: 'Telegram akkauntini bog‘lash',
    tgUnlinked: 'Ulanmagan',
    tgLinkedDesc:
      'Hisobingiz Telegram bilan bog‘langan. Mini App va Web versiyada barcha natijalar hamda obunalaringiz yagona akkauntda sinxron ishlaydi.',
    tgUnlinkedDesc:
      'Mavjud Web hisobingizni Telegram bilan xavfsiz bog‘lang — dublikat akkaunt ochilmaydi va obunalaringiz saqlanadi.',
    tgLinking: 'Bog‘lanmoqda...',
    tgLinkCurrent: 'Ushbu Telegram akkauntni bog‘lash',
    tgGenerating: 'Yaratilmoqda...',
    tgGetCode: '6 xonali bog‘lash kodi olish',
    tgCodeKicker: '1 MARTALIK KOD (5 DAQIQA AMAL QILADI)',
    tgCodeHint: 'Ushbu kodni Telegram Mini App ichidagi hisobni bog‘lash oynasiga kiriting.',
    sessionsTitle: 'Faol qurilma sessiyalari',
    refresh: 'Yangilash',
    sessionsEmpty: 'Faol qurilma sessiyalari topilmadi.',
    colDevice: 'Qurilma / Brauzer',
    colIp: 'IP manzil',
    colTime: 'Kirish vaqti',
    colAction: 'Amal',
    webBrowser: 'Web brauzer',
    currentTag: '(Joriy)',
    revokeSession: 'Sessiyani tugatish',
    msgProfileSaved: 'Profil ma’lumotlari saqlandi.',
    msgProfileErr: 'Profilni saqlab bo‘lmadi.',
    msgGoalSaved: (lvl) => `Maqsad darajasi ${lvl} ga saqlandi.`,
    msgSaveErr: 'Saqlab bo‘lmadi.',
    msgSessionRevoked: 'Qurilma sessiyasi bekor qilindi.',
    msgSessionErr: 'Sessiyani bekor qilib bo‘lmadi.',
    msgAudioDeleted: 'Barcha ovoz yozuvlaringiz muvaffaqiyatli o‘chirildi.',
    msgAudioErr: 'Ovoz yozuvlarini o‘chirib bo‘lmadi.',
    msgDeleteKeywordErr: 'Tasdiqlash uchun DELETE so‘zini aniq kiriting.',
    msgAccountErr: 'Hisobni o‘chirib bo‘lmadi.',
    msgTgLinked: 'Telegram akkauntingiz muvaffaqiyatli bog‘landi.',
    msgTgLinkErr: 'Telegram akkauntini bog‘lab bo‘lmadi.',
    msgTgCodeErr: 'Bog‘lash kodini olib bo‘lmadi.',
  },
  ru: {
    kicker: 'ЛИЧНЫЕ НАСТРОЙКИ · КОНФИДЕНЦИАЛЬНОСТЬ',
    title: 'Профиль и управление данными',
    planKicker: 'АКТИВНЫЙ ТАРИФ И ЛИМИТЫ',
    loading: 'Загрузка...',
    badgeUnlimited: 'Безлимит (Admin)',
    badgeActive: 'Активная подписка',
    badgeFree: 'Бесплатный тест',
    validUntil: (date, days) => `Действует до: ${date} (осталось ${days} дн.)`,
    freeValidityNote: 'Бессрочный пробный тариф · после окончания подписка возвращается на Freemium',
    upgradePlan: 'Обновить тариф',
    speakingPractice: 'Практика Sprechen',
    bonusMinutesBtn: '+60 несгораемых мин',
    speakingKicker: 'ЖИВОЙ SPEAKING',
    unlimited: 'Безлимит',
    minLeft: (n) => `Осталось ${n} мин`,
    speakingUsed: (used, limit) => `Тариф: использовано ${used} / ${limit} мин`,
    bonusTag: (n) => `+${n} несгораемых мин`,
    maxCallNote: (min) => `1 звонок максимум ${min} мин`,
    writingKicker: 'SCHREIBEN (ПРОВЕРКА ИИ)',
    writingLeft: (rem, lim) => `Осталось ${rem} / ${lim}`,
    writingUsed: (used) => `Использовано за период: ${used}`,
    placementKicker: 'ТЕСТ УРОВНЯ & LESEN / HÖREN',
    placementLeft: (rem, lim) => `Осталось ${rem} / ${lim}`,
    placementUsed: (used) => `Тестов уровня пройдено: ${used}`,
    lesenHorenUnlimited: 'Lesen / Hören: безлимитный доступ',
    adminNote:
      'Аккаунт администратора освобождён от ограничений; для проверки лимитов используйте обычный аккаунт.',
    quotaErr: 'Не удалось загрузить данные тарифа.',
    formKicker: 'ОСНОВНЫЕ ДАННЫЕ И ПЛАН ЭКЗАМЕНА',
    fullNameLabel: 'Полное имя',
    fullNamePlaceholder: 'Имя и фамилия',
    targetLevelLabel: 'Целевой уровень CEFR',
    examDateLabel: 'Целевая дата экзамена',
    examDateHint: 'Telegram-бот будет напоминать о днях до экзамена.',
    daysLabel: 'Дней в неделю',
    minutesLabel: 'Минут в день',
    scheduleDefault: 'Не выбрано',
    msgScheduleSaved: 'Расписание сохранено, план на неделю обновлён.',
    activePlanInline: 'Активный тариф:',
    saving: 'Сохранение...',
    saveChanges: 'Сохранить изменения',
    audioKicker: 'КОНФИДЕНЦИАЛЬНОСТЬ АУДИОЗАПИСЕЙ',
    audioDesc:
      'Вы можете в любой момент полностью удалить с сервера все аудиозаписи из упражнений Sprechen.',
    audioConfirmText: 'Подтверждаете? Все аудиозаписи будут удалены безвозвратно.',
    deleting: 'Удаление...',
    yesDelete: 'Да, удалить',
    cancel: 'Отмена',
    deleteAudioBtn: 'Удалить мои аудиозаписи',
    dangerKicker: 'ОПАСНАЯ ЗОНА · УДАЛЕНИЕ АККАУНТА',
    dangerDesc:
      'Ваш аккаунт, история тренировок и личные данные будут полностью удалены. Это действие нельзя отменить.',
    deleteConfirmLabel: 'Введите DELETE для подтверждения',
    deleteAccountForever: 'Удалить аккаунт навсегда',
    deleteAccountBtn: 'Удалить аккаунт',
    tgKicker: 'TELEGRAM MINI APP',
    tgTitle: 'Привязка аккаунта Telegram',
    tgUnlinked: 'Не привязан',
    tgLinkedDesc:
      'Ваш аккаунт привязан к Telegram. Все результаты и подписки синхронизируются между Mini App и Web.',
    tgUnlinkedDesc:
      'Безопасно привяжите текущий Web-аккаунт к Telegram — дубликат не создаётся, подписки сохраняются.',
    tgLinking: 'Привязка...',
    tgLinkCurrent: 'Привязать этот Telegram-аккаунт',
    tgGenerating: 'Создание...',
    tgGetCode: 'Получить 6-значный код привязки',
    tgCodeKicker: 'ОДНОРАЗОВЫЙ КОД (ДЕЙСТВУЕТ 5 МИНУТ)',
    tgCodeHint: 'Введите этот код в окне привязки аккаунта внутри Telegram Mini App.',
    sessionsTitle: 'Активные сеансы устройств',
    refresh: 'Обновить',
    sessionsEmpty: 'Активных сеансов не найдено.',
    colDevice: 'Устройство / Браузер',
    colIp: 'IP-адрес',
    colTime: 'Время входа',
    colAction: 'Действие',
    webBrowser: 'Веб-браузер',
    currentTag: '(Текущий)',
    revokeSession: 'Завершить сеанс',
    msgProfileSaved: 'Данные профиля сохранены.',
    msgProfileErr: 'Не удалось сохранить профиль.',
    msgGoalSaved: (lvl) => `Целевой уровень обновлён на ${lvl}.`,
    msgSaveErr: 'Не удалось сохранить.',
    msgSessionRevoked: 'Сеанс устройства завершён.',
    msgSessionErr: 'Не удалось завершить сеанс.',
    msgAudioDeleted: 'Все ваши аудиозаписи успешно удалены.',
    msgAudioErr: 'Не удалось удалить аудиозаписи.',
    msgDeleteKeywordErr: 'Для подтверждения точно введите слово DELETE.',
    msgAccountErr: 'Не удалось удалить аккаунт.',
    msgTgLinked: 'Ваш Telegram-аккаунт успешно привязан.',
    msgTgLinkErr: 'Не удалось привязать Telegram-аккаунт.',
    msgTgCodeErr: 'Не удалось получить код привязки.',
  },
  de: {
    kicker: 'PERSÖNLICHE EINSTELLUNGEN · DATENSCHUTZ',
    title: 'Profil & Datenkontrolle',
    planKicker: 'AKTIVER TARIF & LIMITS',
    loading: 'Wird geladen...',
    badgeUnlimited: 'Unbegrenzt (Admin)',
    badgeActive: 'Aktives Abo',
    badgeFree: 'Kostenlose Testphase',
    validUntil: (date, days) => `Gültig bis: ${date} (noch ${days} Tage)`,
    freeValidityNote: 'Unbefristeter Testtarif · nach Ablauf kehrt das Abo automatisch zu Freemium zurück',
    upgradePlan: 'Tarif upgraden',
    speakingPractice: 'Sprechen üben',
    bonusMinutesBtn: '+60 Bonusminuten',
    speakingKicker: 'LIVE-SPRECHEN',
    unlimited: 'Unbegrenzt',
    minLeft: (n) => `${n} Min. übrig`,
    speakingUsed: (used, limit) => `Tarif: ${used} / ${limit} Min. verbraucht`,
    bonusTag: (n) => `+${n} Bonusminuten`,
    maxCallNote: (min) => `Max. ${min} Min. pro Gespräch`,
    writingKicker: 'SCHREIBEN (KI-KORREKTUR)',
    writingLeft: (rem, lim) => `${rem} / ${lim} übrig`,
    writingUsed: (used) => `In diesem Zeitraum genutzt: ${used}`,
    placementKicker: 'EINSTUFUNGSTEST & LESEN / HÖREN',
    placementLeft: (rem, lim) => `${rem} / ${lim} übrig`,
    placementUsed: (used) => `Einstufungstests genutzt: ${used}`,
    lesenHorenUnlimited: 'Lesen / Hören: unbegrenzter Zugang',
    adminNote:
      'Das Admin-Konto ist von allen Limits befreit; nutzen Sie zum Testen der Limits ein Lernkonto.',
    quotaErr: 'Tarifdaten konnten nicht geladen werden.',
    formKicker: 'STAMMDATEN & PRÜFUNGSPLAN',
    fullNameLabel: 'Vollständiger Name',
    fullNamePlaceholder: 'Vor- und Nachname',
    targetLevelLabel: 'Ziel-CEFR-Niveau',
    examDateLabel: 'Geplantes Prüfungsdatum',
    examDateHint: 'Der Telegram-Bot erinnert Sie an die verbleibenden Tage bis zur Prüfung.',
    daysLabel: 'Tage pro Woche',
    minutesLabel: 'Minuten pro Tag',
    scheduleDefault: 'Nicht gewählt',
    msgScheduleSaved: 'Zeitplan gespeichert, Wochenplan aktualisiert.',
    activePlanInline: 'Aktiver Tarif:',
    saving: 'Wird gespeichert...',
    saveChanges: 'Änderungen speichern',
    audioKicker: 'DATENSCHUTZ FÜR AUDIOAUFNAHMEN',
    audioDesc:
      'Sie können alle Audioaufnahmen Ihrer Sprechübungen jederzeit vollständig vom Server löschen.',
    audioConfirmText: 'Bestätigen? Alle Audioaufnahmen werden unwiderruflich gelöscht.',
    deleting: 'Wird gelöscht...',
    yesDelete: 'Ja, löschen',
    cancel: 'Abbrechen',
    deleteAudioBtn: 'Meine Audioaufnahmen löschen',
    dangerKicker: 'GEFAHRENZONE · KONTO LÖSCHEN',
    dangerDesc:
      'Ihr Konto, Ihr Übungsverlauf und alle persönlichen Daten werden vollständig gelöscht. Dies kann nicht rückgängig gemacht werden.',
    deleteConfirmLabel: 'Geben Sie DELETE zur Bestätigung ein',
    deleteAccountForever: 'Konto endgültig löschen',
    deleteAccountBtn: 'Konto vollständig löschen',
    tgKicker: 'TELEGRAM MINI APP',
    tgTitle: 'Telegram-Konto verknüpfen',
    tgUnlinked: 'Nicht verbunden',
    tgLinkedDesc:
      'Ihr Konto ist mit Telegram verknüpft. Ergebnisse und Abos sind zwischen Mini App und Web synchron.',
    tgUnlinkedDesc:
      'Verknüpfen Sie Ihr bestehendes Web-Konto sicher mit Telegram — es wird kein Duplikat erstellt.',
    tgLinking: 'Wird verknüpft...',
    tgLinkCurrent: 'Dieses Telegram-Konto verknüpfen',
    tgGenerating: 'Wird erstellt...',
    tgGetCode: '6-stelligen Verknüpfungscode abrufen',
    tgCodeKicker: 'EINMALCODE (5 MINUTEN GÜLTIG)',
    tgCodeHint: 'Geben Sie diesen Code im Verknüpfungsfenster der Telegram Mini App ein.',
    sessionsTitle: 'Aktive Gerätesitzungen',
    refresh: 'Aktualisieren',
    sessionsEmpty: 'Keine aktiven Gerätesitzungen gefunden.',
    colDevice: 'Gerät / Browser',
    colIp: 'IP-Adresse',
    colTime: 'Anmeldezeit',
    colAction: 'Aktion',
    webBrowser: 'Webbrowser',
    currentTag: '(Aktuell)',
    revokeSession: 'Sitzung beenden',
    msgProfileSaved: 'Profildaten gespeichert.',
    msgProfileErr: 'Profil konnte nicht gespeichert werden.',
    msgGoalSaved: (lvl) => `Zielniveau auf ${lvl} gespeichert.`,
    msgSaveErr: 'Speichern fehlgeschlagen.',
    msgSessionRevoked: 'Gerätesitzung beendet.',
    msgSessionErr: 'Sitzung konnte nicht beendet werden.',
    msgAudioDeleted: 'Alle Audioaufnahmen wurden gelöscht.',
    msgAudioErr: 'Audioaufnahmen konnten nicht gelöscht werden.',
    msgDeleteKeywordErr: 'Bitte geben Sie genau DELETE zur Bestätigung ein.',
    msgAccountErr: 'Konto konnte nicht gelöscht werden.',
    msgTgLinked: 'Ihr Telegram-Konto wurde erfolgreich verknüpft.',
    msgTgLinkErr: 'Telegram-Konto konnte nicht verknüpft werden.',
    msgTgCodeErr: 'Verknüpfungscode konnte nicht abgerufen werden.',
  },
};

export default function ProfilePage() {
  const router = useRouter();
  const { user, refreshUser, logout } = useAuth();
  const { isMiniApp, initData } = useTelegram();
  const { locale } = useI18n();
  const c = PROFILE_COPY[locale] ?? PROFILE_COPY['uz-Latn'];

  const [fullName, setFullName] = useState('');
  const [targetLevel, setTargetLevel] = useState<'A1' | 'A2' | 'B1' | 'B2'>('B1');
  const [targetExamDate, setTargetExamDate] = useState('');
  const [practiceDays, setPracticeDays] = useState('');
  const [practiceMinutes, setPracticeMinutes] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [sessions, setSessions] = useState<DeviceSession[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const [quota, setQuota] = useState<UserQuotaSummary | null>(null);
  const [quotaLoading, setQuotaLoading] = useState(true);

  const [audioDeleting, setAudioDeleting] = useState(false);
  const [confirmAudio, setConfirmAudio] = useState(false);

  const [confirmAccountOpen, setConfirmAccountOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [accountDeleting, setAccountDeleting] = useState(false);

  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const [tgLinkCode, setTgLinkCode] = useState<{ code: string; expiresIn: number } | null>(null);
  const [tgLinking, setTgLinking] = useState(false);

  const handleGenerateTelegramLinkCode = async () => {
    setTgLinking(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await requestTelegramLinkCode();
      setTgLinkCode({ code: res.code, expiresIn: res.expires_in_seconds });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : c.msgTgCodeErr);
    } finally {
      setTgLinking(false);
    }
  };

  const handleLinkCurrentMiniApp = async () => {
    if (!initData) return;
    setTgLinking(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await linkTelegramMiniApp(initData);
      await refreshUser();
      setStatusMessage(c.msgTgLinked);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : c.msgTgLinkErr);
    } finally {
      setTgLinking(false);
    }
  };

  useEffect(() => {
    if (!user) return;
    setFullName(user.full_name || '');
    const lvl = (user.target_cefr_level || 'B1').toUpperCase();
    if (lvl === 'A1' || lvl === 'A2' || lvl === 'B1' || lvl === 'B2') {
      setTargetLevel(lvl);
    }
    setTargetExamDate(user.target_exam_date ? user.target_exam_date.slice(0, 10) : '');
    setPracticeDays(user.practice_days_per_week ? String(user.practice_days_per_week) : '');
    setPracticeMinutes(user.daily_practice_minutes ? String(user.daily_practice_minutes) : '');
  }, [user]);

  const loadSessions = useCallback(async () => {
    setSessionsLoading(true);
    try {
      const list = await fetchMySessions();
      setSessions(list);
    } catch {
      // Non-fatal
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  const loadQuota = useCallback(async () => {
    setQuotaLoading(true);
    try {
      const data = await fetchMyQuota();
      setQuota(data);
    } catch {
      // Non-fatal
    } finally {
      setQuotaLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSessions();
    void loadQuota();
  }, [loadSessions, loadQuota]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setStatusMessage('');
    setErrorMessage('');
    try {
      await updateMyProfile({
        full_name: fullName.trim() || undefined,
        target_cefr_level: targetLevel,
        target_exam_date: targetExamDate || null,
        practice_days_per_week: practiceDays ? Number(practiceDays) : undefined,
        daily_practice_minutes: practiceMinutes ? Number(practiceMinutes) : undefined,
      });
      await refreshUser();
      setStatusMessage(c.msgProfileSaved);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : c.msgProfileErr);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    setRevokingId(sessionId);
    setStatusMessage('');
    setErrorMessage('');
    try {
      await revokeSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      setStatusMessage(c.msgSessionRevoked);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : c.msgSessionErr);
    } finally {
      setRevokingId(null);
    }
  };

  const handleDeleteAudio = async () => {
    setAudioDeleting(true);
    setStatusMessage('');
    setErrorMessage('');
    try {
      await deleteMyAudio();
      setConfirmAudio(false);
      setStatusMessage(c.msgAudioDeleted);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : c.msgAudioErr);
    } finally {
      setAudioDeleting(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      setErrorMessage(c.msgDeleteKeywordErr);
      return;
    }
    setAccountDeleting(true);
    setErrorMessage('');
    try {
      await deleteMyAccount();
      logout();
      router.replace('/');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : c.msgAccountErr);
      setAccountDeleting(false);
    }
  };

  if (isMiniApp) {
    return (
      <TmaIosProfile
        quota={quota}
        quotaLoading={quotaLoading}
        targetLevel={targetLevel}
        onChangeTargetLevel={async (lvl) => {
          setTargetLevel(lvl);
          setStatusMessage('');
          setErrorMessage('');
          try {
            await updateMyProfile({ target_cefr_level: lvl });
            await refreshUser();
            setStatusMessage(c.msgGoalSaved(lvl));
          } catch (err) {
            setErrorMessage(err instanceof Error ? err.message : c.msgSaveErr);
          }
        }}
        onChangeSchedule={async (change) => {
          setStatusMessage('');
          setErrorMessage('');
          try {
            await updateMyProfile(change);
            await refreshUser();
            setStatusMessage(c.msgScheduleSaved);
          } catch (err) {
            setErrorMessage(err instanceof Error ? err.message : c.msgSaveErr);
          }
        }}
        onDeleteAudio={handleDeleteAudio}
        audioDeleting={audioDeleting}
        onLinkMiniApp={handleLinkCurrentMiniApp}
        tgLinking={tgLinking}
        statusMessage={statusMessage}
        errorMessage={errorMessage}
      />
    );
  }

  return (
    <div className="container stack-lg" style={{ paddingTop: '2.25rem', paddingBottom: '3.5rem' }}>
      <header className="row-between rule-b" style={{ paddingBottom: '1.25rem' }}>
        <div className="stack-xs">
          <span className="kicker kicker-accent">{c.kicker}</span>
          <h1 className="display-title">{c.title}</h1>
        </div>
        <div className="row-wrap" style={{ gap: '0.5rem' }}>
          {user?.email && <span className="tag font-mono">{user.email}</span>}
          {user?.telegram_id && <span className="tag font-mono">TG #{user.telegram_id}</span>}
        </div>
      </header>

      {(statusMessage || errorMessage) && (
        <div
          className={errorMessage ? 'banner-reconnect' : 'disclaimer-bar'}
          role={errorMessage ? 'alert' : 'status'}
          aria-live="polite"
        >
          <span className="small" style={{ fontWeight: 500 }}>
            {errorMessage || statusMessage}
          </span>
        </div>
      )}

      {/* Active Plan & Quotas */}
      <section className="panel stack-md" aria-labelledby="plan-quota-heading">
        <div className="row-between row-wrap" style={{ gap: '1rem', alignItems: 'flex-start' }}>
          <div className="stack-xs">
            <span className="kicker">{c.planKicker}</span>
            <div className="row-wrap" style={{ gap: '0.6rem', alignItems: 'center' }}>
              <h2 id="plan-quota-heading" className="section-heading" style={{ margin: 0 }}>
                {quotaLoading ? c.loading : quota?.plan_name || 'Freemium'}
              </h2>
              {!quotaLoading && quota && (
                <span
                  className={
                    quota.is_unlimited || quota.current_period_end ? 'tag tag-accent' : 'tag'
                  }
                >
                  {quota.is_unlimited
                    ? c.badgeUnlimited
                    : quota.current_period_end
                      ? c.badgeActive
                      : c.badgeFree}
                </span>
              )}
            </div>
            {!quotaLoading && quota && (
              <p
                className="small muted"
                style={
                  quota.current_period_end &&
                  quota.days_remaining !== null &&
                  quota.days_remaining !== undefined &&
                  quota.days_remaining <= 3
                    ? { color: 'var(--accent)', fontWeight: 500 }
                    : undefined
                }
              >
                {quota.current_period_end
                  ? c.validUntil(formatDateOnly(quota.current_period_end, locale), quota.days_remaining ?? 0)
                  : c.freeValidityNote}
              </p>
            )}
          </div>
          <div className="row-wrap" style={{ gap: '0.5rem' }}>
            <Link href="/pricing" className="btn btn-primary btn-sm">
              {c.upgradePlan}
            </Link>
            {quota?.plan_code === 'pro' ? (
              <Link href="/sprechen" className="btn btn-outline btn-sm">
                {c.speakingPractice}
              </Link>
            ) : (
              <Link href="/pricing" className="btn btn-outline btn-sm">
                {c.bonusMinutesBtn}
              </Link>
            )}
          </div>
        </div>

        {quotaLoading ? (
          <div className="skeleton" style={{ height: '108px', width: '100%' }} />
        ) : quota ? (
          <>
            <div className="grid-12" style={{ gap: '1rem' }}>
              <div
                className="col-4 stack-xs"
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-sm, 6px)',
                  padding: '1rem',
                }}
              >
                <span className="kicker">{c.speakingKicker}</span>
                <div className="font-mono" style={{ fontSize: '1.25rem', fontWeight: 600 }}>
                  {quota.is_unlimited ? c.unlimited : c.minLeft(quota.speaking_total_remaining_min)}
                </div>
                <div className="row-wrap" style={{ gap: '0.4rem', alignItems: 'center' }}>
                  <span className="xs muted">
                    {c.speakingUsed(quota.speaking_used_min, quota.speaking_plan_limit_min)}
                  </span>
                  {quota.bonus_minutes > 0 && (
                    <span className="tag font-mono" style={{ fontSize: '0.7rem' }}>
                      {c.bonusTag(quota.bonus_minutes)}
                    </span>
                  )}
                </div>
                {!quota.is_unlimited && (
                  <div
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={clampPercent(quota.speaking_used_min, quota.speaking_plan_limit_min)}
                    style={{
                      width: '100%',
                      height: '6px',
                      background: 'var(--border)',
                      borderRadius: '999px',
                      overflow: 'hidden',
                      marginTop: '0.25rem',
                    }}
                  >
                    <div
                      style={{
                        width: `${clampPercent(quota.speaking_used_min, quota.speaking_plan_limit_min)}%`,
                        height: '100%',
                        background:
                          clampPercent(quota.speaking_used_min, quota.speaking_plan_limit_min) >= 90
                            ? 'var(--accent)'
                            : 'var(--fg)',
                        transition: 'width 0.25s ease',
                      }}
                    />
                  </div>
                )}
                <span className="xs muted">
                  {c.maxCallNote(Math.round(quota.max_call_sec / 60))}
                </span>
              </div>

              <div
                className="col-4 stack-xs"
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-sm, 6px)',
                  padding: '1rem',
                }}
              >
                <span className="kicker">{c.writingKicker}</span>
                <div className="font-mono" style={{ fontSize: '1.25rem', fontWeight: 600 }}>
                  {quota.is_unlimited || quota.writing_limit === null
                    ? c.unlimited
                    : c.writingLeft(quota.writing_remaining ?? 0, quota.writing_limit)}
                </div>
                <span className="xs muted">{c.writingUsed(quota.writing_used)}</span>
                {!quota.is_unlimited && quota.writing_limit !== null && (
                  <div
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={clampPercent(quota.writing_used, quota.writing_limit)}
                    style={{
                      width: '100%',
                      height: '6px',
                      background: 'var(--border)',
                      borderRadius: '999px',
                      overflow: 'hidden',
                      marginTop: '0.25rem',
                    }}
                  >
                    <div
                      style={{
                        width: `${clampPercent(quota.writing_used, quota.writing_limit)}%`,
                        height: '100%',
                        background:
                          clampPercent(quota.writing_used, quota.writing_limit) >= 90
                            ? 'var(--accent)'
                            : 'var(--fg)',
                        transition: 'width 0.25s ease',
                      }}
                    />
                  </div>
                )}
              </div>

              <div
                className="col-4 stack-xs"
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-sm, 6px)',
                  padding: '1rem',
                }}
              >
                <span className="kicker">{c.placementKicker}</span>
                <div className="font-mono" style={{ fontSize: '1.25rem', fontWeight: 600 }}>
                  {quota.is_unlimited || quota.placement_limit === null
                    ? c.unlimited
                    : c.placementLeft(
                        Math.max(0, quota.placement_limit - quota.placement_used),
                        quota.placement_limit
                      )}
                </div>
                <span className="xs muted">{c.placementUsed(quota.placement_used)}</span>
                <span className="xs muted">{c.lesenHorenUnlimited}</span>
              </div>
            </div>

            {quota.is_unlimited && (
              <p className="xs muted rule-t" style={{ paddingTop: '0.75rem' }}>
                {c.adminNote}
              </p>
            )}
          </>
        ) : (
          <p className="small muted">{c.quotaErr}</p>
        )}
      </section>

      {/* Profile Form */}
      <section className="grid-12" style={{ gap: '1.5rem' }}>
        <form onSubmit={handleSaveProfile} className="col-7 panel stack-md">
          <span className="kicker">{c.formKicker}</span>

          <div className="field">
            <label htmlFor="profile-name" className="label">
              {c.fullNameLabel}
            </label>
            <input
              id="profile-name"
              type="text"
              className="input"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder={c.fullNamePlaceholder}
            />
          </div>

          <div className="grid-12" style={{ gap: '1rem' }}>
            <div className="col-6 field">
              <label htmlFor="profile-cefr" className="label">
                {c.targetLevelLabel}
              </label>
              <select
                id="profile-cefr"
                className="select font-mono"
                value={targetLevel}
                onChange={(e) => setTargetLevel(e.target.value as 'A1' | 'A2' | 'B1' | 'B2')}
              >
                <option value="A1">A1 — Start Deutsch 1 / Goethe A1</option>
                <option value="A2">A2 — Start Deutsch / Goethe A2</option>
                <option value="B1">B1 — Goethe / telc / CEFR B1</option>
                <option value="B2">B2 — Goethe / telc / CEFR B2</option>
              </select>
            </div>

            <div className="col-6 field">
              <label htmlFor="profile-exam-date" className="label">
                {c.examDateLabel}
              </label>
              <input
                id="profile-exam-date"
                type="date"
                className="input font-mono"
                value={targetExamDate}
                onChange={(e) => setTargetExamDate(e.target.value)}
              />
              <span className="xs muted">{c.examDateHint}</span>
            </div>
          </div>

          <div className="grid-12" style={{ gap: '1rem' }}>
            <div className="col-6 field">
              <label htmlFor="profile-days" className="label">
                {c.daysLabel}
              </label>
              <select
                id="profile-days"
                className="select font-mono"
                value={practiceDays}
                onChange={(e) => setPracticeDays(e.target.value)}
              >
                {!practiceDays && <option value="">{c.scheduleDefault}</option>}
                {PRACTICE_DAYS.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-6 field">
              <label htmlFor="profile-minutes" className="label">
                {c.minutesLabel}
              </label>
              <select
                id="profile-minutes"
                className="select font-mono"
                value={practiceMinutes}
                onChange={(e) => setPracticeMinutes(e.target.value)}
              >
                {!practiceMinutes && <option value="">{c.scheduleDefault}</option>}
                {PRACTICE_MINUTES.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="row-between rule-t" style={{ paddingTop: '0.75rem' }}>
            <span className="xs muted">
              {c.activePlanInline} <strong>{quota?.plan_name || user?.plan_name || 'Freemium'}</strong>
            </span>
            <button type="submit" className="btn btn-primary" disabled={savingProfile}>
              {savingProfile ? c.saving : c.saveChanges}
            </button>
          </div>
        </form>

        {/* Privacy & Data Deletion Panel (TZ 9.2) */}
        <div className="col-5 stack-md">
          <div className="panel stack-md">
            <span className="kicker">{c.audioKicker}</span>
            <p className="small muted">{c.audioDesc}</p>
            {confirmAudio ? (
              <div className="stack-xs">
                <p className="xs" style={{ color: 'var(--accent)', fontWeight: 500 }}>
                  {c.audioConfirmText}
                </p>
                <div className="row-wrap">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={audioDeleting}
                    onClick={() => void handleDeleteAudio()}
                  >
                    {audioDeleting ? c.deleting : c.yesDelete}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setConfirmAudio(false)}
                  >
                    {c.cancel}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setConfirmAudio(true)}
              >
                {c.deleteAudioBtn}
              </button>
            )}
          </div>

          <div
            className="panel stack-md"
            style={{ borderLeft: '3px solid var(--accent)' }}
          >
            <span className="kicker kicker-accent">{c.dangerKicker}</span>
            <p className="small muted">{c.dangerDesc}</p>
            {confirmAccountOpen ? (
              <div className="stack-sm">
                <div className="field">
                  <label htmlFor="confirm-delete-input" className="label">
                    {c.deleteConfirmLabel}
                  </label>
                  <input
                    id="confirm-delete-input"
                    type="text"
                    className="input font-mono"
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder="DELETE"
                  />
                </div>
                <div className="row-wrap">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={accountDeleting}
                    onClick={() => void handleDeleteAccount()}
                  >
                    {accountDeleting ? c.deleting : c.deleteAccountForever}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setConfirmAccountOpen(false);
                      setDeleteConfirmText('');
                    }}
                  >
                    {c.cancel}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setConfirmAccountOpen(true)}
              >
                {c.deleteAccountBtn}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Telegram Account Linking */}
      <section className="panel stack-sm" aria-labelledby="tg-link-heading">
        <div className="row-between">
          <div className="stack-xs">
            <span className="kicker">{c.tgKicker}</span>
            <h2 id="tg-link-heading" className="section-heading">
              {c.tgTitle}
            </h2>
          </div>
          {user?.telegram_id ? (
            <span className="tag font-mono tag-dark">
              {user.telegram_username ? `@${user.telegram_username}` : `TG #${user.telegram_id}`}
            </span>
          ) : (
            <span className="tag font-mono">{c.tgUnlinked}</span>
          )}
        </div>

        {user?.telegram_id ? (
          <p className="small muted" style={{ margin: 0 }}>
            {c.tgLinkedDesc}
          </p>
        ) : (
          <div className="stack-sm">
            <p className="small muted" style={{ margin: 0 }}>
              {c.tgUnlinkedDesc}
            </p>
            <div className="row-wrap" style={{ gap: '0.6rem' }}>
              {isMiniApp && initData ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={tgLinking}
                  onClick={() => void handleLinkCurrentMiniApp()}
                >
                  {tgLinking ? c.tgLinking : c.tgLinkCurrent}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={tgLinking}
                  onClick={() => void handleGenerateTelegramLinkCode()}
                >
                  {tgLinking ? c.tgGenerating : c.tgGetCode}
                </button>
              )}
            </div>
            {tgLinkCode && (
              <div
                className="stack-xs"
                style={{
                  padding: '0.85rem 1rem',
                  borderRadius: '10px',
                  border: '1px solid var(--rule-strong)',
                  backgroundColor: 'var(--surface-alt)',
                }}
              >
                <span className="kicker">{c.tgCodeKicker}</span>
                <strong className="font-mono" style={{ fontSize: '1.5rem', letterSpacing: '0.2em' }}>
                  {tgLinkCode.code}
                </strong>
                <span className="xs muted">{c.tgCodeHint}</span>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Active Device Sessions */}
      <section className="stack-sm" aria-labelledby="sessions-heading">
        <div className="row-between">
          <h2 id="sessions-heading" className="section-heading">
            {c.sessionsTitle}
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => void loadSessions()}
            disabled={sessionsLoading}
          >
            {c.refresh}
          </button>
        </div>

        {sessionsLoading ? (
          <div className="skeleton" style={{ height: '100px', width: '100%' }} />
        ) : sessions.length === 0 ? (
          <div className="panel">
            <p className="small muted">{c.sessionsEmpty}</p>
          </div>
        ) : (
          <div className="table-wrap table-wrap-cards surface rule-all">
            <table className="swiss-table swiss-table-cards">
              <thead>
                <tr>
                  <th>{c.colDevice}</th>
                  <th>{c.colIp}</th>
                  <th>{c.colTime}</th>
                  <th>{c.colAction}</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.id}>
                    <td data-label={c.colDevice} className="td-stack">
                      <div className="stack-xs">
                        <span style={{ fontWeight: 500 }}>
                          {s.device_name || c.webBrowser}
                          {s.is_current ? ` ${c.currentTag}` : ''}
                        </span>
                        {s.user_agent && (
                          <span className="xs muted" style={{ maxWidth: '42ch', wordBreak: 'break-word' }}>
                            {s.user_agent}
                          </span>
                        )}
                      </div>
                    </td>
                    <td data-label={c.colIp} className="font-mono xs">{s.ip_address || '—'}</td>
                    <td data-label={c.colTime} className="font-mono xs">{formatDateTime(s.last_used_at || s.created_at, locale)}</td>
                    <td data-label={c.colAction} className="td-stack">
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={revokingId === s.id}
                        onClick={() => void handleRevokeSession(s.id)}
                      >
                        {revokingId === s.id ? '...' : c.revokeSession}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
