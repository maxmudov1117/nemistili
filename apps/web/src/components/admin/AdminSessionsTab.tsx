'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  fetchAdminSessionDetail,
  fetchAdminSessions,
  type AdminSessionDetail,
  type AdminSessionsResponse,
} from '@/lib/api';

interface AdminSessionsTabProps {
  formatUzs: (n: number) => string;
  initialInspectId?: string | null;
  onClearInspectId?: () => void;
}

const DATE_PRESETS = [
  { key: 'today', label: 'Bugun' },
  { key: '7d', label: '7k' },
  { key: '14d', label: '14k' },
  { key: '30d', label: '30k' },
  { key: '90d', label: '90k' },
  { key: 'all', label: 'Barchasi' },
];

export function AdminSessionsTab({ formatUzs, initialInspectId, onClearInspectId }: AdminSessionsTabProps) {
  const [rangeKey, setRangeKey] = useState('30d');
  const [status, setStatus] = useState('all');
  const [moduleFilter, setModuleFilter] = useState('all');
  const [sort, setSort] = useState('newest');
  const [search, setSearch] = useState('');
  const [includeInternal, setIncludeInternal] = useState(false);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [page, setPage] = useState(1);

  const [data, setData] = useState<AdminSessionsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState<AdminSessionDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchAdminSessions({
        range_key: rangeKey,
        status,
        module: moduleFilter,
        q: search,
        sort,
        include_internal: includeInternal,
        page,
        limit: 20,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sessiyalarni yuklab bo‘lmadi.');
    } finally {
      setLoading(false);
    }
  }, [rangeKey, status, moduleFilter, search, sort, includeInternal, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const openDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    try {
      const d = await fetchAdminSessionDetail(id);
      setDetail(d);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tafsilotni yuklab bo‘lmadi.');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialInspectId) {
      void openDetail(initialInspectId);
      onClearInspectId?.();
    }
  }, [initialInspectId, openDetail, onClearInspectId]);

  const kpis = data?.kpis;

  return (
    <div className="stack-md">
      <div className="row-between">
        <div>
          <h2 className="section-heading">Sessiyalar va Unit Economics Tahlili</h2>
          <p className="xs muted">Daily Speaking, Daraja testi, Mock Exam va Schreiben xarajatlari</p>
        </div>
        <div className="sw-admin-filter-row">
          <label className="xs" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={includeInternal}
              onChange={(e) => { setIncludeInternal(e.target.checked); setPage(1); }}
            />
            Ichki hisoblar
          </label>
          {DATE_PRESETS.map((dp) => (
            <button
              key={dp.key}
              type="button"
              className={`sw-admin-date-btn ${rangeKey === dp.key ? 'is-active' : ''}`}
              onClick={() => { setRangeKey(dp.key); setPage(1); }}
            >
              {dp.label}
            </button>
          ))}
          <button type="button" className="btn btn-outline btn-sm" onClick={() => void load()}>
            Yangilash
          </button>
        </div>
      </div>

      {error && (
        <div className="panel" style={{ borderColor: 'var(--rose)', backgroundColor: 'var(--rose-tint)', color: 'var(--rose)' }}>
          {error}
        </div>
      )}

      {/* 4 Unit Economics KPIs */}
      <div className="sw-admin-kpi-grid">
        <div className="sw-admin-kpi-card">
          <span className="sw-admin-kpi-label">Jami sessiyalar</span>
          <span className="sw-admin-kpi-value">{kpis?.total_sessions ?? 0}</span>
          <span className="sw-admin-kpi-sub">
            {kpis?.success_rate_pct ?? 100}% muvaffaqiyat · {kpis?.completed_count ?? 0} tayyor · {kpis?.failed_count ?? 0} xato
          </span>
        </div>
        <div className="sw-admin-kpi-card">
          <span className="sw-admin-kpi-label">Taxminiy AI xarajati</span>
          <span className="sw-admin-kpi-value">${(kpis?.total_cost_usd ?? 0).toFixed(3)}</span>
          <span className="sw-admin-kpi-sub">
            {formatUzs(kpis?.total_cost_uzs ?? 0)} · o‘rtacha {formatUzs(kpis?.avg_cost_uzs ?? 0)} / sessiya
          </span>
        </div>
        <div className="sw-admin-kpi-card">
          <span className="sw-admin-kpi-label">Muloqot & Mashq vaqti</span>
          <span className="sw-admin-kpi-value">{kpis?.total_minutes ?? 0} daq</span>
          <span className="sw-admin-kpi-sub">~{((kpis?.total_minutes ?? 0) / 60).toFixed(1)} soat</span>
        </div>
        <div className="sw-admin-kpi-card">
          <span className="sw-admin-kpi-label">Modullar taqsimoti</span>
          <div className="row-wrap" style={{ gap: '0.35rem', paddingTop: '0.2rem' }}>
            {Object.entries(kpis?.module_breakdown ?? {}).length === 0 ? (
              <span className="xs muted">—</span>
            ) : (
              Object.entries(kpis?.module_breakdown ?? {}).map(([k, v]) => (
                <span key={k} className="sw-admin-pill sw-admin-pill-indigo">
                  {k.replace('_', ' ')}: {v}
                </span>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Filters bar */}
      <div className="panel stack-sm">
        <div className="row-between">
          <div className="sw-admin-filter-row">
            {[
              { id: 'all', label: 'Barchasi' },
              { id: 'completed', label: 'Tayyor' },
              { id: 'in_progress', label: 'Jarayonda' },
              { id: 'failed', label: 'Xatolik' },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                className={`sw-admin-date-btn ${status === st.id ? 'is-active' : ''}`}
                onClick={() => { setStatus(st.id); setPage(1); }}
              >
                {st.label}
              </button>
            ))}
          </div>
          <div className="sw-admin-filter-row">
            <button
              type="button"
              className={`sw-admin-date-btn ${viewMode === 'table' ? 'is-active' : ''}`}
              onClick={() => setViewMode('table')}
            >
              Jadval
            </button>
            <button
              type="button"
              className={`sw-admin-date-btn ${viewMode === 'cards' ? 'is-active' : ''}`}
              onClick={() => setViewMode('cards')}
            >
              Kartochka
            </button>
          </div>
        </div>

        <div className="sw-admin-filter-row">
          <input
            type="search"
            className="input"
            style={{ maxWidth: '280px', minHeight: '38px' }}
            placeholder="Qidirish (ism, email, persona, ID)..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          />
          <select
            className="select"
            style={{ maxWidth: '190px', minHeight: '38px' }}
            value={moduleFilter}
            onChange={(e) => { setModuleFilter(e.target.value); setPage(1); }}
          >
            <option value="all">Barcha modullar</option>
            <option value="daily_speaking">Daily Speaking</option>
            <option value="placement">Daraja testi</option>
            <option value="sprechen_exam">Sprechen Mock</option>
            <option value="schreiben">Schreiben</option>
            <option value="lesen">Lesen</option>
            <option value="hoeren">Hören</option>
          </select>
          <select
            className="select"
            style={{ maxWidth: '170px', minHeight: '38px' }}
            value={sort}
            onChange={(e) => { setSort(e.target.value); setPage(1); }}
          >
            <option value="newest">Eng yangi</option>
            <option value="oldest">Eng eski</option>
            <option value="longest">Eng uzun</option>
            <option value="shortest">Eng qisqa</option>
          </select>
        </div>
      </div>

      {/* Table or Card View */}
      {loading && !data ? (
        <div className="skeleton" style={{ height: '240px', borderRadius: '14px' }} />
      ) : viewMode === 'table' ? (
        <div className="sw-admin-table-wrap">
          <table className="sw-admin-table">
            <thead>
              <tr>
                <th>Sessiya & ID</th>
                <th>Foydalanuvchi</th>
                <th>Tarif & Bonus</th>
                <th>Boshlandi</th>
                <th>Holat</th>
                <th>Model</th>
                <th>Unit Cost</th>
                <th>Amal</th>
              </tr>
            </thead>
            <tbody>
              {(data?.items ?? []).length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '1.5rem' }} className="muted">
                    Sessiyalar topilmadi.
                  </td>
                </tr>
              ) : (
                (data?.items ?? []).map((s) => (
                  <tr key={s.id}>
                    <td>
                      <div style={{ fontWeight: 700 }}>{s.module_label}</div>
                      <div className="xs muted">{s.title} · {s.id.slice(0, 8)}</div>
                    </td>
                    <td>
                      <div>{s.user_name}</div>
                      <div className="xs muted">{s.user_email}</div>
                    </td>
                    <td>
                      <div className="xs" style={{ fontWeight: 600 }}>{s.plan_name}</div>
                      <div className="font-mono xs muted">+{s.bonus_minutes} daq</div>
                    </td>
                    <td className="font-mono xs">{new Date(s.started_at).toLocaleString('uz-UZ', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</td>
                    <td>
                      <span className={`sw-admin-pill ${s.status === 'completed' ? 'sw-admin-pill-green' : s.status === 'failed' ? 'sw-admin-pill-rose' : 'sw-admin-pill-amber'}`}>
                        {s.status === 'completed' ? 'Tayyor' : s.status === 'failed' ? 'Xatolik' : 'Jarayonda'}
                      </span>
                      <div className="xs muted" style={{ marginTop: '0.15rem' }}>{s.turns_or_score}</div>
                    </td>
                    <td className="xs">{s.model_label}</td>
                    <td>
                      <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                        <span>{formatUzs(s.cost.total_uzs)}</span>
                        {s.cost.is_real_telemetry && (
                          <span className="sw-admin-pill sw-admin-pill-green" style={{ fontSize: '0.62rem', padding: '0.08rem 0.38rem' }}>REAL</span>
                        )}
                      </div>
                      <div className="font-mono xs muted">
                        ${s.cost.total_usd.toFixed(4)}
                        {s.cost.is_real_telemetry && (s.cost.input_tokens || s.cost.output_tokens)
                          ? ` · ${(s.cost.input_tokens ?? 0) + (s.cost.output_tokens ?? 0)} tok`
                          : ''}
                      </div>
                    </td>
                    <td>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => void openDetail(s.id)}>
                        Batafsil
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="sw-admin-cards-grid">
          {(data?.items ?? []).map((s) => (
            <div key={s.id} className="panel stack-xs">
              <div className="row-between">
                <strong className="small">{s.module_label}</strong>
                <span className={`sw-admin-pill ${s.status === 'completed' ? 'sw-admin-pill-green' : s.status === 'failed' ? 'sw-admin-pill-rose' : 'sw-admin-pill-amber'}`}>
                  {s.status}
                </span>
              </div>
              <div className="xs muted">{s.title} · {s.user_name}</div>
              <div className="row-between font-mono xs" style={{ paddingTop: '0.35rem' }}>
                <span>{formatUzs(s.cost.total_uzs)} (${s.cost.total_usd.toFixed(4)})</span>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => void openDetail(s.id)}>
                  Batafsil
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {data && data.pages > 1 && (
        <div className="row-between">
          <span className="xs muted">
            Jami: {data.total} · Sahifa {data.page} / {data.pages}
          </span>
          <div className="row-wrap" style={{ gap: '0.45rem' }}>
            <button type="button" className="btn btn-outline btn-sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Oldingi
            </button>
            <button type="button" className="btn btn-outline btn-sm" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)}>
              Keyingi
            </button>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {(detail || detailLoading) && (
        <div className="sw-modal-overlay" onClick={() => setDetail(null)}>
          <div className="sw-modal-card sw-admin-modal-wide stack-md" onClick={(e) => e.stopPropagation()}>
            {detailLoading && !detail ? (
              <div className="skeleton" style={{ height: '180px' }} />
            ) : detail ? (
              <>
                <div className="row-between">
                  <div>
                    <h3 className="font-serif" style={{ fontSize: '1.25rem', fontWeight: 800 }}>
                      Sessiya Tafsilotlari & Xarajatlar
                    </h3>
                    <span className="font-mono xs muted">{detail.id}</span>
                  </div>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDetail(null)}>
                    Yopish
                  </button>
                </div>

                <div className="sw-admin-kpi-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}>
                  <div className="sw-admin-kpi-card" style={{ backgroundColor: 'var(--surface-alt)' }}>
                    <span className="sw-admin-kpi-label">Modul</span>
                    <strong className="small">{detail.module_label}</strong>
                  </div>
                  <div className="sw-admin-kpi-card" style={{ backgroundColor: 'var(--surface-alt)' }}>
                    <span className="sw-admin-kpi-label">Davomiyligi</span>
                    <strong className="small">{Math.round(detail.duration_sec / 60)} daq {detail.duration_sec % 60} s</strong>
                  </div>
                  <div className="sw-admin-kpi-card" style={{ backgroundColor: 'var(--surface-alt)' }}>
                    <span className="sw-admin-kpi-label">Jami xarajat</span>
                    <strong className="small">{formatUzs(detail.cost.total_uzs)}</strong>
                    <span className="font-mono xs muted">${detail.cost.total_usd.toFixed(5)}</span>
                  </div>
                  <div className="sw-admin-kpi-card" style={{ backgroundColor: 'var(--surface-alt)' }}>
                    <span className="sw-admin-kpi-label">1 daq tannarxi</span>
                    <strong className="small">{formatUzs(detail.cost.cost_per_min_uzs)}</strong>
                  </div>
                </div>

                <div className="panel stack-xs" style={{ backgroundColor: 'var(--surface-alt)' }}>
                  <div className="row-between">
                    <strong className="small">Unit Economics bo‘linmasi</strong>
                    {detail.cost.is_real_telemetry ? (
                      <span className="sw-admin-pill sw-admin-pill-green">REAL GEMINI TELEMETRY</span>
                    ) : (
                      <span className="sw-admin-pill sw-admin-pill-slate">TAXMINIY</span>
                    )}
                  </div>
                  {detail.cost.is_real_telemetry && (
                    <div className="row-between xs">
                      <span>Real tokenlar (input / output)</span>
                      <span className="font-mono">
                        {(detail.cost.input_tokens ?? 0).toLocaleString()} / {(detail.cost.output_tokens ?? 0).toLocaleString()}
                      </span>
                    </div>
                  )}
                  <div className="row-between xs"><span>Live Audio / LLM</span><span className="font-mono">${detail.cost.live_audio_llm_usd.toFixed(5)}</span></div>
                  <div className="row-between xs"><span>TTS Ovoz sintezi</span><span className="font-mono">${detail.cost.tts_usd.toFixed(5)}</span></div>
                  <div className="row-between xs"><span>Baholash & Feedback</span><span className="font-mono">${detail.cost.eval_usd.toFixed(5)}</span></div>
                </div>

                {detail.transcript_preview.length > 0 && (
                  <div className="stack-xs">
                    <strong className="small">Suhbat / Javob namunasi</strong>
                    <div className="stack-xs" style={{ maxHeight: '220px', overflowY: 'auto' }}>
                      {detail.transcript_preview.map((line, i) => (
                        <div key={i} style={{ padding: '0.55rem 0.75rem', borderRadius: '10px', backgroundColor: 'var(--surface-alt)', fontSize: '0.82rem' }}>
                          <span className="font-mono xs" style={{ color: 'var(--accent)', fontWeight: 700, marginRight: '0.4rem' }}>
                            {line.role === 'model' ? 'AI' : 'USER'}
                          </span>
                          <span>{line.text}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
