'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth/context';
import { useI18n } from '@/lib/i18n/context';
import { CefrScaleBar } from '@/components/CefrScaleBar';
import { PersonaAvatar } from '@/components/PersonaAvatar';
import { fetchDashboard, updateMyProfile, type DashboardData } from '@/lib/api';

const HERO_PERSONA_IDS = [
  'max-barista',
  'oma-helga',
  'frau-weber',
  'dr-klein',
  'jana-studentin',
  'lukas-startup',
  'herr-schneider',
  'jonas-debate',
] as const;

const DASH_COPY = {
  'uz-Latn': {
    kicker: 'SHAXSIY O‘QUV KABINETI',
    greeting: 'Xush kelibsiz',
    subtitle: 'Kunlik jonli suhbatlar orqali gapirishni mustahkamlang yoki Mock imtihon topshiring.',
    targetLabel: 'Maqsadli daraja',
    streakLabel: 'Ketma-ket mashq',
    weeklyLabel: 'Haftalik reja',
    hubKicker: 'ASOSIY MASHG‘ULOTLAR',
    gaplashishBadge: '8 XIL NEMIS XARAKTERI · A2–B2',
    gaplashishTitle: 'Gaplashish',
    gaplashishDesc:
      'Jonli Daily Sprechen: har bir gapingizdagi xatoni darrov topadi, to‘g‘ri variantini ovozda o‘qib beradi va kunlik missiyalarni ochadi.',
    gaplashishTodayPrefix: 'Bugun',
    gaplashishSessionsUnit: 'suhbat',
    gaplashishCta: 'Personani tanlash',
    quickPersonas: [
      { id: 'max-barista', label: 'Max · Barista' },
      { id: 'oma-helga', label: 'Oma Helga · A2' },
      { id: 'herr-schneider', label: 'Herr Schneider · HR' },
    ],
    mockTitle: 'Mock',
    mockSubtitle: 'Haqiqiy imtihon formatidagi sinovlar',
    mockItems: [
      {
        href: '/sprechen?mode=exam',
        title: 'Sprechen (Imtihon)',
        meta: 'B1/B2 · Qat’iy taymer',
      },
      {
        href: '/schreiben',
        title: 'Schreiben',
        meta: 'Leitpunkte · 6 mezon',
      },
      {
        href: '/practice',
        title: 'Lesen & Hören',
        meta: 'Avto-tekshiruv',
      },
      {
        href: '/placement',
        title: 'Daraja testi',
        meta: '15–20 daq · 5 ko‘nikma',
      },
    ],
    focusTitle: 'E’tibor qaratish kerak bo‘lgan mavzular',
    recentTitle: 'Oxirgi urinishlar',
    noAttempts: 'Hozircha saqlangan urinishlar yo‘q. Bugungi birinchi Gaplashish missiyasini boshlang.',
    planBtn: 'Haftalik rejani ochish',
    lastResultBtn: 'Oxirgi tahlilni ko‘rish',
    daysUnit: 'kun',
    examKicker: 'IMTIHON TAYMERI',
    examSetPrompt: 'Imtihon sanangizni belgilang — Telegram orqali eslatmalar oling.',
    examSaveBtn: 'Sanani saqlash',
    examEditBtn: 'O‘zgartirish',
  },
  ru: {
    kicker: 'ЛИЧНЫЙ КАБИНЕТ',
    greeting: 'С возвращением',
    subtitle: 'Тренируйте живую речь с персонажами каждый день или сдавайте пробный Mock-экзамен.',
    targetLabel: 'Целевой уровень',
    streakLabel: 'Серия занятий',
    weeklyLabel: 'План на неделю',
    hubKicker: 'ГЛАВНЫЕ РЕЖИМЫ',
    gaplashishBadge: '8 НЕМЕЦКИХ ХАРАКТЕРОВ · A2–B2',
    gaplashishTitle: 'Gaplashish · Живая речь',
    gaplashishDesc:
      'Ежедневная практика речи: сразу находит ошибки в каждой реплике, озвучивает правильный вариант и ведёт по дневной миссии.',
    gaplashishTodayPrefix: 'Сегодня',
    gaplashishSessionsUnit: 'диалогов',
    gaplashishCta: 'Выбрать персону',
    quickPersonas: [
      { id: 'max-barista', label: 'Max · Бариста' },
      { id: 'oma-helga', label: 'Oma Helga · A2' },
      { id: 'herr-schneider', label: 'Herr Schneider · HR' },
    ],
    mockTitle: 'Mock',
    mockSubtitle: 'Тесты в реальном формате экзамена',
    mockItems: [
      {
        href: '/sprechen?mode=exam',
        title: 'Sprechen (Экзамен)',
        meta: 'B1/B2 · Строгий таймер',
      },
      {
        href: '/schreiben',
        title: 'Schreiben',
        meta: 'Leitpunkte · 6 критериев',
      },
      {
        href: '/practice',
        title: 'Lesen и Hören',
        meta: 'Автопроверка',
      },
      {
        href: '/placement',
        title: 'Тест уровня',
        meta: '15–20 мин · 5 навыков',
      },
    ],
    focusTitle: 'Темы для закрепления',
    recentTitle: 'Последние попытки',
    noAttempts: 'Пока нет сохранённых попыток. Начните первый живой диалог с персоной.',
    planBtn: 'Открыть план недели',
    lastResultBtn: 'Последний разбор',
    daysUnit: 'дн.',
    examKicker: 'ТАЙМЕР ДО ЭКЗАМЕНА',
    examSetPrompt: 'Укажите дату экзамена для напоминаний в Telegram.',
    examSaveBtn: 'Сохранить дату',
    examEditBtn: 'Изменить',
  },
  de: {
    kicker: 'PERSÖNLICHES DASHBOARD',
    greeting: 'Willkommen zurück',
    subtitle: 'Tägliche Sprechpraxis mit deutschen Charakteren oder realistische Mock-Prüfungen.',
    targetLabel: 'Zielniveau',
    streakLabel: 'Serie',
    weeklyLabel: 'Wochenplan',
    hubKicker: 'TRAININGSHUB',
    gaplashishBadge: '8 DEUTSCHE CHARAKTERE · A2–B2',
    gaplashishTitle: 'Täglich sprechen',
    gaplashishDesc:
      'Lebendige Alltagsdialoge: sofortige Fehlerkorrektur pro Satz, Audio-Vorlesen und 3-teilige Tagesmissionen.',
    gaplashishTodayPrefix: 'Heute',
    gaplashishSessionsUnit: 'Gespräche',
    gaplashishCta: 'Charakter wählen',
    quickPersonas: [
      { id: 'max-barista', label: 'Max · Barista' },
      { id: 'oma-helga', label: 'Oma Helga · A2' },
      { id: 'herr-schneider', label: 'Herr Schneider · HR' },
    ],
    mockTitle: 'Mock',
    mockSubtitle: 'Prüfungssimulation im Originalformat',
    mockItems: [
      {
        href: '/sprechen?mode=exam',
        title: 'Sprechen (Prüfung)',
        meta: 'B1/B2 · Strenger Timer',
      },
      {
        href: '/schreiben',
        title: 'Schreiben',
        meta: 'Leitpunkte · 6 Kriterien',
      },
      {
        href: '/practice',
        title: 'Lesen & Hören',
        meta: 'Auto-Auswertung',
      },
      {
        href: '/placement',
        title: 'Einstufungstest',
        meta: '15–20 Min · 5 Module',
      },
    ],
    focusTitle: 'Aktuelle Schwerpunkte',
    recentTitle: 'Letzte Versuche',
    noAttempts: 'Noch keine Versuche gespeichert. Starten Sie Ihr erstes Tagesgespräch.',
    planBtn: 'Wochenplan öffnen',
    lastResultBtn: 'Letzte Auswertung',
    daysUnit: 'Tage',
    examKicker: 'PRÜFUNGS-COUNTDOWN',
    examSetPrompt: 'Prüfungstermin festlegen für Telegram-Erinnerungen.',
    examSaveBtn: 'Datum speichern',
    examEditBtn: 'Ändern',
  },
} as const;

const DEFAULT_WEAK_SKILLS = [
  { topic: 'Perfekt (haben / sein)', note: 'Harakat fe’llari bilan yordamchi fe’l tanlash' },
  { topic: 'Nebensätze (weil, obwohl)', note: 'Ergash gapda fe’lni oxiriga qo‘yish' },
  { topic: 'Konjunktiv II (könnten, würden)', note: 'Sprechen’da muloyim taklif bildirish' },
];

function computeDaysUntil(dateIso?: string | null): number | null {
  if (!dateIso) return null;
  const target = new Date(`${dateIso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffMs = target.getTime() - today.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export function LearnerDashboard() {
  const { user, refreshUser } = useAuth();
  const { locale } = useI18n();
  const c = DASH_COPY[locale] ?? DASH_COPY['uz-Latn'];
  const displayName = user?.full_name || user?.email?.split('@')[0] || 'O‘quvchi';

  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [loadingDash, setLoadingDash] = useState(true);
  const [editingDate, setEditingDate] = useState(false);
  const [examDateInput, setExamDateInput] = useState('');
  const [savingDate, setSavingDate] = useState(false);
  const [dateError, setDateError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoadingDash(true);
    try {
      const data = await fetchDashboard();
      setDashboard(data);
      if (data.target_exam_date) {
        setExamDateInput(data.target_exam_date.slice(0, 10));
      } else if (user?.target_exam_date) {
        setExamDateInput(user.target_exam_date.slice(0, 10));
      }
    } catch {
      // Fallback gracefully to user profile data
    } finally {
      setLoadingDash(false);
    }
  }, [user?.target_exam_date]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const effectiveExamDate = dashboard?.target_exam_date || user?.target_exam_date || null;
  const daysRemaining = computeDaysUntil(effectiveExamDate);
  const activePlanName = dashboard?.plan_name || user?.plan_name || 'Bepul';
  const activePlanCode = dashboard?.plan_code || user?.plan_code || 'freemium';
  const targetLevel = dashboard?.target_cefr_level || user?.target_cefr_level || 'B1';
  const streakDays = dashboard?.streak_days ?? 0;
  const weeklyCompleted = dashboard?.weekly_completed ?? 0;
  const weeklyTarget = dashboard?.weekly_target ?? 6;
  const recentAttempts = dashboard?.recent_attempts ?? [];
  const dailyToday = dashboard?.daily_speaking_today ?? {
    sessions_today: 0,
    xp_today: 0,
    last_persona_id: null,
  };
  const weakSkills =
    dashboard && dashboard.weak_skills.length > 0 ? dashboard.weak_skills : DEFAULT_WEAK_SKILLS;

  const latestLiveResult = recentAttempts.find((r) => r.source_type === 'live_result' || r.id.startsWith('demo-'));
  const latestAttemptHref = latestLiveResult ? `/results/${latestLiveResult.id}` : '/sprechen';

  const handleSaveExamDate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!examDateInput) {
      setDateError('Iltimos, imtihon sanasini tanlang.');
      return;
    }
    setDateError('');
    setSavingDate(true);
    try {
      await updateMyProfile({ target_exam_date: examDateInput });
      await refreshUser();
      await loadDashboard();
      setEditingDate(false);
    } catch (err) {
      setDateError(err instanceof Error ? err.message : 'Sanani saqlab bo‘lmadi.');
    } finally {
      setSavingDate(false);
    }
  };

  return (
    <div className="container" style={{ paddingTop: '2.25rem', paddingBottom: '3.5rem' }}>
      {/* Top Asymmetric Overview */}
      <section className="rule-b" style={{ paddingBottom: '2rem', marginBottom: '2rem' }}>
        <div className="grid-12" style={{ gap: '1.5rem' }}>
          <div className="col-7 stack-sm">
            <div className="row-wrap" style={{ gap: '0.5rem', alignItems: 'center' }}>
              <span className="kicker kicker-accent">{c.kicker}</span>
              <span
                className={`tag font-mono ${activePlanCode !== 'freemium' && activePlanCode !== 'free' ? 'tag-dark' : ''}`}
              >
                TARIF: {activePlanName.toUpperCase()}
              </span>
            </div>
            <h1 className="display-title">
              {c.greeting}, {displayName}.
            </h1>
            <p className="muted" style={{ maxWidth: '56ch' }}>
              {c.subtitle}
            </p>
            <div className="row-wrap" style={{ paddingTop: '0.5rem' }}>
              <Link href="/sprechen" className="btn btn-primary">
                {c.gaplashishCta} →
              </Link>
              <Link href={latestAttemptHref} className="btn btn-outline">
                {c.lastResultBtn}
              </Link>
              {(activePlanCode === 'free' || activePlanCode === 'freemium') && (
                <Link href="/pricing" className="btn btn-ghost">
                  Premiumga o‘tish
                </Link>
              )}
            </div>
          </div>

          <div className="col-5 stack-md">
            {/* Exam Countdown Widget */}
            <div
              className="panel stack-sm"
              style={{ borderLeft: '3px solid var(--accent)' }}
              aria-label="Imtihongacha qolgan kunlar"
            >
              <div className="row-between">
                <span className="kicker kicker-accent">{c.examKicker}</span>
                {effectiveExamDate && !editingDate && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setExamDateInput(effectiveExamDate.slice(0, 10));
                      setEditingDate(true);
                    }}
                  >
                    {c.examEditBtn}
                  </button>
                )}
              </div>

              {effectiveExamDate && !editingDate ? (
                <div className="row-between" style={{ alignItems: 'baseline' }}>
                  <div className="stack-xs">
                    <span className="font-serif" style={{ fontSize: '1.25rem', fontWeight: 500 }}>
                      {daysRemaining != null && daysRemaining > 0
                        ? `Imtihongacha ${daysRemaining} kun qoldi`
                        : daysRemaining === 0
                          ? 'Imtihon bugun!'
                          : 'Imtihon sanasi o‘tgan'}
                    </span>
                    <span className="font-mono xs muted">Sana: {effectiveExamDate.slice(0, 10)}</span>
                  </div>
                  {daysRemaining != null && daysRemaining >= 0 && (
                    <span
                      className="font-mono"
                      style={{ fontSize: '2rem', fontWeight: 600, color: 'var(--accent)', lineHeight: 1 }}
                    >
                      {daysRemaining}
                    </span>
                  )}
                </div>
              ) : (
                <form onSubmit={handleSaveExamDate} className="stack-xs">
                  <p className="xs muted">{c.examSetPrompt}</p>
                  <div className="row-wrap" style={{ gap: '0.5rem' }}>
                    <input
                      type="date"
                      aria-label="Imtihon sanasi"
                      className="input font-mono"
                      style={{ flex: 1, minHeight: '38px' }}
                      value={examDateInput}
                      onChange={(e) => setExamDateInput(e.target.value)}
                      required
                    />
                    <button type="submit" className="btn btn-dark btn-sm" disabled={savingDate}>
                      {savingDate ? '...' : c.examSaveBtn}
                    </button>
                    {editingDate && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setEditingDate(false)}
                      >
                        Bekor
                      </button>
                    )}
                  </div>
                  {dateError && (
                    <span className="xs" style={{ color: 'var(--accent)' }} role="alert">
                      {dateError}
                    </span>
                  )}
                </form>
              )}
            </div>

            {/* Real Metrics Panel */}
            <div className="panel stack-md">
              {loadingDash ? (
                <div className="stack-sm">
                  <div className="skeleton" style={{ height: '48px', width: '100%' }} />
                  <div className="skeleton" style={{ height: '32px', width: '100%' }} />
                </div>
              ) : (
                <>
                  <div className="row-between rule-b" style={{ paddingBottom: '0.75rem' }}>
                    <div>
                      <div className="xs muted">{c.targetLabel}</div>
                      <div className="font-mono" style={{ fontSize: '1.25rem', fontWeight: 600 }}>
                        {targetLevel}
                      </div>
                    </div>
                    <div>
                      <div className="xs muted">{c.streakLabel}</div>
                      <div className="font-mono" style={{ fontSize: '1.25rem', fontWeight: 600 }}>
                        {streakDays} {c.daysUnit}
                      </div>
                    </div>
                    <div>
                      <div className="xs muted">{c.weeklyLabel}</div>
                      <div
                        className="font-mono"
                        style={{ fontSize: '1.25rem', fontWeight: 600, color: 'var(--accent)' }}
                      >
                        {weeklyCompleted} / {weeklyTarget}
                      </div>
                    </div>
                  </div>

                  <CefrScaleBar
                    label="Sprechen"
                    band={dashboard?.sprechen_band || targetLevel}
                    score={dashboard?.sprechen_score ?? 0}
                    confidenceMargin={4}
                    highlight
                  />
                  <CefrScaleBar
                    label="Schreiben"
                    band={dashboard?.schreiben_band || targetLevel}
                    score={dashboard?.schreiben_score ?? 0}
                    confidenceMargin={5}
                  />
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 2-Card Main Hub: Gaplashish (Dark Hero) + Mock (Exam Formats) */}
      <section className="rule-b" style={{ paddingBottom: '2.25rem', marginBottom: '2rem' }}>
        <div className="row-between" style={{ marginBottom: '1.25rem' }}>
          <h2 className="section-heading">{c.hubKicker}</h2>
          <Link
            href="/plan"
            className="small"
            style={{ color: 'var(--accent)', textDecoration: 'none', fontWeight: 500 }}
          >
            {c.planBtn} →
          </Link>
        </div>

        <div className="grid-12" style={{ gap: '1.25rem', alignItems: 'stretch' }}>
          {/* Left 7 cols: Gaplashish Hero Card (Strict Swiss high-contrast dark surface) */}
          <article
            className="col-7 stack-md"
            style={{
              backgroundColor: '#111111',
              color: '#F4F4F0',
              border: '1px solid #2D2D28',
              borderRadius: '4px',
              padding: '1.75rem',
              justifyContent: 'space-between',
            }}
          >
            <div className="stack-md">
              <div className="row-between" style={{ gap: '0.75rem', alignItems: 'center' }}>
                <span
                  className="font-mono xs"
                  style={{
                    color: '#F4F4F0',
                    backgroundColor: '#1D1D1B',
                    border: '1px solid #3A3A36',
                    borderRadius: '4px',
                    padding: '0.25rem 0.6rem',
                    letterSpacing: '0.06em',
                  }}
                >
                  {c.gaplashishBadge}
                </span>
                <span
                  className="font-mono xs"
                  style={{
                    color: '#FFFFFF',
                    backgroundColor: '#D9381E',
                    borderRadius: '4px',
                    padding: '0.25rem 0.6rem',
                  }}
                >
                  {c.gaplashishTodayPrefix}: {dailyToday.sessions_today} {c.gaplashishSessionsUnit} · +
                  {dailyToday.xp_today} XP
                </span>
              </div>

              {/* 8 Swiss Geometric Persona Avatars Row */}
              <div className="row-wrap" style={{ gap: '0.45rem', alignItems: 'center' }}>
                {HERO_PERSONA_IDS.map((pid) => (
                  <Link
                    key={pid}
                    href={`/sprechen?persona=${encodeURIComponent(pid)}`}
                    aria-label={pid}
                    style={{ display: 'inline-block', borderRadius: '4px' }}
                  >
                    <PersonaAvatar personaId={pid} size={38} inverted />
                  </Link>
                ))}
              </div>

              <div className="stack-xs">
                <h3
                  className="font-serif"
                  style={{ fontSize: '1.85rem', fontWeight: 500, lineHeight: 1.15, color: '#FFFFFF' }}
                >
                  {c.gaplashishTitle}
                </h3>
                <p className="small" style={{ color: '#C8C8C0', maxWidth: '52ch' }}>
                  {c.gaplashishDesc}
                </p>
              </div>
            </div>

            <div className="stack-sm">
              <div className="row-wrap" style={{ gap: '0.5rem' }}>
                {c.quickPersonas.map((qp) => (
                  <Link
                    key={qp.id}
                    href={`/sprechen?persona=${encodeURIComponent(qp.id)}`}
                    className="font-mono xs"
                    style={{
                      padding: '0.35rem 0.65rem',
                      borderRadius: '4px',
                      border: '1px solid #3A3A36',
                      backgroundColor: '#1D1D1B',
                      color: '#F4F4F0',
                      textDecoration: 'none',
                    }}
                  >
                    {qp.label} →
                  </Link>
                ))}
              </div>

              <div style={{ paddingTop: '0.25rem' }}>
                <Link
                  href="/sprechen"
                  className="btn btn-primary"
                  style={{ width: '100%', justifyContent: 'space-between' }}
                >
                  <span>{c.gaplashishCta}</span>
                  <span>→</span>
                </Link>
              </div>
            </div>
          </article>

          {/* Right 5 cols: Mock Exam Card */}
          <article
            className="col-5 panel stack-md"
            style={{ justifyContent: 'space-between', borderRadius: '4px' }}
          >
            <div className="stack-xs">
              <span className="kicker kicker-accent">MOCK · GOETHE / TELC FORMATI</span>
              <h3 className="font-serif" style={{ fontSize: '1.5rem', fontWeight: 500 }}>
                {c.mockTitle}
              </h3>
              <p className="small muted">{c.mockSubtitle}</p>
            </div>

            <div className="stack-xs">
              {c.mockItems.map((item, idx) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="row-between"
                  style={{
                    padding: '0.85rem 0.95rem',
                    border: `1px solid ${idx === 0 ? 'var(--ink)' : 'var(--rule)'}`,
                    backgroundColor: idx === 0 ? 'var(--surface-alt)' : 'var(--surface)',
                    borderRadius: '4px',
                    textDecoration: 'none',
                    color: 'var(--ink)',
                    gap: '0.75rem',
                  }}
                >
                  <div className="stack-xs">
                    <span className="small" style={{ fontWeight: 600 }}>
                      {item.title}
                    </span>
                    <span className="font-mono xs muted">{item.meta}</span>
                  </div>
                  <span className="font-mono small" style={{ color: 'var(--accent)', fontWeight: 600 }}>
                    →
                  </span>
                </Link>
              ))}
            </div>
          </article>
        </div>
      </section>

      {/* Recent Attempts + Weak Sub-Skills Focus (Clean, B2B removed) */}
      <section className="grid-12" style={{ gap: '1.5rem' }}>
        <div className="col-7 stack-md">
          <div className="stack-sm">
            <h2 className="section-heading">{c.recentTitle}</h2>
            {recentAttempts.length === 0 ? (
              <div className="panel">
                <p className="small muted">{c.noAttempts}</p>
              </div>
            ) : (
              <div style={{ borderTop: '1px solid var(--rule)' }}>
                {recentAttempts.map((att) => {
                  const targetHref =
                    att.source_type === 'daily_speaking'
                      ? `/sprechen?persona=${encodeURIComponent(att.persona_id || 'max-barista')}`
                      : att.source_type === 'attempt'
                        ? '/practice'
                        : `/results/${att.id}`;
                  return (
                    <div
                      key={att.id}
                      className="row-between"
                      style={{ padding: '0.85rem 0', borderBottom: '1px solid var(--rule)' }}
                    >
                      <div className="stack-xs">
                        <div className="row-wrap" style={{ gap: '0.4rem', alignItems: 'center' }}>
                          <span className="tag font-mono">
                            {att.source_type === 'daily_speaking' ? 'GAPLASHISH' : att.module.toUpperCase()}
                          </span>
                          <span className="font-mono small" style={{ fontWeight: 600 }}>
                            {att.estimated_band} · {att.score_total}/100
                          </span>
                        </div>
                        <span className="xs muted font-mono">
                          {att.created_at.slice(0, 10)} · {att.level}
                        </span>
                      </div>
                      <Link href={targetHref} className="btn btn-outline btn-sm">
                        Ochish →
                      </Link>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="col-5 stack-md">
          <div className="stack-sm">
            <h2 className="section-heading">{c.focusTitle}</h2>
            <div style={{ borderTop: '1px solid var(--rule)' }}>
              {weakSkills.map((item, idx) => (
                <div
                  key={`${item.topic}-${idx}`}
                  className="row-between"
                  style={{ padding: '0.9rem 0', borderBottom: '1px solid var(--rule)' }}
                >
                  <div className="stack-xs">
                    <span lang="de" style={{ fontWeight: 500 }}>
                      0{idx + 1} · {item.topic}
                    </span>
                    {item.note && <span className="small muted">{item.note}</span>}
                  </div>
                  <Link href="/plan" className="btn btn-outline btn-sm">
                    {c.planBtn}
                  </Link>
                </div>
              ))}
            </div>
          </div>

          <div className="panel stack-sm">
            <span className="kicker">PROFIL VA MAXFIYLIK</span>
            <p className="small muted" style={{ margin: 0 }}>
              Imtihon sanasi, maqsadli CEFR daraja, faol qurilmalar va ovoz yozuvlarini boshqarish.
            </p>
            <Link href="/profile" className="btn btn-outline btn-sm" style={{ alignSelf: 'flex-start' }}>
              Profil sozlamalari →
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
