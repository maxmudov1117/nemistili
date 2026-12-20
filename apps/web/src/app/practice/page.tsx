'use client';

import React, { useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n/context';
import { AcousticWaveform } from '@/components/AcousticWaveform';
import { playGermanAudio, stopGermanAudio } from '@/lib/germanTts';

export default function PracticePage() {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<'lesen' | 'horen'>('lesen');

  // Lesen state (MC, True/False, Matching, Fill-in-the-blank)
  const [mcAns, setMcAns] = useState('');
  const [tfAns, setTfAns] = useState('');
  const [matchA, setMatchA] = useState('');
  const [matchB, setMatchB] = useState('');
  const [fillBlank, setFillBlank] = useState('');
  const [lesenChecked, setLesenChecked] = useState(false);

  // Hören state (strict replay limit: 2x)
  const MAX_REPLAYS = 2;
  const [replaysUsed, setReplaysUsed] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [horenAns1, setHorenAns1] = useState('');
  const [horenAns2, setHorenAns2] = useState('');
  const [horenChecked, setHorenChecked] = useState(false);

  const replaysLeft = MAX_REPLAYS - replaysUsed;

  useEffect(() => {
    return () => stopGermanAudio();
  }, []);

  const handlePlayTrack = () => {
    if (playing) {
      stopGermanAudio();
      setPlaying(false);
      return;
    }

    if (replaysLeft <= 0) return;
    setReplaysUsed((u) => u + 1);
    setPlaying(true);

    playGermanAudio(
      'Willkommen im Sprachzentrum Berlin. Der Kurs B1 intensiv beginnt am Montag um neun Uhr im Raum zweihundertvier. Bitte bringen Sie Ihr Arbeitsbuch und einen Ausweis mit. Die Cafeteria im Erdgeschoss ist ab acht Uhr dreißig geöffnet.',
      () => setPlaying(false)
    );
  };

  const lesenScore =
    (mcAns === 'b' ? 1 : 0) +
    (tfAns === 'falsch' ? 1 : 0) +
    (matchA === '2' ? 1 : 0) +
    (matchB === '1' ? 1 : 0) +
    (fillBlank.trim().toLowerCase() === 'obwohl' ? 1 : 0);

  const horenScore = (horenAns1 === '204' ? 1 : 0) + (horenAns2 === 'richtig' ? 1 : 0);

  return (
    <div className="container stack-lg" style={{ paddingTop: '2.25rem', paddingBottom: '3rem' }}>
      <header className="stack-xs">
        <span className="kicker kicker-accent">{t.practice.kicker}</span>
        <h1 className="display-title">{t.practice.title}</h1>
      </header>

      <div className="tabs-bar" role="tablist" aria-label="Practice modules">
        <button
          type="button"
          role="tab"
          className="tab-btn"
          aria-selected={activeTab === 'lesen'}
          onClick={() => setActiveTab('lesen')}
        >
          {t.practice.tabLesen}
        </button>
        <button
          type="button"
          role="tab"
          className="tab-btn"
          aria-selected={activeTab === 'horen'}
          onClick={() => setActiveTab('horen')}
        >
          {t.practice.tabHoren}
        </button>
      </div>

      {activeTab === 'lesen' ? (
        <section className="stack-md" aria-label="Lesen mock test">
          <article
            lang="de"
            className="panel font-serif stack-xs"
            style={{ borderLeft: '3px solid var(--ink)', fontSize: '1.0625rem', lineHeight: 1.6 }}
          >
            <span className="kicker">LESETEXT · B1/B2</span>
            <p>
              Immer mehr Berufstätige in Deutschland nutzen öffentliche Verkehrsmittel, obwohl die
              Fahrpreise in einigen Städten gestiegen sind. Durch das Deutschlandticket können
              Pendler bundesweit alle Regionalzüge, Busse und Straßenbahnen nutzen. Fernzüge wie der
              ICE sind darin jedoch nicht enthalten.
            </p>
          </article>

          {/* Q1: Multiple Choice */}
          <div className="panel stack-sm">
            <span className="kicker">01 · MULTIPLE CHOICE</span>
            <p lang="de" style={{ fontWeight: 500 }}>
              Welche Verkehrsmittel sind im Deutschlandticket NICHT enthalten?
            </p>
            {[
              { id: 'a', label: 'Regionalzüge und Straßenbahnen' },
              { id: 'b', label: 'Fernzüge wie der ICE' },
              { id: 'c', label: 'Städtische Busse' },
            ].map((opt) => (
              <label key={opt.id} lang="de" className="row-wrap small" style={{ cursor: 'pointer' }}>
                <input
                  type="radio"
                  name="lesen-mc"
                  checked={mcAns === opt.id}
                  onChange={() => setMcAns(opt.id)}
                />
                <span>{opt.label}</span>
              </label>
            ))}
            {lesenChecked && (
              <p className="xs muted rule-t" style={{ paddingTop: '0.5rem' }}>
                <strong>{t.practice.explanationLabel}:</strong> Matnda „Fernzüge wie der ICE sind darin jedoch nicht enthalten“ deb aniq ko‘rsatilgan (B javob to‘g‘ri).
              </p>
            )}
          </div>

          {/* Q2: Richtig / Falsch */}
          <div className="panel stack-sm">
            <span className="kicker">02 · RICHTIG / FALSCH</span>
            <p lang="de" style={{ fontWeight: 500 }}>
              Die Zahl der Nutzer öffentlicher Verkehrsmittel sinkt wegen der höheren Fahrpreise.
            </p>
            <div className="row-wrap">
              {(['richtig', 'falsch'] as const).map((val) => (
                <button
                  key={val}
                  type="button"
                  className={`btn btn-sm font-mono ${tfAns === val ? 'btn-dark' : 'btn-ghost'}`}
                  aria-pressed={tfAns === val}
                  onClick={() => setTfAns(val)}
                >
                  {val.toUpperCase()}
                </button>
              ))}
            </div>
            {lesenChecked && (
              <p className="xs muted rule-t" style={{ paddingTop: '0.5rem' }}>
                <strong>{t.practice.explanationLabel}:</strong> FALSCH — „Immer mehr Berufstätige nutzen...“ foydalanuvchilar soni ortayotganini bildiradi.
              </p>
            )}
          </div>

          {/* Q3: Matching (Zuordnung) */}
          <div className="panel stack-sm">
            <span className="kicker">03 · ZUORDNUNG (MOSLASHTIRISH)</span>
            <div className="grid-12" style={{ gap: '1rem' }}>
              <div className="col-6 field">
                <label htmlFor="match-a" className="small" lang="de">
                  A. „Der Pendler“
                </label>
                <select
                  id="match-a"
                  className="select"
                  value={matchA}
                  onChange={(e) => setMatchA(e.target.value)}
                >
                  <option value="">— Tanlang —</option>
                  <option value="1">1. Schnellzug für lange Strecken</option>
                  <option value="2">2. Person, die täglich zur Arbeit fährt</option>
                </select>
              </div>
              <div className="col-6 field">
                <label htmlFor="match-b" className="small" lang="de">
                  B. „Der Fernzug“
                </label>
                <select
                  id="match-b"
                  className="select"
                  value={matchB}
                  onChange={(e) => setMatchB(e.target.value)}
                >
                  <option value="">— Tanlang —</option>
                  <option value="1">1. Schnellzug für lange Strecken</option>
                  <option value="2">2. Person, die täglich zur Arbeit fährt</option>
                </select>
              </div>
            </div>
            {lesenChecked && (
              <p className="xs muted rule-t" style={{ paddingTop: '0.5rem' }}>
                <strong>{t.practice.explanationLabel}:</strong> A → 2 (Pendler = ishga qatnovchi), B → 1 (Fernzug = uzoq masofali poyezd).
              </p>
            )}
          </div>

          {/* Q4: Fill-in-the-blank (Lückentext) */}
          <div className="panel stack-sm">
            <span className="kicker">04 · LÜCKENTEXT (KONJUNKTION)</span>
            <label htmlFor="fill-blank" lang="de" className="small">
              Viele Menschen fahren mit dem Zug,{' '}
              <input
                id="fill-blank"
                type="text"
                lang="de"
                className="input font-mono"
                style={{ display: 'inline-block', width: '140px', minHeight: '34px', padding: '0.25rem 0.5rem' }}
                value={fillBlank}
                onChange={(e) => setFillBlank(e.target.value)}
                placeholder="obwohl / weil"
              />{' '}
              die Fahrpreise gestiegen sind.
            </label>
            {lesenChecked && (
              <p className="xs muted rule-t" style={{ paddingTop: '0.5rem' }}>
                <strong>{t.practice.explanationLabel}:</strong> To‘g‘ri bog‘lovchi: <strong>obwohl</strong> (ziddiyatli ergash gap: narx oshganiga qaramay).
              </p>
            )}
          </div>

          <div className="row-between">
            <div className="row-wrap">
              <button type="button" className="btn btn-primary" onClick={() => setLesenChecked(true)}>
                {t.practice.checkAnswers}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setMcAns('');
                  setTfAns('');
                  setMatchA('');
                  setMatchB('');
                  setFillBlank('');
                  setLesenChecked(false);
                }}
              >
                {t.practice.resetTest}
              </button>
            </div>
            {lesenChecked && (
              <span className="tag tag-dark" aria-live="polite">
                {t.practice.scoreLabel}: {lesenScore} / 5
              </span>
            )}
          </div>
        </section>
      ) : (
        <section className="stack-md" aria-label="Hören mock test">
          {/* Exam-rule Audio Player */}
          <div className="panel stack-md">
            <div className="row-between">
              <span className="kicker">HÖREN TEIL 1 · IMTIHON QOIDASI (MAX {MAX_REPLAYS}×)</span>
              <span className={`tag ${replaysLeft === 0 ? 'tag-accent' : ''}`} aria-live="polite">
                {t.practice.replaysRemaining}: {replaysLeft} / {MAX_REPLAYS}
              </span>
            </div>

            <AcousticWaveform active={playing} height={64} label="Hören exam track waveform" />

            <div className="row-wrap">
              <button
                type="button"
                className={playing ? 'btn btn-primary' : 'btn btn-dark'}
                disabled={!playing && replaysLeft <= 0}
                onClick={handlePlayTrack}
              >
                {playing ? t.practice.stopTrack : t.practice.playTrack}
              </button>
              {replaysLeft === 0 && !playing && (
                <span className="xs" style={{ color: 'var(--accent)', fontWeight: 500 }}>
                  {t.practice.replayLimitReached}
                </span>
              )}
            </div>
          </div>

          <div className="panel stack-sm">
            <span className="kicker">01 · MULTIPLE CHOICE</span>
            <p lang="de" style={{ fontWeight: 500 }}>
              In welchem Raum findet der Kurs B1 intensiv statt?
            </p>
            {[
              { id: '104', label: 'Raum 104' },
              { id: '204', label: 'Raum 204' },
              { id: '240', label: 'Raum 240' },
            ].map((opt) => (
              <label key={opt.id} lang="de" className="row-wrap small" style={{ cursor: 'pointer' }}>
                <input
                  type="radio"
                  name="horen-q1"
                  checked={horenAns1 === opt.id}
                  onChange={() => setHorenAns1(opt.id)}
                />
                <span>{opt.label}</span>
              </label>
            ))}
          </div>

          <div className="panel stack-sm">
            <span className="kicker">02 · RICHTIG / FALSCH</span>
            <p lang="de" style={{ fontWeight: 500 }}>
              Die Cafeteria öffnet bereits vor Kursbeginn um 08:30 Uhr.
            </p>
            <div className="row-wrap">
              {(['richtig', 'falsch'] as const).map((val) => (
                <button
                  key={val}
                  type="button"
                  className={`btn btn-sm font-mono ${horenAns2 === val ? 'btn-dark' : 'btn-ghost'}`}
                  aria-pressed={horenAns2 === val}
                  onClick={() => setHorenAns2(val)}
                >
                  {val.toUpperCase()}
                </button>
              ))}
            </div>
            {horenChecked && (
              <p className="xs muted rule-t" style={{ paddingTop: '0.5rem' }}>
                <strong>{t.practice.explanationLabel}:</strong> 01 → Raum 204 („zweihundertvier“); 02 → RICHTIG (kurs 09:00 da, kafeteriya 08:30 da ochiladi).
              </p>
            )}
          </div>

          <div className="row-between">
            <button type="button" className="btn btn-primary" onClick={() => setHorenChecked(true)}>
              {t.practice.checkAnswers}
            </button>
            {horenChecked && (
              <span className="tag tag-dark" aria-live="polite">
                {t.practice.scoreLabel}: {horenScore} / 2
              </span>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
