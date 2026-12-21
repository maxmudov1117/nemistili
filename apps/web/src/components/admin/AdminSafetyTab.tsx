'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { fetchAdminSafety, toggleAdminUserBlock, type AdminSafetyResponse } from '@/lib/api';

interface AdminSafetyTabProps {
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

export function AdminSafetyTab({ onNotify, onError }: AdminSafetyTabProps) {
  const [data, setData] = useState<AdminSafetyResponse | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await fetchAdminSafety());
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Xavfsizlik jurnalini yuklab bo‘lmadi.');
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleUnblock = async (userId: string) => {
    try {
      await toggleAdminUserBlock(userId, true);
      onNotify('Akkaunt blokdan chiqarildi.');
      await load();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Amalni bajarib bo‘lmadi.');
    }
  };

  return (
    <div className="stack-md">
      <div className="row-between">
        <div>
          <h2 className="section-heading">Xavfsizlik & Audit Jurnali</h2>
          <p className="xs muted">Bloklangan akkauntlar va barcha ma’muriy amallar tarixi</p>
        </div>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => void load()}>Yangilash</button>
      </div>

      <div className="sw-admin-kpi-grid" style={{ maxWidth: '520px' }}>
        <div className="sw-admin-kpi-card">
          <span className="sw-admin-kpi-label">Bloklangan akkauntlar</span>
          <span className="sw-admin-kpi-value">{data?.blocked_count ?? 0}</span>
        </div>
        <div className="sw-admin-kpi-card">
          <span className="sw-admin-kpi-label">Audit hodisalar</span>
          <span className="sw-admin-kpi-value">{data?.total_events ?? 0}</span>
        </div>
      </div>

      <div className="panel stack-sm">
        <h3 className="section-heading">Cheklangan / Bloklangan akkauntlar</h3>
        <div className="sw-admin-table-wrap">
          <table className="sw-admin-table">
            <thead><tr><th>Foydalanuvchi</th><th>Aloqa</th><th>Yangilangan</th><th>Amal</th></tr></thead>
            <tbody>
              {loading && !data ? (
                <tr><td colSpan={4} style={{ textAlign: 'center', padding: '1.25rem' }}>Yuklanmoqda...</td></tr>
              ) : (data?.blocked_users ?? []).length === 0 ? (
                <tr><td colSpan={4} style={{ textAlign: 'center', padding: '1.25rem' }} className="muted">Hozircha bloklangan akkaunt yo‘q.</td></tr>
              ) : (data?.blocked_users ?? []).map((u) => (
                <tr key={u.id}>
                  <td style={{ fontWeight: 700 }}>{u.full_name}</td>
                  <td className="xs muted">{u.email || u.phone || (u.telegram_username ? `@${u.telegram_username}` : '—')}</td>
                  <td className="font-mono xs">{u.updated_at?.slice(0, 16).replace('T', ' ') ?? '—'}</td>
                  <td>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleUnblock(u.id)}>
                      Blokdan chiqarish
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel stack-sm">
        <h3 className="section-heading">So‘nggi xavfsizlik va admin amallari</h3>
        <div className="sw-admin-table-wrap">
          <table className="sw-admin-table">
            <thead><tr><th>Vaqti</th><th>Amal</th><th>Obyekt</th><th>Tafsilotlar</th></tr></thead>
            <tbody>
              {(data?.events ?? []).map((ev) => (
                <tr key={ev.id}>
                  <td className="font-mono xs">{ev.created_at.slice(0, 16).replace('T', ' ')}</td>
                  <td><span className="sw-admin-pill sw-admin-pill-indigo">{ev.action}</span></td>
                  <td className="font-mono xs">{ev.target_type}:{ev.target_id.slice(0, 8)}</td>
                  <td className="font-mono xs muted" style={{ maxWidth: '300px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {JSON.stringify(ev.details_json)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
