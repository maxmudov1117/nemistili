'use client';

import React from 'react';
import Link from 'next/link';
import type { LearningPlanItem } from '@/lib/api';
import { useTelegram } from '@/lib/telegram/context';
import { useI18n } from '@/lib/i18n/context';
import { topicName } from '@/lib/i18n/topicCopy';
import { planItemHref } from '@/lib/weekPlan';

interface TmaTaskRowProps {
  item: LearningPlanItem;
  meta: string;
  action: string;
  toggleLabel: string;
  subtle?: boolean;
  busy: boolean;
  onToggle: (itemId: string) => void;
}

/** One planned exercise: mark as done on the left, open it on the right. */
export function TmaTaskRow({ item, meta, action, toggleLabel, subtle, busy, onToggle }: TmaTaskRowProps) {
  const { haptic } = useTelegram();
  const { locale } = useI18n();
  const name = topicName(item.topic_code, locale, item.skill_focus);
  return (
    <div className="tma-ios-task-row">
      <button
        type="button"
        className={`tma-task-check${item.completed ? ' is-done' : ''}`}
        disabled={busy}
        aria-pressed={item.completed}
        aria-label={`${toggleLabel}: ${name}`}
        onClick={() => {
          haptic.notify(item.completed ? 'warning' : 'success');
          onToggle(item.id);
        }}
      >
        {item.completed && (
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        )}
      </button>
      <div className="tma-ios-task-body">
        <strong className={item.completed ? 'is-done' : ''}>{name}</strong>
        <span>{meta}</span>
      </div>
      <Link
        href={planItemHref(item)}
        className={`tma-ios-pill-cta${subtle ? ' is-subtle' : ''}`}
        onClick={() => haptic.impact('light')}
      >
        {action}
      </Link>
    </div>
  );
}
