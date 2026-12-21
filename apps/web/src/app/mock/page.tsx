'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth/context';
import { useI18n } from '@/lib/i18n/context';
import { fetchMyQuota, fetchPublishedMocks, type UserQuotaSummary } from '@/lib/api';

const MOCK_COPY = {
  'uz-Latn': {
    kicker: 'GOETHE / TELC / CEFR · RASMIY IMTIHON MARKAZI',
    title: 'Mock Imtihon Markazi',
    subtitle:
      'Qat’iy taymer va real imtihon mezonlari asosida bilimingizni sinab ko‘ring. Har bir bo‘lim yakunida batafsil AI tahlil va CEFR bahosi taqdim etiladi.',
    speakingQuotaLabel: 'Speaking qoldig‘i',
    writingQuotaLabel: 'Schreiben qoldig‘i',
    placementQuotaLabel: 'Daraja testi',
    unlimited: 'Cheksiz (Admin)',
    startBtn: 'Boshlash',
    dailyLink: 'Kunlik Gaplashish (10 Persona)',
    dailyHint: 'Imtihondan oldin erkin gapirishni mashq qilmoqchimisiz?',
    modules: [
      {
        index: '01',
        key: 'sprechen',
        accent: '#D9381E',
        tag: 'OG‘ZAKI IMTIHON · AI-IMTIHONCHI',
        title: 'Sprechen (Og‘zaki imtihon)',
        desc: 'Real AI-imtihonchi bilan Teil 1–3 simulyatsiyasi, qat’iy taymer va talaffuz hamda grammatika bo‘yicha ball tahlili.',
        meta: '15 daqiqa · Qat’iy taymer',
      },
      {
        index: '02',
        key: 'schreiben',
        accent: '#141413',
        tag: 'YOZMA IMTIHON · 6 MEZON',
        title: 'Schreiben (Yozma imtihon)',
        desc: 'Leitpunkte asosida xat va insho yozing; Goethe / telc / CEFR bo‘yicha 6 mezonli batafsil tahlil va xato tuzatishlarini oling.',
        meta: 'Leitpunkte · Avto-tahlil',
      },
      {
        index: '03',
        key: 'practice',
        accent: '#0F5132',
        tag: 'O‘QISH VA TINGLASH',
        title: 'Lesen & Hören',
        desc: 'Original A1–B2 formatidagi matnlar va audio topshiriqlar bilan tezkor mashq va avtomatik natija tekshiruvi.',
        meta: 'Avto-tekshiruv · Cheksiz',
      },
      {
        index: '04',
        key: 'placement',
        accent: '#B45309',
        tag: 'ADAPTIV DIAGNOSTIKA',
        title: 'Daraja testi',
        desc: '15–20 daqiqa ichida 5 ta ko‘nikma bo‘yicha A1–C1 oralig‘idagi aniq CEFR darajangizni aniqlang.',
        meta: '15–20 daq · 5 ko‘nikma',
      },
    ],
  },
  ru: {
    kicker: 'GOETHE / TELC / CEFR · ЦЕНТР ПРОБНЫХ ЭКЗАМЕНОВ',
    title: 'Центр Mock-экзаменов',
    subtitle:
      'Проверьте свой уровень со строгим таймером и реальными критериями Goethe / telc / CEFR. После каждого модуля вы получаете разбор и оценку CEFR.',
    speakingQuotaLabel: 'Остаток Speaking',
    writingQuotaLabel: 'Остаток Schreiben',
    placementQuotaLabel: 'Тест уровня',
    unlimited: 'Безлимит (Admin)',
    startBtn: 'Начать',
    dailyLink: 'Ежедневное общение (10 персон)',
    dailyHint: 'Хотите сначала потренировать свободную речь?',
    modules: [
      {
        index: '01',
        key: 'sprechen',
        accent: '#D9381E',
        tag: 'УСТНЫЙ ЭКЗАМЕН · AI-ЭКЗАМЕНАТОР',
        title: 'Sprechen (Устный экзамен)',
        desc: 'Симуляция Teil 1–3 с живым AI-экзаменатором, строгим таймером и разбором грамматики и речи.',
        meta: '15 мин · Строгий таймер',
      },
      {
        index: '02',
        key: 'schreiben',
        accent: '#141413',
        tag: 'ПИСЬМЕННЫЙ ЭКЗАМЕН · 6 КРИТЕРИЕВ',
        title: 'Schreiben (Письмо)',
        desc: 'Пишите письма и эссе по Leitpunkte и получайте разбор по 6 критериям Goethe / telc / CEFR.',
        meta: 'Leitpunkte · Авторазбор',
      },
      {
        index: '03',
        key: 'practice',
        accent: '#0F5132',
        tag: 'ЧТЕНИЕ И АУДИРОВАНИЕ',
        title: 'Lesen & Hören',
        desc: 'Тексты и аудио-задания формата A1–B2 с мгновенной автоматической проверкой.',
        meta: 'Автопроверка · Безлимит',
      },
      {
        index: '04',
        key: 'placement',
        accent: '#B45309',
        tag: 'АДАПТИВНАЯ ДИАГНОСТИКА',
        title: 'Тест уровня',
        desc: 'За 15–20 минут определите точный уровень CEFR (A1–C1) по 5 навыкам.',
        meta: '15–20 мин · 5 навыков',
      },
    ],
  },
  de: {
    kicker: 'GOETHE / TELC / CEFR · PRÜFUNGSZENTRUM',
    title: 'Mock-Prüfungszentrum',
    subtitle:
      'Testen Sie sich unter realen Prüfungsbedingungen mit strengem Timer und offiziellen Bewertungskriterien.',
    speakingQuotaLabel: 'Speaking-Guthaben',
    writingQuotaLabel: 'Schreiben-Guthaben',
    placementQuotaLabel: 'Einstufungstest',
    unlimited: 'Unbegrenzt (Admin)',
    startBtn: 'Starten',
    dailyLink: 'Täglich sprechen (10 Charaktere)',
    dailyHint: 'Möchten Sie zuerst frei sprechen üben?',
    modules: [
      {
        index: '01',
        key: 'sprechen',
        accent: '#D9381E',
        tag: 'MÜNDLICHE PRÜFUNG · AI-PRÜFER',
        title: 'Sprechen (Prüfung)',
        desc: 'Teil 1–3 Simulation mit AI-Prüfer, strengem Timer und detaillierter Auswertung.',
        meta: '15 Min · Strenger Timer',
      },
      {
        index: '02',
        key: 'schreiben',
        accent: '#141413',
        tag: 'SCHRIFTLICHE PRÜFUNG · 6 KRITERIEN',
        title: 'Schreiben',
        desc: 'Texte mit Leitpunkten verfassen und nach 6 Goethe-/telc-/CEFR-Kriterien auswerten lassen.',
        meta: 'Leitpunkte · KI-Auswertung',
      },
      {
        index: '03',
        key: 'practice',
        accent: '#0F5132',
        tag: 'LESEN UND HÖREN',
        title: 'Lesen & Hören',
        desc: 'Originale A1–B2-Aufgaben mit sofortiger automatischer Korrektur.',
        meta: 'Auto-Korrektur · Unbegrenzt',
      },
      {
        index: '04',
        key: 'placement',
        accent: '#B45309',
        tag: 'ADAPTIVE DIAGNOSTIK',
        title: 'Einstufungstest',
        desc: 'In 15–20 Minuten Ihr genaues CEFR-Niveau (A1–C1) in 5 Fertigkeiten bestimmen.',
        meta: '15–20 Min · 5 Module',
      },
    ],
  },
} as const;

export default function MockHubPage() {
  const { user } = useAuth();
  const { locale } = useI18n();
  const c = MOCK_COPY[locale] ?? MOCK_COPY['uz-Latn'];

  const [selectedLevel, setSelectedLevel] = useState<'B1' | 'B2'>('B1');
  const [quota, setQuota] = useState<UserQuotaSummary | null>(null);
  const [newCounts, setNewCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    if (user?.target_cefr_level?.toUpperCase() === 'B2') {
      setSelectedLevel('B2');
    }
  }, [user?.target_cefr_level]);

  useEffect(() => {
    let active = true;
    fetchMyQuota()
      .then((data) => {
        if (active) setQuota(data);
      })
      .catch(() => {
        // Non-fatal for guests
      });
    fetchPublishedMocks()
      .then((items) => {
        if (!active) return;
        const counts: Record<string, number> = { sprechen: 0, schreiben: 0, practice: 0 };
        items.forEach((it) => {
          if (!it.is_new) return;
          if (it.module_code === 'sprechen') counts.sprechen += 1;
          else if (it.module_code === 'schreiben') counts.schreiben += 1;
          else counts.practice += 1;
        });
        setNewCounts(counts);
      })
      .catch(() => {
        // Non-fatal
      });
    return () => {
      active = false;
    };
  }, []);

  const getModuleHref = (key: string): string => {
    if (key === 'sprechen') return `/sprechen?mode=exam&level=${selectedLevel}`;
    if (key === 'schreiben') return '/schreiben';
    if (key === 'practice') return '/practice';
    return '/placement';
  };

  return (
    <div className="container stack-lg" style={{ paddingTop: '2.25rem', paddingBottom: '4rem' }}>
      <header className="row-between row-wrap rule-b" style={{ gap: '1.25rem', paddingBottom: '1.5rem' }}>
        <div className="stack-xs" style={{ maxWidth: '64ch' }}>
          <span className="kicker kicker-accent">{c.kicker}</span>
          <h1 className="display-title" style={{ margin: 0 }}>
            {c.title}
          </h1>
          <p className="muted" style={{ margin: 0 }}>
            {c.subtitle}
          </p>
        </div>

        <div
          role="group"
          aria-label="Mock exam CEFR level"
          style={{
            display: 'inline-flex',
            padding: '0.25rem',
            borderRadius: '10px',
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--rule)',
            gap: '0.25rem',
          }}
        >
          {(['B1', 'B2'] as const).map((lvl) => {
            const active = selectedLevel === lvl;
            return (
              <button
                key={lvl}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedLevel(lvl)}
                className="font-mono small"
                style={{
                  minWidth: '64px',
                  padding: '0.5rem 1rem',
                  border: 0,
                  borderRadius: '7px',
                  cursor: 'pointer',
                  fontWeight: 700,
                  backgroundColor: active ? 'var(--ink)' : 'transparent',
                  color: active ? 'var(--bg)' : 'var(--ink-muted)',
                  transition: 'background-color 140ms ease, color 140ms ease',
                }}
              >
                {lvl}
              </button>
            );
          })}
        </div>
      </header>

      {quota && (
        <section
          className="panel row-wrap"
          style={{
            gap: '1.5rem',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '0.95rem 1.25rem',
            borderLeft: '3px solid var(--accent)',
          }}
        >
          <div className="row-wrap" style={{ gap: '1.25rem', alignItems: 'center' }}>
            <span className="tag font-mono" style={{ fontWeight: 700 }}>
              {quota.plan_name}
            </span>
            <span className="small muted">
              {c.speakingQuotaLabel}:{' '}
              <strong className="font-mono" style={{ color: 'var(--ink)' }}>
                {quota.is_unlimited ? c.unlimited : `${quota.speaking_total_remaining_min} daq`}
              </strong>
            </span>
            <span className="small muted">
              {c.writingQuotaLabel}:{' '}
              <strong className="font-mono" style={{ color: 'var(--ink)' }}>
                {quota.is_unlimited || quota.writing_limit === null
                  ? c.unlimited
                  : `${quota.writing_remaining ?? 0} / ${quota.writing_limit}`}
              </strong>
            </span>
            <span className="small muted">
              {c.placementQuotaLabel}:{' '}
              <strong className="font-mono" style={{ color: 'var(--ink)' }}>
                {quota.is_unlimited || quota.placement_limit === null
                  ? c.unlimited
                  : `${Math.max(0, quota.placement_limit - quota.placement_used)} / ${quota.placement_limit}`}
              </strong>
            </span>
          </div>
          <Link href="/pricing" className="xs font-mono" style={{ color: 'var(--accent)', fontWeight: 700, textDecoration: 'none' }}>
            Tariflar →
          </Link>
        </section>
      )}

      <section className="grid-12" style={{ gap: '1.25rem' }}>
        {c.modules.map((mod) => (
          <article
            key={mod.key}
            className="col-6 panel stack-md"
            style={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              borderTop: `3px solid ${mod.accent}`,
              minHeight: '220px',
            }}
          >
            <div className="stack-sm">
              <div className="row-between" style={{ alignItems: 'center' }}>
                <div className="row-wrap" style={{ gap: '0.6rem', alignItems: 'center' }}>
                  <span
                    className="sw-mock-index"
                    style={{ backgroundColor: mod.accent }}
                  >
                    {mod.index}
                  </span>
                  <span className="kicker" style={{ color: 'var(--ink-muted)' }}>
                    {mod.tag}
                  </span>
                </div>
                <div className="row-wrap" style={{ gap: '0.4rem', alignItems: 'center' }}>
                  {(newCounts[mod.key] ?? 0) > 0 && (
                    <span
                      className="font-mono"
                      style={{
                        fontSize: '0.66rem',
                        fontWeight: 800,
                        padding: '0.16rem 0.45rem',
                        borderRadius: '5px',
                        backgroundColor: 'var(--accent)',
                        color: '#FFFFFF',
                      }}
                    >
                      +{newCounts[mod.key]} YANGI
                    </span>
                  )}
                  <span className="tag font-mono">{selectedLevel}</span>
                </div>
              </div>

              <h2 className="font-serif" style={{ fontSize: '1.35rem', fontWeight: 800, margin: 0 }}>
                {mod.title}
              </h2>
              <p className="small muted" style={{ margin: 0, lineHeight: 1.55 }}>
                {mod.desc}
              </p>
            </div>

            <div className="row-between rule-t" style={{ paddingTop: '0.9rem', alignItems: 'center', gap: '0.75rem' }}>
              <span className="xs font-mono muted">{mod.meta}</span>
              <Link
                href={getModuleHref(mod.key)}
                className="btn btn-sm"
                style={{
                  backgroundColor: mod.accent,
                  color: '#FFFFFF',
                  borderColor: mod.accent,
                  fontWeight: 700,
                }}
              >
                {c.startBtn} ({selectedLevel}) →
              </Link>
            </div>
          </article>
        ))}
      </section>

      <section
        className="panel row-between row-wrap"
        style={{
          gap: '1rem',
          alignItems: 'center',
          backgroundColor: 'var(--surface-alt)',
        }}
      >
        <p className="small muted" style={{ margin: 0 }}>
          {c.dailyHint}
        </p>
        <Link href="/sprechen" className="btn btn-outline btn-sm">
          {c.dailyLink} →
        </Link>
      </section>
    </div>
  );
}
