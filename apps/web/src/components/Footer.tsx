'use client';

import React from 'react';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n/context';
import { DoychoLogoMark } from './DoychoLogoMark';

export function Footer() {
  const { t, locale } = useI18n();

  return (
    <footer className="site-footer">
      <div className="container stack-md">
        <div
          role="note"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '0.5rem 0.9rem',
            padding: '0.75rem 1rem',
            borderRadius: '14px',
            backgroundColor: 'rgba(255, 255, 255, 0.05)',
            border: '1px solid rgba(148, 163, 184, 0.2)',
            fontSize: '0.84rem',
            color: '#CBD5E1',
          }}
        >
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              padding: '0.18rem 0.55rem',
              borderRadius: '999px',
              backgroundColor: 'rgba(99, 102, 241, 0.22)',
              color: '#A5B4FC',
              fontSize: '0.7rem',
              fontWeight: 700,
              letterSpacing: '0.05em',
              textTransform: 'uppercase',
            }}
          >
            {t.legal.estimateLabel}
          </span>
          <span>{t.legal.fullNotice}</span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: '1.5rem',
            paddingTop: '1.25rem',
            borderTop: '1px solid rgba(148, 163, 184, 0.16)',
          }}
        >
          <div className="stack-xs">
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.55rem' }}>
              <DoychoLogoMark size={30} inverted />
              <span className="brand-wordmark" style={{ color: '#FFFFFF', fontSize: '1.2rem' }}>
                {t.meta.siteName}
              </span>
            </div>
            <p className="xs" style={{ color: '#94A3B8', maxWidth: '30ch', lineHeight: 1.55 }}>
              {t.meta.tagline}
            </p>
            <span className="font-mono xs" style={{ color: '#64748B' }}>
              Goethe / telc / CEFR · A1–C1
            </span>
          </div>

          <div className="stack-xs">
            <span className="xs" style={{ color: '#FFFFFF', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
              {locale === 'ru' ? 'Разделы' : locale === 'de' ? 'Bereiche' : 'Bo‘limlar'}
            </span>
            <div className="stack-xs" style={{ gap: '0.35rem', fontSize: '0.86rem' }}>
              <Link href="/placement" style={{ color: '#CBD5E1', textDecoration: 'none' }}>
                {t.nav.placement}
              </Link>
              <Link href="/sprechen" style={{ color: '#CBD5E1', textDecoration: 'none' }}>
                {t.nav.sprechen}
              </Link>
              <Link href="/schreiben" style={{ color: '#CBD5E1', textDecoration: 'none' }}>
                {t.nav.schreiben}
              </Link>
              <Link href="/practice" style={{ color: '#CBD5E1', textDecoration: 'none' }}>
                {t.nav.practice}
              </Link>
              <Link href="/pricing" style={{ color: '#CBD5E1', textDecoration: 'none' }}>
                {t.nav.pricing}
              </Link>
            </div>
          </div>

          <div className="stack-xs">
            <span className="xs" style={{ color: '#FFFFFF', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
              {locale === 'ru' ? 'Оплата и платформа' : locale === 'de' ? 'Zahlung & Plattform' : 'To‘lov va platforma'}
            </span>
            <div className="row-wrap" style={{ gap: '0.4rem' }}>
              {['Uzcard', 'Humo', 'Payme', 'Click'].map((provider) => (
                <span
                  key={provider}
                  className="font-mono"
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    padding: '0.25rem 0.6rem',
                    borderRadius: '8px',
                    backgroundColor: 'rgba(255, 255, 255, 0.08)',
                    border: '1px solid rgba(148, 163, 184, 0.2)',
                    color: '#E2E8F0',
                  }}
                >
                  {provider}
                </span>
              ))}
            </div>
            <p className="xs" style={{ color: '#64748B', paddingTop: '0.4rem' }}>
              © 2026 doycha. {locale === 'ru' ? 'Все права защищены.' : locale === 'de' ? 'Alle Rechte vorbehalten.' : 'Barcha huquqlar himoyalangan.'}
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
