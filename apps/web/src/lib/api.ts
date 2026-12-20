import type { ExaminerState, SessionMode, TranscriptLine } from './voiceClient';

export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1';
export type ExamModule = 'sprechen' | 'schreiben' | 'lesen' | 'horen';

export const ACCESS_TOKEN_KEY = 'sprachwerk_access_token';
export const REFRESH_TOKEN_KEY = 'sprachwerk_refresh_token';

export const API_BASE: string =
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  (process.env.NEXT_PUBLIC_API_URL
    ? `${process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, '')}/v1`
    : 'http://localhost:8000/v1');

export interface AuthUser {
  id: string;
  full_name?: string | null;
  email?: string | null;
  phone?: string | null;
  telegram_id?: string | number | null;
  roles?: string[];
  preferred_locale?: string | null;
  target_cefr_level?: string | null;
  target_exam_date?: string | null;
  plan_code?: string | null;
  plan_name?: string | null;
}

export interface TelegramInitResponse {
  login_token: string;
  bot_url: string;
}

export interface TelegramStatusResponse {
  status: 'pending' | 'confirmed' | 'expired';
  access_token?: string;
  refresh_token?: string;
}

export interface RubricCriterion {
  id: string;
  nameDe: string;
  score: number;
  maxScore: number;
  band: CefrLevel;
  comment: string;
}

export interface TranscriptEvidence {
  id: string;
  tStart: number;
  tEnd: number;
  quoteDe: string;
  issueType: 'grammar' | 'vocabulary' | 'pronunciation' | 'coherence';
  correctionDe: string;
  explanation: string;
}

export interface AttemptResult {
  id: string;
  module: ExamModule;
  targetLevel: CefrLevel;
  estimatedBand: string;
  scoreTotal: number;
  confidenceMargin: number;
  confidencePct: number;
  createdAt: string;
  durationSec: number;
  criteria: RubricCriterion[];
  evidence: TranscriptEvidence[];
  originalTextDe: string;
  correctedTextDe: string;
  nextSteps: string[];
}

export interface SchreibenEvaluation {
  resultId: string;
  estimatedBand: string;
  scoreTotal: number;
  confidenceMargin: number;
  wordCount: number;
  criteria: RubricCriterion[];
  correctedDe: string;
}

export interface SprechenReplyPayload {
  level: CefrLevel;
  mode: SessionMode;
  state: ExaminerState;
  topic: string;
  learner_text: string;
  history: Array<{ speaker: 'examiner' | 'learner'; text: string }>;
}

export interface SprechenReplyResponse {
  examiner_reply: string;
  next_state?: ExaminerState;
  feedback_hint?: string;
}

export interface SprechenEvaluatePayload {
  level: CefrLevel;
  mode: SessionMode;
  topic: string;
  duration_sec: number;
  transcript: Array<{
    speaker: 'examiner' | 'learner';
    text: string;
    t_start: number;
    t_end: number;
  }>;
}

export interface TeacherClass {
  id: string;
  name: string;
  level: CefrLevel;
  inviteCode: string;
  studentCount: number;
}

export interface StudentRecord {
  id: string;
  name: string;
  classId: string;
  module: ExamModule;
  level: CefrLevel;
  aiScore: number;
  finalScore: number;
  overridden: boolean;
  overrideReason?: string;
  submittedAt: string;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function getStoredAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(ACCESS_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredTokens(accessToken: string, refreshToken?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
    if (refreshToken) {
      window.localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function clearStoredTokens(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(ACCESS_TOKEN_KEY);
    window.localStorage.removeItem(REFRESH_TOKEN_KEY);
  } catch {
    // Ignore storage errors
  }
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getStoredAccessToken();
  const isFormData = typeof FormData !== 'undefined' && init?.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(init?.headers ? (init.headers as Record<string, string>) : {}),
  };

  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  });

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errBody = await res.json();
      if (typeof errBody?.detail === 'string') {
        detail = errBody.detail;
      } else if (typeof errBody?.message === 'string') {
        detail = errBody.message;
      } else if (typeof errBody?.error?.message === 'string') {
        detail = errBody.error.message;
      }
    } catch {
      // Non-JSON error body
    }
    throw new ApiError(res.status, detail);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  if (!text) {
    return undefined as T;
  }
  return JSON.parse(text) as T;
}

// ---------- Auth Endpoints ----------

export function getGoogleLoginUrl(
  birthYear?: number,
  consent?: { age_confirmed?: boolean; terms_and_ai_consent?: boolean }
): string {
  const url = new URL(`${API_BASE}/auth/google/login`);
  if (birthYear && Number.isFinite(birthYear)) {
    url.searchParams.set('birth_year', String(birthYear));
  }
  if (consent?.age_confirmed !== undefined) {
    url.searchParams.set('age_confirmed', String(consent.age_confirmed));
  }
  if (consent?.terms_and_ai_consent !== undefined) {
    url.searchParams.set('terms_and_ai_consent', String(consent.terms_and_ai_consent));
  }
  return url.toString();
}

export async function fetchCurrentUser(): Promise<AuthUser> {
  return apiFetch<AuthUser>('/auth/me', { method: 'GET' });
}

export async function initTelegramLogin(birthYear?: number): Promise<TelegramInitResponse> {
  return apiFetch<TelegramInitResponse>('/auth/telegram/init', {
    method: 'POST',
    body: JSON.stringify(birthYear ? { birth_year: birthYear } : {}),
  });
}

export async function pollTelegramLoginStatus(loginToken: string): Promise<TelegramStatusResponse> {
  return apiFetch<TelegramStatusResponse>(`/auth/telegram/status/${encodeURIComponent(loginToken)}`, {
    method: 'GET',
  });
}

export async function verifyTelegramCode(
  code: string,
  birthYear?: number,
  consent?: { age_confirmed?: boolean; terms_and_ai_consent?: boolean }
): Promise<{ access_token: string; refresh_token: string; user: AuthUser }> {
  return apiFetch<{ access_token: string; refresh_token: string; user: AuthUser }>(
    '/auth/telegram/verify-code',
    {
      method: 'POST',
      body: JSON.stringify({
        code: code.trim(),
        ...(birthYear && Number.isFinite(birthYear) ? { birth_year: birthYear } : {}),
        ...(consent?.age_confirmed !== undefined ? { age_confirmed: consent.age_confirmed } : {}),
        ...(consent?.terms_and_ai_consent !== undefined
          ? { terms_and_ai_consent: consent.terms_and_ai_consent }
          : {}),
      }),
    }
  );
}

// ---------- Normalizers for Live Gemini / Core API Responses ----------

type AnyObj = Record<string, unknown>;

function toCefrLevel(val: unknown, fallback: CefrLevel = 'B1'): CefrLevel {
  if (typeof val === 'string') {
    const upper = val.toUpperCase().slice(0, 2);
    if (upper === 'A1' || upper === 'A2' || upper === 'B1' || upper === 'B2' || upper === 'C1') {
      return upper;
    }
  }
  return fallback;
}

function toIssueType(val: unknown): TranscriptEvidence['issueType'] {
  if (val === 'grammar' || val === 'vocabulary' || val === 'pronunciation' || val === 'coherence') {
    return val;
  }
  return 'grammar';
}

function normalizeCriteria(raw: unknown, fallbackLevel: CefrLevel = 'B1'): RubricCriterion[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item, idx) => {
    const obj = (item ?? {}) as AnyObj;
    return {
      id: String(obj.id ?? idx + 1),
      nameDe: String(obj.nameDe ?? obj.name_de ?? obj.name ?? obj.criterion ?? `Kriterium ${idx + 1}`),
      score: Number(obj.score ?? 0),
      maxScore: Number(obj.maxScore ?? obj.max_score ?? 20),
      band: toCefrLevel(obj.band ?? obj.level, fallbackLevel),
      comment: String(obj.comment ?? obj.feedback ?? ''),
    };
  });
}

function normalizeEvidence(raw: unknown): TranscriptEvidence[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item, idx) => {
    const obj = (item ?? {}) as AnyObj;
    return {
      id: String(obj.id ?? idx + 1),
      tStart: Number(obj.tStart ?? obj.t_start ?? 0),
      tEnd: Number(obj.tEnd ?? obj.t_end ?? 0),
      quoteDe: String(obj.quoteDe ?? obj.quote_de ?? obj.quote ?? obj.original ?? ''),
      issueType: toIssueType(obj.issueType ?? obj.issue_type),
      correctionDe: String(obj.correctionDe ?? obj.correction_de ?? obj.correction ?? ''),
      explanation: String(obj.explanation ?? obj.comment ?? ''),
    };
  });
}

function normalizeAttemptResult(raw: AnyObj, fallbackId = 'attempt'): AttemptResult {
  const targetLevel = toCefrLevel(raw.targetLevel ?? raw.target_level ?? raw.level, 'B1');
  const modRaw = String(raw.module ?? raw.module_code ?? 'sprechen').toLowerCase();
  const examModule: ExamModule =
    modRaw === 'schreiben' || modRaw === 'lesen' || modRaw === 'horen' ? modRaw : 'sprechen';

  return {
    id: String(raw.id ?? raw.resultId ?? raw.result_id ?? fallbackId),
    module: examModule,
    targetLevel,
    estimatedBand: String(raw.estimatedBand ?? raw.estimated_band ?? raw.cefr_band ?? targetLevel),
    scoreTotal: Number(raw.scoreTotal ?? raw.score_total ?? raw.score ?? 0),
    confidenceMargin: Number(raw.confidenceMargin ?? raw.confidence_margin ?? 4),
    confidencePct: Number(raw.confidencePct ?? raw.confidence_pct ?? 88),
    createdAt: String(raw.createdAt ?? raw.created_at ?? new Date().toISOString()),
    durationSec: Number(raw.durationSec ?? raw.duration_sec ?? 0),
    criteria: normalizeCriteria(raw.criteria ?? raw.rubric_scores, targetLevel),
    evidence: normalizeEvidence(raw.evidence ?? raw.transcript_evidence),
    originalTextDe: String(raw.originalTextDe ?? raw.original_text_de ?? raw.original_text ?? ''),
    correctedTextDe: String(
      raw.correctedTextDe ?? raw.corrected_text_de ?? raw.correctedDe ?? raw.corrected_de ?? ''
    ),
    nextSteps: Array.isArray(raw.nextSteps ?? raw.next_steps)
      ? ((raw.nextSteps ?? raw.next_steps) as unknown[]).map((s) => String(s))
      : [],
  };
}

// ---------- Practice & Results Endpoints (Live Gemini) ----------

export async function submitSchreibenAttempt(
  promptId: string,
  text: string,
  level: CefrLevel,
  promptText?: string
): Promise<SchreibenEvaluation> {
  const raw = await apiFetch<AnyObj>('/practice/schreiben/evaluate', {
    method: 'POST',
    body: JSON.stringify({
      prompt_id: promptId,
      prompt_text: promptText,
      text,
      level,
    }),
  });

  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return {
    resultId: String(raw.resultId ?? raw.result_id ?? raw.id ?? ''),
    estimatedBand: String(raw.estimatedBand ?? raw.estimated_band ?? raw.cefr_band ?? level),
    scoreTotal: Number(raw.scoreTotal ?? raw.score_total ?? raw.score ?? 0),
    confidenceMargin: Number(raw.confidenceMargin ?? raw.confidence_margin ?? 4),
    wordCount: Number(raw.wordCount ?? raw.word_count ?? words),
    criteria: normalizeCriteria(raw.criteria ?? raw.rubric_scores, level),
    correctedDe: String(
      raw.correctedDe ?? raw.corrected_de ?? raw.correctedTextDe ?? raw.corrected_text_de ?? ''
    ),
  };
}

export async function sendSprechenReply(payload: SprechenReplyPayload): Promise<SprechenReplyResponse> {
  const raw = await apiFetch<AnyObj>('/practice/sprechen/reply', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  return {
    examiner_reply: String(raw.examiner_reply ?? raw.reply ?? raw.text ?? ''),
    next_state: (raw.next_state ?? raw.state) as ExaminerState | undefined,
    feedback_hint: typeof raw.feedback_hint === 'string' ? raw.feedback_hint : undefined,
  };
}

export async function evaluateSprechenSession(
  level: CefrLevel,
  mode: SessionMode,
  topic: string,
  transcript: TranscriptLine[],
  durationSec: number
): Promise<AttemptResult> {
  const payload: SprechenEvaluatePayload = {
    level,
    mode,
    topic,
    duration_sec: durationSec,
    transcript: transcript.map((line) => ({
      speaker: line.speaker,
      text: line.textDe,
      t_start: line.tStart,
      t_end: line.tEnd,
    })),
  };

  const raw = await apiFetch<AnyObj>('/practice/sprechen/evaluate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  return normalizeAttemptResult(raw);
}

export async function fetchAttemptResult(id: string): Promise<AttemptResult> {
  if (id.startsWith('demo-') && DEMO_RESULTS[id]) {
    return DEMO_RESULTS[id];
  }
  const raw = await apiFetch<AnyObj>(`/attempts/${encodeURIComponent(id)}`, { method: 'GET' });
  return normalizeAttemptResult(raw, id);
}

// ---------- Demo Sample Results (for Landing Page Preview Links Only) ----------

export const DEMO_RESULTS: Record<string, AttemptResult> = {
  'demo-b1-sprechen': {
    id: 'demo-b1-sprechen',
    module: 'sprechen',
    targetLevel: 'B1',
    estimatedBand: 'B1.2',
    scoreTotal: 74,
    confidenceMargin: 4,
    confidencePct: 90,
    createdAt: '2026-12-01T14:20:00Z',
    durationSec: 168,
    criteria: [
      {
        id: '1',
        nameDe: 'Aufgabenerfüllung',
        score: 14,
        maxScore: 16,
        band: 'B1',
        comment: 'Barcha 3 ta asosiy band qamrab olindi; taklif qismi aniq ifodalandi.',
      },
      {
        id: '2',
        nameDe: 'Kohärenz & Flüssigkeit',
        score: 12,
        maxScore: 16,
        band: 'B1',
        comment: 'Fikrlar izchil, biroq bog‘lovchilar (deshalb, außerdem) kam ishlatilgan.',
      },
      {
        id: '3',
        nameDe: 'Wortschatz',
        score: 12,
        maxScore: 16,
        band: 'B1',
        comment: 'Mavzuga mos kundalik leksika yetarli; sinonimlarni kengaytirish tavsiya etiladi.',
      },
      {
        id: '4',
        nameDe: 'Strukturen (Grammatik)',
        score: 10,
        maxScore: 16,
        band: 'A2',
        comment: 'Perfekt yordamchi fe’llari (haben/sein) va weil ergash gapida fe’l o‘rnida xatolar bor.',
      },
      {
        id: '5',
        nameDe: 'Aussprache & Intonation',
        score: 13,
        maxScore: 16,
        band: 'B1',
        comment: 'Talaffuz tushunarli; uzun/qisqa unlilar (ü, ö) ustida biroz ishlash foydali.',
      },
      {
        id: '6',
        nameDe: 'Interaktion',
        score: 13,
        maxScore: 20,
        band: 'B1',
        comment: 'Savol-javobda tezkor reaksiya bor; muloyim taklif (Konjunktiv II) qo‘shing.',
      },
    ],
    evidence: [
      {
        id: '1',
        tStart: 14,
        tEnd: 23,
        quoteDe: 'Ich habe gestern nach Samarkand gefahren, weil meine Familie wohnt dort.',
        issueType: 'grammar',
        correctionDe: 'Ich bin gestern nach Samarkand gefahren, weil meine Familie dort wohnt.',
        explanation:
          'Harakat fe’li „fahren“ Perfektda „sein“ bilan keladi; „weil“ ergash gapida fe’l oxiriga o‘tadi.',
      },
      {
        id: '2',
        tStart: 58,
        tEnd: 69,
        quoteDe: 'Wir können treffen am Samstag um vier Uhr im Stadtzentrum.',
        issueType: 'grammar',
        correctionDe: 'Wir könnten uns am Samstag um 16 Uhr im Stadtzentrum treffen.',
        explanation: '„sich treffen“ o‘zlik fe’li; modal fe’l bilan infinitiv gap oxirida turadi.',
      },
      {
        id: '3',
        tStart: 112,
        tEnd: 124,
        quoteDe: 'Ich finde diese Idee sehr gut und ich bringe Getränke mit.',
        issueType: 'coherence',
        correctionDe: 'Ich finde diese Idee ausgezeichnet; außerdem könnte ich die Getränke mitbringen.',
        explanation: 'B1/B2 darajasi uchun „außerdem“ bog‘lovchisi va Konjunktiv II nutqni boyitadi.',
      },
    ],
    originalTextDe:
      'Hallo! Ich habe gestern nach Samarkand gefahren, weil meine Familie wohnt dort. Für das Abschiedsfest habe ich eine Idee. Wir können treffen am Samstag um vier Uhr im Stadtzentrum. Ich finde diese Idee sehr gut und ich bringe Getränke mit.',
    correctedTextDe:
      'Hallo! Ich bin gestern nach Samarkand gefahren, weil meine Familie dort wohnt. Für das Abschiedsfest habe ich einen Vorschlag: Wir könnten uns am Samstag um 16 Uhr im Stadtzentrum treffen. Ich finde diese Idee ausgezeichnet; außerdem könnte ich die Getränke mitbringen.',
    nextSteps: [
      'Perfekt: harakat fe’llari (fahren, gehen, fliegen) bilan „sein“ mashqi — 10 daqiqa.',
      'Nebensätze mit „weil / obwohl“: fe’lni gap oxiriga qo‘yish bo‘yicha 8 ta gap tuzish.',
      'Konjunktiv II (könnten, würden): taklif va rozilik iboralari bilan Sprechen mashqi.',
    ],
  },
  'demo-b1-schreiben': {
    id: 'demo-b1-schreiben',
    module: 'schreiben',
    targetLevel: 'B1',
    estimatedBand: 'B1.1',
    scoreTotal: 71,
    confidenceMargin: 5,
    confidencePct: 88,
    createdAt: '2026-12-01T16:05:00Z',
    durationSec: 1140,
    criteria: [
      {
        id: '1',
        nameDe: 'Aufgabenerfüllung',
        score: 15,
        maxScore: 20,
        band: 'B1',
        comment: 'Barcha majburiy bandlar yoritilgan, yakuniy taklif aniq.',
      },
      {
        id: '2',
        nameDe: 'Kohärenz',
        score: 14,
        maxScore: 20,
        band: 'B1',
        comment: 'Xat tuzilmasi (Anrede, Einleitung, Schluss) to‘g‘ri saqlangan.',
      },
      {
        id: '3',
        nameDe: 'Wortschatz',
        score: 14,
        maxScore: 20,
        band: 'B1',
        comment: 'Leksika vaziyatga mos, rasmiy/norasmiy uslub barqaror.',
      },
      {
        id: '4',
        nameDe: 'Strukturen',
        score: 13,
        maxScore: 20,
        band: 'A2',
        comment: 'Artikllar va Dativ/Akkusativ kelishiklarida mayda xatolar mavjud.',
      },
      {
        id: '5',
        nameDe: 'Orthografie & Interpunktion',
        score: 15,
        maxScore: 20,
        band: 'B1',
        comment: 'Imlo va tinish belgilari asosan to‘g‘ri.',
      },
      {
        id: '6',
        nameDe: 'Register & Kommunikative Gestaltung',
        score: 14,
        maxScore: 20,
        band: 'B1',
        comment: 'Do‘stona ohang va mantiqiy yakun mavjud.',
      },
    ],
    evidence: [
      {
        id: '1',
        tStart: 0,
        tEnd: 12,
        quoteDe: 'Ich entschuldige mich, weil ich konnte nicht zu deiner Party kommen.',
        issueType: 'grammar',
        correctionDe: 'Ich entschuldige mich dafür, dass ich nicht zu deiner Party kommen konnte.',
        explanation: 'Ergash gapda modal fe’l (konnte) eng oxirida joylashadi.',
      },
    ],
    originalTextDe:
      'Lieber Lukas, ich entschuldige mich, weil ich konnte nicht zu deiner Party kommen. Ich war krank und musste im Bett bleiben. Wollen wir am Wochenende zusammen Kaffee trinken? Viele Grüße, Sardor',
    correctedTextDe:
      'Lieber Lukas, es tut mir sehr leid, dass ich nicht zu deiner Party kommen konnte. Leider war ich krank und musste im Bett bleiben. Hättest du am Wochenende Lust, zusammen einen Kaffee zu trinken? Viele Grüße, Sardor',
    nextSteps: [
      '„dass“-Sätze va modal fe’llar tartibini mustahkamlash.',
      'Uzr so‘rash va taklif bildirish iboralarini yodlash (es tut mir leid, hättest du Lust).',
    ],
  },
};


// ---------- Dashboard, Billing, Profile, Leads & Admin Types ----------

export interface DashboardAttemptSummary {
  id: string;
  module: ExamModule;
  level: string;
  score_total: number;
  estimated_band: string;
  created_at: string;
  source_type?: 'attempt' | 'live_result' | 'daily_speaking';
  persona_id?: string | null;
}

export interface DashboardWeakSkill {
  topic: string;
  note: string;
  module?: string;
}

export interface DailySpeakingTodayStats {
  sessions_today: number;
  xp_today: number;
  last_persona_id: string | null;
}

export interface DashboardData {
  plan_code: string;
  plan_name: string;
  target_cefr_level: string;
  target_exam_date: string | null;
  streak_days: number;
  weekly_completed: number;
  weekly_target: number;
  sprechen_score: number | null;
  sprechen_band: string | null;
  schreiben_score: number | null;
  schreiben_band: string | null;
  recent_attempts: DashboardAttemptSummary[];
  weak_skills: DashboardWeakSkill[];
  daily_speaking_today?: DailySpeakingTodayStats;
}

export interface BillingPlan {
  id: string;
  code: string;
  name: string;
  tier?: string;
  price_uzs: number;
  billing_period?: string;
  billing_period_days?: number;
  subtitle?: string | null;
  badge?: string | null;
  regular_price_uzs?: number | null;
  speaking_minutes_limit?: number | null;
  writing_checks_limit?: number | null;
  daily_ai_limit?: number | null;
  features?: string[];
  is_active: boolean;
}

export interface CardBillingInfo {
  card_number: string;
  card_holder: string;
  bank_name?: string | null;
  instructions?: string | null;
  plans: BillingPlan[];
}

export interface PaymentReceipt {
  id: string;
  user_id?: string;
  user_name?: string | null;
  user_email?: string | null;
  user_telegram_id?: string | number | null;
  plan_id: string;
  plan_name?: string | null;
  plan_code?: string | null;
  amount_uzs: number;
  status: 'pending' | 'approved' | 'rejected';
  receipt_url?: string | null;
  note?: string | null;
  admin_note?: string | null;
  created_at: string;
  reviewed_at?: string | null;
}

export interface ProfileUpdatePayload {
  full_name?: string;
  target_cefr_level?: string;
  target_exam_date?: string | null;
  preferred_locale?: string;
}

export interface DeviceSession {
  id: string;
  device_name?: string | null;
  ip_address?: string | null;
  user_agent?: string | null;
  created_at: string;
  last_used_at?: string | null;
  is_current?: boolean;
}

export interface B2bDemoLeadPayload {
  full_name: string;
  organization: string;
  phone: string;
  student_count_band?: string;
  notes?: string;
}

export interface B2bDemoLead {
  id: string;
  full_name: string;
  organization: string;
  phone: string;
  student_count_band?: string | null;
  status: 'new' | 'contacted' | 'closed';
  created_at: string;
}

export interface AdminDailyMetric {
  date: string;
  revenue_uzs: number;
  active_users: number;
  attempts_count?: number;
}

export interface AdminTopPayer {
  user_id: string;
  full_name: string;
  email: string;
  payments_count: number;
  total_uzs: number;
  provider: string;
  services: string;
}

export interface AdminAnalytics {
  daily_revenue_uzs: number;
  yesterday_revenue_uzs: number;
  monthly_revenue_uzs: number;
  total_revenue_uzs: number;
  approved_payments_count: number;
  payments_today: number;
  payments_yesterday: number;
  total_users: number;
  new_users_today: number;
  new_users_yesterday: number;
  new_users_month: number;
  dau: number;
  dau_yesterday: number;
  active_users_7d: number;
  mau: number;
  premium_users: number;
  free_users: number;
  pending_receipts: number;
  total_attempts: number;
  attempts_today: number;
  attempts_yesterday: number;
  ai_cost_today_usd: number;
  ai_tokens_today: number;
  daily_series: AdminDailyMetric[];
  top_payers: AdminTopPayer[];
}

export interface AdminUserRecord {
  id: string;
  full_name?: string | null;
  email?: string | null;
  telegram_id?: string | number | null;
  roles: string[];
  plan_id?: string | null;
  plan_code: string;
  plan_name: string;
  target_cefr_level?: string | null;
  target_exam_date?: string | null;
  last_attempt_at?: string | null;
  last_attempt_score?: number | null;
  last_attempt_module?: string | null;
  created_at: string;
}

export interface AdminPlanPayload {
  code?: string;
  name: string;
  price_uzs: number;
  billing_period?: string;
  speaking_minutes_limit?: number | null;
  writing_checks_limit?: number | null;
  daily_ai_limit?: number | null;
  is_active?: boolean;
}

export interface AdminTestItem {
  id: string;
  module: ExamModule;
  level: CefrLevel;
  title: string;
  prompt_de: string;
  status: 'draft' | 'published';
  created_at?: string;
}

export interface AdminTestPayload {
  module: ExamModule;
  level: CefrLevel;
  title: string;
  prompt_de: string;
  status?: 'draft' | 'published';
}

export interface BroadcastResult {
  targeted: number;
  sent: number;
  failed: number;
}

export interface AdminAiControls {
  daily_budget_usd: number;
  free_daily_limit: number;
  free_ai_kill_switch: boolean;
  spent_today_usd?: number;
}

export interface ExamReminderResult {
  targeted: number;
  sent: number;
  failed: number;
}

// ---------- Learner Dashboard ----------

export async function fetchDashboard(): Promise<DashboardData> {
  const raw = await apiFetch<AnyObj>('/practice/dashboard', { method: 'GET' });
  const recentRaw = Array.isArray(raw.recent_attempts) ? raw.recent_attempts : [];
  const weakRaw = Array.isArray(raw.weak_skills) ? raw.weak_skills : [];
  const dailyTodayRaw =
    raw.daily_speaking_today && typeof raw.daily_speaking_today === 'object'
      ? (raw.daily_speaking_today as AnyObj)
      : null;

  return {
    plan_code: String(raw.plan_code ?? 'freemium'),
    plan_name: String(raw.plan_name ?? 'Bepul'),
    target_cefr_level: String(raw.target_cefr_level ?? 'B1'),
    target_exam_date: typeof raw.target_exam_date === 'string' ? raw.target_exam_date : null,
    streak_days: Number(raw.streak_days ?? 0),
    weekly_completed: Number(raw.weekly_completed ?? 0),
    weekly_target: Number(raw.weekly_target ?? 6),
    sprechen_score: raw.sprechen_score != null ? Number(raw.sprechen_score) : null,
    sprechen_band: typeof raw.sprechen_band === 'string' ? raw.sprechen_band : null,
    schreiben_score: raw.schreiben_score != null ? Number(raw.schreiben_score) : null,
    schreiben_band: typeof raw.schreiben_band === 'string' ? raw.schreiben_band : null,
    daily_speaking_today: dailyTodayRaw
      ? {
          sessions_today: Number(dailyTodayRaw.sessions_today ?? 0),
          xp_today: Number(dailyTodayRaw.xp_today ?? 0),
          last_persona_id:
            typeof dailyTodayRaw.last_persona_id === 'string' ? dailyTodayRaw.last_persona_id : null,
        }
      : { sessions_today: 0, xp_today: 0, last_persona_id: null },
    recent_attempts: recentRaw.map((item) => {
      const a = (item ?? {}) as AnyObj;
      const modRaw = String(a.module ?? a.module_code ?? 'sprechen').toLowerCase();
      const mod: ExamModule =
        modRaw === 'schreiben' || modRaw === 'lesen' || modRaw === 'horen' ? modRaw : 'sprechen';
      const srcType =
        a.source_type === 'daily_speaking' || a.source_type === 'live_result' || a.source_type === 'attempt'
          ? a.source_type
          : undefined;
      return {
        id: String(a.id ?? ''),
        module: mod,
        level: String(a.level ?? a.target_level ?? 'B1'),
        score_total: Number(a.score_total ?? a.score ?? 0),
        estimated_band: String(a.estimated_band ?? a.cefr_band ?? 'B1'),
        created_at: String(a.created_at ?? new Date().toISOString()),
        source_type: srcType,
        persona_id: typeof a.persona_id === 'string' ? a.persona_id : null,
      };
    }),
    weak_skills: weakRaw.map((item) => {
      if (typeof item === 'string') {
        return { topic: item, note: '' };
      }
      const w = (item ?? {}) as AnyObj;
      return {
        topic: String(w.topic ?? w.skill_key ?? w.skill ?? w.name ?? ''),
        note: String(w.note ?? w.description ?? ''),
        module: typeof w.module === 'string' ? w.module : undefined,
      };
    }),
  };
}

// ---------- Card-to-Card Billing & Payment Receipts ----------

function normalizeBillingPlan(raw: unknown): BillingPlan {
  const obj = ((raw && typeof raw === 'object' ? raw : {}) as AnyObj);
  const featJson = ((obj.features_json && typeof obj.features_json === 'object'
    ? obj.features_json
    : {}) as AnyObj);

  const priceUzs =
    obj.price_uzs != null
      ? Number(obj.price_uzs)
      : obj.price_tiyin != null
        ? Math.round(Number(obj.price_tiyin) / 100)
        : 0;

  const periodDays = Number(obj.billing_period_days ?? 30);
  const periodLabel =
    typeof obj.billing_period === 'string'
      ? obj.billing_period
      : periodDays >= 85 && periodDays <= 95
        ? 'quarterly'
        : periodDays >= 360
          ? 'yearly'
          : 'monthly';

  const featuresList = Array.isArray(obj.features)
    ? obj.features.map(String)
    : Array.isArray(featJson.features)
      ? featJson.features.map(String)
      : undefined;

  const dailyLimitRaw = obj.daily_ai_limit ?? featJson.daily_tasks;
  const speakingRaw = obj.speaking_minutes_limit ?? featJson.ai_speaking_monthly;
  const writingRaw = obj.writing_checks_limit ?? featJson.ai_writing_monthly;

  return {
    id: String(obj.id ?? obj.code ?? ''),
    code: String(obj.code ?? obj.id ?? ''),
    name: String(obj.name ?? ''),
    tier: typeof obj.tier === 'string' ? obj.tier : undefined,
    price_uzs: priceUzs,
    billing_period: periodLabel,
    billing_period_days: periodDays,
    subtitle: typeof featJson.subtitle === 'string' ? featJson.subtitle : null,
    badge: typeof featJson.badge === 'string' ? featJson.badge : null,
    regular_price_uzs:
      featJson.regular_price_uzs != null ? Number(featJson.regular_price_uzs) : null,
    speaking_minutes_limit:
      speakingRaw != null && speakingRaw !== 'unlimited' && Number.isFinite(Number(speakingRaw))
        ? Number(speakingRaw)
        : null,
    writing_checks_limit:
      writingRaw != null && writingRaw !== 'unlimited' && Number.isFinite(Number(writingRaw))
        ? Number(writingRaw)
        : null,
    daily_ai_limit:
      dailyLimitRaw != null && dailyLimitRaw !== 'unlimited' && Number.isFinite(Number(dailyLimitRaw))
        ? Number(dailyLimitRaw)
        : null,
    features: featuresList,
    is_active: obj.is_active !== false,
  };
}

function sortPlansForDisplay(plans: BillingPlan[]): BillingPlan[] {
  const rank = (p: BillingPlan): number => {
    const c = p.code.toLowerCase();
    if (c === 'freemium' || c === 'free' || p.price_uzs === 0) return 0;
    if (c === 'standart' || c === 'standard') return 1;
    if (c.includes('premium') || (p.billing_period_days ?? 30) >= 85) return 2;
    return 3;
  };
  return [...plans].sort((a, b) => rank(a) - rank(b) || a.price_uzs - b.price_uzs);
}

export async function fetchPublicPlans(): Promise<BillingPlan[]> {
  const raw = await apiFetch<unknown>('/billing/plans', { method: 'GET' });
  const list = Array.isArray(raw) ? raw.map(normalizeBillingPlan) : [];
  return sortPlansForDisplay(list.filter((p) => p.is_active));
}

export async function fetchCardBillingInfo(): Promise<CardBillingInfo> {
  const raw = await apiFetch<AnyObj>('/billing/card-info', { method: 'GET' });
  const plansRaw = Array.isArray(raw.plans) ? raw.plans : [];
  return {
    card_number: String(raw.card_number ?? ''),
    card_holder: String(raw.card_holder ?? ''),
    bank_name: typeof raw.bank_name === 'string' ? raw.bank_name : null,
    instructions: typeof raw.instructions === 'string' ? raw.instructions : null,
    plans: sortPlansForDisplay(plansRaw.map(normalizeBillingPlan)),
  };
}

export async function uploadPaymentReceipt(
  planId: string,
  file: File,
  note?: string
): Promise<PaymentReceipt> {
  const form = new FormData();
  form.append('plan_id', planId);
  form.append('file', file);
  if (note && note.trim()) {
    form.append('note', note.trim());
  }
  return apiFetch<PaymentReceipt>('/billing/receipts', {
    method: 'POST',
    body: form,
  });
}

export async function fetchMyReceipts(): Promise<PaymentReceipt[]> {
  const raw = await apiFetch<unknown>('/billing/receipts/my', { method: 'GET' });
  return Array.isArray(raw) ? (raw as PaymentReceipt[]) : [];
}

// ---------- Profile, Sessions & Privacy (TZ 9.2) ----------

export async function updateMyProfile(payload: ProfileUpdatePayload): Promise<AuthUser> {
  return apiFetch<AuthUser>('/auth/me', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function fetchMySessions(): Promise<DeviceSession[]> {
  const raw = await apiFetch<unknown>('/auth/sessions', { method: 'GET' });
  return Array.isArray(raw) ? (raw as DeviceSession[]) : [];
}

export async function revokeSession(id: string): Promise<void> {
  await apiFetch<void>(`/auth/sessions/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function deleteMyAudio(): Promise<{ deleted?: number; status?: string } | void> {
  return apiFetch<{ deleted?: number; status?: string } | void>('/auth/me/audio', {
    method: 'DELETE',
  });
}

export async function deleteMyAccount(): Promise<void> {
  await apiFetch<void>('/auth/me', {
    method: 'DELETE',
  });
}

// ---------- B2B Demo Lead ----------

export async function submitB2bDemoLead(payload: B2bDemoLeadPayload): Promise<B2bDemoLead> {
  return apiFetch<B2bDemoLead>('/leads/b2b-demo', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ---------- Admin Panel APIs ----------

export async function fetchAdminAnalytics(): Promise<AdminAnalytics> {
  const raw = await apiFetch<AnyObj>('/admin/analytics', { method: 'GET' });
  const s = ((raw.summary && typeof raw.summary === 'object' ? raw.summary : raw) ?? {}) as AnyObj;
  const seriesRaw = Array.isArray(raw.daily_series) ? raw.daily_series : [];
  const payersRaw = Array.isArray(raw.top_payers) ? raw.top_payers : [];
  return {
    daily_revenue_uzs: Number(s.daily_revenue_uzs ?? 0),
    yesterday_revenue_uzs: Number(s.yesterday_revenue_uzs ?? 0),
    monthly_revenue_uzs: Number(s.monthly_revenue_uzs ?? 0),
    total_revenue_uzs: Number(s.total_revenue_uzs ?? 0),
    approved_payments_count: Number(s.approved_payments_count ?? 0),
    payments_today: Number(s.payments_today ?? 0),
    payments_yesterday: Number(s.payments_yesterday ?? 0),
    total_users: Number(s.total_users ?? 0),
    new_users_today: Number(s.new_users_today ?? 0),
    new_users_yesterday: Number(s.new_users_yesterday ?? 0),
    new_users_month: Number(s.new_users_month ?? 0),
    dau: Number(s.dau ?? 0),
    dau_yesterday: Number(s.dau_yesterday ?? 0),
    active_users_7d: Number(s.active_users_7d ?? 0),
    mau: Number(s.mau ?? 0),
    premium_users: Number(s.premium_users ?? 0),
    free_users: Number(s.free_users ?? 0),
    pending_receipts: Number(s.pending_receipts ?? 0),
    total_attempts: Number(s.total_attempts ?? 0),
    attempts_today: Number(s.attempts_today ?? 0),
    attempts_yesterday: Number(s.attempts_yesterday ?? 0),
    ai_cost_today_usd: Number(s.ai_cost_today_usd ?? 0),
    ai_tokens_today: Number(s.ai_tokens_today ?? 0),
    daily_series: seriesRaw.map((item) => {
      const d = (item ?? {}) as AnyObj;
      return {
        date: String(d.date ?? ''),
        revenue_uzs: Number(d.revenue_uzs ?? 0),
        active_users: Number(d.active_users ?? d.users ?? d.dau ?? 0),
        attempts_count:
          d.attempts_count != null
            ? Number(d.attempts_count)
            : d.attempts != null
              ? Number(d.attempts)
              : undefined,
      };
    }),
    top_payers: payersRaw.map((item) => {
      const p = (item ?? {}) as AnyObj;
      return {
        user_id: String(p.user_id ?? ''),
        full_name: String(p.full_name ?? 'Foydalanuvchi'),
        email: String(p.email ?? '—'),
        payments_count: Number(p.payments_count ?? 0),
        total_uzs: Number(p.total_uzs ?? 0),
        provider: String(p.provider ?? 'card_manual'),
        services: String(p.services ?? 'Premium tarif'),
      };
    }),
  };
}

export async function fetchAdminUsers(q?: string): Promise<AdminUserRecord[]> {
  const qs = q && q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
  const raw = await apiFetch<unknown>(`/admin/users${qs}`, { method: 'GET' });
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as AnyObj).items)
      ? ((raw as AnyObj).items as AnyObj[])
      : [];
  return list.map((item) => {
    const u = (item ?? {}) as AnyObj;
    const sub = (u.subscription && typeof u.subscription === 'object' ? u.subscription : null) as AnyObj | null;
    const att = (u.last_attempt && typeof u.last_attempt === 'object' ? u.last_attempt : null) as AnyObj | null;
    return {
      id: String(u.id ?? ''),
      full_name: typeof u.full_name === 'string' ? u.full_name : null,
      email: typeof u.email === 'string' ? u.email : null,
      telegram_id: u.telegram_id != null ? String(u.telegram_id) : null,
      roles: Array.isArray(u.roles) ? (u.roles as string[]) : [],
      plan_id: sub?.plan_id ? String(sub.plan_id) : typeof u.plan_id === 'string' ? u.plan_id : null,
      plan_code: String(sub?.code ?? u.plan_code ?? 'free'),
      plan_name: String(sub?.name ?? u.plan_name ?? 'Bepul'),
      target_cefr_level: typeof u.target_cefr_level === 'string' ? u.target_cefr_level : null,
      target_exam_date: typeof u.target_exam_date === 'string' ? u.target_exam_date : null,
      last_attempt_at: att?.created_at ? String(att.created_at) : typeof u.last_attempt_at === 'string' ? u.last_attempt_at : null,
      last_attempt_score: att?.score_total != null ? Number(att.score_total) : u.last_attempt_score != null ? Number(u.last_attempt_score) : null,
      last_attempt_module: att?.module ? String(att.module) : typeof u.last_attempt_module === 'string' ? u.last_attempt_module : null,
      created_at: String(u.created_at ?? ''),
    };
  });
}

export async function updateAdminUserPlan(
  userId: string,
  planId: string
): Promise<AdminUserRecord> {
  return apiFetch<AdminUserRecord>(`/admin/users/${encodeURIComponent(userId)}/plan`, {
    method: 'PATCH',
    body: JSON.stringify({ plan_id: planId }),
  });
}

export async function fetchAdminReceipts(status?: string): Promise<PaymentReceipt[]> {
  const qs = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
  const raw = await apiFetch<unknown>(`/admin/receipts${qs}`, { method: 'GET' });
  return Array.isArray(raw) ? (raw as PaymentReceipt[]) : [];
}

export async function approveAdminReceipt(id: string, note?: string): Promise<PaymentReceipt> {
  return apiFetch<PaymentReceipt>(`/admin/receipts/${encodeURIComponent(id)}/approve`, {
    method: 'POST',
    body: JSON.stringify(note ? { admin_note: note } : {}),
  });
}

export async function rejectAdminReceipt(id: string, note?: string): Promise<PaymentReceipt> {
  return apiFetch<PaymentReceipt>(`/admin/receipts/${encodeURIComponent(id)}/reject`, {
    method: 'POST',
    body: JSON.stringify(note ? { admin_note: note } : {}),
  });
}

export async function fetchAdminPlans(): Promise<BillingPlan[]> {
  const raw = await apiFetch<unknown>('/admin/plans', { method: 'GET' });
  const list = Array.isArray(raw) ? raw.map(normalizeBillingPlan) : [];
  return sortPlansForDisplay(list);
}

export async function createAdminPlan(payload: AdminPlanPayload): Promise<BillingPlan> {
  const body: AnyObj = {
    code: payload.code || payload.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    name: payload.name,
    tier: payload.price_uzs <= 0 ? 'freemium' : 'premium',
    price_tiyin: Math.max(0, Math.round(payload.price_uzs * 100)),
    billing_period_days:
      payload.billing_period === 'quarterly'
        ? 90
        : payload.billing_period === 'yearly'
          ? 365
          : 30,
    features_json: {
      ...(payload.daily_ai_limit != null ? { daily_tasks: payload.daily_ai_limit } : {}),
      ...(payload.speaking_minutes_limit != null
        ? { ai_speaking_monthly: payload.speaking_minutes_limit }
        : {}),
      ...(payload.writing_checks_limit != null
        ? { ai_writing_monthly: payload.writing_checks_limit }
        : {}),
    },
  };
  const raw = await apiFetch<unknown>('/admin/plans', {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return normalizeBillingPlan(raw);
}

export async function updateAdminPlan(
  id: string,
  payload: Partial<AdminPlanPayload>
): Promise<BillingPlan> {
  const body: AnyObj = {};
  if (payload.name !== undefined) body.name = payload.name;
  if (payload.price_uzs !== undefined) {
    body.price_tiyin = Math.max(0, Math.round(payload.price_uzs * 100));
  }
  if (payload.is_active !== undefined) body.is_active = payload.is_active;
  if (payload.billing_period !== undefined) {
    body.billing_period_days =
      payload.billing_period === 'quarterly'
        ? 90
        : payload.billing_period === 'yearly'
          ? 365
          : 30;
  }
  const featUpdates: AnyObj = {};
  if (payload.daily_ai_limit !== undefined) {
    featUpdates.daily_tasks = payload.daily_ai_limit ?? 'unlimited';
  }
  if (payload.speaking_minutes_limit !== undefined) {
    featUpdates.ai_speaking_monthly = payload.speaking_minutes_limit ?? 20;
  }
  if (payload.writing_checks_limit !== undefined) {
    featUpdates.ai_writing_monthly = payload.writing_checks_limit ?? 30;
  }
  if (Object.keys(featUpdates).length > 0) {
    body.features_json = featUpdates;
  }
  const raw = await apiFetch<unknown>(`/admin/plans/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
  return normalizeBillingPlan(raw);
}

export async function fetchAdminTests(): Promise<AdminTestItem[]> {
  const raw = await apiFetch<unknown>('/admin/tests', { method: 'GET' });
  return Array.isArray(raw) ? (raw as AdminTestItem[]) : [];
}

export async function createAdminTest(payload: AdminTestPayload): Promise<AdminTestItem> {
  return apiFetch<AdminTestItem>('/admin/tests', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateAdminTest(
  id: string,
  payload: Partial<AdminTestPayload>
): Promise<AdminTestItem> {
  return apiFetch<AdminTestItem>(`/admin/tests/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function fetchAdminLeads(): Promise<B2bDemoLead[]> {
  const raw = await apiFetch<unknown>('/admin/leads', { method: 'GET' });
  return Array.isArray(raw) ? (raw as B2bDemoLead[]) : [];
}

export async function updateAdminLead(
  id: string,
  status: 'new' | 'contacted' | 'closed'
): Promise<B2bDemoLead> {
  return apiFetch<B2bDemoLead>(`/admin/leads/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export async function sendAdminBroadcast(
  segment: string,
  message: string
): Promise<BroadcastResult> {
  return apiFetch<BroadcastResult>('/admin/broadcast', {
    method: 'POST',
    body: JSON.stringify({ segment, message }),
  });
}

export async function fetchAdminAiControls(): Promise<AdminAiControls> {
  const raw = await apiFetch<AnyObj>('/admin/ai-controls', { method: 'GET' });
  return {
    daily_budget_usd: Number(raw.daily_budget_usd ?? 25),
    free_daily_limit: Number(raw.free_daily_limit ?? 3),
    free_ai_kill_switch: Boolean(raw.free_ai_kill_switch ?? false),
    spent_today_usd: raw.spent_today_usd != null ? Number(raw.spent_today_usd) : undefined,
  };
}

export async function updateAdminAiControls(
  payload: Partial<AdminAiControls>
): Promise<AdminAiControls> {
  return apiFetch<AdminAiControls>('/admin/ai-controls', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function triggerExamCountdownReminders(): Promise<ExamReminderResult> {
  return apiFetch<ExamReminderResult>('/admin/reminders/send-exam-countdown', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export interface AdminAuditLog {
  id: string;
  actor_user_id: string;
  action: string;
  target_type: string;
  target_id: string;
  details_json: Record<string, unknown>;
  created_at: string;
}

export async function fetchAdminAuditLogs(): Promise<AdminAuditLog[]> {
  const raw = await apiFetch<unknown>('/admin/audit-logs', { method: 'GET' });
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => {
    const obj = (item ?? {}) as AnyObj;
    const details =
      obj.details_json && typeof obj.details_json === 'object'
        ? (obj.details_json as Record<string, unknown>)
        : obj.details && typeof obj.details === 'object'
          ? (obj.details as Record<string, unknown>)
          : {};
    return {
      id: String(obj.id ?? ''),
      actor_user_id: String(obj.actor_user_id ?? ''),
      action: String(obj.action ?? ''),
      target_type: String(obj.target_type ?? ''),
      target_id: String(obj.target_id ?? ''),
      details_json: details,
      created_at: String(obj.created_at ?? ''),
    };
  });
}

// ---------- Adaptive 5-Skill Placement Diagnostic (ADR-001) ----------

export type PlacementGoal = 'A2' | 'B1' | 'B2' | 'unknown';
export type PlacementSectionCode = 'lesen' | 'sprachbausteine' | 'hoeren' | 'schreiben' | 'sprechen';

export interface PlacementQuestionOption {
  value: string;
  label: string;
}

export interface PlacementQuestionItem {
  id: string;
  type: 'matching_choice' | 'true_false' | 'multiple_choice';
  points: number;
  text_de?: string;
  prompt_de?: string;
  gap_number?: number;
  options?: PlacementQuestionOption[];
  skill_tags?: string[];
}

export interface PlacementLesenSection {
  section_code: 'lesen';
  title_de: string;
  time_limit_seconds: number;
  part1: {
    part_label: string;
    instructions_de: string;
    headings: Array<{ key: string; text: string }>;
    items: PlacementQuestionItem[];
  };
  part2: {
    part_label: string;
    instructions_de: string;
    title_de: string;
    passage_de: string;
    items: PlacementQuestionItem[];
  };
}

export interface PlacementSprachbausteineSection {
  section_code: 'sprachbausteine';
  title_de: string;
  time_limit_seconds: number;
  instructions_de: string;
  passage_de: string;
  items: PlacementQuestionItem[];
}

export interface PlacementHoerenTrack {
  track_id: string;
  part_label: string;
  title_de: string;
  max_replays: number;
  prep_seconds: number;
  questions: PlacementQuestionItem[];
}

export interface PlacementHoerenSection {
  section_code: 'hoeren';
  title_de: string;
  time_limit_seconds: number;
  tracks: PlacementHoerenTrack[];
}

export interface PlacementSchreibenSection {
  section_code: 'schreiben';
  title_de: string;
  time_limit_seconds: number;
  min_words: number;
  max_words: number;
  prompt_de: string;
  leitpunkte: string[];
}

export interface PlacementSprechenSection {
  section_code: 'sprechen';
  title_de: string;
  part_a: {
    label: string;
    prompt_de: string;
    guiding_points: string[];
  };
  part_b: {
    label: string;
    prompt_de: string;
    starter_examiner_de: string;
  };
}

export interface PlacementSectionScore {
  section_code: PlacementSectionCode;
  score_percent: number;
  earned_points: number;
  max_points: number;
  cefr_band: string;
  insufficient_evidence: boolean;
  input_mode?: string | null;
  time_spent_ms: number;
}

export interface PlacementDualGate {
  written_gate_pct: number;
  written_points_225: number;
  written_pass_threshold_225: number;
  written_passed: boolean;
  oral_gate_pct: number;
  oral_points_75: number;
  oral_pass_threshold_75: number;
  oral_passed: boolean;
  total_points_300: number;
  overall_pct: number;
  dual_gate_passed: boolean;
  gate_mismatch: boolean;
}

export interface PlacementItemReview {
  section_code: string;
  item_id: string;
  is_correct: boolean;
  prompt_de: string;
  submitted: unknown;
  correct_answer: unknown;
  explanation_uz: string;
  explanation_ru: string;
  explanation_de: string;
  skill_tags: string[];
}

export interface PlacementProductiveReview {
  word_count?: number;
  input_mode?: string;
  insufficient_evidence?: boolean;
  original_text_de?: string;
  corrected_text_de?: string;
  feedback_uz?: string;
  feedback_de?: string;
  criteria?: Array<{ nameDe?: string; score?: number; maxScore?: number; comment?: string }>;
  evidence?: Array<{ quoteDe?: string; correctionDe?: string; explanation?: string }>;
}

export interface PlacementDiagnosticResult {
  estimated_cefr: string;
  adaptive_tier: string;
  confidence_margin: number;
  overall_percent: number;
  dual_gate: PlacementDualGate;
  sections: PlacementSectionScore[];
  weak_skills: string[];
  item_reviews: PlacementItemReview[];
  productive_reviews: {
    schreiben?: PlacementProductiveReview;
    sprechen?: PlacementProductiveReview;
  };
  disclaimer_uz: string;
  disclaimer_de: string;
}

export interface PlacementSessionState {
  session_id: string;
  variant_code: string;
  self_reported_goal: string;
  stage1_cefr: string;
  adaptive_tier: 'A2' | 'B1' | 'B2' | null;
  current_section: PlacementSectionCode | 'result';
  status: string;
  started_at: string;
  completed_at: string | null;
  replays_used: Record<string, number>;
  scores: Record<string, PlacementSectionScore>;
  stage1: {
    lesen: PlacementLesenSection;
    sprachbausteine: PlacementSprachbausteineSection;
  };
  stage2: {
    hoeren: PlacementHoerenSection;
    schreiben: PlacementSchreibenSection;
    sprechen: PlacementSprechenSection;
  } | null;
  result: PlacementDiagnosticResult | null;
  disclaimer_uz: string;
}

export interface PlacementHistoryItem {
  session_id: string;
  variant_code: string;
  adaptive_tier: string | null;
  estimated_cefr: string | null;
  overall_percent: number;
  dual_gate_passed: boolean;
  completed_at: string | null;
  weak_skills: string[];
}

export async function createPlacementSession(
  goal: PlacementGoal = 'unknown',
  forceNew = false
): Promise<PlacementSessionState> {
  const idem =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `pl-${crypto.randomUUID()}`
      : `pl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return apiFetch<PlacementSessionState>('/practice/placement/sessions', {
    method: 'POST',
    headers: { 'Idempotency-Key': idem },
    body: JSON.stringify({ self_reported_goal: goal, force_new: forceNew }),
  });
}

export async function fetchLatestPlacementSession(): Promise<PlacementSessionState> {
  return apiFetch<PlacementSessionState>('/practice/placement/sessions/latest', { method: 'GET' });
}

export async function fetchPlacementSession(sessionId: string): Promise<PlacementSessionState> {
  return apiFetch<PlacementSessionState>(`/practice/placement/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'GET',
  });
}

export interface SubmitPlacementSectionPayload {
  answers?: Record<string, unknown>;
  text_content?: string;
  part_a_transcript?: string;
  dialogue_turns?: Array<{ speaker: 'examiner' | 'learner'; text: string; timestamp_sec?: number }>;
  input_mode?: 'voice' | 'text_fallback';
  audio_duration_sec?: number;
  time_spent_ms?: number;
  tab_switches?: number;
  locale?: string;
}

export async function submitPlacementSection(
  sessionId: string,
  sectionCode: PlacementSectionCode,
  payload: SubmitPlacementSectionPayload
): Promise<PlacementSessionState> {
  return apiFetch<PlacementSessionState>(
    `/practice/placement/sessions/${encodeURIComponent(sessionId)}/sections/${encodeURIComponent(sectionCode)}`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

export async function recordPlacementAudioPlay(
  sessionId: string,
  trackId: string
): Promise<{ track_id: string; replays_used: number; max_replays: number; replays_remaining: number }> {
  return apiFetch(`/practice/placement/sessions/${encodeURIComponent(sessionId)}/audio-play`, {
    method: 'POST',
    body: JSON.stringify({ track_id: trackId }),
  });
}

export async function fetchPlacementTrackAudioBlobUrl(sessionId: string, trackId: string): Promise<string> {
  const token = getStoredAccessToken();
  const res = await fetch(
    `${API_BASE}/practice/placement/sessions/${encodeURIComponent(sessionId)}/tracks/${encodeURIComponent(trackId)}/audio`,
    {
      method: 'GET',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }
  );
  if (!res.ok) {
    throw new ApiError(res.status, `Audio yuklanmadi (${res.status})`);
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export async function replyPlacementSprechen(
  sessionId: string,
  payload: { history: Array<{ role: string; text: string }>; user_text: string; locale: string }
): Promise<{ examiner_reply: string; turn_index: number; is_final_turn: boolean }> {
  return apiFetch(`/practice/placement/sessions/${encodeURIComponent(sessionId)}/sprechen-reply`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchPlacementHistory(): Promise<PlacementHistoryItem[]> {
  const raw = await apiFetch<unknown>('/practice/placement/history', { method: 'GET' });
  return Array.isArray(raw) ? (raw as PlacementHistoryItem[]) : [];
}

// ---------- Daily Sprechen ("Gaplashish") API (ADR-002) ----------

export interface DailyRedemittelItem {
  de: string;
  translation: string;
}

export interface DailyVocabBoosterItem {
  word: string;
  translation: string;
}

export interface DailyPersonaMission {
  id: string;
  title: string;
  scenario: string;
  goals: string[];
}

export interface DailyPersona {
  id: string;
  name: string;
  avatar_key: string;
  cefr_badge: string;
  target_cefr: string;
  tts_rate: number;
  role: string;
  tagline: string;
  theme_color: string;
  tint_color: string;
  mood_kicker: string;
  feature_badge: string;
  default_voice: 'male' | 'female' | string;
  default_emotion: string;
  missions: DailyPersonaMission[];
}

export interface DailyPersonasOverview {
  personas: DailyPersona[];
  sessions_today: number;
  xp_today: number;
  free_daily_limit: number;
  is_premium: boolean;
}

export interface DailyMicroFeedback {
  is_natural: boolean;
  original_de: string;
  corrected_de: string;
  b2_upgrade_de?: string | null;
  explanation: string;
  issue_tag?: string | null;
}

export interface DailyTurnItem {
  turn_index: number;
  learner_text_de: string;
  persona_reaction_local: string;
  persona_reply_de: string;
  persona_reply_translation: string;
  emotion: string;
  used_vocab_words: string[];
  micro_feedback: DailyMicroFeedback;
  xp_delta: number;
}

export interface DailySavedPhrase {
  original_de: string;
  natural_de: string;
  note: string;
}

export interface DailySessionSummary {
  xp_total: number;
  turns_completed: number;
  goals_completed_count: number;
  goals_total: number;
  accuracy_estimate_pct: number;
  estimated_band: string;
  streak_days: number;
  saved_phrases: DailySavedPhrase[];
  coach_summary: string;
  disclaimer_uz: string;
}

export interface DailySessionState {
  session_id: string;
  persona: DailyPersona;
  mission: DailyPersonaMission;
  dialogue_mode: 'mission' | 'free_chat' | 'grammar_topic' | 'exam_prep' | string;
  learner_level: string;
  target_reply_level: string;
  voice_gender: 'male' | 'female' | string;
  status: string;
  turn_count: number;
  max_turns: number;
  completed_goals: number[];
  used_vocab_words: string[];
  xp_earned: number;
  opening_intro_local: string;
  opening_de: string;
  opening_de_translation: string;
  opening_hint: string;
  turns: DailyTurnItem[];
  recommended_vocab: DailyVocabBoosterItem[];
  fluency_helpers: DailyRedemittelItem[];
  rescue_redemittel: DailyRedemittelItem[];
  summary?: DailySessionSummary | null;
  disclaimer_uz: string;
}

export async function fetchDailyPersonas(locale = 'uz'): Promise<DailyPersonasOverview> {
  return apiFetch<DailyPersonasOverview>(
    `/practice/daily-speaking/personas?locale=${encodeURIComponent(locale)}`,
    { method: 'GET' }
  );
}

export async function createDailySpeakingSession(payload: {
  persona_id: string;
  mission_id?: string;
  dialogue_mode?: 'mission' | 'free_chat' | 'grammar_topic' | 'exam_prep';
  learner_level?: 'A1' | 'A2' | 'B1' | 'B2' | 'C1';
  voice_gender?: 'male' | 'female';
  force_new?: boolean;
  locale?: string;
}): Promise<DailySessionState> {
  const idem =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `ds-${crypto.randomUUID()}`
      : `ds-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return apiFetch<DailySessionState>('/practice/daily-speaking/sessions', {
    method: 'POST',
    headers: { 'Idempotency-Key': idem },
    body: JSON.stringify(payload),
  });
}

export async function fetchDailySpeakingSession(
  sessionId: string,
  locale = 'uz'
): Promise<DailySessionState> {
  return apiFetch<DailySessionState>(
    `/practice/daily-speaking/sessions/${encodeURIComponent(sessionId)}?locale=${encodeURIComponent(locale)}`,
    { method: 'GET' }
  );
}

export async function submitDailySpeakingTurn(
  sessionId: string,
  payload: { learner_text: string; duration_sec?: number; locale?: string }
): Promise<DailySessionState> {
  return apiFetch<DailySessionState>(
    `/practice/daily-speaking/sessions/${encodeURIComponent(sessionId)}/turn`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

export async function completeDailySpeakingSession(
  sessionId: string,
  payload: { duration_sec?: number; locale?: string }
): Promise<DailySessionState> {
  return apiFetch<DailySessionState>(
    `/practice/daily-speaking/sessions/${encodeURIComponent(sessionId)}/complete`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}
