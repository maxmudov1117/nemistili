'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth/context';
import { useI18n } from '@/lib/i18n/context';
import { topicName } from '@/lib/i18n/topicCopy';
import { CefrScaleBar } from '@/components/CefrScaleBar';
import { PersonaAvatar } from '@/components/PersonaAvatar';
import { fetchDashboard, updateMyProfile, type DashboardData, type DashboardWeakSkill } from '@/lib/api';

const HERO_PERSONA_IDS = [
  'anna-baeckerei',
  'tim-nachbar',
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
    gaplashishBadge: '10 XIL NEMIS XARAKTERI · A1–B2',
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
        meta: 'A1–B2 · Qat’iy taymer',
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
    gaplashishBadge: '10 НЕМЕЦКИХ ХАРАКТЕРОВ · A1–B2',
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
        meta: 'A1–B2 · Строгий таймер',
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
    gaplashishBadge: '10 DEUTSCHE CHARAKTERE · A1–B2',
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
        meta: 'A1–B2 · Strenger Timer',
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

const DEFAULT_WEAK_SKILLS: DashboardWeakSkill[] = [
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

  const isPaidPlan = activePlanCode !== 'free' && activePlanCode !== 'freemium';
  const weeklyPct = Math.min(100, Math.round((weeklyCompleted / Math.max(1, weeklyTarget)) * 100));
  const mockAccentColors = ['#D9381E', '#141413', '#0F5132', '#B45309'];

  return (
    <div className="container stack-lg" style={{ paddingTop: '2rem', paddingBottom: '3.5rem' }}>
      {/* 1. Greeting & Streak Pills Row */}
      <section className="row-between" style={{ gap: '1rem', alignItems: 'center' }}>
        <div className="stack-xs">
          <h1 className="display-title" style={{ margin: 0 }}>
            {locale === 'ru' ? 'Привет' : locale === 'de' ? 'Hallo' : 'Salom'}, {displayName}!
          </h1>
          <div className="row-wrap" style={{ gap: '0.5rem', alignItems: 'center', paddingTop: '0.2rem' }}>
            <span
              className="tag font-mono"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: '#FDE68A',
                color: '#B45309',
              }}
            >
              {streakDays} {c.daysUnit} {c.streakLabel.toLowerCase()}
            </span>
            <span className="tag font-mono">
              {c.gaplashishTodayPrefix}: {dailyToday.sessions_today} {c.gaplashishSessionsUnit} · +{dailyToday.xp_today} XP
            </span>
            <span className="tag tag-accent font-mono">
              {c.targetLabel}: {targetLevel}
            </span>
          </div>
        </div>

        <div className="row-wrap" style={{ gap: '0.6rem', alignItems: 'center' }}>
          {!isPaidPlan ? (
            <Link
              href="/pricing"
              className="sw-vip-pill"
              style={{
                padding: '0.65rem 1.25rem',
                fontSize: '0.88rem',
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
              }}
            >
              <span>VIP / Premium</span>
              <span>→</span>
            </Link>
          ) : (
            <span
              className="tag tag-dark font-mono"
              style={{ padding: '0.45rem 0.9rem', fontSize: '0.78rem' }}
            >
              TARIF: {activePlanName.toUpperCase()}
            </span>
          )}
        </div>
      </section>

      {/* 2. "Davom ettirish" Full-Width Bauhaus Carbon Banner */}
      <section className="sw-bento-continue">
        <div className="row-wrap" style={{ gap: '1.1rem', alignItems: 'center', flex: '1 1 320px' }}>
          <div
            style={{
              width: '68px',
              height: '68px',
              borderRadius: '14px',
              backgroundColor: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(255, 255, 255, 0.18)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <PersonaAvatar
              avatarKey={dailyToday.last_persona_id || 'max-barista'}
              size={52}
              inverted
              animated
            />
          </div>
          <div className="stack-xs" style={{ flex: '1 1 220px', minWidth: 0 }}>
            <span
              className="font-mono"
              style={{
                fontSize: '0.7rem',
                fontWeight: 700,
                letterSpacing: '0.09em',
                color: '#F5B7AB',
                textTransform: 'uppercase',
              }}
            >
              ▶ {locale === 'ru' ? 'ПРОДОЛЖИТЬ' : locale === 'de' ? 'WEITERMACHEN' : 'DAVOM ETTIRISH'}
            </span>
            <h2
              className="font-serif"
              style={{ fontSize: '1.45rem', fontWeight: 800, color: '#FFFFFF', lineHeight: 1.18 }}
            >
              {locale === 'ru'
                ? 'Продолжить сегодняшнюю практику'
                : locale === 'de'
                  ? 'Heutiges Training fortsetzen'
                  : 'Bugungi nemis mashqini davom ettirish'}
            </h2>
            <div className="row-wrap" style={{ gap: '0.75rem', alignItems: 'center' }}>
              <div
                style={{
                  width: '150px',
                  height: '7px',
                  borderRadius: '999px',
                  backgroundColor: 'rgba(255, 255, 255, 0.2)',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    width: `${weeklyPct}%`,
                    height: '100%',
                    borderRadius: '999px',
                    backgroundColor: '#EF4F34',
                  }}
                />
              </div>
              <span className="font-mono xs" style={{ color: '#E7E5E4', fontWeight: 600 }}>
                {c.weeklyLabel}: {weeklyCompleted}/{weeklyTarget}
              </span>
              {effectiveExamDate && daysRemaining != null && (
                <span
                  className="font-mono xs"
                  style={{
                    padding: '0.18rem 0.6rem',
                    borderRadius: '6px',
                    backgroundColor: 'rgba(255, 255, 255, 0.12)',
                    color: '#FFFFFF',
                  }}
                >
                  {daysRemaining > 0
                    ? `${c.examKicker}: ${daysRemaining} ${c.daysUnit}`
                    : daysRemaining === 0
                      ? 'Imtihon bugun!'
                      : effectiveExamDate.slice(0, 10)}
                </span>
              )}
            </div>
          </div>
        </div>

        <Link
          href="/sprechen"
          style={{
            padding: '0.85rem 1.45rem',
            borderRadius: '10px',
            backgroundColor: '#D9381E',
            color: '#FFFFFF',
            fontWeight: 800,
            fontSize: '0.92rem',
            textDecoration: 'none',
            boxShadow: '0 8px 20px rgba(217, 56, 30, 0.28)',
            whiteSpace: 'nowrap',
          }}
        >
          {c.gaplashishCta} →
        </Link>
      </section>

      {/* 3. Primary 3-Column Bento Grid: Diagnostika + Gaplashish + Mock */}
      <section className="stack-sm">
        <div className="row-between">
          <h2 className="section-heading">{c.hubKicker}</h2>
          <Link
            href="/plan"
            className="small"
            style={{ color: 'var(--accent)', textDecoration: 'none', fontWeight: 700 }}
          >
            {c.planBtn} →
          </Link>
        </div>

        <div className="sw-bento-grid-3">
          {/* Card 1: Diagnostika (Warm Paper Hairline Grid) */}
          <article className="sw-bento-amber sw-notebook-grid">
            <div className="stack-sm">
              <div className="row-between">
                <span
                  style={{
                    width: '42px',
                    height: '42px',
                    borderRadius: '10px',
                    backgroundColor: '#141413',
                    color: '#FFFFFF',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 800,
                    fontSize: '0.88rem',
                    fontFamily: 'var(--font-mono)',
                  }}
                >
                  A1+
                </span>
                <span className="font-mono xs" style={{ color: '#B45309', fontWeight: 700 }}>
                  15–20 daq
                </span>
              </div>

              <div className="stack-xs">
                <h3 className="font-serif" style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--ink)' }}>
                  {locale === 'ru' ? 'Диагностика' : locale === 'de' ? 'Einstufung' : 'Diagnostika'}
                </h3>
                <p className="xs muted" style={{ fontWeight: 600 }}>
                  CEFR Daraja Testi · A1–C1 · 5 ko‘nikma
                </p>
              </div>

              <div
                className="stack-xs"
                style={{
                  padding: '0.85rem',
                  borderRadius: '12px',
                  backgroundColor: 'var(--surface)',
                  border: '1px solid var(--rule)',
                }}
              >
                {loadingDash ? (
                  <div className="skeleton" style={{ height: '64px', width: '100%' }} />
                ) : (
                  <>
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

            <Link
              href="/placement"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem',
                padding: '0.85rem 1rem',
                borderRadius: '10px',
                backgroundColor: '#141413',
                color: '#FFFFFF',
                fontWeight: 800,
                fontSize: '0.92rem',
                textDecoration: 'none',
              }}
            >
              <span>{locale === 'ru' ? 'Пройти тест' : locale === 'de' ? 'Test starten' : 'Diagnostik test'}</span>
              <span>→</span>
            </Link>
          </article>

          {/* Card 2: Gaplashish Hero (Deep Carbon + Vermilion Contrast) */}
          <article className="sw-bento-gaplashish">
            <div className="stack-sm">
              <div className="row-wrap" style={{ gap: '0.55rem', alignItems: 'center' }}>
                <PersonaAvatar avatarKey="max-barista" size={56} inverted animated />
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  {HERO_PERSONA_IDS.slice(1, 4).map((pid, idx) => (
                    <span
                      key={pid}
                      style={{
                        marginLeft: idx === 0 ? 0 : '-10px',
                        border: '2px solid #292524',
                        borderRadius: '999px',
                        overflow: 'hidden',
                        display: 'inline-flex',
                        backgroundColor: '#141413',
                      }}
                    >
                      <PersonaAvatar avatarKey={pid} size={34} inverted />
                    </span>
                  ))}
                  <span
                    className="font-mono xs"
                    style={{
                      marginLeft: '-8px',
                      width: '34px',
                      height: '34px',
                      borderRadius: '999px',
                      backgroundColor: '#292524',
                      border: '2px solid #D9381E',
                      color: '#FFFFFF',
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    +4
                  </span>
                </div>
              </div>

              <div className="stack-xs">
                <h3 className="font-serif" style={{ fontSize: '1.6rem', fontWeight: 800, color: '#FFFFFF' }}>
                  {c.gaplashishTitle}
                </h3>
                <span className="font-mono xs" style={{ color: '#F5B7AB', fontWeight: 700 }}>
                  {c.gaplashishBadge}
                </span>
                <p className="small" style={{ color: '#D6D3D1', lineHeight: 1.5 }}>
                  {c.gaplashishDesc}
                </p>
              </div>
            </div>

            <div className="stack-xs">
              <div className="row-wrap" style={{ gap: '0.4rem' }}>
                {c.quickPersonas.map((qp) => (
                  <Link
                    key={qp.id}
                    href={`/sprechen?persona=${encodeURIComponent(qp.id)}`}
                    className="font-mono xs"
                    style={{
                      padding: '0.3rem 0.65rem',
                      borderRadius: '6px',
                      border: '1px solid rgba(255, 255, 255, 0.2)',
                      backgroundColor: 'rgba(255, 255, 255, 0.08)',
                      color: '#FFFFFF',
                      textDecoration: 'none',
                    }}
                  >
                    {qp.label}
                  </Link>
                ))}
              </div>

              <Link
                href="/sprechen"
                style={{
                  marginTop: '0.35rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.5rem',
                  padding: '0.9rem 1rem',
                  borderRadius: '10px',
                  backgroundColor: '#D9381E',
                  color: '#FFFFFF',
                  fontWeight: 800,
                  fontSize: '0.94rem',
                  textDecoration: 'none',
                  boxShadow: '0 8px 20px rgba(217, 56, 30, 0.28)',
                }}
              >
                <span>{c.gaplashishCta}</span>
                <span>→</span>
              </Link>
            </div>
          </article>

          {/* Card 3: Mock Exam Card (Bauhaus Numbered Editorial Rows) */}
          <article id="mock" className="sw-bento-card">
            <div className="stack-xs">
              <div className="row-between" style={{ alignItems: 'center' }}>
                <span className="kicker kicker-accent">MOCK · GOETHE / TELC</span>
                <Link
                  href="/mock"
                  className="xs font-mono"
                  style={{ color: 'var(--ink-muted)', fontWeight: 700, textDecoration: 'none' }}
                >
                  {locale === 'ru' ? 'Все' : locale === 'de' ? 'Alle' : 'Barchasi'} →
                </Link>
              </div>
              <h3 className="font-serif" style={{ fontSize: '1.5rem', fontWeight: 800 }}>
                {c.mockTitle}
              </h3>
              <p className="xs muted">{c.mockSubtitle}</p>
            </div>

            <div className="stack-xs">
              {c.mockItems.map((item, idx) => (
                <Link key={item.href} href={item.href} className="sw-mock-row">
                  <div className="row-wrap" style={{ gap: '0.65rem', alignItems: 'center', minWidth: 0 }}>
                    <span
                      className="sw-mock-index"
                      style={{ backgroundColor: mockAccentColors[idx % mockAccentColors.length] }}
                    >
                      0{idx + 1}
                    </span>
                    <div className="stack-xs" style={{ gap: '0.08rem' }}>
                      <span className="small" style={{ fontWeight: 700, color: 'var(--ink)' }}>
                        {item.title}
                      </span>
                      <span className="font-mono xs muted">{item.meta}</span>
                    </div>
                  </div>
                  <span className="font-mono small muted" aria-hidden="true">
                    →
                  </span>
                </Link>
              ))}
            </div>
          </article>
        </div>
      </section>

      {/* 4. Analytics Row: Natijalarim + Weak Skills & Exam Date Editor */}
      <section id="natijalar" className="grid-12" style={{ gap: '1.25rem' }}>
        <div className="col-7 panel stack-sm">
          <div className="row-between">
            <h2 className="section-heading">{c.recentTitle}</h2>
            <Link href={latestAttemptHref} className="xs" style={{ color: 'var(--accent)', fontWeight: 700, textDecoration: 'none' }}>
              {c.lastResultBtn} →
            </Link>
          </div>
          {recentAttempts.length === 0 ? (
            <div
              className="stack-sm"
              style={{
                padding: '1.5rem',
                borderRadius: '16px',
                backgroundColor: 'var(--surface-alt)',
                border: '1px dashed var(--rule)',
                alignItems: 'flex-start',
              }}
            >
              <p className="small muted">{c.noAttempts}</p>
              <Link href="/sprechen?mode=exam" className="btn btn-primary btn-sm">
                Birinchi Mock →
              </Link>
            </div>
          ) : (
            <div className="stack-xs">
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
                    style={{
                      padding: '0.85rem 1rem',
                      borderRadius: '14px',
                      backgroundColor: 'var(--surface-alt)',
                      border: '1px solid var(--rule)',
                    }}
                  >
                    <div className="stack-xs">
                      <div className="row-wrap" style={{ gap: '0.4rem', alignItems: 'center' }}>
                        <span className="tag tag-accent font-mono">
                          {att.source_type === 'daily_speaking' ? 'GAPLASHISH' : att.module.toUpperCase()}
                        </span>
                        <span className="font-mono small" style={{ fontWeight: 700 }}>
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

        <div className="col-5 stack-md">
          <div className="panel stack-sm">
            <div className="row-between" style={{ alignItems: 'center' }}>
              <h2 className="section-heading">{c.focusTitle}</h2>
              <Link
                href="/vocabulary"
                className="xs font-mono"
                style={{ color: 'var(--accent)', fontWeight: 700, textDecoration: 'none' }}
              >
                Lug‘at &amp; Xatolarim →
              </Link>
            </div>
            <div className="stack-xs">
              {weakSkills.map((item, idx) => (
                <div
                  key={`${item.topic}-${idx}`}
                  className="row-between"
                  style={{
                    padding: '0.8rem 0.9rem',
                    borderRadius: '14px',
                    backgroundColor: 'var(--surface-alt)',
                    border: '1px solid var(--rule)',
                    gap: '0.5rem',
                  }}
                >
                  <div className="stack-xs">
                    <span lang="de" className="small" style={{ fontWeight: 700 }}>
                      0{idx + 1} · {topicName(item.topic_code, locale, item.topic)}
                    </span>
                    {item.note && <span className="xs muted">{item.note}</span>}
                  </div>
                  <Link href="/plan" className="btn btn-outline btn-sm">
                    →
                  </Link>
                </div>
              ))}
            </div>
          </div>

          <div className="panel stack-sm">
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
              <div className="row-between" style={{ alignItems: 'center' }}>
                <div className="stack-xs">
                  <span style={{ fontWeight: 700, fontSize: '1rem' }}>
                    {daysRemaining != null && daysRemaining > 0
                      ? `Imtihongacha ${daysRemaining} kun`
                      : daysRemaining === 0
                        ? 'Imtihon bugun!'
                        : 'Imtihon sanasi o‘tgan'}
                  </span>
                  <span className="font-mono xs muted">{effectiveExamDate.slice(0, 10)}</span>
                </div>
                <Link href="/profile" className="btn btn-outline btn-sm">
                  Profil →
                </Link>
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
                  <button type="submit" className="btn btn-primary btn-sm" disabled={savingDate}>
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
                  <span className="xs" style={{ color: 'var(--rose)' }} role="alert">
                    {dateError}
                  </span>
                )}
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
