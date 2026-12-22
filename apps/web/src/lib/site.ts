/** Public address of the site; set NEXT_PUBLIC_SITE_URL once the domain is live. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');

export const SITE_TITLE = 'doycha — AI bilan nemis tili (Goethe / telc / CEFR A1–B2 formati)';

export const SITE_DESCRIPTION =
  'Nemis tili imtihoniga AI bilan tayyorlaning: jonli Sprechen suhbati, Schreiben tekshiruvi, Lesen va Hören mashqlari. 2 daqiqalik bepul mini-test ro‘yxatdan o‘tmasdan.';
