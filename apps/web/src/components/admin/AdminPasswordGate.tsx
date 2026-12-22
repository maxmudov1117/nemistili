'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ADMIN_LOCKED_EVENT, fetchAdminPasswordStatus } from '@/lib/api';
import { useAuth } from '@/lib/auth/context';
import { useI18n } from '@/lib/i18n/context';
import { ADMIN_PASSWORD_COPY } from '@/lib/i18n/adminPasswordCopy';
import { AdminPasswordForm } from './AdminPasswordForm';

type GateState = 'checking' | 'setup' | 'locked' | 'open' | 'failed';

/**
 * Asks for the admin password before showing the panel. This is only the visible part:
 * the server refuses every admin request until the password is entered (ADR-004).
 */
export function AdminPasswordGate({ isAdmin, children }: { isAdmin: boolean; children: React.ReactNode }) {
  const { user } = useAuth();
  const { locale } = useI18n();
  const copy = ADMIN_PASSWORD_COPY[locale];
  const [state, setState] = useState<GateState>('checking');
  const userId = user?.id;

  const check = useCallback(async () => {
    setState('checking');
    try {
      const status = await fetchAdminPasswordStatus();
      setState(status.unlocked ? 'open' : status.password_set ? 'locked' : 'setup');
    } catch {
      setState('failed');
    }
  }, []);

  useEffect(() => {
    if (isAdmin && userId) void check();
  }, [isAdmin, userId, check]);

  // The 8 hours ran out, or the password was changed on another device.
  useEffect(() => {
    const onLocked = () => void check();
    window.addEventListener(ADMIN_LOCKED_EVENT, onLocked);
    return () => window.removeEventListener(ADMIN_LOCKED_EVENT, onLocked);
  }, [check]);

  // Guests and other users get the messages of the page itself.
  if (!isAdmin || state === 'open') return <>{children}</>;

  if (state === 'checking') {
    return (
      <div className="container sw-admin-shell" aria-busy="true">
        <div className="skeleton" style={{ height: '92px' }} />
      </div>
    );
  }

  return (
    <div className="container" style={{ paddingBlock: '3rem', maxWidth: '520px' }}>
      <div className="panel stack-md">
        {state === 'failed' ? (
          <>
            <p className="small" role="alert">
              {copy.failed}
            </p>
            <button type="button" className="btn btn-primary" onClick={() => void check()}>
              {copy.retry}
            </button>
          </>
        ) : (
          <AdminPasswordForm
            key={state}
            mode={state === 'setup' ? 'setup' : 'unlock'}
            onDone={() => setState('open')}
          />
        )}
        <Link href="/" className="small muted">
          {copy.home}
        </Link>
      </div>
    </div>
  );
}
