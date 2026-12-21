'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useI18n } from '@/lib/i18n/context';
import {
  addWeeklyPlanItem,
  fetchAttemptResult,
  type AttemptResult,
  type TranscriptEvidence,
} from '@/lib/api';
import { playGermanAudio, stopGermanAudio } from '@/lib/germanTts';
import { DisclaimerBanner } from '@/components/DisclaimerBanner';
import { CefrScaleBar } from '@/components/CefrScaleBar';
import { AcousticWaveform } from '@/components/AcousticWaveform';

function fmtTimestamp(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60)
    .toString()
    .padStart(2, '0');
  const s = (safe % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export default function ResultDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { t, formatDate } = useI18n();
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [activeEvidence, setActiveEvidence] = useState<TranscriptEvidence | null>(null);
  const [isPlayingQuote, setIsPlayingQuote] = useState(false);
  const [storyOpen, setStoryOpen] = useState(false);
  const [storyCopied, setStoryCopied] = useState(false);
  const [addingToPlan, setAddingToPlan] = useState(false);

  useEffect(() => {
    let mounted = true;
    const id = typeof params?.id === 'string' ? params.id : 'demo-b1-sprechen';
    setErrorMsg('');
    fetchAttemptResult(id)
      .then((data) => {
        if (mounted) {
          setResult(data);
          if (data.evidence.length > 0) setActiveEvidence(data.evidence[0]);
        }
      })
      .catch(() => {
        if (mounted) {
          setErrorMsg(t.results.errorLoading);
        }
      });
    return () => {
      mounted = false;
    };
  }, [params?.id, t.results.errorLoading]);

  useEffect(() => {
    return () => stopGermanAudio();
  }, []);

  const handlePlayEvidence = (ev: TranscriptEvidence) => {
    setActiveEvidence(ev);
    setIsPlayingQuote(true);
    playGermanAudio(ev.quoteDe, () => setIsPlayingQuote(false));
  };

  if (errorMsg) {
    return (
      <div className="container stack-md" style={{ paddingTop: '3rem', paddingBottom: '3rem' }}>
        <div className="panel stack-md" role="alert">
          <span className="kicker kicker-accent">{t.results.kicker}</span>
          <p className="small">{errorMsg}</p>
          <div className="row-wrap">
            <Link href="/" className="btn btn-dark btn-sm">
              {t.results.backHome}
            </Link>
            <Link href="/sprechen" className="btn btn-outline btn-sm">
              {t.results.retrySprechen}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="container stack-md" style={{ paddingTop: '2.5rem' }} aria-busy="true">
        <div className="skeleton" style={{ height: '32px', width: '100%', maxWidth: '240px' }} />
        <div className="skeleton" style={{ height: '140px', width: '100%' }} />
        <div className="skeleton" style={{ height: '240px', width: '100%' }} />
      </div>
    );
  }

  const moduleName = result.module.charAt(0).toUpperCase() + result.module.slice(1);

  const handleAddToPlan = async () => {
    if (addingToPlan) return;
    setAddingToPlan(true);
    try {
      const sortedCriteria = [...(result.criteria || [])].sort(
        (a, b) => (a.score / Math.max(1, a.maxScore)) - (b.score / Math.max(1, b.maxScore))
      );
      const weakest = sortedCriteria[0];
      const skillFocus =
        weakest?.nameDe ||
        result.nextSteps?.[0] ||
        `${moduleName} (${result.targetLevel}) takrorlash`;
      const desc =
        result.nextSteps?.[0] ||
        `${moduleName} Mock natijasi (${result.scoreTotal}/100 · ${result.estimatedBand}) bo‘yicha maqsadli mashq.`;

      await addWeeklyPlanItem({
        skill_focus: skillFocus,
        recommended_module: result.module,
        title_uz: `${moduleName} (${result.targetLevel}): ${skillFocus}`,
        description_uz: desc,
        estimated_minutes: 20,
      });
    } catch {
      // Guests or network issues still proceed to /plan
    } finally {
      setAddingToPlan(false);
      router.push('/plan');
    }
  };

  return (
    <div className="container stack-lg" style={{ paddingTop: '2.25rem', paddingBottom: '3rem' }}>
      <header className="row-between">
        <div className="stack-xs">
          <span className="kicker kicker-accent">
            {t.results.kicker} · {moduleName} · {result.targetLevel}
          </span>
          <h1 className="display-title">{t.results.title}</h1>
        </div>
        <span className="xs muted">{formatDate(result.createdAt)}</span>
      </header>

      {/* Mandatory Disclaimer Banner */}
      <DisclaimerBanner />

      {/* Top CEFR Band + Confidence Summary */}
      <section className="grid-12" aria-label="Estimated CEFR score summary">
        <div className="col-5 panel stack-sm" style={{ marginBottom: '1rem' }}>
          <span className="kicker">{t.results.estimatedBand}</span>
          <div className="row-wrap" style={{ alignItems: 'baseline', gap: '1rem' }}>
            <span className="font-mono" style={{ fontSize: '3.5rem', fontWeight: 600, lineHeight: 1 }}>
              {result.estimatedBand}
            </span>
            <span className="font-mono" style={{ fontSize: '1.25rem', color: 'var(--accent)' }}>
              {result.scoreTotal} / 100
            </span>
          </div>
          <p className="xs muted">
            {t.results.confidenceLabel}: ±{result.confidenceMargin}% ({result.confidencePct}%{' '}
            {t.results.confidenceWord})
          </p>
        </div>

        <div className="col-7 panel stack-xs">
          <CefrScaleBar
            label={`${moduleName} (${result.targetLevel})`}
            band={result.estimatedBand}
            score={result.scoreTotal}
            confidenceMargin={result.confidenceMargin}
            highlight
          />
          <div className="row-wrap" style={{ paddingTop: '0.5rem' }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={addingToPlan}
              onClick={() => void handleAddToPlan()}
            >
              {addingToPlan ? 'Qo‘shilmoqda...' : t.results.goToPlan}
            </button>
            <Link
              href={result.module === 'schreiben' ? '/schreiben' : '/sprechen'}
              className="btn btn-outline btn-sm"
            >
              {result.module === 'schreiben' ? t.results.retrySchreiben : t.results.retrySprechen}
            </Link>
            <button
              type="button"
              className="btn btn-dark btn-sm"
              onClick={() => setStoryOpen((prev) => !prev)}
            >
              {storyOpen ? 'Story kartochkasini yopish' : 'Story formatida ko‘rish (9:16)'}
            </button>
          </div>
        </div>
      </section>

      {/* Shareable 9:16 Swiss Story Result Card */}
      {storyOpen && (
        <section
          className="panel stack-md"
          aria-label="Ulashiladigan 9:16 Story natija kartochkasi"
          style={{ borderLeft: '3px solid var(--accent)' }}
        >
          <div className="row-between">
            <div className="stack-xs">
              <span className="kicker kicker-accent">ULASHILADIGAN KARTOCHKA · 9:16 STORY</span>
              <p className="xs muted">
                Skrinshot oling yoki natija matnini nusxalab Telegram / Instagram Story’da ulashing.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={async () => {
                const shareText = [
                  `doycha · ${moduleName} (${result.targetLevel})`,
                  `Taxminiy daraja: ${result.estimatedBand} (${result.scoreTotal}/100, ±${result.confidenceMargin}%)`,
                  ...result.criteria
                    .slice(0, 4)
                    .map((c) => `- ${c.nameDe}: ${c.score}/${c.maxScore}`),
                  'Izoh: Taxminiy baho — rasmiy imtihon natijasi emas.',
                ].join('\n');
                try {
                  await navigator.clipboard.writeText(shareText);
                  setStoryCopied(true);
                  window.setTimeout(() => setStoryCopied(false), 2500);
                } catch {
                  setStoryCopied(false);
                }
              }}
            >
              {storyCopied ? 'Nusxalandi ✓' : 'Natija matnini nusxalash'}
            </button>
          </div>

          <div
            style={{
              width: '100%',
              maxWidth: '340px',
              aspectRatio: '9 / 16',
              marginInline: 'auto',
              backgroundColor: 'var(--bg)',
              color: 'var(--ink)',
              border: '1px solid var(--rule-strong)',
              borderRadius: 'var(--radius)',
              padding: '1.5rem 1.25rem',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '1rem',
            }}
          >
            <div className="row-between rule-b" style={{ paddingBottom: '0.75rem' }}>
              <div className="row-wrap" style={{ gap: '0.45rem', alignItems: 'center' }}>
                <span className="brand-square" aria-hidden="true" style={{ width: '28px', height: '28px', fontSize: '0.88rem' }}>
                  S
                </span>
                <span className="kicker">DOYCHA</span>
              </div>
              <span className="font-mono xs muted">{result.targetLevel} · {moduleName.toUpperCase()}</span>
            </div>

            <div className="stack-sm">
              <span className="kicker kicker-accent">TAXMINIY CEFR DARAJA (BETA)</span>
              <div className="row-wrap" style={{ alignItems: 'baseline', gap: '0.75rem' }}>
                <span
                  className="font-serif"
                  style={{ fontSize: '4rem', lineHeight: 0.95, fontWeight: 500 }}
                >
                  {result.estimatedBand}
                </span>
                <span className="font-mono" style={{ fontSize: '1.375rem', color: 'var(--accent)', fontWeight: 600 }}>
                  {result.scoreTotal}/100
                </span>
              </div>
              <p className="font-mono xs muted">
                Ishonch oralig‘i: ±{result.confidenceMargin}% · {formatDate(result.createdAt)}
              </p>
            </div>

            <div className="stack-xs rule-t" style={{ paddingTop: '0.875rem' }}>
              {result.criteria.slice(0, 4).map((c) => (
                <div key={c.id} className="row-between xs" style={{ paddingBlock: '0.25rem', borderBottom: '1px solid var(--rule)' }}>
                  <span lang="de" style={{ maxWidth: '68%' }}>{c.nameDe}</span>
                  <strong className="font-mono">{c.score}/{c.maxScore}</strong>
                </div>
              ))}
            </div>

            <div
              className="stack-xs"
              style={{
                padding: '0.75rem',
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--rule)',
                borderRadius: 'var(--radius)',
              }}
            >
              <span className="kicker kicker-accent">MUHIM IZOH</span>
              <span className="xs muted">
                Taxminiy baho — rasmiy imtihon natijasi emas (Goethe / telc / CEFR formati bo‘yicha mustaqil mashq).
              </span>
            </div>
          </div>
        </section>
      )}

      {/* Criteria Breakdown Table */}
      {result.criteria.length > 0 && (
        <section className="stack-sm" aria-labelledby="rubric-table-heading">
          <h2 id="rubric-table-heading" className="kicker">
            {t.results.rubricTitle}
          </h2>
          <div className="table-wrap table-wrap-cards surface rule-all">
            <table className="swiss-table swiss-table-cards">
              <thead>
                <tr>
                  <th>{t.results.colNum}</th>
                  <th>{t.results.criterionCol}</th>
                  <th>{t.results.scoreCol}</th>
                  <th>{t.results.bandCol}</th>
                  <th>{t.results.commentCol}</th>
                </tr>
              </thead>
              <tbody>
                {result.criteria.map((c, idx) => {
                  const pct = c.maxScore > 0 ? Math.round((c.score / c.maxScore) * 100) : 0;
                  return (
                    <tr key={`${c.id}-${idx}`}>
                      <td data-label={t.results.colNum} className="font-mono xs muted">{idx + 1}</td>
                      <td data-label={t.results.criterionCol} lang="de" style={{ fontWeight: 500 }}>
                        {c.nameDe}
                      </td>
                      <td data-label={t.results.scoreCol} className="font-mono small">
                        <strong>{c.score}</strong>/{c.maxScore}
                        <div
                          aria-hidden="true"
                          style={{
                            marginTop: '4px',
                            height: '4px',
                            width: '72px',
                            backgroundColor: 'var(--rule)',
                          }}
                        >
                          <div
                            style={{
                              height: '100%',
                              width: `${Math.min(100, Math.max(0, pct))}%`,
                              backgroundColor: pct < 65 ? 'var(--accent)' : 'var(--ink)',
                            }}
                          />
                        </div>
                      </td>
                      <td data-label={t.results.bandCol} className="font-mono small">{c.band}</td>
                      <td data-label={t.results.commentCol} className="small muted td-stack">{c.comment}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Clickable Transcript Evidence Quotes */}
      {result.evidence.length > 0 && (
        <section className="panel stack-md" aria-labelledby="evidence-heading">
          <div className="row-between rule-b" style={{ paddingBottom: '0.625rem' }}>
            <div className="stack-xs">
              <h2 id="evidence-heading" className="kicker kicker-accent">
                {t.results.evidenceTitle}
              </h2>
              <p className="xs muted">{t.results.evidenceHint}</p>
            </div>
            {activeEvidence && (
              <span className="tag tag-dark font-mono" aria-live="polite">
                {t.results.playingSegment}: {fmtTimestamp(activeEvidence.tStart)} –{' '}
                {fmtTimestamp(activeEvidence.tEnd)}
              </span>
            )}
          </div>

          <AcousticWaveform active={isPlayingQuote} height={56} label="Transcript segment playback" />

          <div className="stack-sm">
            {result.evidence.map((ev, idx) => {
              const selected = activeEvidence?.id === ev.id;
              return (
                <div
                  key={`${ev.id}-${idx}`}
                  className="stack-xs"
                  style={{
                    padding: '0.875rem',
                    border: `1px solid ${selected ? 'var(--accent)' : 'var(--rule)'}`,
                    backgroundColor: selected ? 'var(--accent-tint)' : 'var(--surface)',
                  }}
                >
                  <div className="row-between">
                    <div className="row-wrap" style={{ gap: '0.5rem', alignItems: 'center' }}>
                      <button
                        type="button"
                        className="btn btn-dark btn-sm font-mono"
                        onClick={() => handlePlayEvidence(ev)}
                      >
                        ▶ {fmtTimestamp(ev.tStart)} – {fmtTimestamp(ev.tEnd)}
                      </button>
                      <span className="xs muted">
                        {t.results.evidenceItemLabel} #{idx + 1}
                      </span>
                    </div>
                    <span className="tag">{t.results.issueTypes[ev.issueType] || ev.issueType}</span>
                  </div>

                  <p lang="de" className="small" style={{ textDecoration: 'line-through', color: 'var(--ink-muted)' }}>
                    „{ev.quoteDe}“
                  </p>
                  <p lang="de" className="small" style={{ fontWeight: 600 }}>
                    → „{ev.correctionDe}“
                  </p>
                  <p className="xs muted">{ev.explanation}</p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Side-by-side Original vs Corrected Version */}
      {(result.originalTextDe || result.correctedTextDe) && (
        <section className="stack-sm" aria-labelledby="comparison-heading">
          <h2 id="comparison-heading" className="kicker">
            {t.results.comparisonTitle}
          </h2>
          <div className="grid-12 surface rule-all">
            <div className="col-6 stack-xs" style={{ padding: '1.25rem', borderRight: '1px solid var(--rule)' }}>
              <span className="kicker">{t.results.originalLabel}</span>
              <p
                lang="de"
                className="font-serif small"
                style={{ lineHeight: 1.65, color: 'var(--ink-muted)', whiteSpace: 'pre-wrap' }}
              >
                {result.originalTextDe}
              </p>
            </div>
            <div className="col-6 stack-xs" style={{ padding: '1.25rem' }}>
              <span className="kicker kicker-accent">{t.results.correctedLabel}</span>
              <p lang="de" className="font-serif small" style={{ lineHeight: 1.65, whiteSpace: 'pre-wrap' }}>
                {result.correctedTextDe}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Next Steps */}
      {result.nextSteps.length > 0 && (
        <section className="panel stack-sm" aria-labelledby="next-steps-heading">
          <h2 id="next-steps-heading" className="kicker">
            {t.results.nextStepsTitle}
          </h2>
          <ol style={{ paddingLeft: '1.25rem' }} className="stack-xs small">
            {result.nextSteps.map((step, idx) => (
              <li key={`${idx}-${step}`}>{step}</li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
