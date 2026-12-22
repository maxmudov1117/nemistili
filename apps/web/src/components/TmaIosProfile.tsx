'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth/context';
import { useI18n } from '@/lib/i18n/context';
import { useTheme } from '@/lib/theme/context';
import { useTelegram } from '@/lib/telegram/context';
import type { Locale } from '@/lib/i18n/types';
import { PRACTICE_DAYS, PRACTICE_MINUTES } from '@/lib/practiceSchedule';
import type { UserQuotaSummary } from '@/lib/api';

interface ProfileCopy {
  title: string;
  defaultName: string;
  subGroup: string;
  planLabel: string;
  speakingLabel: string;
  schreibenLabel: string;
  unlimited: string;
  minUnit: string;
  pcsUnit: string;
  renewsLabel: string;
  noExpiry: string;
  learningGroup: string;
  goalLabel: string;
  daysLabel: string;
  minutesLabel: string;
  vocabLabel: string;
  telegramLabel: string;
  linked: string;
  linkAction: string;
  settingsGroup: string;
  languageLabel: string;
  themeLabel: string;
  dark: string;
  light: string;
  deleteAudioConfirm: string;
  yes: string;
  no: string;
  deleteAudio: string;
  logout: string;
  dateLocale: string;
}

const COPY: Record<Locale, ProfileCopy> = {
  'uz-Latn': {
    title: 'Profil',
    defaultName: 'doycha O‘quvchi',
    subGroup: 'OBUNA',
    planLabel: 'Tarif',
    speakingLabel: 'Speaking',
    schreibenLabel: 'Schreiben',
    unlimited: 'Cheksiz',
    minUnit: 'daq',
    pcsUnit: 'ta',
    renewsLabel: 'Yangilanadi',
    noExpiry: 'Cheklanmagan',
    learningGroup: 'O‘QUV MA’LUMOTLARI',
    goalLabel: 'Maqsad',
    daysLabel: 'Haftada, kun',
    minutesLabel: 'Kuniga, daqiqa',
    vocabLabel: 'Lug‘at va xatolarim',
    telegramLabel: 'Telegram',
    linked: 'Ulangan',
    linkAction: 'Bog‘lash',
    settingsGroup: 'SOZLAMALAR',
    languageLabel: 'Til',
    themeLabel: 'Ko‘rinish',
    dark: 'Tungi',
    light: 'Yorug‘',
    deleteAudioConfirm: 'Audio yozuvlar o‘chirilsinmi?',
    yes: 'Ha',
    no: 'Yo‘q',
    deleteAudio: 'Ovoz yozuvlarini o‘chirish',
    logout: 'Chiqish',
    dateLocale: 'uz-UZ',
  },
  ru: {
    title: 'Профиль',
    defaultName: 'Ученик doycha',
    subGroup: 'ПОДПИСКА',
    planLabel: 'Тариф',
    speakingLabel: 'Speaking',
    schreibenLabel: 'Schreiben',
    unlimited: 'Безлимит',
    minUnit: 'мин',
    pcsUnit: 'шт',
    renewsLabel: 'Продление',
    noExpiry: 'Бессрочно',
    learningGroup: 'ОБУЧЕНИЕ',
    goalLabel: 'Цель',
    daysLabel: 'Дней в неделю',
    minutesLabel: 'Минут в день',
    vocabLabel: 'Словарь и ошибки',
    telegramLabel: 'Telegram',
    linked: 'Подключён',
    linkAction: 'Привязать',
    settingsGroup: 'НАСТРОЙКИ',
    languageLabel: 'Язык',
    themeLabel: 'Тема',
    dark: 'Тёмная',
    light: 'Светлая',
    deleteAudioConfirm: 'Удалить все аудиозаписи?',
    yes: 'Да',
    no: 'Нет',
    deleteAudio: 'Удалить аудиозаписи',
    logout: 'Выйти',
    dateLocale: 'ru-RU',
  },
  de: {
    title: 'Profil',
    defaultName: 'doycha Lernende/r',
    subGroup: 'ABONNEMENT',
    planLabel: 'Tarif',
    speakingLabel: 'Speaking',
    schreibenLabel: 'Schreiben',
    unlimited: 'Unbegrenzt',
    minUnit: 'Min.',
    pcsUnit: 'x',
    renewsLabel: 'Verlängerung',
    noExpiry: 'Unbegrenzt',
    learningGroup: 'LERNEN',
    goalLabel: 'Ziel',
    daysLabel: 'Tage pro Woche',
    minutesLabel: 'Minuten pro Tag',
    vocabLabel: 'Vokabeln & Fehler',
    telegramLabel: 'Telegram',
    linked: 'Verbunden',
    linkAction: 'Verbinden',
    settingsGroup: 'EINSTELLUNGEN',
    languageLabel: 'Sprache',
    themeLabel: 'Design',
    dark: 'Dunkel',
    light: 'Hell',
    deleteAudioConfirm: 'Alle Audioaufnahmen löschen?',
    yes: 'Ja',
    no: 'Nein',
    deleteAudio: 'Audioaufnahmen löschen',
    logout: 'Abmelden',
    dateLocale: 'de-DE',
  },
};

function formatShortDate(iso: string | null | undefined, dateLocale: string, fallback: string): string {
  if (!iso) return fallback;
  try {
    return new Date(iso).toLocaleDateString(dateLocale, {
      day: '2-digit',
      month: 'short',
    });
  } catch {
    return iso.slice(0, 10);
  }
}

interface TmaIosProfileProps {
  quota: UserQuotaSummary | null;
  quotaLoading: boolean;
  targetLevel: 'A1' | 'A2' | 'B1' | 'B2';
  onChangeSchedule: (change: {
    practice_days_per_week?: number;
    daily_practice_minutes?: number;
  }) => Promise<void>;
  onChangeTargetLevel: (level: 'A1' | 'A2' | 'B1' | 'B2') => Promise<void>;
  onDeleteAudio: () => Promise<void>;
  audioDeleting: boolean;
  onLinkMiniApp: () => Promise<void>;
  tgLinking: boolean;
  statusMessage: string;
  errorMessage: string;
}

/**
 * Native iOS Settings-style Grouped List Profile — rendered ONLY inside Telegram Mini App.
 */
export function TmaIosProfile({
  quota,
  quotaLoading,
  targetLevel,
  onChangeTargetLevel,
  onChangeSchedule,
  onDeleteAudio,
  audioDeleting,
  onLinkMiniApp,
  tgLinking,
  statusMessage,
  errorMessage,
}: TmaIosProfileProps) {
  const router = useRouter();
  const { user, logout } = useAuth();
  const { locale, setLocale } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const { haptic, initData } = useTelegram();
  const [confirmAudio, setConfirmAudio] = useState(false);

  const c = COPY[locale];
  const displayName = user?.full_name || user?.email || c.defaultName;
  const handleText = user?.telegram_username
    ? `@${user.telegram_username}`
    : user?.email || (user?.telegram_id ? `TG #${user.telegram_id}` : '—');
  const initials =
    displayName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0] || '')
      .join('')
      .toUpperCase() || 'DC';

  const planBadge = quota?.plan_name || user?.plan_name || 'Freemium';

  return (
    <div className="tma-page">
      <header className="tma-ios-header">
        <h1 className="tma-ios-title">{c.title}</h1>
      </header>

      {(statusMessage || errorMessage) && (
        <div className={`tma-ios-alert${errorMessage ? ' is-error' : ' is-ok'}`} role="status">
          {errorMessage || statusMessage}
        </div>
      )}

      {/* Identity Header Card */}
      <section className="tma-ios-id-card">
        <div className="tma-ios-avatar" aria-hidden="true">
          {initials}
        </div>
        <div className="tma-ios-id-meta">
          <strong>{displayName}</strong>
          <span>{handleText}</span>
        </div>
        <span className="tma-ios-plan-pill">{planBadge}</span>
      </section>

      {/* OBUNA / ПОДПИСКА / ABONNEMENT Group */}
      <section className="tma-ios-section">
        <span className="tma-ios-kicker">{c.subGroup}</span>
        <div className="tma-ios-group">
          <Link href="/pricing" className="tma-ios-row" onClick={() => haptic.select()}>
            <span className="tma-ios-row-left">
              <span className="tma-ios-icon-box" style={{ background: '#FF9500' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 3h12l4 6-10 13L2 9l4-6z" />
                </svg>
              </span>
              <span className="tma-ios-row-label">{c.planLabel}</span>
            </span>
            <span className="tma-ios-row-value">
              {quotaLoading ? '...' : planBadge}
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 18l6-6-6-6" />
              </svg>
            </span>
          </Link>

          <div className="tma-ios-row">
            <span className="tma-ios-row-left">
              <span className="tma-ios-icon-box" style={{ background: '#34C759' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="9" y="3" width="6" height="11" rx="3" />
                  <path d="M5.5 11a6.5 6.5 0 0 0 13 0" />
                </svg>
              </span>
              <span className="tma-ios-row-label">{c.speakingLabel}</span>
            </span>
            <span className="tma-ios-row-value font-mono">
              {quotaLoading
                ? '...'
                : quota
                  ? quota.is_unlimited
                    ? c.unlimited
                    : `${quota.speaking_used_min} / ${quota.speaking_plan_limit_min} ${c.minUnit}`
                  : '—'}
            </span>
          </div>

          <div className="tma-ios-row">
            <span className="tma-ios-row-left">
              <span className="tma-ios-icon-box" style={{ background: '#5856D6' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                </svg>
              </span>
              <span className="tma-ios-row-label">{c.schreibenLabel}</span>
            </span>
            <span className="tma-ios-row-value font-mono">
              {quotaLoading
                ? '...'
                : quota
                  ? quota.is_unlimited || quota.writing_limit === null
                    ? c.unlimited
                    : `${quota.writing_used} / ${quota.writing_limit} ${c.pcsUnit}`
                  : '—'}
            </span>
          </div>

          <div className="tma-ios-row">
            <span className="tma-ios-row-left">
              <span className="tma-ios-icon-box" style={{ background: '#007AFF' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="4.5" width="18" height="16.5" rx="3" />
                  <line x1="3" y1="9.5" x2="21" y2="9.5" />
                </svg>
              </span>
              <span className="tma-ios-row-label">{c.renewsLabel}</span>
            </span>
            <span className="tma-ios-row-value">
              {formatShortDate(quota?.current_period_end, c.dateLocale, c.noExpiry)}
            </span>
          </div>
        </div>
      </section>

      {/* O'QUV MA'LUMOTLARI / ОБУЧЕНИЕ / LERNEN Group */}
      <section className="tma-ios-section">
        <span className="tma-ios-kicker">{c.learningGroup}</span>
        <div className="tma-ios-group">
          <div className="tma-ios-row">
            <span className="tma-ios-row-left">
              <span className="tma-ios-icon-box" style={{ background: '#F05545' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="9" />
                  <circle cx="12" cy="12" r="4" />
                </svg>
              </span>
              <span className="tma-ios-row-label">{c.goalLabel}</span>
            </span>
            <div className="tma-ios-segment">
              {(['A1', 'A2', 'B1', 'B2'] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  className={targetLevel === lvl ? 'is-active' : ''}
                  onClick={() => {
                    haptic.select();
                    void onChangeTargetLevel(lvl);
                  }}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          <div className="tma-ios-row">
            <span className="tma-ios-row-left">
              <span className="tma-ios-icon-box" style={{ background: '#34C759' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="3" y="4.5" width="18" height="16.5" rx="3" />
                  <line x1="3" y1="9.5" x2="21" y2="9.5" />
                </svg>
              </span>
              <span className="tma-ios-row-label">{c.daysLabel}</span>
            </span>
            <div className="tma-ios-segment" role="group" aria-label={c.daysLabel}>
              {PRACTICE_DAYS.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={user?.practice_days_per_week === value ? 'is-active' : ''}
                  aria-pressed={user?.practice_days_per_week === value}
                  onClick={() => {
                    haptic.select();
                    void onChangeSchedule({ practice_days_per_week: value });
                  }}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>

          <div className="tma-ios-row">
            <span className="tma-ios-row-left">
              <span className="tma-ios-icon-box" style={{ background: '#5856D6' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v5l3 2" />
                </svg>
              </span>
              <span className="tma-ios-row-label">{c.minutesLabel}</span>
            </span>
            <div className="tma-ios-segment" role="group" aria-label={c.minutesLabel}>
              {PRACTICE_MINUTES.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={user?.daily_practice_minutes === value ? 'is-active' : ''}
                  aria-pressed={user?.daily_practice_minutes === value}
                  onClick={() => {
                    haptic.select();
                    void onChangeSchedule({ daily_practice_minutes: value });
                  }}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>

          <Link href="/vocabulary" className="tma-ios-row" onClick={() => haptic.select()}>
            <span className="tma-ios-row-left">
              <span className="tma-ios-icon-box" style={{ background: '#AF52DE' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                  <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                </svg>
              </span>
              <span className="tma-ios-row-label">{c.vocabLabel}</span>
            </span>
            <span className="tma-ios-row-value">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 18l6-6-6-6" />
              </svg>
            </span>
          </Link>

          <div className="tma-ios-row">
            <span className="tma-ios-row-left">
              <span className="tma-ios-icon-box" style={{ background: '#2AABEE' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 4.5L3.5 11.4l6.2 2.1 2.2 6.2 3.1-3.3 4.3 3.1L21 4.5Z" />
                </svg>
              </span>
              <span className="tma-ios-row-label">{c.telegramLabel}</span>
            </span>
            {user?.telegram_id ? (
              <span className="tma-ios-row-value">{c.linked}</span>
            ) : (
              <button
                type="button"
                className="tma-ios-text-btn"
                disabled={tgLinking || !initData}
                onClick={() => {
                  haptic.impact('light');
                  void onLinkMiniApp();
                }}
              >
                {tgLinking ? '...' : c.linkAction}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* SOZLAMALAR / НАСТРОЙКИ / EINSTELLUNGEN Group */}
      <section className="tma-ios-section">
        <span className="tma-ios-kicker">{c.settingsGroup}</span>
        <div className="tma-ios-group">
          <div className="tma-ios-row">
            <span className="tma-ios-row-left">
              <span className="tma-ios-icon-box" style={{ background: '#64748B' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M3 12h18" />
                  <path d="M12 3a14 14 0 0 1 0 18" />
                </svg>
              </span>
              <span className="tma-ios-row-label">{c.languageLabel}</span>
            </span>
            <div className="tma-ios-segment">
              {([
                { code: 'uz-Latn', label: 'UZ' },
                { code: 'ru', label: 'RU' },
                { code: 'de', label: 'DE' },
              ] as Array<{ code: Locale; label: string }>).map((item) => (
                <button
                  key={item.code}
                  type="button"
                  className={locale === item.code ? 'is-active' : ''}
                  onClick={() => {
                    haptic.select();
                    setLocale(item.code);
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            className="tma-ios-row"
            onClick={() => {
              haptic.select();
              toggleTheme();
            }}
          >
            <span className="tma-ios-row-left">
              <span className="tma-ios-icon-box" style={{ background: '#1B204A' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#FACC2E" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20.25 14.75A8.5 8.5 0 0 1 9.25 3.75a8.5 8.5 0 1 0 11 11Z" />
                </svg>
              </span>
              <span className="tma-ios-row-label">{c.themeLabel}</span>
            </span>
            <span className="tma-ios-row-value">
              {theme === 'dark' ? c.dark : c.light}
            </span>
          </button>

          {confirmAudio ? (
            <div className="tma-ios-row">
              <span className="tma-ios-row-label" style={{ fontSize: '0.86rem' }}>
                {c.deleteAudioConfirm}
              </span>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="tma-ios-text-btn"
                  onClick={() => setConfirmAudio(false)}
                >
                  {c.no}
                </button>
                <button
                  type="button"
                  className="tma-ios-text-btn is-danger"
                  disabled={audioDeleting}
                  onClick={() => {
                    haptic.notify('warning');
                    void onDeleteAudio().finally(() => setConfirmAudio(false));
                  }}
                >
                  {audioDeleting ? '...' : c.yes}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="tma-ios-row"
              onClick={() => {
                haptic.select();
                setConfirmAudio(true);
              }}
            >
              <span className="tma-ios-row-label">{c.deleteAudio}</span>
            </button>
          )}

          <button
            type="button"
            className="tma-ios-row"
            onClick={() => {
              haptic.impact('medium');
              logout();
              router.replace('/');
            }}
          >
            <span className="tma-ios-row-label is-danger">{c.logout}</span>
          </button>
        </div>
      </section>
    </div>
  );
}
