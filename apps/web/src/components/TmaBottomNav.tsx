'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTelegram } from '@/lib/telegram/context';
import { useI18n } from '@/lib/i18n/context';

function isTabActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  if (href === '/mock') {
    return (
      pathname === '/mock' ||
      pathname === '/schreiben' ||
      pathname === '/practice' ||
      pathname === '/placement'
    );
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Native iOS-style translucent Bottom Tab Bar — rendered ONLY inside Telegram Mini App.
 * Returns null on regular web browsers (zero DOM impact outside Telegram).
 */
export function TmaBottomNav() {
  const { isMiniApp, haptic } = useTelegram();
  const pathname = usePathname();
  const { locale } = useI18n();

  if (!isMiniApp) return null;

  const labels = {
    home: locale === 'ru' ? 'Главная' : locale === 'de' ? 'Start' : 'Asosiy',
    plan: locale === 'ru' ? 'Календарь' : locale === 'de' ? 'Plan' : 'Reja',
    speak: locale === 'ru' ? 'Говорить' : locale === 'de' ? 'Sprechen' : 'Gaplashish',
    mock: 'Mock',
    profile: locale === 'ru' ? 'Профиль' : locale === 'de' ? 'Profil' : 'Profil',
  };

  const handleTap = () => {
    haptic.select();
  };

  return (
    <nav className="tma-bottom-nav" aria-label="Telegram Mini App navigation">
      <Link
        href="/"
        className={`tma-tab${isTabActive(pathname, '/') ? ' is-active' : ''}`}
        aria-current={isTabActive(pathname, '/') ? 'page' : undefined}
        onClick={handleTap}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1v-9.5Z" />
        </svg>
        <span>{labels.home}</span>
      </Link>

      <Link
        href="/plan"
        className={`tma-tab${isTabActive(pathname, '/plan') ? ' is-active' : ''}`}
        aria-current={isTabActive(pathname, '/plan') ? 'page' : undefined}
        onClick={handleTap}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="4.5" width="18" height="16.5" rx="3" />
          <line x1="3" y1="9.5" x2="21" y2="9.5" />
          <line x1="8" y1="2.5" x2="8" y2="6.5" />
          <line x1="16" y1="2.5" x2="16" y2="6.5" />
        </svg>
        <span>{labels.plan}</span>
      </Link>

      <Link
        href="/sprechen"
        className={`tma-tab tma-tab-center${isTabActive(pathname, '/sprechen') ? ' is-active' : ''}`}
        aria-current={isTabActive(pathname, '/sprechen') ? 'page' : undefined}
        onClick={() => haptic.impact('light')}
      >
        <span className="tma-tab-center-pill" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
            <rect x="9" y="3" width="6" height="11" rx="3" />
            <path d="M5.5 11a6.5 6.5 0 0 0 13 0" />
            <line x1="12" y1="17.5" x2="12" y2="21" />
          </svg>
          <span className="tma-tab-center-dot" />
        </span>
        <span>{labels.speak}</span>
      </Link>

      <Link
        href="/mock"
        className={`tma-tab${isTabActive(pathname, '/mock') ? ' is-active' : ''}`}
        aria-current={isTabActive(pathname, '/mock') ? 'page' : undefined}
        onClick={handleTap}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="4" y="3.5" width="16" height="17" rx="2.5" />
          <line x1="8" y1="8.5" x2="16" y2="8.5" />
          <line x1="8" y1="12.5" x2="16" y2="12.5" />
          <line x1="8" y1="16.5" x2="12.5" y2="16.5" />
        </svg>
        <span>{labels.mock}</span>
      </Link>

      <Link
        href="/profile"
        className={`tma-tab${isTabActive(pathname, '/profile') ? ' is-active' : ''}`}
        aria-current={isTabActive(pathname, '/profile') ? 'page' : undefined}
        onClick={handleTap}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="8" r="4" />
          <path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" />
        </svg>
        <span>{labels.profile}</span>
      </Link>
    </nav>
  );
}
