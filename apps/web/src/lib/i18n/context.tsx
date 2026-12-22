'use client';

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { Dictionary, Locale } from './types';
import { uz } from './uz';
import { ru } from './ru';
import { de } from './de';

const DICTIONARIES: Record<Locale, Dictionary> = {
  'uz-Latn': uz,
  ru,
  de,
};

const STORAGE_KEY = 'sprachwerk_locale';

interface I18nContextValue {
  locale: Locale;
  setLocale: (next: Locale) => void;
  t: Dictionary;
  formatNumber: (value: number) => string;
  formatCurrencyUZS: (value: number) => string;
  formatDate: (isoDate: string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>('uz-Latn');

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY) as Locale | null;
      if (saved && saved in DICTIONARIES) {
        setLocaleState(saved);
      }
    } catch {
      // Ignore storage access errors in private browsing
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = (next: Locale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  };

  const value = useMemo<I18nContextValue>(() => {
    const intlLocale = locale === 'uz-Latn' ? 'uz-Latn-UZ' : locale === 'ru' ? 'ru-RU' : 'de-DE';

    return {
      locale,
      setLocale,
      t: DICTIONARIES[locale],
      formatNumber: (v: number) => new Intl.NumberFormat(intlLocale).format(v),
      // Not Intl: Node and browsers group Uzbek numbers differently, which breaks hydration.
      formatCurrencyUZS: (v: number) =>
        `${String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, locale === 'de' ? '.' : '\u00A0')}\u00A0UZS`,
      formatDate: (iso: string) => {
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return iso;
        return new Intl.DateTimeFormat(intlLocale, {
          year: 'numeric',
          month: 'short',
          day: '2-digit',
        }).format(d);
      },
    };
  }, [locale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within I18nProvider');
  }
  return ctx;
}
