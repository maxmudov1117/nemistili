'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n/context';
import {
  fetchPublishedMocks,
  submitSchreibenAttempt,
  type CefrLevel,
  type SchreibenEvaluation,
} from '@/lib/api';
import { DisclaimerBanner } from '@/components/DisclaimerBanner';

const DRAFT_KEY = 'sprachwerk_schreiben_draft_v1';
const UMLAUTS = ['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'];

interface WritingTaskDef {
  id: string;
  partLabel?: string;
  titleDe: string;
  promptDe: string;
  pointsDe: string[];
  durationMin: number;
}

const TASKS_BY_LEVEL: Record<'A1' | 'A2' | 'B1' | 'B2', WritingTaskDef[]> = {
  A1: [
    {
      id: 'a1-brief-01',
      partLabel: 'Teil 1',
      titleDe: 'A1 · Schreiben Teil 2 (Kurze Nachricht)',
      promptDe: 'Sie möchten am Samstag Ihre Freundin Anna besuchen. Schreiben Sie eine kurze Nachricht (ca. 30 Wörter).',
      pointsDe: ['Wann kommen Sie an?', 'Was bringen Sie mit?', 'Fragen Sie nach der Adresse.'],
      durationMin: 20,
    },
  ],
  A2: [
    {
      id: 'a2-sms-01',
      partLabel: 'Teil 1',
      titleDe: 'A2 · Schreiben Teil 1 (Kurze SMS / Nachricht)',
      promptDe: 'Sie kommen heute 20 Minuten zu spät zum Treffen mit Ihrem Freund Timur. Schreiben Sie eine kurze SMS.',
      pointsDe: ['Entschuldigen Sie sich.', 'Nennen Sie den Grund.', 'Sagen Sie, wann Sie ankommen.'],
      durationMin: 15,
    },
    {
      id: 'a2-brief-01',
      partLabel: 'Teil 2',
      titleDe: 'A2 · Schreiben Teil 2 (Einladung beantworten)',
      promptDe: 'Ihr Kollege hat Sie zum Abendessen eingeladen. Schreiben Sie eine Antwort-E-Mail.',
      pointsDe: [
        'Bedanken Sie sich für die Einladung.',
        'Sagen Sie, ob Sie kommen können.',
        'Fragen Sie, ob Sie etwas mitbringen sollen.',
      ],
      durationMin: 15,
    },
  ],
  B1: [
    {
      id: 'b1-brief-01',
      partLabel: 'Teil 1',
      titleDe: 'Goethe-Zertifikat B1 · Schreiben Teil 1 (Persönlicher Brief)',
      promptDe:
        'Sie konnten am vergangenen Wochenende leider nicht zur Geburtstagsfeier Ihres Freundes Lukas kommen, weil Sie unerwartet krank geworden sind. Schreiben Sie eine E-Mail an Lukas.',
      pointsDe: [
        'Entschuldigen Sie sich und erklären Sie den Grund für Ihre Absage.',
        'Fragen Sie, wie die Feier war und wer dabei war.',
        'Schlagen Sie ein baldiges Treffen am nächsten Wochenende vor.',
      ],
      durationMin: 20,
    },
    {
      id: 'b1-forum-02',
      partLabel: 'Teil 2',
      titleDe: 'Goethe-Zertifikat B1 · Schreiben Teil 2 (Forumsbeitrag)',
      promptDe:
        'Sie haben im Internet einen Artikel zum Thema „Sollen Kinder schon in der Grundschule ein Smartphone haben?“ gelesen. Schreiben Sie Ihre Meinung ins Forum (ca. 80 Wörter).',
      pointsDe: [
        'Sagen Sie, ob Sie dafür oder dagegen sind.',
        'Begründen Sie Ihre Meinung mit einem Beispiel.',
        'Nennen Sie eine Regel für die Nutzung.',
      ],
      durationMin: 25,
    },
    {
      id: 'b1-formell-03',
      partLabel: 'Teil 3',
      titleDe: 'Goethe-Zertifikat B1 · Schreiben Teil 3 (Formelle kurze Mitteilung)',
      promptDe:
        'Ihre Kursleiterin Frau Keller hat Sie zu einem Beratungsgespräch am Donnerstag eingeladen, aber Sie haben einen wichtigen Arzttermin. Schreiben Sie eine kurze E-Mail (ca. 40 Wörter).',
      pointsDe: [
        'Entschuldigen Sie sich höflich.',
        'Nennen Sie den Grund für die Absage.',
        'Bitten Sie um einen neuen Termin.',
      ],
      durationMin: 15,
    },
  ],
  B2: [
    {
      id: 'b2-forum-01',
      partLabel: 'Teil 1',
      titleDe: 'Goethe-Zertifikat B2 · Schreiben Teil 1 (Forumsbeitrag)',
      promptDe:
        'Schreiben Sie einen Forumsbeitrag zum Thema „Digitales Lernen statt klassischer Lehrbücher im Fremdsprachenunterricht“ (ca. 150 Wörter).',
      pointsDe: [
        'Äußern Sie Ihre Meinung zu digitalen Lernplattformen im Sprachunterricht.',
        'Nennen Sie Gründe, warum digitale Methoden immer beliebter werden.',
        'Beschreiben Sie mögliche Nachteile und machen Sie einen ausgewogenen Vorschlag.',
      ],
      durationMin: 50,
    },
    {
      id: 'b2-formell-02',
      partLabel: 'Teil 2',
      titleDe: 'Goethe-Zertifikat B2 · Schreiben Teil 2 (Formeller Brief / Beschwerde)',
      promptDe:
        'Sie haben eine Bestellung bei einem Online-Shop aufgegeben, aber das Paket kam beschädigt und unvollständig an. Schreiben Sie eine sachliche Beschwerde-E-Mail (ca. 100 Wörter).',
      pointsDe: [
        'Erklären Sie höflich, was bei der Lieferung nicht stimmt.',
        'Fordern Sie Ersatzlieferung oder Rückerstattung.',
        'Setzen Sie eine angemessene Frist.',
      ],
      durationMin: 25,
    },
  ],
};

export default function SchreibenPage() {
  const { t } = useI18n();
  const [level, setLevel] = useState<'A1' | 'A2' | 'B1' | 'B2'>('B1');
  const [dynamicTasks, setDynamicTasks] = useState<
    Array<WritingTaskDef & { level: 'A1' | 'A2' | 'B1' | 'B2'; isNew?: boolean }>
  >([]);
  const [selectedTaskId, setSelectedTaskId] = useState<string>('');
  const [text, setText] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(20 * 60);
  const [savedNotice, setSavedNotice] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [evaluation, setEvaluation] = useState<SchreibenEvaluation | null>(null);

  useEffect(() => {
    let active = true;
    fetchPublishedMocks('schreiben')
      .then((items) => {
        if (!active) return;
        const mapped = items
          .filter((it) => typeof it.prompt_json?.promptDe === 'string')
          .map((it) => {
            const raw = (it.cefr_code || '').toUpperCase();
            const lv: 'A1' | 'A2' | 'B1' | 'B2' =
              raw === 'A1' || raw === 'A2' || raw === 'B2' ? raw : 'B1';
            return {
              id: `cms-${it.id}`,
              level: lv,
              partLabel: 'CMS',
              titleDe: it.title,
              promptDe: String(it.prompt_json.promptDe),
              pointsDe: Array.isArray(it.prompt_json.leitpunkte)
                ? (it.prompt_json.leitpunkte as string[])
                : [],
              durationMin: lv === 'B2' ? 50 : lv === 'B1' ? 25 : 15,
              isNew: it.is_new,
            };
          });
        setDynamicTasks(mapped);
      })
      .catch(() => {
        // Non-fatal fallback
      });
    return () => {
      active = false;
    };
  }, []);

  const levelTasks = useMemo(() => {
    const base = TASKS_BY_LEVEL[level].map((tk) => ({ ...tk, level, isNew: false }));
    const extra = dynamicTasks.filter((dt) => dt.level === level);
    return [...extra, ...base];
  }, [dynamicTasks, level]);

  const task = levelTasks.find((tk) => tk.id === selectedTaskId) ?? levelTasks[0];
  const wordCount = text.trim().split(/\s+/).filter(Boolean).length;

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(DRAFT_KEY);
      if (saved) setText(saved);
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      try {
        window.localStorage.setItem(DRAFT_KEY, text);
        if (text.length > 0) setSavedNotice(true);
      } catch {
        // Ignore storage errors
      }
    }, 400);
    return () => clearTimeout(id);
  }, [text]);

  useEffect(() => {
    const id = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const formatClock = (sec: number) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const insertChar = (ch: string) => {
    setText((prev) => `${prev}${ch}`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || submitting) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      const promptFull = `${task.titleDe}\n${task.promptDe}\n- ${task.pointsDe.join('\n- ')}`;
      const res = await submitSchreibenAttempt(task.id, text.trim(), level, promptFull);
      setEvaluation(res);
    } catch (err) {
      const detail = err instanceof Error ? err.message : '';
      setErrorMsg(detail ? `${t.schreiben.errorEvaluate} (${detail})` : t.schreiben.errorEvaluate);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container stack-lg" style={{ paddingTop: '2.25rem', paddingBottom: '3rem' }}>
      <header className="row-between">
        <div className="stack-xs">
          <span className="kicker kicker-accent">{t.schreiben.kicker}</span>
          <h1 className="display-title">{t.schreiben.title}</h1>
        </div>

        <div className="row-wrap">
          <div className="lang-switch" role="group" aria-label="Level selection">
            {(['A1', 'A2', 'B1', 'B2'] as const).map((lv) => (
              <button
                key={lv}
                type="button"
                className="lang-btn"
                aria-pressed={level === lv}
                onClick={() => {
                  setLevel(lv);
                  setSelectedTaskId('');
                  setSecondsLeft(TASKS_BY_LEVEL[lv][0].durationMin * 60);
                  setEvaluation(null);
                  setErrorMsg('');
                }}
              >
                {lv}
              </button>
            ))}
          </div>
          <div className="tag tag-dark font-mono" aria-live="polite">
            {t.schreiben.timerLabel}: {formatClock(secondsLeft)}
          </div>
        </div>
      </header>

      {levelTasks.length > 1 && (
        <section className="stack-xs" aria-label="Writing Mock topics">
          <span className="kicker">YOZMA IMTIHON MAVZUSINI TANLANG ({level})</span>
          <div className="sw-exam-topic-grid">
            {levelTasks.map((tk, idx) => {
              const isSelected = task.id === tk.id;
              return (
                <button
                  key={tk.id}
                  type="button"
                  aria-pressed={isSelected}
                  className={`sw-exam-topic-card${tk.isNew ? ' is-new' : ''}${isSelected ? ' is-selected' : ''}`}
                  onClick={() => {
                    setSelectedTaskId(tk.id);
                    setSecondsLeft(tk.durationMin * 60);
                    setEvaluation(null);
                  }}
                >
                  <div className="stack-xs" style={{ width: '100%' }}>
                    <div className="row-between" style={{ alignItems: 'center', gap: '0.4rem' }}>
                      <span
                        className="font-mono xs"
                        style={{
                          fontWeight: 700,
                          opacity: isSelected ? 0.85 : 0.72,
                        }}
                      >
                        {tk.partLabel || `MOCK ${String(idx + 1).padStart(2, '0')}`} · {level} · {tk.durationMin}m
                      </span>
                      <div className="row-wrap" style={{ gap: '0.35rem', alignItems: 'center' }}>
                        {tk.isNew && (
                          <span
                            className="font-mono"
                            style={{
                              fontSize: '0.6rem',
                              fontWeight: 800,
                              padding: '0.1rem 0.42rem',
                              borderRadius: '4px',
                              backgroundColor: 'var(--accent)',
                              color: '#FFFFFF',
                            }}
                          >
                            YANGI
                          </span>
                        )}
                        {isSelected && (
                          <span
                            className="font-mono"
                            style={{
                              fontSize: '0.6rem',
                              fontWeight: 800,
                              padding: '0.1rem 0.42rem',
                              borderRadius: '4px',
                              backgroundColor: 'rgba(255, 255, 255, 0.16)',
                              color: 'inherit',
                            }}
                          >
                            TANLANDI
                          </span>
                        )}
                      </div>
                    </div>

                    <strong lang="de" className="small" style={{ fontWeight: 800, lineHeight: 1.35 }}>
                      {tk.titleDe}
                    </strong>

                    <span lang="de" className="sw-exam-topic-preview">
                      {tk.promptDe}
                    </span>
                  </div>

                  <div
                    className="row-between"
                    style={{
                      width: '100%',
                      paddingTop: '0.6rem',
                      borderTop: isSelected
                        ? '1px solid rgba(255, 255, 255, 0.16)'
                        : '1px solid var(--rule)',
                    }}
                  >
                    <span className="font-mono xs" style={{ opacity: 0.75 }}>
                      Leitpunkte · 20 daq
                    </span>
                    <span
                      className="font-mono xs"
                      style={{
                        fontWeight: 700,
                        color: isSelected ? '#F5B7AB' : 'var(--accent)',
                      }}
                    >
                      {isSelected ? 'Faol' : 'Tanlash →'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <div className="grid-12">
        {/* Left 5 cols: German Prompt & Leitpunkte */}
        <section className="col-5 panel stack-md" style={{ marginBottom: '1rem' }} aria-label="Writing task prompt">
          <span className="kicker">{t.schreiben.taskPromptLabel}</span>
          <h2 lang="de" className="section-heading">
            {task.titleDe}
          </h2>
          <p lang="de" className="font-serif" style={{ fontSize: '1.0625rem', lineHeight: 1.55 }}>
            {task.promptDe}
          </p>

          <div className="stack-xs rule-t" style={{ paddingTop: '1rem' }}>
            <span className="kicker kicker-accent">{t.schreiben.guidelinesLabel}</span>
            <ol lang="de" style={{ paddingLeft: '1.25rem' }} className="stack-xs small">
              {task.pointsDe.map((pt) => (
                <li key={pt}>{pt}</li>
              ))}
            </ol>
          </div>
        </section>

        {/* Right 7 cols: Distraction-free Editor */}
        <section className="col-7 panel stack-md" aria-label="Writing editor">
          <form onSubmit={handleSubmit} className="stack-md">
            <div className="row-between">
              <label htmlFor="schreiben-editor" className="label">
                {t.schreiben.editorLabel}
              </label>
              <div className="row-wrap xs font-mono">
                <span>
                  {t.schreiben.wordsLabel}: <strong>{wordCount}</strong>
                </span>
                <span className="muted">({t.schreiben.targetWords})</span>
              </div>
            </div>

            {/* German Umlaut Quick-Insert Bar for mobile keyboards */}
            <div className="row-wrap" role="group" aria-label="German special characters">
              {UMLAUTS.map((ch) => (
                <button
                  key={ch}
                  type="button"
                  className="btn btn-ghost btn-sm font-mono umlaut-key-btn"
                  onClick={() => insertChar(ch)}
                >
                  {ch}
                </button>
              ))}
            </div>

            <textarea
              id="schreiben-editor"
              lang="de"
              className="textarea"
              style={{ minHeight: '260px', fontFamily: 'var(--font-serif)', fontSize: '1.0625rem' }}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Lieber Lukas, ..."
              disabled={submitting}
            />

            {errorMsg && (
              <p
                role="alert"
                className="small"
                style={{
                  color: 'var(--accent)',
                  fontWeight: 500,
                  padding: '0.75rem',
                  border: '1px solid var(--accent)',
                  backgroundColor: 'var(--accent-tint)',
                }}
              >
                {errorMsg}
              </p>
            )}

            <div className="row-between sw-mobile-sticky-bar">
              <span className="xs muted" aria-live="polite">
                {savedNotice ? t.schreiben.autosaved : t.schreiben.draftReady}
              </span>
              <div className="row-wrap" style={{ flex: '1 1 auto', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={submitting}
                  onClick={() => {
                    setText('');
                    setEvaluation(null);
                    setErrorMsg('');
                  }}
                >
                  {t.schreiben.resetBtn}
                </button>
                <button type="submit" className="btn btn-primary" disabled={submitting || !text.trim()}>
                  {submitting ? t.schreiben.evaluatingBtn : t.schreiben.submitBtn}
                </button>
              </div>
            </div>
          </form>
        </section>
      </div>

      {/* Live Gemini Evaluation Feedback */}
      {evaluation && (
        <section className="panel stack-md" aria-live="polite">
          <DisclaimerBanner compact />
          <div className="row-between rule-b" style={{ paddingBottom: '0.75rem' }}>
            <div className="stack-xs">
              <span className="kicker">{t.schreiben.feedbackTitle}</span>
              <div className="font-mono" style={{ fontSize: '2rem', fontWeight: 600 }}>
                {evaluation.estimatedBand} · {evaluation.scoreTotal}/100 (±{evaluation.confidenceMargin})
              </div>
            </div>
            {evaluation.resultId && (
              <Link href={`/results/${evaluation.resultId}`} className="btn btn-dark">
                {t.schreiben.viewFullResult}
              </Link>
            )}
          </div>

          {evaluation.criteria.length > 0 && (
            <div className="table-wrap table-wrap-cards">
              <table className="swiss-table swiss-table-cards">
                <thead>
                  <tr>
                    <th>{t.schreiben.colNum}</th>
                    <th>{t.schreiben.colCriterion}</th>
                    <th>{t.schreiben.colScore}</th>
                    <th>{t.schreiben.colLevel}</th>
                    <th>{t.schreiben.colComment}</th>
                  </tr>
                </thead>
                <tbody>
                  {evaluation.criteria.map((c, idx) => (
                    <tr key={`${c.id}-${idx}`}>
                      <td data-label={t.schreiben.colNum} className="font-mono xs muted">{idx + 1}</td>
                      <td data-label={t.schreiben.colCriterion} lang="de" style={{ fontWeight: 500 }}>
                        {c.nameDe}
                      </td>
                      <td data-label={t.schreiben.colScore} className="font-mono small">
                        {c.score}/{c.maxScore}
                      </td>
                      <td data-label={t.schreiben.colLevel} className="font-mono small">{c.band}</td>
                      <td data-label={t.schreiben.colComment} className="small muted td-stack">{c.comment}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {evaluation.correctedDe && (
            <div className="stack-xs rule-t" style={{ paddingTop: '1rem' }}>
              <span className="kicker kicker-accent">{t.schreiben.correctedTextTitle}</span>
              <p
                lang="de"
                className="font-serif small"
                style={{
                  lineHeight: 1.65,
                  whiteSpace: 'pre-wrap',
                  padding: '1rem',
                  border: '1px solid var(--rule)',
                  backgroundColor: 'var(--bg)',
                }}
              >
                {evaluation.correctedDe}
              </p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
