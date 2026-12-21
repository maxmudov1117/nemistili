'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  createTelegramAdminInvite,
  fetchAdminApiKeys,
  updateAdminAiControls,
  type AdminApiKeysResponse,
} from '@/lib/api';

interface AdminApiKeysTabProps {
  formatUzs: (n: number) => string;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

export function AdminApiKeysTab({ formatUzs, onNotify, onError }: AdminApiKeysTabProps) {
  const [data, setData] = useState<AdminApiKeysResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [subTab, setSubTab] = useState<'gemini' | 'other'>('gemini');
  const [budget, setBudget] = useState('25');
  const [dailyLimit, setDailyLimit] = useState('3');
  const [killSwitch, setKillSwitch] = useState(false);
  const [saving, setSaving] = useState(false);
  const [inviteCmd, setInviteCmd] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAdminApiKeys();
      setData(res);
      setBudget(String(res.ai_controls.daily_budget_usd));
      setDailyLimit(String(res.ai_controls.free_daily_limit));
      setKillSwitch(res.ai_controls.free_tier_kill_switch);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'API kalitlar holatini yuklab bo‘lmadi.');
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaveControls = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateAdminAiControls({
        daily_budget_usd: Number(budget) || 0,
        free_daily_limit: Number(dailyLimit) || 0,
        free_ai_kill_switch: killSwitch,
      });
      onNotify('AI byudjet va limit sozlamalari saqlandi.');
      await load();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Saqlab bo‘lmadi.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateTgInvite = async () => {
    try {
      const res = await createTelegramAdminInvite();
      setInviteCmd(res.command);
      onNotify('10 daqiqalik Telegram Admin biriktirish kodi yaratildi.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Kod yaratib bo‘lmadi.');
    }
  };

  const geminiProviders = (data?.providers ?? []).filter((p) => p.id.startsWith('gemini'));
  const otherProviders = (data?.providers ?? []).filter((p) => !p.id.startsWith('gemini'));

  return (
    <div className="stack-md">
      <div className="row-between">
        <div>
          <h2 className="section-heading">AI Modellari & API Kalitlar Markazi</h2>
          <p className="xs muted">Barcha maxfiy kalitlar xavfsiz niqoblangan (mask) holda ko‘rsatiladi</p>
        </div>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => void load()}>
          Yangilash
        </button>
      </div>

      {/* Sub-tabs */}
      <div className="sw-admin-subtabs">
        <button
          type="button"
          className={`sw-admin-subtab ${subTab === 'gemini' ? 'is-active' : ''}`}
          onClick={() => setSubTab('gemini')}
        >
          Google Gemini & Live Audio ({geminiProviders.length})
        </button>
        <button
          type="button"
          className={`sw-admin-subtab ${subTab === 'other' ? 'is-active' : ''}`}
          onClick={() => setSubTab('other')}
        >
          Qo‘shimcha Provayderlar & Telegram ({otherProviders.length})
        </button>
      </div>

      {/* Summary KPIs */}
      <div className="sw-admin-kpi-grid">
        <div className="sw-admin-kpi-card">
          <span className="sw-admin-kpi-label">Faol provayderlar</span>
          <span className="sw-admin-kpi-value">
            {data?.summary.active_providers ?? 0} / {data?.summary.total_providers ?? 4}
          </span>
          <span className="sw-admin-kpi-sub">Asosiy LLM: {data?.summary.llm_model ?? 'gemini'}</span>
        </div>
        <div className="sw-admin-kpi-card">
          <span className="sw-admin-kpi-label">Jami AI so‘rovlar</span>
          <span className="sw-admin-kpi-value">{data?.summary.total_requests ?? 0}</span>
          <span className="sw-admin-kpi-sub">Xatoliklar: {data?.summary.total_errors ?? 0}</span>
        </div>
        <div className="sw-admin-kpi-card">
          <span className="sw-admin-kpi-label">Qayd etilgan xarajat</span>
          <span className="sw-admin-kpi-value">${(data?.summary.total_cost_usd ?? 0).toFixed(4)}</span>
          <span className="sw-admin-kpi-sub">{formatUzs(data?.summary.total_cost_uzs ?? 0)}</span>
        </div>
        <div className="sw-admin-kpi-card">
          <span className="sw-admin-kpi-label">Telegram Admin Bot</span>
          <span className="sw-admin-kpi-value" style={{ fontSize: '1.15rem' }}>
            {data?.summary.admin_telegram_linked ? 'Ulangan' : 'Ulanmagan'}
          </span>
          <span className="sw-admin-kpi-sub">@{data?.summary.telegram_bot_username ?? 'bot'}</span>
        </div>
      </div>

      {/* Provider Keys Table */}
      <div className="sw-admin-table-wrap">
        <table className="sw-admin-table">
          <thead>
            <tr>
              <th>Provayder</th>
              <th>API Kalit (mask)</th>
              <th>Holat</th>
              <th>Toifa</th>
              <th>Limit / Texnologiya</th>
              <th>So‘rov / Xato</th>
              <th>Xarajat</th>
            </tr>
          </thead>
          <tbody>
            {loading && !data ? (
              <tr><td colSpan={7} style={{ padding: '1.5rem', textAlign: 'center' }}>Yuklanmoqda...</td></tr>
            ) : (subTab === 'gemini' ? geminiProviders : otherProviders).map((p) => (
              <tr key={p.id}>
                <td>
                  <div style={{ fontWeight: 700 }}>{p.name}</div>
                  <div className="xs muted">{p.role}</div>
                </td>
                <td className="font-mono xs">{p.masked_key}</td>
                <td>
                  <span className={`sw-admin-pill ${p.configured ? 'sw-admin-pill-green' : 'sw-admin-pill-slate'}`}>
                    {p.configured ? 'Faol' : 'Nofaol'}
                  </span>
                </td>
                <td>
                  <span className="sw-admin-pill sw-admin-pill-indigo">{p.tier_label}</span>
                </td>
                <td className="xs muted">{p.rate_limits}</td>
                <td className="font-mono xs">{p.requests} / {p.errors}</td>
                <td className="font-mono xs">${p.cost_usd.toFixed(4)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Controls Grid: AI Budget & Kill-Switch + Telegram Admin Invite */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
        <form onSubmit={(e) => void handleSaveControls(e)} className="panel stack-sm">
          <h3 className="section-heading">AI Byudjet & Bepul Limit Nazorati</h3>
          <div className="field">
            <label className="label" htmlFor="ai-budget-input">Kunlik byudjet (USD)</label>
            <input
              id="ai-budget-input"
              type="number"
              step="0.5"
              min="0"
              className="input"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="ai-free-limit-input">Bepul tarif kunlik AI limit</label>
            <input
              id="ai-free-limit-input"
              type="number"
              min="0"
              className="input"
              value={dailyLimit}
              onChange={(e) => setDailyLimit(e.target.value)}
            />
          </div>
          <label className="small" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={killSwitch}
              onChange={(e) => setKillSwitch(e.target.checked)}
            />
            Bepul tarif uchun AI kill-switch (favqulodda to‘xtatish)
          </label>
          <button type="submit" className="btn btn-primary btn-sm" disabled={saving} style={{ alignSelf: 'flex-start' }}>
            {saving ? 'Saqlanmoqda...' : 'Sozlamalarni saqlash'}
          </button>
        </form>

        <div className="panel stack-sm">
          <h3 className="section-heading">Telegram Admin Guruh/Chatni Ulash</h3>
          <p className="xs muted">
            Yangi to‘lov cheklari va B2B so‘rovlar Telegram’ga avtomatik tushishi uchun bir martalik 10 daqiqalik ulash kodini yarating.
          </p>
          <button type="button" className="btn btn-outline btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => void handleCreateTgInvite()}>
            Ulash kodini yaratish
          </button>
          {inviteCmd && (
            <div style={{ padding: '0.75rem', borderRadius: '10px', backgroundColor: 'var(--surface-alt)', fontFamily: 'var(--font-mono)', fontSize: '0.82rem', wordBreak: 'break-all' }}>
              {inviteCmd}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
