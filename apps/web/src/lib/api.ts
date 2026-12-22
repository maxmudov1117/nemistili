import type { ExaminerState, SessionMode, TranscriptLine } from './voiceClient';

export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1';
export type ExamModule = 'sprechen' | 'schreiben' | 'lesen' | 'horen';

export const ACCESS_TOKEN_KEY = 'sprachwerk_access_token';
export const REFRESH_TOKEN_KEY = 'sprachwerk_refresh_token';
export const USER_CACHE_KEY = 'sprachwerk_user_cache';

export const API_BASE: string =
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  (process.env.NEXT_PUBLIC_API_URL
    ? `${process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, '')}/v1`
    : 'http://localhost:8000/v1');

/**
 * Returns same-origin '/v1' on any non-localhost domain (e.g. Cloudflare Tunnel HTTPS or production domain),
 * eliminating mixed-content, CORS, and rebuild-per-URL issues. Keeps localhost:8000/v1 in local dev.
 */
export function resolveApiBase(): string {
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      return '/v1';
    }
  }
  return API_BASE;
}

export interface AuthUser {
  id: string;
  full_name?: string | null;
  email?: string | null;
  phone?: string | null;
  telegram_id?: string | number | null;
  telegram_username?: string | null;
  roles?: string[];
  preferred_locale?: string | null;
  target_cefr_level?: string | null;
  target_exam_date?: string | null;
  practice_days_per_week?: number | null;
  daily_practice_minutes?: number | null;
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
  learner_text: string;
  /** Turns before `learner_text`, oldest first. The opening examiner turn introduces the topic. */
  history: Array<{ speaker: 'examiner' | 'learner'; text: string }>;
  locale: string;
}

export interface SprechenReplyResponse {
  examiner_reply: string;
  next_state?: ExaminerState;
  feedback_hint?: string;
}

export interface SprechenEvaluatePayload {
  level: CefrLevel;
  locale: string;
  transcript: Array<{
    speaker: 'examiner' | 'learner';
    text: string;
    timestamp_sec: number;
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

/** Fired when the server asks for the admin panel password again (ADR-004). */
export const ADMIN_LOCKED_EVENT = 'doycha:admin-locked';

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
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

export function getStoredRefreshToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(REFRESH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getCachedUser(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(USER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthUser;
    return parsed && typeof parsed === 'object' && parsed.id ? parsed : null;
  } catch {
    return null;
  }
}

export function setCachedUser(user: AuthUser | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (user) {
      window.localStorage.setItem(USER_CACHE_KEY, JSON.stringify(user));
    } else {
      window.localStorage.removeItem(USER_CACHE_KEY);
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
    window.localStorage.removeItem(USER_CACHE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function isJwtExpiredOrExpiringSoon(token: string, skewSec = 45): boolean {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded)) as { exp?: number };
    if (typeof payload.exp !== 'number') return false;
    return payload.exp * 1000 <= Date.now() + skewSec * 1000;
  } catch {
    return false;
  }
}

let refreshInFlight: Promise<string | null> | null = null;

/**
 * Single-flight rotating refresh token renewal.
 * Concurrent 401/expired callers share one request so rotated tokens never collide.
 */
export async function refreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;

  const refreshToken = getStoredRefreshToken();
  if (!refreshToken) return null;

  refreshInFlight = (async () => {
    const res = await fetch(`${resolveApiBase()}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });

    if (res.ok) {
      const data = (await res.json()) as {
        access_token: string;
        refresh_token?: string;
        user?: AuthUser;
      };
      if (!data?.access_token) return null;
      setStoredTokens(data.access_token, data.refresh_token);
      if (data.user) {
        setCachedUser(data.user);
      }
      return data.access_token;
    }

    if (res.status === 401 || res.status === 403) {
      clearStoredTokens();
      return null;
    }

    throw new ApiError(res.status, `Refresh failed: HTTP ${res.status}`);
  })();

  try {
    return await refreshInFlight;
  } finally {
    refreshInFlight = null;
  }
}

export async function ensureFreshAccessToken(): Promise<string | null> {
  const access = getStoredAccessToken();
  if (access && !isJwtExpiredOrExpiringSoon(access, 45)) {
    return access;
  }
  if (!getStoredRefreshToken()) {
    return access;
  }
  try {
    const fresh = await refreshAccessToken();
    return fresh ?? access;
  } catch {
    // Transient network/5xx error: keep existing token intact
    return access;
  }
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const isRefreshPath = path.startsWith('/auth/refresh');
  const isFormData = typeof FormData !== 'undefined' && init?.body instanceof FormData;
  const baseHeaders: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(init?.headers ? (init.headers as Record<string, string>) : {}),
  };

  const callerProvidedAuth = Boolean(baseHeaders.Authorization);
  if (!isRefreshPath && !callerProvidedAuth) {
    const token = await ensureFreshAccessToken();
    if (token) {
      baseHeaders.Authorization = `Bearer ${token}`;
    }
  }

  let res = await fetch(`${resolveApiBase()}${path}`, {
    ...init,
    headers: baseHeaders,
  });

  if (res.status === 401 && !isRefreshPath && !callerProvidedAuth && getStoredRefreshToken()) {
    let fresh: string | null = null;
    try {
      fresh = await refreshAccessToken();
    } catch {
      fresh = null;
    }
    if (fresh) {
      const retryHeaders: Record<string, string> = {
        ...baseHeaders,
        Authorization: `Bearer ${fresh}`,
      };
      res = await fetch(`${resolveApiBase()}${path}`, {
        ...init,
        headers: retryHeaders,
      });
    }
  }

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    let code: string | undefined;
    try {
      const errBody = await res.json();
      if (typeof errBody?.code === 'string') code = errBody.code;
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
    if (code === 'ADMIN_PASSWORD_REQUIRED' && typeof window !== 'undefined') {
      window.dispatchEvent(new Event(ADMIN_LOCKED_EVENT));
    }
    throw new ApiError(res.status, detail, code);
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

// ---------- Admin Panel Password (ADR-004) ----------

export interface AdminPasswordStatus {
  password_set: boolean;
  unlocked: boolean;
  locked_until?: string | null;
}

export async function fetchAdminPasswordStatus(): Promise<AdminPasswordStatus> {
  return apiFetch<AdminPasswordStatus>('/auth/admin-password', { method: 'GET' });
}

export async function setAdminPassword(
  newPassword: string,
  currentPassword?: string
): Promise<AdminPasswordStatus> {
  return apiFetch<AdminPasswordStatus>('/auth/admin-password', {
    method: 'POST',
    body: JSON.stringify({ new_password: newPassword, current_password: currentPassword }),
  });
}

export async function verifyAdminPassword(password: string): Promise<AdminPasswordStatus> {
  return apiFetch<AdminPasswordStatus>('/auth/admin-password/verify', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}

// ---------- Auth Endpoints ----------

export function getGoogleLoginUrl(
  birthYear?: number,
  consent?: { age_confirmed?: boolean; terms_and_ai_consent?: boolean }
): string {
  const apiBase = resolveApiBase();
  const originBase = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const url = new URL(`${apiBase}/auth/google/login`, originBase);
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

type SprechenPhase = 'teil_1' | 'teil_2' | 'teil_3' | 'closing';

const PHASE_BY_STATE: Record<ExaminerState, SprechenPhase> = {
  intro: 'teil_1',
  prep: 'teil_1',
  speak: 'teil_2',
  qa: 'teil_3',
  wrap_up: 'closing',
};

const STATE_BY_PHASE: Record<SprechenPhase, ExaminerState> = {
  teil_1: 'intro',
  teil_2: 'speak',
  teil_3: 'qa',
  closing: 'wrap_up',
};

const EXAMINER_STATE_ORDER: ExaminerState[] = ['intro', 'prep', 'speak', 'qa', 'wrap_up'];

/** The backend forwards only the last 12 turns to the examiner model. */
const SPRECHEN_HISTORY_LIMIT = 12;

/** Map the backend phase to a UI state; the exam never moves backwards. */
function nextExaminerState(phase: unknown, current: ExaminerState): ExaminerState | undefined {
  const next = STATE_BY_PHASE[String(phase) as SprechenPhase];
  if (!next) return undefined;
  return EXAMINER_STATE_ORDER.indexOf(next) >= EXAMINER_STATE_ORDER.indexOf(current) ? next : current;
}

export async function sendSprechenReply(payload: SprechenReplyPayload): Promise<SprechenReplyResponse> {
  // Keep the opening turn: it is the only place the topic is stated.
  const history =
    payload.history.length > SPRECHEN_HISTORY_LIMIT
      ? [payload.history[0], ...payload.history.slice(1 - SPRECHEN_HISTORY_LIMIT)]
      : payload.history;

  const raw = await apiFetch<AnyObj>('/practice/sprechen/reply', {
    method: 'POST',
    body: JSON.stringify({
      level: payload.level,
      mode: payload.mode,
      phase: PHASE_BY_STATE[payload.state],
      user_text: payload.learner_text,
      history: history.map((turn) => ({
        role: turn.speaker === 'learner' ? 'user' : 'examiner',
        text: turn.text,
      })),
      locale: payload.locale,
    }),
  });

  return {
    examiner_reply: String(raw.examiner_text_de ?? ''),
    next_state: nextExaminerState(raw.next_phase, payload.state),
    feedback_hint: typeof raw.hint === 'string' ? raw.hint : undefined,
  };
}

export async function evaluateSprechenSession(
  level: CefrLevel,
  transcript: TranscriptLine[],
  locale: string
): Promise<AttemptResult> {
  const payload: SprechenEvaluatePayload = {
    level,
    locale,
    transcript: transcript.map((line) => ({
      speaker: line.speaker,
      text: line.textDe,
      timestamp_sec: line.tStart,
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
  topic_code?: string | null;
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
  practice_days_per_week?: number;
  daily_practice_minutes?: number;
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
  telegram_username?: string | null;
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
  prompt_json?: Record<string, unknown>;
  status: 'draft' | 'published';
  created_at?: string;
  is_new?: boolean;
}

export interface AdminTestPayload {
  module: ExamModule | 'hoeren';
  level: CefrLevel;
  title: string;
  prompt_de: string;
  prompt_json?: Record<string, unknown>;
  status?: 'draft' | 'published';
}

export interface PublishedMockItem {
  id: string;
  slug: string;
  module_code: 'lesen' | 'hoeren' | 'schreiben' | 'sprechen';
  cefr_code: CefrLevel;
  title: string;
  prompt_json: Record<string, unknown>;
  created_at: string;
  is_new: boolean;
}

export interface GeneratedMockDraft {
  source: string;
  title: string;
  module_code?: string;
  cefr_code?: string;
  prompt_json: Record<string, unknown>;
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
        topic_code: typeof w.topic_code === 'string' ? w.topic_code : null,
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
    if (c === 'pro') return 2;
    if (c.includes('premium') || (p.billing_period_days ?? 30) >= 85) return 3;
    if (c.includes('topup') || p.tier === 'topup') return 4;
    return 5;
  };
  return [...plans].sort((a, b) => rank(a) - rank(b) || a.price_uzs - b.price_uzs);
}

export interface UserQuotaSummary {
  is_unlimited: boolean;
  plan_code: string;
  plan_name: string;
  plan_tier?: string;
  current_period_start?: string | null;
  current_period_end?: string | null;
  days_remaining?: number | null;
  speaking_plan_limit_min: number;
  speaking_used_min: number;
  speaking_used_sec: number;
  speaking_plan_remaining_sec: number;
  bonus_minutes: number;
  speaking_total_remaining_sec: number;
  speaking_total_remaining_min: number;
  max_call_sec: number;
  writing_used: number;
  writing_limit: number | null;
  writing_remaining: number | null;
  placement_used: number;
  placement_limit: number | null;
}

export async function fetchMyQuota(): Promise<UserQuotaSummary> {
  return apiFetch<UserQuotaSummary>('/billing/quota', { method: 'GET' });
}

export interface VocabularyCard {
  id: string;
  card_type: 'mistake' | 'phrase' | 'custom';
  source_session_id: string | null;
  front_de: string;
  back_de: string;
  explanation_uz: string;
  issue_tag: string | null;
  cefr_level: string;
  mastered: boolean;
  review_count: number;
  next_review_at: string | null;
  created_at: string | null;
}

export interface VocabularyDeckResponse {
  cards: VocabularyCard[];
  stats: {
    total: number;
    mistakes_count: number;
    phrases_count: number;
    custom_count: number;
    mastered_count: number;
    due_count: number;
  };
}

export async function fetchMyVocabulary(): Promise<VocabularyDeckResponse> {
  return apiFetch<VocabularyDeckResponse>('/practice/vocabulary', { method: 'GET' });
}

export async function createVocabularyCard(payload: {
  front_de: string;
  back_de: string;
  explanation_uz?: string;
  cefr_level?: string;
}): Promise<VocabularyCard> {
  return apiFetch<VocabularyCard>('/practice/vocabulary', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function reviewVocabularyCard(
  cardId: string,
  known: boolean
): Promise<VocabularyCard> {
  return apiFetch<VocabularyCard>(`/practice/vocabulary/${cardId}/review`, {
    method: 'POST',
    body: JSON.stringify({ known }),
  });
}

export async function deleteVocabularyCard(cardId: string): Promise<void> {
  await apiFetch<unknown>(`/practice/vocabulary/${cardId}`, { method: 'DELETE' });
}

export interface LearningSkillState {
  id: string;
  skill_key: string;
  mastery_score: number;
  practice_count: number;
  is_weak: boolean;
  topic_code?: string | null;
}

export interface LearningPlanItem {
  id: string;
  day_of_week: number;
  skill_focus: string;
  recommended_module: string;
  topic_code?: string | null;
  title_uz: string;
  description_uz: string;
  estimated_minutes: number;
  completed: boolean;
}

export interface LearningPlanData {
  id: string;
  user_id: string;
  week_start_date: string;
  target_cefr: string;
  status: string;
  items: LearningPlanItem[];
}

export interface LearningProgressData {
  current_streak_days: number;
  longest_streak_days: number;
  total_sessions_completed: number;
  personal_best_score: number;
  delta_vs_previous: number;
  comparison_mode: string;
  weak_skills: LearningSkillState[];
}

export async function fetchCurrentWeeklyPlan(): Promise<LearningPlanData> {
  return apiFetch<LearningPlanData>('/learning-plan/weekly', { method: 'GET' });
}

export async function regenerateWeeklyPlan(): Promise<LearningPlanData> {
  return apiFetch<LearningPlanData>('/learning-plan/weekly', { method: 'POST' });
}

export async function toggleWeeklyPlanItem(itemId: string): Promise<LearningPlanItem> {
  return apiFetch<LearningPlanItem>(`/learning-plan/items/${itemId}/toggle`, {
    method: 'POST',
  });
}

export async function addWeeklyPlanItem(payload: {
  skill_focus: string;
  recommended_module: string;
  title_uz: string;
  description_uz?: string;
  estimated_minutes?: number;
}): Promise<LearningPlanItem> {
  return apiFetch<LearningPlanItem>('/learning-plan/items', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchLearningProgress(): Promise<LearningProgressData> {
  return apiFetch<LearningProgressData>('/learning-plan/progress', { method: 'GET' });
}

export async function submitObjectivePracticeResult(payload: {
  module: 'lesen' | 'hoeren';
  set_id: string;
  title: string;
  level: 'A1' | 'A2' | 'B1' | 'B2' | 'C1';
  correct_count: number;
  total_questions: number;
  locale?: string;
}): Promise<{
  result_id: string;
  module: string;
  score_total: number;
  estimated_band: string;
  saved: boolean;
}> {
  return apiFetch('/practice/objective-results', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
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
    const sub = ((u.active_plan || u.subscription) && typeof (u.active_plan || u.subscription) === 'object'
      ? (u.active_plan || u.subscription)
      : null) as AnyObj | null;
    const att = ((u.last_activity || u.last_attempt) && typeof (u.last_activity || u.last_attempt) === 'object'
      ? (u.last_activity || u.last_attempt)
      : null) as AnyObj | null;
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
  planId: string | null,
  durationDays?: number
): Promise<AdminUserRecord> {
  return apiFetch<AdminUserRecord>(`/admin/users/${encodeURIComponent(userId)}/plan`, {
    method: 'PATCH',
    body: JSON.stringify({
      plan_id: planId,
      ...(durationDays ? { duration_days: durationDays } : {}),
    }),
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
  if (!Array.isArray(raw)) return [];
  const nowMs = Date.now();
  return raw.map((row) => {
    const r = row as Record<string, unknown>;
    const pjson = (r.prompt_json as Record<string, unknown>) || {};
    const modRaw = String(r.module_code || r.module || 'sprechen').toLowerCase();
    const modNorm = (modRaw === 'hoeren' ? 'horen' : modRaw) as ExamModule;
    const promptDe = String(
      pjson.passageDe ||
        pjson.audioScriptDe ||
        pjson.promptDe ||
        pjson.introDe ||
        r.prompt_de ||
        ''
    );
    const createdAt = typeof r.created_at === 'string' ? r.created_at : undefined;
    const isNew = createdAt ? nowMs - new Date(createdAt).getTime() <= 7 * 86400 * 1000 : false;
    return {
      id: String(r.id || ''),
      module: modNorm,
      level: String(r.cefr_code || r.level || 'B1') as CefrLevel,
      title: String(r.title || ''),
      prompt_de: promptDe,
      prompt_json: pjson,
      status: (r.status === 'draft' ? 'draft' : 'published') as 'draft' | 'published',
      created_at: createdAt,
      is_new: isNew,
    };
  });
}

export async function createAdminTest(payload: AdminTestPayload): Promise<AdminTestItem> {
  const modRaw = String(payload.module || 'sprechen').toLowerCase();
  const moduleCode = modRaw === 'horen' ? 'hoeren' : modRaw;
  const promptJson =
    payload.prompt_json && Object.keys(payload.prompt_json).length > 0
      ? { ...payload.prompt_json, mock_pack: true }
      : {
          mock_pack: true,
          ...(moduleCode === 'lesen'
            ? { passageDe: payload.prompt_de }
            : moduleCode === 'hoeren'
              ? { audioScriptDe: payload.prompt_de, maxReplays: 2 }
              : moduleCode === 'schreiben'
                ? { promptDe: payload.prompt_de, leitpunkte: [] }
                : { introDe: payload.prompt_de, leitpunkte: [] }),
        };
  const raw = await apiFetch<Record<string, unknown>>('/admin/tests', {
    method: 'POST',
    body: JSON.stringify({
      module_code: moduleCode,
      cefr_code: payload.level,
      title: payload.title,
      prompt_json: promptJson,
      status: payload.status || 'published',
    }),
  });
  return {
    id: String(raw.id || ''),
    module: (String(raw.module_code || moduleCode) === 'hoeren'
      ? 'horen'
      : String(raw.module_code || moduleCode)) as ExamModule,
    level: String(raw.cefr_code || payload.level) as CefrLevel,
    title: String(raw.title || payload.title),
    prompt_de: payload.prompt_de,
    prompt_json: (raw.prompt_json as Record<string, unknown>) || promptJson,
    status: (raw.status === 'draft' ? 'draft' : 'published') as 'draft' | 'published',
    created_at: typeof raw.created_at === 'string' ? raw.created_at : undefined,
    is_new: true,
  };
}

export async function updateAdminTest(
  id: string,
  payload: Partial<AdminTestPayload>
): Promise<AdminTestItem> {
  const body: Record<string, unknown> = {};
  if (payload.title !== undefined) body.title = payload.title;
  if (payload.status !== undefined) body.status = payload.status;
  if (payload.prompt_json !== undefined) body.prompt_json = payload.prompt_json;
  return apiFetch<AdminTestItem>(`/admin/tests/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export async function generateAdminMockAI(payload: {
  module_code: 'lesen' | 'hoeren' | 'horen' | 'schreiben' | 'sprechen';
  cefr_code: 'A2' | 'B1' | 'B2' | 'C1';
  topic: string;
  instructions?: string;
}): Promise<GeneratedMockDraft> {
  return apiFetch<GeneratedMockDraft>('/admin/tests/generate-ai', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function announceAdminTest(taskId: string): Promise<BroadcastResult> {
  return apiFetch<BroadcastResult>(`/admin/tests/${encodeURIComponent(taskId)}/announce`, {
    method: 'POST',
  });
}

export async function fetchPublishedMocks(
  moduleCode?: string,
  cefrCode?: string
): Promise<PublishedMockItem[]> {
  const params = new URLSearchParams();
  if (moduleCode) params.set('module_code', moduleCode);
  if (cefrCode) params.set('cefr_code', cefrCode);
  const qs = params.toString();
  const raw = await apiFetch<unknown>(`/catalog/mock-items${qs ? `?${qs}` : ''}`, {
    method: 'GET',
  });
  return Array.isArray(raw) ? (raw as PublishedMockItem[]) : [];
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

// ── Admin Suite v2.0 Pro Types & APIs ────────────────────────────────────

export interface AdminOverviewData {
  today: {
    signups: number;
    signups_yesterday: number;
    sessions: number;
    sessions_yesterday: number;
    payments: number;
    payments_yesterday: number;
    revenue_uzs: number;
    revenue_yesterday_uzs: number;
  };
  totals: {
    total_users: number;
    total_sessions: number;
    approved_payments: number;
    total_revenue_uzs: number;
    pending_receipts: number;
  };
  login_stats: {
    today: number;
    yesterday: number;
    last_7d: number;
    this_month: number;
    prev_month: number;
    last_30d: number;
    total: number;
    series: { date: string; new_users: number; returning_users: number; total: number }[];
  };
  trends: {
    daily: { date: string; signups: number; sessions: number; revenue_uzs: number }[];
    monthly: { date: string; signups: number; sessions: number; revenue_uzs: number }[];
    yearly: { date: string; signups: number; sessions: number; revenue_uzs: number }[];
  };
  today_sessions: {
    id: string;
    started_at: string;
    title: string;
    module: string;
    module_label: string;
    user_name: string;
    user_email: string;
    model_label: string;
    level: string;
    status: string;
    turns_or_score: string;
    cost_uzs: number;
  }[];
}

export interface AdminSessionCost {
  live_audio_llm_usd: number;
  tts_usd: number;
  eval_usd: number;
  total_usd: number;
  total_uzs: number;
  cost_per_min_uzs: number;
  input_tokens?: number;
  output_tokens?: number;
  is_real_telemetry?: boolean;
}

export interface AdminSessionRow {
  id: string;
  title: string;
  module: string;
  module_label: string;
  level: string;
  model_label: string;
  status: string;
  raw_status: string;
  duration_sec: number;
  turns_or_score: string;
  started_at: string;
  completed_at: string | null;
  user_name: string;
  user_email: string;
  plan_name: string;
  bonus_minutes: number;
  cost: AdminSessionCost;
}

export interface AdminSessionsResponse {
  kpis: {
    total_sessions: number;
    completed_count: number;
    in_progress_count: number;
    failed_count: number;
    success_rate_pct: number;
    total_cost_usd: number;
    total_cost_uzs: number;
    avg_cost_uzs: number;
    total_minutes: number;
    module_breakdown: Record<string, number>;
  };
  items: AdminSessionRow[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface AdminSessionDetail {
  id: string;
  module: string;
  module_label: string;
  title: string;
  level: string;
  status: string;
  model_label: string;
  user_name: string;
  user_email: string;
  duration_sec: number;
  started_at: string | null;
  completed_at: string | null;
  cost: AdminSessionCost;
  transcript_preview: { role: string; text: string; note?: string | null }[];
  metadata: Record<string, unknown>;
}

export interface AdminApiKeysResponse {
  summary: {
    active_providers: number;
    total_providers: number;
    total_requests: number;
    total_errors: number;
    total_cost_usd: number;
    total_cost_uzs: number;
    llm_model: string;
    telegram_bot_configured: boolean;
    telegram_bot_username: string;
    admin_telegram_linked: boolean;
  };
  providers: {
    id: string;
    name: string;
    role: string;
    masked_key: string;
    configured: boolean;
    status: string;
    tier_label: string;
    rate_limits: string;
    requests: number;
    errors: number;
    cost_usd: number;
    cost_uzs: number;
  }[];
  model_usage: Record<string, { requests: number; errors: number; input_tokens: number; output_tokens: number; avg_latency_ms: number }>;
  ai_controls: {
    daily_budget_usd: number;
    free_tier_kill_switch: boolean;
    free_daily_limit: number;
  };
}

export interface AdminUserV2 {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  telegram_id: string | null;
  telegram_username: string | null;
  roles: string[];
  is_active: boolean;
  is_internal: boolean;
  bonus_minutes: number;
  target_cefr_level: string;
  target_exam_date: string | null;
  created_at: string | null;
  active_plan: {
    plan_id: string;
    code: string;
    name: string;
    tier: string;
    status: string;
    current_period_end: string;
  } | null;
  sessions_count: number;
  last_activity: string | null;
}

export interface AdminUsersV2Response {
  insights: {
    total: number;
    paid_count: number;
    bonus_holders: number;
    zero_bonus_count: number;
    inactive_count: number;
    tg_connected_count: number;
    blocked_count: number;
    conversion_pct: number;
  };
  items: AdminUserV2[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface AdminInactiveUsersResponse {
  kpis: {
    total_inactive: number;
    inactive_pct: number;
    no_session_count: number;
    incomplete_count: number;
    error_count: number;
    paywall_count: number;
  };
  blockers: { reason: string; count: number; pct: number }[];
  items: {
    id: string;
    full_name: string;
    email: string | null;
    phone: string | null;
    has_telegram: boolean;
    telegram_username: string | null;
    created_at: string | null;
    segment: string;
    attempts_started: number;
    last_item: string;
    blocker_reason: string;
    bonus_minutes: number;
  }[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface AdminFunnelResponse {
  kpis: {
    registered: number;
    paid_users: number;
    conversion_pct: number;
    total_revenue_uzs: number;
    payments_count: number;
    avg_order_uzs: number;
  };
  steps: { label: string; count: number; pct: number }[];
  providers: { provider: string; total_uzs: number }[];
  recent_purchases: {
    id: string;
    user_name: string;
    service: string;
    amount_uzs: number;
    provider: string;
    created_at: string;
  }[];
  insights: string[];
}

export interface AdminCohortResponse {
  granularity: string;
  columns: string[];
  kpis: {
    d0_activation_pct: number;
    aha_pct: number;
    habit_pct: number;
    median_ttfa_min: number;
    avg_p1_retention_pct: number;
  };
  rows: {
    label: string;
    size: number;
    retention: number[];
    milestones: { registered: number; d0: number; d3: number; aha: number; habit: number; paid: number };
  }[];
}

export interface AdminRetentionResponse {
  kpis: {
    overall_retention_pct: number;
    returned_users: number;
    today_active: number;
    yesterday_active: number;
    loyal_users: number;
  };
  frequency_buckets: { label: string; count: number }[];
  daily_activity: {
    date: string;
    total_active: number;
    new_active: number;
    returning_active: number;
    retention_pct: number;
    sessions_count: number;
  }[];
  active_users: {
    id: string;
    full_name: string;
    email: string;
    plan_name: string;
    is_paid: boolean;
    total_active_days: number;
    sessions_count: number;
    created_at: string | null;
    last_active_at: string | null;
  }[];
}

export interface AdminSafetyResponse {
  blocked_count: number;
  total_events: number;
  blocked_users: {
    id: string;
    full_name: string;
    email: string | null;
    phone: string | null;
    telegram_username: string | null;
    updated_at: string | null;
  }[];
  events: AdminAuditLog[];
}

export interface AdminHealthResponse {
  status: string;
  checked_at: string;
  infrastructure: {
    database: { status: string; latency_ms: number };
    redis: { status: string; latency_ms: number };
    disk: { used_pct: number; free_gb: number; total_gb: number };
    celery_workers: number;
  };
  queues: Record<string, number>;
  providers: { name: string; badge: string; active: boolean; detail: string }[];
}

export interface BroadcastCampaignRecord {
  id: string;
  actor_user_id: string;
  actor_name: string;
  channel: string;
  segment: string;
  title: string;
  message: string;
  link_url: string | null;
  link_text: string | null;
  targeted: number;
  sent: number;
  failed: number;
  is_test: boolean;
  created_at: string;
}

export interface WeeklyNewsRecord {
  id: string;
  actor_user_id: string;
  title: string;
  summary: string;
  link_url: string | null;
  link_text: string | null;
  is_published: boolean;
  created_at: string;
}

export async function updateAdminSelf(payload: {
  full_name?: string;
  email?: string;
  phone?: string;
}): Promise<{ id: string; full_name: string; email: string | null; phone: string | null }> {
  return apiFetch('/admin/me', { method: 'PATCH', body: JSON.stringify(payload) });
}

export async function fetchAdminOverview(days = 30, includeInternal = false): Promise<AdminOverviewData> {
  return apiFetch(`/admin/overview?days=${days}&include_internal=${includeInternal}`, { method: 'GET' });
}

export async function fetchAdminSessions(params: {
  range_key?: string;
  status?: string;
  module?: string;
  q?: string;
  sort?: string;
  include_internal?: boolean;
  page?: number;
  limit?: number;
}): Promise<AdminSessionsResponse> {
  const qs = new URLSearchParams();
  if (params.range_key) qs.set('range_key', params.range_key);
  if (params.status) qs.set('status', params.status);
  if (params.module) qs.set('module', params.module);
  if (params.q) qs.set('q', params.q);
  if (params.sort) qs.set('sort', params.sort);
  if (params.include_internal !== undefined) qs.set('include_internal', String(params.include_internal));
  if (params.page) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));
  return apiFetch(`/admin/sessions?${qs.toString()}`, { method: 'GET' });
}

export async function fetchAdminSessionDetail(sessionId: string): Promise<AdminSessionDetail> {
  return apiFetch(`/admin/sessions/${encodeURIComponent(sessionId)}`, { method: 'GET' });
}

export async function fetchAdminApiKeys(): Promise<AdminApiKeysResponse> {
  return apiFetch('/admin/api-keys', { method: 'GET' });
}

export async function createTelegramAdminInvite(): Promise<{
  invite_token: string;
  expires_in: number;
  command: string;
}> {
  return apiFetch('/admin/telegram-invite', { method: 'POST', body: JSON.stringify({}) });
}

export async function fetchAdminUsersV2(params: {
  q?: string;
  tariff?: string;
  balance?: string;
  range_key?: string;
  sort?: string;
  include_internal?: boolean;
  page?: number;
  limit?: number;
}): Promise<AdminUsersV2Response> {
  const qs = new URLSearchParams();
  if (params.q) qs.set('q', params.q);
  if (params.tariff) qs.set('tariff', params.tariff);
  if (params.balance) qs.set('balance', params.balance);
  if (params.range_key) qs.set('range_key', params.range_key);
  if (params.sort) qs.set('sort', params.sort);
  if (params.include_internal !== undefined) qs.set('include_internal', String(params.include_internal));
  if (params.page) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));
  return apiFetch(`/admin/users/v2?${qs.toString()}`, { method: 'GET' });
}

export async function createAdminUser(payload: {
  full_name: string;
  email?: string;
  phone?: string;
  role: string;
  target_cefr_level?: string;
  is_internal?: boolean;
}): Promise<Record<string, unknown>> {
  return apiFetch('/admin/users', { method: 'POST', body: JSON.stringify(payload) });
}

export async function updateAdminUser(
  userId: string,
  payload: {
    full_name?: string;
    email?: string;
    phone?: string;
    roles?: string[];
    is_active?: boolean;
    is_internal?: boolean;
    target_cefr_level?: string;
  }
): Promise<Record<string, unknown>> {
  return apiFetch(`/admin/users/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function adjustAdminUserBonus(
  userId: string,
  payload: { mode: 'add' | 'subtract'; minutes: number; amount_uzs?: number; note?: string }
): Promise<{ user_id: string; bonus_minutes: number; before: number }> {
  return apiFetch(`/admin/users/${encodeURIComponent(userId)}/bonus`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchAdminInactiveUsers(params: {
  range_key?: string;
  segment?: string;
  q?: string;
  sort?: string;
  page?: number;
  limit?: number;
}): Promise<AdminInactiveUsersResponse> {
  const qs = new URLSearchParams();
  if (params.range_key) qs.set('range_key', params.range_key);
  if (params.segment) qs.set('segment', params.segment);
  if (params.q) qs.set('q', params.q);
  if (params.sort) qs.set('sort', params.sort);
  if (params.page) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));
  return apiFetch(`/admin/users/inactive?${qs.toString()}`, { method: 'GET' });
}

export async function fetchAdminFunnel(rangeKey = '30d', includeInternal = false): Promise<AdminFunnelResponse> {
  return apiFetch(`/admin/analytics/funnel?range_key=${rangeKey}&include_internal=${includeInternal}`, { method: 'GET' });
}

export async function fetchAdminCohorts(
  granularity: 'weekly' | 'monthly' = 'weekly',
  periods = 8,
  includeInternal = false
): Promise<AdminCohortResponse> {
  return apiFetch(`/admin/analytics/cohorts?granularity=${granularity}&periods=${periods}&include_internal=${includeInternal}`, { method: 'GET' });
}

export async function fetchAdminRetention(rangeKey = '7d', includeInternal = false): Promise<AdminRetentionResponse> {
  return apiFetch(`/admin/analytics/retention?range_key=${rangeKey}&include_internal=${includeInternal}`, { method: 'GET' });
}

export async function fetchAdminSafety(): Promise<AdminSafetyResponse> {
  return apiFetch('/admin/safety', { method: 'GET' });
}

export async function toggleAdminUserBlock(userId: string, isActive: boolean): Promise<{ user_id: string; is_active: boolean }> {
  return apiFetch(`/admin/safety/users/${encodeURIComponent(userId)}/toggle-block`, {
    method: 'POST',
    body: JSON.stringify({ is_active: isActive }),
  });
}

export async function fetchAdminHealth(): Promise<AdminHealthResponse> {
  return apiFetch('/admin/health', { method: 'GET' });
}

export async function fetchAdminBroadcastReach(segment: string): Promise<{
  total: number;
  email_count: number;
  telegram_count: number;
}> {
  return apiFetch(`/admin/broadcast/reach?segment=${encodeURIComponent(segment)}`, { method: 'GET' });
}

export async function sendAdminBroadcastV2(payload: {
  segment: string;
  channel: 'telegram' | 'email' | 'both';
  title?: string;
  message: string;
  link_url?: string;
  link_text?: string;
  test_only?: boolean;
}): Promise<BroadcastResult> {
  return apiFetch('/admin/broadcast', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchAdminBroadcastHistory(): Promise<BroadcastCampaignRecord[]> {
  const raw = await apiFetch<unknown>('/admin/broadcast/history', { method: 'GET' });
  return Array.isArray(raw) ? (raw as BroadcastCampaignRecord[]) : [];
}

export async function fetchAdminWeeklyNews(): Promise<WeeklyNewsRecord[]> {
  const raw = await apiFetch<unknown>('/admin/weekly-news', { method: 'GET' });
  return Array.isArray(raw) ? (raw as WeeklyNewsRecord[]) : [];
}

export async function createAdminWeeklyNews(payload: {
  title: string;
  summary: string;
  link_url?: string;
  link_text?: string;
}): Promise<WeeklyNewsRecord> {
  return apiFetch('/admin/weekly-news', { method: 'POST', body: JSON.stringify(payload) });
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
    `${resolveApiBase()}/practice/placement/sessions/${encodeURIComponent(sessionId)}/tracks/${encodeURIComponent(trackId)}/audio`,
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
  focus_topic?: string | null;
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
  focus_topic?: string;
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

// ── Telegram Mini App Auth, Safe Linking & Cross-Platform STT ────────────

export interface TelegramMiniAppAuthResult {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  session_id: string;
  user: AuthUser;
}

export async function loginWithTelegramMiniApp(
  initData: string,
  linkCode?: string
): Promise<TelegramMiniAppAuthResult> {
  return apiFetch<TelegramMiniAppAuthResult>('/auth/telegram/miniapp', {
    method: 'POST',
    body: JSON.stringify({
      init_data: initData,
      link_code: linkCode || undefined,
      device_name: 'Telegram Mini App',
    }),
  });
}

export async function requestTelegramLinkCode(): Promise<{
  code: string;
  expires_in_seconds: number;
}> {
  return apiFetch('/auth/telegram/link-code', { method: 'POST' });
}

export async function linkTelegramMiniApp(initData: string): Promise<AuthUser> {
  return apiFetch<AuthUser>('/auth/telegram/miniapp/link', {
    method: 'POST',
    body: JSON.stringify({ init_data: initData }),
  });
}

export async function transcribePracticeAudio(
  audioBlob: Blob,
  language = 'de'
): Promise<{ transcript: string; mime_type: string; bytes: number }> {
  const token = getStoredAccessToken();
  const ext = audioBlob.type.includes('mp4')
    ? 'mp4'
    : audioBlob.type.includes('ogg')
      ? 'ogg'
      : audioBlob.type.includes('aac')
        ? 'aac'
        : 'webm';
  const form = new FormData();
  form.append('audio', audioBlob, `recording.${ext}`);
  form.append('language', language);

  const res = await fetch(`${resolveApiBase()}/practice/stt`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    body: form,
  });
  if (!res.ok) {
    let message = 'Ovozni matnga o‘girib bo‘lmadi.';
    try {
      const errData = await res.json();
      if (errData?.message) message = String(errData.message);
    } catch {
      // keep default message
    }
    throw new ApiError(res.status, message);
  }
  return res.json();
}
