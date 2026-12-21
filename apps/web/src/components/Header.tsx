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
import { DoychoLogoMark } from './DoychoLogoMark';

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

  const desktopAppNavItems = [
    {
      href: '/',
      label: locale === 'ru' ? 'Главная' : locale === 'de' ? 'Start' : 'Asosiy',
    },
    {
      href: '/sprechen',
      label: locale === 'ru' ? 'Общение' : locale === 'de' ? 'Sprechen' : 'Gaplashish',
    },
    { href: '/mock', label: 'Mock' },
    { href: '/plan', label: t.nav.plan },
    ...(isAdminUser ? [{ href: '/admin', label: 'Admin' }] : []),
  ];

  const mobileAppNavItems = [
    {
      href: '/',
      label: locale === 'ru' ? 'Главная' : locale === 'de' ? 'Start' : 'Asosiy',
    },
    {
      href: '/sprechen',
      label: locale === 'ru' ? 'Общение' : locale === 'de' ? 'Sprechen' : 'Gaplashish',
    },
    { href: '/mock', label: 'Mock' },
    {
      href: '/vocabulary',
      label: locale === 'ru' ? 'Словарь' : locale === 'de' ? 'Vokabeln' : 'Lug‘at',
    },
    { href: '/plan', label: t.nav.plan },
    { href: '/pricing', label: t.nav.pricing },
    {
      href: '/profile',
      label: locale === 'ru' ? 'Профиль' : locale === 'de' ? 'Profil' : 'Profil',
    },
    ...(isAdminUser ? [{ href: '/admin', label: 'Admin' }] : []),
  ];

  const isNavItemActive = (href: string): boolean => {
    if (href === '/') return pathname === '/';
    if (href === '/mock') {
      return (
        pathname === '/mock' ||
        pathname === '/schreiben' ||
        pathname === '/practice' ||
        pathname === '/placement'
      );
    }
    return pathname === href;
  };

  const isGuest = !loading && !user;
  const desktopNavItems = isGuest ? guestNavItems : desktopAppNavItems;
  const mobileNavItems = isGuest ? guestNavItems : mobileAppNavItems;
  const guestCtaLabel =
    locale === 'ru' ? 'Бесплатный тест' : locale === 'de' ? 'Gratis-Test' : 'Bepul test';

  const userDisplayName =
    user?.full_name || user?.email || (user?.telegram_id ? `Telegram #${user.telegram_id}` : '');
  const shortDisplayName = userDisplayName.split('@')[0];
  const userInitials = (() => {
    const parts = shortDisplayName
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return shortDisplayName.slice(0, 2).toUpperCase() || 'DC';
  })();

  return (
    <>
    <header className="site-header">
      <a href="#main-content" className="skip-link">
        {t.nav.skipToContent}
      </a>

      <div className="container header-inner">
        <Link href="/" className="brand-mark" onClick={() => setMenuOpen(false)}>
          <DoychoLogoMark size={34} className="brand-logo-mark" />
          <span className="brand-wordmark">{t.meta.siteName}</span>
        </Link>

        <nav className="nav-desktop" aria-label="Main navigation">
          {desktopNavItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="nav-link"
              aria-current={isNavItemActive(item.href) ? 'page' : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="header-actions">
          <div className="lang-switch header-lang-desktop" role="group" aria-label="Language switcher">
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
            className="theme-toggle-btn header-theme-desktop"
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
            <div className="header-user-group">
              <Link
                href="/pricing"
                className="sw-vip-pill header-vip-pill"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M6 3h12l4 6-10 13L2 9l4-6z" />
                  <path d="M2 9h20" />
                </svg>
                <span>{locale === 'de' ? 'Pro' : 'VIP'}</span>
              </Link>
              <Link
                href="/profile"
                className="header-profile-pill"
                aria-current={pathname === '/profile' ? 'page' : undefined}
                title={userDisplayName}
              >
                <span className="header-avatar-badge" aria-hidden="true">
                  {userInitials}
                </span>
                <span className="header-profile-name">{shortDisplayName}</span>
              </Link>
              <button
                type="button"
                className="btn btn-outline header-action-btn header-logout-desktop"
                onClick={() => {
                  setMenuOpen(false);
                  logout();
                }}
              >
                {t.nav.logout}
              </button>
            </div>
          ) : (
            <div className="header-user-group">
              <button
                type="button"
                className="btn btn-outline header-action-btn"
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
                  className="btn btn-primary header-action-btn header-guest-cta"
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
          <div className="mobile-drawer-controls">
            <div className="lang-switch" role="group" aria-label="Language switcher">
              {LOCALES.map((item) => (
                <button
                  key={`drawer-${item.code}`}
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
              className="theme-toggle-btn drawer-theme-mobile"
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
              <Link
                href="/pricing"
                className="sw-vip-pill"
                style={{ minHeight: '44px', padding: '0 0.9rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem', textDecoration: 'none' }}
                onClick={() => setMenuOpen(false)}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M6 3h12l4 6-10 13L2 9l4-6z" />
                  <path d="M2 9h20" />
                </svg>
                <span>{locale === 'de' ? 'Pro' : 'VIP'}</span>
              </Link>
            ) : (
              isGuest && (
                <Link
                  href="/auth?next=/placement"
                  className="btn btn-primary"
                  style={{ minHeight: '44px' }}
                  onClick={() => {
                    setMenuOpen(false);
                    trackEvent('cta_click', { location: 'mobile_drawer', label: guestCtaLabel });
                  }}
                >
                  {guestCtaLabel}
                </Link>
              )
            )}
          </div>
          <ul className="mobile-nav-list">
            {isGuest && (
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
            )}
            {mobileNavItems.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="mobile-nav-link"
                  aria-current={isNavItemActive(item.href) ? 'page' : undefined}
                  onClick={() => setMenuOpen(false)}
                >
                  {item.label}
                </Link>
              </li>
            ))}
            {!loading && user && (
              <li>
                <button
                  type="button"
                  className="mobile-nav-link"
                  style={{ width: '100%', textAlign: 'left', background: 'transparent', border: 0, cursor: 'pointer', color: 'var(--rose)' }}
                  onClick={() => {
                    setMenuOpen(false);
                    logout();
                  }}
                >
                  {t.nav.logout}
                </button>
              </li>
            )}
          </ul>
        </nav>
      )}
    </header>
    {authModalOpen && <AuthModalCard asOverlay onClose={() => setAuthModalOpen(false)} />}
    </>
  );
}
