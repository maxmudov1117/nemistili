'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n/context';
import { LANDING_COPY, type AudienceTabContent, type HeroPersona } from '@/lib/i18n/landingCopy';
import { trackEvent } from '@/lib/analytics';
import { fetchPublicPlans, type BillingPlan } from '@/lib/api';
import { playGermanAudio, stopGermanAudio } from '@/lib/germanTts';
import { AcousticWaveform } from './AcousticWaveform';
import { CefrScaleBar } from './CefrScaleBar';
import { PersonaAvatar } from './PersonaAvatar';
import { ScrollStory } from './ScrollStory';

const DEMO_TOTAL_SECONDS = 130; // 02:10

const FALLBACK_LANDING_PLANS: BillingPlan[] = [
  {
    id: 'freemium',
    code: 'freemium',
    name: 'Freemium',
    price_uzs: 0,
    billing_period: 'monthly',
    billing_period_days: 30,
    subtitle: 'Boshlash va platformani bepul sinash uchun',
    speaking_minutes_limit: 10,
    writing_checks_limit: 2,
    daily_ai_limit: 3,
    features: [
      '10 daqiqa sinov Speaking (2 × 5 daq)',
      '1 ta bepul Daraja testi (A1–B2)',
      '2 ta Schreiben yozma AI tekshiruvi',
      'Asosiy xatolar bo‘yicha qisqa tavsiyalar',
    ],
    is_active: true,
  },
  {
    id: 'standart',
    code: 'standart',
    name: 'Standart',
    price_uzs: 39000,
    billing_period: 'monthly',
    billing_period_days: 30,
    subtitle: '1 oylik to‘liq imtihon tayyorgarligi',
    speaking_minutes_limit: 90,
    writing_checks_limit: 30,
    features: [
      'Barcha A1–B2 modullar (Sprechen, Schreiben, Lesen, Hören)',
      '90 daqiqa jonli Speaking va 30 ta Schreiben tekshiruvi',
      'Cheksiz Lesen, Hören va Daraja testlari',
      'Shaxsiy imtihon sanasi taymeri va tayyorgarlik rejasi',
    ],
    is_active: true,
  },
  {
    id: 'premium-3m',
    code: 'premium-3m',
    name: 'Premium (3 oylik)',
    price_uzs: 99000,
    billing_period: 'quarterly',
    billing_period_days: 90,
    badge: '3 oy bittada · Chegirma',
    regular_price_uzs: 117000,
    subtitle: '3 oylik chegirmali paket — bittada arzonroq to‘lov',
    speaking_minutes_limit: 240,
    writing_checks_limit: 100,
    features: [
      '90 kun davomida jami 240 daqiqa jonli Speaking',
      '100 ta Schreiben yozma AI tekshiruvi',
      'Bittada to‘lov — 18 000 so‘m tejaladi (33 000 so‘m/oy)',
      'To‘liq A1–B2 imtihon mashqlari va progress tahlili',
    ],
    is_active: true,
  },
];

function formatMmSs(totalSec: number): string {
  const clamped = Math.max(0, Math.floor(totalSec));
  const m = String(Math.floor(clamped / 60)).padStart(2, '0');
  const s = String(clamped % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export function LandingPage() {
  const { locale, formatCurrencyUZS } = useI18n();
  const copy = LANDING_COPY[locale];

  // Live plans from backend DB (single source of truth with Admin Panel & /pricing)
  const [livePlans, setLivePlans] = useState<BillingPlan[]>(FALLBACK_LANDING_PLANS);

  useEffect(() => {
    let active = true;
    fetchPublicPlans()
      .then((plans) => {
        if (active && plans.length > 0) {
          setLivePlans(plans);
        }
      })
      .catch(() => {
        // Keep fallback plans on transient offline state
      });
    return () => {
      active = false;
    };
  }, []);

  // Hero ref for sticky mobile CTA visibility
  const heroRef = useRef<HTMLElement | null>(null);
  const pricingRef = useRef<HTMLElement | null>(null);
  const [showStickyCta, setShowStickyCta] = useState(false);

  // Demo v1 interactive state
  const [demoPlaying, setDemoPlaying] = useState(false);
  const [demoElapsed, setDemoElapsed] = useState(14);
  const [selectedQuoteId, setSelectedQuoteId] = useState<string>('q1');
  const [visitedQuotes, setVisitedQuotes] = useState<Set<string>>(() => new Set(['q1']));
  const demoStartedRef = useRef(false);
  const demoCompletedRef = useRef(false);

  // UTM / Persona-aware Hero variant
  const [heroPersona, setHeroPersona] = useState<HeroPersona>('teen');

  // Exam formats B1/B2 tab
  const [formatLevel, setFormatLevel] = useState<'B1' | 'B2'>('B1');

  // Audience 4-tab switcher
  const [audienceTab, setAudienceTab] = useState<AudienceTabContent['id']>('students');

  // Mobile progressive disclosure accordions (desktop always expanded)
  const [formatsOpenMobile, setFormatsOpenMobile] = useState(false);
  const [methodologyOpenMobile, setMethodologyOpenMobile] = useState(false);
  const [showAllFaqMobile, setShowAllFaqMobile] = useState(false);

  // FAQ accordion open item
  const [openFaqId, setOpenFaqId] = useState<string | null>('faq-1');

  // Detect UTM / persona query params & #formats hash on mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const signal = [
      params.get('utm_audience'),
      params.get('segment'),
      params.get('persona'),
      params.get('utm_campaign'),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    if (/(migrant|visa|work|adult|beruf|ish)/.test(signal)) {
      setHeroPersona('migrant');
      setAudienceTab('adults');
    } else {
      setHeroPersona('teen');
      setAudienceTab('students');
    }

    const syncHash = () => {
      if (window.location.hash === '#formats') {
        setFormatsOpenMobile(true);
      }
    };
    syncHash();
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, []);

  const handleSelectPersona = (persona: HeroPersona) => {
    setHeroPersona(persona);
    if (persona === 'migrant') {
      setAudienceTab('adults');
    } else {
      setAudienceTab('students');
    }
    trackEvent('cta_click', { location: 'persona_switch', persona });

    if (typeof window !== 'undefined') {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('utm_audience', persona);
        window.history.replaceState(null, '', url.toString());
      } catch {
        // Ignore history errors
      }
    }
  };

  // Analytics: page_view + scroll_25 / 50 / 75 / 100
  useEffect(() => {
    trackEvent('page_view', { page: 'landing' });

    const firedDepths = new Set<number>();
    const onScroll = () => {
      const doc = document.documentElement;
      const scrollable = doc.scrollHeight - window.innerHeight;
      if (scrollable <= 0) return;
      const pct = Math.round((window.scrollY / scrollable) * 100);
      for (const mark of [25, 50, 75, 100] as const) {
        if (pct >= mark && !firedDepths.has(mark)) {
          firedDepths.add(mark);
          trackEvent(`scroll_${mark}`);
        }
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Sticky Mobile CTA observer (show after scrolling past Hero)
  useEffect(() => {
    const heroEl = heroRef.current;
    if (!heroEl || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setShowStickyCta(!entry.isIntersecting && entry.boundingClientRect.bottom < 0);
        }
      },
      { threshold: 0 }
    );
    observer.observe(heroEl);
    return () => observer.disconnect();
  }, []);

  // Pricing section view analytics
  useEffect(() => {
    const el = pricingRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    let fired = false;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !fired) {
          fired = true;
          trackEvent('pricing_view');
        }
      },
      { threshold: 0.25 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Stop German audio playback on unmount
  const stopSpeech = useCallback(() => {
    stopGermanAudio();
  }, []);

  useEffect(() => {
    return () => stopSpeech();
  }, [stopSpeech]);

  const speakGermanSample = useCallback((text: string, onEnd?: () => void) => {
    playGermanAudio(text, onEnd);
  }, []);

  // Demo timer progression while playing
  useEffect(() => {
    if (!demoPlaying) return;
    const timer = window.setInterval(() => {
      setDemoElapsed((prev) => {
        const next = prev + 1;
        if (next >= DEMO_TOTAL_SECONDS) {
          setDemoPlaying(false);
          stopSpeech();
          if (!demoCompletedRef.current) {
            demoCompletedRef.current = true;
            trackEvent('demo_complete', { trigger: 'playback_end' });
          }
          return DEMO_TOTAL_SECONDS;
        }
        // Highlight matching quote as timeline progresses
        const match = copy.demo.quotes.find((q) => next >= q.tStartSec && next <= q.tEndSec);
        if (match) {
          setSelectedQuoteId(match.id);
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [demoPlaying, copy.demo.quotes, stopSpeech]);

  const activeQuote = useMemo(
    () => copy.demo.quotes.find((q) => q.id === selectedQuoteId) ?? copy.demo.quotes[0],
    [copy.demo.quotes, selectedQuoteId]
  );

  const handleToggleDemoPlay = () => {
    if (demoPlaying) {
      setDemoPlaying(false);
      stopSpeech();
      return;
    }

    if (!demoStartedRef.current) {
      demoStartedRef.current = true;
      trackEvent('demo_start', { trigger: 'play_button' });
    }

    if (demoElapsed >= DEMO_TOTAL_SECONDS) {
      setDemoElapsed(0);
    }

    setDemoPlaying(true);
    const fullSampleDe = copy.demo.quotes.map((q) => q.originalDe).join(' ');
    speakGermanSample(fullSampleDe);
  };

  const handleSelectQuote = (quoteId: string, startSec: number, originalDe: string) => {
    setSelectedQuoteId(quoteId);
    setDemoElapsed(startSec);

    if (!demoStartedRef.current) {
      demoStartedRef.current = true;
      trackEvent('demo_start', { trigger: 'quote_click', quote_id: quoteId });
    }

    setVisitedQuotes((prev) => {
      const next = new Set(prev);
      next.add(quoteId);
      if (next.size === copy.demo.quotes.length && !demoCompletedRef.current) {
        demoCompletedRef.current = true;
        trackEvent('demo_complete', { trigger: 'all_quotes_viewed' });
      }
      return next;
    });

    setDemoPlaying(true);
    speakGermanSample(originalDe, () => {
      setDemoPlaying(false);
    });
  };

  const handleToggleFaq = (id: string, question: string) => {
    setOpenFaqId((prev) => {
      const next = prev === id ? null : id;
      if (next === id) {
        trackEvent('faq_open', { faq_id: id, question: question.slice(0, 80) });
      }
      return next;
    });
  };

  // Keep ONLY individual learner tabs (no parents, no schools/B2B)
  const learnerAudienceTabs = useMemo(
    () => copy.audience.tabs.filter((tab) => tab.id !== 'parents' && tab.id !== 'b2b'),
    [copy.audience.tabs]
  );

  const activeAudience = useMemo(
    () => learnerAudienceTabs.find((tab) => tab.id === audienceTab) ?? learnerAudienceTabs[0],
    [learnerAudienceTabs, audienceTab]
  );

  // Filter out parent / school / B2B FAQ items
  const learnerFaqItems = useMemo(
    () =>
      copy.faq.items.filter(
        (item) =>
          !/(ota-ona|farzand|maktab|markaz|b2b|родител|школ|учебн|центр|eltern|schul|kurszentrum)/i.test(
            `${item.question} ${item.answer}`
          )
      ),
    [copy.faq.items]
  );

  // schema.org FAQPage JSON-LD (Ilova B)
  const faqJsonLd = useMemo(
    () =>
      JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: learnerFaqItems.map((item) => ({
          '@type': 'Question',
          name: item.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.answer,
          },
        })),
      }),
    [learnerFaqItems]
  );

  const examRows = formatLevel === 'B1' ? copy.formats.b1Rows : copy.formats.b2Rows;
  const activeHero = copy.heroVariants[heroPersona];

  return (
    <div className="landing-root">
      {/* 1. HERO (TZ 4.1 + UTM / Persona Variants) */}
      <section
        ref={heroRef}
        aria-labelledby="hero-heading"
        className="container rule-b"
        style={{ paddingTop: '2rem', paddingBottom: '2.75rem' }}
      >
        <div className="grid-12" style={{ alignItems: 'start' }}>
          <div className="col-7 stack-lg landing-hero-left">
            {/* Swiss Hairline Persona Switcher Bar */}
            <div className="persona-switch-bar" role="group" aria-label={copy.personaSwitcherLabel}>
              <span className="font-mono xs muted">{copy.personaSwitcherLabel}</span>
              <div className="row-wrap" style={{ gap: '0.375rem' }}>
                {(['teen', 'migrant'] as const).map((persona) => {
                  const isActive = heroPersona === persona;
                  return (
                    <button
                      key={persona}
                      type="button"
                      className="persona-pill"
                      aria-pressed={isActive}
                      onClick={() => handleSelectPersona(persona)}
                    >
                      {copy.heroVariants[persona].pillLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="stack-sm">
              <span className="kicker kicker-accent">{activeHero.kicker}</span>
              <h1 id="hero-heading" className="display-hero">
                {activeHero.headline}
              </h1>
            </div>

            <p style={{ maxWidth: '54ch', fontSize: 'var(--text-lead)', color: 'var(--ink-muted)' }}>
              {activeHero.subtitle}
            </p>

            <div className="row-wrap">
              <Link
                href="/auth?next=/placement"
                className="btn btn-primary"
                onClick={() =>
                  trackEvent('cta_click', { location: 'hero_primary', persona: heroPersona })
                }
              >
                {activeHero.ctaPrimary}
              </Link>
              <a
                href={heroPersona === 'parent' ? '#audience' : '#demo'}
                className="btn btn-outline"
                onClick={() => {
                  if (heroPersona === 'parent') setAudienceTab('parents');
                  trackEvent('cta_click', { location: 'hero_secondary', persona: heroPersona });
                }}
              >
                {activeHero.ctaSecondary}
              </a>
            </div>

            <ul className="trust-row" aria-label="Key facts">
              {activeHero.trustItems.map((item) => (
                <li key={item} className="xs muted font-mono">
                  {item}
                </li>
              ))}
            </ul>
          </div>

          {/* Right visual: Authentic compact AI feedback preview frame */}
          <div className="col-5 stack-md">
            <div
              className="panel stack-sm"
              style={{
                borderRadius: '20px',
                padding: '1.25rem',
                border: '1px solid var(--rule)',
                boxShadow: '0 8px 24px rgba(15, 23, 42, 0.05)',
              }}
            >
              <div className="row-between rule-b" style={{ paddingBottom: '0.625rem' }}>
                <span className="kicker">{copy.hero.previewLabel}</span>
                <span
                  className="tag font-mono"
                  style={{
                    backgroundColor: '#ECFDF5',
                    borderColor: '#A7F3D0',
                    color: '#047857',
                    fontWeight: 700,
                  }}
                >
                  <span
                    className="sw-stage-live-dot"
                    style={{ backgroundColor: '#10B981' }}
                    aria-hidden="true"
                  />
                  {copy.hero.previewState}
                </span>
              </div>

              <AcousticWaveform
                active
                height={58}
                label="Sprechen B1 AI feedback acoustic waveform"
              />

              <div
                style={{
                  padding: '0.9rem 1rem',
                  backgroundColor: 'var(--surface-alt)',
                  border: '1px solid var(--rule)',
                  borderRadius: '16px',
                }}
                className="stack-xs"
              >
                <span className="font-mono xs" style={{ color: 'var(--accent)', fontWeight: 700 }}>
                  {copy.hero.previewQuoteTag}
                </span>
                <p lang="de" className="small font-serif" style={{ lineHeight: 1.45, fontWeight: 600 }}>
                  {copy.hero.previewQuoteDe}
                </p>
                <p className="xs muted">{copy.hero.previewFeedback}</p>
              </div>

              <div className="rule-t" style={{ paddingTop: '0.65rem' }}>
                <CefrScaleBar
                  label={copy.hero.cefrLabel}
                  band="B1.2"
                  score={74}
                  confidenceMargin={4}
                  highlight
                />
                <p className="xs muted">{copy.hero.cefrDisclaimer}</p>
              </div>

              <div className="row-between rule-t" style={{ paddingTop: '0.65rem', gap: '0.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  {(['max-barista', 'oma-helga', 'jana-studentin', 'herr-schneider'] as const).map((pid, idx) => (
                    <Link
                      key={pid}
                      href={`/sprechen?persona=${encodeURIComponent(pid)}`}
                      aria-label={pid}
                      style={{
                        marginLeft: idx === 0 ? 0 : '-8px',
                        borderRadius: '12px',
                        border: '2px solid #FFFFFF',
                        display: 'inline-flex',
                      }}
                    >
                      <PersonaAvatar avatarKey={pid} size={34} />
                    </Link>
                  ))}
                </div>
                <Link
                  href="/sprechen"
                  className="xs"
                  style={{ color: 'var(--accent)', fontWeight: 800, textDecoration: 'none' }}
                >
                  {locale === 'ru'
                    ? '10 персон →'
                    : locale === 'de'
                      ? '10 Charaktere →'
                      : '10 ta persona →'}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. INTERAKTIV DEMO v1 (#6 & TZ 4.2) */}
      <section
        id="demo"
        aria-labelledby="demo-heading"
        className="container rule-b anchor-target"
        style={{ paddingBlock: '3.25rem' }}
      >
        <div className="grid-12" style={{ paddingBottom: '2rem' }}>
          <div className="col-7 stack-xs">
            <span className="kicker kicker-accent">{copy.demo.kicker}</span>
            <h2 id="demo-heading" className="display-title">
              {copy.demo.heading}
            </h2>
          </div>
          <div className="col-5" style={{ alignSelf: 'end', paddingTop: '0.5rem' }}>
            <p className="small muted">{copy.demo.subtitle}</p>
          </div>
        </div>

        <div className="grid-12" style={{ gap: '1.5rem' }}>
          {/* Left 7 cols: Audio player + 3 clickable transcript quotes + correction */}
          <div className="col-7 panel stack-md">
            <div className="row-between rule-b" style={{ paddingBottom: '0.75rem' }}>
              <div className="stack-xs">
                <span className="small" style={{ fontWeight: 600 }}>
                  {copy.demo.sampleTitle}
                </span>
                <span className="font-mono xs muted">{copy.demo.sampleMeta}</span>
              </div>
              <button
                type="button"
                className={demoPlaying ? 'btn btn-dark btn-sm' : 'btn btn-primary btn-sm'}
                onClick={handleToggleDemoPlay}
                aria-pressed={demoPlaying}
              >
                {demoPlaying ? copy.demo.pauseBtn : copy.demo.playBtn}
              </button>
            </div>

            <div className="stack-xs">
              <AcousticWaveform
                active={demoPlaying}
                height={64}
                label="Interactive B1 Sprechen sample waveform"
              />
              <div className="row-between" aria-live="polite">
                <span className="xs muted">
                  {demoPlaying ? copy.demo.playingStatus : copy.demo.pausedStatus}
                </span>
                <span className="font-mono xs">
                  {formatMmSs(demoElapsed)} / {formatMmSs(DEMO_TOTAL_SECONDS)}
                </span>
              </div>
            </div>

            {/* 3 clickable timestamp quotes */}
            <div className="stack-xs rule-t" style={{ paddingTop: '1rem' }}>
              <div className="row-between">
                <span className="kicker">{copy.demo.quotesHeading}</span>
                <span className="xs muted">{copy.demo.quotesHint}</span>
              </div>

              <div className="stack-xs" role="tablist" aria-label={copy.demo.quotesHeading}>
                {copy.demo.quotes.map((q) => {
                  const isSelected = q.id === activeQuote.id;
                  const isVisited = visitedQuotes.has(q.id);
                  return (
                    <button
                      key={q.id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      className="demo-quote-btn"
                      data-selected={isSelected ? 'true' : 'false'}
                      onClick={() => handleSelectQuote(q.id, q.tStartSec, q.originalDe)}
                    >
                      <span className="row-between" style={{ width: '100%' }}>
                        <span
                          className="font-mono xs"
                          style={{
                            fontWeight: 600,
                            color: isSelected ? 'var(--accent)' : 'var(--ink-muted)',
                          }}
                        >
                          [{q.timeRange}]
                        </span>
                        <span className="font-mono xs muted">
                          {q.category}
                          {isVisited ? ' · ✓' : ''}
                        </span>
                      </span>
                      <span lang="de" className="small" style={{ textAlign: 'left' }}>
                        {q.originalDe}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Selected quote comparison & explanation */}
            <div
              className="stack-sm rule-t"
              style={{ paddingTop: '1rem' }}
              role="tabpanel"
              aria-live="polite"
            >
              <div className="grid-12" style={{ gap: '0.875rem' }}>
                <div
                  className="col-6 stack-xs"
                  style={{
                    padding: '0.875rem',
                    border: '1px solid var(--rule)',
                    borderRadius: 'var(--radius)',
                    backgroundColor: 'var(--surface-alt)',
                  }}
                >
                  <span className="kicker">{copy.demo.originalLabel}</span>
                  <p
                    lang="de"
                    className="small"
                    style={{ textDecoration: 'line-through', color: 'var(--ink-muted)' }}
                  >
                    {activeQuote.originalDe}
                  </p>
                </div>
                <div
                  className="col-6 stack-xs"
                  style={{
                    padding: '0.875rem',
                    border: '1px solid var(--rule-strong)',
                    borderRadius: 'var(--radius)',
                    backgroundColor: 'var(--surface)',
                  }}
                >
                  <span className="kicker kicker-accent">{copy.demo.correctedLabel}</span>
                  <p lang="de" className="small" style={{ fontWeight: 500 }}>
                    {activeQuote.correctedDe}
                  </p>
                </div>
              </div>

              <div className="stack-xs">
                <span className="kicker">{copy.demo.explanationLabel}</span>
                <p className="small muted">{activeQuote.explanation}</p>
              </div>
            </div>
          </div>

          {/* Right 5 cols: CEFR "zina" scale + criteria */}
          <div className="col-5 panel stack-md">
            <div className="row-between rule-b" style={{ paddingBottom: '0.625rem' }}>
              <span className="kicker">{copy.demo.cefrHeading}</span>
              <span className="tag tag-accent font-mono">B1.2 · ±4</span>
            </div>

            <CefrScaleBar
              label="Sprechen B1"
              band="B1.2"
              score={74}
              confidenceMargin={4}
              highlight
            />

            <div className="stack-sm rule-t" style={{ paddingTop: '0.875rem' }}>
              {copy.demo.criteria.map((c) => (
                <div key={c.label} className="stack-xs">
                  <div className="row-between">
                    <span className="small">{c.label}</span>
                    <span className="font-mono xs muted">{c.score}/100</span>
                  </div>
                  <div
                    style={{
                      height: '6px',
                      backgroundColor: 'var(--surface-alt)',
                      border: '1px solid var(--rule)',
                      borderRadius: '2px',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${c.score}%`,
                        height: '100%',
                        backgroundColor: c.score < 70 ? 'var(--accent)' : 'var(--ink)',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="disclaimer-bar" role="note" style={{ marginTop: 'auto' }}>
              <span className="xs">{copy.demo.cefrNote}</span>
            </div>
          </div>
        </div>
      </section>

      {/* 3a. MUAMMO (#4) — Core Section 1 */}
      <section
        aria-labelledby="problem-heading"
        className="container rule-b"
        style={{ paddingBlock: '3rem' }}
      >
        <div className="grid-12">
          <div className="col-5 stack-sm landing-col-pad">
            <span className="kicker kicker-accent">{copy.problem.kicker}</span>
            <h2 id="problem-heading" className="display-title">
              {copy.problem.heading}
            </h2>
            <p className="small muted" style={{ maxWidth: '42ch' }}>
              {copy.problem.lead}
            </p>
          </div>

          <div className="col-7">
            <ol className="problem-list">
              {copy.problem.items.map((item) => (
                <li key={item.num} className="problem-row">
                  <span className="font-mono small" style={{ color: 'var(--accent)', fontWeight: 600 }}>
                    {item.num}
                  </span>
                  <div className="stack-xs">
                    <h3 style={{ fontSize: '1.0625rem', fontWeight: 600, lineHeight: 1.3 }}>
                      {item.title}
                    </h3>
                    <p className="small muted">{item.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* 3b. QANDAY ISHLAYDI (#5) — Core Section 2 (ScrollStory) */}
      <div id="how-it-works" className="container anchor-target">
        <ScrollStory />
      </div>

      {/* 3c. KIMLAR UCHUN (#9 — Core Section 3: 4 Tabs including Parents & B2B with Demo Form) */}
      <section
        id="audience"
        aria-labelledby="audience-heading"
        className="container rule-b anchor-target"
        style={{ paddingBlock: '3.25rem' }}
      >
        <div className="grid-12" style={{ paddingBottom: '1.5rem' }}>
          <div className="col-7 stack-xs">
            <span className="kicker kicker-accent">{copy.audience.kicker}</span>
            <h2 id="audience-heading" className="display-title">
              {copy.audience.heading}
            </h2>
          </div>
          <div className="col-5" style={{ alignSelf: 'end', paddingTop: '0.5rem' }}>
            <p className="small muted">{copy.audience.subtitle}</p>
          </div>
        </div>

        <div className="tabs-bar" role="tablist" aria-label={copy.audience.heading}>
          {learnerAudienceTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`tab-audience-${tab.id}`}
              aria-selected={audienceTab === tab.id}
              aria-controls="panel-audience"
              className="tab-btn"
              onClick={() => setAudienceTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div
          id="panel-audience"
          role="tabpanel"
          aria-labelledby={`tab-audience-${activeAudience.id}`}
          className="panel"
          style={{ borderTop: 0, borderTopLeftRadius: 0, borderTopRightRadius: 0 }}
        >
          <div className="grid-12" style={{ gap: '1.5rem' }}>
            <div className="col-12 stack-md">
              <div className="stack-xs">
                <h3 className="section-heading">{activeAudience.heading}</h3>
                <p className="small muted" style={{ maxWidth: '62ch' }}>
                  {activeAudience.lead}
                </p>
              </div>

              <div className="audience-points">
                {activeAudience.points.map((pt, idx) => (
                  <div key={pt.title} className="audience-point-item stack-xs">
                    <span className="font-mono xs muted">0{idx + 1}</span>
                    <strong className="small">{pt.title}</strong>
                    <p className="xs muted">{pt.detail}</p>
                  </div>
                ))}
              </div>

              {activeAudience.ctaLabel && activeAudience.ctaHref && (
                <div>
                  <Link
                    href={activeAudience.ctaHref.startsWith('#') ? '/auth?next=/placement' : activeAudience.ctaHref}
                    className="btn btn-primary"
                    onClick={() =>
                      trackEvent('cta_click', { location: `audience_${activeAudience.id}` })
                    }
                  >
                    {activeAudience.ctaLabel}
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 4. IMTIHON FORMATLARI (#7) — Accordion on mobile, open on desktop */}
      <section
        id="formats"
        aria-labelledby="formats-heading"
        className="container rule-b anchor-target mobile-collapsible-section"
      >
        <button
          type="button"
          className="mobile-accordion-trigger"
          aria-expanded={formatsOpenMobile}
          aria-controls="formats-collapsible-body"
          onClick={() => setFormatsOpenMobile((prev) => !prev)}
        >
          <div className="stack-xs" style={{ textAlign: 'left' }}>
            <span className="kicker kicker-accent">{copy.formats.kicker}</span>
            <span className="small" style={{ fontWeight: 600 }}>
              {copy.mobileAccordions.formatsToggle}
            </span>
          </div>
          <span className="font-mono small" aria-hidden="true">
            {formatsOpenMobile ? '−' : '+'}
          </span>
        </button>

        <div
          id="formats-collapsible-body"
          className="mobile-collapsible-body"
          data-open={formatsOpenMobile ? 'true' : 'false'}
        >
          <div className="grid-12" style={{ paddingBottom: '1.5rem' }}>
            <div className="col-7 stack-xs">
              <span className="kicker kicker-accent">{copy.formats.kicker}</span>
              <h2 id="formats-heading" className="display-title">
                {copy.formats.heading}
              </h2>
            </div>
            <div className="col-5" style={{ alignSelf: 'end', paddingTop: '0.5rem' }}>
              <p className="small muted">{copy.formats.subtitle}</p>
            </div>
          </div>

          <div className="tabs-bar" role="tablist" aria-label={copy.formats.heading}>
            <button
              type="button"
              role="tab"
              id="tab-format-b1"
              aria-selected={formatLevel === 'B1'}
              aria-controls="panel-format-table"
              className="tab-btn"
              onClick={() => setFormatLevel('B1')}
            >
              {copy.formats.b1Tab}
            </button>
            <button
              type="button"
              role="tab"
              id="tab-format-b2"
              aria-selected={formatLevel === 'B2'}
              aria-controls="panel-format-table"
              className="tab-btn"
              onClick={() => setFormatLevel('B2')}
            >
              {copy.formats.b2Tab}
            </button>
          </div>

          <div
            id="panel-format-table"
            role="tabpanel"
            aria-labelledby={formatLevel === 'B1' ? 'tab-format-b1' : 'tab-format-b2'}
            className="table-wrap table-wrap-cards surface rule-all"
            style={{ borderTop: 0 }}
          >
            <table className="swiss-table swiss-table-cards">
              <thead>
                <tr>
                  <th>{copy.formats.colModule}</th>
                  <th>{copy.formats.colDuration}</th>
                  <th>{copy.formats.colTasks}</th>
                  <th>{copy.formats.colCriteria}</th>
                </tr>
              </thead>
              <tbody>
                {examRows.map((row) => (
                  <tr key={row.module}>
                    <td data-label={copy.formats.colModule} style={{ fontWeight: 600 }}>{row.module}</td>
                    <td data-label={copy.formats.colDuration} className="font-mono small">
                      {row.partsAndDuration}
                    </td>
                    <td data-label={copy.formats.colTasks} className="small td-stack">{row.taskSummary}</td>
                    <td data-label={copy.formats.colCriteria} className="small muted td-stack">{row.assessedCriteria}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* 5. QANDAY BAHOLAYMIZ & MAXFIYLIK (#8) — Accordion on mobile, open on desktop */}
      <section
        aria-labelledby="methodology-heading"
        className="container rule-b mobile-collapsible-section"
      >
        <button
          type="button"
          className="mobile-accordion-trigger"
          aria-expanded={methodologyOpenMobile}
          aria-controls="methodology-collapsible-body"
          onClick={() => setMethodologyOpenMobile((prev) => !prev)}
        >
          <div className="stack-xs" style={{ textAlign: 'left' }}>
            <span className="kicker kicker-accent">{copy.methodology.kicker}</span>
            <span className="small" style={{ fontWeight: 600 }}>
              {copy.mobileAccordions.methodologyToggle}
            </span>
          </div>
          <span className="font-mono small" aria-hidden="true">
            {methodologyOpenMobile ? '−' : '+'}
          </span>
        </button>

        <div
          id="methodology-collapsible-body"
          className="mobile-collapsible-body"
          data-open={methodologyOpenMobile ? 'true' : 'false'}
        >
          <div className="grid-12" style={{ paddingBottom: '2rem' }}>
            <div className="col-6 stack-sm landing-col-pad">
              <span className="kicker kicker-accent">{copy.methodology.kicker}</span>
              <h2 id="methodology-heading" className="display-title">
                {copy.methodology.heading}
              </h2>
              <p className="small muted">{copy.methodology.lead}</p>
            </div>
            <div className="col-6" style={{ alignSelf: 'end' }}>
              <div className="disclaimer-bar" role="note">
                <span className="kicker kicker-accent">{copy.methodology.disclaimerTitle}</span>
                <span className="small">{copy.methodology.disclaimerBody}</span>
              </div>
            </div>
          </div>

          <div className="methodology-grid">
            {copy.methodology.pillars.map((pillar) => (
              <div key={pillar.code} className="methodology-cell stack-xs">
                <span className="kicker">{pillar.code}</span>
                <h3 style={{ fontSize: '1rem', fontWeight: 600, lineHeight: 1.35 }}>
                  {pillar.title}
                </h3>
                <p className="small muted">{pillar.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 8. NARXLAR (#10) — Swiss Typographic Table + Payme/Click/Uzum + 7-day Refund */}
      <section
        id="pricing"
        ref={pricingRef}
        aria-labelledby="pricing-heading"
        className="container rule-b anchor-target"
        style={{ paddingBlock: '3.25rem' }}
      >
        <div className="grid-12" style={{ paddingBottom: '2rem' }}>
          <div className="col-7 stack-xs">
            <span className="kicker kicker-accent">{copy.pricing.kicker}</span>
            <h2 id="pricing-heading" className="display-title">
              {copy.pricing.heading}
            </h2>
          </div>
          <div className="col-5" style={{ alignSelf: 'end', paddingTop: '0.5rem' }}>
            <p className="small muted">{copy.pricing.subtitle}</p>
          </div>
        </div>

        <div className="pricing-grid">
          {livePlans.map((plan) => {
            const isQuarterly =
              plan.billing_period === 'quarterly' || (plan.billing_period_days ?? 30) >= 85;
            const isHighlighted = isQuarterly || plan.code.toLowerCase().includes('premium');
            const isFree = plan.price_uzs <= 0;
            const cadence = isFree
              ? 'Bepul · muddatsiz'
              : isQuarterly
                ? '3 oylik (bittada chegirmali to‘lov)'
                : '1 oylik obuna';
            const features =
              plan.features && plan.features.length > 0
                ? plan.features
                : [
                    plan.daily_ai_limit != null
                      ? `Kuniga ${plan.daily_ai_limit} ta AI mashq`
                      : 'Cheksiz kunlik AI mashqlar',
                    plan.speaking_minutes_limit != null
                      ? `Oyiga ${plan.speaking_minutes_limit} ta Sprechen sessiya`
                      : 'To‘liq Sprechen mashqlari',
                    plan.writing_checks_limit != null
                      ? `Oyiga ${plan.writing_checks_limit} ta Schreiben tekshiruv`
                      : 'To‘liq Schreiben tekshiruv',
                  ];

            return (
              <div
                key={plan.id}
                className="pricing-col stack-md"
                data-highlighted={isHighlighted ? 'true' : 'false'}
                style={
                  isHighlighted
                    ? {
                        background: 'linear-gradient(155deg, #0F172A 0%, #1E293B 100%)',
                        color: '#F8FAFC',
                        borderRadius: '24px',
                        border: '2px solid rgba(251, 191, 36, 0.6)',
                        boxShadow: '0 20px 44px rgba(15, 23, 42, 0.25)',
                      }
                    : {
                        borderRadius: '24px',
                        border: '1.5px solid var(--rule)',
                        boxShadow: 'var(--shadow-sm)',
                      }
                }
              >
                <div
                  className="stack-xs rule-b"
                  style={{
                    paddingBottom: '1rem',
                    borderColor: isHighlighted ? 'rgba(148, 163, 184, 0.25)' : undefined,
                  }}
                >
                  <div className="row-between">
                    <span
                      className="kicker"
                      style={{ color: isHighlighted ? '#FBBF24' : 'var(--accent)' }}
                    >
                      {plan.name}
                    </span>
                    {plan.badge && (
                      <span
                        className="tag"
                        style={
                          isHighlighted
                            ? {
                                backgroundColor: 'rgba(251, 191, 36, 0.16)',
                                borderColor: 'rgba(251, 191, 36, 0.45)',
                                color: '#FDE68A',
                              }
                            : undefined
                        }
                      >
                        {plan.badge}
                      </span>
                    )}
                  </div>
                  <div className="row-wrap" style={{ alignItems: 'baseline', gap: '0.5rem' }}>
                    <div
                      className="font-mono"
                      style={{
                        fontSize: '1.75rem',
                        fontWeight: 700,
                        color: isHighlighted ? '#FFFFFF' : 'var(--ink)',
                      }}
                    >
                      {isFree ? '0 UZS' : formatCurrencyUZS(plan.price_uzs)}
                    </div>
                    {plan.regular_price_uzs && plan.regular_price_uzs > plan.price_uzs && (
                      <span
                        className="font-mono xs"
                        style={{
                          textDecoration: 'line-through',
                          color: isHighlighted ? '#94A3B8' : 'var(--ink-muted)',
                        }}
                      >
                        {formatCurrencyUZS(plan.regular_price_uzs)}
                      </span>
                    )}
                  </div>
                  <span className="xs" style={{ color: isHighlighted ? '#CBD5E1' : 'var(--ink-muted)' }}>
                    {cadence}
                  </span>
                  {plan.subtitle && (
                    <p
                      className="small"
                      style={{
                        paddingTop: '0.25rem',
                        color: isHighlighted ? '#E2E8F0' : 'var(--ink-muted)',
                      }}
                    >
                      {plan.subtitle}
                    </p>
                  )}
                </div>

                <ul className="pricing-feature-list">
                  {features.map((feat) => (
                    <li
                      key={feat}
                      className="small"
                      style={{ color: isHighlighted ? '#F1F5F9' : 'var(--ink)' }}
                    >
                      <span
                        className="font-mono xs"
                        style={{ color: isHighlighted ? '#FBBF24' : 'var(--emerald)' }}
                        aria-hidden="true"
                      >
                        —
                      </span>
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>

                <div style={{ marginTop: 'auto', paddingTop: '0.5rem' }}>
                  <Link
                    href={isFree ? '/auth?next=/placement' : '/auth?next=/pricing'}
                    className={isHighlighted ? 'btn btn-primary' : 'btn btn-outline'}
                    style={{ width: '100%' }}
                    onClick={() => trackEvent('plan_select', { plan: plan.code })}
                  >
                    {isFree ? 'Bepul boshlash' : `${plan.name} tanlash`}
                  </Link>
                </div>
              </div>
            );
          })}
        </div>

        {/* Payment methods & 7-day refund policy */}
        <div className="grid-12" style={{ paddingTop: '1.5rem', gap: '1rem' }}>
          <div className="col-5 row-wrap" style={{ alignItems: 'center' }}>
            <span className="xs muted">{copy.pricing.paymentLabel}</span>
            <span className="tag">Payme</span>
            <span className="tag">Click</span>
            <span className="tag">Uzum</span>
          </div>
          <div className="col-7 disclaimer-bar" role="note">
            <span className="kicker kicker-accent">{copy.pricing.refundPolicyTitle}</span>
            <span className="xs">{copy.pricing.refundPolicyBody}</span>
          </div>
        </div>
      </section>

      {/* 9. FAQ (#12 — Ilova B: ALL 12 questions + schema.org FAQPage JSON-LD) */}
      <section
        id="faq"
        aria-labelledby="faq-heading"
        className="container rule-b anchor-target"
        style={{ paddingBlock: '3.25rem' }}
      >
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: faqJsonLd }}
        />

        <div className="grid-12">
          <div className="col-4 stack-sm landing-col-pad">
            <span className="kicker kicker-accent">{copy.faq.kicker}</span>
            <h2 id="faq-heading" className="display-title">
              {copy.faq.heading.replace(/\d+/, String(learnerFaqItems.length))}
            </h2>
            <p className="small muted">{copy.faq.subtitle}</p>
          </div>

          <div className="col-8">
            <div className="faq-list">
              {learnerFaqItems.map((item, index) => {
                const isOpen = openFaqId === item.id;
                const panelId = `${item.id}-panel`;
                const btnId = `${item.id}-btn`;
                const isExtra = index >= 5;
                return (
                  <div
                    key={item.id}
                    className={isExtra ? 'faq-item faq-item-extra' : 'faq-item'}
                    data-expanded={isExtra ? (showAllFaqMobile ? 'true' : 'false') : undefined}
                  >
                    <h3>
                      <button
                        id={btnId}
                        type="button"
                        className="faq-trigger"
                        aria-expanded={isOpen}
                        aria-controls={panelId}
                        onClick={() => handleToggleFaq(item.id, item.question)}
                      >
                        <span className="font-mono xs muted" style={{ minWidth: '1.75rem' }}>
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <span style={{ flex: 1, textAlign: 'left' }}>{item.question}</span>
                        <span className="font-mono small" aria-hidden="true">
                          {isOpen ? '−' : '+'}
                        </span>
                      </button>
                    </h3>
                    {isOpen && (
                      <div
                        id={panelId}
                        role="region"
                        aria-labelledby={btnId}
                        className="faq-panel"
                      >
                        <p className="small muted">{item.answer}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              className="btn btn-outline btn-sm mobile-faq-toggle"
              aria-expanded={showAllFaqMobile}
              onClick={() => setShowAllFaqMobile((prev) => !prev)}
            >
              {showAllFaqMobile
                ? `− ${copy.mobileAccordions.faqShowLess}`
                : `+ ${copy.mobileAccordions.faqShowMore.replace(/\d+/, String(Math.max(0, learnerFaqItems.length - 5)))}`}
            </button>
          </div>
        </div>
      </section>

      {/* 10. TELEGRAM LEAD MAGNET + YAKUNIY CTA (#13) */}
      <section className="container" style={{ paddingTop: '3rem', paddingBottom: '2rem' }}>
        <div className="panel row-between" style={{ gap: '1.25rem', marginBottom: '3rem' }}>
          <div className="stack-xs" style={{ maxWidth: '62ch' }}>
            <span className="kicker kicker-accent">{copy.leadMagnet.kicker}</span>
            <h2 className="section-heading">{copy.leadMagnet.title}</h2>
            <p className="small muted">{copy.leadMagnet.description}</p>
          </div>
          <a
            href="https://t.me/doychabot?start=checklist"
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-dark"
            onClick={() => trackEvent('lead_telegram_click', { asset: 'b1_sprechen_checklist_pdf' })}
          >
            {copy.leadMagnet.ctaLabel}
          </a>
        </div>

        {/* Final Single CTA Block */}
        <div
          className="rule-strong-t stack-md"
          style={{
            paddingBlock: '3rem',
            alignItems: 'flex-start',
          }}
        >
          <span className="kicker kicker-accent">{copy.finalCta.kicker}</span>
          <h2 className="display-title" style={{ maxWidth: '24ch' }}>
            {copy.finalCta.heading}
          </h2>
          <Link
            href="/auth?next=/placement"
            className="btn btn-primary"
            onClick={() => trackEvent('cta_click', { location: 'final_cta' })}
          >
            {copy.finalCta.ctaLabel}
          </Link>
          <p className="xs muted font-mono">{copy.finalCta.note}</p>
        </div>
      </section>

      {/* 11. STICKY MOBILE CTA BAR (TZ 4 SHART — visible <768px after Hero) */}
      {showStickyCta && (
        <div className="sticky-mobile-cta" role="region" aria-label={copy.stickyMobileCta}>
          <Link
            href="/auth?next=/placement"
            className="btn btn-primary"
            style={{ width: '100%' }}
            onClick={() => trackEvent('cta_click', { location: 'sticky_mobile' })}
          >
            {copy.stickyMobileCta}
          </Link>
        </div>
      )}
    </div>
  );
}
