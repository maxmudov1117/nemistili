'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n/context';
import { AcousticWaveform } from '@/components/AcousticWaveform';
import { playGermanAudio, stopGermanAudio } from '@/lib/germanTts';
import { fetchPublishedMocks, submitObjectivePracticeResult } from '@/lib/api';
import {
  HOREN_SETS,
  LESEN_SETS,
  type HorenQuestion,
  type HorenSet,
  type LesenQuestion,
  type LesenSet,
  type PracticeLevel,
} from '@/lib/practiceBank';

const DONE_STORAGE_KEY = 'sw_practice_done_v1';

function loadDoneIds(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(DONE_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function saveDoneId(id: string, scoreLabel: string): Record<string, string> {
  const next = { ...loadDoneIds(), [id]: scoreLabel };
  try {
    window.localStorage.setItem(DONE_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export default function PracticePage() {
  const { t } = useI18n();
  const [level, setLevel] = useState<PracticeLevel>('B1');
  const [activeTab, setActiveTab] = useState<'lesen' | 'horen'>('lesen');
  const [selectedLesenId, setSelectedLesenId] = useState<string>(LESEN_SETS[0].id);
  const [selectedHorenId, setSelectedHorenId] = useState<string>(HOREN_SETS[0].id);
  const [doneMap, setDoneMap] = useState<Record<string, string>>({});

  // Lesen state
  const [lesenAnswers, setLesenAnswers] = useState<Record<string, string>>({});
  const [lesenChecked, setLesenChecked] = useState(false);

  // Hören state
  const [replaysUsed, setReplaysUsed] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [horenAnswers, setHorenAnswers] = useState<Record<string, string>>({});
  const [horenChecked, setHorenChecked] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [dynamicLesen, setDynamicLesen] = useState<LesenSet[]>([]);
  const [dynamicHoren, setDynamicHoren] = useState<HorenSet[]>([]);

  useEffect(() => {
    setDoneMap(loadDoneIds());
    let active = true;
    fetchPublishedMocks()
      .then((items) => {
        if (!active) return;
        const extraLesen: LesenSet[] = [];
        const extraHoren: HorenSet[] = [];
        items.forEach((it) => {
          const rawCode = (it.cefr_code || '').toUpperCase();
          const lvl: PracticeLevel =
            rawCode === 'A1' || rawCode === 'A2' || rawCode === 'B2' ? rawCode : 'B1';
          const pj = it.prompt_json || {};
          if (it.module_code === 'lesen' && typeof pj.passageDe === 'string' && Array.isArray(pj.questions)) {
            extraLesen.push({
              id: `cms-${it.id}`,
              level: lvl,
              index: 'DB',
              title: it.title,
              category: String(pj.category || 'CMS'),
              passageDe: pj.passageDe,
              questions: pj.questions as LesenQuestion[],
              isNew: it.is_new,
            });
          } else if (
            it.module_code === 'hoeren' &&
            typeof pj.audioScriptDe === 'string' &&
            Array.isArray(pj.questions)
          ) {
            extraHoren.push({
              id: `cms-${it.id}`,
              level: lvl,
              index: 'DB',
              title: it.title,
              speakerNote: String(pj.speakerNote || 'Audio · CMS'),
              audioScriptDe: pj.audioScriptDe,
              maxReplays: Number(pj.maxReplays || 2),
              questions: pj.questions as HorenQuestion[],
              isNew: it.is_new,
            });
          }
        });
        setDynamicLesen(extraLesen);
        setDynamicHoren(extraHoren);
      })
      .catch(() => {
        // Fallback to static bank
      });
    return () => {
      active = false;
      stopGermanAudio();
    };
  }, []);

  const allLesenSets = useMemo(() => [...dynamicLesen, ...LESEN_SETS], [dynamicLesen]);
  const allHorenSets = useMemo(() => [...dynamicHoren, ...HOREN_SETS], [dynamicHoren]);

  const lesenList = useMemo(() => allLesenSets.filter((s) => s.level === level), [allLesenSets, level]);
  const horenList = useMemo(() => allHorenSets.filter((s) => s.level === level), [allHorenSets, level]);

  const currentLesen = useMemo(
    () => lesenList.find((s) => s.id === selectedLesenId) ?? lesenList[0],
    [lesenList, selectedLesenId]
  );
  const currentHoren = useMemo(
    () => horenList.find((s) => s.id === selectedHorenId) ?? horenList[0],
    [horenList, selectedHorenId]
  );

  const switchLevel = (nextLevel: PracticeLevel) => {
    stopGermanAudio();
    setPlaying(false);
    setLevel(nextLevel);
    const nextLesen = LESEN_SETS.find((s) => s.level === nextLevel);
    const nextHoren = HOREN_SETS.find((s) => s.level === nextLevel);
    if (nextLesen) setSelectedLesenId(nextLesen.id);
    if (nextHoren) setSelectedHorenId(nextHoren.id);
    setLesenAnswers({});
    setLesenChecked(false);
    setHorenAnswers({});
    setHorenChecked(false);
    setReplaysUsed(0);
    setShowTranscript(false);
    setSavedNotice('');
  };

  const selectLesen = (id: string) => {
    setSelectedLesenId(id);
    setLesenAnswers({});
    setLesenChecked(false);
    setSavedNotice('');
  };

  const selectHoren = (id: string) => {
    stopGermanAudio();
    setPlaying(false);
    setSelectedHorenId(id);
    setHorenAnswers({});
    setHorenChecked(false);
    setReplaysUsed(0);
    setShowTranscript(false);
    setSavedNotice('');
  };

  const handlePlayTrack = () => {
    if (playing) {
      stopGermanAudio();
      setPlaying(false);
      return;
    }
    const maxReplays = currentHoren.maxReplays;
    if (replaysUsed >= maxReplays) return;
    setReplaysUsed((u) => u + 1);
    setPlaying(true);
    playGermanAudio(currentHoren.audioScriptDe, () => setPlaying(false));
  };

  const lesenScore = currentLesen.questions.reduce((acc, q) => {
    const val = (lesenAnswers[q.id] || '').trim().toLowerCase();
    return acc + (val === q.correctAnswer.toLowerCase() ? 1 : 0);
  }, 0);

  const horenScore = currentHoren.questions.reduce((acc, q) => {
    const val = (horenAnswers[q.id] || '').trim().toLowerCase();
    return acc + (val === q.correctAnswer.toLowerCase() ? 1 : 0);
  }, 0);

  const handleCheckLesen = () => {
    setLesenChecked(true);
    const label = `${lesenScore}/${currentLesen.questions.length}`;
    setDoneMap(saveDoneId(currentLesen.id, label));
    setSavedNotice('');
    submitObjectivePracticeResult({
      module: 'lesen',
      set_id: currentLesen.id,
      title: currentLesen.title,
      level: currentLesen.level,
      correct_count: lesenScore,
      total_questions: currentLesen.questions.length,
    })
      .then(() => {
        setSavedNotice('Natija bazaga saqlandi (Dashboard va Haftalik reja yangilandi).');
      })
      .catch(() => {
        // Non-fatal for guests
      });
  };

  const handleCheckHoren = () => {
    setHorenChecked(true);
    const label = `${horenScore}/${currentHoren.questions.length}`;
    setDoneMap(saveDoneId(currentHoren.id, label));
    setSavedNotice('');
    submitObjectivePracticeResult({
      module: 'hoeren',
      set_id: currentHoren.id,
      title: currentHoren.title,
      level: currentHoren.level,
      correct_count: horenScore,
      total_questions: currentHoren.questions.length,
    })
      .then(() => {
        setSavedNotice('Natija bazaga saqlandi (Dashboard va Haftalik reja yangilandi).');
      })
      .catch(() => {
        // Non-fatal for guests
      });
  };

  const completedInLevel = useMemo(() => {
    const pool = activeTab === 'lesen' ? lesenList : horenList;
    return pool.filter((item) => Boolean(doneMap[item.id])).length;
  }, [activeTab, lesenList, horenList, doneMap]);

  const replaysLeft = currentHoren.maxReplays - replaysUsed;

  return (
    <div className="container stack-lg" style={{ paddingTop: '2rem', paddingBottom: '3.5rem' }}>
      <div className="row-between row-wrap" style={{ gap: '1rem', alignItems: 'flex-end' }}>
        <header className="stack-xs">
          <Link
            href="/mock"
            className="xs font-mono"
            style={{ color: 'var(--ink-muted)', textDecoration: 'none', fontWeight: 600 }}
          >
            ← Mock markaziga qaytish
          </Link>
          <span className="kicker kicker-accent">{t.practice.kicker}</span>
          <h1 className="display-title" style={{ margin: 0 }}>
            {t.practice.title}
          </h1>
          <p className="small muted" style={{ margin: 0 }}>
            Real Goethe / telc / CEFR formatidagi {allLesenSets.length} ta Lesen va {allHorenSets.length} ta Hören mashq banki.
          </p>
        </header>

        <div
          role="group"
          aria-label="Practice CEFR level"
          style={{
            display: 'inline-flex',
            padding: '0.25rem',
            borderRadius: '10px',
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--rule)',
            gap: '0.25rem',
          }}
        >
          {(['A1', 'A2', 'B1', 'B2'] as const).map((lvl) => (
            <button
              key={lvl}
              type="button"
              aria-pressed={level === lvl}
              onClick={() => switchLevel(lvl)}
              className="font-mono small"
              style={{
                minWidth: '64px',
                minHeight: '40px',
                padding: '0.45rem 1rem',
                border: 0,
                borderRadius: '7px',
                cursor: 'pointer',
                fontWeight: 700,
                backgroundColor: level === lvl ? 'var(--ink)' : 'transparent',
                color: level === lvl ? 'var(--bg)' : 'var(--ink-muted)',
              }}
            >
              {lvl}
            </button>
          ))}
        </div>
      </div>

      <div className="row-between row-wrap" style={{ gap: '0.75rem', alignItems: 'center' }}>
        <div className="tabs-bar" role="tablist" aria-label="Practice modules" style={{ flex: '1 1 300px' }}>
          <button
            type="button"
            role="tab"
            className="tab-btn"
            aria-selected={activeTab === 'lesen'}
            onClick={() => {
              stopGermanAudio();
              setPlaying(false);
              setActiveTab('lesen');
              setSavedNotice('');
            }}
          >
            {t.practice.tabLesen} ({lesenList.length})
          </button>
          <button
            type="button"
            role="tab"
            className="tab-btn"
            aria-selected={activeTab === 'horen'}
            onClick={() => {
              setActiveTab('horen');
              setSavedNotice('');
            }}
          >
            {t.practice.tabHoren} ({horenList.length})
          </button>
        </div>

        <span className="tag font-mono">
          {level} bajarildi: {completedInLevel} / {activeTab === 'lesen' ? lesenList.length : horenList.length}
        </span>
      </div>

      {/* Module Selector Grid (01..08) */}
      <section className="grid-12" style={{ gap: '0.6rem' }} aria-label="Variant selector">
        {(activeTab === 'lesen' ? lesenList : horenList).map((item) => {
          const selected =
            activeTab === 'lesen' ? item.id === currentLesen.id : item.id === currentHoren.id;
          const doneScore = doneMap[item.id];
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => (activeTab === 'lesen' ? selectLesen(item.id) : selectHoren(item.id))}
              className="col-3"
              style={{
                textAlign: 'left',
                padding: '0.75rem 0.85rem',
                minHeight: '64px',
                borderRadius: '10px',
                border: selected ? '2px solid var(--accent)' : '1px solid var(--rule)',
                backgroundColor: selected ? 'var(--accent-tint)' : 'var(--surface)',
                color: 'var(--ink)',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.25rem',
              }}
            >
              <div className="row-between" style={{ width: '100%', alignItems: 'center' }}>
                <span
                  className="font-mono xs"
                  style={{
                    fontWeight: 700,
                    color: selected ? 'var(--accent)' : 'var(--ink-muted)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                  }}
                >
                  <span>
                    {level} · {item.index}
                  </span>
                  {item.isNew && (
                    <span
                      style={{
                        fontSize: '0.6rem',
                        fontWeight: 800,
                        padding: '0.08rem 0.35rem',
                        borderRadius: '4px',
                        backgroundColor: 'var(--accent)',
                        color: '#FFFFFF',
                      }}
                    >
                      YANGI
                    </span>
                  )}
                </span>
                {doneScore && (
                  <span
                    className="font-mono"
                    style={{
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      color: 'var(--emerald)',
                    }}
                  >
                    {doneScore}
                  </span>
                )}
              </div>
              <span
                className="xs"
                style={{
                  fontWeight: 700,
                  lineHeight: 1.3,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  width: '100%',
                }}
              >
                {item.title}
              </span>
            </button>
          );
        })}
      </section>

      {activeTab === 'lesen' ? (
        <section className="stack-md" aria-label="Lesen mock test">
          <article
            lang="de"
            className="panel font-serif stack-xs"
            style={{ borderLeft: '4px solid var(--ink)', fontSize: '1.05rem', lineHeight: 1.65 }}
          >
            <div className="row-between row-wrap" style={{ gap: '0.5rem' }}>
              <span className="kicker">
                LESETEXT {currentLesen.index} · {currentLesen.level} · {currentLesen.category.toUpperCase()}
              </span>
              <span className="tag font-mono">{currentLesen.questions.length} savol</span>
            </div>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: '0.15rem 0' }}>
              {currentLesen.title}
            </h2>
            <p style={{ margin: 0 }}>{currentLesen.passageDe}</p>
          </article>

          {currentLesen.questions.map((q, idx) => {
            const userVal = (lesenAnswers[q.id] || '').trim().toLowerCase();
            const isCorrect = userVal === q.correctAnswer.toLowerCase();
            return (
              <div key={q.id} className="panel stack-sm">
                <div className="row-between" style={{ alignItems: 'center' }}>
                  <span className="kicker">
                    0{idx + 1} · {q.type === 'mc' ? 'MULTIPLE CHOICE' : q.type === 'tf' ? 'RICHTIG / FALSCH' : 'SPRACHBAUSTEINE'}
                  </span>
                  {lesenChecked && (
                    <span
                      className="tag font-mono"
                      style={{
                        color: isCorrect ? 'var(--emerald)' : 'var(--accent)',
                        borderColor: isCorrect ? 'var(--emerald)' : 'var(--accent)',
                      }}
                    >
                      {isCorrect ? 'To‘g‘ri' : 'Noto‘g‘ri'}
                    </span>
                  )}
                </div>

                <p lang="de" style={{ fontWeight: 600, margin: 0 }}>
                  {q.promptDe}
                </p>

                {q.type === 'mc' && q.options && (
                  <div className="stack-xs">
                    {q.options.map((opt) => (
                      <label
                        key={opt.id}
                        lang="de"
                        className="row-wrap small"
                        style={{
                          cursor: 'pointer',
                          minHeight: '44px',
                          alignItems: 'center',
                          padding: '0.5rem 0.75rem',
                          borderRadius: '8px',
                          border:
                            lesenAnswers[q.id] === opt.id
                              ? '1px solid var(--ink)'
                              : '1px solid var(--rule)',
                          backgroundColor:
                            lesenAnswers[q.id] === opt.id ? 'var(--surface-alt)' : 'transparent',
                        }}
                      >
                        <input
                          type="radio"
                          name={q.id}
                          checked={lesenAnswers[q.id] === opt.id}
                          onChange={() =>
                            setLesenAnswers((prev) => ({ ...prev, [q.id]: opt.id }))
                          }
                        />
                        <span>{opt.label}</span>
                      </label>
                    ))}
                  </div>
                )}

                {q.type === 'tf' && (
                  <div className="row-wrap" style={{ gap: '0.6rem' }}>
                    {[
                      { id: 'richtig', label: 'Richtig' },
                      { id: 'falsch', label: 'Falsch' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={lesenAnswers[q.id] === opt.id ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'}
                        style={{ minHeight: '44px', minWidth: '120px' }}
                        onClick={() =>
                          setLesenAnswers((prev) => ({ ...prev, [q.id]: opt.id }))
                        }
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}

                {q.type === 'fill' && (
                  <input
                    type="text"
                    className="input font-mono"
                    style={{ maxWidth: '320px', minHeight: '44px' }}
                    value={lesenAnswers[q.id] || ''}
                    onChange={(e) =>
                      setLesenAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                    }
                    placeholder="Masalan: obwohl"
                  />
                )}

                {lesenChecked && (
                  <p
                    className="xs"
                    style={{
                      margin: 0,
                      padding: '0.6rem 0.8rem',
                      borderRadius: '8px',
                      backgroundColor: 'var(--surface-alt)',
                      borderLeft: `3px solid ${isCorrect ? 'var(--emerald)' : 'var(--accent)'}`,
                    }}
                  >
                    <strong>To‘g‘ri javob: {q.correctAnswer.toUpperCase()}</strong> — {q.explanationUz}
                  </p>
                )}
              </div>
            );
          })}

          <div className="row-between row-wrap sw-mobile-sticky-bar" style={{ gap: '0.75rem', alignItems: 'center' }}>
            <div className="row-wrap" style={{ gap: '0.6rem', flex: '1 1 auto' }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{ minHeight: '44px' }}
                onClick={handleCheckLesen}
              >
                Javoblarni tekshirish
              </button>
              <button
                type="button"
                className="btn btn-outline"
                style={{ minHeight: '44px' }}
                onClick={() => {
                  const idx = lesenList.findIndex((s) => s.id === currentLesen.id);
                  const next = lesenList[(idx + 1) % lesenList.length];
                  selectLesen(next.id);
                }}
              >
                Keyingi matn →
              </button>
            </div>
            {lesenChecked && (
              <div className="stack-xs" style={{ textAlign: 'right' }}>
                <span className="font-mono" style={{ fontWeight: 700, fontSize: '1rem' }}>
                  Natija: {lesenScore} / {currentLesen.questions.length}
                </span>
                {savedNotice && (
                  <span className="xs" style={{ color: 'var(--emerald)', fontWeight: 600 }}>
                    {savedNotice}
                  </span>
                )}
              </div>
            )}
          </div>
        </section>
      ) : (
        <section className="stack-md" aria-label="Hören mock test">
          <div className="panel stack-md" style={{ borderLeft: '4px solid var(--accent)' }}>
            <div className="row-between row-wrap" style={{ gap: '0.5rem' }}>
              <div className="stack-xs">
                <span className="kicker">
                  HÖREN {currentHoren.index} · {currentHoren.level} · {currentHoren.speakerNote.toUpperCase()}
                </span>
                <h2 className="font-serif" style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0 }}>
                  {currentHoren.title}
                </h2>
              </div>
              <span className="tag font-mono">
                Qayta tinglash: {replaysLeft} / {currentHoren.maxReplays}
              </span>
            </div>

            <AcousticWaveform active={playing} height={64} />

            <div className="row-wrap" style={{ gap: '0.65rem' }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{ minHeight: '44px' }}
                onClick={handlePlayTrack}
                disabled={!playing && replaysLeft <= 0}
              >
                {playing ? 'To‘xtatish' : replaysLeft > 0 ? 'Audioni tinglash' : 'Limit tugadi (2/2)'}
              </button>
              {(horenChecked || replaysLeft <= 0) && (
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ minHeight: '44px' }}
                  onClick={() => setShowTranscript((v) => !v)}
                >
                  {showTranscript ? 'Transkriptni yopish' : 'Transkriptni ko‘rish'}
                </button>
              )}
            </div>

            {showTranscript && (
              <p
                lang="de"
                className="small"
                style={{
                  margin: 0,
                  padding: '0.85rem 1rem',
                  borderRadius: '8px',
                  backgroundColor: 'var(--surface-alt)',
                  border: '1px solid var(--rule)',
                  lineHeight: 1.6,
                }}
              >
                {currentHoren.audioScriptDe}
              </p>
            )}
          </div>

          {currentHoren.questions.map((q, idx) => {
            const userVal = (horenAnswers[q.id] || '').trim().toLowerCase();
            const isCorrect = userVal === q.correctAnswer.toLowerCase();
            return (
              <div key={q.id} className="panel stack-sm">
                <div className="row-between" style={{ alignItems: 'center' }}>
                  <span className="kicker">0{idx + 1} · {q.type === 'mc' ? 'MULTIPLE CHOICE' : 'RICHTIG / FALSCH'}</span>
                  {horenChecked && (
                    <span
                      className="tag font-mono"
                      style={{
                        color: isCorrect ? 'var(--emerald)' : 'var(--accent)',
                        borderColor: isCorrect ? 'var(--emerald)' : 'var(--accent)',
                      }}
                    >
                      {isCorrect ? 'To‘g‘ri' : 'Noto‘g‘ri'}
                    </span>
                  )}
                </div>
                <p lang="de" style={{ fontWeight: 600, margin: 0 }}>
                  {q.promptDe}
                </p>
                <div className="stack-xs">
                  {q.options.map((opt) => (
                    <label
                      key={opt.id}
                      lang="de"
                      className="row-wrap small"
                      style={{
                        cursor: 'pointer',
                        minHeight: '44px',
                        alignItems: 'center',
                        padding: '0.5rem 0.75rem',
                        borderRadius: '8px',
                        border:
                          horenAnswers[q.id] === opt.id
                            ? '1px solid var(--ink)'
                            : '1px solid var(--rule)',
                        backgroundColor:
                          horenAnswers[q.id] === opt.id ? 'var(--surface-alt)' : 'transparent',
                      }}
                    >
                      <input
                        type="radio"
                        name={q.id}
                        checked={horenAnswers[q.id] === opt.id}
                        onChange={() =>
                          setHorenAnswers((prev) => ({ ...prev, [q.id]: opt.id }))
                        }
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
                {horenChecked && (
                  <p
                    className="xs"
                    style={{
                      margin: 0,
                      padding: '0.6rem 0.8rem',
                      borderRadius: '8px',
                      backgroundColor: 'var(--surface-alt)',
                      borderLeft: `3px solid ${isCorrect ? 'var(--emerald)' : 'var(--accent)'}`,
                    }}
                  >
                    <strong>To‘g‘ri javob: {q.correctAnswer.toUpperCase()}</strong> — {q.explanationUz}
                  </p>
                )}
              </div>
            );
          })}

          <div className="row-between row-wrap sw-mobile-sticky-bar" style={{ gap: '0.75rem', alignItems: 'center' }}>
            <div className="row-wrap" style={{ gap: '0.6rem', flex: '1 1 auto' }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{ minHeight: '44px' }}
                onClick={handleCheckHoren}
              >
                Javoblarni tekshirish
              </button>
              <button
                type="button"
                className="btn btn-outline"
                style={{ minHeight: '44px' }}
                onClick={() => {
                  const idx = horenList.findIndex((s) => s.id === currentHoren.id);
                  const next = horenList[(idx + 1) % horenList.length];
                  selectHoren(next.id);
                }}
              >
                Keyingi audio →
              </button>
            </div>
            {horenChecked && (
              <div className="stack-xs" style={{ textAlign: 'right' }}>
                <span className="font-mono" style={{ fontWeight: 700, fontSize: '1rem' }}>
                  Natija: {horenScore} / {currentHoren.questions.length}
                </span>
                {savedNotice && (
                  <span className="xs" style={{ color: 'var(--emerald)', fontWeight: 600 }}>
                    {savedNotice}
                  </span>
                )}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
