'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AuthModalCard } from '@/components/AuthModalCard';
import { useAuth } from '@/lib/auth/context';
import { useI18n } from '@/lib/i18n/context';

function AuthPageContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, loginWithTokens } = useAuth();
  const { t } = useI18n();
  const [callbackError, setCallbackError] = useState('');
  const [processingCallback, setProcessingCallback] = useState(false);

  useEffect(() => {
    if (!user || processingCallback) return;
    let target = '/';
    const nextParam = searchParams.get('next');
    if (nextParam && nextParam.startsWith('/')) {
      target = nextParam;
    } else {
      try {
        const saved = window.sessionStorage.getItem('sprachwerk_post_auth_next');
        if (saved && saved.startsWith('/')) {
          target = saved;
          window.sessionStorage.removeItem('sprachwerk_post_auth_next');
        }
      } catch {
        // Ignore storage errors
      }
    }
    router.replace(target);
  }, [user, processingCallback, searchParams, router]);

  useEffect(() => {
    const nextParam = searchParams.get('next');
    if (nextParam && nextParam.startsWith('/')) {
      try {
        window.sessionStorage.setItem('sprachwerk_post_auth_next', nextParam);
      } catch {
        // Ignore storage errors
      }
    }

    const accessToken = searchParams.get('access_token');
    const refreshToken = searchParams.get('refresh_token');
    const errorParam = searchParams.get('error');

    if (errorParam) {
      setCallbackError(t.auth.errorOAuthFailed);
      return;
    }

    if (accessToken) {
      setProcessingCallback(true);
      loginWithTokens(accessToken, refreshToken).then((me) => {
        if (me) {
          let target = '/';
          try {
            const saved = window.sessionStorage.getItem('sprachwerk_post_auth_next');
            if (saved && saved.startsWith('/')) {
              target = saved;
              window.sessionStorage.removeItem('sprachwerk_post_auth_next');
            }
          } catch {
            // Ignore storage errors
          }
          router.replace(target);
        } else {
          setProcessingCallback(false);
          setCallbackError(t.auth.errorOAuthFailed);
        }
      });
    }
  }, [searchParams, loginWithTokens, router, t.auth.errorOAuthFailed]);

  if (processingCallback) {
    return (
      <div className="panel stack-sm" style={{ maxWidth: '420px', width: '100%' }} role="status" aria-live="polite">
        <span className="kicker kicker-accent">{t.auth.kicker}</span>
        <p className="small">{t.auth.telegramChecking}</p>
      </div>
    );
  }

  return <AuthModalCard initialError={callbackError} />;
}

export default function AuthPage() {
  return (
    <div
      style={{
        minHeight: 'calc(100dvh - 140px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '2.5rem 1rem',
        backgroundColor: 'var(--bg)',
      }}
    >
      <Suspense fallback={<div className="skeleton" style={{ width: '100%', maxWidth: '440px', height: '320px' }} />}>
        <AuthPageContent />
      </Suspense>
    </div>
  );
}
