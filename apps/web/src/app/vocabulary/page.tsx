'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  createVocabularyCard,
  deleteVocabularyCard,
  fetchMyVocabulary,
  reviewVocabularyCard,
  type VocabularyCard,
  type VocabularyDeckResponse,
} from '@/lib/api';
import { playGermanAudio, stopGermanAudio } from '@/lib/germanTts';
import { useI18n } from '@/lib/i18n/context';
import type { Locale } from '@/lib/i18n/types';

type FilterType = 'all' | 'mistake' | 'phrase' | 'custom' | 'mastered';

interface VocabCopy {
  kicker: string;
  title: string;
  subtitle: string;
  closeForm: string;
  addWordBtn: string;
  backToSpeak: string;
  errLoad: string;
  errReview: string;
  errDelete: string;
  errCreate: string;
  formKicker: string;
  frontLabel: string;
  frontPlaceholder: string;
  backLabel: string;
  backPlaceholder: string;
  noteLabel: string;
  notePlaceholder: string;
  cefrLabel: string;
  saving: string;
  save: string;
  statsAria: string;
  kpiAll: string;
  kpiAllCaption: string;
  kpiMistakes: string;
  kpiMistakesCaption: string;
  kpiPhrases: string;
  kpiPhrasesCaption: string;
  kpiMastered: string;
  kpiMasteredPct: (pct: number) => string;
  filterAll: string;
  filterMistake: string;
  filterPhrase: string;
  filterCustom: string;
  filterMastered: string;
  viewModeAria: string;
  modeFlashcard: string;
  modeList: (count: number) => string;
  typeMistake: string;
  typePhrase: string;
  typeCustom: string;
  emptyFilterKicker: string;
  emptyFilterTitle: string;
  emptyFilterBodyBefore: string;
  emptyFilterBodyAfter: string;
  showAllCards: (count: number) => string;
  emptyAllKicker: string;
  emptyAllTitle: string;
  emptyAllBody: string;
  startSpeaking: string;
  cardCounter: (current: number, total: number) => string;
  masteredSummary: (mastered: number, total: number, pct: number) => string;
  flippedMistakeTag: string;
  flippedPhraseTag: string;
  tapToFront: string;
  tapToAnswer: string;
  listenAudio: string;
  reviewAgain: string;
  markMastered: string;
  masteredBadge: string;
  audioShort: string;
  deleteBtn: string;
}

const VOCAB_COPY: Record<Locale, VocabCopy> = {
  'uz-Latn': {
    kicker: 'SHAXSIY LUG‘AT · SPACED REPETITION',
    title: 'Xatolarim va yangi so‘zlar',
    subtitle:
      'Gaplashish mashqlarida AI tuzatgan xatolar va saqlangan iboralar avtomatik shu yerda yig‘iladi.',
    closeForm: 'Formani yopish',
    addWordBtn: '+ Yangi so‘z qo‘shish',
    backToSpeak: 'Gaplashishga qaytish',
    errLoad: 'Lug‘at ma’lumotlarini yuklab bo‘lmadi.',
    errReview: 'Natijani saqlab bo‘lmadi.',
    errDelete: 'Kartochkani o‘chirib bo‘lmadi.',
    errCreate: 'Kartochka qo‘shib bo‘lmadi.',
    formKicker: 'YANGI FLASHCARD QO‘SHISH',
    frontLabel: 'Nemischa so‘z yoki gap',
    frontPlaceholder: 'Masalan: sich auf etwas freuen',
    backLabel: 'To‘g‘ri variant yoki tarjima',
    backPlaceholder: 'Masalan: biror narsadan xursand bo‘lib kutmoq',
    noteLabel: 'Izoh (ixtiyoriy)',
    notePlaceholder: 'Masalan: auf + Akkusativ ishlatiladi',
    cefrLabel: 'CEFR',
    saving: 'Saqlanmoqda...',
    save: 'Saqlash',
    statsAria: 'Lug‘at statistikasi',
    kpiAll: 'JAMI KARTALAR',
    kpiAllCaption: 'Barcha saqlanganlar',
    kpiMistakes: 'XATOLARIM',
    kpiMistakesCaption: 'Gaplashish tahlilidan',
    kpiPhrases: 'YANGI IBORALAR',
    kpiPhrasesCaption: 'Suhbatdan yig‘ilgan',
    kpiMastered: 'O‘ZLASHTIRILDI',
    kpiMasteredPct: (pct) => `${pct}% bajarildi`,
    filterAll: 'Hammasi',
    filterMistake: 'Xatolarim',
    filterPhrase: 'Iboralar',
    filterCustom: 'Shaxsiy',
    filterMastered: 'O‘zlashtirildi',
    viewModeAria: 'Ko‘rinish rejimi',
    modeFlashcard: 'Flashcard mashqi',
    modeList: (count) => `Ro‘yxat (${count})`,
    typeMistake: 'XATO TUZATISH',
    typePhrase: 'YANGI IBORA',
    typeCustom: 'SHAXSIY SO‘Z',
    emptyFilterKicker: 'FILTR BO‘YICHA BO‘SH',
    emptyFilterTitle: 'Bu bo‘limda hozircha kartochka yo‘q',
    emptyFilterBodyBefore: 'Boshqa bo‘limlarda jami ',
    emptyFilterBodyAfter: ' ta kartochka saqlangan. Ularni ko‘rish yoki yangi so‘z qo‘shish mumkin.',
    showAllCards: (count) => `Barcha kartalarni ko‘rish (${count})`,
    emptyAllKicker: 'HOZIRCHA BO‘SH',
    emptyAllTitle: 'Hali saqlangan xato yoki so‘z yo‘q',
    emptyAllBody:
      'Gaplashish bo‘limida nemis personasi bilan suhbatlashing — AI tuzatgan xatolar avtomatik shu yerda paydo bo‘ladi yoki o‘zingiz so‘z qo‘shishingiz mumkin.',
    startSpeaking: 'Gaplashishni boshlash →',
    cardCounter: (current, total) => `Karta ${current} / ${total}`,
    masteredSummary: (mastered, total, pct) => `O‘zlashtirildi: ${mastered}/${total} (${pct}%)`,
    flippedMistakeTag: 'TO‘G‘RI VARIANT',
    flippedPhraseTag: 'TARJIMA / MA’NOSI',
    tapToFront: 'Old tomonni ko‘rish uchun bosing',
    tapToAnswer: 'Javobni ko‘rish uchun kartani bosing',
    listenAudio: 'Ovozda eshitish',
    reviewAgain: 'Yana takrorlash',
    markMastered: 'O‘zlashtirdim',
    masteredBadge: 'O‘zlashtirildi',
    audioShort: 'Ovoz',
    deleteBtn: 'O‘chirish',
  },
  ru: {
    kicker: 'ЛИЧНЫЙ СЛОВАРЬ · SPACED REPETITION',
    title: 'Мои ошибки и новые слова',
    subtitle:
      'Ошибки, исправленные ИИ во время разговора, и сохранённые выражения автоматически собираются здесь.',
    closeForm: 'Закрыть форму',
    addWordBtn: '+ Добавить слово',
    backToSpeak: 'К разговору',
    errLoad: 'Не удалось загрузить словарь.',
    errReview: 'Не удалось сохранить результат.',
    errDelete: 'Не удалось удалить карточку.',
    errCreate: 'Не удалось добавить карточку.',
    formKicker: 'ДОБАВИТЬ НОВУЮ КАРТОЧКУ',
    frontLabel: 'Немецкое слово или фраза',
    frontPlaceholder: 'Например: sich auf etwas freuen',
    backLabel: 'Правильный вариант или перевод',
    backPlaceholder: 'Например: с радостью ждать чего-либо',
    noteLabel: 'Пояснение (необязательно)',
    notePlaceholder: 'Например: используется с auf + Akkusativ',
    cefrLabel: 'CEFR',
    saving: 'Сохранение...',
    save: 'Сохранить',
    statsAria: 'Статистика словаря',
    kpiAll: 'ВСЕГО КАРТОЧЕК',
    kpiAllCaption: 'Все сохранённые',
    kpiMistakes: 'МОИ ОШИБКИ',
    kpiMistakesCaption: 'Из анализа речи',
    kpiPhrases: 'НОВЫЕ ФРАЗЫ',
    kpiPhrasesCaption: 'Собранные из диалога',
    kpiMastered: 'УСВОЕНО',
    kpiMasteredPct: (pct) => `Выполнено ${pct}%`,
    filterAll: 'Все',
    filterMistake: 'Ошибки',
    filterPhrase: 'Фразы',
    filterCustom: 'Личные',
    filterMastered: 'Усвоено',
    viewModeAria: 'Режим просмотра',
    modeFlashcard: 'Карточки',
    modeList: (count) => `Список (${count})`,
    typeMistake: 'ИСПРАВЛЕНИЕ ОШИБКИ',
    typePhrase: 'НОВАЯ ФРАЗА',
    typeCustom: 'ЛИЧНОЕ СЛОВО',
    emptyFilterKicker: 'ПУСТО ПО ФИЛЬТРУ',
    emptyFilterTitle: 'В этом разделе пока нет карточек',
    emptyFilterBodyBefore: 'В других разделах сохранено ',
    emptyFilterBodyAfter: ' карточек. Вы можете посмотреть их или добавить новое слово.',
    showAllCards: (count) => `Показать все карточки (${count})`,
    emptyAllKicker: 'ПОКА ПУСТО',
    emptyAllTitle: 'Сохранённых ошибок и слов пока нет',
    emptyAllBody:
      'Поговорите с немецким персонажем в разделе «Говорить» — исправленные ИИ ошибки появятся здесь автоматически, или добавьте слово вручную.',
    startSpeaking: 'Начать разговор →',
    cardCounter: (current, total) => `Карточка ${current} / ${total}`,
    masteredSummary: (mastered, total, pct) => `Усвоено: ${mastered}/${total} (${pct}%)`,
    flippedMistakeTag: 'ПРАВИЛЬНЫЙ ВАРИАНТ',
    flippedPhraseTag: 'ПЕРЕВОД / ЗНАЧЕНИЕ',
    tapToFront: 'Нажмите, чтобы увидеть лицевую сторону',
    tapToAnswer: 'Нажмите на карточку, чтобы увидеть ответ',
    listenAudio: 'Прослушать',
    reviewAgain: 'Повторить ещё раз',
    markMastered: 'Усвоено',
    masteredBadge: 'Усвоено',
    audioShort: 'Звук',
    deleteBtn: 'Удалить',
  },
  de: {
    kicker: 'PERSÖNLICHER WORTSCHATZ · SPACED REPETITION',
    title: 'Meine Fehler & neue Wörter',
    subtitle:
      'Von der KI im Gespräch korrigierte Fehler und gespeicherte Ausdrücke werden hier automatisch gesammelt.',
    closeForm: 'Formular schließen',
    addWordBtn: '+ Wort hinzufügen',
    backToSpeak: 'Zum Sprechen',
    errLoad: 'Wortschatz konnte nicht geladen werden.',
    errReview: 'Ergebnis konnte nicht gespeichert werden.',
    errDelete: 'Karte konnte nicht gelöscht werden.',
    errCreate: 'Karte konnte nicht hinzugefügt werden.',
    formKicker: 'NEUE KARTEIKARTE HINZUFÜGEN',
    frontLabel: 'Deutsches Wort oder Satz',
    frontPlaceholder: 'Zum Beispiel: sich auf etwas freuen',
    backLabel: 'Richtige Variante oder Übersetzung',
    backPlaceholder: 'Zum Beispiel: erwartungsvoll und froh sein',
    noteLabel: 'Notiz (optional)',
    notePlaceholder: 'Zum Beispiel: auf + Akkusativ',
    cefrLabel: 'CEFR',
    saving: 'Wird gespeichert...',
    save: 'Speichern',
    statsAria: 'Wortschatzstatistik',
    kpiAll: 'KARTEN GESAMT',
    kpiAllCaption: 'Alle gespeicherten',
    kpiMistakes: 'MEINE FEHLER',
    kpiMistakesCaption: 'Aus der Sprachanalyse',
    kpiPhrases: 'NEUE AUSDRÜCKE',
    kpiPhrasesCaption: 'Aus dem Gespräch',
    kpiMastered: 'GEMEISTERT',
    kpiMasteredPct: (pct) => `${pct}% geschafft`,
    filterAll: 'Alle',
    filterMistake: 'Fehler',
    filterPhrase: 'Ausdrücke',
    filterCustom: 'Eigene',
    filterMastered: 'Gemeistert',
    viewModeAria: 'Ansichtsmodus',
    modeFlashcard: 'Karteikarten',
    modeList: (count) => `Liste (${count})`,
    typeMistake: 'FEHLERKORREKTUR',
    typePhrase: 'NEUER AUSDRUCK',
    typeCustom: 'EIGENES WORT',
    emptyFilterKicker: 'NACH FILTER LEER',
    emptyFilterTitle: 'In diesem Bereich gibt es noch keine Karten',
    emptyFilterBodyBefore: 'In anderen Bereichen sind insgesamt ',
    emptyFilterBodyAfter: ' Karten gespeichert. Sie können sie ansehen oder ein neues Wort hinzufügen.',
    showAllCards: (count) => `Alle Karten anzeigen (${count})`,
    emptyAllKicker: 'NOCH LEER',
    emptyAllTitle: 'Noch keine gespeicherten Fehler oder Wörter',
    emptyAllBody:
      'Sprechen Sie im Bereich „Sprechen“ mit einer Persona — von der KI korrigierte Fehler erscheinen hier automatisch oder Sie fügen eigene Wörter hinzu.',
    startSpeaking: 'Sprechen starten →',
    cardCounter: (current, total) => `Karte ${current} / ${total}`,
    masteredSummary: (mastered, total, pct) => `Gemeistert: ${mastered}/${total} (${pct}%)`,
    flippedMistakeTag: 'RICHTIGE VARIANTE',
    flippedPhraseTag: 'ÜBERSETZUNG / BEDEUTUNG',
    tapToFront: 'Tippen für Vorderseite',
    tapToAnswer: 'Auf die Karte tippen für die Antwort',
    listenAudio: 'Anhören',
    reviewAgain: 'Nochmal üben',
    markMastered: 'Gemeistert',
    masteredBadge: 'Gemeistert',
    audioShort: 'Audio',
    deleteBtn: 'Löschen',
  },
};

function computeStats(nextCards: VocabularyCard[]) {
  return {
    total: nextCards.length,
    mistakes_count: nextCards.filter((c) => c.card_type === 'mistake').length,
    phrases_count: nextCards.filter((c) => c.card_type === 'phrase').length,
    custom_count: nextCards.filter((c) => c.card_type === 'custom').length,
    mastered_count: nextCards.filter((c) => c.mastered).length,
    due_count: nextCards.filter((c) => !c.mastered).length,
  };
}

export default function VocabularyPage() {
  const { locale } = useI18n();
  const c = VOCAB_COPY[locale] ?? VOCAB_COPY['uz-Latn'];

  const [deck, setDeck] = useState<VocabularyDeckResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [mode, setMode] = useState<'flashcard' | 'list'>('flashcard');
  const [filter, setFilter] = useState<FilterType>('all');
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [reviewing, setReviewing] = useState(false);

  // Add custom card form
  const [showAddForm, setShowAddForm] = useState(false);
  const [frontInput, setFrontInput] = useState('');
  const [backInput, setBackInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [cefrInput, setCefrInput] = useState<'A2' | 'B1' | 'B2'>('B1');
  const [saving, setSaving] = useState(false);

  const loadDeck = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const data = await fetchMyVocabulary();
      setDeck(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : c.errLoad);
    } finally {
      setLoading(false);
    }
  }, [c.errLoad]);

  useEffect(() => {
    void loadDeck();
    return () => stopGermanAudio();
  }, [loadDeck]);

  const cards = deck?.cards ?? [];
  const stats = deck?.stats ?? computeStats(cards);

  const filteredCards = useMemo(() => {
    if (filter === 'all') return cards;
    if (filter === 'mastered') return cards.filter((c) => c.mastered);
    return cards.filter((c) => c.card_type === filter);
  }, [cards, filter]);

  const dueQueue = useMemo(() => {
    const nowMs = Date.now();
    const dueNow = filteredCards.filter(
      (c) =>
        !c.mastered &&
        (!c.next_review_at || new Date(c.next_review_at).getTime() <= nowMs)
    );
    if (dueNow.length > 0) return dueNow;
    const unmastered = filteredCards.filter((c) => !c.mastered);
    return unmastered.length > 0 ? unmastered : filteredCards;
  }, [filteredCards]);

  const currentCard: VocabularyCard | undefined =
    dueQueue.length > 0 ? dueQueue[cardIndex % dueQueue.length] : undefined;

  const masteredPct =
    stats.total > 0 ? Math.round((stats.mastered_count / stats.total) * 100) : 0;

  const handleSelectFilter = (next: FilterType) => {
    setFilter(next);
    setCardIndex(0);
    setFlipped(false);
  };

  const handleReview = async (known: boolean) => {
    if (!currentCard || reviewing) return;
    setReviewing(true);
    try {
      const updated = await reviewVocabularyCard(currentCard.id, known);
      setDeck((prev) => {
        if (!prev) return prev;
        const nextCards = prev.cards.map((c) => (c.id === updated.id ? updated : c));
        return { cards: nextCards, stats: computeStats(nextCards) };
      });
      setFlipped(false);
      setCardIndex((i) => i + 1);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : c.errReview);
    } finally {
      setReviewing(false);
    }
  };

  const handleDelete = async (cardId: string) => {
    try {
      await deleteVocabularyCard(cardId);
      setDeck((prev) => {
        if (!prev) return prev;
        const nextCards = prev.cards.filter((c) => c.id !== cardId);
        return { cards: nextCards, stats: computeStats(nextCards) };
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : c.errDelete);
    }
  };

  const handleAddCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!frontInput.trim() || !backInput.trim()) return;
    setSaving(true);
    setErrorMsg('');
    try {
      const created = await createVocabularyCard({
        front_de: frontInput.trim(),
        back_de: backInput.trim(),
        explanation_uz: noteInput.trim(),
        cefr_level: cefrInput,
      });
      setDeck((prev) => {
        const nextCards = [created, ...(prev?.cards ?? [])];
        return { cards: nextCards, stats: computeStats(nextCards) };
      });
      setFrontInput('');
      setBackInput('');
      setNoteInput('');
      setShowAddForm(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : c.errCreate);
    } finally {
      setSaving(false);
    }
  };

  const typeLabel = (t: VocabularyCard['card_type']) => {
    if (t === 'mistake') return c.typeMistake;
    if (t === 'phrase') return c.typePhrase;
    return c.typeCustom;
  };

  const kpiItems: Array<{
    key: FilterType;
    label: string;
    value: number;
    caption: string;
    accent: string;
  }> = [
    {
      key: 'all',
      label: c.kpiAll,
      value: stats.total,
      caption: c.kpiAllCaption,
      accent: 'var(--ink)',
    },
    {
      key: 'mistake',
      label: c.kpiMistakes,
      value: stats.mistakes_count,
      caption: c.kpiMistakesCaption,
      accent: 'var(--accent)',
    },
    {
      key: 'phrase',
      label: c.kpiPhrases,
      value: stats.phrases_count,
      caption: c.kpiPhrasesCaption,
      accent: 'var(--amber)',
    },
    {
      key: 'mastered',
      label: c.kpiMastered,
      value: stats.mastered_count,
      caption: c.kpiMasteredPct(masteredPct),
      accent: 'var(--emerald)',
    },
  ];

  const filterOptions: Array<{ id: FilterType; label: string; count: number }> = [
    { id: 'all', label: c.filterAll, count: stats.total },
    { id: 'mistake', label: c.filterMistake, count: stats.mistakes_count },
    { id: 'phrase', label: c.filterPhrase, count: stats.phrases_count },
    { id: 'custom', label: c.filterCustom, count: stats.custom_count },
    { id: 'mastered', label: c.filterMastered, count: stats.mastered_count },
  ];

  return (
    <div className="container stack-lg" style={{ paddingTop: '2.25rem', paddingBottom: '4rem' }}>
      <header className="row-between row-wrap rule-b" style={{ gap: '1rem', paddingBottom: '1.35rem' }}>
        <div className="stack-xs">
          <span className="kicker kicker-accent">{c.kicker}</span>
          <h1 className="display-title" style={{ margin: 0 }}>
            {c.title}
          </h1>
          <p className="small muted" style={{ margin: 0, maxWidth: '58ch' }}>
            {c.subtitle}
          </p>
        </div>

        <div className="row-wrap" style={{ gap: '0.6rem' }}>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            style={{ minHeight: '42px' }}
            onClick={() => setShowAddForm((v) => !v)}
          >
            {showAddForm ? c.closeForm : c.addWordBtn}
          </button>
          <Link href="/sprechen" className="btn btn-outline btn-sm" style={{ minHeight: '42px' }}>
            {c.backToSpeak}
          </Link>
        </div>
      </header>

      {errorMsg && (
        <div className="banner-reconnect" role="alert">
          <span className="small">{errorMsg}</span>
        </div>
      )}

      {showAddForm && (
        <form
          onSubmit={handleAddCard}
          className="panel stack-md"
          style={{ borderTop: '3px solid var(--accent)' }}
        >
          <span className="kicker">{c.formKicker}</span>
          <div className="grid-12" style={{ gap: '1rem' }}>
            <div className="col-6 field">
              <label htmlFor="vocab-front" className="label">
                {c.frontLabel}
              </label>
              <input
                id="vocab-front"
                type="text"
                className="input"
                value={frontInput}
                onChange={(e) => setFrontInput(e.target.value)}
                placeholder={c.frontPlaceholder}
                required
              />
            </div>
            <div className="col-6 field">
              <label htmlFor="vocab-back" className="label">
                {c.backLabel}
              </label>
              <input
                id="vocab-back"
                type="text"
                className="input"
                value={backInput}
                onChange={(e) => setBackInput(e.target.value)}
                placeholder={c.backPlaceholder}
                required
              />
            </div>
          </div>
          <div className="grid-12" style={{ gap: '1rem', alignItems: 'end' }}>
            <div className="col-6 field">
              <label htmlFor="vocab-note" className="label">
                {c.noteLabel}
              </label>
              <input
                id="vocab-note"
                type="text"
                className="input"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder={c.notePlaceholder}
              />
            </div>
            <div className="col-3 field">
              <label htmlFor="vocab-cefr" className="label">
                {c.cefrLabel}
              </label>
              <select
                id="vocab-cefr"
                className="select font-mono"
                value={cefrInput}
                onChange={(e) => setCefrInput(e.target.value as 'A2' | 'B1' | 'B2')}
              >
                <option value="A2">A2</option>
                <option value="B1">B1</option>
                <option value="B2">B2</option>
              </select>
            </div>
            <div className="col-3">
              <button
                type="submit"
                className="btn btn-primary"
                style={{ width: '100%', minHeight: '44px' }}
                disabled={saving}
              >
                {saving ? c.saving : c.save}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* 4 Full-Width Interactive KPI Cards */}
      <section className="sw-vocab-kpi-grid" aria-label={c.statsAria}>
        {kpiItems.map((kpi) => {
          const active = filter === kpi.key;
          return (
            <button
              key={kpi.key}
              type="button"
              onClick={() => handleSelectFilter(kpi.key)}
              className={`sw-vocab-kpi-card${active ? ' is-active' : ''}`}
              style={{ borderTop: `3px solid ${kpi.accent}` }}
            >
              <span className="kicker" style={{ fontSize: '0.68rem', letterSpacing: '0.07em' }}>
                {kpi.label}
              </span>
              <strong
                className="font-mono"
                style={{ fontSize: '1.9rem', fontWeight: 700, lineHeight: 1.1, color: kpi.accent }}
              >
                {kpi.value}
              </strong>
              <span className="xs muted">{kpi.caption}</span>
            </button>
          );
        })}
      </section>

      {/* Unified Filter & Mode Toolbar */}
      <div className="sw-vocab-toolbar">
        <div className="row-wrap sw-vocab-filters" style={{ gap: '0.45rem' }}>
          {filterOptions.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`sw-vocab-filter-btn${filter === f.id ? ' is-active' : ''}`}
              onClick={() => handleSelectFilter(f.id)}
            >
              <span>{f.label}</span>
              <span className="font-mono" style={{ fontSize: '0.72rem', opacity: 0.78 }}>
                ({f.count})
              </span>
            </button>
          ))}
        </div>

        <div className="sw-vocab-segment" role="tablist" aria-label={c.viewModeAria}>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'flashcard'}
            className={`sw-vocab-segment-btn${mode === 'flashcard' ? ' is-active' : ''}`}
            onClick={() => setMode('flashcard')}
          >
            {c.modeFlashcard}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'list'}
            className={`sw-vocab-segment-btn${mode === 'list' ? ' is-active' : ''}`}
            onClick={() => setMode('list')}
          >
            {c.modeList(filteredCards.length)}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="skeleton" style={{ height: '270px', width: '100%', borderRadius: '18px' }} />
      ) : filteredCards.length === 0 ? (
        <section
          className="panel stack-md"
          style={{
            textAlign: 'center',
            padding: '3.25rem 1.5rem',
            alignItems: 'center',
            borderTop: '3px solid var(--rule-strong)',
          }}
        >
          <span
            aria-hidden="true"
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '12px',
              backgroundColor: 'var(--surface-alt)',
              border: '1px solid var(--rule)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--ink-muted)',
            }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <line x1="7" y1="10" x2="17" y2="10" />
              <line x1="7" y1="14" x2="13" y2="14" />
            </svg>
          </span>

          {cards.length > 0 ? (
            <>
              <div className="stack-xs" style={{ alignItems: 'center' }}>
                <span className="kicker">{c.emptyFilterKicker}</span>
                <h2 className="section-heading" style={{ margin: 0 }}>
                  {c.emptyFilterTitle}
                </h2>
                <p className="small muted" style={{ maxWidth: '46ch', margin: 0 }}>
                  {c.emptyFilterBodyBefore}
                  <strong>{cards.length}</strong>
                  {c.emptyFilterBodyAfter}
                </p>
              </div>
              <div className="row-wrap" style={{ gap: '0.6rem', justifyContent: 'center' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  style={{ minHeight: '42px' }}
                  onClick={() => handleSelectFilter('all')}
                >
                  {c.showAllCards(cards.length)}
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ minHeight: '42px' }}
                  onClick={() => setShowAddForm(true)}
                >
                  {c.addWordBtn}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="stack-xs" style={{ alignItems: 'center' }}>
                <span className="kicker">{c.emptyAllKicker}</span>
                <h2 className="section-heading" style={{ margin: 0 }}>
                  {c.emptyAllTitle}
                </h2>
                <p className="small muted" style={{ maxWidth: '48ch', margin: 0 }}>
                  {c.emptyAllBody}
                </p>
              </div>
              <Link href="/sprechen" className="btn btn-primary btn-sm" style={{ minHeight: '42px' }}>
                {c.startSpeaking}
              </Link>
            </>
          )}
        </section>
      ) : mode === 'flashcard' && currentCard ? (
        <section className="stack-md" style={{ maxWidth: '720px', width: '100%', marginInline: 'auto' }}>
          {/* Progress header */}
          <div className="stack-xs">
            <div className="row-between" style={{ alignItems: 'center' }}>
              <span className="xs font-mono muted">
                {c.cardCounter((cardIndex % dueQueue.length) + 1, dueQueue.length)}
              </span>
              <div className="row-wrap" style={{ gap: '0.5rem', alignItems: 'center' }}>
                <span className="xs font-mono muted">
                  {c.masteredSummary(stats.mastered_count, stats.total, masteredPct)}
                </span>
                <span className="tag font-mono">{currentCard.cefr_level}</span>
              </div>
            </div>
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={masteredPct}
              style={{
                width: '100%',
                height: '6px',
                borderRadius: '999px',
                backgroundColor: 'var(--rule)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${masteredPct}%`,
                  height: '100%',
                  backgroundColor: 'var(--emerald)',
                  transition: 'width 260ms ease',
                }}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className="sw-flashcard"
            style={{
              borderTop: `4px solid ${
                currentCard.card_type === 'mistake' ? 'var(--accent)' : 'var(--ink)'
              }`,
            }}
          >
            <span
              className="tag font-mono"
              style={{
                color: flipped
                  ? 'var(--emerald)'
                  : currentCard.card_type === 'mistake'
                    ? 'var(--accent)'
                    : 'var(--ink-muted)',
                borderColor: flipped
                  ? 'var(--emerald)'
                  : currentCard.card_type === 'mistake'
                    ? 'var(--accent)'
                    : 'var(--rule)',
              }}
            >
              {flipped
                ? currentCard.card_type === 'mistake'
                  ? c.flippedMistakeTag
                  : c.flippedPhraseTag
                : typeLabel(currentCard.card_type)}
            </span>

            <span
              lang="de"
              className="font-serif"
              style={{
                fontSize: '1.55rem',
                fontWeight: 700,
                lineHeight: 1.4,
                maxWidth: '34ch',
                color: flipped ? 'var(--emerald)' : 'var(--ink)',
              }}
            >
              {flipped ? currentCard.back_de : currentCard.front_de}
            </span>

            {flipped && currentCard.explanation_uz && (
              <span className="small muted" style={{ maxWidth: '50ch', lineHeight: 1.5 }}>
                {currentCard.explanation_uz}
              </span>
            )}

            <span className="xs font-mono muted">
              {flipped ? c.tapToFront : c.tapToAnswer}
            </span>
          </button>

          <div className="row-between row-wrap sw-mobile-sticky-bar" style={{ gap: '0.65rem' }}>
            <button
              type="button"
              className="btn btn-outline"
              style={{ minHeight: '44px', display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}
              onClick={() =>
                playGermanAudio(
                  currentCard.card_type === 'mistake'
                    ? currentCard.back_de
                    : currentCard.front_de
                )
              }
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
              </svg>
              <span>{c.listenAudio}</span>
            </button>

            <div className="row-wrap" style={{ gap: '0.6rem', flex: '1 1 auto', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-outline"
                style={{ minHeight: '44px', borderColor: 'var(--accent)', color: 'var(--accent)' }}
                disabled={reviewing}
                onClick={() => void handleReview(false)}
              >
                {c.reviewAgain}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ minHeight: '44px', backgroundColor: 'var(--emerald)', borderColor: 'var(--emerald)' }}
                disabled={reviewing}
                onClick={() => void handleReview(true)}
              >
                {c.markMastered}
              </button>
            </div>
          </div>
        </section>
      ) : (
        <section className="stack-xs">
          {filteredCards.map((card) => (
            <article
              key={card.id}
              className="panel row-between row-wrap"
              style={{
                gap: '0.85rem',
                alignItems: 'center',
                borderLeft: `3px solid ${
                  card.card_type === 'mistake'
                    ? 'var(--accent)'
                    : card.mastered
                      ? 'var(--emerald)'
                      : 'var(--ink)'
                }`,
              }}
            >
              <div className="stack-xs" style={{ flex: '1 1 280px' }}>
                <div className="row-wrap" style={{ gap: '0.45rem', alignItems: 'center' }}>
                  <span className="kicker">{typeLabel(card.card_type)}</span>
                  <span className="tag font-mono" style={{ fontSize: '0.68rem' }}>
                    {card.cefr_level}
                  </span>
                  {card.mastered && (
                    <span
                      className="tag font-mono"
                      style={{ color: 'var(--emerald)', borderColor: 'var(--emerald)', fontSize: '0.68rem' }}
                    >
                      {c.masteredBadge}
                    </span>
                  )}
                </div>
                <span lang="de" className="small" style={{ fontWeight: 700 }}>
                  {card.front_de}
                </span>
                <span lang="de" className="small" style={{ color: 'var(--emerald)', fontWeight: 600 }}>
                  → {card.back_de}
                </span>
                {card.explanation_uz && (
                  <span className="xs muted">{card.explanation_uz}</span>
                )}
              </div>
              <div className="row-wrap" style={{ gap: '0.45rem' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() =>
                    playGermanAudio(card.card_type === 'mistake' ? card.back_de : card.front_de)
                  }
                >
                  {c.audioShort}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => void handleDelete(card.id)}
                >
                  {c.deleteBtn}
                </button>
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
