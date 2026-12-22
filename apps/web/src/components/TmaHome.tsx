'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  fetchCurrentWeeklyPlan,
  fetchDashboard,
  toggleWeeklyPlanItem,
  updateMyProfile,
  type DashboardData,
  type LearningPlanData,
  type LearningPlanItem,
} from '@/lib/api';
import { useAuth } from '@/lib/auth/context';
import { useI18n } from '@/lib/i18n/context';
import { TMA_HOME_COPY } from '@/lib/i18n/tmaHomeCopy';
import { useTelegram } from '@/lib/telegram/context';
import { moduleLabel, weekdayOf } from '@/lib/weekPlan';
import { PersonaAvatar } from './PersonaAvatar';
import { TmaTaskRow } from './TmaTaskRow';

const PERSONA_NAMES: Record<string, string> = {
  'max-barista': 'Max',
  'oma-helga': 'Oma Helga',
  'frau-weber': 'Frau Weber',
  'dr-klein': 'Dr. Klein',
  'jana-studentin': 'Jana',
  'lukas-startup': 'Lukas',
  'herr-schneider': 'Herr Schneider',
  'jonas-debate': 'Jonas',
  'anna-baeckerei': 'Anna',
  'tim-nachbar': 'Tim',
};
const DEFAULT_PERSONA = 'max-barista';

function Chevron() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 18l6-6-6-6" />
    </svg>
  );
}

/** Mini App home: the learner's persona greets them and shows this week's plan. */
export function TmaHome() {
  const { user, refreshUser } = useAuth();
  const { locale } = useI18n();
  const { haptic } = useTelegram();
  const c = TMA_HOME_COPY[locale];

  const [plan, setPlan] = useState<LearningPlanData | null>(null);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [planFailed, setPlanFailed] = useState(false);
  const [error, setError] = useState('');
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const today = weekdayOf(new Date());
  const [selectedDay, setSelectedDay] = useState(today);

  const load = useCallback(async () => {
    setLoading(true);
    // The page stays useful when only one of the two requests fails.
    const [planResult, dashResult] = await Promise.allSettled([fetchCurrentWeeklyPlan(), fetchDashboard()]);
    if (planResult.status === 'fulfilled') setPlan(planResult.value);
    if (dashResult.status === 'fulfilled') setDashboard(dashResult.value);
    setPlanFailed(planResult.status === 'rejected');
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const byDay = useMemo(() => {
    const map: Record<number, LearningPlanItem[]> = {};
    for (const item of plan?.items ?? []) (map[item.day_of_week] ??= []).push(item);
    return map;
  }, [plan]);

  const dates = useMemo(() => {
    const now = new Date();
    return c.weekdays.map(
      (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - (weekdayOf(now) - 1) + i)
    );
  }, [c.weekdays]);

  const handleToggle = async (itemId: string) => {
    setTogglingId(itemId);
    setError('');
    try {
      const updated = await toggleWeeklyPlanItem(itemId);
      setPlan((prev) =>
        prev ? { ...prev, items: prev.items.map((i) => (i.id === itemId ? updated : i)) } : prev
      );
    } catch {
      setError(c.saveError);
    } finally {
      setTogglingId(null);
    }
  };

  const savedExamDate = (dashboard?.target_exam_date || user?.target_exam_date || '').slice(0, 10);
  // Typing a year by keyboard goes through dates like 0002-03-14; keep those as a draft only.
  const [examDraft, setExamDraft] = useState<string | null>(null);

  const handleExamDate = async (value: string) => {
    setExamDraft(value);
    const now = new Date();
    const todayIso = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
      .map((n) => String(n).padStart(2, '0'))
      .join('-');
    if (value < todayIso) return;
    setError('');
    try {
      await updateMyProfile({ target_exam_date: value });
      setDashboard((prev) => (prev ? { ...prev, target_exam_date: value } : prev));
      await refreshUser();
    } catch {
      setError(c.saveError);
    }
  };

  const personaId = dashboard?.daily_speaking_today?.last_persona_id || DEFAULT_PERSONA;
  const personaName = PERSONA_NAMES[personaId] ?? PERSONA_NAMES[DEFAULT_PERSONA];
  const firstName = (user?.full_name || '').trim().split(/\s+/)[0];

  const todayItems = byDay[today] ?? [];
  const todayPending = todayItems.filter((i) => !i.completed).length;
  const message = todayPending > 0 ? c.pending(todayPending) : todayItems.length > 0 ? c.allDone : c.nothing;

  const items = plan?.items ?? [];
  const doneCount = items.filter((i) => i.completed).length;
  const dayItems = byDay[selectedDay] ?? [];

  return (
    <div className="tma-page">
      <section className="tma-greeting">
        <PersonaAvatar avatarKey={personaId} size={60} animated />
        <div className="tma-greeting-bubble">
          <span className="tma-ios-kicker">{personaName}</span>
          <h1 className="tma-greeting-title">
            <span lang="de">Hallo{firstName ? `, ${firstName}` : ''}!</span>
          </h1>
          {loading ? (
            <div className="skeleton" style={{ height: '20px', width: '85%' }} />
          ) : (
            !planFailed && <p>{message}</p>
          )}
        </div>
      </section>

      {error && (
        <div className="tma-ios-alert" role="alert">
          {error}
        </div>
      )}

      <section className="tma-ios-section" aria-labelledby="tma-week-heading">
        <div className="tma-ios-section-head">
          <h2 id="tma-week-heading" className="tma-ios-kicker">
            {c.week}
          </h2>
          <Link href="/plan" className="tma-ios-text-btn tma-link-btn" onClick={() => haptic.select()}>
            {c.calendar}
          </Link>
        </div>

        <div className="tma-week" role="group" aria-labelledby="tma-week-heading">
          {dates.map((date, i) => {
            const day = i + 1;
            const list = byDay[day] ?? [];
            const allDone = list.length > 0 && list.every((t) => t.completed);
            const status = allDone ? c.done : list.length > 0 ? c.planned : c.free;
            return (
              <button
                key={day}
                type="button"
                className={`tma-week-day${day === today ? ' is-today' : ''}`}
                aria-pressed={selectedDay === day}
                aria-current={day === today ? 'date' : undefined}
                aria-label={`${c.dayNames[i]}, ${date.getDate()}: ${status}`}
                onClick={() => {
                  haptic.select();
                  setSelectedDay(day);
                }}
              >
                <span>{c.weekdays[i]}</span>
                <strong>{date.getDate()}</strong>
                <i
                  aria-hidden="true"
                  className={`tma-dot${allDone ? ' tma-dot-done' : list.length > 0 ? ' tma-dot-plan' : ''}`}
                />
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="skeleton" style={{ height: '72px', borderRadius: '16px' }} />
        ) : planFailed ? (
          <div className="tma-ios-group tma-empty-day" role="alert">
            <p>{c.loadError}</p>
            <button type="button" className="tma-onboarding-secondary-btn" onClick={() => void load()}>
              {c.retry}
            </button>
          </div>
        ) : (
          <div className="tma-ios-group" aria-live="polite">
            {dayItems.map((item) => (
              <TmaTaskRow
                key={item.id}
                item={item}
                meta={`${moduleLabel(item.recommended_module)} · ${item.estimated_minutes} ${c.min}`}
                action={c.start}
                toggleLabel={c.toggle}
                subtle={item.completed}
                busy={togglingId === item.id}
                onToggle={(id) => void handleToggle(id)}
              />
            ))}
            {dayItems.length === 0 && (
              <div className="tma-empty-day">
                <strong>{c.emptyTitle}</strong>
                <p>{c.emptyLead}</p>
                <Link
                  href={`/sprechen?persona=${encodeURIComponent(personaId)}`}
                  className="tma-onboarding-secondary-btn tma-link-btn"
                  onClick={() => haptic.impact('light')}
                >
                  {c.emptyCta}
                </Link>
              </div>
            )}
          </div>
        )}
      </section>

      <dl className="tma-stats">
        <div>
          <dt>{c.weekDone}</dt>
          <dd>
            {plan ? `${doneCount}/${items.length}` : '—'}
          </dd>
        </div>
        <div>
          <dt>{c.streak}</dt>
          <dd>{dashboard ? c.days(dashboard.streak_days) : '—'}</dd>
        </div>
        <div>
          <dt>{c.level}</dt>
          <dd>{dashboard?.target_cefr_level || user?.target_cefr_level || 'B1'}</dd>
        </div>
      </dl>

      <section className="tma-ios-section">
        <div className="tma-ios-section-head">
          <h2 className="tma-ios-kicker">{c.more}</h2>
        </div>
        <div className="tma-ios-group">
          <label className="tma-ios-row">
            <span className="tma-ios-row-label">{c.exam}</span>
            <input
              type="date"
              className="tma-date-input"
              value={examDraft ?? savedExamDate}
              max="2100-12-31"
              onChange={(e) => void handleExamDate(e.target.value)}
              onBlur={() => setExamDraft(null)}
            />
          </label>
          <Link href="/placement" className="tma-ios-row" onClick={() => haptic.select()}>
            <span className="tma-ios-row-label">{c.placement}</span>
            <span className="tma-ios-row-value">
              <Chevron />
            </span>
          </Link>
          <Link href="/vocabulary" className="tma-ios-row" onClick={() => haptic.select()}>
            <span className="tma-ios-row-label">{c.words}</span>
            <span className="tma-ios-row-value">
              <Chevron />
            </span>
          </Link>
        </div>
      </section>
    </div>
  );
}
