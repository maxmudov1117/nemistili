'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n/context';
import { useTelegram } from '@/lib/telegram/context';
import { CefrScaleBar } from '@/components/CefrScaleBar';
import { TmaCalendarPlan } from '@/components/TmaCalendarPlan';
import {
  fetchCurrentWeeklyPlan,
  fetchDashboard,
  fetchLearningProgress,
  regenerateWeeklyPlan,
  toggleWeeklyPlanItem,
  type DashboardData,
  type LearningPlanData,
  type LearningProgressData,
} from '@/lib/api';

const DAY_LABELS: Record<number, string> = {
  1: 'DUSHANBA',
  2: 'SESHANBA',
  3: 'CHORSHANBA',
  4: 'PAYSHANBA',
  5: 'JUMA',
  6: 'SHANBA',
  7: 'YAKSHANBA',
};

function moduleToHref(mod: string): string {
  const m = (mod || '').toLowerCase();
  if (m.includes('sprechen')) return '/sprechen';
  if (m.includes('schreiben')) return '/schreiben';
  if (m.includes('lesen') || m.includes('hoeren') || m.includes('hören')) return '/practice';
  if (m.includes('placement')) return '/placement';
  return '/mock';
}

function moduleDisplayLabel(mod: string): string {
  const m = (mod || '').toLowerCase();
  if (m === 'sprechen') return 'Sprechen';
  if (m === 'schreiben') return 'Schreiben';
  if (m === 'lesen') return 'Lesen';
  if (m === 'hoeren' || m === 'hören') return 'Hören';
  return mod;
}

function scoreToBand(score: number): string {
  if (score >= 80) return 'B2';
  if (score >= 60) return 'B1';
  if (score >= 40) return 'A2';
  return 'A1';
}

export default function PlanPage() {
  const { t } = useI18n();
  const { isMiniApp } = useTelegram();
  const [plan, setPlan] = useState<LearningPlanData | null>(null);
  const [progress, setProgress] = useState<LearningProgressData | null>(null);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [planData, progressData, dashData] = await Promise.all([
        fetchCurrentWeeklyPlan(),
        fetchLearningProgress(),
        fetchDashboard().catch(() => null),
      ]);
      setPlan(planData);
      setProgress(progressData);
      if (dashData) setDashboard(dashData);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Haftalik reja ma’lumotlarini yuklab bo‘lmadi.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleToggleItem = async (itemId: string) => {
    setTogglingId(itemId);
    setErrorMsg('');
    try {
      const updated = await toggleWeeklyPlanItem(itemId);
      setPlan((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((item) => (item.id === updated.id ? updated : item)),
            }
          : prev
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Holatni saqlab bo‘lmadi.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleRegenerate = async () => {
    setRegenerating(true);
    setErrorMsg('');
    try {
      const nextPlan = await regenerateWeeklyPlan();
      setPlan(nextPlan);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Rejani yangilab bo‘lmadi.');
    } finally {
      setRegenerating(false);
    }
  };

  const items = plan?.items ?? [];
  const completedCount = items.filter((x) => x.completed).length;
  const pctDone = items.length > 0 ? Math.round((completedCount / items.length) * 100) : 0;
  const weakSkills = progress?.weak_skills ?? [];

  const latestByModule = (mod: string) =>
    (dashboard?.recent_attempts ?? []).find(
      (a) => (a.module || '').toLowerCase() === mod
    );

  const lesenAttempt = latestByModule('lesen');
  const hoerenAttempt = latestByModule('hoeren');

  const skillSummary = [
    {
      skill: 'Sprechen',
      score: Number(dashboard?.sprechen_score ?? 0),
      band: dashboard?.sprechen_band || scoreToBand(Number(dashboard?.sprechen_score ?? 0)),
      href: '/sprechen',
    },
    {
      skill: 'Schreiben',
      score: Number(dashboard?.schreiben_score ?? 0),
      band: dashboard?.schreiben_band || scoreToBand(Number(dashboard?.schreiben_score ?? 0)),
      href: '/schreiben',
    },
    {
      skill: 'Lesen',
      score: Number(lesenAttempt?.score_total ?? 0),
      band: lesenAttempt?.estimated_band || scoreToBand(Number(lesenAttempt?.score_total ?? 0)),
      href: '/practice',
    },
    {
      skill: 'Hören',
      score: Number(hoerenAttempt?.score_total ?? 0),
      band: hoerenAttempt?.estimated_band || scoreToBand(Number(hoerenAttempt?.score_total ?? 0)),
      href: '/practice',
    },
  ];

  if (isMiniApp) {
    return (
      <TmaCalendarPlan
        plan={plan}
        progress={progress}
        dashboard={dashboard}
        loading={loading}
        regenerating={regenerating}
        togglingId={togglingId}
        errorMsg={errorMsg}
        targetExamDate={dashboard?.target_exam_date}
        skillSummary={skillSummary}
        onToggleItem={(id) => void handleToggleItem(id)}
        onRegenerate={() => void handleRegenerate()}
      />
    );
  }

  return (
    <div className="container stack-lg" style={{ paddingTop: '2.25rem', paddingBottom: '3.5rem' }}>
      <header className="row-between row-wrap" style={{ gap: '1rem', alignItems: 'flex-start' }}>
        <div className="stack-xs">
          <span className="kicker kicker-accent">{t.plan.kicker}</span>
          <h1 className="display-title" style={{ margin: 0 }}>
            {t.plan.title}
          </h1>
          <p className="small muted" style={{ margin: 0 }}>
            {plan
              ? `Hafta boshlanishi: ${plan.week_start_date} · Maqsadli daraja: ${plan.target_cefr}`
              : 'Real zaif ko‘nikmalaringiz asosida avtomatik shakllantirilgan reja.'}
          </p>
        </div>

        <div className="row-wrap" style={{ gap: '0.75rem', alignItems: 'stretch' }}>
          <div className="panel" style={{ padding: '0.75rem 1rem' }}>
            <span className="kicker">{t.plan.streakLabel}</span>
            <div className="font-mono" style={{ fontSize: '1.35rem', fontWeight: 700 }}>
              {progress?.current_streak_days ?? 0} {t.plan.streakDays}
            </div>
            <span className="xs muted font-mono">
              Eng uzun: {progress?.longest_streak_days ?? 0} {t.plan.streakDays}
            </span>
          </div>
          <div className="panel" style={{ padding: '0.75rem 1rem' }}>
            <span className="kicker">{t.plan.weeklyTarget}</span>
            <div
              className="font-mono"
              style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--accent)' }}
            >
              {completedCount}/{items.length} ({pctDone}%)
            </div>
            <span className="xs muted font-mono">
              Sessiyalar: {progress?.total_sessions_completed ?? 0}
            </span>
          </div>
        </div>
      </header>

      <div className="row-wrap" style={{ gap: '0.6rem' }}>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          style={{ minHeight: '42px' }}
          disabled={regenerating || loading}
          onClick={() => void handleRegenerate()}
        >
          {regenerating ? 'Yangilanmoqda...' : 'Rejani yangilash'}
        </button>
        <Link href="/vocabulary" className="btn btn-outline btn-sm" style={{ minHeight: '42px' }}>
          Lug‘at &amp; Xatolarim →
        </Link>
        <Link href="/placement" className="btn btn-outline btn-sm" style={{ minHeight: '42px' }}>
          Daraja testi
        </Link>
      </div>

      {errorMsg && (
        <div className="banner-reconnect" role="alert">
          <span className="small">{errorMsg}</span>
        </div>
      )}

      {/* Priority Weak Sub-skills (Real from DB) */}
      <section className="panel stack-sm" aria-labelledby="weak-skills-heading">
        <h2 id="weak-skills-heading" className="kicker">
          {t.plan.weakSkillsTitle}
        </h2>
        {loading ? (
          <div className="skeleton" style={{ height: '72px', width: '100%' }} />
        ) : weakSkills.length === 0 ? (
          <div className="row-between row-wrap" style={{ gap: '1rem', alignItems: 'center' }}>
            <p className="small muted" style={{ margin: 0 }}>
              Hozircha real mashq ma’lumotlari yetarli emas. Daraja testi yoki Gaplashish mashqini boshlagach, zaif ko‘nikmalaringiz avtomatik shu yerda chiqadi.
            </p>
            <div className="row-wrap" style={{ gap: '0.5rem' }}>
              <Link href="/placement" className="btn btn-outline btn-sm">
                Daraja testini topshirish
              </Link>
              <Link href="/sprechen" className="btn btn-primary btn-sm">
                Gaplashishni boshlash
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid-12" style={{ gap: '1rem' }}>
            {weakSkills.slice(0, 6).map((s, idx) => (
              <div key={s.id} className="col-4">
                <CefrScaleBar
                  label={s.skill_key}
                  band={scoreToBand(s.mastery_score)}
                  score={Math.round(s.mastery_score)}
                  highlight={idx === 0}
                />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Weekly Schedule Table (DB-persisted, auto-generated) */}
      <section className="stack-sm" aria-labelledby="schedule-heading">
        <h2 id="schedule-heading" className="kicker">
          {t.plan.scheduleTitle}
        </h2>
        {loading ? (
          <div className="skeleton" style={{ height: '220px', width: '100%' }} />
        ) : items.length === 0 ? (
          <div className="panel">
            <p className="small muted" style={{ margin: 0 }}>
              Bu hafta uchun reja topilmadi. «Rejani yangilash» tugmasini bosing.
            </p>
          </div>
        ) : (
          <div className="table-wrap table-wrap-cards surface rule-all">
            <table className="swiss-table swiss-table-cards">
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
                {items.map((item) => (
                  <tr key={item.id}>
                    <td data-label="Holat">
                      <button
                        type="button"
                        className={`btn btn-sm font-mono ${item.completed ? 'btn-dark' : 'btn-outline'}`}
                        aria-pressed={item.completed}
                        disabled={togglingId === item.id}
                        onClick={() => void handleToggleItem(item.id)}
                      >
                        {togglingId === item.id
                          ? '...'
                          : item.completed
                            ? t.plan.done
                            : t.plan.todo}
                      </button>
                    </td>
                    <td data-label="Kun" className="font-mono xs muted">
                      {DAY_LABELS[item.day_of_week] || `${item.day_of_week}-KUN`}
                    </td>
                    <td data-label="Mavzu / Zaif ko‘nikma" className="td-stack">
                      <div className="stack-xs" style={{ gap: '0.15rem' }}>
                        <span
                          style={{
                            fontWeight: 600,
                            textDecoration: item.completed ? 'line-through' : 'none',
                          }}
                        >
                          {item.skill_focus}
                        </span>
                        <span className="xs muted">{item.description_uz}</span>
                      </div>
                    </td>
                    <td data-label="Modul" className="font-mono xs">
                      {moduleDisplayLabel(item.recommended_module)} · {item.estimated_minutes} min
                    </td>
                    <td data-label="Amal" className="td-stack">
                      <Link href={moduleToHref(item.recommended_module)} className="btn btn-outline btn-sm">
                        Boshlash →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Real Skill Summary (replaces fake 56 -> 74 demo table) */}
      <section className="stack-sm" aria-labelledby="real-progress-heading">
        <div className="row-between row-wrap" style={{ gap: '0.5rem' }}>
          <h2 id="real-progress-heading" className="kicker">
            REAL KO‘NIKMA NATIJALARI
          </h2>
          {progress && progress.personal_best_score > 0 && (
            <span className="tag font-mono">
              Eng yuqori ball: {Math.round(progress.personal_best_score)}/100
            </span>
          )}
        </div>
        <div className="table-wrap table-wrap-cards surface rule-all">
          <table className="swiss-table swiss-table-cards">
            <thead>
              <tr>
                <th>Ko‘nikma</th>
                <th>Taxminiy daraja</th>
                <th>Natija</th>
                <th>Amal</th>
              </tr>
            </thead>
            <tbody>
              {skillSummary.map((row) => (
                <tr key={row.skill}>
                  <td data-label="Ko‘nikma" style={{ fontWeight: 600 }}>{row.skill}</td>
                  <td data-label="Taxminiy daraja" className="font-mono xs">
                    {row.score > 0 ? row.band : '—'}
                  </td>
                  <td data-label="Natija" className="font-mono small">
                    {row.score > 0 ? `${Math.round(row.score)} / 100` : 'Hali topshirilmagan'}
                  </td>
                  <td data-label="Amal" className="td-stack">
                    <Link href={row.href} className="btn btn-ghost btn-sm">
                      Mashq qilish →
                    </Link>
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
