'use client';

import React from 'react';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n/context';

export function Footer() {
  const { t } = useI18n();

  return (
    <footer className="site-footer">
      <div className="container stack-md">
        <div className="disclaimer-bar" role="note">
          <span className="kicker kicker-accent">{t.legal.estimateLabel}</span>
          <span>{t.legal.fullNotice}</span>
        </div>

        <div className="row-between rule-t" style={{ paddingTop: '1.25rem' }}>
          <div className="stack-xs">
            <span className="font-mono small" style={{ fontWeight: 600, letterSpacing: '0.08em' }}>
              {t.meta.siteName} · A1–C1
            </span>
            <span className="xs muted">{t.meta.tagline}</span>
          </div>

          <div className="row-wrap xs font-mono" style={{ gap: '1.25rem' }}>
            <Link href="/placement" style={{ color: 'var(--ink)' }}>
              {t.nav.placement}
            </Link>
            <Link href="/sprechen" style={{ color: 'var(--ink)' }}>
              {t.nav.sprechen}
            </Link>
            <Link href="/pricing" style={{ color: 'var(--ink)' }}>
              {t.nav.pricing}
            </Link>
            <Link href="/teacher" style={{ color: 'var(--ink)' }}>
              {t.nav.teacher}
            </Link>
            <span className="muted">© 2026 Sprachwerk</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
