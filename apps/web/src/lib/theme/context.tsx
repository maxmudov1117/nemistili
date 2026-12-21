'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { syncTelegramChromeColors } from '@/lib/telegram/context';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'sprachwerk_theme';

interface ThemeContextValue {
  theme: Theme;
  setTheme: (next: Theme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>('light');

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY) as Theme | null;
      if (saved === 'light' || saved === 'dark') {
        setThemeState(saved);
        document.documentElement.dataset.theme = saved;
        syncTelegramChromeColors(saved);
        return;
      }
      const tg = window.Telegram?.WebApp;
      if (tg?.initData && (tg.colorScheme === 'dark' || tg.colorScheme === 'light')) {
        setThemeState(tg.colorScheme);
        document.documentElement.dataset.theme = tg.colorScheme;
        syncTelegramChromeColors(tg.colorScheme);
        return;
      }
      if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        setThemeState('dark');
        document.documentElement.dataset.theme = 'dark';
        return;
      }
    } catch {
      // Ignore storage access errors in private browsing
    }
    document.documentElement.dataset.theme = 'light';
  }, []);

  useEffect(() => {
    const onThemeSync = (ev: Event) => {
      const next = (ev as CustomEvent<Theme>).detail;
      if (next === 'light' || next === 'dark') {
        setThemeState(next);
        document.documentElement.dataset.theme = next;
        syncTelegramChromeColors(next);
      }
    };
    window.addEventListener('doycha:theme-sync', onThemeSync);
    return () => window.removeEventListener('doycha:theme-sync', onThemeSync);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    syncTelegramChromeColors(theme);
  }, [theme]);

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next);
    document.documentElement.dataset.theme = next;
    syncTelegramChromeColors(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next: Theme = prev === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      syncTelegramChromeColors(next);
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      setTheme,
      toggleTheme,
    }),
    [theme, setTheme, toggleTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return ctx;
}
