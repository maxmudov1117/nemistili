'use client';

import React, { useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n/context';
import { useTelegram } from '@/lib/telegram/context';
import type { Locale } from '@/lib/i18n/types';

interface NoticeCopy {
  kicker: string;
  message: string;
  dismissLabel: string;
}

const COPY: Record<Locale, NoticeCopy> = {
  'uz-Latn': {
    kicker: 'BRAUZER OGOHLANTIRISHI',
    message:
      'Mikrofon to‘g‘ri ishlashi uchun sahifani Chrome yoki Safari brauzerida oching (yuqoridagi «⋯» → Brauzerda ochish).',
    dismissLabel: 'Yopish',
  },
  ru: {
    kicker: 'СОВЕТ ДЛЯ МИКРОФОНА',
    message:
      'Чтобы микрофон работал стабильно, откройте страницу в Chrome или Safari (меню «⋯» → Открыть в браузере).',
    dismissLabel: 'Закрыть',
  },
  de: {
    kicker: 'BROWSER-HINWEIS',
    message:
      'Für zuverlässige Mikrofon-Aufnahmen öffnen Sie diese Seite bitte direkt in Chrome oder Safari (Menü „⋯“ → Im Browser öffnen).',
    dismissLabel: 'Schließen',
  },
};

function detectInAppBrowser(ua: string): boolean {
  return /Instagram|Telegram|TGWebView/i.test(ua);
}

export function InAppBrowserNotice() {
  const { locale } = useI18n();
  const { isMiniApp } = useTelegram();
  const [visible, setVisible] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (typeof navigator === 'undefined' || isMiniApp) return;
    if (detectInAppBrowser(navigator.userAgent || '')) {
      setVisible(true);
    }
  }, [isMiniApp]);

  if (isMiniApp || !visible || dismissed) return null;

  const copy = COPY[locale];

  return (
    <div className="inapp-notice" role="region" aria-label={copy.kicker}>
      <div className="container row-between" style={{ gap: '0.75rem' }}>
        <div className="row-wrap" style={{ gap: '0.5rem', alignItems: 'baseline' }}>
          <span className="kicker kicker-accent">{copy.kicker}</span>
          <span className="xs">{copy.message}</span>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => setDismissed(true)}
          aria-label={copy.dismissLabel}
        >
          {copy.dismissLabel}
        </button>
      </div>
    </div>
  );
}
