'use client';

import React from 'react';
import { useAuth } from '@/lib/auth/context';
import { LandingPage } from '@/components/LandingPage';
import { LearnerDashboard } from '@/components/LearnerDashboard';

export default function HomePage() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="container" style={{ paddingTop: '3rem', paddingBottom: '3rem' }}>
        <div className="stack-md" style={{ maxWidth: '560px' }}>
          <div className="skeleton" style={{ height: '16px', width: '180px' }} />
          <div className="skeleton" style={{ height: '48px', width: '100%' }} />
          <div className="skeleton" style={{ height: '20px', width: '80%' }} />
        </div>
      </div>
    );
  }

  return user ? <LearnerDashboard /> : <LandingPage />;
}
