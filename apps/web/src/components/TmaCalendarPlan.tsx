'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useTelegram } from '@/lib/telegram/context';
import { useI18n } from '@/lib/i18n/context';
import type { Locale } from '@/lib/i18n/types';
import type { DashboardData, LearningPlanData, LearningProgressData } from '@/lib/api';

interface PlanCopy {
  months: string[];
  weekdays: string[];
  title: string;
  weekStatus: (done: number, total: number) => string;
  streak: (days: number) => string;
  todayBtn: string;
  legendPlan: string;
  legendDone: string;
  legendExam: string;
  todayKicker: string;
  regenerate: string;
  regenerating: string;
  emptyDay: string;
  minUnit: string;
  start: string;
  open: string;
  otherTasks: (n: number) => string;
  skills: string;
  best: string;
}

const COPY: Record<Locale, PlanCopy> = {
  'uz-Latn': {
    months: ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'],
    weekdays: ['DU', 'SE', 'CH', 'PA', 'JU', 'SH', 'YA'],
    title: 'Reja',
    weekStatus: (done, total) => `Shu hafta ${done} / ${total} mashq bajarildi`,
    streak: (days) => `${days} kunlik seriya`,
    todayBtn: 'Bugun',
    legendPlan: 'Rejada',
    legendDone: 'Bajarildi',
    legendExam: 'Imtihon',
    todayKicker: 'BUGUN',
    regenerate: 'Rejani yangilash',
    regenerating: 'Yangilanmoqda...',
    emptyDay: 'Bu kun uchun mashq belgilanmagan. Pastdagi haftalik mashqlardan boshlang.',
    minUnit: 'daq',
    start: 'Boshlash',
    open: 'Ochish',
    otherTasks: (n) => `HAFTADAGI BOSHQA MASHQLAR (${n})`,
    skills: 'KO‘NIKMALAR',
    best: 'Eng yuqori',
  },
  ru: {
    months: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],
    weekdays: ['ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ', 'ВС'],
    title: 'План',
    weekStatus: (done, total) => `На этой неделе ${done} / ${total} выполнено`,
    streak: (days) => `серия ${days} дн.`,
    todayBtn: 'Сегодня',
    legendPlan: 'В плане',
    legendDone: 'Готово',
    legendExam: 'Экзамен',
    todayKicker: 'СЕГОДНЯ',
    regenerate: 'Обновить план',
    regenerating: 'Обновление...',
    emptyDay: 'На этот день заданий нет. Начните с других задач недели ниже.',
    minUnit: 'мин',
    start: 'Начать',
    open: 'Открыть',
    otherTasks: (n) => `ДРУГИЕ ЗАДАНИЯ НЕДЕЛИ (${n})`,
    skills: 'НАВЫКИ',
    best: 'Рекорд',
  },
  de: {
    months: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
    weekdays: ['MO', 'DI', 'MI', 'DO', 'FR', 'SA', 'SO'],
    title: 'Lernplan',
    weekStatus: (done, total) => `Diese Woche ${done} / ${total} erledigt`,
    streak: (days) => `${days}-Tage-Serie`,
    todayBtn: 'Heute',
    legendPlan: 'Geplant',
    legendDone: 'Erledigt',
    legendExam: 'Prüfung',
    todayKicker: 'HEUTE',
    regenerate: 'Aktualisieren',
    regenerating: 'Wird aktualisiert...',
    emptyDay: 'Für diesen Tag ist nichts geplant. Starte mit den Aufgaben darunter.',
    minUnit: 'Min.',
    start: 'Starten',
    open: 'Öffnen',
    otherTasks: (n) => `WEITERE AUFGABEN DER WOCHE (${n})`,
    skills: 'FÄHIGKEITEN',
    best: 'Bestwert',
  },
};

function jsDayToMonIdx(jsDay: number): number {
  return (jsDay + 6) % 7;
}

function moduleToHref(mod: string): string {
  const m = (mod || '').toLowerCase();
  if (m.includes('sprechen')) return '/sprechen';
  if (m.includes('schreiben')) return '/schreiben';
  if (m.includes('lesen') || m.includes('hoeren') || m.includes('hören')) return '/practice';
  if (m.includes('placement')) return '/placement';
  return '/mock';
}

function moduleLabel(mod: string): string {
  const m = (mod || '').toLowerCase();
  if (m === 'sprechen') return 'Sprechen';
  if (m === 'schreiben') return 'Schreiben';
  if (m === 'lesen') return 'Lesen';
  if (m === 'hoeren' || m === 'hören') return 'Hören';
  return mod;
}

interface TmaCalendarPlanProps {
  plan: LearningPlanData | null;
  progress: LearningProgressData | null;
  dashboard: DashboardData | null;
  loading: boolean;
  regenerating: boolean;
  togglingId: string | null;
  errorMsg: string;
  targetExamDate?: string | null;
  skillSummary: Array<{ skill: string; score: number; band: string; href: string }>;
  onToggleItem: (itemId: string) => void;
  onRegenerate: () => void;
}

export function TmaCalendarPlan({
  plan,
  progress,
  dashboard,
  loading,
  regenerating,
  togglingId,
  errorMsg,
  targetExamDate,
  skillSummary,
  onToggleItem,
  onRegenerate,
}: TmaCalendarPlanProps) {
  const { haptic } = useTelegram();
  const { locale } = useI18n();
  const c = COPY[locale];

  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDate, setSelectedDate] = useState<Date>(today);

  const items = plan?.items || [];
  const completedCount = items.filter((i) => i.completed).length;

  const itemsByWeekday = useMemo(() => {
    const map = new Map<number, typeof items>();
    for (const item of items) {
      const list = map.get(item.day_of_week) || [];
      list.push(item);
      map.set(item.day_of_week, list);
    }
    return map;
  }, [items]);

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const startOffset = jsDayToMonIdx(firstOfMonth.getDay());
    const startDate = new Date(viewYear, viewMonth, 1 - startOffset);
    const cells: Array<{ date: Date; inMonth: boolean }> = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
      cells.push({ date: d, inMonth: d.getMonth() === viewMonth });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const examDateStr = targetExamDate ? targetExamDate.slice(0, 10) : null;

  const isSameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  const toIso = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const weekRange = useMemo(() => {
    const mon = new Date(today);
    mon.setDate(today.getDate() - jsDayToMonIdx(today.getDay()));
    mon.setHours(0, 0, 0, 0);
    const sun = new Date(mon);
    sun.setDate(mon.getDate() + 6);
    sun.setHours(23, 59, 59, 999);
    return { start: mon, end: sun };
  }, [today]);

  const selectedWeekday = jsDayToMonIdx(selectedDate.getDay()) + 1;
  const selectedDayItems = itemsByWeekday.get(selectedWeekday) || [];
  const otherItems = items.filter((i) => i.day_of_week !== selectedWeekday);

  const handlePrevMonth = () => {
    haptic.select();
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    haptic.select();
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    haptic.impact('light');
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
    setSelectedDate(today);
  };

  return (
    <div className="tma-page">
      <header className="tma-ios-header">
        <div>
          <h1 className="tma-ios-title">{c.title}</h1>
          <p className="tma-ios-subtitle">
            {c.weekStatus(completedCount, items.length)}
            {dashboard?.streak_days ? ` · ${c.streak(dashboard.streak_days)}` : ''}
          </p>
        </div>
        <button type="button" className="tma-ios-text-btn" onClick={handleJumpToday}>
          {c.todayBtn}
        </button>
      </header>

      {errorMsg && (
        <div className="tma-ios-alert" role="alert">
          {errorMsg}
        </div>
      )}

      <section className="tma-cal-card" aria-label={c.title}>
        <div className="tma-cal-top">
          <strong className="tma-cal-month">
            {c.months[viewMonth]} <span>{viewYear}</span>
          </strong>
          <div className="tma-cal-nav">
            <button type="button" className="tma-cal-arrow" onClick={handlePrevMonth} aria-label="Prev">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 18l-6-6 6-6" />
              </svg>
            </button>
            <button type="button" className="tma-cal-arrow" onClick={handleNextMonth} aria-label="Next">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 18l6-6-6-6" />
              </svg>
            </button>
          </div>
        </div>

        <div className="tma-cal-weekdays" aria-hidden="true">
          {c.weekdays.map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>

        <div className="tma-cal-grid">
          {calendarCells.map(({ date, inMonth }) => {
            const isToday = isSameDay(date, today);
            const isSelected = isSameDay(date, selectedDate);
            const inCurrentWeek = date >= weekRange.start && date <= weekRange.end;
            const wd = jsDayToMonIdx(date.getDay()) + 1;
            const dayTasks = inCurrentWeek ? itemsByWeekday.get(wd) || [] : [];
            const allDone = dayTasks.length > 0 && dayTasks.every((t) => t.completed);
            const hasPending = dayTasks.some((t) => !t.completed);
            const isExam = examDateStr !== null && toIso(date) === examDateStr;

            return (
              <button
                key={toIso(date)}
                type="button"
                className={[
                  'tma-cal-day',
                  !inMonth ? 'is-muted' : '',
                  isToday ? 'is-today' : '',
                  isSelected && !isToday ? 'is-selected' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => {
                  haptic.select();
                  setSelectedDate(date);
                }}
              >
                <span>{date.getDate()}</span>
                <span className="tma-cal-dots" aria-hidden="true">
                  {isExam && <i className="tma-dot tma-dot-exam" />}
                  {allDone && <i className="tma-dot tma-dot-done" />}
                  {!allDone && hasPending && <i className="tma-dot tma-dot-plan" />}
                </span>
              </button>
            );
          })}
        </div>

        <div className="tma-cal-legend">
          <span><i className="tma-dot tma-dot-plan" /> {c.legendPlan}</span>
          <span><i className="tma-dot tma-dot-done" /> {c.legendDone}</span>
          <span><i className="tma-dot tma-dot-exam" /> {c.legendExam}</span>
        </div>
      </section>

      <section className="tma-ios-section">
        <div className="tma-ios-section-head">
          <span className="tma-ios-kicker">
            {isSameDay(selectedDate, today)
              ? c.todayKicker
              : `${selectedDate.getDate()} ${c.months[selectedDate.getMonth()].toUpperCase()}`}
          </span>
          <button
            type="button"
            className="tma-ios-text-btn"
            disabled={regenerating}
            onClick={() => {
              haptic.impact('light');
              onRegenerate();
            }}
          >
            {regenerating ? c.regenerating : c.regenerate}
          </button>
        </div>

        {loading ? (
          <div className="skeleton" style={{ height: '92px', borderRadius: '16px' }} />
        ) : selectedDayItems.length === 0 ? (
          <div className="tma-ios-group">
            <div className="tma-ios-empty">{c.emptyDay}</div>
          </div>
        ) : (
          <div className="tma-ios-group">
            {selectedDayItems.map((item) => (
              <div key={item.id} className="tma-ios-task-row">
                <button
                  type="button"
                  className={`tma-task-check${item.completed ? ' is-done' : ''}`}
                  disabled={togglingId === item.id}
                  onClick={() => {
                    haptic.notify(item.completed ? 'warning' : 'success');
                    onToggleItem(item.id);
                  }}
                  aria-label="Toggle"
                >
                  {item.completed && (
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  )}
                </button>
                <div className="tma-ios-task-body">
                  <strong className={item.completed ? 'is-done' : ''}>{item.skill_focus}</strong>
                  <span>{moduleLabel(item.recommended_module)} · {item.estimated_minutes} {c.minUnit}</span>
                </div>
                <Link
                  href={moduleToHref(item.recommended_module)}
                  className="tma-ios-pill-cta"
                  onClick={() => haptic.impact('light')}
                >
                  {c.start}
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>

      {otherItems.length > 0 && (
        <section className="tma-ios-section">
          <div className="tma-ios-section-head">
            <span className="tma-ios-kicker">{c.otherTasks(otherItems.length)}</span>
          </div>
          <div className="tma-ios-group">
            {otherItems.map((item) => (
              <div key={item.id} className="tma-ios-task-row">
                <button
                  type="button"
                  className={`tma-task-check${item.completed ? ' is-done' : ''}`}
                  disabled={togglingId === item.id}
                  onClick={() => {
                    haptic.notify(item.completed ? 'warning' : 'success');
                    onToggleItem(item.id);
                  }}
                  aria-label="Toggle"
                >
                  {item.completed && (
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  )}
                </button>
                <div className="tma-ios-task-body">
                  <strong className={item.completed ? 'is-done' : ''}>{item.skill_focus}</strong>
                  <span>
                    {c.weekdays[(item.day_of_week - 1) % 7]} · {moduleLabel(item.recommended_module)} · {item.estimated_minutes} {c.minUnit}
                  </span>
                </div>
                <Link
                  href={moduleToHref(item.recommended_module)}
                  className="tma-ios-pill-cta is-subtle"
                  onClick={() => haptic.impact('light')}
                >
                  {c.open}
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="tma-ios-section">
        <div className="tma-ios-section-head">
          <span className="tma-ios-kicker">{c.skills}</span>
          {progress && progress.personal_best_score > 0 && (
            <span className="tma-ios-meta-badge">{c.best} {Math.round(progress.personal_best_score)}</span>
          )}
        </div>
        <div className="tma-ios-group">
          {skillSummary.map((row) => (
            <Link
              key={row.skill}
              href={row.href}
              className="tma-ios-row"
              onClick={() => haptic.select()}
            >
              <span className="tma-ios-row-label">{row.skill}</span>
              <span className="tma-ios-row-value">
                {row.score > 0 ? `${Math.round(row.score)}/100 · ${row.band}` : c.start}
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M9 18l6-6-6-6" />
                </svg>
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
