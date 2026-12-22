'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n/context';
import { getPlanText } from '@/lib/i18n/planCopy';
import { PRICING_COPY } from '@/lib/i18n/pricingCopy';
import { FALLBACK_PLANS } from '@/lib/fallbackPlans';
import {
  fetchCardBillingInfo,
  fetchMyReceipts,
  uploadPaymentReceipt,
  type BillingPlan,
  type PaymentReceipt,
} from '@/lib/api';

const FALLBACK_CARD_NUMBER = '';
const FALLBACK_CARD_HOLDER = '';

export default function PricingPage() {
  const { t, locale, formatCurrencyUZS, formatDate } = useI18n();
  const copy = PRICING_COPY[locale];

  const [cardNumber, setCardNumber] = useState(FALLBACK_CARD_NUMBER);
  const [cardHolder, setCardHolder] = useState(FALLBACK_CARD_HOLDER);
  const [plans, setPlans] = useState<BillingPlan[]>(FALLBACK_PLANS);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('standart');
  const [loadingInfo, setLoadingInfo] = useState<boolean>(true);

  const [copiedCard, setCopiedCard] = useState<boolean>(false);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptNote, setReceiptNote] = useState<string>('');
  const [uploading, setUploading] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string>('');
  const [uploadSuccess, setUploadSuccess] = useState<boolean>(false);

  const [myReceipts, setMyReceipts] = useState<PaymentReceipt[]>([]);
  const [receiptsLoading, setReceiptsLoading] = useState<boolean>(true);

  const loadBilling = useCallback(async () => {
    setLoadingInfo(true);
    try {
      const info = await fetchCardBillingInfo();
      if (info.card_number) setCardNumber(info.card_number);
      if (info.card_holder) setCardHolder(info.card_holder);
      const activePlans = (info.plans || []).filter((p) => p.is_active !== false);
      if (activePlans.length > 0) {
        setPlans(activePlans);
        const firstPaid = activePlans.find((p) => p.price_uzs > 0) ?? activePlans[0];
        setSelectedPlanId((prev) =>
          activePlans.some((p) => p.id === prev) ? prev : firstPaid.id
        );
      }
    } catch {
      // Keep fallback card details and plans
    } finally {
      setLoadingInfo(false);
    }
  }, []);

  const loadMyReceipts = useCallback(async () => {
    setReceiptsLoading(true);
    try {
      const list = await fetchMyReceipts();
      setMyReceipts(list);
    } catch {
      // Non-fatal if user has no receipts yet or endpoint unavailable
    } finally {
      setReceiptsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBilling();
    void loadMyReceipts();
  }, [loadBilling, loadMyReceipts]);

  const selectedPlan = plans.find((p) => p.id === selectedPlanId) ?? plans[0];

  const handleCopyCard = async () => {
    const rawDigits = cardNumber.replace(/\s+/g, '');
    try {
      await navigator.clipboard.writeText(rawDigits);
      setCopiedCard(true);
      setTimeout(() => setCopiedCard(false), 2200);
    } catch {
      setCopiedCard(false);
    }
  };

  const handleUploadReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan || selectedPlan.price_uzs <= 0) return;
    if (!receiptFile) {
      setUploadError(copy.needFile);
      return;
    }

    setUploadError('');
    setUploading(true);
    try {
      await uploadPaymentReceipt(selectedPlan.id, receiptFile, receiptNote);
      setUploadSuccess(true);
      setReceiptFile(null);
      setReceiptNote('');
      await loadMyReceipts();
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : copy.failed
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="container stack-lg" style={{ paddingTop: '2rem', paddingBottom: '3.5rem' }}>
      {/* Promo Highlight Banner */}
      <div
        style={{
          borderRadius: '20px',
          padding: '1.1rem 1.4rem',
          background: 'linear-gradient(90deg, #F59E0B 0%, #E11D48 52%, #7C3AED 100%)',
          color: '#FFFFFF',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
          boxShadow: '0 12px 28px rgba(225, 29, 72, 0.22)',
        }}
      >
        <div className="stack-xs">
          <span className="font-mono xs" style={{ fontWeight: 700, letterSpacing: '0.07em', opacity: 0.92 }}>
            {t.pricing.kicker}
          </span>
          <strong style={{ fontSize: '1.05rem', fontWeight: 800 }}>
            {copy.promo}
          </strong>
        </div>
        <span
          className="font-mono xs"
          style={{
            padding: '0.35rem 0.85rem',
            borderRadius: '999px',
            backgroundColor: 'rgba(255, 255, 255, 0.22)',
            fontWeight: 700,
          }}
        >
          Uzcard / Humo
        </span>
      </div>

      <header className="stack-xs" style={{ textAlign: 'center', alignItems: 'center' }}>
        <h1 className="display-title">{t.pricing.title}</h1>
        <p className="small muted" style={{ maxWidth: '58ch' }}>
          {copy.intro}
        </p>
        <p className="xs muted" style={{ maxWidth: '58ch' }}>
          {copy.renewal}
        </p>
      </header>

      {/* Vibrant 3-Card Plan Selector (Exact DB prices, Zero Mismatch) */}
      <section aria-label={copy.plans}>
        {loadingInfo ? (
          <div className="sw-bento-grid-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="panel">
                <div className="skeleton" style={{ height: '220px', width: '100%', borderRadius: '16px' }} />
              </div>
            ))}
          </div>
        ) : (
          <div className="sw-bento-grid-3">
            {plans.map((plan) => {
              const isSelected = plan.id === selectedPlan?.id;
              const isQuarterly =
                plan.billing_period === 'quarterly' || (plan.billing_period_days ?? 30) >= 85;
              const isVip = isQuarterly || plan.code.toLowerCase().includes('premium');
              const isFree = plan.price_uzs === 0;
              const text = getPlanText(plan, locale, formatCurrencyUZS);

              return (
                <article
                  key={plan.id}
                  className="stack-md"
                  style={{
                    justifyContent: 'space-between',
                    borderRadius: '24px',
                    padding: '1.65rem',
                    background: isVip
                      ? 'linear-gradient(155deg, #0F172A 0%, #1E293B 100%)'
                      : 'var(--surface)',
                    color: isVip ? '#F8FAFC' : 'var(--ink)',
                    border: isSelected
                      ? `2.5px solid ${isVip ? '#FBBF24' : '#4F46E5'}`
                      : isVip
                        ? '2px solid rgba(251, 191, 36, 0.45)'
                        : '1.5px solid var(--rule)',
                    boxShadow: isVip
                      ? '0 20px 44px rgba(15, 23, 42, 0.24)'
                      : isSelected
                        ? '0 14px 32px rgba(79, 70, 229, 0.16)'
                        : 'var(--shadow-sm)',
                  }}
                >
                  <div className="stack-sm">
                    <div className="row-between" style={{ gap: '0.5rem', alignItems: 'center' }}>
                      <span
                        className="font-mono"
                        style={{
                          fontSize: '0.74rem',
                          fontWeight: 800,
                          letterSpacing: '0.07em',
                          color: isVip ? '#FBBF24' : 'var(--accent)',
                          textTransform: 'uppercase',
                        }}
                      >
                        {text.name}
                      </span>
                      {text.badge && (
                        <span
                          className="tag font-mono"
                          style={
                            isVip
                              ? {
                                  backgroundColor: 'rgba(251, 191, 36, 0.18)',
                                  borderColor: 'rgba(251, 191, 36, 0.45)',
                                  color: '#FDE68A',
                                }
                              : undefined
                          }
                        >
                          {text.badge}
                        </span>
                      )}
                    </div>

                    <div className="row-wrap" style={{ alignItems: 'baseline', gap: '0.5rem' }}>
                      <span className="font-mono" style={{ fontSize: '1.9rem', fontWeight: 800 }}>
                        {isFree ? '0 UZS' : formatCurrencyUZS(plan.price_uzs)}
                      </span>
                      {plan.regular_price_uzs && plan.regular_price_uzs > plan.price_uzs && (
                        <span
                          className="font-mono xs"
                          style={{
                            textDecoration: 'line-through',
                            color: isVip ? '#94A3B8' : 'var(--ink-muted)',
                          }}
                        >
                          {formatCurrencyUZS(plan.regular_price_uzs)}
                        </span>
                      )}
                    </div>

                    <span className="xs" style={{ color: isVip ? '#CBD5E1' : 'var(--ink-muted)' }}>
                      {text.cadence}
                    </span>

                    {text.subtitle && (
                      <p className="small" style={{ color: isVip ? '#E2E8F0' : 'var(--ink-muted)' }}>
                        {text.subtitle}
                      </p>
                    )}

                    <div
                      className="stack-xs"
                      style={{
                        paddingTop: '0.65rem',
                        borderTop: `1px solid ${isVip ? 'rgba(148, 163, 184, 0.2)' : 'var(--rule)'}`,
                      }}
                    >
                      {text.features.map((feat) => (
                        <span
                          key={feat}
                          className="small"
                          style={{
                            display: 'flex',
                            gap: '0.45rem',
                            color: isVip ? '#F1F5F9' : 'var(--ink)',
                          }}
                        >
                          <strong style={{ color: isVip ? '#FBBF24' : '#059669' }}>✓</strong>
                          <span>{feat}</span>
                        </span>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    className={`btn ${
                      isSelected
                        ? 'btn-primary'
                        : isVip
                          ? 'btn-dark'
                          : 'btn-outline'
                    }`}
                    style={
                      isVip
                        ? {
                            width: '100%',
                            background: isSelected
                              ? 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)'
                              : 'rgba(251, 191, 36, 0.16)',
                            color: isSelected ? '#0F172A' : '#FDE68A',
                            borderColor: 'rgba(251, 191, 36, 0.5)',
                          }
                        : { width: '100%' }
                    }
                    onClick={() => {
                      setSelectedPlanId(plan.id);
                      setUploadSuccess(false);
                      setUploadError('');
                    }}
                  >
                    {isSelected ? `✓ ${copy.selected}` : t.pricing.selectPlan}
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Card-to-Card Payment & Receipt Upload Panel */}
      {selectedPlan && selectedPlan.price_uzs > 0 && (
        <section className="panel stack-md" aria-labelledby="card-payment-heading">
          <div className="row-between rule-b" style={{ paddingBottom: '0.75rem' }}>
            <div className="stack-xs">
              <span className="kicker kicker-accent">{copy.cardKicker}</span>
              <h2 id="card-payment-heading" className="section-heading">
                {getPlanText(selectedPlan, locale, formatCurrencyUZS).name} — {formatCurrencyUZS(selectedPlan.price_uzs)}
              </h2>
            </div>
            <span className="tag tag-dark font-mono">{selectedPlan.code.toUpperCase()}</span>
          </div>

          <div className="grid-12" style={{ gap: '1.5rem' }}>
            {/* Card Details */}
            <div
              className="col-5 stack-md"
              style={{
                padding: '1.25rem',
                backgroundColor: 'var(--surface-alt)',
                border: '1px solid var(--rule)',
                borderRadius: 'var(--radius)',
              }}
            >
              <div className="stack-xs">
                <span className="kicker">{copy.cardNumber}</span>
                <div className="row-between" style={{ gap: '0.5rem' }}>
                  <span
                    className="font-mono"
                    style={{ fontSize: '1.25rem', fontWeight: 600, letterSpacing: '0.04em' }}
                  >
                    {cardNumber}
                  </span>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => void handleCopyCard()}
                  >
                    {copiedCard ? copy.copied : copy.copy}
                  </button>
                </div>
              </div>

              <div className="stack-xs rule-t" style={{ paddingTop: '0.75rem' }}>
                <span className="kicker">{copy.cardHolder}</span>
                <span className="font-mono" style={{ fontWeight: 600 }}>
                  {cardHolder}
                </span>
              </div>

              <div className="stack-xs rule-t" style={{ paddingTop: '0.75rem' }}>
                <span className="kicker">{copy.amount}</span>
                <span
                  className="font-mono"
                  style={{ fontSize: '1.125rem', fontWeight: 600, color: 'var(--accent)' }}
                >
                  {formatCurrencyUZS(selectedPlan.price_uzs)}
                </span>
              </div>

              <p className="xs muted">
                {copy.howToPay}
              </p>
            </div>

            {/* Receipt Upload Form */}
            <div className="col-7 stack-md">
              {uploadSuccess ? (
                <div
                  className="disclaimer-bar stack-sm"
                  style={{ flexDirection: 'column', alignItems: 'flex-start' }}
                  role="status"
                  aria-live="polite"
                >
                  <span className="tag tag-dark font-mono">{copy.sent}</span>
                  <p className="small" style={{ fontWeight: 500 }}>
                    {copy.sentBody}
                  </p>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setUploadSuccess(false)}
                  >
                    {copy.another}
                  </button>
                </div>
              ) : (
                <form onSubmit={handleUploadReceipt} className="stack-md">
                  <div className="field">
                    <label htmlFor="receipt-file" className="label">
                      {copy.file}
                    </label>
                    <input
                      id="receipt-file"
                      type="file"
                      accept="image/*,.pdf"
                      className="input"
                      onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)}
                      required
                    />
                    {receiptFile && (
                      <span className="xs muted font-mono">
                        {copy.chosen}: {receiptFile.name} ({Math.round(receiptFile.size / 1024)} KB)
                      </span>
                    )}
                  </div>

                  <div className="field">
                    <label htmlFor="receipt-note" className="label">
                      {copy.note}
                    </label>
                    <input
                      id="receipt-note"
                      type="text"
                      className="input"
                      value={receiptNote}
                      onChange={(e) => setReceiptNote(e.target.value)}
                      placeholder={copy.notePh}
                    />
                  </div>

                  {uploadError && (
                    <p className="xs" style={{ color: 'var(--accent)' }} role="alert">
                      {uploadError}
                    </p>
                  )}

                  <div className="row-between rule-t" style={{ paddingTop: '0.75rem' }}>
                    <span className="xs muted">
                      {copy.review}
                    </span>
                    <button type="submit" className="btn btn-primary" disabled={uploading}>
                      {uploading ? copy.uploading : copy.submit}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </section>
      )}

      {/* My Payment Receipts */}
      <section className="stack-sm" aria-labelledby="my-receipts-heading">
        <div className="row-between">
          <h2 id="my-receipts-heading" className="section-heading">
            {copy.mine}
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => void loadMyReceipts()}
            disabled={receiptsLoading}
          >
            {copy.refresh}
          </button>
        </div>

        {receiptsLoading ? (
          <div className="skeleton" style={{ height: '90px', width: '100%' }} />
        ) : myReceipts.length === 0 ? (
          <div className="panel">
            <p className="small muted">{copy.none}</p>
          </div>
        ) : (
          <div className="table-wrap table-wrap-cards surface rule-all">
            <table className="swiss-table swiss-table-cards">
              <thead>
                <tr>
                  <th>{copy.date}</th>
                  <th>{copy.plan}</th>
                  <th>{copy.sum}</th>
                  <th>{copy.comment}</th>
                  <th>{copy.status}</th>
                </tr>
              </thead>
              <tbody>
                {myReceipts.map((rec) => (
                  <tr key={rec.id}>
                    <td data-label={copy.date} className="font-mono xs">{rec.created_at ? formatDate(rec.created_at) : '—'}</td>
                    <td data-label={copy.plan} style={{ fontWeight: 500 }}>
                      {rec.plan_name || rec.plan_code || rec.plan_id}
                    </td>
                    <td data-label={copy.sum} className="font-mono small">{formatCurrencyUZS(rec.amount_uzs)}</td>
                    <td data-label={copy.comment} className="xs muted td-stack">
                      {rec.admin_note ? `Admin: ${rec.admin_note}` : rec.note || '—'}
                    </td>
                    <td data-label={copy.status}>
                      <span
                        className={`tag font-mono ${
                          rec.status === 'approved'
                            ? 'tag-dark'
                            : rec.status === 'rejected'
                              ? 'tag-accent'
                              : ''
                        }`}
                      >
                        {rec.status === 'pending'
                          ? copy.pending
                          : rec.status === 'approved'
                            ? copy.approved
                            : copy.rejected}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
