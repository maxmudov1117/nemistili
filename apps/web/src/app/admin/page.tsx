'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth/context';
import { useI18n } from '@/lib/i18n/context';
import {
  approveAdminReceipt,
  createAdminPlan,
  createAdminTest,
  fetchAdminAiControls,
  fetchAdminAnalytics,
  fetchAdminAuditLogs,
  fetchAdminLeads,
  fetchAdminPlans,
  fetchAdminReceipts,
  fetchAdminTests,
  fetchAdminUsers,
  rejectAdminReceipt,
  sendAdminBroadcast,
  triggerExamCountdownReminders,
  updateAdminAiControls,
  updateAdminLead,
  updateAdminPlan,
  updateAdminTest,
  updateAdminUserPlan,
  type AdminAiControls,
  type AdminAnalytics,
  type AdminAuditLog,
  type AdminTestItem,
  type AdminUserRecord,
  type B2bDemoLead,
  type BillingPlan,
  type BroadcastResult,
  type CefrLevel,
  type ExamModule,
  type ExamReminderResult,
  type PaymentReceipt,
} from '@/lib/api';

type AdminTab =
  | 'analytics'
  | 'receipts'
  | 'users'
  | 'cms'
  | 'plans'
  | 'broadcast'
  | 'ai_leads';

const ADMIN_TABS: { id: AdminTab; num: string; label: string }[] = [
  { id: 'analytics', num: '01', label: 'Statistika' },
  { id: 'receipts', num: '02', label: 'Cheklar' },
  { id: 'users', num: '03', label: 'Foydalanuvchilar' },
  { id: 'cms', num: '04', label: 'Testlar CMS' },
  { id: 'plans', num: '05', label: 'Tariflar' },
  { id: 'broadcast', num: '06', label: 'Broadcast' },
  { id: 'ai_leads', num: '07', label: 'AI & B2B' },
];

const BROADCAST_SEGMENTS = [
  { value: 'all', label: 'Barcha foydalanuvchilar' },
  { value: 'B1', label: 'B1 maqsadli guruh' },
  { value: 'B2', label: 'B2 maqsadli guruh' },
  { value: 'free', label: 'Bepul tarifdagilar' },
  { value: 'premium', label: 'Premium obunachilar' },
];

function formatDateShort(iso?: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('uz-UZ', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  } catch {
    return iso.slice(0, 10);
  }
}

function formatTashkentClock(now: Date): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Tashkent',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(now);
  } catch {
    return now.toISOString().slice(11, 19);
  }
}

function formatDeltaLabel(today: number, yesterday: number): { text: string; positive: boolean; neutral: boolean } {
  const diff = today - yesterday;
  if (diff === 0) {
    return { text: `kecha: ${yesterday}`, positive: false, neutral: true };
  }
  const pct = yesterday > 0 ? Math.round((diff / yesterday) * 100) : today > 0 ? 100 : 0;
  const sign = diff > 0 ? '+' : '';
  return {
    text: `${sign}${diff} (${sign}${pct}%) · kecha: ${yesterday}`,
    positive: diff > 0,
    neutral: false,
  };
}

export default function AdminPanelPage() {
  const { user, loading: authLoading } = useAuth();
  const { formatCurrencyUZS } = useI18n();

  const [activeTab, setActiveTab] = useState<AdminTab>('analytics');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [tashkentTime, setTashkentTime] = useState<string>('--:--:--');

  useEffect(() => {
    setTashkentTime(formatTashkentClock(new Date()));
    const timer = window.setInterval(() => {
      setTashkentTime(formatTashkentClock(new Date()));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Tab 1: Analytics
  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [reminderBusy, setReminderBusy] = useState(false);
  const [reminderResult, setReminderResult] = useState<ExamReminderResult | null>(null);

  // Tab 2: Receipts
  const [receiptFilter, setReceiptFilter] = useState<'pending' | 'all' | 'approved' | 'rejected'>('pending');
  const [receipts, setReceipts] = useState<PaymentReceipt[]>([]);
  const [receiptsLoading, setReceiptsLoading] = useState(false);
  const [rejectNotes, setRejectNotes] = useState<Record<string, string>>({});
  const [previewReceipt, setPreviewReceipt] = useState<PaymentReceipt | null>(null);
  const [receiptBusyId, setReceiptBusyId] = useState<string | null>(null);

  // Tab 3: Users
  const [userSearch, setUserSearch] = useState('');
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userPlanDraft, setUserPlanDraft] = useState<Record<string, string>>({});
  const [userBusyId, setUserBusyId] = useState<string | null>(null);

  // Tab 4: Tests CMS
  const [tests, setTests] = useState<AdminTestItem[]>([]);
  const [testsLoading, setTestsLoading] = useState(false);
  const [newTestModule, setNewTestModule] = useState<ExamModule>('sprechen');
  const [newTestLevel, setNewTestLevel] = useState<CefrLevel>('B1');
  const [newTestTitle, setNewTestTitle] = useState('');
  const [newTestPrompt, setNewTestPrompt] = useState('');
  const [newTestStatus, setNewTestStatus] = useState<'draft' | 'published'>('published');
  const [testSubmitting, setTestSubmitting] = useState(false);

  // Tab 5: Plans
  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const [plansLoading, setPlansLoading] = useState(false);
  const [planEdits, setPlanEdits] = useState<
    Record<string, { price_uzs: number; daily_ai_limit: string; speaking_minutes_limit: string; is_active: boolean }>
  >({});
  const [newPlanCode, setNewPlanCode] = useState('');
  const [newPlanName, setNewPlanName] = useState('');
  const [newPlanPrice, setNewPlanPrice] = useState('99000');
  const [newPlanDailyLimit, setNewPlanDailyLimit] = useState('30');
  const [newPlanSpeakingMin, setNewPlanSpeakingMin] = useState('120');
  const [planSubmitting, setPlanSubmitting] = useState(false);

  // Tab 6: Broadcast
  const [broadcastSegment, setBroadcastSegment] = useState('all');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [broadcastBusy, setBroadcastBusy] = useState(false);
  const [broadcastResult, setBroadcastResult] = useState<BroadcastResult | null>(null);

  // Tab 7: AI Controls & B2B Leads
  const [aiControls, setAiControls] = useState<AdminAiControls>({
    daily_budget_usd: 25,
    free_daily_limit: 3,
    free_ai_kill_switch: false,
  });
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSaving, setAiSaving] = useState(false);
  const [leads, setLeads] = useState<B2bDemoLead[]>([]);
  const [leadsLoading, setLeadsLoading] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [auditLogsLoading, setAuditLogsLoading] = useState(false);

  const isAdmin = Boolean(
    user?.roles?.some((r) => ['super_admin', 'content_editor', 'support'].includes(r))
  );

  const notify = (msg: string) => {
    setErrorMessage('');
    setStatusMessage(msg);
  };

  const notifyError = (err: unknown, fallback: string) => {
    setStatusMessage('');
    setErrorMessage(err instanceof Error ? err.message : fallback);
  };

  const loadAnalytics = useCallback(async () => {
    setAnalyticsLoading(true);
    try {
      const data = await fetchAdminAnalytics();
      setAnalytics(data);
    } catch (err) {
      notifyError(err, 'Analitika ma’lumotlarini yuklab bo‘lmadi.');
    } finally {
      setAnalyticsLoading(false);
    }
  }, []);

  const loadReceipts = useCallback(async (status: string) => {
    setReceiptsLoading(true);
    try {
      const list = await fetchAdminReceipts(status);
      setReceipts(list);
    } catch (err) {
      notifyError(err, 'To‘lov cheklarini yuklab bo‘lmadi.');
    } finally {
      setReceiptsLoading(false);
    }
  }, []);

  const loadPlans = useCallback(async () => {
    setPlansLoading(true);
    try {
      const list = await fetchAdminPlans();
      setPlans(list);
      const drafts: Record<
        string,
        { price_uzs: number; daily_ai_limit: string; speaking_minutes_limit: string; is_active: boolean }
      > = {};
      for (const p of list) {
        drafts[p.id] = {
          price_uzs: p.price_uzs,
          daily_ai_limit: p.daily_ai_limit != null ? String(p.daily_ai_limit) : '',
          speaking_minutes_limit:
            p.speaking_minutes_limit != null ? String(p.speaking_minutes_limit) : '',
          is_active: p.is_active,
        };
      }
      setPlanEdits(drafts);
    } catch (err) {
      notifyError(err, 'Tariflarni yuklab bo‘lmadi.');
    } finally {
      setPlansLoading(false);
    }
  }, []);

  const loadUsers = useCallback(async (q?: string) => {
    setUsersLoading(true);
    try {
      const list = await fetchAdminUsers(q);
      setUsers(list);
      const draft: Record<string, string> = {};
      for (const u of list) {
        draft[u.id] = u.plan_id || u.plan_code || 'free';
      }
      setUserPlanDraft(draft);
    } catch (err) {
      notifyError(err, 'Foydalanuvchilar ro‘yxatini yuklab bo‘lmadi.');
    } finally {
      setUsersLoading(false);
    }
  }, []);

  const loadTests = useCallback(async () => {
    setTestsLoading(true);
    try {
      const list = await fetchAdminTests();
      setTests(list);
    } catch (err) {
      notifyError(err, 'Testlar bazasini yuklab bo‘lmadi.');
    } finally {
      setTestsLoading(false);
    }
  }, []);

  const loadAiAndLeads = useCallback(async () => {
    setAiLoading(true);
    setLeadsLoading(true);
    setAuditLogsLoading(true);
    try {
      const [controlsRes, leadsRes, auditRes] = await Promise.allSettled([
        fetchAdminAiControls(),
        fetchAdminLeads(),
        fetchAdminAuditLogs(),
      ]);
      if (controlsRes.status === 'fulfilled') setAiControls(controlsRes.value);
      if (leadsRes.status === 'fulfilled') setLeads(leadsRes.value);
      if (auditRes.status === 'fulfilled') setAuditLogs(auditRes.value);
      if (
        controlsRes.status === 'rejected' &&
        leadsRes.status === 'rejected' &&
        auditRes.status === 'rejected'
      ) {
        notifyError(controlsRes.reason, 'AI nazorat, B2B so‘rovlari va audit logni yuklab bo‘lmadi.');
      }
    } finally {
      setAiLoading(false);
      setLeadsLoading(false);
      setAuditLogsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    if (activeTab === 'analytics') {
      void loadAnalytics();
    } else if (activeTab === 'receipts') {
      void loadReceipts(receiptFilter);
      if (!analytics) {
        void loadAnalytics();
      }
    } else if (activeTab === 'users') {
      void loadPlans();
      void loadUsers(userSearch);
    } else if (activeTab === 'cms') {
      void loadTests();
    } else if (activeTab === 'plans') {
      void loadPlans();
    } else if (activeTab === 'ai_leads') {
      void loadAiAndLeads();
    }
  }, [activeTab, isAdmin, receiptFilter, loadAnalytics, loadReceipts, loadPlans, loadUsers, loadTests, loadAiAndLeads]);

  // Access Guard
  if (authLoading) {
    return (
      <div className="container" style={{ paddingTop: '2.5rem', paddingBottom: '3rem' }}>
        <div className="stack-md" style={{ maxWidth: '540px' }}>
          <div className="skeleton" style={{ height: '16px', width: '160px' }} />
          <div className="skeleton" style={{ height: '40px', width: '100%' }} />
          <div className="skeleton" style={{ height: '120px', width: '100%' }} />
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="container" style={{ paddingTop: '3rem', paddingBottom: '4rem' }}>
        <section
          className="panel stack-md"
          style={{ maxWidth: '600px', marginInline: 'auto', borderLeft: '3px solid var(--accent)' }}
          aria-labelledby="admin-denied-title"
        >
          <span className="kicker kicker-accent">RUXSAT CHEKLANGAN · ADMIN PANEL</span>
          <h1 id="admin-denied-title" className="display-title">
            Admin huquqi talab qilinadi
          </h1>
          <p className="small muted">
            Ushbu bo‘lim faqat tizim administratorlari, kontent muharrirlari va qo‘llab-quvvatlash
            jamoasi uchun ochiq. Iltimos, administrator huquqiga ega Google hisobingiz orqali tizimga
            kiring.
          </p>
          <div className="row-wrap">
            <Link href="/auth?next=/admin" className="btn btn-primary">
              Admin hisobi bilan kirish
            </Link>
            <Link href="/" className="btn btn-outline">
              Bosh sahifaga qaytish
            </Link>
          </div>
        </section>
      </div>
    );
  }

  // Handlers
  const handleTriggerReminders = async () => {
    setReminderBusy(true);
    try {
      const res = await triggerExamCountdownReminders();
      setReminderResult(res);
      notify(
        `Imtihon eslatmalari yuborildi: ${res.sent} muvaffaqiyatli / ${res.targeted} jami.`
      );
    } catch (err) {
      notifyError(err, 'Imtihon eslatmalarini yuborishda xatolik yuz berdi.');
    } finally {
      setReminderBusy(false);
    }
  };

  const handleApproveReceipt = async (receiptId: string) => {
    setReceiptBusyId(receiptId);
    try {
      await approveAdminReceipt(receiptId);
      notify('Chek tasdiqlandi va foydalanuvchi tarifi avtomatik faollashtirildi.');
      await loadReceipts(receiptFilter);
    } catch (err) {
      notifyError(err, 'Chekni tasdiqlab bo‘lmadi.');
    } finally {
      setReceiptBusyId(null);
    }
  };

  const handleRejectReceipt = async (receiptId: string) => {
    const reason = (rejectNotes[receiptId] || '').trim();
    if (!reason) {
      setErrorMessage('Rad etish sababini kiriting.');
      return;
    }
    setReceiptBusyId(receiptId);
    try {
      await rejectAdminReceipt(receiptId, reason);
      notify('Chek rad etildi va foydalanuvchiga xabar yuborildi.');
      await loadReceipts(receiptFilter);
    } catch (err) {
      notifyError(err, 'Chekni rad etib bo‘lmadi.');
    } finally {
      setReceiptBusyId(null);
    }
  };

  const handleUpdateUserPlan = async (userId: string) => {
    const planId = userPlanDraft[userId];
    if (!planId) return;
    setUserBusyId(userId);
    try {
      await updateAdminUserPlan(userId, planId);
      notify('Foydalanuvchi tarifi muvaffaqiyatli yangilandi.');
      await loadUsers(userSearch);
    } catch (err) {
      notifyError(err, 'Tarifni yangilab bo‘lmadi.');
    } finally {
      setUserBusyId(null);
    }
  };

  const handleCreateTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTestTitle.trim() || !newTestPrompt.trim()) {
      setErrorMessage('Sarlavha va nemischa matn/savol kiritilishi shart.');
      return;
    }
    setTestSubmitting(true);
    try {
      await createAdminTest({
        module: newTestModule,
        level: newTestLevel,
        title: newTestTitle.trim(),
        prompt_de: newTestPrompt.trim(),
        status: newTestStatus,
      });
      setNewTestTitle('');
      setNewTestPrompt('');
      notify('Yangi test topshirig‘i CMS bazasiga qo‘shildi.');
      await loadTests();
    } catch (err) {
      notifyError(err, 'Test topshirig‘ini yaratib bo‘lmadi.');
    } finally {
      setTestSubmitting(false);
    }
  };

  const handleToggleTestStatus = async (item: AdminTestItem) => {
    const nextStatus = item.status === 'published' ? 'draft' : 'published';
    try {
      await updateAdminTest(item.id, { status: nextStatus });
      notify(`Test holati "${nextStatus}" ga o‘zgartirildi.`);
      await loadTests();
    } catch (err) {
      notifyError(err, 'Test holatini yangilab bo‘lmadi.');
    }
  };

  const handleSavePlan = async (planId: string) => {
    const draft = planEdits[planId];
    if (!draft) return;
    try {
      await updateAdminPlan(planId, {
        price_uzs: Number(draft.price_uzs) || 0,
        daily_ai_limit: draft.daily_ai_limit !== '' ? Number(draft.daily_ai_limit) : null,
        speaking_minutes_limit:
          draft.speaking_minutes_limit !== '' ? Number(draft.speaking_minutes_limit) : null,
        is_active: draft.is_active,
      });
      notify('Tarif parametrlari jonli yangilandi.');
      await loadPlans();
    } catch (err) {
      notifyError(err, 'Tarifni saqlab bo‘lmadi.');
    }
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlanName.trim() || !newPlanCode.trim()) {
      setErrorMessage('Tarif kodi va nomi kiritilishi shart.');
      return;
    }
    setPlanSubmitting(true);
    try {
      await createAdminPlan({
        code: newPlanCode.trim().toLowerCase(),
        name: newPlanName.trim(),
        price_uzs: Number(newPlanPrice) || 0,
        daily_ai_limit: newPlanDailyLimit ? Number(newPlanDailyLimit) : null,
        speaking_minutes_limit: newPlanSpeakingMin ? Number(newPlanSpeakingMin) : null,
        is_active: true,
      });
      setNewPlanCode('');
      setNewPlanName('');
      notify('Yangi tarif yaratildi.');
      await loadPlans();
    } catch (err) {
      notifyError(err, 'Yangi tarif yaratib bo‘lmadi.');
    } finally {
      setPlanSubmitting(false);
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastMessage.trim()) {
      setErrorMessage('Xabar matnini kiriting.');
      return;
    }
    setBroadcastBusy(true);
    try {
      const res = await sendAdminBroadcast(broadcastSegment, broadcastMessage.trim());
      setBroadcastResult(res);
      notify(`Telegram xabari yuborildi: ${res.sent} / ${res.targeted}.`);
    } catch (err) {
      notifyError(err, 'Telegram broadcast yuborishda xatolik.');
    } finally {
      setBroadcastBusy(false);
    }
  };

  const handleSaveAiControls = async (overrideKillSwitch?: boolean) => {
    setAiSaving(true);
    try {
      const nextPayload: Partial<AdminAiControls> = {
        daily_budget_usd: Number(aiControls.daily_budget_usd) || 0,
        free_daily_limit: Number(aiControls.free_daily_limit) || 0,
        free_ai_kill_switch:
          overrideKillSwitch !== undefined ? overrideKillSwitch : aiControls.free_ai_kill_switch,
      };
      const updated = await updateAdminAiControls(nextPayload);
      setAiControls(updated);
      notify(
        updated.free_ai_kill_switch
          ? 'Bepul AI Kill Switch YOQILDI — bepul foydalanuvchilar uchun AI cheklandi.'
          : 'AI nazorat sozlamalari saqlandi.'
      );
    } catch (err) {
      notifyError(err, 'AI nazorat sozlamalarini saqlab bo‘lmadi.');
    } finally {
      setAiSaving(false);
    }
  };

  const handleLeadStatusChange = async (
    leadId: string,
    status: 'new' | 'contacted' | 'closed'
  ) => {
    try {
      await updateAdminLead(leadId, status);
      notify('B2B so‘rov holati yangilandi.');
      setLeads((prev) => prev.map((l) => (l.id === leadId ? { ...l, status } : l)));
    } catch (err) {
      notifyError(err, 'So‘rov holatini yangilab bo‘lmadi.');
    }
  };

  // Chart calculations (14-day SVG bar chart)
  const series = (analytics?.daily_series ?? []).slice(-14);
  const maxRevenue = Math.max(1, ...series.map((d) => d.revenue_uzs));
  const maxActive = Math.max(1, ...series.map((d) => d.active_users));

  return (
    <div className="container stack-lg" style={{ paddingTop: '2rem', paddingBottom: '3.5rem' }}>
      <header className="row-between rule-b" style={{ paddingBottom: '1.25rem', gap: '1rem', flexWrap: 'wrap' }}>
        <div className="stack-xs">
          <div className="row-wrap" style={{ alignItems: 'center', gap: '0.625rem' }}>
            <span className="kicker kicker-accent">SPRACHWERK · ADMIN SUITE</span>
            <span
              className="tag font-mono"
              style={{ borderColor: 'var(--success)', color: 'var(--success)' }}
            >
              Tizim onlayn
            </span>
          </div>
          <h1 className="display-title">Admin Panel</h1>
          <span className="xs muted font-mono">{user?.email || user?.full_name}</span>
        </div>
        <div className="row-wrap" style={{ alignItems: 'center', gap: '0.5rem' }}>
          <div
            className="surface rule-all font-mono small"
            style={{ padding: '0.45rem 0.75rem', borderRadius: '4px' }}
            aria-label="Toshkent vaqti"
          >
            <strong style={{ color: 'var(--ink)' }}>{tashkentTime}</strong>{' '}
            <span className="muted">Toshkent (UTC+5)</span>
          </div>
          {(user?.roles ?? []).map((r) => (
            <span key={r} className="tag tag-dark font-mono">
              {r}
            </span>
          ))}
        </div>
      </header>

      {/* Status & Error Live Region */}
      {(statusMessage || errorMessage) && (
        <div
          className={errorMessage ? 'banner-reconnect' : 'disclaimer-bar'}
          role={errorMessage ? 'alert' : 'status'}
          aria-live="polite"
        >
          <span className="small" style={{ fontWeight: 500 }}>
            {errorMessage || statusMessage}
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setStatusMessage('');
              setErrorMessage('');
            }}
          >
            Yopish
          </button>
        </div>
      )}

      {/* 7-Tab Swiss Navigation */}
      <div className="tabs-bar" role="tablist" aria-label="Admin bo‘limlari">
        {ADMIN_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`admin-tab-${tab.id}`}
            aria-selected={activeTab === tab.id}
            aria-controls={`admin-panel-${tab.id}`}
            className="tab-btn"
            onClick={() => {
              setActiveTab(tab.id);
              setStatusMessage('');
              setErrorMessage('');
            }}
          >
            <span className="muted" style={{ marginRight: '0.35rem' }}>
              {tab.num}
            </span>
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: STATISTIKA VA ANALITIKA */}
      {activeTab === 'analytics' && (
        <section
          id="admin-panel-analytics"
          role="tabpanel"
          aria-labelledby="admin-tab-analytics"
          className="stack-lg"
        >
          <div className="row-between">
            <h2 className="section-heading">Statistika va Analitika</h2>
            <div className="row-wrap">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => void loadAnalytics()}
                disabled={analyticsLoading}
              >
                Yangilash
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleTriggerReminders}
                disabled={reminderBusy}
              >
                {reminderBusy ? 'Yuborilmoqda...' : 'Imtihon eslatmalarini yuborish'}
              </button>
            </div>
          </div>

          {reminderResult && (
            <div className="panel row-between" role="status" aria-live="polite">
              <span className="kicker">IMTIHON ESLATMALARI NATIJASI</span>
              <div className="row-wrap font-mono small">
                <span>Jami: {reminderResult.targeted}</span>
                <span>Yuborildi: {reminderResult.sent}</span>
                <span>Xato: {reminderResult.failed}</span>
              </div>
            </div>
          )}

          {analyticsLoading && !analytics ? (
            <div className="grid-12" style={{ gap: '1rem' }}>
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="col-6 skeleton" style={{ height: '92px' }} />
              ))}
            </div>
          ) : (
            <>
              {/* Bugun (Toshkent vaqti UTC+5) Comparison KPI Row */}
              <div className="stack-sm">
                <div className="row-between">
                  <span className="kicker kicker-accent">BUGUN (TOSHKENT VAQTI UTC+5)</span>
                  <span className="xs muted font-mono">Kechaga nisbatan real vaqt taqqoslovi</span>
                </div>
                <div
                  className="grid-12"
                  style={{
                    gap: '1px',
                    backgroundColor: 'var(--rule)',
                    border: '1px solid var(--rule)',
                  }}
                >
                  {[
                    {
                      label: "Ro'yxatdan o'tish (bugun)",
                      value: String(analytics?.new_users_today ?? 0),
                      delta: formatDeltaLabel(
                        analytics?.new_users_today ?? 0,
                        analytics?.new_users_yesterday ?? 0
                      ),
                    },
                    {
                      label: 'Mashqlar / AI sessiya (bugun)',
                      value: String(analytics?.attempts_today ?? 0),
                      delta: formatDeltaLabel(
                        analytics?.attempts_today ?? 0,
                        analytics?.attempts_yesterday ?? 0
                      ),
                    },
                    {
                      label: "To'lovlar soni (bugun)",
                      value: String(analytics?.payments_today ?? 0),
                      delta: formatDeltaLabel(
                        analytics?.payments_today ?? 0,
                        analytics?.payments_yesterday ?? 0
                      ),
                    },
                    {
                      label: 'Tushum (bugun)',
                      value: formatCurrencyUZS(analytics?.daily_revenue_uzs ?? 0),
                      delta: {
                        text: `kecha: ${formatCurrencyUZS(analytics?.yesterday_revenue_uzs ?? 0)}`,
                        positive:
                          (analytics?.daily_revenue_uzs ?? 0) >
                          (analytics?.yesterday_revenue_uzs ?? 0),
                        neutral:
                          (analytics?.daily_revenue_uzs ?? 0) ===
                          (analytics?.yesterday_revenue_uzs ?? 0),
                      },
                      accent: true,
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="col-3 stack-xs"
                      style={{ backgroundColor: 'var(--surface)', padding: '1.125rem' }}
                    >
                      <span className="xs muted">{item.label}</span>
                      <span
                        className="font-mono"
                        style={{
                          fontSize: '1.5rem',
                          fontWeight: 600,
                          color: item.accent ? 'var(--accent)' : 'var(--ink)',
                        }}
                      >
                        {item.value}
                      </span>
                      <span
                        className="xs font-mono"
                        style={{
                          color: item.delta.neutral
                            ? 'var(--ink-muted)'
                            : item.delta.positive
                              ? 'var(--success)'
                              : 'var(--accent)',
                        }}
                      >
                        {item.delta.text}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Saytga kirgan foydalanuvchilar */}
              <div className="stack-sm">
                <div className="row-between">
                  <span className="kicker">SAYTGA KIRGAN FOYDALANUVCHILAR (TOSHKENT VAQTI)</span>
                  <span className="xs muted font-mono">
                    Premium: {analytics?.premium_users ?? 0} · Bepul: {analytics?.free_users ?? 0}
                  </span>
                </div>
                <div
                  className="grid-12"
                  style={{
                    gap: '1px',
                    backgroundColor: 'var(--rule)',
                    border: '1px solid var(--rule)',
                  }}
                >
                  {[
                    {
                      label: 'Bugun (DAU)',
                      value: String(analytics?.dau ?? 0),
                      sub: formatDeltaLabel(analytics?.dau ?? 0, analytics?.dau_yesterday ?? 0).text,
                    },
                    {
                      label: 'Kecha',
                      value: String(analytics?.dau_yesterday ?? 0),
                      sub: `Oxirgi 7 kun: ${analytics?.active_users_7d ?? 0}`,
                    },
                    {
                      label: 'Shu oy (MAU)',
                      value: String(analytics?.mau ?? 0),
                      sub: `Yangi (30 kun): ${analytics?.new_users_month ?? 0}`,
                    },
                    {
                      label: 'Jami foydalanuvchilar',
                      value: String(analytics?.total_users ?? 0),
                      sub: `Jami mashqlar: ${analytics?.total_attempts ?? 0}`,
                    },
                  ].map((card) => (
                    <div
                      key={card.label}
                      className="col-3 stack-xs"
                      style={{ backgroundColor: 'var(--surface)', padding: '1.125rem' }}
                    >
                      <span className="xs muted">{card.label}</span>
                      <span className="font-mono" style={{ fontSize: '1.5rem', fontWeight: 600 }}>
                        {card.value}
                      </span>
                      <span className="xs muted font-mono">{card.sub}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Hairline KPI Grid (Finance & AI) */}
              <div
                className="grid-12"
                style={{
                  gap: '1px',
                  backgroundColor: 'var(--rule)',
                  border: '1px solid var(--rule)',
                }}
              >
                {[
                  {
                    label: 'Oylik tushum (UZS)',
                    value: formatCurrencyUZS(analytics?.monthly_revenue_uzs ?? 0),
                    accent: true,
                  },
                  {
                    label: 'Jami tushum (UZS)',
                    value: formatCurrencyUZS(analytics?.total_revenue_uzs ?? 0),
                  },
                  {
                    label: 'Kutilayotgan cheklar',
                    value: String(analytics?.pending_receipts ?? 0),
                    accent: (analytics?.pending_receipts ?? 0) > 0,
                  },
                  {
                    label: 'Bugungi AI xarajat (USD)',
                    value: `$${(analytics?.ai_cost_today_usd ?? 0).toFixed(4)}`,
                  },
                  {
                    label: 'Bugungi AI tokenlar',
                    value: (analytics?.ai_tokens_today ?? 0).toLocaleString('en-US'),
                  },
                  {
                    label: "Tasdiqlangan to'lovlar",
                    value: String(analytics?.approved_payments_count ?? 0),
                  },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="col-4 stack-xs"
                    style={{ backgroundColor: 'var(--surface)', padding: '1.125rem' }}
                  >
                    <span className="kicker">{kpi.label}</span>
                    <span
                      className="font-mono"
                      style={{
                        fontSize: '1.375rem',
                        fontWeight: 600,
                        color: kpi.accent ? 'var(--accent)' : 'var(--ink)',
                      }}
                    >
                      {kpi.value}
                    </span>
                  </div>
                ))}
              </div>

              {/* 14-Day Pure SVG Bar Charts */}
              <div className="grid-12" style={{ gap: '1.25rem' }}>
                <div className="col-6 panel stack-sm">
                  <div className="row-between rule-b" style={{ paddingBottom: '0.5rem' }}>
                    <span className="kicker">14 KUNLIK TUSHUM (UZS)</span>
                    <span className="font-mono xs muted">
                      MAX: {formatCurrencyUZS(maxRevenue)}
                    </span>
                  </div>
                  {series.length === 0 ? (
                    <p className="small muted">Hozircha 14 kunlik tushum ma’lumoti yo‘q.</p>
                  ) : (
                    <svg
                      viewBox={`0 0 ${series.length * 36} 140`}
                      width="100%"
                      height="160"
                      role="img"
                      aria-label="14 kunlik tushum grafigi"
                    >
                      {series.map((d, idx) => {
                        const h = Math.max(3, Math.round((d.revenue_uzs / maxRevenue) * 100));
                        const x = idx * 36 + 6;
                        const y = 112 - h;
                        return (
                          <g key={d.date || idx}>
                            <rect
                              x={x}
                              y={y}
                              width="22"
                              height={h}
                              fill={d.revenue_uzs > 0 ? 'var(--accent)' : 'var(--rule)'}
                            />
                            <text
                              x={x + 11}
                              y="130"
                              textAnchor="middle"
                              fontSize="8"
                              fill="var(--ink-muted)"
                              fontFamily="var(--font-mono)"
                            >
                              {(d.date || '').slice(5)}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  )}
                </div>

                <div className="col-6 panel stack-sm">
                  <div className="row-between rule-b" style={{ paddingBottom: '0.5rem' }}>
                    <span className="kicker">14 KUNLIK FAOLLIK (DAU)</span>
                    <span className="font-mono xs muted">MAX: {maxActive}</span>
                  </div>
                  {series.length === 0 ? (
                    <p className="small muted">Hozircha faollik ma’lumoti yo‘q.</p>
                  ) : (
                    <svg
                      viewBox={`0 0 ${series.length * 36} 140`}
                      width="100%"
                      height="160"
                      role="img"
                      aria-label="14 kunlik faollik grafigi"
                    >
                      {series.map((d, idx) => {
                        const h = Math.max(3, Math.round((d.active_users / maxActive) * 100));
                        const x = idx * 36 + 6;
                        const y = 112 - h;
                        return (
                          <g key={d.date || idx}>
                            <rect
                              x={x}
                              y={y}
                              width="22"
                              height={h}
                              fill={d.active_users > 0 ? 'var(--ink)' : 'var(--rule)'}
                            />
                            <text
                              x={x + 11}
                              y="130"
                              textAnchor="middle"
                              fontSize="8"
                              fill="var(--ink-muted)"
                              fontFamily="var(--font-mono)"
                            >
                              {(d.date || '').slice(5)}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  )}
                </div>
              </div>
            </>
          )}
        </section>
      )}

      {/* TAB 2: TO‘LOVLAR VA CHEKLAR */}
      {activeTab === 'receipts' && (
        <section
          id="admin-panel-receipts"
          role="tabpanel"
          aria-labelledby="admin-tab-receipts"
          className="stack-lg"
        >
          {/* Finance Summary Cards */}
          <div
            className="grid-12"
            style={{
              gap: '1px',
              backgroundColor: 'var(--rule)',
              border: '1px solid var(--rule)',
            }}
          >
            <div className="col-6 stack-xs" style={{ backgroundColor: 'var(--surface)', padding: '1.25rem' }}>
              <span className="kicker">TASDIQLANGAN TO‘LOVLAR SONI</span>
              <span className="font-mono" style={{ fontSize: '1.75rem', fontWeight: 600 }}>
                {analytics?.approved_payments_count ?? 0}
              </span>
            </div>
            <div className="col-6 stack-xs" style={{ backgroundColor: 'var(--surface)', padding: '1.25rem' }}>
              <span className="kicker">JAMI TUSHUM</span>
              <span
                className="font-mono"
                style={{ fontSize: '1.75rem', fontWeight: 600, color: 'var(--accent)' }}
              >
                {formatCurrencyUZS(analytics?.total_revenue_uzs ?? 0)}
              </span>
            </div>
          </div>

          {/* Haqiqiy to'lov qilgan mijozlar (Top to'lovchilar) */}
          <div className="stack-sm">
            <div className="row-between">
              <div className="stack-xs">
                <h2 className="section-heading">Haqiqiy to‘lov qilgan mijozlar (Top to‘lovchilar)</h2>
                <span className="xs muted">
                  Tasdiqlangan cheklar va obuna to‘lovlari bo‘yicha reyting
                </span>
              </div>
              <span className="tag font-mono" style={{ borderColor: 'var(--success)', color: 'var(--success)' }}>
                Jami: {formatCurrencyUZS(analytics?.total_revenue_uzs ?? 0)}
              </span>
            </div>

            {(analytics?.top_payers ?? []).length === 0 ? (
              <div className="panel">
                <p className="small muted">Hozircha tasdiqlangan to‘lov qilgan mijozlar mavjud emas.</p>
              </div>
            ) : (
              <div className="table-wrap surface rule-all">
                <table className="swiss-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Mijoz</th>
                      <th>Email / Telegram</th>
                      <th>To‘lovlar</th>
                      <th>Jami summa</th>
                      <th>Sotib olingan xizmat</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(analytics?.top_payers ?? []).map((payer, idx) => (
                      <tr key={payer.user_id || idx}>
                        <td className="font-mono muted">{idx + 1}</td>
                        <td style={{ fontWeight: 600 }}>{payer.full_name}</td>
                        <td className="font-mono xs muted">{payer.email}</td>
                        <td className="font-mono" style={{ color: 'var(--accent)', fontWeight: 600 }}>
                          {payer.payments_count}
                        </td>
                        <td className="font-mono" style={{ color: 'var(--success)', fontWeight: 600 }}>
                          {formatCurrencyUZS(payer.total_uzs)}
                        </td>
                        <td>
                          <div className="row-wrap" style={{ gap: '0.4rem', alignItems: 'center' }}>
                            <span className="tag font-mono xs">{payer.provider}</span>
                            <span className="small">{payer.services}</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="row-between">
            <h2 className="section-heading">To‘lov cheklari (Tasdiqlash navbati)</h2>
            <div className="lang-switch" role="group" aria-label="Chek holati filtri">
              {(
                [
                  { id: 'pending', label: 'Kutilayotgan' },
                  { id: 'all', label: 'Barchasi' },
                  { id: 'approved', label: 'Tasdiqlangan' },
                  { id: 'rejected', label: 'Rad etilgan' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className="lang-btn"
                  style={{ padding: '0 0.75rem' }}
                  aria-pressed={receiptFilter === f.id}
                  onClick={() => setReceiptFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {receiptsLoading ? (
            <div className="skeleton" style={{ height: '160px', width: '100%' }} />
          ) : receipts.length === 0 ? (
            <div className="panel">
              <p className="small muted">Tanlangan filtr bo‘yicha to‘lov cheklari topilmadi.</p>
            </div>
          ) : (
            <div className="table-wrap surface rule-all">
              <table className="swiss-table">
                <thead>
                  <tr>
                    <th>Foydalanuvchi</th>
                    <th>Tarif / Summa</th>
                    <th>Sana / Izoh</th>
                    <th>Holat</th>
                    <th>Chek</th>
                    <th>Amallar</th>
                  </tr>
                </thead>
                <tbody>
                  {receipts.map((rec) => (
                    <tr key={rec.id}>
                      <td>
                        <div className="stack-xs">
                          <span style={{ fontWeight: 500 }}>
                            {rec.user_name || rec.user_email || rec.user_id || 'Foydalanuvchi'}
                          </span>
                          <span className="xs muted font-mono">
                            {rec.user_email || (rec.user_telegram_id ? `TG #${rec.user_telegram_id}` : '')}
                          </span>
                        </div>
                      </td>
                      <td>
                        <div className="stack-xs">
                          <span style={{ fontWeight: 500 }}>{rec.plan_name || rec.plan_code || rec.plan_id}</span>
                          <span className="font-mono xs">{formatCurrencyUZS(rec.amount_uzs)}</span>
                        </div>
                      </td>
                      <td>
                        <div className="stack-xs">
                          <span className="font-mono xs">{formatDateShort(rec.created_at)}</span>
                          {rec.note && <span className="xs muted">{rec.note}</span>}
                          {rec.admin_note && (
                            <span className="xs" style={{ color: 'var(--accent)' }}>
                              Admin: {rec.admin_note}
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <span
                          className={`tag font-mono ${
                            rec.status === 'approved'
                              ? 'tag-dark'
                              : rec.status === 'rejected'
                                ? 'tag-accent'
                                : ''
                          }`}
                        >
                          {rec.status === 'pending'
                            ? 'KUTILMOQDA'
                            : rec.status === 'approved'
                              ? 'TASDIQLANDI'
                              : 'RAD ETILDI'}
                        </span>
                      </td>
                      <td>
                        {rec.receipt_url ? (
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => setPreviewReceipt(rec)}
                          >
                            Ko‘rish
                          </button>
                        ) : (
                          <span className="xs muted">—</span>
                        )}
                      </td>
                      <td>
                        {rec.status === 'pending' ? (
                          <div className="stack-xs" style={{ minWidth: '210px' }}>
                            <button
                              type="button"
                              className="btn btn-dark btn-sm"
                              disabled={receiptBusyId === rec.id}
                              onClick={() => void handleApproveReceipt(rec.id)}
                            >
                              Tasdiqlash
                            </button>
                            <div className="row-wrap" style={{ gap: '0.35rem' }}>
                              <input
                                type="text"
                                className="input"
                                style={{ minHeight: '34px', padding: '0.25rem 0.5rem', flex: 1 }}
                                placeholder="Rad etish sababi..."
                                value={rejectNotes[rec.id] || ''}
                                onChange={(e) =>
                                  setRejectNotes((prev) => ({ ...prev, [rec.id]: e.target.value }))
                                }
                              />
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                disabled={receiptBusyId === rec.id}
                                onClick={() => void handleRejectReceipt(rec.id)}
                              >
                                Rad etish
                              </button>
                            </div>
                          </div>
                        ) : (
                          <span className="xs muted font-mono">
                            {formatDateShort(rec.reviewed_at)}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Receipt Preview Modal */}
          {previewReceipt && (
            <div
              className="modal-backdrop"
              role="dialog"
              aria-modal="true"
              aria-label="To‘lov cheki ko‘rinishi"
              onClick={() => setPreviewReceipt(null)}
            >
              <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
                <div className="row-between rule-b" style={{ paddingBottom: '0.75rem' }}>
                  <span className="kicker">TO‘LOV CHEKI · {formatCurrencyUZS(previewReceipt.amount_uzs)}</span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setPreviewReceipt(null)}
                  >
                    Yopish
                  </button>
                </div>
                {previewReceipt.receipt_url && (
                  previewReceipt.receipt_url.toLowerCase().includes('.pdf') ? (
                    <a
                      href={previewReceipt.receipt_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-outline"
                    >
                      PDF chekni yangi oynada ochish
                    </a>
                  ) : (
                    <img
                      src={previewReceipt.receipt_url}
                      alt="To‘lov cheki"
                      style={{
                        width: '100%',
                        height: 'auto',
                        border: '1px solid var(--rule)',
                        borderRadius: 'var(--radius)',
                      }}
                    />
                  )
                )}
                <div className="stack-xs xs muted">
                  <span>Foydalanuvchi: {previewReceipt.user_name || previewReceipt.user_email}</span>
                  <span>Tarif: {previewReceipt.plan_name || previewReceipt.plan_code}</span>
                  {previewReceipt.note && <span>Izoh: {previewReceipt.note}</span>}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 3: FOYDALANUVCHILAR VA FAOLLIK */}
      {activeTab === 'users' && (
        <section
          id="admin-panel-users"
          role="tabpanel"
          aria-labelledby="admin-tab-users"
          className="stack-md"
        >
          <div className="row-between">
            <h2 className="section-heading">Foydalanuvchilar va faollik</h2>
            <form
              className="row-wrap"
              style={{ gap: '0.5rem' }}
              onSubmit={(e) => {
                e.preventDefault();
                void loadUsers(userSearch);
              }}
            >
              <input
                type="search"
                className="input"
                style={{ width: '260px', minHeight: '38px' }}
                placeholder="Ism, email yoki Telegram ID..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
              />
              <button type="submit" className="btn btn-dark btn-sm">
                Qidirish
              </button>
            </form>
          </div>

          {usersLoading ? (
            <div className="skeleton" style={{ height: '180px', width: '100%' }} />
          ) : (
            <div className="table-wrap surface rule-all">
              <table className="swiss-table">
                <thead>
                  <tr>
                    <th>Foydalanuvchi</th>
                    <th>Maqsad / Imtihon</th>
                    <th>Oxirgi mashq</th>
                    <th>Aktiv tarif</th>
                    <th>Tarifni o‘zgartirish</th>
                  </tr>
                </thead>
                <tbody>
                  {users.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="small muted">
                        Foydalanuvchilar topilmadi.
                      </td>
                    </tr>
                  ) : (
                    users.map((u) => (
                      <tr key={u.id}>
                        <td>
                          <div className="stack-xs">
                            <span style={{ fontWeight: 500 }}>{u.full_name || 'Nomsiz'}</span>
                            <span className="xs muted font-mono">
                              {u.email || (u.telegram_id ? `TG #${u.telegram_id}` : u.id.slice(0, 8))}
                            </span>
                          </div>
                        </td>
                        <td className="font-mono xs">
                          <div>{u.target_cefr_level || 'B1'}</div>
                          <div className="muted">{formatDateShort(u.target_exam_date)}</div>
                        </td>
                        <td className="font-mono xs">
                          {u.last_attempt_score != null ? (
                            <div>
                              {(u.last_attempt_module || '').toUpperCase()} · {u.last_attempt_score}/100
                            </div>
                          ) : (
                            <div className="muted">Hali mashq yo‘q</div>
                          )}
                          <div className="muted">{formatDateShort(u.last_attempt_at)}</div>
                        </td>
                        <td>
                          <span className="tag font-mono">{u.plan_name || u.plan_code}</span>
                        </td>
                        <td>
                          <div className="row-wrap" style={{ gap: '0.4rem' }}>
                            <select
                              className="select"
                              style={{ minHeight: '36px', width: '150px', padding: '0.25rem 0.5rem' }}
                              value={userPlanDraft[u.id] || ''}
                              onChange={(e) =>
                                setUserPlanDraft((prev) => ({ ...prev, [u.id]: e.target.value }))
                              }
                            >
                              {plans.length > 0 ? (
                                plans.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.name}
                                  </option>
                                ))
                              ) : (
                                <>
                                  <option value="free">Bepul</option>
                                  <option value="premium">Premium</option>
                                  <option value="b2b">B2B</option>
                                </>
                              )}
                            </select>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              disabled={userBusyId === u.id}
                              onClick={() => void handleUpdateUserPlan(u.id)}
                            >
                              Saqlash
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 4: TESTLAR CMS (KODSIZ) */}
      {activeTab === 'cms' && (
        <section
          id="admin-panel-cms"
          role="tabpanel"
          aria-labelledby="admin-tab-cms"
          className="grid-12"
          style={{ gap: '1.5rem' }}
        >
          <div className="col-5 panel stack-md">
            <span className="kicker kicker-accent">YANGI TOPSHIRIQ QO‘SHISH</span>
            <form onSubmit={handleCreateTest} className="stack-sm">
              <div className="grid-12" style={{ gap: '0.75rem' }}>
                <div className="col-6 field">
                  <label htmlFor="cms-module" className="label">
                    Modul
                  </label>
                  <select
                    id="cms-module"
                    className="select"
                    value={newTestModule}
                    onChange={(e) => setNewTestModule(e.target.value as ExamModule)}
                  >
                    <option value="sprechen">Sprechen</option>
                    <option value="schreiben">Schreiben</option>
                    <option value="lesen">Lesen</option>
                    <option value="horen">Hören</option>
                  </select>
                </div>
                <div className="col-6 field">
                  <label htmlFor="cms-level" className="label">
                    Daraja (CEFR)
                  </label>
                  <select
                    id="cms-level"
                    className="select"
                    value={newTestLevel}
                    onChange={(e) => setNewTestLevel(e.target.value as CefrLevel)}
                  >
                    <option value="A1">A1</option>
                    <option value="A2">A2</option>
                    <option value="B1">B1</option>
                    <option value="B2">B2</option>
                    <option value="C1">C1</option>
                  </select>
                </div>
              </div>

              <div className="field">
                <label htmlFor="cms-title" className="label">
                  Sarlavha
                </label>
                <input
                  id="cms-title"
                  type="text"
                  className="input"
                  value={newTestTitle}
                  onChange={(e) => setNewTestTitle(e.target.value)}
                  placeholder="Masalan: B1 Teil 1 — Gemeinsam etwas planen"
                />
              </div>

              <div className="field">
                <label htmlFor="cms-prompt" className="label">
                  Nemischa matn / savol (DE)
                </label>
                <textarea
                  id="cms-prompt"
                  lang="de"
                  className="textarea"
                  style={{ minHeight: '130px' }}
                  value={newTestPrompt}
                  onChange={(e) => setNewTestPrompt(e.target.value)}
                  placeholder="Sie möchten am Wochenende mit Ihrem Kurs einen Ausflug machen..."
                />
              </div>

              <div className="field">
                <label htmlFor="cms-status" className="label">
                  Holati
                </label>
                <select
                  id="cms-status"
                  className="select"
                  value={newTestStatus}
                  onChange={(e) => setNewTestStatus(e.target.value as 'draft' | 'published')}
                >
                  <option value="published">Published (Faol)</option>
                  <option value="draft">Draft (Qoralama)</option>
                </select>
              </div>

              <button type="submit" className="btn btn-primary" disabled={testSubmitting}>
                {testSubmitting ? 'Saqlanmoqda...' : 'Testni saqlash'}
              </button>
            </form>
          </div>

          <div className="col-7 stack-sm">
            <div className="row-between">
              <h2 className="section-heading">Mavjud test topshiriqlari ({tests.length})</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => void loadTests()}>
                Yangilash
              </button>
            </div>
            {testsLoading ? (
              <div className="skeleton" style={{ height: '180px', width: '100%' }} />
            ) : tests.length === 0 ? (
              <div className="panel">
                <p className="small muted">Hozircha CMS topshiriqlari qo‘shilmagan.</p>
              </div>
            ) : (
              <div className="stack-sm">
                {tests.map((item) => (
                  <article key={item.id} className="panel stack-xs">
                    <div className="row-between">
                      <div className="row-wrap" style={{ gap: '0.4rem' }}>
                        <span className="tag font-mono">{item.module.toUpperCase()}</span>
                        <span className="tag font-mono">{item.level}</span>
                        <span
                          className={`tag font-mono ${
                            item.status === 'published' ? 'tag-dark' : ''
                          }`}
                        >
                          {item.status.toUpperCase()}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => void handleToggleTestStatus(item)}
                      >
                        {item.status === 'published' ? 'Draft qilish' : 'Publish qilish'}
                      </button>
                    </div>
                    <h3 style={{ fontSize: '1rem', fontWeight: 600 }}>{item.title}</h3>
                    <p lang="de" className="small muted">
                      {item.prompt_de}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* TAB 5: TARIFLAR VA NARXLAR */}
      {activeTab === 'plans' && (
        <section
          id="admin-panel-plans"
          role="tabpanel"
          aria-labelledby="admin-tab-plans"
          className="stack-lg"
        >
          <div className="row-between">
            <h2 className="section-heading">Tariflar va narxlar</h2>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void loadPlans()}>
              Yangilash
            </button>
          </div>

          {plansLoading ? (
            <div className="skeleton" style={{ height: '160px', width: '100%' }} />
          ) : (
            <div className="table-wrap surface rule-all">
              <table className="swiss-table">
                <thead>
                  <tr>
                    <th>Tarif</th>
                    <th>Narx (UZS)</th>
                    <th>Kunlik AI limit</th>
                    <th>Sprechen (daq)</th>
                    <th>Aktiv</th>
                    <th>Saqlash</th>
                  </tr>
                </thead>
                <tbody>
                  {plans.map((plan) => {
                    const draft = planEdits[plan.id] || {
                      price_uzs: plan.price_uzs,
                      daily_ai_limit: plan.daily_ai_limit != null ? String(plan.daily_ai_limit) : '',
                      speaking_minutes_limit:
                        plan.speaking_minutes_limit != null ? String(plan.speaking_minutes_limit) : '',
                      is_active: plan.is_active,
                    };
                    return (
                      <tr key={plan.id}>
                        <td>
                          <div className="stack-xs">
                            <span style={{ fontWeight: 600 }}>{plan.name}</span>
                            <span className="font-mono xs muted">{plan.code}</span>
                          </div>
                        </td>
                        <td>
                          <input
                            type="number"
                            className="input font-mono"
                            style={{ width: '140px', minHeight: '36px' }}
                            value={draft.price_uzs}
                            onChange={(e) =>
                              setPlanEdits((prev) => ({
                                ...prev,
                                [plan.id]: { ...draft, price_uzs: Number(e.target.value) },
                              }))
                            }
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            className="input font-mono"
                            style={{ width: '100px', minHeight: '36px' }}
                            value={draft.daily_ai_limit}
                            onChange={(e) =>
                              setPlanEdits((prev) => ({
                                ...prev,
                                [plan.id]: { ...draft, daily_ai_limit: e.target.value },
                              }))
                            }
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            className="input font-mono"
                            style={{ width: '100px', minHeight: '36px' }}
                            value={draft.speaking_minutes_limit}
                            onChange={(e) =>
                              setPlanEdits((prev) => ({
                                ...prev,
                                [plan.id]: { ...draft, speaking_minutes_limit: e.target.value },
                              }))
                            }
                          />
                        </td>
                        <td>
                          <input
                            type="checkbox"
                            aria-label={`${plan.name} aktiv holati`}
                            checked={draft.is_active}
                            onChange={(e) =>
                              setPlanEdits((prev) => ({
                                ...prev,
                                [plan.id]: { ...draft, is_active: e.target.checked },
                              }))
                            }
                          />
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => void handleSavePlan(plan.id)}
                          >
                            Saqlash
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Create New Plan */}
          <form onSubmit={handleCreatePlan} className="panel stack-md">
            <span className="kicker kicker-accent">YANGI TARIF YARATISH</span>
            <div className="grid-12" style={{ gap: '0.75rem' }}>
              <div className="col-4 field">
                <label htmlFor="new-plan-code" className="label">
                  Kod (masalan: pro_b2)
                </label>
                <input
                  id="new-plan-code"
                  type="text"
                  className="input font-mono"
                  value={newPlanCode}
                  onChange={(e) => setNewPlanCode(e.target.value)}
                  placeholder="pro_b2"
                />
              </div>
              <div className="col-4 field">
                <label htmlFor="new-plan-name" className="label">
                  Tarif nomi
                </label>
                <input
                  id="new-plan-name"
                  type="text"
                  className="input"
                  value={newPlanName}
                  onChange={(e) => setNewPlanName(e.target.value)}
                  placeholder="Intensiv B2"
                />
              </div>
              <div className="col-4 field">
                <label htmlFor="new-plan-price" className="label">
                  Narx (UZS)
                </label>
                <input
                  id="new-plan-price"
                  type="number"
                  className="input font-mono"
                  value={newPlanPrice}
                  onChange={(e) => setNewPlanPrice(e.target.value)}
                />
              </div>
              <div className="col-6 field">
                <label htmlFor="new-plan-ai" className="label">
                  Kunlik AI limit
                </label>
                <input
                  id="new-plan-ai"
                  type="number"
                  className="input font-mono"
                  value={newPlanDailyLimit}
                  onChange={(e) => setNewPlanDailyLimit(e.target.value)}
                />
              </div>
              <div className="col-6 field">
                <label htmlFor="new-plan-speak" className="label">
                  Oylik Sprechen (daqiqa)
                </label>
                <input
                  id="new-plan-speak"
                  type="number"
                  className="input font-mono"
                  value={newPlanSpeakingMin}
                  onChange={(e) => setNewPlanSpeakingMin(e.target.value)}
                />
              </div>
            </div>
            <div>
              <button type="submit" className="btn btn-primary" disabled={planSubmitting}>
                {planSubmitting ? 'Yaratilmoqda...' : 'Tarif yaratish'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* TAB 6: TELEGRAM BROADCAST */}
      {activeTab === 'broadcast' && (
        <section
          id="admin-panel-broadcast"
          role="tabpanel"
          aria-labelledby="admin-tab-broadcast"
          className="grid-12"
          style={{ gap: '1.5rem' }}
        >
          <form onSubmit={handleSendBroadcast} className="col-7 panel stack-md">
            <span className="kicker kicker-accent">TELEGRAM OMMAVIY XABAR (BROADCAST)</span>
            <div className="field">
              <label htmlFor="bc-segment" className="label">
                Auditoriya segmenti
              </label>
              <select
                id="bc-segment"
                className="select"
                value={broadcastSegment}
                onChange={(e) => setBroadcastSegment(e.target.value)}
              >
                {BROADCAST_SEGMENTS.map((seg) => (
                  <option key={seg.value} value={seg.value}>
                    {seg.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="bc-msg" className="label">
                Xabar matni
              </label>
              <textarea
                id="bc-msg"
                className="textarea"
                value={broadcastMessage}
                onChange={(e) => setBroadcastMessage(e.target.value)}
                placeholder="Assalomu alaykum! Yangi B1/B2 Sprechen imtihon mavzulari qo‘shildi..."
              />
              <span className="xs muted font-mono">{broadcastMessage.length} belgi</span>
            </div>

            <div>
              <button type="submit" className="btn btn-primary" disabled={broadcastBusy}>
                {broadcastBusy ? 'Yuborilmoqda...' : 'Telegram orqali yuborish'}
              </button>
            </div>
          </form>

          <div className="col-5 panel stack-md">
            <span className="kicker">YETKAZISH STATISTIKASI</span>
            {broadcastResult ? (
              <div className="stack-sm font-mono">
                <div className="row-between rule-b" style={{ paddingBottom: '0.5rem' }}>
                  <span className="muted">Tanlangan (Targeted)</span>
                  <strong>{broadcastResult.targeted}</strong>
                </div>
                <div className="row-between rule-b" style={{ paddingBottom: '0.5rem' }}>
                  <span className="muted">Yuborildi (Sent)</span>
                  <strong>{broadcastResult.sent}</strong>
                </div>
                <div className="row-between">
                  <span className="muted">Xatolik (Failed)</span>
                  <strong style={{ color: broadcastResult.failed > 0 ? 'var(--accent)' : 'var(--ink)' }}>
                    {broadcastResult.failed}
                  </strong>
                </div>
              </div>
            ) : (
              <p className="small muted">
                Xabar yuborilgandan so‘ng Telegram bot yetkazish natijalari (targeted / sent /
                failed) shu yerda ko‘rinadi.
              </p>
            )}
          </div>
        </section>
      )}

      {/* TAB 7: AI NAZORAT (KILL SWITCH) & B2B SO‘ROVLAR */}
      {activeTab === 'ai_leads' && (
        <section
          id="admin-panel-ai_leads"
          role="tabpanel"
          aria-labelledby="admin-tab-ai_leads"
          className="stack-lg"
        >
          {/* AI Kill Switch Panel */}
          <div
            className="panel stack-md"
            style={{
              borderLeft: aiControls.free_ai_kill_switch
                ? '4px solid var(--accent)'
                : '1px solid var(--rule)',
            }}
          >
            <div className="row-between rule-b" style={{ paddingBottom: '0.75rem' }}>
              <div className="stack-xs">
                <span className="kicker kicker-accent">AI XARAJAT NAZORATI · KILL SWITCH</span>
                <h2 className="section-heading">Kunlik byudjet va bepul tarif cheklovi</h2>
              </div>
              <span
                className={`tag font-mono ${
                  aiControls.free_ai_kill_switch ? 'tag-accent' : 'tag-dark'
                }`}
              >
                {aiControls.free_ai_kill_switch ? 'KILL SWITCH: FAOL' : 'TIZIM: NORMAL'}
              </span>
            </div>

            {aiLoading ? (
              <div className="skeleton" style={{ height: '80px', width: '100%' }} />
            ) : (
              <div className="grid-12" style={{ gap: '1rem', alignItems: 'end' }}>
                <div className="col-4 field">
                  <label htmlFor="ai-budget" className="label">
                    Kunlik byudjet limiti (USD)
                  </label>
                  <input
                    id="ai-budget"
                    type="number"
                    step="0.5"
                    className="input font-mono"
                    value={aiControls.daily_budget_usd}
                    onChange={(e) =>
                      setAiControls((prev) => ({
                        ...prev,
                        daily_budget_usd: Number(e.target.value),
                      }))
                    }
                  />
                </div>
                <div className="col-4 field">
                  <label htmlFor="ai-free-limit" className="label">
                    Bepul kunlik AI limit
                  </label>
                  <input
                    id="ai-free-limit"
                    type="number"
                    className="input font-mono"
                    value={aiControls.free_daily_limit}
                    onChange={(e) =>
                      setAiControls((prev) => ({
                        ...prev,
                        free_daily_limit: Number(e.target.value),
                      }))
                    }
                  />
                </div>
                <div className="col-4 row-wrap" style={{ gap: '0.5rem' }}>
                  <button
                    type="button"
                    className="btn btn-outline"
                    disabled={aiSaving}
                    onClick={() => void handleSaveAiControls()}
                  >
                    Limitlarni saqlash
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={aiSaving}
                    onClick={() => void handleSaveAiControls(!aiControls.free_ai_kill_switch)}
                  >
                    {aiControls.free_ai_kill_switch
                      ? 'Bepul AI Kill Switch O‘chirish'
                      : 'Bepul AI Kill Switch'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* B2B Demo Leads Table */}
          <div className="stack-sm">
            <div className="row-between">
              <h2 className="section-heading">B2B Demo so‘rovlari ({leads.length})</h2>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => void loadAiAndLeads()}
              >
                Yangilash
              </button>
            </div>
            {leadsLoading ? (
              <div className="skeleton" style={{ height: '140px', width: '100%' }} />
            ) : (
              <div className="table-wrap surface rule-all">
                <table className="swiss-table">
                  <thead>
                    <tr>
                      <th>Tashkilot / Maktab</th>
                      <th>Mas’ul shaxs</th>
                      <th>Telefon</th>
                      <th>O‘quvchilar</th>
                      <th>Sana</th>
                      <th>Holat</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leads.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="small muted">
                          Hozircha B2B demo so‘rovlari yo‘q.
                        </td>
                      </tr>
                    ) : (
                      leads.map((lead) => (
                        <tr key={lead.id}>
                          <td style={{ fontWeight: 500 }}>{lead.organization}</td>
                          <td>{lead.full_name}</td>
                          <td className="font-mono small">{lead.phone}</td>
                          <td className="small muted">{lead.student_count_band || '—'}</td>
                          <td className="font-mono xs muted">{formatDateShort(lead.created_at)}</td>
                          <td>
                            <select
                              className="select font-mono"
                              style={{ minHeight: '34px', width: '130px', padding: '0.2rem 0.5rem' }}
                              value={lead.status}
                              onChange={(e) =>
                                void handleLeadStatusChange(
                                  lead.id,
                                  e.target.value as 'new' | 'contacted' | 'closed'
                                )
                              }
                            >
                              <option value="new">NEW</option>
                              <option value="contacted">CONTACTED</option>
                              <option value="closed">CLOSED</option>
                            </select>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Immutable Admin Audit Log Table */}
          <div className="stack-sm">
            <div className="row-between">
              <div className="stack-xs">
                <span className="kicker">XAVFSIZLIK · O‘ZGARMAS JURNAL</span>
                <h2 className="section-heading">Audit Log ({auditLogs.length})</h2>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => void loadAiAndLeads()}
                disabled={auditLogsLoading}
              >
                Yangilash
              </button>
            </div>
            {auditLogsLoading ? (
              <div className="skeleton" style={{ height: '140px', width: '100%' }} />
            ) : (
              <div className="table-wrap surface rule-all">
                <table className="swiss-table">
                  <thead>
                    <tr>
                      <th>Vaqt</th>
                      <th>Amal (action)</th>
                      <th>Administrator (actor_user_id)</th>
                      <th>Obyekt (target_type)</th>
                      <th>Tafsilotlar (details)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="small muted">
                          Hozircha audit log yozuvlari topilmadi.
                        </td>
                      </tr>
                    ) : (
                      auditLogs.map((entry) => {
                        const detailsEntries = Object.entries(entry.details_json || {});
                        return (
                          <tr key={entry.id}>
                            <td className="font-mono xs muted" style={{ whiteSpace: 'nowrap' }}>
                              {entry.created_at
                                ? new Date(entry.created_at).toLocaleString('uz-UZ', {
                                    year: 'numeric',
                                    month: '2-digit',
                                    day: '2-digit',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })
                                : '—'}
                            </td>
                            <td>
                              <span className="tag font-mono">{entry.action}</span>
                            </td>
                            <td className="font-mono xs" title={entry.actor_user_id}>
                              {entry.actor_user_id ? `${entry.actor_user_id.slice(0, 8)}…` : '—'}
                            </td>
                            <td className="font-mono xs">
                              <div>{entry.target_type || '—'}</div>
                              {entry.target_id && (
                                <div className="muted">{entry.target_id.slice(0, 12)}</div>
                              )}
                            </td>
                            <td className="font-mono xs muted" style={{ maxWidth: '34ch', wordBreak: 'break-word' }}>
                              {detailsEntries.length > 0
                                ? detailsEntries
                                    .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
                                    .join(' · ')
                                : '—'}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
