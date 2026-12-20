'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n/context';
import {
  fetchCardBillingInfo,
  fetchMyReceipts,
  uploadPaymentReceipt,
  type BillingPlan,
  type PaymentReceipt,
} from '@/lib/api';

const FALLBACK_CARD_NUMBER = '';
const FALLBACK_CARD_HOLDER = '';

const FALLBACK_PLANS: BillingPlan[] = [
  {
    id: 'freemium',
    code: 'freemium',
    name: 'Freemium',
    price_uzs: 0,
    billing_period: 'monthly',
    billing_period_days: 30,
    subtitle: 'Boshlash va platformani bepul sinash uchun',
    speaking_minutes_limit: 1,
    writing_checks_limit: 2,
    daily_ai_limit: 3,
    features: [
      'Bepul CEFR daraja testi (B1/B2)',
      'Kuniga 3 ta AI mashq',
      'Sprechen & Schreiben namunaviy tahlili',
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
    speaking_minutes_limit: 20,
    writing_checks_limit: 30,
    daily_ai_limit: null,
    features: [
      'Barcha B1/B2 modullar (Sprechen, Schreiben, Lesen, Hören)',
      'Cheksiz kunlik mashqlar va 30 ta yozma AI tekshiruv',
      'Real vaqtda AI suhbatdosh bilan Sprechen mashqi',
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
    speaking_minutes_limit: 60,
    writing_checks_limit: 100,
    daily_ai_limit: null,
    features: [
      'Standart tarifdagi barcha imkoniyatlar (90 kun davomida)',
      'Bittada to‘lov — 3 oyga 18 000 so‘m tejaladi (33 000 so‘m/oy)',
      'Kengaytirilgan Sprechen & Schreiben AI limiti',
      'To‘liq B1/B2 imtihon mashqlari va progress tahlili',
    ],
    is_active: true,
  },
];

function formatDateUz(iso?: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('uz-UZ', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  } catch {
    return iso.slice(0, 10);
  }
}

export default function PricingPage() {
  const { t, formatCurrencyUZS } = useI18n();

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
      setUploadError('Iltimos, to‘lov cheki rasmini yoki PDF faylini tanlang.');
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
          : 'Chekni yuklashda xatolik yuz berdi. Qaytadan urinib ko‘ring.'
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="container stack-lg" style={{ paddingTop: '2.25rem', paddingBottom: '3.5rem' }}>
      <header className="row-between rule-b" style={{ paddingBottom: '1.25rem' }}>
        <div className="stack-xs">
          <span className="kicker kicker-accent">{t.pricing.kicker}</span>
          <h1 className="display-title">{t.pricing.title}</h1>
          <p className="small muted">
            Tarifni tanlang, ko‘rsatilgan kartaga o‘tkazma qiling va chekni yuklang — tarif
            tasdiqlangach avtomatik faollashadi.
          </p>
        </div>
      </header>

      {/* Active Plans Swiss Comparison Table */}
      <section className="table-wrap surface rule-all" aria-label="Tariflar taqqoslash jadvali">
        {loadingInfo ? (
          <div style={{ padding: '1.5rem' }} className="stack-sm">
            <div className="skeleton" style={{ height: '24px', width: '40%' }} />
            <div className="skeleton" style={{ height: '120px', width: '100%' }} />
          </div>
        ) : (
          <table className="swiss-table">
            <thead>
              <tr>
                <th>Tarif</th>
                <th>Narx (UZS)</th>
                <th>Sprechen limiti</th>
                <th>Schreiben / Kunlik AI</th>
                <th>Tanlash</th>
              </tr>
            </thead>
            <tbody>
              {plans.map((plan) => {
                const isSelected = plan.id === selectedPlan?.id;
                const isQuarterly =
                  plan.billing_period === 'quarterly' || (plan.billing_period_days ?? 30) >= 85;
                return (
                  <tr
                    key={plan.id}
                    style={{
                      backgroundColor: isSelected ? 'var(--surface-alt)' : undefined,
                    }}
                  >
                    <td>
                      <div className="stack-xs">
                        <div className="row-wrap" style={{ gap: '0.4rem', alignItems: 'center' }}>
                          <span style={{ fontWeight: 600 }}>{plan.name}</span>
                          {plan.badge && <span className="tag tag-accent">{plan.badge}</span>}
                        </div>
                        <span className="font-mono xs muted">{plan.code.toUpperCase()}</span>
                      </div>
                    </td>
                    <td className="font-mono" style={{ fontWeight: 600 }}>
                      {plan.price_uzs === 0
                        ? '0 UZS'
                        : isQuarterly
                          ? `${formatCurrencyUZS(plan.price_uzs)} / 3 oy`
                          : `${formatCurrencyUZS(plan.price_uzs)} ${t.pricing.perMonth}`}
                    </td>
                    <td className="small muted">
                      {plan.speaking_minutes_limit != null
                        ? `${plan.speaking_minutes_limit} daq / oy`
                        : 'Cheksiz'}
                    </td>
                    <td className="small muted">
                      {plan.writing_checks_limit != null
                        ? `${plan.writing_checks_limit}× yozma`
                        : 'To‘liq'}
                      {plan.daily_ai_limit != null ? ` · ${plan.daily_ai_limit} AI/kun` : ''}
                    </td>
                    <td>
                      <button
                        type="button"
                        className={`btn btn-sm ${
                          isSelected
                            ? plan.price_uzs > 0
                              ? 'btn-primary'
                              : 'btn-dark'
                            : 'btn-outline'
                        }`}
                        onClick={() => {
                          setSelectedPlanId(plan.id);
                          setUploadSuccess(false);
                          setUploadError('');
                        }}
                      >
                        {isSelected ? 'Tanlandi' : t.pricing.selectPlan}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      {/* Card-to-Card Payment & Receipt Upload Panel */}
      {selectedPlan && selectedPlan.price_uzs > 0 && (
        <section className="panel stack-md" aria-labelledby="card-payment-heading">
          <div className="row-between rule-b" style={{ paddingBottom: '0.75rem' }}>
            <div className="stack-xs">
              <span className="kicker kicker-accent">KARTADAN KARTAGA TO‘LOV (UZCARD / HUMO)</span>
              <h2 id="card-payment-heading" className="section-heading">
                {selectedPlan.name} — {formatCurrencyUZS(selectedPlan.price_uzs)}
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
                <span className="kicker">KARTA RAQAMI</span>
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
                    {copiedCard ? 'Nusxalandi' : 'Nusxalash'}
                  </button>
                </div>
              </div>

              <div className="stack-xs rule-t" style={{ paddingTop: '0.75rem' }}>
                <span className="kicker">KARTA EGASI</span>
                <span className="font-mono" style={{ fontWeight: 600 }}>
                  {cardHolder}
                </span>
              </div>

              <div className="stack-xs rule-t" style={{ paddingTop: '0.75rem' }}>
                <span className="kicker">TO‘LOV SUMMASI</span>
                <span
                  className="font-mono"
                  style={{ fontSize: '1.125rem', fontWeight: 600, color: 'var(--accent)' }}
                >
                  {formatCurrencyUZS(selectedPlan.price_uzs)}
                </span>
              </div>

              <p className="xs muted">
                Payme, Click, Uzum Bank yoki istalgan bank ilovasi orqali o‘tkazma qiling va chek
                skrinshotini o‘ng tomondagi formaga yuklang.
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
                  <span className="tag tag-dark font-mono">CHEK YUBORILDI</span>
                  <p className="small" style={{ fontWeight: 500 }}>
                    Chekingiz qabul qilindi va admin Telegram botiga yuborildi. Tasdiqlangach
                    tarifingiz avtomatik faollashadi.
                  </p>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setUploadSuccess(false)}
                  >
                    Yana chek yuklash
                  </button>
                </div>
              ) : (
                <form onSubmit={handleUploadReceipt} className="stack-md">
                  <div className="field">
                    <label htmlFor="receipt-file" className="label">
                      To‘lov cheki (Rasm yoki PDF)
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
                        Tanlangan fayl: {receiptFile.name} ({Math.round(receiptFile.size / 1024)} KB)
                      </span>
                    )}
                  </div>

                  <div className="field">
                    <label htmlFor="receipt-note" className="label">
                      Ixtiyoriy izoh
                    </label>
                    <input
                      id="receipt-note"
                      type="text"
                      className="input"
                      value={receiptNote}
                      onChange={(e) => setReceiptNote(e.target.value)}
                      placeholder="Masalan: Click orqali soat 14:25 da o‘tkazildi"
                    />
                  </div>

                  {uploadError && (
                    <p className="xs" style={{ color: 'var(--accent)' }} role="alert">
                      {uploadError}
                    </p>
                  )}

                  <div className="row-between rule-t" style={{ paddingTop: '0.75rem' }}>
                    <span className="xs muted">
                      O‘rtacha tasdiqlash vaqti: 5–15 daqiqa.
                    </span>
                    <button type="submit" className="btn btn-primary" disabled={uploading}>
                      {uploading ? 'Yuklanmoqda...' : 'Chekni yuborish'}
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
            Mening to‘lov cheklarim
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => void loadMyReceipts()}
            disabled={receiptsLoading}
          >
            Yangilash
          </button>
        </div>

        {receiptsLoading ? (
          <div className="skeleton" style={{ height: '90px', width: '100%' }} />
        ) : myReceipts.length === 0 ? (
          <div className="panel">
            <p className="small muted">Hozircha yuborilgan to‘lov cheklaringiz yo‘q.</p>
          </div>
        ) : (
          <div className="table-wrap surface rule-all">
            <table className="swiss-table">
              <thead>
                <tr>
                  <th>Sana</th>
                  <th>Tarif</th>
                  <th>Summa</th>
                  <th>Izoh</th>
                  <th>Holat</th>
                </tr>
              </thead>
              <tbody>
                {myReceipts.map((rec) => (
                  <tr key={rec.id}>
                    <td className="font-mono xs">{formatDateUz(rec.created_at)}</td>
                    <td style={{ fontWeight: 500 }}>
                      {rec.plan_name || rec.plan_code || rec.plan_id}
                    </td>
                    <td className="font-mono small">{formatCurrencyUZS(rec.amount_uzs)}</td>
                    <td className="xs muted">
                      {rec.admin_note ? `Admin: ${rec.admin_note}` : rec.note || '—'}
                    </td>
                    <td>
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
                          ? 'Kutilmoqda'
                          : rec.status === 'approved'
                            ? 'Tasdiqlandi'
                            : 'Rad etildi'}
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
