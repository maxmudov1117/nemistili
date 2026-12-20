'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useI18n } from '@/lib/i18n/context';
import { useAuth } from '@/lib/auth/context';
import { useTheme } from '@/lib/theme/context';
import type { Locale } from '@/lib/i18n/types';
import { trackEvent } from '@/lib/analytics';
import { AuthModalCard } from './AuthModalCard';

const LOCALES: { code: Locale; label: string }[] = [
  { code: 'uz-Latn', label: 'UZ' },
  { code: 'ru', label: 'RU' },
  { code: 'de', label: 'DE' },
];

export function Header() {
  const pathname = usePathname();
  const { locale, setLocale, t } = useI18n();
  const { user, loading, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const themeToggleLabel =
    theme === 'dark'
      ? locale === 'ru'
        ? 'Светлая тема'
        : locale === 'de'
          ? 'Helles Design'
          : 'Yorug‘ rejim'
      : locale === 'ru'
        ? 'Тёмная тема'
        : locale === 'de'
          ? 'Dunkles Design'
          : 'Tungi rejim';

  const guestNavItems = [
    {
      href: '/#how-it-works',
      label: locale === 'ru' ? 'Как это работает' : locale === 'de' ? 'Ablauf' : 'Qanday ishlaydi',
    },
    {
      href: '/#formats',
      label: locale === 'ru' ? 'Форматы B1/B2' : locale === 'de' ? 'Formate' : 'Formatlar',
    },
    {
      href: '/#pricing',
      label: locale === 'ru' ? 'Тарифы' : locale === 'de' ? 'Preise' : 'Narxlar',
    },
    {
      href: '/#faq',
      label: 'FAQ',
    },
  ];

  const isAdminUser = Boolean(
    user?.roles?.some((r) => ['super_admin', 'content_editor', 'support'].includes(r))
  );

  const appNavItems = [
    { href: '/placement', label: t.nav.placement },
    { href: '/sprechen', label: t.nav.sprechen },
    { href: '/schreiben', label: t.nav.schreiben },
    { href: '/practice', label: t.nav.practice },
    { href: '/plan', label: t.nav.plan },
    { href: '/pricing', label: t.nav.pricing },
    {
      href: '/profile',
      label: locale === 'ru' ? 'Профиль' : locale === 'de' ? 'Profil' : 'Profil',
    },
    ...(isAdminUser ? [{ href: '/admin', label: 'Admin' }] : []),
  ];

  const isGuest = !loading && !user;
  const navItems = isGuest ? guestNavItems : appNavItems;
  const guestCtaLabel =
    locale === 'ru' ? 'Бесплатный тест' : locale === 'de' ? 'Gratis-Test' : 'Bepul test';

  const userDisplayName =
    user?.full_name || user?.email || (user?.telegram_id ? `Telegram #${user.telegram_id}` : '');

  return (
    <header className="site-header">
      <a href="#main-content" className="skip-link">
        {t.nav.skipToContent}
      </a>

      <div className="container header-inner">
        <Link href="/" className="brand-mark" onClick={() => setMenuOpen(false)}>
          <span className="brand-square" aria-hidden="true" />
          <span>{t.meta.siteName}</span>
        </Link>

        <nav className="nav-desktop" aria-label="Main navigation">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="nav-link"
              aria-current={pathname === item.href ? 'page' : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="row-wrap" style={{ gap: '0.5rem' }}>
          <div className="lang-switch" role="group" aria-label="Language switcher">
            {LOCALES.map((item) => (
              <button
                key={item.code}
                type="button"
                className="lang-btn"
                aria-pressed={locale === item.code}
                onClick={() => {
                  setLocale(item.code);
                  trackEvent('lang_switch', { locale: item.code });
                }}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="theme-toggle-btn"
            onClick={toggleTheme}
            aria-label={themeToggleLabel}
            aria-pressed={theme === 'dark'}
            title={themeToggleLabel}
          >
            {theme === 'dark' ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2.5v2.5M12 19v2.5M4.93 4.93l1.77 1.77M17.3 17.3l1.77 1.77M2.5 12H5M19 12h2.5M4.93 19.07l1.77-1.77M17.3 6.7l1.77-1.77" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M20.25 14.75A8.5 8.5 0 0 1 9.25 3.75a8.5 8.5 0 1 0 11 11Z" />
              </svg>
            )}
          </button>

          {!loading && user ? (
            <div className="row-wrap" style={{ gap: '0.5rem', alignItems: 'center' }}>
              <span
                className="xs"
                style={{
                  fontWeight: 500,
                  maxWidth: '150px',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
                title={userDisplayName}
              >
                {userDisplayName}
              </span>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setMenuOpen(false);
                  logout();
                }}
              >
                {t.nav.logout}
              </button>
            </div>
          ) : (
            <div className="row-wrap" style={{ gap: '0.5rem' }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setMenuOpen(false);
                  setAuthModalOpen(true);
                }}
                aria-haspopup="dialog"
              >
                {t.nav.auth}
              </button>
              {isGuest && (
                <Link
                  href="/auth?next=/placement"
                  className="btn btn-primary btn-sm header-guest-cta"
                  onClick={() => trackEvent('cta_click', { location: 'header', label: guestCtaLabel })}
                >
                  {guestCtaLabel}
                </Link>
              )}
            </div>
          )}

          <button
            type="button"
            className="mobile-menu-btn"
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-drawer"
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {menuOpen ? t.nav.close : t.nav.menu}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav id="mobile-nav-drawer" className="mobile-drawer" aria-label="Mobile navigation">
          <ul className="mobile-nav-list">
            <li>
              <Link
                href="/"
                className="mobile-nav-link"
                aria-current={pathname === '/' ? 'page' : undefined}
                onClick={() => setMenuOpen(false)}
              >
                {t.nav.home}
              </Link>
            </li>
            {navItems.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="mobile-nav-link"
                  aria-current={pathname === item.href ? 'page' : undefined}
                  onClick={() => setMenuOpen(false)}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
      {authModalOpen && <AuthModalCard asOverlay onClose={() => setAuthModalOpen(false)} />}
    </header>
  );
}
