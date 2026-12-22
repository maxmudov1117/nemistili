import type { LearningPlanItem } from './api';

/** Helpers shared by the weekly plan views. Weekdays: 1 = Monday … 7 = Sunday. */

export function weekdayOf(date: Date): number {
  return ((date.getDay() + 6) % 7) + 1;
}

export function moduleToHref(mod: string): string {
  const m = (mod || '').toLowerCase();
  if (m.includes('sprechen')) return '/sprechen';
  if (m.includes('schreiben')) return '/schreiben';
  if (m.includes('lesen') || m.includes('hoeren') || m.includes('hören')) return '/practice';
  if (m.includes('placement')) return '/placement';
  return '/mock';
}

/** Where a planned exercise is practised; speaking topics open their own conversation. */
export function planItemHref(item: Pick<LearningPlanItem, 'recommended_module' | 'topic_code'>): string {
  const href = moduleToHref(item.recommended_module);
  return href === '/sprechen' && item.topic_code ? `${href}?focus=${encodeURIComponent(item.topic_code)}` : href;
}

export function moduleLabel(mod: string): string {
  const m = (mod || '').toLowerCase();
  if (m === 'sprechen') return 'Sprechen';
  if (m === 'schreiben') return 'Schreiben';
  if (m === 'lesen') return 'Lesen';
  if (m === 'hoeren' || m === 'hören') return 'Hören';
  return mod;
}
