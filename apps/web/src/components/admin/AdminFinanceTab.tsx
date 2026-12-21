'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  approveAdminReceipt,
  createAdminPlan,
  fetchAdminAnalytics,
  fetchAdminLeads,
  fetchAdminPlans,
  fetchAdminReceipts,
  rejectAdminReceipt,
  updateAdminLead,
  updateAdminPlan,
  type AdminAnalytics,
  type B2bDemoLead,
  type BillingPlan,
  type PaymentReceipt,
} from '@/lib/api';

interface AdminFinanceTabProps {
  formatUzs: (n: number) => string;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

export function AdminFinanceTab({ formatUzs, onNotify, onError }: AdminFinanceTabProps) {
  const [subTab, setSubTab] = useState<'overview' | 'receipts' | 'plans' | 'leads'>('overview');

  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [receiptFilter, setReceiptFilter] = useState<'pending' | 'all' | 'approved' | 'rejected'>('pending');
  const [receipts, setReceipts] = useState<PaymentReceipt[]>([]);
  const [rejectNotes, setRejectNotes] = useState<Record<string, string>>({});
  const [previewReceipt, setPreviewReceipt] = useState<PaymentReceipt | null>(null);

  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const [planEdits, setPlanEdits] = useState<Record<string, { price_uzs: number; daily_ai_limit: string; is_active: boolean }>>({});
  const [newPlanName, setNewPlanName] = useState('');
  const [newPlanCode, setNewPlanCode] = useState('');
  const [newPlanPrice, setNewPlanPrice] = useState('99000');

  const [leads, setLeads] = useState<B2bDemoLead[]>([]);

  const loadAll = useCallback(async () => {
    try {
      const [aRes, rRes, pRes, lRes] = await Promise.all([
        fetchAdminAnalytics(),
        fetchAdminReceipts(receiptFilter),
        fetchAdminPlans(),
        fetchAdminLeads(),
      ]);
      setAnalytics(aRes);
      setReceipts(rRes);
      setPlans(pRes);
      const drafts: Record<string, { price_uzs: number; daily_ai_limit: string; is_active: boolean }> = {};
      for (const p of pRes) {
        drafts[p.id] = {
          price_uzs: p.price_uzs,
          daily_ai_limit: p.daily_ai_limit != null ? String(p.daily_ai_limit) : '',
          is_active: p.is_active,
        };
      }
      setPlanEdits(drafts);
      setLeads(lRes);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Moliya ma’lumotlarini yuklab bo‘lmadi.');
    }
  }, [receiptFilter, onError]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleApprove = async (id: string) => {
    try {
      await approveAdminReceipt(id);
      onNotify('To‘lov cheki tasdiqlandi va obuna yoqildi.');
      await loadAll();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Tasdiqlab bo‘lmadi.');
    }
  };

  const handleReject = async (id: string) => {
    try {
      await rejectAdminReceipt(id, rejectNotes[id]);
      onNotify('To‘lov cheki rad etildi.');
      await loadAll();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Rad etib bo‘lmadi.');
    }
  };

  const handleSavePlan = async (id: string) => {
    const edit = planEdits[id];
    if (!edit) return;
    try {
      await updateAdminPlan(id, {
        price_uzs: Number(edit.price_uzs) || 0,
        daily_ai_limit: edit.daily_ai_limit.trim() === '' ? null : Number(edit.daily_ai_limit),
        is_active: edit.is_active,
      });
      onNotify('Tarif saqlandi.');
      await loadAll();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Tarifni saqlab bo‘lmadi.');
    }
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createAdminPlan({
        code: newPlanCode.trim() || undefined,
        name: newPlanName.trim(),
        price_uzs: Number(newPlanPrice) || 0,
        billing_period: 'monthly',
      });
      setNewPlanName(''); setNewPlanCode(''); setNewPlanPrice('99000');
      onNotify('Yangi tarif yaratildi.');
      await loadAll();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Tarif yaratib bo‘lmadi.');
    }
  };

  const handleLeadStatus = async (id: string, status: 'new' | 'contacted' | 'closed') => {
    try {
      await updateAdminLead(id, status);
      onNotify('B2B so‘rov holati yangilandi.');
      await loadAll();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Yangilab bo‘lmadi.');
    }
  };

  return (
    <div className="stack-md">
      <div className="sw-admin-subtabs">
        <button type="button" className={`sw-admin-subtab ${subTab === 'overview' ? 'is-active' : ''}`} onClick={() => setSubTab('overview')}>
          Moliya & Top To‘lovchilar
        </button>
        <button type="button" className={`sw-admin-subtab ${subTab === 'receipts' ? 'is-active' : ''}`} onClick={() => setSubTab('receipts')}>
          Karta Cheklari ({analytics?.pending_receipts ?? 0})
        </button>
        <button type="button" className={`sw-admin-subtab ${subTab === 'plans' ? 'is-active' : ''}`} onClick={() => setSubTab('plans')}>
          Tariflar ({plans.length})
        </button>
        <button type="button" className={`sw-admin-subtab ${subTab === 'leads' ? 'is-active' : ''}`} onClick={() => setSubTab('leads')}>
          B2B So‘rovlar ({leads.length})
        </button>
      </div>

      {subTab === 'overview' && (
        <div className="stack-md">
          <div className="sw-admin-kpi-grid">
            <div className="sw-admin-kpi-card">
              <span className="sw-admin-kpi-label">Tasdiqlangan to‘lovlar</span>
              <span className="sw-admin-kpi-value">{analytics?.approved_payments_count ?? 0}</span>
            </div>
            <div className="sw-admin-kpi-card">
              <span className="sw-admin-kpi-label">Jami tushum</span>
              <span className="sw-admin-kpi-value">{formatUzs(analytics?.total_revenue_uzs ?? 0)}</span>
            </div>
            <div className="sw-admin-kpi-card">
              <span className="sw-admin-kpi-label">Oylik tushum</span>
              <span className="sw-admin-kpi-value">{formatUzs(analytics?.monthly_revenue_uzs ?? 0)}</span>
            </div>
            <div className="sw-admin-kpi-card">
              <span className="sw-admin-kpi-label">Kutilayotgan cheklar</span>
              <span className="sw-admin-kpi-value">{analytics?.pending_receipts ?? 0}</span>
            </div>
          </div>

          <div className="panel stack-sm">
            <h3 className="section-heading">Top to‘lov qilgan mijozlar</h3>
            <div className="sw-admin-table-wrap">
              <table className="sw-admin-table">
                <thead>
                  <tr><th>#</th><th>Mijoz</th><th>Email / Aloqa</th><th>To‘lovlar</th><th>Jami summa</th><th>Xizmat</th></tr>
                </thead>
                <tbody>
                  {(analytics?.top_payers ?? []).length === 0 ? (
                    <tr><td colSpan={6} style={{ textAlign: 'center', padding: '1.5rem' }} className="muted">Hozircha tasdiqlangan to‘lovlar yo‘q.</td></tr>
                  ) : (analytics?.top_payers ?? []).map((p, idx) => (
                    <tr key={p.user_id}>
                      <td className="font-mono">{idx + 1}</td>
                      <td style={{ fontWeight: 700 }}>{p.full_name}</td>
                      <td className="xs muted">{p.email}</td>
                      <td className="font-mono">{p.payments_count}</td>
                      <td className="font-mono" style={{ fontWeight: 700 }}>{formatUzs(p.total_uzs)}</td>
                      <td className="xs">{p.services}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {subTab === 'receipts' && (
        <div className="stack-sm">
          <div className="sw-admin-filter-row">
            {(['pending', 'approved', 'rejected', 'all'] as const).map((st) => (
              <button key={st} type="button" className={`sw-admin-date-btn ${receiptFilter === st ? 'is-active' : ''}`} onClick={() => setReceiptFilter(st)}>
                {st === 'pending' ? 'Kutilmoqda' : st === 'approved' ? 'Tasdiqlangan' : st === 'rejected' ? 'Rad etilgan' : 'Barchasi'}
              </button>
            ))}
          </div>
          <div className="sw-admin-table-wrap">
            <table className="sw-admin-table">
              <thead>
                <tr><th>Foydalanuvchi</th><th>Tarif</th><th>Summa</th><th>Holat</th><th>Amallar</th></tr>
              </thead>
              <tbody>
                {receipts.length === 0 ? (
                  <tr><td colSpan={5} style={{ textAlign: 'center', padding: '1.5rem' }} className="muted">Cheklar topilmadi.</td></tr>
                ) : receipts.map((r) => (
                  <tr key={r.id}>
                    <td><div style={{ fontWeight: 700 }}>{r.user_name || 'Foydalanuvchi'}</div><div className="xs muted">{r.user_email || r.plan_code || r.id.slice(0, 8)}</div></td>
                    <td>{r.plan_name || r.plan_code}</td>
                    <td className="font-mono" style={{ fontWeight: 700 }}>{formatUzs(r.amount_uzs)}</td>
                    <td>
                      <span className={`sw-admin-pill ${r.status === 'approved' ? 'sw-admin-pill-green' : r.status === 'rejected' ? 'sw-admin-pill-rose' : 'sw-admin-pill-amber'}`}>
                        {r.status}
                      </span>
                    </td>
                    <td>
                      <div className="row-wrap" style={{ gap: '0.35rem' }}>
                        {r.receipt_url && (
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => setPreviewReceipt(r)}>Ko‘rish</button>
                        )}
                        {r.status === 'pending' && (
                          <>
                            <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleApprove(r.id)}>Tasdiqlash</button>
                            <input
                              className="input"
                              style={{ maxWidth: '140px', minHeight: '34px', fontSize: '0.78rem' }}
                              placeholder="Sabab..."
                              value={rejectNotes[r.id] || ''}
                              onChange={(e) => setRejectNotes((prev) => ({ ...prev, [r.id]: e.target.value }))}
                            />
                            <button type="button" className="btn btn-outline btn-sm" onClick={() => void handleReject(r.id)}>Rad</button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'plans' && (
        <div className="stack-md">
          <div className="sw-admin-cards-grid">
            {plans.map((p) => {
              const ed = planEdits[p.id] ?? { price_uzs: p.price_uzs, daily_ai_limit: '', is_active: p.is_active };
              return (
                <div key={p.id} className="panel stack-xs">
                  <div className="row-between">
                    <strong>{p.name}</strong>
                    <span className="font-mono xs muted">{p.code}</span>
                  </div>
                  <div className="field">
                    <label className="label">Narxi (UZS)</label>
                    <input type="number" className="input" style={{ minHeight: '38px' }} value={ed.price_uzs} onChange={(e) => setPlanEdits((prev) => ({ ...prev, [p.id]: { ...ed, price_uzs: Number(e.target.value) } }))} />
                  </div>
                  <div className="field">
                    <label className="label">Kunlik AI limit</label>
                    <input type="number" className="input" style={{ minHeight: '38px' }} placeholder="Cheksiz" value={ed.daily_ai_limit} onChange={(e) => setPlanEdits((prev) => ({ ...prev, [p.id]: { ...ed, daily_ai_limit: e.target.value } }))} />
                  </div>
                  <label className="xs" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <input type="checkbox" checked={ed.is_active} onChange={(e) => setPlanEdits((prev) => ({ ...prev, [p.id]: { ...ed, is_active: e.target.checked } }))} />
                    Faol tarif
                  </label>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleSavePlan(p.id)}>Saqlash</button>
                </div>
              );
            })}
          </div>

          <form onSubmit={(e) => void handleCreatePlan(e)} className="panel stack-sm">
            <h3 className="section-heading">Yangi tarif qo‘shish</h3>
            <div className="sw-admin-filter-row">
              <input className="input" style={{ maxWidth: '220px', minHeight: '38px' }} required placeholder="Tarif nomi" value={newPlanName} onChange={(e) => setNewPlanName(e.target.value)} />
              <input className="input" style={{ maxWidth: '160px', minHeight: '38px' }} placeholder="Kod (masalan: pro-30)" value={newPlanCode} onChange={(e) => setNewPlanCode(e.target.value)} />
              <input type="number" className="input" style={{ maxWidth: '160px', minHeight: '38px' }} required placeholder="Narxi (UZS)" value={newPlanPrice} onChange={(e) => setNewPlanPrice(e.target.value)} />
              <button type="submit" className="btn btn-primary btn-sm">Yaratish</button>
            </div>
          </form>
        </div>
      )}

      {subTab === 'leads' && (
        <div className="sw-admin-table-wrap">
          <table className="sw-admin-table">
            <thead><tr><th>Markaz</th><th>Mas’ul</th><th>Telefon</th><th>O‘quvchilar</th><th>Holat</th></tr></thead>
            <tbody>
              {leads.length === 0 ? (
                <tr><td colSpan={5} style={{ textAlign: 'center', padding: '1.5rem' }} className="muted">B2B so‘rovlar yo‘q.</td></tr>
              ) : leads.map((l) => (
                <tr key={l.id}>
                  <td style={{ fontWeight: 700 }}>{l.organization}</td>
                  <td>{l.full_name}</td>
                  <td className="font-mono xs">{l.phone}</td>
                  <td className="font-mono xs">{l.student_count_band || '—'}</td>
                  <td>
                    <select className="select" style={{ maxWidth: '140px', minHeight: '34px' }} value={l.status} onChange={(e) => void handleLeadStatus(l.id, e.target.value as 'new' | 'contacted' | 'closed')}>
                      <option value="new">Yangi</option>
                      <option value="contacted">Bog‘lanildi</option>
                      <option value="closed">Yopildi</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {previewReceipt && (
        <div className="sw-modal-overlay" onClick={() => setPreviewReceipt(null)}>
          <div className="sw-modal-card stack-sm" onClick={(e) => e.stopPropagation()}>
            <div className="row-between">
              <strong>Chek ko‘rish — {formatUzs(previewReceipt.amount_uzs)}</strong>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPreviewReceipt(null)}>Yopish</button>
            </div>
            {previewReceipt.receipt_url && (
              <img src={previewReceipt.receipt_url} alt="To‘lov cheki" style={{ width: '100%', maxHeight: '65vh', objectFit: 'contain', borderRadius: '12px' }} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
