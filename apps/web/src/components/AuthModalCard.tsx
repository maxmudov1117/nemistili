'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n/context';
import { useAuth } from '@/lib/auth/context';
import {
  getGoogleLoginUrl,
  verifyTelegramCode,
} from '@/lib/api';

const CURRENT_YEAR = new Date().getFullYear();
const TELEGRAM_BOT_USERNAME = (process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || 'doychabot').replace(/^@/, '');
const TELEGRAM_BOT_HANDLE = `@${TELEGRAM_BOT_USERNAME}`;
const TELEGRAM_BOT_START_URL = `https://t.me/${TELEGRAM_BOT_USERNAME}?start=code`;

interface AuthModalCardProps {
  /** When provided, renders as an overlay modal dialog with backdrop and close button */
  onClose?: () => void;
  /** Render inside a modal backdrop overlay */
  asOverlay?: boolean;
  /** Initial error message (e.g. from OAuth callback query param) */
  initialError?: string;
}

export function AuthModalCard({ onClose, asOverlay = false, initialError = '' }: AuthModalCardProps) {
  const { locale, t } = useI18n();
  const { loginWithTokens } = useAuth();

  // Mandatory <16 age check & AI/voice consent (TZ 3.1 / 9.2)
  const [birthYear] = useState<string>('2005');
  const [ageAndAiConsent, setAgeAndAiConsent] = useState(false);

  const consentCopy =
    locale === 'ru'
      ? {
          label:
            'Мне исполнилось 16 лет (или я использую сервис с согласия родителей), и я согласен(на) на обработку моих голосовых и текстовых ответов с помощью ИИ',
          error:
            'Для входа подтвердите возраст (16+ или согласие родителей) и согласие на обработку голосовых и текстовых ответов с помощью ИИ.',
        }
      : locale === 'de'
        ? {
            label:
              'Ich bin mindestens 16 Jahre alt (oder nutze den Dienst mit Einwilligung meiner Eltern) und stimme der KI-Auswertung meiner Sprach- und Textantworten zu',
            error:
              'Bitte bestätigen Sie vor der Anmeldung Ihr Alter (16+ oder Elterneinwilligung) sowie die Einwilligung zur KI-Auswertung.',
          }
        : {
            label:
              'Men 16 yoshdan kattaman (yoki ota-onam ruxsati bilan) hamda ovoz va matn javoblarim AI tomonidan tahlil qilinishiga roziman',
            error:
              'Kirishdan oldin yosh tasdig‘i hamda ovoz va matn javoblaringiz AI tomonidan tahlil qilinishiga rozilik belgisini qo‘ying.',
          };

  const [googleLoading, setGoogleLoading] = useState(false);
  const [telegramCodeMode, setTelegramCodeMode] = useState(false);
  const [telegramCode, setTelegramCode] = useState('');
  const [telegramVerifying, setTelegramVerifying] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [errorMsg, setErrorMsg] = useState(initialError);

  const parsedYear = Number(birthYear);

  useEffect(() => {
    if (initialError) setErrorMsg(initialError);
  }, [initialError]);

  useEffect(() => {
    if (!asOverlay || !onClose) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [asOverlay, onClose]);

  const validateAgeAndConsent = (): boolean => {
    setErrorMsg('');
    if (!Number.isFinite(parsedYear) || parsedYear < 1940 || parsedYear > CURRENT_YEAR - 6) {
      setErrorMsg(t.auth.errorInvalidYear);
      return false;
    }

    if (!ageAndAiConsent) {
      setErrorMsg(consentCopy.error);
      return false;
    }
    return true;
  };

  const handleGoogleLogin = () => {
    if (!validateAgeAndConsent()) return;
    setGoogleLoading(true);
    const url = getGoogleLoginUrl(undefined, {
      age_confirmed: true,
      terms_and_ai_consent: true,
    });
    window.location.href = url;
  };

  const handleTelegramStart = () => {
    if (!validateAgeAndConsent()) return;
    setErrorMsg('');
    setTelegramCode('');
    setTelegramCodeMode(true);
    window.open(TELEGRAM_BOT_START_URL, '_blank', 'noopener,noreferrer');
  };

  const handleVerifyTelegramCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateAgeAndConsent()) return;
    const digits = telegramCode.replace(/\D/g, '');
    if (digits.length !== 6) {
      setErrorMsg("Iltimos, Telegram botdan olingan 6 xonali kodni to'liq kiriting.");
      return;
    }
    setTelegramVerifying(true);
    setErrorMsg('');
    try {
      const res = await verifyTelegramCode(digits, undefined, {
        age_confirmed: true,
        terms_and_ai_consent: true,
      });
      await loginWithTokens(res.access_token, res.refresh_token);
      setTelegramCodeMode(false);
      setTelegramCode('');
      if (onClose) {
        onClose();
      } else {
        setCompleted(true);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Kod noto'g'ri yoki muddati tugagan. Botda /start bosib yangi kod oling."
      );
    } finally {
      setTelegramVerifying(false);
    }
  };

  const cardContent = (
    <div
      role="dialog"
      aria-modal={asOverlay ? 'true' : undefined}
      aria-labelledby="auth-modal-title"
      style={{
        width: '100%',
        maxWidth: '460px',
        backgroundColor: 'var(--surface)',
        color: 'var(--ink)',
        border: '1px solid var(--rule-strong)',
        borderRadius: 'var(--radius)',
        overflow: 'hidden',
        isolation: 'isolate',
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Swiss Modal Header Bar */}
      <div
        className="row-between"
        style={{
          padding: '0.875rem 1.25rem',
          borderBottom: '1px solid var(--rule)',
          backgroundColor: 'var(--surface-alt)',
        }}
      >
        <div className="row-wrap" style={{ gap: '0.5rem' }}>
          <span className="brand-square" aria-hidden="true" style={{ width: '28px', height: '28px', fontSize: '0.88rem' }}>
            S
          </span>
          <span className="kicker kicker-accent">{t.auth.kicker}</span>
        </div>

        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label={t.nav.close}
            style={{
              background: 'var(--surface)',
              border: '1px solid var(--rule)',
              borderRadius: 'var(--radius)',
              color: 'var(--ink)',
              width: '32px',
              height: '32px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        ) : (
          <Link
            href="/"
            aria-label={t.nav.close}
            style={{
              background: 'var(--surface)',
              border: '1px solid var(--rule)',
              borderRadius: 'var(--radius)',
              color: 'var(--ink)',
              width: '32px',
              height: '32px',
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </Link>
        )}
      </div>

      {/* Modal Body */}
      <div style={{ padding: '1.5rem 1.5rem 1.75rem', backgroundColor: 'var(--surface)' }}>
        {completed ? (
          <div className="stack-md" role="status" aria-live="polite">
            <h2 id="auth-modal-title" className="section-heading">
              {t.auth.successTitle}
            </h2>
            <p className="small muted">{t.auth.successDesc}</p>
            <div className="row-wrap" style={{ paddingTop: '0.5rem' }}>
              <Link href="/placement" className="btn btn-primary" onClick={onClose} style={{ flex: 1 }}>
                {t.nav.placement} →
              </Link>
              <Link href="/sprechen" className="btn btn-outline" onClick={onClose} style={{ flex: 1 }}>
                {t.nav.sprechen}
              </Link>
            </div>
          </div>
        ) : (
          <div className="stack-md">
            <div className="stack-xs">
              <h1
                id="auth-modal-title"
                className="font-serif"
                style={{ fontSize: '1.65rem', lineHeight: 1.15, fontWeight: 500, letterSpacing: '-0.02em' }}
              >
                {t.auth.title}
              </h1>
              <p className="small muted">{t.auth.subtitle}</p>
            </div>

            {/* Telegram 6-Digit Code Entry Box */}
            {telegramCodeMode ? (
              <form
                onSubmit={handleVerifyTelegramCode}
                className="stack-sm"
                style={{
                  padding: '1rem',
                  border: '1px solid var(--ink)',
                  backgroundColor: 'var(--bg)',
                }}
              >
                <div className="row-between">
                  <strong className="small">Telegram orqali tasdiqlash</strong>
                  <span className="tag font-mono">{TELEGRAM_BOT_HANDLE}</span>
                </div>
                <p className="small muted">
                  1. Botni ochib <span className="font-mono" style={{ color: 'var(--ink)' }}>/start</span> bosing.<br />
                  2. Bot yuborgan <strong>6 xonali kodni</strong> shu yerga kiriting.
                </p>

                <div className="field">
                  <label htmlFor="tg-login-code" className="label">
                    6 XONALI KIRISH KODI
                  </label>
                  <input
                    id="tg-login-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="123456"
                    className="input font-mono"
                    style={{
                      fontSize: '1.35rem',
                      letterSpacing: '0.28em',
                      textAlign: 'center',
                      fontWeight: 600,
                    }}
                    value={telegramCode}
                    onChange={(e) => setTelegramCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    autoFocus
                    required
                  />
                </div>

                <div className="row-wrap" style={{ paddingTop: '0.25rem' }}>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={telegramVerifying || telegramCode.length !== 6}
                    style={{ flex: 1 }}
                  >
                    {telegramVerifying ? 'Tekshirilmoqda...' : 'Kodni tasdiqlash'}
                  </button>
                </div>

                <div className="row-between" style={{ paddingTop: '0.25rem' }}>
                  <a
                    href={TELEGRAM_BOT_START_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-ghost btn-sm"
                  >
                    Botni ochish ({TELEGRAM_BOT_HANDLE}) ↗
                  </a>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setTelegramCodeMode(false);
                      setTelegramCode('');
                      setErrorMsg('');
                    }}
                  >
                    {t.auth.telegramCancel}
                  </button>
                </div>
              </form>
            ) : (
              /* Google and Telegram ONLY */
              <div className="stack-xs" role="group" aria-label={t.auth.tabOAuth}>
                <button
                  type="button"
                  className="btn btn-dark"
                  disabled={googleLoading}
                  onClick={handleGoogleLogin}
                  style={{ width: '100%', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.35rem 0.65rem', padding: '0.75rem 1rem', textAlign: 'left' }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>
                      <path d="M20.5 12.2c0-.7-.06-1.35-.18-2H12v3.8h4.75a4.1 4.1 0 0 1-1.77 2.68v2.22h2.86c1.68-1.54 2.66-3.82 2.66-6.7Z" />
                      <path d="M12 20.5c2.4 0 4.4-.8 5.84-2.15l-2.86-2.22c-.8.54-1.82.87-2.98.87-2.3 0-4.24-1.55-4.94-3.64H4.1v2.28A8.5 8.5 0 0 0 12 20.5Z" />
                      <path d="M7.06 13.36a5.1 5.1 0 0 1 0-3.22V7.86H4.1a8.5 8.5 0 0 0 0 7.78l2.96-2.28Z" />
                      <path d="M12 6.5c1.3 0 2.47.45 3.39 1.33l2.54-2.54A8.5 8.5 0 0 0 4.1 7.86l2.96 2.28C7.76 8.05 9.7 6.5 12 6.5Z" />
                    </svg>
                    <span>{googleLoading ? t.auth.redirectingGoogle : t.auth.googleBtn}</span>
                  </span>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>
                    <path d="M4.5 12h15M13.5 6l6 6-6 6" />
                  </svg>
                </button>

                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={googleLoading}
                  onClick={handleTelegramStart}
                  style={{ width: '100%', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.35rem 0.65rem', padding: '0.75rem 1rem', textAlign: 'left' }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>
                      <path d="M21 4.5L3.5 11.4l6.2 2.1 2.2 6.2 3.1-3.3 4.3 3.1L21 4.5Z" />
                      <path d="M9.7 13.5L21 4.5" />
                    </svg>
                    <span>{t.auth.telegramBtn}</span>
                  </span>
                  <span className="font-mono xs muted" style={{ overflowWrap: 'anywhere' }}>{TELEGRAM_BOT_HANDLE}</span>
                </button>

                {/* Mandatory Age (16+) & AI/Voice Processing Consent (TZ 3.1 / 9.2) */}
                <label
                  htmlFor="auth-age-ai-consent"
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '0.625rem',
                    marginTop: '0.5rem',
                    padding: '0.75rem',
                    border: `1px solid ${!ageAndAiConsent && errorMsg ? 'var(--accent)' : 'var(--rule)'}`,
                    borderRadius: 'var(--radius)',
                    backgroundColor: 'var(--surface-alt)',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    id="auth-age-ai-consent"
                    type="checkbox"
                    checked={ageAndAiConsent}
                    onChange={(e) => {
                      setAgeAndAiConsent(e.target.checked);
                      if (e.target.checked && errorMsg === consentCopy.error) {
                        setErrorMsg('');
                      }
                    }}
                    style={{
                      marginTop: '0.1875rem',
                      width: '16px',
                      height: '16px',
                      accentColor: 'var(--accent)',
                      flexShrink: 0,
                      cursor: 'pointer',
                    }}
                    required
                  />
                  <span className="xs" style={{ lineHeight: 1.45, color: 'var(--ink)' }}>
                    {consentCopy.label}
                  </span>
                </label>
              </div>
            )}

            {errorMsg && (
              <p role="alert" className="xs" style={{ color: 'var(--accent)', fontWeight: 500 }}>
                {errorMsg}
              </p>
            )}

            <p className="xs muted" style={{ borderTop: '1px solid var(--rule)', paddingTop: '0.75rem' }}>
              {t.auth.privacyFootNote}
            </p>
          </div>
        )}
      </div>
    </div>
  );

  if (asOverlay) {
    const overlay = (
      <div
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 1000,
          backgroundColor: 'rgba(17, 17, 16, 0.62)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1rem',
          overflowY: 'auto',
          WebkitOverflowScrolling: 'touch',
        }}
      >
        {cardContent}
      </div>
    );
    return typeof document !== 'undefined' ? createPortal(overlay, document.body) : null;
  }

  return cardContent;
}
