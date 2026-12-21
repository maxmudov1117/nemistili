'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { fetchAdminHealth, type AdminHealthResponse } from '@/lib/api';

interface AdminHealthTabProps {
  onError: (msg: string) => void;
}

export function AdminHealthTab({ onError }: AdminHealthTabProps) {
  const [data, setData] = useState<AdminHealthResponse | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await fetchAdminHealth());
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Tizim holatini yuklab bo‘lmadi.');
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    void load();
  }, [load]);

  const infra = data?.infrastructure;
  const totalQueued = Object.values(data?.queues ?? {}).reduce((a, b) => a + b, 0);

  return (
    <div className="stack-md">
      <div
        className="panel row-between"
        style={{
          borderColor: data?.status === 'healthy' ? 'rgba(16, 185, 129, 0.35)' : 'var(--amber)',
          backgroundColor: data?.status === 'healthy' ? 'var(--emerald-tint)' : 'var(--amber-tint)',
        }}
      >
        <div className="stack-xs">
          <div className="row-wrap" style={{ gap: '0.5rem' }}>
            <strong style={{ color: data?.status === 'healthy' ? 'var(--emerald)' : 'var(--amber)' }}>
              {data?.status === 'healthy' ? 'Barcha tizimlar barqaror ishlamoqda' : 'Ba’zi servislar tekshiruvni talab qiladi'}
            </strong>
            <span className={`sw-admin-pill ${data?.status === 'healthy' ? 'sw-admin-pill-green' : 'sw-admin-pill-amber'}`}>
              {data?.status ?? 'checking'}
            </span>
          </div>
          {data?.checked_at && (
            <span className="font-mono xs muted">Oxirgi tekshiruv: {new Date(data.checked_at).toLocaleTimeString('uz-UZ')}</span>
          )}
        </div>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => void load()} disabled={loading}>
          {loading ? 'Tekshirilmoqda...' : 'Yangilash'}
        </button>
      </div>

      {/* 4 Infrastructure Cards */}
      <div className="sw-admin-kpi-grid">
        <div className="sw-admin-kpi-card">
          <span className="sw-admin-kpi-label">PostgreSQL Bazasi</span>
          <span className="sw-admin-kpi-value" style={{ color: infra?.database.status === 'online' ? 'var(--emerald)' : 'var(--rose)' }}>
            {infra?.database.status === 'online' ? 'FAOL' : 'OFFLINE'}
          </span>
          <span className="sw-admin-kpi-sub">{infra?.database.latency_ms ?? 0} ms javob vaqti</span>
        </div>
        <div className="sw-admin-kpi-card">
          <span className="sw-admin-kpi-label">Redis Kesh & Broker</span>
          <span className="sw-admin-kpi-value" style={{ color: infra?.redis.status === 'online' ? 'var(--emerald)' : 'var(--amber)' }}>
            {infra?.redis.status === 'online' ? 'FAOL' : 'OFFLINE'}
          </span>
          <span className="sw-admin-kpi-sub">{infra?.redis.latency_ms ?? 0} ms ping latency</span>
        </div>
        <div className="sw-admin-kpi-card">
          <span className="sw-admin-kpi-label">Disk Xotirasi</span>
          <span className="sw-admin-kpi-value">{infra?.disk.used_pct ?? 0}%</span>
          <span className="sw-admin-kpi-sub">{infra?.disk.free_gb ?? 0} GB bo‘sh / {infra?.disk.total_gb ?? 0} GB</span>
        </div>
        <div className="sw-admin-kpi-card">
          <span className="sw-admin-kpi-label">Celery Workers</span>
          <span className="sw-admin-kpi-value">{infra?.celery_workers ?? 0}</span>
          <span className="sw-admin-kpi-sub">Navbatda: {totalQueued} ta vazifa</span>
        </div>
      </div>

      {/* Redis Queues */}
      <div className="panel stack-sm">
        <div className="row-between">
          <h3 className="section-heading">Redis Navbatlari (Queues)</h3>
          <span className="font-mono xs muted">Jami navbatda: {totalQueued} ta</span>
        </div>
        <div className="row-wrap" style={{ gap: '0.6rem' }}>
          {Object.entries(data?.queues ?? {}).map(([k, v]) => (
            <span key={k} className="sw-admin-pill sw-admin-pill-slate">
              {k}: <strong>{v}</strong>
            </span>
          ))}
        </div>
      </div>

      {/* AI Providers Grid */}
      <div className="panel stack-sm">
        <h3 className="section-heading">Sun’iy Intellekt va Infratuzilma Provayderlari</h3>
        <div className="sw-admin-cards-grid">
          {(data?.providers ?? []).map((p) => (
            <div key={p.name} className="sw-admin-kpi-card" style={{ backgroundColor: 'var(--surface-alt)' }}>
              <div className="row-between">
                <strong className="small">{p.name}</strong>
                <span className={`sw-admin-pill ${p.active ? 'sw-admin-pill-green' : 'sw-admin-pill-slate'}`}>
                  {p.active ? 'FAOL' : 'NOFAOL'}
                </span>
              </div>
              <span className="sw-admin-pill sw-admin-pill-indigo" style={{ alignSelf: 'flex-start' }}>{p.badge}</span>
              <span className="xs muted">{p.detail}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
