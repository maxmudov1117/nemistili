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
  | 'mini_test_start'
  | 'mini_test_complete';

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
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    ym?: ((...args: unknown[]) => void) & { a?: unknown[]; l?: number };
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

const GA_ID = (process.env.NEXT_PUBLIC_GA_ID || '').trim();
const YM_ID = Number(process.env.NEXT_PUBLIC_YM_ID || 0);
let analyticsReady = false;

function appendScript(src: string): void {
  const el = document.createElement('script');
  el.async = true;
  el.src = src;
  document.head.appendChild(el);
}

/** Address without query or hash: they can carry login tokens, which must never leave the site. */
function cleanUrl(): string {
  return `${window.location.origin}${window.location.pathname}`;
}

/** Load Google Analytics and Yandex Metrica, only after consent and only when IDs are configured. */
export function initAnalytics(): void {
  if (typeof window === 'undefined' || analyticsReady || !hasAnalyticsConsent()) return;
  analyticsReady = true;

  if (GA_ID) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() {
      // gtag.js expects the `arguments` object itself, not an array.
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer?.push(arguments);
    };
    window.gtag('js', new Date());
    window.gtag('config', GA_ID, { send_page_view: false, page_location: cleanUrl() });
    appendScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`);
  }

  if (YM_ID) {
    const queue: NonNullable<Window['ym']> = (...args: unknown[]) => {
      (queue.a = queue.a || []).push(args);
    };
    queue.l = Date.now();
    window.ym = queue;
    window.ym(YM_ID, 'init', { defer: true, clickmap: false, trackLinks: false, webvisor: false });
    appendScript('https://mc.yandex.ru/metrika/tag.js');
  }
}

function sendToProviders(payload: AnalyticsPayload): void {
  const params = { ...payload.utm, ...payload.params, ui_locale: payload.locale };
  if (GA_ID) {
    window.gtag?.('event', payload.event, { ...params, page_location: cleanUrl() });
  }
  if (YM_ID) {
    if (payload.event === 'page_view') window.ym?.(YM_ID, 'hit', cleanUrl(), { params });
    else window.ym?.(YM_ID, 'reachGoal', payload.event, params);
  }
}

export function trackEvent(
  name: AnalyticsEventName,
  params?: Record<string, string | number | boolean | undefined>
): void {
  if (typeof window === 'undefined') return;
  if (!hasAnalyticsConsent()) return;
  initAnalytics();

  const payload: AnalyticsPayload = {
    event: name,
    timestamp: new Date().toISOString(),
    path: window.location.pathname,
    locale: document.documentElement.lang || 'uz-Latn',
    device: getDeviceType(),
    utm: getUtmParams(),
    params,
  };

  sendToProviders(payload);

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
