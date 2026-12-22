/** Helpers shared by the Mini App home and calendar. Weekdays: 1 = Monday … 7 = Sunday. */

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

export function moduleLabel(mod: string): string {
  const m = (mod || '').toLowerCase();
  if (m === 'sprechen') return 'Sprechen';
  if (m === 'schreiben') return 'Schreiben';
  if (m === 'lesen') return 'Lesen';
  if (m === 'hoeren' || m === 'hören') return 'Hören';
  return mod;
}
