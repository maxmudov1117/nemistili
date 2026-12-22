import type { Locale } from './types';

export interface MiniTestCopy {
  kicker: string;
  heading: string;
  lead: string;
  start: string;
  question: (current: number, total: number) => string;
  choose: string;
  skip: string;
  resultLabel: string;
  belowA1: string;
  result: (correct: number, total: number) => string;
  note: string;
  mistakes: string;
  cta: string;
  again: string;
}

export const MINI_TEST_COPY: Record<Locale, MiniTestCopy> = {
  'uz-Latn': {
    kicker: 'MINI-TEST · 2 DAQIQA',
    heading: 'Nemischa darajangizni hozir tekshiring',
    lead: '8 ta qisqa savol. Ro‘yxatdan o‘tish shart emas.',
    start: 'Boshlash',
    question: (c, t) => `${c}-savol, jami ${t} ta`,
    choose: 'Bo‘sh joyga mos so‘zni tanlang',
    skip: 'Bilmayman',
    resultLabel: 'Taxminiy grammatika darajangiz',
    belowA1: 'A1 dan boshlang',
    result: (c, t) => `${t} ta savoldan ${c} tasi to‘g‘ri`,
    note: 'Taxminiy baho — rasmiy imtihon natijasi emas. Bu test faqat grammatikani tekshiradi. To‘liq daraja testida o‘qish, tinglash, yozish va gapirish ham bor.',
    mistakes: 'To‘g‘ri javoblar',
    cta: 'To‘liq daraja testiga o‘tish',
    again: 'Qaytadan',
  },
  ru: {
    kicker: 'МИНИ-ТЕСТ · 2 МИНУТЫ',
    heading: 'Проверьте свой немецкий прямо сейчас',
    lead: '8 коротких вопросов. Регистрация не нужна.',
    start: 'Начать',
    question: (c, t) => `Вопрос ${c} из ${t}`,
    choose: 'Выберите слово для пропуска',
    skip: 'Не знаю',
    resultLabel: 'Ваш ориентировочный уровень грамматики',
    belowA1: 'Начните с A1',
    result: (c, t) => `Верно ${c} из ${t}`,
    note: 'Ориентировочная оценка — не официальный результат экзамена. Этот тест проверяет только грамматику. В полном тесте есть чтение, аудирование, письмо и говорение.',
    mistakes: 'Правильные ответы',
    cta: 'Перейти к полному тесту уровня',
    again: 'Пройти ещё раз',
  },
  de: {
    kicker: 'MINI-TEST · 2 MINUTEN',
    heading: 'Prüfen Sie Ihr Deutsch jetzt',
    lead: '8 kurze Fragen. Ohne Registrierung.',
    start: 'Starten',
    question: (c, t) => `Frage ${c} von ${t}`,
    choose: 'Welches Wort passt in die Lücke?',
    skip: 'Weiß ich nicht',
    resultLabel: 'Ihr geschätztes Grammatikniveau',
    belowA1: 'Beginnen Sie mit A1',
    result: (c, t) => `${c} von ${t} richtig`,
    note: 'Richtwert — kein offizielles Prüfungsergebnis. Dieser Test prüft nur Grammatik. Der vollständige Einstufungstest umfasst auch Lesen, Hören, Schreiben und Sprechen.',
    mistakes: 'Richtige Antworten',
    cta: 'Zum vollständigen Einstufungstest',
    again: 'Noch einmal',
  },
};
