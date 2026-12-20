'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n/context';
import { CefrScaleBar } from '@/components/CefrScaleBar';

interface PlanTask {
  id: string;
  day: string;
  skill: string;
  module: string;
  durationMin: number;
  href: string;
  done: boolean;
}

const STORAGE_KEY = 'sprachwerk_weekly_plan_v1';

const INITIAL_TASKS: PlanTask[] = [
  {
    id: 't-1',
    day: 'DUSHANBA',
    skill: 'Perfekt (haben / sein harakat fe’llari)',
    module: 'Sprechen · 10 min',
    durationMin: 10,
    href: '/sprechen',
    done: true,
  },
  {
    id: 't-2',
    day: 'SESHANBA',
    skill: 'Nebensätze mit „weil / obwohl“ (fe’l o‘rni)',
    module: 'Lesen · 15 min',
    durationMin: 15,
    href: '/practice',
    done: true,
  },
  {
    id: 't-3',
    day: 'CHORSHANBA',
    skill: 'Konjunktiv II — taklif va rozilik (Vorschläge)',
    module: 'Sprechen · 12 min',
    durationMin: 12,
    href: '/sprechen',
    done: false,
  },
  {
    id: 't-4',
    day: 'PAYSHANBA',
    skill: 'Persönlicher Brief — uzr va taklif bandlari',
    module: 'Schreiben · 20 min',
    durationMin: 20,
    href: '/schreiben',
    done: false,
  },
  {
    id: 't-5',
    day: 'JUMA',
    skill: 'Hören Teil 1–2 (cheklangan 2× tinglash)',
    module: 'Hören · 15 min',
    durationMin: 15,
    href: '/practice',
    done: false,
  },
];

export default function PlanPage() {
  const { t } = useI18n();
  const [tasks, setTasks] = useState<PlanTask[]>(INITIAL_TASKS);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PlanTask[];
        if (Array.isArray(parsed) && parsed.length > 0) setTasks(parsed);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleTask = (id: string) => {
    setTasks((prev) => {
      const next = prev.map((item) => (item.id === id ? { ...item, done: !item.done } : item));
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const completedCount = tasks.filter((x) => x.done).length;
  const pctDone = Math.round((completedCount / tasks.length) * 100);

  const selfComparison = [
    { skill: 'Sprechen (B1)', baseline: '56 / 100 (A2.2)', current: '74 / 100 (B1.2)', delta: '+18' },
    { skill: 'Schreiben (B1)', baseline: '59 / 100 (A2.2)', current: '71 / 100 (B1.1)', delta: '+12' },
    { skill: 'Lesen (B1)', baseline: '68 / 100 (B1.1)', current: '81 / 100 (B2.1)', delta: '+13' },
    { skill: 'Hören (B1)', baseline: '62 / 100 (B1.1)', current: '73 / 100 (B1.2)', delta: '+11' },
  ];

  return (
    <div className="container stack-lg" style={{ paddingTop: '2.25rem', paddingBottom: '3rem' }}>
      <header className="row-between">
        <div className="stack-xs">
          <span className="kicker kicker-accent">{t.plan.kicker}</span>
          <h1 className="display-title">{t.plan.title}</h1>
        </div>

        <div className="row-wrap">
          <div className="panel" style={{ padding: '0.75rem 1rem' }}>
            <span className="kicker">{t.plan.streakLabel}</span>
            <div className="font-mono" style={{ fontSize: '1.375rem', fontWeight: 600 }}>
              7 {t.plan.streakDays}
            </div>
          </div>
          <div className="panel" style={{ padding: '0.75rem 1rem' }}>
            <span className="kicker">{t.plan.weeklyTarget}</span>
            <div className="font-mono" style={{ fontSize: '1.375rem', fontWeight: 600, color: 'var(--accent)' }}>
              {completedCount}/{tasks.length} ({pctDone}%)
            </div>
          </div>
        </div>
      </header>

      {/* Priority Weak Sub-skills */}
      <section className="panel stack-sm" aria-labelledby="weak-skills-heading">
        <h2 id="weak-skills-heading" className="kicker">
          {t.plan.weakSkillsTitle}
        </h2>
        <div className="grid-12" style={{ gap: '1rem' }}>
          <div className="col-4">
            <CefrScaleBar label="Perfekt (haben / sein)" band="A2.2" score={54} highlight />
          </div>
          <div className="col-4">
            <CefrScaleBar label="Konjunktiv II (Vorschläge)" band="B1.1" score={61} />
          </div>
          <div className="col-4">
            <CefrScaleBar label="Nebensätze (weil / obwohl)" band="B1.1" score={64} />
          </div>
        </div>
      </section>

      {/* Weekly Schedule Table */}
      <section className="stack-sm" aria-labelledby="schedule-heading">
        <h2 id="schedule-heading" className="kicker">
          {t.plan.scheduleTitle}
        </h2>
        <div className="table-wrap surface rule-all">
          <table className="swiss-table">
            <thead>
              <tr>
                <th>Holat</th>
                <th>Kun</th>
                <th>Mavzu / Zaif ko‘nikma</th>
                <th>Modul</th>
                <th>Amal</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((task) => (
                <tr key={task.id}>
                  <td>
                    <button
                      type="button"
                      className={`btn btn-sm font-mono ${task.done ? 'btn-dark' : 'btn-ghost'}`}
                      aria-pressed={task.done}
                      onClick={() => toggleTask(task.id)}
                    >
                      {task.done ? t.plan.done : t.plan.todo}
                    </button>
                  </td>
                  <td className="font-mono xs muted">{task.day}</td>
                  <td style={{ fontWeight: 500, textDecoration: task.done ? 'line-through' : 'none' }}>
                    {task.skill}
                  </td>
                  <td className="font-mono xs">{task.module}</td>
                  <td>
                    <Link href={task.href} className="btn btn-outline btn-sm font-mono">
                      Boshlash →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Self-Comparison Progress Only */}
      <section className="stack-sm" aria-labelledby="self-compare-heading">
        <div className="stack-xs">
          <h2 id="self-compare-heading" className="kicker">
            {t.plan.selfCompareTitle}
          </h2>
          <p className="xs muted">{t.plan.selfCompareNote}</p>
        </div>

        <div className="table-wrap surface rule-all">
          <table className="swiss-table">
            <thead>
              <tr>
                <th>{t.plan.colSkill}</th>
                <th>{t.plan.colBaseline}</th>
                <th>{t.plan.colCurrent}</th>
                <th>{t.plan.colDelta}</th>
              </tr>
            </thead>
            <tbody>
              {selfComparison.map((row) => (
                <tr key={row.skill}>
                  <td style={{ fontWeight: 500 }}>{row.skill}</td>
                  <td className="font-mono small muted">{row.baseline}</td>
                  <td className="font-mono small" style={{ fontWeight: 600 }}>
                    {row.current}
                  </td>
                  <td className="font-mono small" style={{ color: 'var(--accent)', fontWeight: 600 }}>
                    {row.delta}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
