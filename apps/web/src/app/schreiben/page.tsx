'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n/context';
import { submitSchreibenAttempt, type CefrLevel, type SchreibenEvaluation } from '@/lib/api';
import { DisclaimerBanner } from '@/components/DisclaimerBanner';

const DRAFT_KEY = 'sprachwerk_schreiben_draft_v1';
const UMLAUTS = ['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'];

const TASKS: Record<CefrLevel, { id: string; titleDe: string; promptDe: string; pointsDe: string[] }> = {
  B1: {
    id: 'b1-brief-01',
    titleDe: 'Goethe-Zertifikat B1 · Schreiben Teil 1 (Persönlicher Brief)',
    promptDe:
      'Sie konnten am vergangenen Wochenende leider nicht zur Geburtstagsfeier Ihres Freundes Lukas kommen, weil Sie unerwartet krank geworden sind. Schreiben Sie eine E-Mail an Lukas.',
    pointsDe: [
      'Entschuldigen Sie sich und erklären Sie den Grund für Ihre Absage.',
      'Fragen Sie, wie die Feier war und wer dabei war.',
      'Schlagen Sie ein baldiges Treffen am nächsten Wochenende vor.',
    ],
  },
  B2: {
    id: 'b2-forum-01',
    titleDe: 'Goethe-Zertifikat B2 · Schreiben Teil 1 (Forumsbeitrag)',
    promptDe:
      'Schreiben Sie einen Forumsbeitrag zum Thema „Digitales Lernen statt klassischer Lehrbücher im Fremdsprachenunterricht“.',
    pointsDe: [
      'Äußern Sie Ihre Meinung zu digitalen Lernplattformen im Sprachunterricht.',
      'Nennen Sie Gründe, warum digitale Methoden immer beliebter werden.',
      'Beschreiben Sie mögliche Nachteile und machen Sie einen ausgewogenen Vorschlag.',
    ],
  },
  A1: {
    id: 'a1-brief-01',
    titleDe: 'A1 · Kurze Nachricht',
    promptDe: 'Sie möchten am Samstag Ihre Freundin Anna besuchen. Schreiben Sie eine kurze Nachricht.',
    pointsDe: ['Wann kommen Sie an?', 'Was bringen Sie mit?', 'Fragen Sie nach der Adresse.'],
  },
  A2: {
    id: 'a2-brief-01',
    titleDe: 'A2 · Einladung beantworten',
    promptDe: 'Ihr Kollege hat Sie zum Abendessen eingeladen. Schreiben Sie eine Antwort.',
    pointsDe: [
      'Bedanken Sie sich für die Einladung.',
      'Sagen Sie, ob Sie kommen können.',
      'Fragen Sie, ob Sie etwas mitbringen sollen.',
    ],
  },
  C1: {
    id: 'c1-essay-01',
    titleDe: 'C1 · Stellungnahme',
    promptDe: 'Erörtern Sie die Auswirkungen von Künstlicher Intelligenz auf die Hochschulbildung.',
    pointsDe: ['Analysieren Sie Chancen.', 'Diskutieren Sie Risiken.', 'Formulieren Sie ein fundiertes Fazit.'],
  },
};

export default function SchreibenPage() {
  const { t } = useI18n();
  const [level, setLevel] = useState<'B1' | 'B2'>('B1');
  const [text, setText] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(20 * 60);
  const [savedNotice, setSavedNotice] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [evaluation, setEvaluation] = useState<SchreibenEvaluation | null>(null);

  const task = TASKS[level];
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
            {(['B1', 'B2'] as const).map((lv) => (
              <button
                key={lv}
                type="button"
                className="lang-btn"
                aria-pressed={level === lv}
                onClick={() => {
                  setLevel(lv);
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
                  className="btn btn-ghost btn-sm font-mono"
                  style={{ minWidth: '40px' }}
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

            <div className="row-between">
              <span className="xs muted" aria-live="polite">
                {savedNotice ? t.schreiben.autosaved : t.schreiben.draftReady}
              </span>
              <div className="row-wrap">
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
            <div className="table-wrap">
              <table className="swiss-table">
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
                      <td className="font-mono xs muted">{idx + 1}</td>
                      <td lang="de" style={{ fontWeight: 500 }}>
                        {c.nameDe}
                      </td>
                      <td className="font-mono small">
                        {c.score}/{c.maxScore}
                      </td>
                      <td className="font-mono small">{c.band}</td>
                      <td className="small muted">{c.comment}</td>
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
