'use client';

import React from 'react';
import { useAuth } from '@/lib/auth/context';
import { LandingPage } from '@/components/LandingPage';
import { LearnerDashboard } from '@/components/LearnerDashboard';
import { TmaHome } from '@/components/TmaHome';
import { useTelegram } from '@/lib/telegram/context';

/**
 * The landing is rendered on the server so search engines and link previews see it.
 * Returning users are marked with `data-session` before first paint (see layout.tsx) and
 * get the skeleton instead, so the landing never flashes for them.
 */
export default function HomePage() {
  const { user, loading } = useAuth();
  const { isMiniApp } = useTelegram();

  if (user && !loading) return isMiniApp ? <TmaHome /> : <LearnerDashboard />;

  return (
    <>
      {loading && (
        <div
          className="container home-skeleton"
          aria-hidden="true"
          style={{ paddingTop: '3rem', paddingBottom: '3rem' }}
        >
          <div className="stack-md" style={{ maxWidth: '560px' }}>
            <div className="skeleton" style={{ height: '16px', width: '180px' }} />
            <div className="skeleton" style={{ height: '48px', width: '100%' }} />
            <div className="skeleton" style={{ height: '20px', width: '80%' }} />
          </div>
        </div>
      )}
      <div className={loading ? 'home-landing-pending' : undefined}>
        <LandingPage />
      </div>
    </>
  );
}
