'use client';

export type AnalyticsEventName =
  | 'page_view'
  | 'scroll_25'
  | 'scroll_50'
  | 'scroll_75'
  | 'scroll_100'
  | 'cta_click'
  | 'demo_start'
  | 'demo_complete'
  | 'faq_open'
  | 'pricing_view'
  | 'plan_select'
  | 'lang_switch'
  | 'lead_telegram_click'
  | 'b2b_form_submit';

export type CookieConsentStatus = 'accepted' | 'declined' | null;

export const COOKIE_CONSENT_KEY = 'sprachwerk_cookie_consent';
const UTM_STORAGE_KEY = 'sprachwerk_utm_params';
const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const;

export interface AnalyticsPayload {
  event: AnalyticsEventName;
  timestamp: string;
  path: string;
  locale: string;
  device: 'mobile' | 'tablet' | 'desktop';
  utm: Partial<Record<(typeof UTM_KEYS)[number], string>>;
  params?: Record<string, string | number | boolean | undefined>;
}

declare global {
  interface Window {
    dataLayer?: Array<Record<string, unknown>>;
  }
}

export function getCookieConsent(): CookieConsentStatus {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(COOKIE_CONSENT_KEY);
    if (val === 'accepted' || val === 'declined') return val;
    return null;
  } catch {
    return null;
  }
}

export function hasAnalyticsConsent(): boolean {
  return getCookieConsent() === 'accepted';
}

export function setCookieConsent(status: 'accepted' | 'declined'): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(COOKIE_CONSENT_KEY, status);
  } catch {
    // Ignore private browsing storage errors
  }
  window.dispatchEvent(new CustomEvent('sprachwerk:consent-change', { detail: { status } }));
}

function getDeviceType(): 'mobile' | 'tablet' | 'desktop' {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth;
  if (w < 768) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
}

function getUtmParams(): Partial<Record<(typeof UTM_KEYS)[number], string>> {
  if (typeof window === 'undefined') return {};
  const result: Partial<Record<(typeof UTM_KEYS)[number], string>> = {};
  try {
    const search = new URLSearchParams(window.location.search);
    let foundInUrl = false;
    for (const key of UTM_KEYS) {
      const value = search.get(key);
      if (value) {
        result[key] = value;
        foundInUrl = true;
      }
    }
    if (foundInUrl) {
      window.sessionStorage.setItem(UTM_STORAGE_KEY, JSON.stringify(result));
      return result;
    }
    const stored = window.sessionStorage.getItem(UTM_STORAGE_KEY);
    if (stored) {
      return JSON.parse(stored) as Partial<Record<(typeof UTM_KEYS)[number], string>>;
    }
  } catch {
    // Ignore storage/URL parsing errors
  }
  return result;
}

export function trackEvent(
  name: AnalyticsEventName,
  params?: Record<string, string | number | boolean | undefined>
): void {
  if (typeof window === 'undefined') return;
  if (!hasAnalyticsConsent()) return;

  const payload: AnalyticsPayload = {
    event: name,
    timestamp: new Date().toISOString(),
    path: window.location.pathname,
    locale: document.documentElement.lang || 'uz-Latn',
    device: getDeviceType(),
    utm: getUtmParams(),
    params,
  };

  if (Array.isArray(window.dataLayer)) {
    window.dataLayer.push({
      event: payload.event,
      locale: payload.locale,
      device: payload.device,
      path: payload.path,
      ...payload.utm,
      ...payload.params,
    });
  }

  window.dispatchEvent(new CustomEvent('sprachwerk:analytics', { detail: payload }));

  const endpoint = process.env.NEXT_PUBLIC_ANALYTICS_ENDPOINT;
  if (endpoint && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    try {
      const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
      navigator.sendBeacon(endpoint, blob);
    } catch {
      // Non-blocking analytics delivery
    }
  }
}
