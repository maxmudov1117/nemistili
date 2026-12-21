'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  createAdminWeeklyNews,
  fetchAdminBroadcastHistory,
  fetchAdminBroadcastReach,
  fetchAdminWeeklyNews,
  sendAdminBroadcastV2,
  triggerExamCountdownReminders,
  type BroadcastCampaignRecord,
  type WeeklyNewsRecord,
} from '@/lib/api';

interface AdminBroadcastTabProps {
  initialSegment?: string;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

const SEGMENTS = [
  { value: 'all', label: 'Barcha faol foydalanuvchilar' },
  { value: 'inactive', label: '1-mashqni tugatmaganlar (Aktivlashmaganlar)' },
  { value: 'has_telegram', label: 'Faqat Telegram ulanganlar' },
  { value: 'has_email', label: 'Faqat Email borlar' },
  { value: 'premium', label: 'Pullik obunachilar (Premium)' },
  { value: 'free', label: 'Bepul tarifdagilar (Free)' },
  { value: 'b1', label: 'B1 maqsadli guruh' },
  { value: 'b2', label: 'B2 maqsadli guruh' },
];

export function AdminBroadcastTab({ initialSegment = 'all', onNotify, onError }: AdminBroadcastTabProps) {
  const [subTab, setSubTab] = useState<'compose' | 'history'>('compose');
  const [channel, setChannel] = useState<'telegram' | 'email' | 'both'>('telegram');
  const [segment, setSegment] = useState(initialSegment);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkText, setLinkText] = useState('Ochish');
  const [reach, setReach] = useState({ total: 0, email_count: 0, telegram_count: 0 });
  const [sending, setSending] = useState(false);

  const [history, setHistory] = useState<BroadcastCampaignRecord[]>([]);
  const [newsList, setNewsList] = useState<WeeklyNewsRecord[]>([]);
  const [newsTitle, setNewsTitle] = useState('');
  const [newsSummary, setNewsSummary] = useState('');
  const [newsUrl, setNewsUrl] = useState('');
  const [newsBtnText, setNewsBtnText] = useState('Sinab ko‘rish');
  const [remBusy, setRemBusy] = useState(false);

  useEffect(() => {
    setSegment(initialSegment);
  }, [initialSegment]);

  const loadReach = useCallback(async () => {
    try {
      setReach(await fetchAdminBroadcastReach(segment));
    } catch {
      // ignore transient reach fetch errors
    }
  }, [segment]);

  const loadHistoryAndNews = useCallback(async () => {
    try {
      const [hRes, nRes] = await Promise.all([
        fetchAdminBroadcastHistory(),
        fetchAdminWeeklyNews(),
      ]);
      setHistory(hRes);
      setNewsList(nRes);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Tarixni yuklab bo‘lmadi.');
    }
  }, [onError]);

  useEffect(() => {
    void loadReach();
  }, [loadReach]);

  useEffect(() => {
    void loadHistoryAndNews();
  }, [loadHistoryAndNews]);

  const handleSend = async (testOnly: boolean) => {
    if (!message.trim()) {
      onError('Xabar matnini kiriting.');
      return;
    }
    setSending(true);
    try {
      const res = await sendAdminBroadcastV2({
        segment,
        channel,
        title,
        message,
        link_url: linkUrl || undefined,
        link_text: linkText || undefined,
        test_only: testOnly,
      });
      onNotify(
        testOnly
          ? 'Sinov xabari yuborildi (test campaign qayd etildi).'
          : `Kampaniya yuborildi: ${res.sent} muvaffaqiyatli, ${res.failed} xato (jami ${res.targeted}).`
      );
      if (!testOnly) {
        setTitle(''); setMessage(''); setLinkUrl('');
      }
      await loadHistoryAndNews();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Yuborishda xatolik.');
    } finally {
      setSending(false);
    }
  };

  const handleAddNews = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createAdminWeeklyNews({
        title: newsTitle,
        summary: newsSummary,
        link_url: newsUrl || undefined,
        link_text: newsBtnText || undefined,
      });
      setNewsTitle(''); setNewsSummary(''); setNewsUrl('');
      onNotify('Haftalik yangilik qo‘shildi.');
      await loadHistoryAndNews();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Yangilik qo‘shib bo‘lmadi.');
    }
  };

  const handleReminders = async () => {
    setRemBusy(true);
    try {
      const res = await triggerExamCountdownReminders();
      onNotify(`Imtihon eslatmalari: ${res.sent} / ${res.targeted} yuborildi.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Eslatma yuborib bo‘lmadi.');
    } finally {
      setRemBusy(false);
    }
  };

  return (
    <div className="stack-md">
      {/* Automated Exam Reminders + Weekly News */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
        <div className="panel stack-sm">
          <h3 className="section-heading">Avtomatik Imtihon Eslatmalari</h3>
          <p className="xs muted">
            Telegram ulangan va imtihon sanasi yaqinlashgan foydalanuvchilarga bir bosishda kunlik mashq eslatmasini yuboring.
          </p>
          <button type="button" className="btn btn-outline btn-sm" style={{ alignSelf: 'flex-start' }} disabled={remBusy} onClick={() => void handleReminders()}>
            {remBusy ? 'Yuborilmoqda...' : 'Eslatmalarni yuborish'}
          </button>
        </div>

        <form onSubmit={(e) => void handleAddNews(e)} className="panel stack-xs">
          <h3 className="section-heading">Haftalik xatga yangilik qo‘shish</h3>
          <input className="input" style={{ minHeight: '38px' }} required placeholder="Sarlavha (masalan: Yangi AI Audio-Orb)" value={newsTitle} onChange={(e) => setNewsTitle(e.target.value)} />
          <textarea className="textarea" style={{ minHeight: '64px' }} required placeholder="Qisqa matn (1–3 jumla)" value={newsSummary} onChange={(e) => setNewsSummary(e.target.value)} />
          <div className="row-wrap" style={{ gap: '0.45rem' }}>
            <input className="input" style={{ flex: 1, minHeight: '36px' }} placeholder="https://..." value={newsUrl} onChange={(e) => setNewsUrl(e.target.value)} />
            <input className="input" style={{ maxWidth: '140px', minHeight: '36px' }} placeholder="Tugma matni" value={newsBtnText} onChange={(e) => setNewsBtnText(e.target.value)} />
            <button type="submit" className="btn btn-primary btn-sm">Qo‘shish</button>
          </div>
          {newsList.length > 0 && (
            <div className="xs muted" style={{ paddingTop: '0.25rem' }}>Oxirgi yangiliklar: {newsList.slice(0, 2).map((n) => n.title).join(' · ')}</div>
          )}
        </form>
      </div>

      {/* Broadcast Composer / History Sub-tabs */}
      <div className="sw-admin-subtabs">
        <button type="button" className={`sw-admin-subtab ${subTab === 'compose' ? 'is-active' : ''}`} onClick={() => setSubTab('compose')}>
          Yangi xabar
        </button>
        <button type="button" className={`sw-admin-subtab ${subTab === 'history' ? 'is-active' : ''}`} onClick={() => setSubTab('history')}>
          Yuborilganlar tarixi ({history.length})
        </button>
      </div>

      {subTab === 'compose' ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
          <div className="panel stack-sm">
            <div className="field">
              <label className="label">1. Yuborish kanali</label>
              <div className="sw-admin-filter-row">
                {(['telegram', 'email', 'both'] as const).map((ch) => (
                  <button key={ch} type="button" className={`sw-admin-date-btn ${channel === ch ? 'is-active' : ''}`} onClick={() => setChannel(ch)}>
                    {ch === 'telegram' ? 'Telegram Bot' : ch === 'email' ? 'Email' : 'Ikkalasi (Email + Bot)'}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label className="label">2. Auditoriya</label>
              <select className="select" value={segment} onChange={(e) => setSegment(e.target.value)}>
                {SEGMENTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </div>

            <div className="field">
              <label className="label">3. Sarlavha</label>
              <input className="input" placeholder="Masalan: Bugungi nemis speaking challengi" value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>

            <div className="field">
              <label className="label">Xabar matni ({message.length}/4000)</label>
              <textarea className="textarea" style={{ minHeight: '120px' }} maxLength={4000} placeholder="Salom! Bugun Max bilan 5 daqiqalik jonli suhbat qiling..." value={message} onChange={(e) => setMessage(e.target.value)} />
            </div>

            <div className="row-wrap" style={{ gap: '0.5rem' }}>
              <input className="input" style={{ flex: 1, minHeight: '38px' }} placeholder="Havola (ixtiyoriy): https://..." value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} />
              <input className="input" style={{ maxWidth: '150px', minHeight: '38px' }} placeholder="Tugma matni" value={linkText} onChange={(e) => setLinkText(e.target.value)} />
            </div>

            <div className="row-wrap" style={{ gap: '0.6rem', paddingTop: '0.35rem' }}>
              <button type="button" className="btn btn-outline btn-sm" disabled={sending} onClick={() => void handleSend(true)}>
                O‘zimga sinov xabari
              </button>
              <button type="button" className="btn btn-primary btn-sm" disabled={sending} onClick={() => void handleSend(false)}>
                {sending ? 'Yuborilmoqda...' : 'Kampaniyani yuborish'}
              </button>
            </div>
          </div>

          {/* Live Reach + Preview */}
          <div className="stack-sm">
            <div className="panel stack-xs">
              <span className="sw-admin-kpi-label">Qamrov (Live Reach)</span>
              <div className="row-between">
                <span>Mos kelganlar</span>
                <strong className="font-mono">{reach.total} ta</strong>
              </div>
              <div className="row-between xs muted">
                <span>Telegram ulangan</span>
                <span className="font-mono">{reach.telegram_count} ta</span>
              </div>
              <div className="row-between xs muted">
                <span>Email mavjud</span>
                <span className="font-mono">{reach.email_count} ta</span>
              </div>
            </div>

            <div className="panel stack-xs" style={{ backgroundColor: 'var(--surface-alt)' }}>
              <span className="sw-admin-kpi-label">Jonli ko‘rinish (Preview)</span>
              <strong className="small">{title || 'doycha Xabarnoma'}</strong>
              <p className="small" style={{ whiteSpace: 'pre-wrap', margin: 0 }}>
                {message || 'Xabar matni shu yerda ko‘rinadi...'}
              </p>
              {linkUrl && (
                <span className="sw-admin-pill sw-admin-pill-indigo" style={{ alignSelf: 'flex-start', marginTop: '0.35rem' }}>
                  {linkText || 'Ochish'} →
                </span>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="panel stack-sm">
          <div className="row-between">
            <h3 className="section-heading">Yuborilgan kampaniyalar</h3>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => void loadHistoryAndNews()}>Yangilash</button>
          </div>
          <div className="stack-sm">
            {history.length === 0 ? (
              <p className="small muted">Hozircha yuborilgan kampaniyalar yo‘q.</p>
            ) : history.map((c) => (
              <div key={c.id} className="sw-admin-kpi-card" style={{ backgroundColor: 'var(--surface-alt)' }}>
                <div className="row-between">
                  <div className="row-wrap" style={{ gap: '0.45rem' }}>
                    <strong className="small">{c.title || 'Sarlavhasiz kampaniya'}</strong>
                    <span className="sw-admin-pill sw-admin-pill-indigo">{c.channel}</span>
                    <span className="sw-admin-pill sw-admin-pill-slate">{c.segment}</span>
                    {c.is_test && <span className="sw-admin-pill sw-admin-pill-amber">TEST</span>}
                  </div>
                  <span className="font-mono xs muted">{c.created_at.slice(0, 16).replace('T', ' ')}</span>
                </div>
                <p className="xs" style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{c.message}</p>
                <div className="row-wrap font-mono xs muted" style={{ gap: '1rem' }}>
                  <span>Qamrov: {c.targeted}</span>
                  <span>Yetkazildi: {c.sent}</span>
                  <span>Xato: {c.failed}</span>
                  <span>Admin: {c.actor_name}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
