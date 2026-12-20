'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth/context';
import {
  deleteMyAccount,
  deleteMyAudio,
  fetchMySessions,
  revokeSession,
  updateMyProfile,
  type DeviceSession,
} from '@/lib/api';

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('uz-UZ', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso.slice(0, 16);
  }
}

export default function ProfilePage() {
  const router = useRouter();
  const { user, refreshUser, logout } = useAuth();

  const [fullName, setFullName] = useState('');
  const [targetLevel, setTargetLevel] = useState<'A2' | 'B1' | 'B2'>('B1');
  const [targetExamDate, setTargetExamDate] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [sessions, setSessions] = useState<DeviceSession[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const [audioDeleting, setAudioDeleting] = useState(false);
  const [confirmAudio, setConfirmAudio] = useState(false);

  const [confirmAccountOpen, setConfirmAccountOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [accountDeleting, setAccountDeleting] = useState(false);

  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (!user) return;
    setFullName(user.full_name || '');
    const lvl = (user.target_cefr_level || 'B1').toUpperCase();
    if (lvl === 'A2' || lvl === 'B1' || lvl === 'B2') {
      setTargetLevel(lvl);
    }
    setTargetExamDate(user.target_exam_date ? user.target_exam_date.slice(0, 10) : '');
  }, [user]);

  const loadSessions = useCallback(async () => {
    setSessionsLoading(true);
    try {
      const list = await fetchMySessions();
      setSessions(list);
    } catch {
      // Non-fatal
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setStatusMessage('');
    setErrorMessage('');
    try {
      await updateMyProfile({
        full_name: fullName.trim() || undefined,
        target_cefr_level: targetLevel,
        target_exam_date: targetExamDate || null,
      });
      await refreshUser();
      setStatusMessage('Profil ma’lumotlari saqlandi.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Profilni saqlab bo‘lmadi.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    setRevokingId(sessionId);
    setStatusMessage('');
    setErrorMessage('');
    try {
      await revokeSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      setStatusMessage('Qurilma sessiyasi bekor qilindi.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Sessiyani bekor qilib bo‘lmadi.');
    } finally {
      setRevokingId(null);
    }
  };

  const handleDeleteAudio = async () => {
    setAudioDeleting(true);
    setStatusMessage('');
    setErrorMessage('');
    try {
      await deleteMyAudio();
      setConfirmAudio(false);
      setStatusMessage('Barcha ovoz yozuvlaringiz muvaffaqiyatli o‘chirildi.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Ovoz yozuvlarini o‘chirib bo‘lmadi.');
    } finally {
      setAudioDeleting(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      setErrorMessage('Tasdiqlash uchun DELETE so‘zini aniq kiriting.');
      return;
    }
    setAccountDeleting(true);
    setErrorMessage('');
    try {
      await deleteMyAccount();
      logout();
      router.replace('/');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Hisobni o‘chirib bo‘lmadi.');
      setAccountDeleting(false);
    }
  };

  return (
    <div className="container stack-lg" style={{ paddingTop: '2.25rem', paddingBottom: '3.5rem' }}>
      <header className="row-between rule-b" style={{ paddingBottom: '1.25rem' }}>
        <div className="stack-xs">
          <span className="kicker kicker-accent">SHAXSIY SOZLAMALAR · MAXFIYLIK (TZ 9.2)</span>
          <h1 className="display-title">Profil va ma’lumotlar nazorati</h1>
        </div>
        <div className="row-wrap" style={{ gap: '0.5rem' }}>
          {user?.email && <span className="tag font-mono">{user.email}</span>}
          {user?.telegram_id && <span className="tag font-mono">TG #{user.telegram_id}</span>}
        </div>
      </header>

      {(statusMessage || errorMessage) && (
        <div
          className={errorMessage ? 'banner-reconnect' : 'disclaimer-bar'}
          role={errorMessage ? 'alert' : 'status'}
          aria-live="polite"
        >
          <span className="small" style={{ fontWeight: 500 }}>
            {errorMessage || statusMessage}
          </span>
        </div>
      )}

      {/* Profile Form */}
      <section className="grid-12" style={{ gap: '1.5rem' }}>
        <form onSubmit={handleSaveProfile} className="col-7 panel stack-md">
          <span className="kicker">ASOSIY MA’LUMOTLAR VA IMTIHON REJASI</span>

          <div className="field">
            <label htmlFor="profile-name" className="label">
              To‘liq ism
            </label>
            <input
              id="profile-name"
              type="text"
              className="input"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Ismingiz va familiyangiz"
            />
          </div>

          <div className="grid-12" style={{ gap: '1rem' }}>
            <div className="col-6 field">
              <label htmlFor="profile-cefr" className="label">
                Maqsadli CEFR daraja
              </label>
              <select
                id="profile-cefr"
                className="select font-mono"
                value={targetLevel}
                onChange={(e) => setTargetLevel(e.target.value as 'A2' | 'B1' | 'B2')}
              >
                <option value="A2">A2 — Start Deutsch / Goethe A2</option>
                <option value="B1">B1 — Goethe / telc B1</option>
                <option value="B2">B2 — Goethe / telc B2</option>
              </select>
            </div>

            <div className="col-6 field">
              <label htmlFor="profile-exam-date" className="label">
                Maqsadli imtihon sanasi
              </label>
              <input
                id="profile-exam-date"
                type="date"
                className="input font-mono"
                value={targetExamDate}
                onChange={(e) => setTargetExamDate(e.target.value)}
              />
              <span className="xs muted">
                Telegram bot orqali imtihongacha qolgan kunlar eslatmasi yuboriladi.
              </span>
            </div>
          </div>

          <div className="row-between rule-t" style={{ paddingTop: '0.75rem' }}>
            <span className="xs muted">
              Aktiv tarif: <strong>{user?.plan_name || user?.plan_code || 'Bepul'}</strong>
            </span>
            <button type="submit" className="btn btn-primary" disabled={savingProfile}>
              {savingProfile ? 'Saqlanmoqda...' : 'O‘zgarishlarni saqlash'}
            </button>
          </div>
        </form>

        {/* Privacy & Data Deletion Panel (TZ 9.2) */}
        <div className="col-5 stack-md">
          <div className="panel stack-md">
            <span className="kicker">OVOZ YOZUVLARI MAXFIYLIGI</span>
            <p className="small muted">
              Sprechen mashqlarida yozilgan barcha audio fayllaringizni istalgan vaqtda
              serverdan butunlay o‘chirishingiz mumkin.
            </p>
            {confirmAudio ? (
              <div className="stack-xs">
                <p className="xs" style={{ color: 'var(--accent)', fontWeight: 500 }}>
                  Tasdiqlaysizmi? Barcha ovoz yozuvlari qaytarib bo‘lmaydigan tarzda o‘chiriladi.
                </p>
                <div className="row-wrap">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={audioDeleting}
                    onClick={() => void handleDeleteAudio()}
                  >
                    {audioDeleting ? 'O‘chirilmoqda...' : 'Ha, o‘chirish'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setConfirmAudio(false)}
                  >
                    Bekor qilish
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setConfirmAudio(true)}
              >
                Ovoz yozuvlarimni o‘chirish
              </button>
            )}
          </div>

          <div
            className="panel stack-md"
            style={{ borderLeft: '3px solid var(--accent)' }}
          >
            <span className="kicker kicker-accent">XAVFLI ZONA · HISOBNI O‘CHIRISH</span>
            <p className="small muted">
              Hisobingiz, mashq tarixingiz va shaxsiy ma’lumotlaringiz to‘liq o‘chiriladi. Bu
              amalni bekor qilib bo‘lmaydi.
            </p>
            {confirmAccountOpen ? (
              <div className="stack-sm">
                <div className="field">
                  <label htmlFor="confirm-delete-input" className="label">
                    Tasdiqlash uchun DELETE deb yozing
                  </label>
                  <input
                    id="confirm-delete-input"
                    type="text"
                    className="input font-mono"
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder="DELETE"
                  />
                </div>
                <div className="row-wrap">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={accountDeleting}
                    onClick={() => void handleDeleteAccount()}
                  >
                    {accountDeleting ? 'O‘chirilmoqda...' : 'Hisobni butunlay o‘chirish'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setConfirmAccountOpen(false);
                      setDeleteConfirmText('');
                    }}
                  >
                    Bekor qilish
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setConfirmAccountOpen(true)}
              >
                Hisobni to‘liq o‘chirish
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Active Device Sessions */}
      <section className="stack-sm" aria-labelledby="sessions-heading">
        <div className="row-between">
          <h2 id="sessions-heading" className="section-heading">
            Faol qurilma sessiyalari
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => void loadSessions()}
            disabled={sessionsLoading}
          >
            Yangilash
          </button>
        </div>

        {sessionsLoading ? (
          <div className="skeleton" style={{ height: '100px', width: '100%' }} />
        ) : sessions.length === 0 ? (
          <div className="panel">
            <p className="small muted">Faol qurilma sessiyalari topilmadi.</p>
          </div>
        ) : (
          <div className="table-wrap surface rule-all">
            <table className="swiss-table">
              <thead>
                <tr>
                  <th>Qurilma / Brauzer</th>
                  <th>IP manzil</th>
                  <th>Kirish vaqti</th>
                  <th>Amal</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <div className="stack-xs">
                        <span style={{ fontWeight: 500 }}>
                          {s.device_name || 'Web brauzer'}
                          {s.is_current ? ' (Joriy)' : ''}
                        </span>
                        {s.user_agent && (
                          <span className="xs muted" style={{ maxWidth: '42ch', wordBreak: 'break-word' }}>
                            {s.user_agent}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="font-mono xs">{s.ip_address || '—'}</td>
                    <td className="font-mono xs">{formatDateTime(s.last_used_at || s.created_at)}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={revokingId === s.id}
                        onClick={() => void handleRevokeSession(s.id)}
                      >
                        {revokingId === s.id ? '...' : 'Sessiyani tugatish'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
