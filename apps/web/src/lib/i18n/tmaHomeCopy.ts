import type { Locale } from './types';

export interface TmaHomeCopy {
  weekdays: string[];
  dayNames: string[];
  week: string;
  calendar: string;
  today: string;
  emptyTitle: string;
  emptyLead: string;
  emptyCta: string;
  start: string;
  toggle: string;
  min: string;
  done: string;
  planned: string;
  free: string;
  more: string;
  placement: string;
  words: string;
  exam: string;
  streak: string;
  level: string;
  weekDone: string;
  loadError: string;
  retry: string;
  saveError: string;
  days: (n: number) => string;
  /** What the persona says, depending on today's plan. */
  pending: (n: number) => string;
  allDone: string;
  nothing: string;
}

export const TMA_HOME_COPY: Record<Locale, TmaHomeCopy> = {
  'uz-Latn': {
    weekdays: ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'],
    dayNames: ['Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba', 'Yakshanba'],
    week: 'Haftalik reja',
    calendar: 'Kalendar',
    today: 'Bugun',
    emptyTitle: 'Bu kunga mashq yo‘q',
    emptyLead: 'Rejadan tashqari ham gaplashish mumkin.',
    emptyCta: 'Mashq boshlash',
    start: 'Boshlash',
    toggle: 'Bajarildi deb belgilash',
    min: 'daq',
    done: 'bajarildi',
    planned: 'rejada',
    free: 'mashq yo‘q',
    more: 'Yana',
    placement: 'Daraja testi',
    words: 'Lug‘at va xatolarim',
    exam: 'Imtihon sanasi',
    streak: 'Ketma-ket',
    level: 'Maqsad',
    weekDone: 'Shu hafta',
    loadError: 'Rejani yuklab bo‘lmadi.',
    retry: 'Qayta urinish',
    saveError: 'Saqlab bo‘lmadi. Qayta urinib ko‘ring.',
    days: (n) => `${n} kun`,
    pending: (n) => (n === 1 ? 'Bugun bitta mashqimiz bor. Boshlaymizmi?' : `Bugun ${n} ta mashqimiz bor. Boshlaymizmi?`),
    allDone: 'Bugungi mashqlar bajarildi, zo‘r! Yana biroz gaplashamizmi?',
    nothing: 'Bugun rejada mashq yo‘q. Shunchaki gaplashamizmi?',
  },
  ru: {
    weekdays: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'],
    dayNames: ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'],
    week: 'План на неделю',
    calendar: 'Календарь',
    today: 'Сегодня',
    emptyTitle: 'На этот день заданий нет',
    emptyLead: 'Можно потренироваться и вне плана.',
    emptyCta: 'Начать тренировку',
    start: 'Начать',
    toggle: 'Отметить выполненным',
    min: 'мин',
    done: 'выполнено',
    planned: 'в плане',
    free: 'нет заданий',
    more: 'Ещё',
    placement: 'Тест уровня',
    words: 'Словарь и мои ошибки',
    exam: 'Дата экзамена',
    streak: 'Подряд',
    level: 'Цель',
    weekDone: 'За неделю',
    loadError: 'Не удалось загрузить план.',
    retry: 'Повторить',
    saveError: 'Не удалось сохранить. Попробуйте ещё раз.',
    days: (n) => `${n} дн.`,
    pending: (n) => `Заданий на сегодня: ${n}. Начнём?`,
    allDone: 'Всё на сегодня готово, отлично! Поговорим ещё немного?',
    nothing: 'Сегодня по плану ничего нет. Просто поболтаем?',
  },
  de: {
    weekdays: ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'],
    dayNames: ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'],
    week: 'Wochenplan',
    calendar: 'Kalender',
    today: 'Heute',
    emptyTitle: 'Für diesen Tag ist nichts geplant',
    emptyLead: 'Sie können auch außerhalb des Plans üben.',
    emptyCta: 'Übung starten',
    start: 'Starten',
    toggle: 'Als erledigt markieren',
    min: 'Min.',
    done: 'erledigt',
    planned: 'geplant',
    free: 'nichts geplant',
    more: 'Mehr',
    placement: 'Einstufungstest',
    words: 'Vokabeln und Fehler',
    exam: 'Prüfungstermin',
    streak: 'Serie',
    level: 'Ziel',
    weekDone: 'Diese Woche',
    loadError: 'Der Plan konnte nicht geladen werden.',
    retry: 'Erneut versuchen',
    saveError: 'Speichern fehlgeschlagen. Bitte versuchen Sie es erneut.',
    days: (n) => `${n} ${n === 1 ? 'Tag' : 'Tage'}`,
    pending: (n) => (n === 1 ? 'Heute steht eine Übung an. Fangen wir an?' : `Heute stehen ${n} Übungen an. Fangen wir an?`),
    allDone: 'Für heute ist alles erledigt, super! Reden wir noch ein bisschen?',
    nothing: 'Heute steht nichts im Plan. Reden wir einfach ein bisschen?',
  },
};
