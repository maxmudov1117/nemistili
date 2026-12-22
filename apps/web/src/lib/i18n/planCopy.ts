import type { BillingPlan } from '@/lib/api';
import type { Locale } from './types';

export interface PlanText {
  name: string;
  badge: string | null;
  cadence: string;
  subtitle: string | null;
  features: string[];
  select: string;
}

/**
 * Plan texts are stored in the database in Uzbek only. For other languages they are built from
 * the plan's own numbers, so they stay correct when an admin changes a limit or a price.
 */
const NAMES: Record<'ru' | 'de', Record<string, string>> = {
  ru: { freemium: 'Бесплатный', standart: 'Стандарт', pro: 'Pro', 'premium-3m': 'Premium (3 месяца)' },
  de: { freemium: 'Kostenlos', standart: 'Standard', pro: 'Pro', 'premium-3m': 'Premium (3 Monate)' },
};

const T = {
  ru: {
    free: 'Бесплатно · без срока',
    days: (d: number) => (d >= 85 ? 'Один платёж за 3 месяца' : 'Подписка на 1 месяц'),
    once: 'Разовая покупка · не сгорает',
    topup: (m: string) => `+${m} минут Speaking`,
    speaking: (m: number, d: number) => `${m} минут живого Speaking за ${d} дней`,
    speakingFree: (m: number) => `${m} минут живого Speaking на пробу`,
    writing: (n: number) => `Проверок Schreiben с ИИ: ${n}`,
    placementFree: '1 бесплатный тест уровня',
    unlimited: 'Lesen, Hören и тесты уровня без ограничений',
    saving: (s: string) => `Экономия ${s}`,
    select: (n: string) => `Выбрать ${n}`,
    start: 'Начать бесплатно',
  },
  de: {
    free: 'Kostenlos · unbefristet',
    days: (d: number) => (d >= 85 ? 'Einmalzahlung für 3 Monate' : 'Abo für 1 Monat'),
    once: 'Einmaliger Kauf · verfällt nicht',
    topup: (m: string) => `+${m} Speaking-Minuten`,
    speaking: (m: number, d: number) => `${m} Minuten Live-Speaking in ${d} Tagen`,
    speakingFree: (m: number) => `${m} Minuten Live-Speaking zum Testen`,
    writing: (n: number) => `${n} KI-Korrekturen für Schreiben`,
    placementFree: '1 kostenloser Einstufungstest',
    unlimited: 'Lesen, Hören und Einstufungstests unbegrenzt',
    saving: (s: string) => `${s} sparen`,
    select: (n: string) => `${n} wählen`,
    start: 'Kostenlos starten',
  },
} as const;

export function getPlanText(
  plan: BillingPlan,
  locale: Locale,
  formatCurrency: (value: number) => string
): PlanText {
  const isFree = plan.price_uzs <= 0;
  const isTopup = plan.tier === 'topup' || plan.code.toLowerCase().includes('topup');
  const days = plan.billing_period_days || 30;

  if (locale === 'uz-Latn') {
    return {
      name: plan.name,
      badge: plan.badge ?? null,
      cadence: isFree
        ? 'Bepul · muddatsiz'
        : isTopup
          ? 'Bir martalik xarid · kuymaydi'
          : days >= 85
            ? '3 oy uchun bitta to‘lov'
            : '1 oylik obuna',
      subtitle: plan.subtitle ?? null,
      features: plan.features?.length
        ? plan.features
        : [
            plan.speaking_minutes_limit != null ? `${plan.speaking_minutes_limit} daqiqa jonli Speaking` : null,
            plan.writing_checks_limit != null ? `${plan.writing_checks_limit} ta Schreiben tekshiruvi` : null,
          ].filter((x): x is string => x !== null),
      select: isFree ? 'Bepul boshlash' : `${plan.name} tanlash`,
    };
  }

  const t = T[locale];
  const minutes = /\d+/.exec(plan.code)?.[0] ?? '';
  const name = isTopup && minutes ? t.topup(minutes) : (NAMES[locale][plan.code.toLowerCase()] ?? plan.name);
  const saving = (plan.regular_price_uzs ?? 0) - plan.price_uzs;
  const features: string[] = [];
  if (!isTopup) {
    if (plan.speaking_minutes_limit != null) {
      features.push(
        isFree ? t.speakingFree(plan.speaking_minutes_limit) : t.speaking(plan.speaking_minutes_limit, days)
      );
    }
    if (plan.writing_checks_limit != null) features.push(t.writing(plan.writing_checks_limit));
    features.push(isFree ? t.placementFree : t.unlimited);
  }
  return {
    name,
    badge: saving > 0 ? t.saving(formatCurrency(saving)) : null,
    cadence: isFree ? t.free : isTopup ? t.once : t.days(days),
    subtitle: null,
    features,
    select: isFree ? t.start : t.select(name),
  };
}
