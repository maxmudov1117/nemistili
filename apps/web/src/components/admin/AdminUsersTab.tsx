'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  adjustAdminUserBonus,
  createAdminUser,
  fetchAdminInactiveUsers,
  fetchAdminPlans,
  fetchAdminUsersV2,
  updateAdminUser,
  updateAdminUserPlan,
  type AdminInactiveUsersResponse,
  type AdminUserV2,
  type AdminUsersV2Response,
  type BillingPlan,
} from '@/lib/api';

interface AdminUsersTabProps {
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
  onOpenBroadcastInactive?: () => void;
}

const ROLE_OPTIONS = [
  { value: 'learner', label: 'O‘quvchi' },
  { value: 'teacher', label: 'O‘qituvchi' },
  { value: 'content_editor', label: 'Kontent muharriri' },
  { value: 'support', label: 'Yordam xizmati' },
  { value: 'super_admin', label: 'Administrator' },
];

export function AdminUsersTab({ onNotify, onError, onOpenBroadcastInactive }: AdminUsersTabProps) {
  const [subTab, setSubTab] = useState<'all' | 'inactive'>('all');

  // All users state
  const [usersData, setUsersData] = useState<AdminUsersV2Response | null>(null);
  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const [search, setSearch] = useState('');
  const [tariff, setTariff] = useState('all');
  const [balance, setBalance] = useState('all');
  const [rangeKey, setRangeKey] = useState('all');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);

  // Inactive users state
  const [inactiveData, setInactiveData] = useState<AdminInactiveUsersResponse | null>(null);
  const [inRange, setInRange] = useState('all');
  const [inSeg, setInSeg] = useState('all');
  const [inSearch, setInSearch] = useState('');
  const [inPage, setInPage] = useState(1);

  // Modals
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newRole, setNewRole] = useState('learner');
  const [newInternal, setNewInternal] = useState(false);

  const [bonusUser, setBonusUser] = useState<{ id: string; name: string; current: number } | null>(null);
  const [bonusMode, setBonusMode] = useState<'add' | 'subtract'>('add');
  const [bonusMinutes, setBonusMinutes] = useState('30');
  const [bonusNote, setBonusNote] = useState('');

  const [planUser, setPlanUser] = useState<AdminUserV2 | null>(null);
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [selectedDuration, setSelectedDuration] = useState('30');

  const [editUser, setEditUser] = useState<AdminUserV2 | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editRole, setEditRole] = useState('learner');
  const [editActive, setEditActive] = useState(true);
  const [editInternal, setEditInternal] = useState(false);

  const [inactiveDetail, setInactiveDetail] = useState<AdminInactiveUsersResponse['items'][number] | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const [uRes, pRes] = await Promise.all([
        fetchAdminUsersV2({ q: search, tariff, balance, range_key: rangeKey, sort, page, limit: 20 }),
        fetchAdminPlans(),
      ]);
      setUsersData(uRes);
      setPlans(pRes);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Foydalanuvchilarni yuklab bo‘lmadi.');
    } finally {
      setLoading(false);
    }
  }, [search, tariff, balance, rangeKey, sort, page, onError]);

  const loadInactive = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAdminInactiveUsers({ range_key: inRange, segment: inSeg, q: inSearch, page: inPage, limit: 20 });
      setInactiveData(res);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Aktivlashmaganlarni yuklab bo‘lmadi.');
    } finally {
      setLoading(false);
    }
  }, [inRange, inSeg, inSearch, inPage, onError]);

  useEffect(() => {
    if (subTab === 'all') void loadUsers();
    else void loadInactive();
  }, [subTab, loadUsers, loadInactive]);

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createAdminUser({
        full_name: newName,
        email: newEmail || undefined,
        phone: newPhone || undefined,
        role: newRole,
        is_internal: newInternal,
      });
      onNotify('Yangi foydalanuvchi qo‘shildi.');
      setAddModalOpen(false);
      setNewName(''); setNewEmail(''); setNewPhone(''); setNewRole('learner'); setNewInternal(false);
      await loadUsers();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Qo‘shib bo‘lmadi.');
    }
  };

  const handleBonusSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bonusUser) return;
    try {
      await adjustAdminUserBonus(bonusUser.id, {
        mode: bonusMode,
        minutes: Math.max(1, Number(bonusMinutes) || 1),
        note: bonusNote || undefined,
      });
      onNotify(`Bonus daqiqa yangilandi (${bonusUser.name}).`);
      setBonusUser(null);
      if (subTab === 'all') await loadUsers();
      else await loadInactive();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Bonusni yangilab bo‘lmadi.');
    }
  };

  const handleAssignPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planUser) return;
    try {
      await updateAdminUserPlan(
        planUser.id,
        selectedPlanId || null,
        selectedPlanId ? Number(selectedDuration) : undefined
      );
      onNotify(`Tarif biriktirildi (${planUser.full_name || planUser.email}).`);
      setPlanUser(null);
      await loadUsers();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Tarifni yangilab bo‘lmadi.');
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUser) return;
    try {
      await updateAdminUser(editUser.id, {
        full_name: editName,
        email: editEmail || undefined,
        phone: editPhone || undefined,
        roles: [editRole],
        is_active: editActive,
        is_internal: editInternal,
      });
      onNotify('Foydalanuvchi ma’lumotlari saqlandi.');
      setEditUser(null);
      await loadUsers();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Saqlab bo‘lmadi.');
    }
  };

  const ins = usersData?.insights;

  return (
    <div className="stack-md">
      <div className="row-between">
        <div className="sw-admin-subtabs">
          <button type="button" className={`sw-admin-subtab ${subTab === 'all' ? 'is-active' : ''}`} onClick={() => setSubTab('all')}>
            Barcha Foydalanuvchilar ({ins?.total ?? 0})
          </button>
          <button type="button" className={`sw-admin-subtab ${subTab === 'inactive' ? 'is-active' : ''}`} onClick={() => setSubTab('inactive')}>
            1-mashqda qolib ketganlar ({inactiveData?.kpis.total_inactive ?? ins?.inactive_count ?? 0})
          </button>
        </div>
        {subTab === 'all' ? (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setAddModalOpen(true)}>
            + Yangi odam qo‘shish
          </button>
        ) : onOpenBroadcastInactive ? (
          <button type="button" className="btn btn-primary btn-sm" onClick={onOpenBroadcastInactive}>
            Broadcast xabar yuborish
          </button>
        ) : null}
      </div>

      {subTab === 'all' ? (
        <div className="stack-md">
          {/* Automatic Insights Panel */}
          {ins && (
            <div className="panel stack-sm">
              <div className="row-between">
                <strong className="small">Tizimning Avtomatik Xulosalari va Tavsiyalari</strong>
                <span className="font-mono xs muted">
                  Jami: {ins.total} · Pullik: {ins.paid_count} · Bonusli: {ins.bonus_holders} · Bloklangan: {ins.blocked_count}
                </span>
              </div>
              <div className="sw-admin-kpi-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}>
                <div className="sw-admin-insight-card">
                  <strong>Konversiya: {ins.conversion_pct}%</strong> — {ins.paid_count} nafar foydalanuvchi pullik tarifda.
                </div>
                <div className="sw-admin-insight-card">
                  <strong>Aktivlashmaganlar: {ins.inactive_count}</strong> — hali birorta mashqni boshlamagan foydalanuvchilar.
                </div>
                <div className="sw-admin-insight-card">
                  <strong>Telegram ulangan: {ins.tg_connected_count}</strong> — Broadcast va eslatma olishga tayyor.
                </div>
              </div>
            </div>
          )}

          {/* Filters */}
          <div className="panel sw-admin-filter-row">
            <input
              type="search"
              className="input"
              style={{ maxWidth: '240px', minHeight: '38px' }}
              placeholder="Email, ism yoki telefon..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
            <select className="select" style={{ maxWidth: '170px', minHeight: '38px' }} value={tariff} onChange={(e) => { setTariff(e.target.value); setPage(1); }}>
              <option value="all">Barcha tariflar</option>
              <option value="free">Bepul (Free)</option>
              <option value="paid">Pullik (Barchasi)</option>
              <option value="standard">Standart</option>
              <option value="premium">Premium</option>
            </select>
            <select className="select" style={{ maxWidth: '180px', minHeight: '38px' }} value={balance} onChange={(e) => { setBalance(e.target.value); setPage(1); }}>
              <option value="all">Barcha balanslar</option>
              <option value="has_bonus">Kuymas bonusi bor</option>
              <option value="zero_bonus">Bonusi 0 daqiqa</option>
              <option value="blocked">Bloklanganlar</option>
            </select>
            <select className="select" style={{ maxWidth: '180px', minHeight: '38px' }} value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }}>
              <option value="newest">Eng yangi</option>
              <option value="oldest">Eng eski</option>
              <option value="most_bonus">Eng ko‘p bonus</option>
              <option value="most_sessions">Eng faol</option>
              <option value="name_asc">Alifbo (A-Z)</option>
            </select>
            <select className="select" style={{ maxWidth: '130px', minHeight: '38px' }} value={rangeKey} onChange={(e) => { setRangeKey(e.target.value); setPage(1); }}>
              <option value="all">Barcha vaqt</option>
              <option value="today">Bugun</option>
              <option value="7d">7 kun</option>
              <option value="30d">30 kun</option>
            </select>
          </div>

          <div className="sw-admin-table-wrap">
            <table className="sw-admin-table">
              <thead>
                <tr>
                  <th>Foydalanuvchi</th>
                  <th>Qo‘shilgan</th>
                  <th>Tarif</th>
                  <th>Bonus Daqiqa</th>
                  <th>Sessiya</th>
                  <th>Harakatlar</th>
                </tr>
              </thead>
              <tbody>
                {loading && !usersData ? (
                  <tr><td colSpan={6} style={{ padding: '1.5rem', textAlign: 'center' }}>Yuklanmoqda...</td></tr>
                ) : (usersData?.items ?? []).map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <span>{u.full_name || 'Nomsiz'}</span>
                        {!u.is_active && <span className="sw-admin-pill sw-admin-pill-rose">Blok</span>}
                        {u.is_internal && <span className="sw-admin-pill sw-admin-pill-slate">Ichki</span>}
                        {u.roles.includes('super_admin') && <span className="sw-admin-pill sw-admin-pill-indigo">Admin</span>}
                      </div>
                      <div className="xs muted">{u.email || u.phone || (u.telegram_username ? `@${u.telegram_username}` : '—')}</div>
                    </td>
                    <td className="font-mono xs">{u.created_at ? u.created_at.slice(0, 10) : '—'}</td>
                    <td>
                      <span className={`sw-admin-pill ${u.active_plan?.tier === 'premium' || u.active_plan?.tier === 'b2b' ? 'sw-admin-pill-green' : 'sw-admin-pill-slate'}`}>
                        {u.active_plan?.name || 'Bepul'}
                      </span>
                    </td>
                    <td className="font-mono xs" style={{ fontWeight: 700 }}>{u.bonus_minutes} daq</td>
                    <td className="font-mono xs">{u.sessions_count} ta</td>
                    <td>
                      <div className="row-wrap" style={{ gap: '0.35rem' }}>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => { setBonusUser({ id: u.id, name: u.full_name || u.email || 'User', current: u.bonus_minutes }); setBonusMode('add'); setBonusMinutes('30'); setBonusNote(''); }}>
                          Daqiqa
                        </button>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => { setPlanUser(u); setSelectedPlanId(u.active_plan?.plan_id || ''); setSelectedDuration('30'); }}>
                          Tarif
                        </button>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => { setEditUser(u); setEditName(u.full_name); setEditEmail(u.email || ''); setEditPhone(u.phone || ''); setEditRole(u.roles[0] || 'learner'); setEditActive(u.is_active); setEditInternal(u.is_internal); }}>
                          Tahrirlash
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {usersData && usersData.pages > 1 && (
            <div className="row-between">
              <span className="xs muted">Jami: {usersData.total} · Sahifa {usersData.page} / {usersData.pages}</span>
              <div className="row-wrap" style={{ gap: '0.45rem' }}>
                <button type="button" className="btn btn-outline btn-sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Oldingi</button>
                <button type="button" className="btn btn-outline btn-sm" disabled={page >= usersData.pages} onClick={() => setPage((p) => p + 1)}>Keyingi</button>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Sub-tab 2: Inactive / Drop-off Users */
        <div className="stack-md">
          <div className="sw-admin-kpi-grid">
            <div className="sw-admin-kpi-card">
              <span className="sw-admin-kpi-label">Jami tugatmaganlar</span>
              <span className="sw-admin-kpi-value">{inactiveData?.kpis.total_inactive ?? 0}</span>
              <span className="sw-admin-kpi-sub">{inactiveData?.kpis.inactive_pct ?? 0}% ro‘yxatdan o‘tganlardan</span>
            </div>
            <div className="sw-admin-kpi-card">
              <span className="sw-admin-kpi-label">Mashq boshlamaganlar</span>
              <span className="sw-admin-kpi-value">{inactiveData?.kpis.no_session_count ?? 0}</span>
            </div>
            <div className="sw-admin-kpi-card">
              <span className="sw-admin-kpi-label">Xatolik olganlar</span>
              <span className="sw-admin-kpi-value">{inactiveData?.kpis.error_count ?? 0}</span>
            </div>
            <div className="sw-admin-kpi-card">
              <span className="sw-admin-kpi-label">To‘lov kutilmoqda</span>
              <span className="sw-admin-kpi-value">{inactiveData?.kpis.paywall_count ?? 0}</span>
            </div>
          </div>

          {inactiveData && inactiveData.blockers.length > 0 && (
            <div className="panel stack-xs">
              <strong className="small">Eng ko‘p uchragan to‘siqlar</strong>
              {inactiveData.blockers.map((b) => (
                <div key={b.reason} className="stack-xs">
                  <div className="row-between xs">
                    <span className="font-mono">{b.reason}</span>
                    <span>{b.count} ta ({b.pct}%)</span>
                  </div>
                  <div className="sw-admin-bar-track">
                    <div className="sw-admin-bar-fill" style={{ width: `${Math.min(100, b.pct)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="panel sw-admin-filter-row">
            {['all', 'no_session', 'incomplete', 'error', 'paywall'].map((seg) => (
              <button key={seg} type="button" className={`sw-admin-date-btn ${inSeg === seg ? 'is-active' : ''}`} onClick={() => { setInSeg(seg); setInPage(1); }}>
                {seg === 'all' ? 'Barchasi' : seg === 'no_session' ? 'Boshlamagan' : seg === 'incomplete' ? 'Tugatmagan' : seg === 'error' ? 'Xatolik' : 'To‘lov'}
              </button>
            ))}
            <input
              type="search"
              className="input"
              style={{ maxWidth: '240px', minHeight: '36px' }}
              placeholder="Qidirish..."
              value={inSearch}
              onChange={(e) => { setInSearch(e.target.value); setInPage(1); }}
            />
            <select className="select" style={{ maxWidth: '130px', minHeight: '36px' }} value={inRange} onChange={(e) => { setInRange(e.target.value); setInPage(1); }}>
              <option value="all">Barchasi</option>
              <option value="today">Bugun</option>
              <option value="7d">7 kun</option>
              <option value="30d">30 kun</option>
            </select>
          </div>

          <div className="sw-admin-table-wrap">
            <table className="sw-admin-table">
              <thead>
                <tr>
                  <th>Foydalanuvchi</th>
                  <th>Ro‘yxatdan o‘tgan</th>
                  <th>Urinishlar</th>
                  <th>To‘xtagan sababi</th>
                  <th>Amallar</th>
                </tr>
              </thead>
              <tbody>
                {(inactiveData?.items ?? []).length === 0 ? (
                  <tr><td colSpan={5} style={{ textAlign: 'center', padding: '1.5rem' }} className="muted">Bu segmentda foydalanuvchi yo‘q.</td></tr>
                ) : (inactiveData?.items ?? []).map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div style={{ fontWeight: 700 }}>{u.full_name} {u.has_telegram && <span className="sw-admin-pill sw-admin-pill-green">TG</span>}</div>
                      <div className="xs muted">{u.email || u.phone || '—'}</div>
                    </td>
                    <td className="font-mono xs">{u.created_at?.slice(0, 10) ?? '—'}</td>
                    <td className="font-mono xs">{u.attempts_started} ta</td>
                    <td><span className="sw-admin-pill sw-admin-pill-amber">{u.blocker_reason}</span></td>
                    <td>
                      <div className="row-wrap" style={{ gap: '0.35rem' }}>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => { setBonusUser({ id: u.id, name: u.full_name, current: u.bonus_minutes }); setBonusMode('add'); setBonusMinutes('30'); setBonusNote('Aktivlashish bonusi'); }}>
                          +Bonus
                        </button>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => setInactiveDetail(u)}>
                          Tafsilot
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Add User */}
      {addModalOpen && (
        <div className="sw-modal-overlay" onClick={() => setAddModalOpen(false)}>
          <form className="sw-modal-card stack-sm" onClick={(e) => e.stopPropagation()} onSubmit={(e) => void handleAddUser(e)}>
            <h3 className="font-serif" style={{ fontSize: '1.25rem', fontWeight: 800 }}>Yangi foydalanuvchi qo‘shish</h3>
            <div className="field"><label className="label">Ism *</label><input className="input" required value={newName} onChange={(e) => setNewName(e.target.value)} /></div>
            <div className="field"><label className="label">Email</label><input type="email" className="input" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} /></div>
            <div className="field"><label className="label">Telefon</label><input className="input" placeholder="+998901234567" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} /></div>
            <div className="field">
              <label className="label">Rol</label>
              <select className="select" value={newRole} onChange={(e) => setNewRole(e.target.value)}>
                {ROLE_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            </div>
            <label className="small" style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <input type="checkbox" checked={newInternal} onChange={(e) => setNewInternal(e.target.checked)} />
              Ichki hisob (statistikaga kirmaydi)
            </label>
            <div className="row-wrap" style={{ justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setAddModalOpen(false)}>Bekor qilish</button>
              <button type="submit" className="btn btn-primary btn-sm">Qo‘shish</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Bonus Minutes */}
      {bonusUser && (
        <div className="sw-modal-overlay" onClick={() => setBonusUser(null)}>
          <form className="sw-modal-card stack-sm" onClick={(e) => e.stopPropagation()} onSubmit={(e) => void handleBonusSubmit(e)}>
            <h3 className="font-serif" style={{ fontSize: '1.2rem', fontWeight: 800 }}>Daqiqa / Bonus — {bonusUser.name}</h3>
            <p className="xs muted">Hozirgi balans: <strong>{bonusUser.current} daqiqa</strong></p>
            <div className="sw-admin-filter-row">
              <button type="button" className={`sw-admin-date-btn ${bonusMode === 'add' ? 'is-active' : ''}`} onClick={() => setBonusMode('add')}>Qo‘shish (+)</button>
              <button type="button" className={`sw-admin-date-btn ${bonusMode === 'subtract' ? 'is-active' : ''}`} onClick={() => setBonusMode('subtract')}>Ayirish (-)</button>
            </div>
            <div className="sw-admin-filter-row">
              {['15', '30', '60', '120'].map((m) => (
                <button key={m} type="button" className="btn btn-outline btn-sm" onClick={() => setBonusMinutes(m)}>{m} daq</button>
              ))}
            </div>
            <div className="field"><label className="label">Daqiqa miqdori</label><input type="number" min="1" className="input" value={bonusMinutes} onChange={(e) => setBonusMinutes(e.target.value)} /></div>
            <div className="field"><label className="label">Izoh</label><input className="input" value={bonusNote} onChange={(e) => setBonusNote(e.target.value)} /></div>
            <div className="row-wrap" style={{ justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setBonusUser(null)}>Bekor qilish</button>
              <button type="submit" className="btn btn-primary btn-sm">Saqlash</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Assign Plan */}
      {planUser && (
        <div className="sw-modal-overlay" onClick={() => setPlanUser(null)}>
          <form className="sw-modal-card stack-sm" onClick={(e) => e.stopPropagation()} onSubmit={(e) => void handleAssignPlan(e)}>
            <h3 className="font-serif" style={{ fontSize: '1.2rem', fontWeight: 800 }}>Tarif rejasini biriktirish</h3>
            <p className="xs muted">{planUser.full_name || planUser.email}</p>
            <div className="field">
              <label className="label">Tarif</label>
              <select className="select" value={selectedPlanId} onChange={(e) => setSelectedPlanId(e.target.value)}>
                <option value="">Bekor qilish (Bepul)</option>
                {plans.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.price_uzs.toLocaleString()} UZS)</option>)}
              </select>
            </div>
            {selectedPlanId && (
              <div className="field">
                <label className="label">Muddat</label>
                <select className="select" value={selectedDuration} onChange={(e) => setSelectedDuration(e.target.value)}>
                  <option value="30">30 kun (1 oy)</option>
                  <option value="60">60 kun (2 oy)</option>
                  <option value="90">90 kun (3 oy)</option>
                  <option value="365">365 kun (1 yil)</option>
                </select>
              </div>
            )}
            <div className="row-wrap" style={{ justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setPlanUser(null)}>Bekor qilish</button>
              <button type="submit" className="btn btn-primary btn-sm">Tarifni faollashtirish</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Edit User */}
      {editUser && (
        <div className="sw-modal-overlay" onClick={() => setEditUser(null)}>
          <form className="sw-modal-card stack-sm" onClick={(e) => e.stopPropagation()} onSubmit={(e) => void handleSaveEdit(e)}>
            <h3 className="font-serif" style={{ fontSize: '1.2rem', fontWeight: 800 }}>Foydalanuvchini tahrirlash</h3>
            <div className="field"><label className="label">Ism</label><input className="input" value={editName} onChange={(e) => setEditName(e.target.value)} /></div>
            <div className="field"><label className="label">Email</label><input type="email" className="input" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} /></div>
            <div className="field"><label className="label">Telefon</label><input className="input" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} /></div>
            <div className="field">
              <label className="label">Rol</label>
              <select className="select" value={editRole} onChange={(e) => setEditRole(e.target.value)}>
                {ROLE_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            </div>
            <label className="small" style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <input type="checkbox" checked={editActive} onChange={(e) => setEditActive(e.target.checked)} />
              Hisob faol (o‘chirilsa — foydalanuvchi bloklanadi)
            </label>
            <label className="small" style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <input type="checkbox" checked={editInternal} onChange={(e) => setEditInternal(e.target.checked)} />
              Ichki hisob (statistikaga kirmaydi)
            </label>
            <div className="row-wrap" style={{ justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setEditUser(null)}>Bekor qilish</button>
              <button type="submit" className="btn btn-primary btn-sm">Saqlash</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Inactive Detail */}
      {inactiveDetail && (
        <div className="sw-modal-overlay" onClick={() => setInactiveDetail(null)}>
          <div className="sw-modal-card stack-sm" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-serif" style={{ fontSize: '1.2rem', fontWeight: 800 }}>Foydalanuvchi tafsiloti</h3>
            <div className="xs muted font-mono">{inactiveDetail.id}</div>
            <div className="small"><strong>Ism:</strong> {inactiveDetail.full_name}</div>
            <div className="small"><strong>Aloqa:</strong> {inactiveDetail.email || inactiveDetail.phone || '—'}</div>
            <div className="small"><strong>Oxirgi urinish:</strong> {inactiveDetail.last_item}</div>
            <div className="small"><strong>To‘xtash sababi:</strong> {inactiveDetail.blocker_reason}</div>
            <div className="row-wrap" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setInactiveDetail(null)}>Yopish</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
