'use client';

import React, { useState } from 'react';
import { ApiError, setAdminPassword, verifyAdminPassword } from '@/lib/api';
import { useAuth } from '@/lib/auth/context';
import { useI18n } from '@/lib/i18n/context';
import { ADMIN_PASSWORD_COPY } from '@/lib/i18n/adminPasswordCopy';

const MIN_LENGTH = 12;

interface AdminPasswordFormProps {
  mode: 'unlock' | 'setup' | 'change';
  onDone: () => void;
  onCancel?: () => void;
}

export function AdminPasswordForm({ mode, onDone, onCancel }: AdminPasswordFormProps) {
  const { user } = useAuth();
  const { locale } = useI18n();
  const copy = ADMIN_PASSWORD_COPY[locale];
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const asksCurrent = mode !== 'setup';
  const asksNew = mode !== 'unlock';
  const title = { unlock: copy.unlockTitle, setup: copy.setupTitle, change: copy.changeTitle }[mode];
  const lead = { unlock: copy.unlockLead, setup: copy.setupLead, change: copy.changeLead }[mode];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (asksNew && next.length < MIN_LENGTH) return setError(copy.tooShort);
    if (asksNew && next !== repeat) return setError(copy.mismatch);
    setError('');
    setBusy(true);
    try {
      if (asksNew) await setAdminPassword(next, asksCurrent ? current : undefined);
      else await verifyAdminPassword(current);
      onDone();
    } catch (err) {
      const code = err instanceof ApiError ? err.code : undefined;
      setError(
        code === 'ADMIN_PASSWORD_INVALID'
          ? copy.wrong
          : code === 'ADMIN_PASSWORD_LOCKED'
            ? copy.locked
            : code === 'ADMIN_PASSWORD_TOO_SHORT'
              ? copy.tooShort
              : copy.failed
      );
      setCurrent('');
      setBusy(false);
    }
  };

  const field = (
    id: string,
    label: string,
    value: string,
    onChange: (value: string) => void,
    autoComplete: string,
    autoFocus: boolean
  ) => (
    <div className="field">
      <label htmlFor={id} className="label">
        {label}
      </label>
      <input
        id={id}
        className="input"
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        maxLength={128}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? 'admin-password-error' : undefined}
        required
      />
    </div>
  );

  return (
    <form className="stack-md" onSubmit={(e) => void handleSubmit(e)}>
      <div className="stack-xs">
        <h1 className="section-heading">{title}</h1>
        <p className="small muted">{lead}</p>
      </div>
      {/* Lets password managers file this under the admin account */}
      <input type="text" name="username" autoComplete="username" value={user?.email ?? ''} readOnly hidden />
      {asksCurrent &&
        field(
          'admin-password-current',
          mode === 'change' ? copy.current : copy.password,
          current,
          setCurrent,
          'current-password',
          true
        )}
      {asksNew && field('admin-password-new', copy.next, next, setNext, 'new-password', !asksCurrent)}
      {asksNew && field('admin-password-repeat', copy.repeat, repeat, setRepeat, 'new-password', false)}
      <label className="small row-wrap" style={{ gap: '0.5rem' }}>
        <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} />
        {copy.show}
      </label>
      {error && (
        <p id="admin-password-error" className="small" role="alert" style={{ color: 'var(--accent-hover)' }}>
          {error}
        </p>
      )}
      <div className="row-wrap">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? copy.wait : asksNew ? copy.save : copy.open}
        </button>
        {onCancel && (
          <button type="button" className="btn btn-outline" onClick={onCancel}>
            {copy.cancel}
          </button>
        )}
      </div>
    </form>
  );
}
