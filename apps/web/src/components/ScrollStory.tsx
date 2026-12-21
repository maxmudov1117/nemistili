'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/lib/i18n/context';
import type { Locale } from '@/lib/i18n/types';
import { AcousticWaveform } from './AcousticWaveform';
import { CefrScaleBar } from './CefrScaleBar';

type StageIndex = 0 | 1 | 2 | 3;

interface StageCopy {
  num: string;
  title: string;
  summary: string;
  statusTag: string;
}

interface StoryDictionary {
  kicker: string;
  heading: string;
  subtitle: string;
  stages: [StageCopy, StageCopy, StageCopy, StageCopy];
  speakPromptLabel: string;
  speakPromptDe: string;
  speakTimerLabel: string;
  speakModeTag: string;
  transcriptHeader: string;
  transcriptNote: string;
  scoreHeader: string;
  scoreDisclaimer: string;
  criteria: [
    { label: string; score: number; note: string },
    { label: string; score: number; note: string },
    { label: string; score: number; note: string },
  ];
  correctionHeader: string;
  originalLabel: string;
  correctedLabel: string;
  explanationLabel: string;
  explanationText: string;
}

const STORY_COPY: Record<Locale, StoryDictionary> = {
  'uz-Latn': {
    kicker: '01—04 · BAHOLASH JARAYONI',
    heading: 'Nutqdan aniq tuzatishgacha to‘rt bosqich',
    subtitle:
      'Har bir javob real vaqtda yozib olinadi, so‘zma-so‘z matnga aylantiriladi, mezonlar bo‘yicha baholanadi va xatolar aniq ko‘rsatiladi.',
    stages: [
      {
        num: '01',
        title: 'Gapiring',
        summary: 'Goethe / telc / CEFR B1 formatidagi savolga jonli mikrofonda javob bering.',
        statusTag: 'OVOZ YOZILMOQDA',
      },
      {
        num: '02',
        title: 'Matnga aylanishi',
        summary: 'Nutqingiz xatolarni yashirmasdan vaqt belgilari bilan aniq yoziladi.',
        statusTag: 'SO‘ZMA-SO‘Z MATN',
      },
      {
        num: '03',
        title: 'Baho',
        summary: 'CEFR darajasi, ishonchlilik oralig‘i (±4) va uch asosiy mezon ko‘rsatiladi.',
        statusTag: 'TAXMINIY BAHO',
      },
      {
        num: '04',
        title: 'Tuzatish',
        summary: 'Asl jumla va to‘g‘ri nemischa shakl grammatik izoh bilan yonma-yon.',
        statusTag: 'GRAMMATIK IZOH',
      },
    ],
    speakPromptLabel: 'B1 FORMATI · 2-QISM · MAVZU',
    speakPromptDe: '„Erzählen Sie über eine Reise, die Sie vor Kurzem gemacht haben.“',
    speakTimerLabel: 'Qolgan vaqt',
    speakModeTag: 'Haqiqiy imtihon tartibi',
    transcriptHeader: 'AYTILGAN NUTQ MATNI',
    transcriptNote: 'Xatolar avtomatik tuzatilmaydi — baholash uchun asl nutq saqlanadi.',
    scoreHeader: 'BAHOLASH NATIJASI',
    scoreDisclaimer: 'Taxminiy baho — rasmiy Goethe / telc / CEFR natijasi emas.',
    criteria: [
      { label: 'Grammatik', score: 66, note: 'Perfekt (sein) va weil gap tartibi' },
      { label: 'Wortschatz', score: 78, note: 'B1 mavzuga mos lug‘at boyligi' },
      { label: 'Flüssigkeit', score: 79, note: 'Barqaror sur’at, qisqa pauzalar' },
    ],
    correctionHeader: 'ANIG‘I BILAN SOLISHTIRISH',
    originalLabel: 'Siz aytgan shakl',
    correctedLabel: 'To‘g‘ri nemischa shakl',
    explanationLabel: 'Qoida izohi',
    explanationText:
      '„fahren“ harakat fe’li Perfekt zamonida „sein“ yordamchi fe’li bilan tuslanadi („bin gefahren“). „weil“ bog‘lovchisidan keyin kesim gap oxiriga o‘tadi („dort wohnt“).',
  },
  ru: {
    kicker: '01—04 · ПРОЦЕСС ОЦЕНКИ',
    heading: 'Четыре шага от речи к точному исправлению',
    subtitle:
      'Каждый ответ записывается в реальном времени, расшифровывается дословно с таймкодами, оценивается по критериям CEFR и сопровождается разбором.',
    stages: [
      {
        num: '01',
        title: 'Говорите',
        summary: 'Ответьте в микрофон на задание формата Goethe / telc / CEFR B1.',
        statusTag: 'ЗАПИСЬ ГОЛОСА',
      },
      {
        num: '02',
        title: 'Расшифровка',
        summary: 'Речь фиксируется дословно без сглаживания ошибок, с таймкодами.',
        statusTag: 'ТЕКСТ ДОСЛОВНО',
      },
      {
        num: '03',
        title: 'Оценка',
        summary: 'Шкала CEFR с доверительным интервалом (±4) и разбивка по критериям.',
        statusTag: 'ОРИЕНТИРОВОЧНО',
      },
      {
        num: '04',
        title: 'Исправление',
        summary: 'Оригинальная фраза рядом с корректным вариантом и объяснением правила.',
        statusTag: 'РАЗБОР ГРАММАТИКИ',
      },
    ],
    speakPromptLabel: 'ФОРМАТ B1 · ЧАСТЬ 2 · ЗАДАНИЕ',
    speakPromptDe: '„Erzählen Sie über eine Reise, die Sie vor Kurzem gemacht haben.“',
    speakTimerLabel: 'Время ответа',
    speakModeTag: 'Режим экзамена',
    transcriptHeader: 'ТЕКСТ ВАШЕГО ОТВЕТА',
    transcriptNote: 'Ошибки не исправляются автоматически — сохраняется точная речь кандидата.',
    scoreHeader: 'РЕЗУЛЬТАТ ОЦЕНКИ',
    scoreDisclaimer: 'Ориентировочная оценка — не является официальным результатом Goethe / telc / CEFR.',
    criteria: [
      { label: 'Grammatik', score: 66, note: 'Perfekt с sein и порядок слов после weil' },
      { label: 'Wortschatz', score: 78, note: 'Лексика соответствует теме уровня B1' },
      { label: 'Flüssigkeit', score: 79, note: 'Ровный темп, минимальные паузы' },
    ],
    correctionHeader: 'СРАВНЕНИЕ И ИСПРАВЛЕНИЕ',
    originalLabel: 'Ваш ответ',
    correctedLabel: 'Корректный вариант',
    explanationLabel: 'Пояснение правила',
    explanationText:
      'Глагол движения „fahren“ образует Perfekt со вспомогательным „sein“ („bin gefahren“). После союза „weil“ спрягаемый глагол ставится в конец придаточного предложения („dort wohnt“).',
  },
  de: {
    kicker: '01—04 · BEWERTUNGSABLAUF',
    heading: 'In vier Schritten vom Sprechen zur Korrektur',
    subtitle:
      'Jede Antwort wird live erfasst, wortgetreu mit Zeitstempeln transkribiert, nach CEFR-Kriterien bewertet und präzise korrigiert.',
    stages: [
      {
        num: '01',
        title: 'Sprechen',
        summary: 'Beantworten Sie eine authentische Goethe- / telc- / CEFR-B1-Aufgabe per Mikrofon.',
        statusTag: 'SPRACHAUFNAHME',
      },
      {
        num: '02',
        title: 'Textausgabe',
        summary: 'Wortgetreue Niederschrift inklusive realer Fehler und Zeitmarken.',
        statusTag: 'WORTGETREU',
      },
      {
        num: '03',
        title: 'Bewertung',
        summary: 'CEFR-Skala mit Konfidenzintervall (±4) und drei Kernkriterien.',
        statusTag: 'RICHTWERT',
      },
      {
        num: '04',
        title: 'Korrektur',
        summary: 'Direkter Vergleich von Original und Zielstruktur mit klarer Regel.',
        statusTag: 'GRAMMATIK-ERKLÄRUNG',
      },
    ],
    speakPromptLabel: 'FORMAT B1 · TEIL 2 · IMPULS',
    speakPromptDe: '„Erzählen Sie über eine Reise, die Sie vor Kurzem gemacht haben.“',
    speakTimerLabel: 'Sprechzeit',
    speakModeTag: 'Prüfungsmodus',
    transcriptHeader: 'GESPROCHENER TEXT',
    transcriptNote: 'Fehler werden nicht geglättet — die Originaläußerung bleibt prüfbar.',
    scoreHeader: 'BEWERTUNGSERGEBNIS',
    scoreDisclaimer: 'Richtwert — kein offizielles Goethe-, telc- oder CEFR-Prüfungsergebnis.',
    criteria: [
      { label: 'Grammatik', score: 66, note: 'Perfekt mit sein & Nebensatzstellung nach weil' },
      { label: 'Wortschatz', score: 78, note: 'Themenadäquater B1-Wortschatz' },
      { label: 'Flüssigkeit', score: 79, note: 'Gleichmäßiges Tempo, kurze Pausen' },
    ],
    correctionHeader: 'DIREKTVERGLEICH & KORREKTUR',
    originalLabel: 'Originaläußerung',
    correctedLabel: 'Korrigierte Form',
    explanationLabel: 'Grammatikerklärung',
    explanationText:
      'Das Bewegungsverb „fahren“ bildet das Perfekt mit „sein“ („bin gefahren“). Nach der Subjunktion „weil“ steht das konjugierte Verb am Satzende („dort wohnt“).',
  },
};

export function ScrollStory() {
  const { locale } = useI18n();
  const copy = STORY_COPY[locale];
  const [activeStage, setActiveStage] = useState<StageIndex>(0);
  const triggerRefs = useRef<(HTMLDivElement | null)[]>([null, null, null, null]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return;

    const nodes = triggerRefs.current.filter((n): n is HTMLDivElement => n !== null);
    if (nodes.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idx = Number((entry.target as HTMLElement).dataset.stageIndex);
            if (idx >= 0 && idx <= 3) {
              setActiveStage(idx as StageIndex);
            }
          }
        }
      },
      {
        rootMargin: '-30% 0px -45% 0px',
        threshold: 0.15,
      }
    );

    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);

  const currentStage = copy.stages[activeStage];

  return (
    <section
      aria-labelledby="scroll-story-heading"
      className="scroll-story rule-b"
    >
      {/* Editorial Section Header */}
      <div className="grid-12" style={{ paddingBottom: '2rem' }}>
        <div className="col-7 stack-xs">
          <span className="kicker kicker-accent">{copy.kicker}</span>
          <h2 id="scroll-story-heading" className="display-title">
            {copy.heading}
          </h2>
        </div>
        <div className="col-5" style={{ alignSelf: 'end', paddingTop: '0.5rem' }}>
          <p className="small muted">{copy.subtitle}</p>
        </div>
      </div>

      {/* Asymmetric 2-column Swiss Layout separated by 1px vertical rule */}
      <div className="scroll-story-grid">
        {/* Left Column: Sticky Editorial Index */}
        <div className="scroll-story-index stack-md">
          <div role="tablist" aria-label={copy.heading}>
            {copy.stages.map((stage, idx) => {
              const isActive = activeStage === idx;
              return (
                <button
                  key={stage.num}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-current={isActive ? 'step' : undefined}
                  className="scroll-story-step-btn"
                  onClick={() => setActiveStage(idx as StageIndex)}
                >
                  <span
                    className="font-mono small"
                    style={{
                      fontWeight: 600,
                      color: isActive ? 'var(--accent)' : 'var(--ink-muted)',
                    }}
                  >
                    {stage.num}
                  </span>
                  <span className="stack-xs">
                    <span
                      style={{
                        fontWeight: isActive ? 600 : 500,
                        fontSize: '1rem',
                        lineHeight: 1.25,
                      }}
                    >
                      {stage.title}
                    </span>
                    <span className="xs muted" style={{ lineHeight: 1.45 }}>
                      {stage.summary}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Column: Crisp Architectural Instrument Frame + Desktop Scroll Triggers */}
        <div className="scroll-story-stage-col stack-lg">
          <div
            className="scroll-story-instrument"
            style={{ position: 'sticky', top: 'calc(var(--header-height) + 1.5rem)' }}
            aria-live="polite"
          >
            {/* Instrument Top Bar */}
            <div
              className="row-between"
              style={{
                padding: '0.75rem 1.25rem',
                borderBottom: '1px solid var(--rule)',
                backgroundColor: 'var(--surface-alt)',
              }}
            >
              <div className="row-wrap" style={{ gap: '0.5rem' }}>
                <span className="font-mono xs" style={{ color: 'var(--accent)', fontWeight: 600 }}>
                  {currentStage.num}
                </span>
                <span className="kicker">{currentStage.title}</span>
              </div>
              <span className="tag">
                {activeStage === 0 && <span className="live-dot" aria-hidden="true" />}
                {currentStage.statusTag}
              </span>
            </div>

            {/* Stage Content Frame */}
            <div key={activeStage} className="scroll-story-panel-body">
              {activeStage === 0 && (
                <div className="stack-md">
                  <div className="row-between">
                    <span className="kicker">{copy.speakPromptLabel}</span>
                    <span className="tag tag-accent">{copy.speakModeTag}</span>
                  </div>

                  <p
                    lang="de"
                    className="font-serif"
                    style={{ fontSize: '1.125rem', lineHeight: 1.45, color: 'var(--ink)' }}
                  >
                    {copy.speakPromptDe}
                  </p>

                  <AcousticWaveform
                    active
                    height={76}
                    label="Live speaking input waveform"
                  />

                  <div className="row-between rule-t" style={{ paddingTop: '0.75rem' }}>
                    <div className="row-wrap" style={{ gap: '0.5rem' }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ color: 'var(--accent)' }}>
                        <rect x="9" y="3" width="6" height="11" rx="3" />
                        <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M8.5 21h7" />
                      </svg>
                      <span className="xs muted">{copy.speakTimerLabel}</span>
                    </div>
                    <span className="font-mono small" style={{ fontWeight: 600 }}>
                      00:23 <span className="muted">/ 02:00</span>
                    </span>
                  </div>
                </div>
              )}

              {activeStage === 1 && (
                <div className="stack-md">
                  <div className="row-between">
                    <span className="kicker">{copy.transcriptHeader}</span>
                    <span className="tag tag-accent font-mono">[00:14 – 00:23]</span>
                  </div>

                  <div
                    lang="de"
                    style={{
                      padding: '1rem',
                      backgroundColor: 'var(--surface-alt)',
                      border: '1px solid var(--rule)',
                      borderRadius: 'var(--radius)',
                      lineHeight: 1.75,
                      fontSize: '1rem',
                    }}
                  >
                    <span className="font-mono xs muted" style={{ marginRight: '0.5rem' }}>
                      [00:14]
                    </span>
                    <span>Ich </span>
                    <mark
                      style={{
                        backgroundColor: 'var(--accent-tint)',
                        color: 'var(--accent)',
                        padding: '0.05rem 0.25rem',
                        borderBottom: '1px solid var(--accent)',
                        borderRadius: '2px',
                      }}
                    >
                      habe
                    </mark>
                    <span> gestern nach Samarkand gefahren, </span>
                    <span className="font-mono xs muted" style={{ marginInline: '0.35rem' }}>
                      [00:19]
                    </span>
                    <span>weil meine Familie </span>
                    <mark
                      style={{
                        backgroundColor: 'var(--accent-tint)',
                        color: 'var(--accent)',
                        padding: '0.05rem 0.25rem',
                        borderBottom: '1px solid var(--accent)',
                        borderRadius: '2px',
                      }}
                    >
                      wohnt dort
                    </mark>
                    <span>.</span>
                  </div>

                  <p className="xs muted rule-t" style={{ paddingTop: '0.75rem' }}>
                    {copy.transcriptNote}
                  </p>
                </div>
              )}

              {activeStage === 2 && (
                <div className="stack-md">
                  <div className="row-between">
                    <span className="kicker">{copy.scoreHeader}</span>
                    <span className="font-mono small" style={{ fontWeight: 600, color: 'var(--accent)' }}>
                      B1.2 · 74/100 ±4
                    </span>
                  </div>

                  <CefrScaleBar
                    label="Sprechen"
                    band="B1.2"
                    score={74}
                    confidenceMargin={4}
                    highlight
                  />

                  <div className="stack-sm rule-t" style={{ paddingTop: '0.875rem' }}>
                    {copy.criteria.map((c) => (
                      <div key={c.label} className="stack-xs">
                        <div className="row-between">
                          <span className="small" style={{ fontWeight: 500 }}>
                            {c.label}
                          </span>
                          <span className="font-mono xs muted">{c.score}/100</span>
                        </div>
                        <div
                          style={{
                            height: '6px',
                            backgroundColor: 'var(--surface-alt)',
                            border: '1px solid var(--rule)',
                            borderRadius: '2px',
                            overflow: 'hidden',
                          }}
                        >
                          <div
                            style={{
                              width: `${c.score}%`,
                              height: '100%',
                              backgroundColor: c.score < 70 ? 'var(--accent)' : 'var(--ink)',
                            }}
                          />
                        </div>
                        <span className="xs muted">{c.note}</span>
                      </div>
                    ))}
                  </div>

                  <p className="xs muted rule-t" style={{ paddingTop: '0.75rem' }}>
                    {copy.scoreDisclaimer}
                  </p>
                </div>
              )}

              {activeStage === 3 && (
                <div className="stack-md">
                  <div className="row-between">
                    <span className="kicker">{copy.correctionHeader}</span>
                    <span className="tag font-mono">00:14 – 00:23</span>
                  </div>

                  <div className="grid-12" style={{ gap: '1rem' }}>
                    <div
                      className="col-6 stack-xs"
                      style={{
                        padding: '0.875rem',
                        border: '1px solid var(--rule)',
                        borderRadius: 'var(--radius)',
                        backgroundColor: 'var(--surface-alt)',
                      }}
                    >
                      <span className="kicker">{copy.originalLabel}</span>
                      <p
                        lang="de"
                        className="small"
                        style={{
                          textDecoration: 'line-through',
                          color: 'var(--ink-muted)',
                          lineHeight: 1.55,
                        }}
                      >
                        Ich habe gestern nach Samarkand gefahren, weil meine Familie wohnt dort.
                      </p>
                    </div>

                    <div
                      className="col-6 stack-xs"
                      style={{
                        padding: '0.875rem',
                        border: '1px solid var(--rule-strong)',
                        borderRadius: 'var(--radius)',
                        backgroundColor: 'var(--surface)',
                      }}
                    >
                      <div className="row-wrap" style={{ gap: '0.35rem' }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ color: 'var(--accent)' }}>
                          <path d="M4.5 12.5l5 5 10-11" />
                        </svg>
                        <span className="kicker kicker-accent">{copy.correctedLabel}</span>
                      </div>
                      <p lang="de" className="small" style={{ fontWeight: 500, lineHeight: 1.55 }}>
                        Ich <strong>bin</strong> gestern nach Samarkand gefahren, weil meine Familie{' '}
                        <strong>dort wohnt</strong>.
                      </p>
                    </div>
                  </div>

                  <div className="stack-xs rule-t" style={{ paddingTop: '0.75rem' }}>
                    <span className="kicker">{copy.explanationLabel}</span>
                    <p className="small muted">{copy.explanationText}</p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Invisible scroll-observer sentinels for desktop scroll progression */}
          <div className="scroll-story-triggers" aria-hidden="true">
            {copy.stages.map((stage, idx) => (
              <div
                key={stage.num}
                ref={(el) => {
                  triggerRefs.current[idx] = el;
                }}
                data-stage-index={idx}
                className="scroll-story-trigger"
                style={{ opacity: 0, pointerEvents: 'none' }}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
