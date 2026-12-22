import type { Locale } from './types';

/** Names of practice topics. Codes come from the API (learning_plan/topics.py). */
const TOPIC_NAMES: Record<string, Record<Locale, string>> = {
  perfekt: { 'uz-Latn': 'Perfekt zamoni', ru: 'Perfekt', de: 'Perfekt' },
  nebensatz: { 'uz-Latn': 'weil, obwohl, dass', ru: 'weil, obwohl, dass', de: 'weil, obwohl, dass' },
  word_order: { 'uz-Latn': 'So‘z tartibi', ru: 'Порядок слов', de: 'Wortstellung' },
  cases: { 'uz-Latn': 'Dativ va Akkusativ', ru: 'Dativ и Akkusativ', de: 'Dativ und Akkusativ' },
  articles: { 'uz-Latn': 'Artikllar (der, die, das)', ru: 'Артикли (der, die, das)', de: 'Artikel (der, die, das)' },
  prepositions: { 'uz-Latn': 'Predloglar', ru: 'Предлоги', de: 'Präpositionen' },
  konjunktiv2: { 'uz-Latn': 'Konjunktiv II', ru: 'Konjunktiv II', de: 'Konjunktiv II' },
  adjectives: { 'uz-Latn': 'Sifat qo‘shimchalari', ru: 'Окончания прилагательных', de: 'Adjektivendungen' },
  polite_requests: { 'uz-Latn': 'Iltimos va taklif', ru: 'Просьбы и предложения', de: 'Bitten und Vorschläge' },
  linking_ideas: { 'uz-Latn': 'Fikrni bog‘lash', ru: 'Связная речь', de: 'Gedanken verbinden' },
  reading: { 'uz-Latn': 'O‘qib tushunish', ru: 'Понимание текста', de: 'Leseverstehen' },
  listening: { 'uz-Latn': 'Eshitib tushunish', ru: 'Понимание на слух', de: 'Hörverstehen' },
};

/** Localized topic name, or the given text for exercises and skills outside the topic list. */
export function topicName(code: string | null | undefined, locale: Locale, fallback = ''): string {
  return (code && Object.hasOwn(TOPIC_NAMES, code) && TOPIC_NAMES[code][locale]) || fallback;
}
