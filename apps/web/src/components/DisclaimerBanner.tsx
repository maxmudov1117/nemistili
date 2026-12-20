'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n/context';

interface DisclaimerBannerProps {
  compact?: boolean;
}

export function DisclaimerBanner({ compact = false }: DisclaimerBannerProps) {
  const { t } = useI18n();

  return (
    <aside className="disclaimer-bar" role="note" aria-label={t.legal.estimateLabel}>
      <span className="kicker kicker-accent">{t.legal.estimateLabel}</span>
      <span>{compact ? t.legal.shortDisclaimer : t.legal.fullNotice}</span>
    </aside>
  );
}
