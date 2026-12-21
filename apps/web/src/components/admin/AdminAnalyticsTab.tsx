'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  fetchAdminCohorts,
  fetchAdminFunnel,
  fetchAdminRetention,
  type AdminCohortResponse,
  type AdminFunnelResponse,
  type AdminRetentionResponse,
} from '@/lib/api';

interface AdminAnalyticsTabProps {
  formatUzs: (n: number) => string;
  onError: (msg: string) => void;
}

function heatBg(pct: number): string {
  if (pct >= 50) return 'rgba(79, 70, 229, 0.85)';
  if (pct >= 30) return 'rgba(79, 70, 229, 0.58)';
  if (pct >= 15) return 'rgba(79, 70, 229, 0.34)';
  if (pct > 0) return 'rgba(79, 70, 229, 0.14)';
  return 'var(--surface-alt)';
}

export function AdminAnalyticsTab({ formatUzs, onError }: AdminAnalyticsTabProps) {
  const [subTab, setSubTab] = useState<'funnel' | 'cohorts' | 'retention'>('funnel');

  const [funnelRange, setFunnelRange] = useState('30d');
  const [funnel, setFunnel] = useState<AdminFunnelResponse | null>(null);

  const [granularity, setGranularity] = useState<'weekly' | 'monthly'>('weekly');
  const [periods, setPeriods] = useState(8);
  const [cohorts, setCohorts] = useState<AdminCohortResponse | null>(null);

  const [retRange, setRetRange] = useState('7d');
  const [retention, setRetention] = useState<AdminRetentionResponse | null>(null);
  const [retSearch, setRetSearch] = useState('');

  const [loading, setLoading] = useState(false);

  const loadFunnel = useCallback(async () => {
    setLoading(true);
    try {
      setFunnel(await fetchAdminFunnel(funnelRange));
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Voronkani yuklab bo‘lmadi.');
    } finally {
      setLoading(false);
    }
  }, [funnelRange, onError]);

  const loadCohorts = useCallback(async () => {
    setLoading(true);
    try {
      setCohorts(await fetchAdminCohorts(granularity, periods));
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Kohort tahlilini yuklab bo‘lmadi.');
    } finally {
      setLoading(false);
    }
  }, [granularity, periods, onError]);

  const loadRetention = useCallback(async () => {
    setLoading(true);
    try {
      setRetention(await fetchAdminRetention(retRange));
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Retention ma’lumotlarini yuklab bo‘lmadi.');
    } finally {
      setLoading(false);
    }
  }, [retRange, onError]);

  useEffect(() => {
    if (subTab === 'funnel') void loadFunnel();
    else if (subTab === 'cohorts') void loadCohorts();
    else void loadRetention();
  }, [subTab, loadFunnel, loadCohorts, loadRetention]);

  const filteredActive = (retention?.active_users ?? []).filter((u) => {
    if (!retSearch.trim()) return true;
    const ql = retSearch.toLowerCase();
    return u.full_name.toLowerCase().includes(ql) || u.email.toLowerCase().includes(ql) || u.plan_name.toLowerCase().includes(ql);
  });

  return (
    <div className="stack-md">
      <div className="sw-admin-subtabs">
        <button type="button" className={`sw-admin-subtab ${subTab === 'funnel' ? 'is-active' : ''}`} onClick={() => setSubTab('funnel')}>
          Voronka Konversiyasi (Funnel)
        </button>
        <button type="button" className={`sw-admin-subtab ${subTab === 'cohorts' ? 'is-active' : ''}`} onClick={() => setSubTab('cohorts')}>
          Kohort Tahlili (Cohorts)
        </button>
        <button type="button" className={`sw-admin-subtab ${subTab === 'retention' ? 'is-active' : ''}`} onClick={() => setSubTab('retention')}>
          Retention & Faollik
        </button>
      </div>

      {/* 1. FUNNEL */}
      {subTab === 'funnel' && (
        <div className="stack-md">
          <div className="sw-admin-filter-row">
            {['today', '7d', '14d', '30d', '90d', 'all'].map((r) => (
              <button key={r} type="button" className={`sw-admin-date-btn ${funnelRange === r ? 'is-active' : ''}`} onClick={() => setFunnelRange(r)}>
                {r === 'today' ? 'Bugun' : r === 'all' ? 'Barchasi' : r.replace('d', 'k')}
              </button>
            ))}
            <button type="button" className="btn btn-outline btn-sm" onClick={() => void loadFunnel()}>Yangilash</button>
          </div>

          <div className="sw-admin-kpi-grid">
            <div className="sw-admin-kpi-card">
              <span className="sw-admin-kpi-label">Ro‘yxatdan o‘tgan</span>
              <span className="sw-admin-kpi-value">{funnel?.kpis.registered ?? 0}</span>
            </div>
            <div className="sw-admin-kpi-card">
              <span className="sw-admin-kpi-label">To‘lov qilganlar</span>
              <span className="sw-admin-kpi-value">{funnel?.kpis.paid_users ?? 0}</span>
            </div>
            <div className="sw-admin-kpi-card">
              <span className="sw-admin-kpi-label">Umumiy konversiya</span>
              <span className="sw-admin-kpi-value">{funnel?.kpis.conversion_pct ?? 0}%</span>
            </div>
            <div className="sw-admin-kpi-card">
              <span className="sw-admin-kpi-label">Jami tushum</span>
              <span className="sw-admin-kpi-value">{formatUzs(funnel?.kpis.total_revenue_uzs ?? 0)}</span>
              <span className="sw-admin-kpi-sub">{funnel?.kpis.payments_count ?? 0} ta to‘lov · o‘rtacha {formatUzs(funnel?.kpis.avg_order_uzs ?? 0)}</span>
            </div>
          </div>

          <div className="panel stack-sm">
            <h3 className="section-heading">Voronka bosqichlari</h3>
            {(funnel?.steps ?? []).map((st, idx) => (
              <div key={idx} className="stack-xs">
                <div className="row-between small">
                  <span style={{ fontWeight: 600 }}>{idx + 1}. {st.label}</span>
                  <span className="font-mono xs"><strong>{st.count}</strong> ({st.pct}%)</span>
                </div>
                <div className="sw-admin-bar-track" style={{ height: '14px' }}>
                  <div className="sw-admin-bar-fill" style={{ width: `${Math.max(st.count > 0 ? 3 : 0, Math.min(100, st.pct))}%` }} />
                </div>
              </div>
            ))}
          </div>

          {funnel && funnel.insights.length > 0 && (
            <div className="stack-xs">
              {funnel.insights.map((ins, i) => (
                <div key={i} className="sw-admin-insight-card">{ins}</div>
              ))}
            </div>
          )}

          {funnel && funnel.recent_purchases.length > 0 && (
            <div className="panel stack-sm">
              <h3 className="section-heading">So‘nggi muvaffaqiyatli xaridlar</h3>
              <div className="sw-admin-table-wrap">
                <table className="sw-admin-table">
                  <thead>
                    <tr><th>Mijoz</th><th>Xizmat</th><th>Summa</th><th>Tizim</th><th>Sana</th></tr>
                  </thead>
                  <tbody>
                    {funnel.recent_purchases.map((p) => (
                      <tr key={p.id}>
                        <td>{p.user_name}</td>
                        <td>{p.service}</td>
                        <td className="font-mono" style={{ fontWeight: 700 }}>{formatUzs(p.amount_uzs)}</td>
                        <td><span className="sw-admin-pill sw-admin-pill-indigo">{p.provider}</span></td>
                        <td className="font-mono xs">{p.created_at.slice(0, 10)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. COHORTS */}
      {subTab === 'cohorts' && (
        <div className="stack-md">
          <div className="sw-admin-filter-row">
            <button type="button" className={`sw-admin-date-btn ${granularity === 'weekly' ? 'is-active' : ''}`} onClick={() => setGranularity('weekly')}>Haftalik</button>
            <button type="button" className={`sw-admin-date-btn ${granularity === 'monthly' ? 'is-active' : ''}`} onClick={() => setGranularity('monthly')}>Oylik</button>
            <select className="select" style={{ maxWidth: '140px', minHeight: '34px' }} value={periods} onChange={(e) => setPeriods(Number(e.target.value))}>
              <option value={6}>6 ta davr</option>
              <option value={8}>8 ta davr</option>
              <option value={12}>12 ta davr</option>
            </select>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => void loadCohorts()}>Yangilash</button>
          </div>

          <div className="sw-admin-kpi-grid-5">
            <div className="sw-admin-kpi-card"><span className="sw-admin-kpi-label">D0 (24h) Aktivatsiya</span><span className="sw-admin-kpi-value">{cohorts?.kpis.d0_activation_pct ?? 0}%</span></div>
            <div className="sw-admin-kpi-card"><span className="sw-admin-kpi-label">Aha! Moment</span><span className="sw-admin-kpi-value">{cohorts?.kpis.aha_pct ?? 0}%</span></div>
            <div className="sw-admin-kpi-card"><span className="sw-admin-kpi-label">Odatlanish (2+)</span><span className="sw-admin-kpi-value">{cohorts?.kpis.habit_pct ?? 0}%</span></div>
            <div className="sw-admin-kpi-card"><span className="sw-admin-kpi-label">Median TTFA</span><span className="sw-admin-kpi-value">{cohorts?.kpis.median_ttfa_min ?? 0} daq</span></div>
            <div className="sw-admin-kpi-card"><span className="sw-admin-kpi-label">O‘rtacha {granularity === 'weekly' ? 'W1' : 'M1'}</span><span className="sw-admin-kpi-value">{cohorts?.kpis.avg_p1_retention_pct ?? 0}%</span></div>
          </div>

          <div className="panel stack-sm">
            <h3 className="section-heading">Retention Kohorta Jadvali (Heatmap)</h3>
            <div className="sw-admin-table-wrap">
              <table className="sw-admin-table sw-admin-heatmap">
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left' }}>Kohorta</th>
                    <th>Soni</th>
                    {(cohorts?.columns ?? []).map((col) => <th key={col} style={{ textAlign: 'center' }}>{col}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {loading && !cohorts ? (
                    <tr><td colSpan={10} style={{ padding: '1.5rem' }}>Yuklanmoqda...</td></tr>
                  ) : (cohorts?.rows ?? []).map((r) => (
                    <tr key={r.label}>
                      <td style={{ textAlign: 'left', fontWeight: 700 }}>{r.label}</td>
                      <td>{r.size}</td>
                      {r.retention.map((val, idx) => (
                        <td key={idx} style={{ backgroundColor: heatBg(val), color: val >= 30 ? '#FFFFFF' : 'var(--ink)' }}>
                          {val}%
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="panel stack-sm">
            <h3 className="section-heading">Aktivatsiya Bosqichlari</h3>
            <div className="sw-admin-table-wrap">
              <table className="sw-admin-table">
                <thead>
                  <tr><th>Kohorta</th><th>Ro‘yxatdan o‘tgan</th><th>D0 (24h)</th><th>D3</th><th>Aha! (1-tayyor)</th><th>Odat (2+)</th><th>To‘lov</th></tr>
                </thead>
                <tbody>
                  {(cohorts?.rows ?? []).map((r) => (
                    <tr key={r.label}>
                      <td style={{ fontWeight: 700 }}>{r.label}</td>
                      <td className="font-mono">{r.milestones.registered}</td>
                      <td className="font-mono">{r.milestones.d0}</td>
                      <td className="font-mono">{r.milestones.d3}</td>
                      <td className="font-mono">{r.milestones.aha}</td>
                      <td className="font-mono">{r.milestones.habit}</td>
                      <td className="font-mono">{r.milestones.paid}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 3. RETENTION & ACTIVITY */}
      {subTab === 'retention' && (
        <div className="stack-md">
          <div className="sw-admin-filter-row">
            {['3d', '7d', '14d', '30d'].map((r) => (
              <button key={r} type="button" className={`sw-admin-date-btn ${retRange === r ? 'is-active' : ''}`} onClick={() => setRetRange(r)}>
                {r.replace('d', ' kun')}
              </button>
            ))}
            <button type="button" className="btn btn-outline btn-sm" onClick={() => void loadRetention()}>Yangilash</button>
          </div>

          <div className="sw-admin-kpi-grid">
            <div className="sw-admin-kpi-card">
              <span className="sw-admin-kpi-label">Umumiy qaytish (Retention)</span>
              <span className="sw-admin-kpi-value">{retention?.kpis.overall_retention_pct ?? 0}%</span>
              <span className="sw-admin-kpi-sub">{retention?.kpis.returned_users ?? 0} ta qaytgan</span>
            </div>
            <div className="sw-admin-kpi-card"><span className="sw-admin-kpi-label">Bugungi faollik</span><span className="sw-admin-kpi-value">{retention?.kpis.today_active ?? 0}</span></div>
            <div className="sw-admin-kpi-card"><span className="sw-admin-kpi-label">Kechagi faollik</span><span className="sw-admin-kpi-value">{retention?.kpis.yesterday_active ?? 0}</span></div>
            <div className="sw-admin-kpi-card"><span className="sw-admin-kpi-label">Sodiq foydalanuvchilar</span><span className="sw-admin-kpi-value">{retention?.kpis.loyal_users ?? 0}</span><span className="sw-admin-kpi-sub">6+ kun faol</span></div>
          </div>

          <div className="panel stack-sm">
            <h3 className="section-heading">Kirish chastotasi (Sodiqlik taqsimoti)</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '0.65rem' }}>
              {(retention?.frequency_buckets ?? []).map((b) => (
                <div key={b.label} className="sw-admin-kpi-card" style={{ backgroundColor: 'var(--surface-alt)' }}>
                  <span className="sw-admin-kpi-label">{b.label}</span>
                  <span className="sw-admin-kpi-value" style={{ fontSize: '1.35rem' }}>{b.count}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="panel stack-sm">
            <h3 className="section-heading">Kunlik Faollik va Qaytish</h3>
            <div className="sw-admin-table-wrap">
              <table className="sw-admin-table">
                <thead>
                  <tr><th>Sana</th><th>Jami faol</th><th>Yangi</th><th>Qaytgan</th><th>Retention</th><th>Sessiyalar</th></tr>
                </thead>
                <tbody>
                  {(retention?.daily_activity ?? []).map((d) => (
                    <tr key={d.date}>
                      <td className="font-mono">{d.date}</td>
                      <td className="font-mono">{d.total_active}</td>
                      <td className="font-mono">{d.new_active}</td>
                      <td className="font-mono">{d.returning_active}</td>
                      <td><span className="sw-admin-pill sw-admin-pill-indigo">{d.retention_pct}%</span></td>
                      <td className="font-mono">{d.sessions_count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="panel stack-sm">
            <div className="row-between">
              <h3 className="section-heading">Oxirgi faol foydalanuvchilar</h3>
              <input
                type="search"
                className="input"
                style={{ maxWidth: '220px', minHeight: '36px' }}
                placeholder="Ism, email, tarif..."
                value={retSearch}
                onChange={(e) => setRetSearch(e.target.value)}
              />
            </div>
            <div className="sw-admin-table-wrap">
              <table className="sw-admin-table">
                <thead>
                  <tr><th>Foydalanuvchi</th><th>Tarif</th><th>Faol kunlar</th><th>Sessiya</th><th>Oxirgi faollik</th></tr>
                </thead>
                <tbody>
                  {filteredActive.map((u) => (
                    <tr key={u.id}>
                      <td><div style={{ fontWeight: 700 }}>{u.full_name}</div><div className="xs muted">{u.email}</div></td>
                      <td><span className={`sw-admin-pill ${u.is_paid ? 'sw-admin-pill-green' : 'sw-admin-pill-slate'}`}>{u.plan_name}</span></td>
                      <td className="font-mono">{u.total_active_days} kun</td>
                      <td className="font-mono">{u.sessions_count}</td>
                      <td className="font-mono xs">{u.last_active_at ? u.last_active_at.slice(0, 16).replace('T', ' ') : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
