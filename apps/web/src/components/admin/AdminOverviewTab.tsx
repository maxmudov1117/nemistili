'use client';

import React, { useState } from 'react';
import type { AdminOverviewData } from '@/lib/api';

interface AdminOverviewTabProps {
  data: AdminOverviewData | null;
  loading: boolean;
  formatUzs: (n: number) => string;
  onOpenSessions: () => void;
  onInspectSession: (sessionId: string) => void;
}

function deltaMeta(today: number, yesterday: number) {
  const diff = today - yesterday;
  if (diff === 0) return { text: `kecha: ${yesterday}`, color: 'var(--ink-muted)' };
  const sign = diff > 0 ? '+' : '';
  return {
    text: `${sign}${diff} (kecha: ${yesterday})`,
    color: diff > 0 ? 'var(--emerald)' : 'var(--rose)',
  };
}

function MiniLineChart({
  title,
  points,
  color,
}: {
  title: string;
  points: { label: string; value: number }[];
  color: string;
}) {
  const maxVal = Math.max(1, ...points.map((p) => p.value));
  const w = 520;
  const h = 150;
  const padX = 24;
  const padY = 18;
  const innerW = w - padX * 2;
  const innerH = h - padY * 2;

  const coords = points.map((p, idx) => {
    const x = points.length <= 1 ? w / 2 : padX + (idx / (points.length - 1)) * innerW;
    const y = padY + innerH - (p.value / maxVal) * innerH;
    return { x, y, ...p };
  });

  const pathD = coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  const total = points.reduce((acc, p) => acc + p.value, 0);

  return (
    <div className="panel stack-xs">
      <div className="row-between">
        <strong className="small">{title}</strong>
        <span className="font-mono xs muted">Jami: {total}</span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: '150px' }} role="img" aria-label={title}>
        <line x1={padX} y1={padY + innerH} x2={w - padX} y2={padY + innerH} stroke="var(--rule)" strokeWidth="1" />
        <line x1={padX} y1={padY} x2={w - padX} y2={padY} stroke="var(--rule)" strokeDasharray="3 4" strokeWidth="1" />
        <path d={pathD} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {coords.map((c, i) => (
          <circle key={i} cx={c.x} cy={c.y} r="3" fill={color}>
            <title>{`${c.label}: ${c.value}`}</title>
          </circle>
        ))}
      </svg>
      <div className="row-between font-mono xs muted">
        <span>{points[0]?.label ?? ''}</span>
        <span>{points[points.length - 1]?.label ?? ''}</span>
      </div>
    </div>
  );
}

export function AdminOverviewTab({
  data,
  loading,
  formatUzs,
  onOpenSessions,
  onInspectSession,
}: AdminOverviewTabProps) {
  const [showTrends, setShowTrends] = useState(false);
  const [granularity, setGranularity] = useState<'daily' | 'monthly' | 'yearly'>('daily');
  const [loginWindow, setLoginWindow] = useState<7 | 30 | 90>(30);

  if (loading && !data) {
    return (
      <div className="sw-admin-kpi-grid">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="skeleton" style={{ height: '106px', borderRadius: '16px' }} />
        ))}
      </div>
    );
  }

  if (!data) {
    return <div className="panel small muted">Ma’lumot yuklanmadi. Yangilash tugmasini bosing.</div>;
  }

  const signupDelta = deltaMeta(data.today.signups, data.today.signups_yesterday);
  const sessDelta = deltaMeta(data.today.sessions, data.today.sessions_yesterday);
  const payDelta = deltaMeta(data.today.payments, data.today.payments_yesterday);
  const revDelta = deltaMeta(data.today.revenue_uzs, data.today.revenue_yesterday_uzs);

  const trendRows = data.trends[granularity] ?? data.trends.daily;
  const loginSlice = data.login_stats.series.slice(-loginWindow);
  const maxLogin = Math.max(1, ...loginSlice.map((r) => r.total));

  return (
    <div className="stack-md">
      {/* Section 1: Today (Tashkent UTC+5) */}
      <section className="stack-sm">
        <div className="row-between">
          <h2 className="section-heading">Bugun (Toshkent vaqti UTC+5)</h2>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setShowTrends((prev) => !prev)}
          >
            {showTrends ? 'Grafikni yashirish' : 'Grafikni ko‘rsatish'}
          </button>
        </div>

        <div className="sw-admin-kpi-grid">
          <div className="sw-admin-kpi-card">
            <span className="sw-admin-kpi-label">Ro‘yxatdan o‘tish (bugun)</span>
            <span className="sw-admin-kpi-value">{data.today.signups}</span>
            <span className="sw-admin-kpi-sub" style={{ color: signupDelta.color }}>{signupDelta.text}</span>
          </div>
          <div className="sw-admin-kpi-card">
            <span className="sw-admin-kpi-label">Mashq & Suhbatlar (bugun)</span>
            <span className="sw-admin-kpi-value">{data.today.sessions}</span>
            <span className="sw-admin-kpi-sub" style={{ color: sessDelta.color }}>{sessDelta.text}</span>
          </div>
          <div className="sw-admin-kpi-card">
            <span className="sw-admin-kpi-label">To‘lovlar soni (bugun)</span>
            <span className="sw-admin-kpi-value">{data.today.payments}</span>
            <span className="sw-admin-kpi-sub" style={{ color: payDelta.color }}>{payDelta.text}</span>
          </div>
          <div className="sw-admin-kpi-card">
            <span className="sw-admin-kpi-label">Tushum (bugun)</span>
            <span className="sw-admin-kpi-value">{formatUzs(data.today.revenue_uzs)}</span>
            <span className="sw-admin-kpi-sub" style={{ color: revDelta.color }}>{revDelta.text}</span>
          </div>
        </div>

        {showTrends && (
          <div className="stack-sm">
            <div className="sw-admin-filter-row">
              {(['daily', 'monthly', 'yearly'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  className={`sw-admin-date-btn ${granularity === g ? 'is-active' : ''}`}
                  onClick={() => setGranularity(g)}
                >
                  {g === 'daily' ? 'Kunlik' : g === 'monthly' ? 'Oylik' : 'Yillik'}
                </button>
              ))}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '0.9rem' }}>
              <MiniLineChart
                title="Ro‘yxatdan o‘tishlar"
                points={trendRows.map((r) => ({ label: r.date.slice(5), value: r.signups }))}
                color="#4F46E5"
              />
              <MiniLineChart
                title="Mashq & Suhbat sessiyalari"
                points={trendRows.map((r) => ({ label: r.date.slice(5), value: r.sessions }))}
                color="#059669"
              />
            </div>
          </div>
        )}
      </section>

      {/* Section 2: Login Activity */}
      <section className="panel stack-sm">
        <div className="row-between">
          <div>
            <h2 className="section-heading">Saytga kirgan foydalanuvchilar</h2>
            <p className="xs muted">Yangi ro‘yxatdan o‘tganlar va qaytgan foydalanuvchilar faolligi</p>
          </div>
          <div className="sw-admin-filter-row">
            {([7, 30, 90] as const).map((w) => (
              <button
                key={w}
                type="button"
                className={`sw-admin-date-btn ${loginWindow === w ? 'is-active' : ''}`}
                onClick={() => setLoginWindow(w)}
              >
                {w} kun
              </button>
            ))}
          </div>
        </div>

        <div className="sw-admin-kpi-grid">
          <div className="sw-admin-kpi-card" style={{ backgroundColor: 'var(--surface-alt)' }}>
            <span className="sw-admin-kpi-label">Bugun</span>
            <span className="sw-admin-kpi-value">{data.login_stats.today}</span>
          </div>
          <div className="sw-admin-kpi-card" style={{ backgroundColor: 'var(--surface-alt)' }}>
            <span className="sw-admin-kpi-label">Kecha</span>
            <span className="sw-admin-kpi-value">{data.login_stats.yesterday}</span>
            <span className="sw-admin-kpi-sub">Oxirgi 7 kun: {data.login_stats.last_7d}</span>
          </div>
          <div className="sw-admin-kpi-card" style={{ backgroundColor: 'var(--surface-alt)' }}>
            <span className="sw-admin-kpi-label">Shu oy</span>
            <span className="sw-admin-kpi-value">{data.login_stats.this_month}</span>
            <span className="sw-admin-kpi-sub">O‘tgan oy: {data.login_stats.prev_month}</span>
          </div>
          <div className="sw-admin-kpi-card" style={{ backgroundColor: 'var(--surface-alt)' }}>
            <span className="sw-admin-kpi-label">Jami faol</span>
            <span className="sw-admin-kpi-value">{data.login_stats.total}</span>
            <span className="sw-admin-kpi-sub">Oxirgi 30 kun: {data.login_stats.last_30d}</span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'flex-end', gap: '3px', height: '110px', paddingTop: '0.5rem' }}>
          {loginSlice.map((bar) => {
            const retH = Math.round((bar.returning_users / maxLogin) * 90);
            const newH = Math.round((bar.new_users / maxLogin) * 90);
            return (
              <div
                key={bar.date}
                title={`${bar.date}: ${bar.returning_users} qaytgan, ${bar.new_users} yangi`}
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'flex-end',
                  alignItems: 'stretch',
                  height: '100%',
                  gap: '1px',
                }}
              >
                {newH > 0 && <div style={{ height: `${newH}px`, backgroundColor: '#10B981', borderRadius: '3px 3px 0 0' }} />}
                {retH > 0 && <div style={{ height: `${retH}px`, backgroundColor: '#4F46E5', borderRadius: newH > 0 ? '0' : '3px 3px 0 0' }} />}
                {newH === 0 && retH === 0 && <div style={{ height: '3px', backgroundColor: 'var(--rule)', borderRadius: '2px' }} />}
              </div>
            );
          })}
        </div>
        <div className="row-wrap xs muted" style={{ gap: '1rem' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
            <span style={{ width: '10px', height: '10px', borderRadius: '2px', backgroundColor: '#4F46E5', display: 'inline-block' }} />
            Qaytgan
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
            <span style={{ width: '10px', height: '10px', borderRadius: '2px', backgroundColor: '#10B981', display: 'inline-block' }} />
            Yangi (shu kuni ro‘yxatdan o‘tgan)
          </span>
        </div>
      </section>

      {/* Section 3: Overall Totals */}
      <div className="sw-admin-kpi-grid">
        <div className="sw-admin-kpi-card">
          <span className="sw-admin-kpi-label">Jami ro‘yxatdan o‘tganlar</span>
          <span className="sw-admin-kpi-value">{data.totals.total_users}</span>
        </div>
        <div className="sw-admin-kpi-card">
          <span className="sw-admin-kpi-label">Jami sessiyalar</span>
          <span className="sw-admin-kpi-value">{data.totals.total_sessions}</span>
        </div>
        <div className="sw-admin-kpi-card">
          <span className="sw-admin-kpi-label">Tasdiqlangan to‘lovlar</span>
          <span className="sw-admin-kpi-value">{data.totals.approved_payments}</span>
          {data.totals.pending_receipts > 0 && (
            <span className="sw-admin-kpi-sub" style={{ color: 'var(--amber)' }}>
              {data.totals.pending_receipts} ta chek kutilmoqda
            </span>
          )}
        </div>
        <div className="sw-admin-kpi-card">
          <span className="sw-admin-kpi-label">Jami tushum</span>
          <span className="sw-admin-kpi-value">{formatUzs(data.totals.total_revenue_uzs)}</span>
        </div>
      </div>

      {/* Section 4: Today's Live Sessions Queue */}
      <section className="panel stack-sm">
        <div className="row-between">
          <div className="row-wrap" style={{ gap: '0.6rem' }}>
            <h2 className="section-heading">Bugungi sessiyalar (Jonli navbat & holat)</h2>
            <span className="sw-admin-pill sw-admin-pill-indigo">{data.today_sessions.length} ta bugun</span>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={onOpenSessions}>
            To‘liq xarajatlar tahliliga o‘tish →
          </button>
        </div>

        <div className="sw-admin-table-wrap">
          <table className="sw-admin-table">
            <thead>
              <tr>
                <th>Vaqti</th>
                <th>Sessiya</th>
                <th>Akkaunt</th>
                <th>Model / Daraja</th>
                <th>Holat</th>
                <th>Amal</th>
              </tr>
            </thead>
            <tbody>
              {data.today_sessions.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '1.5rem' }} className="muted">
                    Bugun hali sessiyalar boshlanmagan.
                  </td>
                </tr>
              ) : (
                data.today_sessions.map((s) => (
                  <tr key={s.id}>
                    <td className="font-mono xs">{new Date(s.started_at).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })}</td>
                    <td>
                      <div style={{ fontWeight: 700 }}>{s.module_label}</div>
                      <div className="xs muted">{s.title}</div>
                    </td>
                    <td>
                      <div>{s.user_name}</div>
                      <div className="xs muted">{s.user_email}</div>
                    </td>
                    <td>
                      <div className="xs">{s.model_label}</div>
                      <div className="font-mono xs muted">{s.level} · {s.turns_or_score}</div>
                    </td>
                    <td>
                      <span className={`sw-admin-pill ${s.status === 'completed' ? 'sw-admin-pill-green' : s.status === 'failed' ? 'sw-admin-pill-rose' : 'sw-admin-pill-amber'}`}>
                        {s.status === 'completed' ? 'Tayyor' : s.status === 'failed' ? 'Xatolik' : 'Jarayonda'}
                      </span>
                    </td>
                    <td>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => onInspectSession(s.id)}>
                        Batafsil
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
