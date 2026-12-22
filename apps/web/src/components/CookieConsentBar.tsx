'use client';

import React, { useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n/context';
import type { Locale } from '@/lib/i18n/types';
import { getCookieConsent, setCookieConsent, trackEvent } from '@/lib/analytics';

interface CookieCopy {
  kicker: string;
  text: string;
  accept: string;
  decline: string;
}

const COPY: Record<Locale, CookieCopy> = {
  'uz-Latn': {
    kicker: 'COOKIE VA ANALITIKA',
    text: 'Platforma sifatini yaxshilash uchun anonim tashrif statistikasidan foydalanamiz. Rozilik bermasangiz ham barcha testlar ishlaydi.',
    accept: 'Qabul qilish',
    decline: 'Faqat zaruriy',
  },
  ru: {
    kicker: 'COOKIE И АНАЛИТИКА',
    text: 'Мы используем анонимную аналитику для улучшения платформы. Все тесты работают и без согласия на аналитику.',
    accept: 'Принять',
    decline: 'Только необходимые',
  },
  de: {
    kicker: 'COOKIES & ANALYSE',
    text: 'Wir nutzen anonyme Nutzungsdaten zur Verbesserung der Plattform. Alle Übungen funktionieren auch ohne Analyse-Cookies.',
    accept: 'Akzeptieren',
    decline: 'Nur notwendige',
  },
};

export function CookieConsentBar() {
  const { locale } = useI18n();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (getCookieConsent() !== null) return;
    // Appear after the first scroll (or a pause), so the main button is not covered on arrival.
    const show = () => {
      setVisible(true);
      window.removeEventListener('scroll', onScroll);
      window.clearTimeout(timer);
    };
    const onScroll = () => {
      if (window.scrollY > 160) show();
    };
    const timer = window.setTimeout(show, 12_000);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.clearTimeout(timer);
    };
  }, []);

  if (!visible) return null;

  const copy = COPY[locale];

  const handleChoice = (status: 'accepted' | 'declined') => {
    setCookieConsent(status);
    setVisible(false);
    if (status === 'accepted') {
      trackEvent('page_view', { trigger: 'consent_accepted' });
    }
  };

  return (
    <aside className="cookie-bar" role="region" aria-label={copy.kicker}>
      <div className="stack-xs">
        <span className="kicker">{copy.kicker}</span>
        <p className="xs muted" style={{ lineHeight: 1.5 }}>
          {copy.text}
        </p>
      </div>
      <div className="row-wrap" style={{ gap: '0.5rem' }}>
        <button
          type="button"
          className="btn btn-dark btn-sm"
          onClick={() => handleChoice('accepted')}
        >
          {copy.accept}
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => handleChoice('declined')}
        >
          {copy.decline}
        </button>
      </div>
    </aside>
  );
}
