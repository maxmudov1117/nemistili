import type { Locale } from './types';

export interface AdminPasswordCopy {
  unlockTitle: string;
  unlockLead: string;
  setupTitle: string;
  setupLead: string;
  changeTitle: string;
  changeLead: string;
  password: string;
  current: string;
  next: string;
  repeat: string;
  open: string;
  save: string;
  cancel: string;
  wait: string;
  show: string;
  wrong: string;
  locked: string;
  tooShort: string;
  mismatch: string;
  failed: string;
  retry: string;
  home: string;
}

export const ADMIN_PASSWORD_COPY: Record<Locale, AdminPasswordCopy> = {
  'uz-Latn': {
    unlockTitle: 'Admin parolini kiriting',
    unlockLead: 'Admin panel qo‘shimcha parol bilan himoyalangan. Parol shu qurilmada 8 soat amal qiladi.',
    setupTitle: 'Admin parolini o‘rnating',
    setupLead: 'Bu parol har kirishda so‘raladi. Kamida 12 belgi, boshqa joyda ishlatilmagan bo‘lsin. Unutilsa, faqat serverda tiklanadi.',
    changeTitle: 'Admin parolini almashtirish',
    changeLead: 'Boshqa qurilmalarda admin panel qayta parol so‘raydi.',
    password: 'Parol',
    current: 'Hozirgi parol',
    next: 'Yangi parol',
    repeat: 'Yangi parolni takrorlang',
    open: 'Kirish',
    save: 'Saqlash',
    cancel: 'Bekor qilish',
    wait: 'Tekshirilmoqda...',
    show: 'Parolni ko‘rsatish',
    wrong: 'Parol noto‘g‘ri. 5 marta xato yozilsa, kirish 15 daqiqaga yopiladi.',
    locked: 'Ko‘p marta xato yozildi. 15 daqiqadan keyin qayta urinib ko‘ring.',
    tooShort: 'Parol kamida 12 belgidan iborat bo‘lsin.',
    mismatch: 'Parollar bir xil emas.',
    failed: 'Server bilan aloqa bo‘lmadi. Qayta urinib ko‘ring.',
    retry: 'Qayta urinish',
    home: 'Bosh sahifa',
  },
  ru: {
    unlockTitle: 'Введите пароль администратора',
    unlockLead: 'Панель защищена дополнительным паролем. На этом устройстве он действует 8 часов.',
    setupTitle: 'Установите пароль администратора',
    setupLead: 'Этот пароль будет запрашиваться при входе. Минимум 12 символов, не используйте пароль с других сайтов. Если забудете, сбросить его можно только на сервере.',
    changeTitle: 'Сменить пароль администратора',
    changeLead: 'На других устройствах пароль потребуется снова.',
    password: 'Пароль',
    current: 'Текущий пароль',
    next: 'Новый пароль',
    repeat: 'Повторите новый пароль',
    open: 'Войти',
    save: 'Сохранить',
    cancel: 'Отмена',
    wait: 'Проверка...',
    show: 'Показать пароль',
    wrong: 'Неверный пароль. После 5 ошибок вход закроется на 15 минут.',
    locked: 'Слишком много ошибок. Попробуйте снова через 15 минут.',
    tooShort: 'Пароль должен содержать минимум 12 символов.',
    mismatch: 'Пароли не совпадают.',
    failed: 'Нет связи с сервером. Попробуйте ещё раз.',
    retry: 'Повторить',
    home: 'На главную',
  },
  de: {
    unlockTitle: 'Admin-Passwort eingeben',
    unlockLead: 'Der Admin-Bereich ist mit einem zusätzlichen Passwort geschützt. Es gilt auf diesem Gerät 8 Stunden.',
    setupTitle: 'Admin-Passwort festlegen',
    setupLead: 'Dieses Passwort wird bei jedem Zugang abgefragt. Mindestens 12 Zeichen, nicht von anderen Seiten übernehmen. Vergessene Passwörter lassen sich nur auf dem Server zurücksetzen.',
    changeTitle: 'Admin-Passwort ändern',
    changeLead: 'Auf anderen Geräten wird das Passwort erneut abgefragt.',
    password: 'Passwort',
    current: 'Aktuelles Passwort',
    next: 'Neues Passwort',
    repeat: 'Neues Passwort wiederholen',
    open: 'Öffnen',
    save: 'Speichern',
    cancel: 'Abbrechen',
    wait: 'Wird geprüft...',
    show: 'Passwort anzeigen',
    wrong: 'Falsches Passwort. Nach 5 Fehlversuchen ist der Zugang 15 Minuten gesperrt.',
    locked: 'Zu viele Fehlversuche. Bitte versuchen Sie es in 15 Minuten erneut.',
    tooShort: 'Das Passwort muss mindestens 12 Zeichen haben.',
    mismatch: 'Die Passwörter stimmen nicht überein.',
    failed: 'Keine Verbindung zum Server. Bitte versuchen Sie es erneut.',
    retry: 'Erneut versuchen',
    home: 'Zur Startseite',
  },
};
