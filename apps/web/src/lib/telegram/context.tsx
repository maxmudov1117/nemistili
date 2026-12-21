'use client';

import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';

export interface TelegramThemeParams {
  bg_color?: string;
  secondary_bg_color?: string;
  text_color?: string;
  hint_color?: string;
  link_color?: string;
  button_color?: string;
  button_text_color?: string;
  header_bg_color?: string;
}

export interface TelegramSafeAreaInset {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
}

export interface TelegramWebApp {
  initData: string;
  colorScheme?: 'light' | 'dark';
  platform?: string;
  version?: string;
  viewportHeight?: number;
  viewportStableHeight?: number;
  themeParams?: TelegramThemeParams;
  safeAreaInset?: TelegramSafeAreaInset;
  contentSafeAreaInset?: TelegramSafeAreaInset;
  ready: () => void;
  expand: () => void;
  close?: () => void;
  disableVerticalSwipes?: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  onEvent?: (event: string, handler: () => void) => void;
  offEvent?: (event: string, handler: () => void) => void;
  BackButton?: {
    show: () => void;
    hide: () => void;
    onClick: (cb: () => void) => void;
    offClick: (cb: () => void) => void;
  };
  MainButton?: {
    text: string;
    isVisible: boolean;
    isActive: boolean;
    setText: (text: string) => void;
    show: () => void;
    hide: () => void;
    enable: () => void;
    disable: () => void;
    showProgress: (leaveActive?: boolean) => void;
    hideProgress: () => void;
    onClick: (cb: () => void) => void;
    offClick: (cb: () => void) => void;
  };
  HapticFeedback?: {
    impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
    notificationOccurred: (type: 'error' | 'success' | 'warning') => void;
    selectionChanged: () => void;
  };
}

export interface TelegramHapticHelper {
  impact: (style?: 'light' | 'medium' | 'heavy') => void;
  notify: (type: 'success' | 'warning' | 'error') => void;
  select: () => void;
}

const NOOP_HAPTIC: TelegramHapticHelper = {
  impact: () => undefined,
  notify: () => undefined,
  select: () => undefined,
};

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

interface TelegramContextValue {
  isMiniApp: boolean;
  ready: boolean;
  initData: string;
  colorScheme: 'light' | 'dark' | null;
  platform: string;
  webApp: TelegramWebApp | null;
  haptic: TelegramHapticHelper;
}

const TelegramContext = createContext<TelegramContextValue>({
  isMiniApp: false,
  ready: false,
  initData: '',
  colorScheme: null,
  platform: '',
  webApp: null,
  haptic: NOOP_HAPTIC,
});

const THEME_STORAGE_KEY = 'sprachwerk_theme';

export function syncTelegramChromeColors(theme: 'light' | 'dark') {
  if (typeof window === 'undefined') return;
  const tg = window.Telegram?.WebApp;
  if (!tg || !tg.initData) return;
  const chromeColor = theme === 'dark' ? '#000000' : '#F2F2F7';
  try {
    tg.setHeaderColor?.(chromeColor);
    tg.setBackgroundColor?.(chromeColor);
  } catch {
    // Ignore on older clients
  }
}

function getManualThemeOverride(): 'light' | 'dark' | null {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'dark' || saved === 'light' ? saved : null;
  } catch {
    return null;
  }
}

function applyTelegramCssVars(tg: TelegramWebApp, syncTheme = false) {
  const root = document.documentElement;
  root.dataset.tma = 'true';

  if (tg.viewportStableHeight && tg.viewportStableHeight > 0) {
    root.style.setProperty('--tg-viewport-stable-height', `${tg.viewportStableHeight}px`);
  }

  const topSafe = (tg.safeAreaInset?.top ?? 0) + (tg.contentSafeAreaInset?.top ?? 0);
  const bottomSafe = (tg.safeAreaInset?.bottom ?? 0) + (tg.contentSafeAreaInset?.bottom ?? 0);
  root.style.setProperty('--tg-safe-top', `${topSafe}px`);
  root.style.setProperty('--tg-safe-bottom', `${bottomSafe}px`);

  const tp = tg.themeParams || {};
  if (tp.bg_color) root.style.setProperty('--tg-bg-color', tp.bg_color);
  if (tp.secondary_bg_color) root.style.setProperty('--tg-secondary-bg-color', tp.secondary_bg_color);
  if (tp.text_color) root.style.setProperty('--tg-text-color', tp.text_color);
  if (tp.hint_color) root.style.setProperty('--tg-hint-color', tp.hint_color);
  if (tp.button_color) root.style.setProperty('--tg-button-color', tp.button_color);
  if (tp.button_text_color) root.style.setProperty('--tg-button-text-color', tp.button_text_color);

  if (syncTheme) {
    const manual = getManualThemeOverride();
    if (manual) {
      root.dataset.theme = manual;
      syncTelegramChromeColors(manual);
    } else if (tg.colorScheme === 'dark' || tg.colorScheme === 'light') {
      root.dataset.theme = tg.colorScheme;
      syncTelegramChromeColors(tg.colorScheme);
      window.dispatchEvent(new CustomEvent('doycha:theme-sync', { detail: tg.colorScheme }));
    }
  }
}

export function TelegramProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [state, setState] = useState<Omit<TelegramContextValue, 'haptic'>>({
    isMiniApp: false,
    ready: false,
    initData: '',
    colorScheme: null,
    platform: '',
    webApp: null,
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const tg = window.Telegram?.WebApp;
    // STRICT check: regular browsers may load telegram-web-app.js with empty initData
    if (!tg || !tg.initData) {
      setState({
        isMiniApp: false,
        ready: true,
        initData: '',
        colorScheme: null,
        platform: '',
        webApp: null,
      });
      return;
    }

    try {
      tg.ready();
      tg.expand();
      tg.disableVerticalSwipes?.();
    } catch {
      // Ignore unsupported methods on older Telegram clients
    }

    applyTelegramCssVars(tg, true);

    const handleThemeSync = () => applyTelegramCssVars(tg, true);
    const handleViewportSync = () => applyTelegramCssVars(tg, false);
    tg.onEvent?.('themeChanged', handleThemeSync);
    tg.onEvent?.('viewportChanged', handleViewportSync);
    tg.onEvent?.('safeAreaChanged', handleViewportSync);
    tg.onEvent?.('contentSafeAreaChanged', handleViewportSync);

    setState({
      isMiniApp: true,
      ready: true,
      initData: tg.initData,
      colorScheme: tg.colorScheme ?? null,
      platform: tg.platform ?? '',
      webApp: tg,
    });

    return () => {
      tg.offEvent?.('themeChanged', handleThemeSync);
      tg.offEvent?.('viewportChanged', handleViewportSync);
      tg.offEvent?.('safeAreaChanged', handleViewportSync);
      tg.offEvent?.('contentSafeAreaChanged', handleViewportSync);
    };
  }, []);

  // Native Telegram BackButton sync with Next.js routes
  useEffect(() => {
    if (!state.isMiniApp || !state.webApp?.BackButton) return;
    const bb = state.webApp.BackButton;

    if (pathname === '/') {
      bb.hide();
      return;
    }

    const onBack = () => {
      if (typeof window !== 'undefined' && window.history.length > 1) {
        router.back();
      } else {
        router.push('/');
      }
    };
    bb.onClick(onBack);
    bb.show();

    return () => {
      bb.offClick(onBack);
    };
  }, [pathname, router, state.isMiniApp, state.webApp]);

  const haptic = useMemo<TelegramHapticHelper>(() => {
    if (!state.isMiniApp || !state.webApp?.HapticFeedback) return NOOP_HAPTIC;
    const hf = state.webApp.HapticFeedback;
    return {
      impact: (style = 'light') => {
        try {
          hf.impactOccurred(style);
        } catch {
          // ignore
        }
      },
      notify: (type) => {
        try {
          hf.notificationOccurred(type);
        } catch {
          // ignore
        }
      },
      select: () => {
        try {
          hf.selectionChanged();
        } catch {
          // ignore
        }
      },
    };
  }, [state.isMiniApp, state.webApp]);

  const value = useMemo<TelegramContextValue>(() => ({ ...state, haptic }), [state, haptic]);
  return <TelegramContext.Provider value={value}>{children}</TelegramContext.Provider>;
}

export function useTelegram() {
  return useContext(TelegramContext);
}

/**
 * Bind Telegram's native MainButton inside Mini App (no-op on regular web).
 */
export function useTelegramMainButton(opts: {
  text: string;
  visible?: boolean;
  disabled?: boolean;
  loading?: boolean;
  onClick?: () => void;
}) {
  const { isMiniApp, webApp } = useTelegram();
  const onClickRef = useRef(opts.onClick);
  useEffect(() => {
    onClickRef.current = opts.onClick;
  }, [opts.onClick]);

  useEffect(() => {
    if (!isMiniApp || !webApp?.MainButton) return;
    const mb = webApp.MainButton;
    if (!opts.visible) {
      mb.hide();
      return;
    }
    mb.setText(opts.text);
    if (opts.disabled) {
      mb.disable();
    } else {
      mb.enable();
    }
    if (opts.loading) {
      mb.showProgress(false);
    } else {
      mb.hideProgress();
    }

    const handler = () => onClickRef.current?.();
    mb.onClick(handler);
    mb.show();

    return () => {
      mb.offClick(handler);
      mb.hideProgress();
      mb.hide();
    };
  }, [isMiniApp, webApp, opts.text, opts.visible, opts.disabled, opts.loading]);
}
