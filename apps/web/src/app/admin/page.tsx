'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/auth/context';
import { useI18n } from '@/lib/i18n/context';
import { fetchAdminOverview, updateAdminSelf, type AdminOverviewData } from '@/lib/api';
import { AdminOverviewTab } from '@/components/admin/AdminOverviewTab';
import { AdminSessionsTab } from '@/components/admin/AdminSessionsTab';
import { AdminApiKeysTab } from '@/components/admin/AdminApiKeysTab';
import { AdminUsersTab } from '@/components/admin/AdminUsersTab';
import { AdminAnalyticsTab } from '@/components/admin/AdminAnalyticsTab';
import { AdminFinanceTab } from '@/components/admin/AdminFinanceTab';
import { AdminSafetyTab } from '@/components/admin/AdminSafetyTab';
import { AdminHealthTab } from '@/components/admin/AdminHealthTab';
import { AdminBroadcastTab } from '@/components/admin/AdminBroadcastTab';
import { AdminCmsTab } from '@/components/admin/AdminCmsTab';
import { AdminPasswordForm } from '@/components/admin/AdminPasswordForm';
import { AdminPasswordGate } from '@/components/admin/AdminPasswordGate';
import { ADMIN_PASSWORD_COPY } from '@/lib/i18n/adminPasswordCopy';
import type { AuthUser } from '@/lib/api';

type AdminTab =
  | 'overview'
  | 'sessions'
  | 'apikeys'
  | 'users'
  | 'analytics'
  | 'finance'
  | 'cms'
  | 'safety'
  | 'health'
  | 'broadcast';

const VALID_TABS: { id: AdminTab; label: string }[] = [
  { id: 'overview', label: 'Umumiy' },
  { id: 'sessions', label: 'Sessiyalar & Xarajatlar' },
  { id: 'apikeys', label: 'API Kalitlar' },
  { id: 'users', label: 'Foydalanuvchilar' },
  { id: 'analytics', label: 'Analitika & Voronka' },
  { id: 'finance', label: 'To‘lovlar & Moliya' },
  { id: 'cms', label: 'Testlar CMS' },
  { id: 'safety', label: 'Xavfsizlik & Qoidalar' },
  { id: 'health', label: 'Tizim Salomatligi' },
  { id: 'broadcast', label: 'Xabarnomalar' },
];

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

function isAdminUser(user: AuthUser | null): boolean {
  return Boolean(user?.roles?.some((r) => ['super_admin', 'content_editor', 'support'].includes(r)));
}

function AdminSuiteInner() {
  const { user, loading: authLoading, logout, refreshUser } = useAuth();
  const { formatCurrencyUZS, locale } = useI18n();
  const [passwordOpen, setPasswordOpen] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();

  const tabParam = searchParams.get('tab') as AdminTab | null;
  const activeTab: AdminTab =
    tabParam && VALID_TABS.some((t) => t.id === tabParam) ? tabParam : 'overview';

  const [clock, setClock] = useState('--:--:--');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [inspectSessionId, setInspectSessionId] = useState<string | null>(null);
  const [broadcastPresetSegment, setBroadcastPresetSegment] = useState('all');

  // Admin self-edit modal
  const [profileOpen, setProfileOpen] = useState(false);
  const [selfName, setSelfName] = useState('');
  const [selfEmail, setSelfEmail] = useState('');
  const [selfPhone, setSelfPhone] = useState('');
  const [selfSaving, setSelfSaving] = useState(false);

  const isAdmin = isAdminUser(user);

  useEffect(() => {
    setClock(formatTashkentClock(new Date()));
    const id = window.setInterval(() => setClock(formatTashkentClock(new Date())), 1000);
    return () => window.clearInterval(id);
  }, []);

  const notify = useCallback((msg: string) => {
    setErrorMsg('');
    setStatusMsg(msg);
  }, []);

  const notifyError = useCallback((msg: string) => {
    setStatusMsg('');
    setErrorMsg(msg);
  }, []);

  const switchTab = useCallback(
    (next: AdminTab) => {
      setErrorMsg('');
      setStatusMsg('');
      router.replace(next === 'overview' ? '/admin' : `/admin?tab=${next}`, { scroll: false });
    },
    [router]
  );

  const loadOverview = useCallback(async () => {
    if (!isAdmin) return;
    setOverviewLoading(true);
    try {
      setOverview(await fetchAdminOverview(30, false));
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Statistikani yuklab bo‘lmadi.');
    } finally {
      setOverviewLoading(false);
    }
  }, [isAdmin, notifyError]);

  useEffect(() => {
    if (isAdmin && activeTab === 'overview') {
      void loadOverview();
    }
  }, [isAdmin, activeTab, loadOverview]);

  const handleOpenSelfModal = () => {
    setSelfName(user?.full_name || '');
    setSelfEmail(user?.email || '');
    setSelfPhone(user?.phone || '');
    setProfileOpen(true);
  };

  const handleSaveSelf = async (e: React.FormEvent) => {
    e.preventDefault();
    setSelfSaving(true);
    try {
      await updateAdminSelf({
        full_name: selfName,
        email: selfEmail || undefined,
        phone: selfPhone || undefined,
      });
      await refreshUser();
      setProfileOpen(false);
      notify('Administrator ma’lumotlari yangilandi.');
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Yangilab bo‘lmadi.');
    } finally {
      setSelfSaving(false);
    }
  };

  if (authLoading) {
    return (
      <div className="container sw-admin-shell">
        <div className="skeleton" style={{ height: '92px', borderRadius: '22px' }} />
        <div className="skeleton" style={{ height: '320px', borderRadius: '18px' }} />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="container" style={{ paddingBlock: '4rem', maxWidth: '520px' }}>
        <div className="panel stack-md" style={{ textAlign: 'center', alignItems: 'center' }}>
          <h1 className="font-serif" style={{ fontSize: '1.6rem', fontWeight: 800 }}>Tizimga kiring</h1>
          <p className="small muted">Admin panelga kirish uchun administrator hisobingiz bilan kiring.</p>
          <Link href="/auth?next=/admin" className="btn btn-primary">Kirish sahifasiga o‘tish</Link>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="container" style={{ paddingBlock: '4rem', maxWidth: '520px' }}>
        <div className="panel stack-md" style={{ textAlign: 'center', alignItems: 'center' }}>
          <h1 className="font-serif" style={{ fontSize: '1.5rem', fontWeight: 800 }}>Ruxsat cheklangan</h1>
          <p className="small muted">Bu sahifa faqat doycha administratorlari uchun ochiq.</p>
          <Link href="/" className="btn btn-outline">Bosh sahifaga qaytish</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container sw-admin-shell">
      {/* Persistent Top Banner */}
      <header className="sw-admin-banner">
        <div className="stack-xs">
          <div className="row-wrap" style={{ gap: '0.65rem' }}>
            <h1 className="font-serif" style={{ fontSize: '1.35rem', fontWeight: 800, margin: 0, color: '#FFFFFF' }}>
              doycha Admin Suite
            </h1>
            <span
              className="font-mono"
              style={{
                padding: '0.18rem 0.55rem',
                borderRadius: '999px',
                backgroundColor: 'rgba(129, 140, 248, 0.25)',
                color: '#E0E7FF',
                fontSize: '0.7rem',
                fontWeight: 700,
              }}
            >
              v2.0 Pro
            </span>
            <span className="sw-admin-online-pill">
              <span className="sw-admin-online-dot" aria-hidden="true" />
              Tizim onlayn
            </span>
          </div>
          <div className="row-wrap font-mono xs" style={{ color: 'rgba(226, 232, 240, 0.82)', gap: '0.8rem' }}>
            <span>{user.email || user.phone || user.full_name}</span>
            <span>·</span>
            <span>{clock} · Toshkent (UTC+5)</span>
          </div>
        </div>

        <div className="row-wrap" style={{ gap: '0.5rem' }}>
          <button type="button" className="sw-admin-banner-btn" onClick={handleOpenSelfModal}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="8" cy="15" r="4" />
              <path d="M10.85 12.15 19 4" />
              <path d="m18 5 2 2" />
              <path d="m15 8 2 2" />
            </svg>
            Hisobni tahrirlash
          </button>
          <button type="button" className="sw-admin-banner-btn" onClick={() => void loadOverview()}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
              <polyline points="21 3 21 9 15 9" />
            </svg>
            Yangilash
          </button>
          <button type="button" className="sw-admin-banner-btn" onClick={() => setPasswordOpen(true)}>
            {ADMIN_PASSWORD_COPY[locale].changeTitle}
          </button>
          <button type="button" className="sw-admin-banner-btn" onClick={logout}>
            Chiqish
          </button>
        </div>
      </header>

      {/* 10 Horizontal Navigation Tabs */}
      <nav className="sw-admin-tabs" aria-label="Admin navigation">
        {VALID_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`sw-admin-tab ${activeTab === t.id ? 'is-active' : ''}`}
            aria-current={activeTab === t.id ? 'page' : undefined}
            onClick={() => switchTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {/* Global Toast / Alert */}
      {statusMsg && (
        <div role="status" className="panel row-between" style={{ borderColor: 'rgba(16,185,129,0.4)', backgroundColor: 'var(--emerald-tint)', color: 'var(--emerald)', padding: '0.75rem 1rem' }}>
          <span className="small" style={{ fontWeight: 600 }}>{statusMsg}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStatusMsg('')}>Yopish</button>
        </div>
      )}
      {errorMsg && (
        <div role="alert" className="panel row-between" style={{ borderColor: 'rgba(225,29,72,0.4)', backgroundColor: 'var(--rose-tint)', color: 'var(--rose)', padding: '0.75rem 1rem' }}>
          <span className="small" style={{ fontWeight: 600 }}>{errorMsg}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setErrorMsg('')}>Yopish</button>
        </div>
      )}

      {/* Active Tab Content */}
      {activeTab === 'overview' && (
        <AdminOverviewTab
          data={overview}
          loading={overviewLoading}
          formatUzs={formatCurrencyUZS}
          onOpenSessions={() => switchTab('sessions')}
          onInspectSession={(id) => {
            setInspectSessionId(id);
            switchTab('sessions');
          }}
        />
      )}
      {activeTab === 'sessions' && (
        <AdminSessionsTab
          formatUzs={formatCurrencyUZS}
          initialInspectId={inspectSessionId}
          onClearInspectId={() => setInspectSessionId(null)}
        />
      )}
      {activeTab === 'apikeys' && (
        <AdminApiKeysTab formatUzs={formatCurrencyUZS} onNotify={notify} onError={notifyError} />
      )}
      {activeTab === 'users' && (
        <AdminUsersTab
          onNotify={notify}
          onError={notifyError}
          onOpenBroadcastInactive={() => {
            setBroadcastPresetSegment('inactive');
            switchTab('broadcast');
          }}
        />
      )}
      {activeTab === 'analytics' && (
        <AdminAnalyticsTab formatUzs={formatCurrencyUZS} onError={notifyError} />
      )}
      {activeTab === 'finance' && (
        <AdminFinanceTab formatUzs={formatCurrencyUZS} onNotify={notify} onError={notifyError} />
      )}
      {activeTab === 'cms' && <AdminCmsTab onNotify={notify} onError={notifyError} />}
      {activeTab === 'safety' && <AdminSafetyTab onNotify={notify} onError={notifyError} />}
      {activeTab === 'health' && <AdminHealthTab onError={notifyError} />}
      {activeTab === 'broadcast' && (
        <AdminBroadcastTab
          initialSegment={broadcastPresetSegment}
          onNotify={notify}
          onError={notifyError}
        />
      )}

      {passwordOpen && (
        <div className="sw-modal-overlay" role="dialog" aria-modal="true" aria-label={ADMIN_PASSWORD_COPY[locale].changeTitle}>
          <div className="sw-modal-card">
            <AdminPasswordForm
              mode="change"
              onDone={() => setPasswordOpen(false)}
              onCancel={() => setPasswordOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Admin Self Profile Modal */}
      {profileOpen && (
        <div className="sw-modal-overlay" onClick={() => setProfileOpen(false)}>
          <form className="sw-modal-card stack-sm" onClick={(e) => e.stopPropagation()} onSubmit={(e) => void handleSaveSelf(e)}>
            <h3 className="font-serif" style={{ fontSize: '1.25rem', fontWeight: 800 }}>
              Administrator hisob ma’lumotlari
            </h3>
            <div className="field">
              <label className="label">Ism</label>
              <input className="input" value={selfName} onChange={(e) => setSelfName(e.target.value)} />
            </div>
            <div className="field">
              <label className="label">Email (login)</label>
              <input type="email" className="input" value={selfEmail} onChange={(e) => setSelfEmail(e.target.value)} />
            </div>
            <div className="field">
              <label className="label">Telefon</label>
              <input className="input" value={selfPhone} onChange={(e) => setSelfPhone(e.target.value)} />
            </div>
            <div className="row-wrap" style={{ justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setProfileOpen(false)}>Bekor qilish</button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={selfSaving}>
                {selfSaving ? 'Saqlanmoqda...' : 'Saqlash'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function GatedAdminSuite() {
  const { user, loading } = useAuth();
  return (
    <AdminPasswordGate isAdmin={!loading && isAdminUser(user)}>
      <AdminSuiteInner />
    </AdminPasswordGate>
  );
}

export default function AdminPanelPage() {
  return (
    <Suspense fallback={<div className="container sw-admin-shell"><div className="skeleton" style={{ height: '92px', borderRadius: '22px' }} /></div>}>
      <GatedAdminSuite />
    </Suspense>
  );
}
