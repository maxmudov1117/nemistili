'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useI18n } from '@/lib/i18n/context';
import { topicName } from '@/lib/i18n/topicCopy';
import { useTelegram } from '@/lib/telegram/context';
import { useVoiceRecorder } from '@/lib/useVoiceRecorder';
import {
  EXAMINER_PROMPTS,
  VoiceSessionEngine,
  type ConnectionQuality,
  type ExaminerState,
  type SessionMode,
  type TranscriptLine,
} from '@/lib/voiceClient';
import {
  completeDailySpeakingSession,
  createDailySpeakingSession,
  evaluateSprechenSession,
  fetchDailyPersonas,
  fetchMyQuota,
  fetchPublishedMocks,
  sendSprechenReply,
  submitDailySpeakingTurn,
  type CefrLevel,
  type DailyPersona,
  type DailyPersonasOverview,
  type DailySessionState,
  type UserQuotaSummary,
} from '@/lib/api';
import { playBilingualAudio, playGermanAudio, stopGermanAudio } from '@/lib/germanTts';
import { DailyLiveCallClient, type LiveCallStatus } from '@/lib/geminiLiveClient';
import { AcousticWaveform } from '@/components/AcousticWaveform';
import { AnimatedPersonaStage, type StageState } from '@/components/AnimatedPersonaStage';
import { DisclaimerBanner } from '@/components/DisclaimerBanner';
import { PersonaAvatar } from '@/components/PersonaAvatar';

const STATE_ORDER: ExaminerState[] = ['intro', 'prep', 'speak', 'qa', 'wrap_up'];

interface ExamTopicPart {
  label: string;
  title: string;
  duration: string;
  points: string[];
}

interface ExamTopic {
  id: string;
  level: 'A1' | 'A2' | 'B1' | 'B2';
  title: string;
  introDe: string;
  parts: ExamTopicPart[];
  isNew?: boolean;
}

const DEFAULT_PARTS_BY_LEVEL: Record<'A1' | 'A2' | 'B1' | 'B2', ExamTopicPart[]> = {
  A1: [
    {
      label: 'Teil 1',
      title: 'Sich vorstellen',
      duration: '3 Min.',
      points: ['Name, Alter, Land, Wohnort', 'Sprachen, Beruf, Hobby', 'Buchstabieren & Zahlen'],
    },
    {
      label: 'Teil 2',
      title: 'Um Informationen bitten & geben',
      duration: '5 Min.',
      points: ['Wortkarte nehmen & Frage stellen', 'Auf die Frage des Partners antworten'],
    },
    {
      label: 'Teil 3',
      title: 'Bitten formulieren & reagieren',
      duration: '5 Min.',
      points: ['Höfliche Bitte mit „bitte“', 'Einfache Antwort geben'],
    },
  ],
  A2: [
    {
      label: 'Teil 1',
      title: 'Fragen zur Person stellen',
      duration: '3 Min.',
      points: ['Wohnort, Familie, Alltag, Hobbys', 'Kurz auf Rückfragen reagieren'],
    },
    {
      label: 'Teil 2',
      title: 'Von sich erzählen',
      duration: '5 Min.',
      points: ['Themenkarte (z. B. Wochenende / Beruf)', '2–3 kurze Fragen beantworten'],
    },
    {
      label: 'Teil 3',
      title: 'Gemeinsam etwas planen',
      duration: '5 Min.',
      points: ['Vorschlag machen („Wollen wir...?“)', 'Zeit, Ort und Aktivität abmachen'],
    },
  ],
  B1: [
    {
      label: 'Teil 1',
      title: 'Gemeinsam etwas planen',
      duration: '3 Min.',
      points: ['Wann? Wo? Wie hinfahren?', 'Was mitbringen / Wer macht was?', 'Vorschläge annehmen oder ablehnen'],
    },
    {
      label: 'Teil 2',
      title: 'Präsentation zu einem Thema',
      duration: '4 Min.',
      points: ['Eigene Erfahrung beschreiben', 'Situation im Heimatland', 'Vor- und Nachteile nennen', 'Eigene Meinung begründen'],
    },
    {
      label: 'Teil 3',
      title: 'Rückmeldung & Fragen',
      duration: '3 Min.',
      points: ['Feedback zum Vortrag geben', '1–2 Nachfragen stellen & beantworten'],
    },
  ],
  B2: [
    {
      label: 'Teil 1',
      title: 'Vortrag halten',
      duration: '4 Min.',
      points: ['Verschiedene Möglichkeiten vorstellen', 'Eine Option begründet empfehlen', 'Vor- und Nachteile abwägen'],
    },
    {
      label: 'Teil 2',
      title: 'Diskussion führen',
      duration: '5 Min.',
      points: ['Eigene Position klar vertreten', 'Auf Gegenargumente eingehen', 'Gemeinsame Lösung / Kompromiss finden'],
    },
  ],
};

const EXAM_TOPICS: ExamTopic[] = [
  {
    id: 'a1-vorstellung',
    level: 'A1',
    title: 'Sich vorstellen & nach dem Weg fragen',
    introDe:
      'Guten Tag! Willkommen zur A1-Sprechen-Übung. Bitte stellen Sie sich zuerst kurz vor: Wie heißen Sie, woher kommen Sie und was machen Sie gern?',
    parts: DEFAULT_PARTS_BY_LEVEL.A1,
  },
  {
    id: 'a2-wochenende',
    level: 'A2',
    title: 'Über das Wochenende sprechen & Treffen planen',
    introDe:
      'Guten Tag! Willkommen zur A2-Sprechen-Übung. Erzählen Sie zuerst kurz, was Sie am Wochenende gern machen, und danach planen wir ein Treffen.',
    parts: DEFAULT_PARTS_BY_LEVEL.A2,
  },
  {
    id: 'ausflug',
    level: 'B1',
    title: 'Wochenendausflug für unsere Deutschgruppe planen',
    introDe:
      'Guten Tag! Willkommen zur B1-Sprechen-Simulation. Heute planen wir gemeinsam einen Wochenendausflug für unsere Deutschgruppe.',
    parts: DEFAULT_PARTS_BY_LEVEL.B1,
  },
  {
    id: 'abschied',
    level: 'B1',
    title: 'Abschiedsfeier für unsere Kursleiterin organisieren',
    introDe:
      'Guten Tag! Unser Deutschkurs geht bald zu Ende. Planen Sie gemeinsam mit mir eine kleine Überraschungsfeier für unsere Kursleiterin.',
    parts: DEFAULT_PARTS_BY_LEVEL.B1,
  },
  {
    id: 'gesundheit',
    level: 'B1',
    title: 'Gesund leben im Arbeits- und Studienalltag',
    introDe:
      'Guten Tag! Im heutigen Gespräch sprechen wir über das Thema „Gesund leben trotz Stress“. Welche Rolle spielen Sport und Ernährung für Sie?',
    parts: DEFAULT_PARTS_BY_LEVEL.B1,
  },
  {
    id: 'homeoffice',
    level: 'B2',
    title: 'Homeoffice vs. Präsenzpflicht im Unternehmen',
    introDe:
      'Guten Tag zur B2-Diskussion! Immer mehr Firmen verlangen wieder mehr Präsenztage im Büro. Wie bewerten Sie Vor- und Nachteile des Homeoffice?',
    parts: DEFAULT_PARTS_BY_LEVEL.B2,
  },
  {
    id: 'umwelt',
    level: 'B2',
    title: 'Nachhaltige Mobilität in Großstädten fördern',
    introDe:
      'Guten Tag! In unserer B2-Runde geht es heute um umweltfreundlichen Stadtverkehr. Sollten Innenstädte künftig weitgehend autofrei werden?',
    parts: DEFAULT_PARTS_BY_LEVEL.B2,
  },
];

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: { transcript: string };
    };
  };
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60)
    .toString()
    .padStart(2, '0');
  const s = (sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

function SprechenContent() {
  const { t, locale } = useI18n();
  const { isMiniApp, haptic } = useTelegram();
  const router = useRouter();
  const searchParams = useSearchParams();
  const apiLocale = locale === 'ru' ? 'ru' : locale === 'de' ? 'de' : 'uz';

  const initialModeParam = searchParams.get('mode');
  const initialLevelParam = searchParams.get('level');
  const initialPersonaParam = searchParams.get('persona');
  const initialFocusParam = searchParams.get('focus');

  const [activeTab, setActiveTab] = useState<'daily' | 'exam'>(
    initialModeParam === 'exam' ? 'exam' : 'daily'
  );
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [speechSupported, setSpeechSupported] = useState(true);
  const examSttRecorder = useVoiceRecorder({
    language: 'de',
    onTranscript: (text) => {
      if (text.trim()) {
        void submitExamLearnerTurn(text.trim());
      }
    },
    onError: (msg) => {
      setErrorMsg(msg);
      setIsListening(false);
    },
  });

  // ── Daily Mode ("Gaplashish") State ──────────────────────────────────────
  const [overview, setOverview] = useState<DailyPersonasOverview | null>(null);
  const [loadingPersonas, setLoadingPersonas] = useState(true);
  const [cefrFilter, setCefrFilter] = useState<'all' | 'A1' | 'A2–B1' | 'B1' | 'B2'>('all');
  const [selectedMissions, setSelectedMissions] = useState<Record<string, string>>({});
  const [voiceByPersona, setVoiceByPersona] = useState<Record<string, 'male' | 'female'>>({});
  const [setupModalPersona, setSetupModalPersona] = useState<DailyPersona | null>(null);
  const [setupStep, setSetupStep] = useState<1 | 2>(1);
  const [selectedDialogueMode, setSelectedDialogueMode] = useState<
    'mission' | 'free_chat' | 'grammar_topic' | 'exam_prep'
  >('mission');
  const [focusTopic, setFocusTopic] = useState<string | null>(null);
  const [selectedLearnerLevel, setSelectedLearnerLevel] = useState<'A1' | 'A2' | 'B1' | 'B2' | 'C1'>('B1');
  const [dailySession, setDailySession] = useState<DailySessionState | null>(null);
  const [dailyCallStarted, setDailyCallStarted] = useState(false);
  const [dailyTextOpen, setDailyTextOpen] = useState(false);
  const [dailyBusy, setDailyBusy] = useState(false);
  const [dailyAudioPlaying, setDailyAudioPlaying] = useState(false);
  const [dailyError, setDailyError] = useState('');
  const [dailyInput, setDailyInput] = useState('');
  const [dailyElapsedSec, setDailyElapsedSec] = useState(0);
  const [redemittelOpen, setRedemittelOpen] = useState(false);
  const [openTranslations, setOpenTranslations] = useState<Record<string, boolean>>({});
  const [dailyListening, setDailyListening] = useState(false);
  const [dailyInterim, setDailyInterim] = useState('');
  const [dailySamples, setDailySamples] = useState<Float32Array | null>(null);
  const [liveStatus, setLiveStatus] = useState<LiveCallStatus>('idle');
  const [liveMicLevel, setLiveMicLevel] = useState(0);
  const [quota, setQuota] = useState<UserQuotaSummary | null>(null);
  const [maxCallSec, setMaxCallSec] = useState(360);
  const [timeWarningMsg, setTimeWarningMsg] = useState('');
  const [liveHistory, setLiveHistory] = useState<Array<{ id: string; role: 'model' | 'user'; text: string }>>([]);
  const [liveStreamingUser, setLiveStreamingUser] = useState('');
  const [liveStreamingModel, setLiveStreamingModel] = useState('');
  const [showCallHelpers, setShowCallHelpers] = useState(false);

  const liveClientRef = useRef<DailyLiveCallClient | null>(null);
  const lastMicUpdateRef = useRef<number>(0);
  const dailyEngineRef = useRef<VoiceSessionEngine | null>(null);
  const dailyRecRef = useRef<SpeechRecognitionLike | null>(null);
  const dailySpokenRef = useRef<string>('');
  const autoStartedPersonaRef = useRef<string | null>(null);

  // ── Exam Mode (Mock) State ───────────────────────────────────────────────
  const engineRef = useRef<VoiceSessionEngine | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const spokenBufferRef = useRef<string>('');

  const [level, setLevel] = useState<CefrLevel>('B1');
  const [mode, setMode] = useState<SessionMode>('exam');
  const [selectedTopicId, setSelectedTopicId] = useState<string>('ausflug');
  const [dynamicTopics, setDynamicTopics] = useState<ExamTopic[]>([]);

  const allExamTopics = useMemo(() => [...dynamicTopics, ...EXAM_TOPICS], [dynamicTopics]);

  useEffect(() => {
    let active = true;
    fetchPublishedMocks('sprechen')
      .then((items) => {
        if (!active) return;
        const mapped = items
          .filter((it) => typeof it.prompt_json?.introDe === 'string')
          .map((it) => {
            const raw = (it.cefr_code || '').toUpperCase();
            const lv: 'A1' | 'A2' | 'B1' | 'B2' =
              raw === 'A1' || raw === 'A2' || raw === 'B2' ? raw : 'B1';
            return {
              id: `cms-${it.id}`,
              level: lv,
              title: it.title,
              introDe: String(it.prompt_json.introDe),
              parts: DEFAULT_PARTS_BY_LEVEL[lv],
              isNew: it.is_new,
            };
          });
        setDynamicTopics(mapped);
      })
      .catch(() => {
        // Non-fatal fallback
      });
    return () => {
      active = false;
    };
  }, []);
  const [micPermission, setMicPermission] = useState<'unknown' | 'granted' | 'denied'>('unknown');
  const [testingMic, setTestingMic] = useState(false);
  const [noiseWarning, setNoiseWarning] = useState(false);
  const [samples, setSamples] = useState<Float32Array | null>(null);
  const [connection, setConnection] = useState<ConnectionQuality>('good');

  const [sessionActive, setSessionActive] = useState(false);
  const [examinerState, setExaminerState] = useState<ExaminerState>('intro');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [isListening, setIsListening] = useState(false);
  const [interimSpeech, setInterimSpeech] = useState('');
  const [examinerThinking, setExaminerThinking] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [practiceHint, setPracticeHint] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [textInputOpen, setTextInputOpen] = useState(true);
  const [textInput, setTextInput] = useState('');
  const [transcript, setTranscript] = useState<TranscriptLine[]>([]);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  const selectedTopic = useMemo(
    () => allExamTopics.find((tp) => tp.id === selectedTopicId) ?? allExamTopics[0],
    [allExamTopics, selectedTopicId]
  );

  const speakGerman = useCallback(
    (textDe: string, rate?: number) => {
      if (!audioEnabled) return;
      playGermanAudio(textDe, undefined, rate);
    },
    [audioEnabled]
  );

  const speakDailyGerman = useCallback(
    (textDe: string, rate?: number) => {
      if (!audioEnabled || !textDe.trim()) return;
      setDailyAudioPlaying(true);
      playGermanAudio(
        textDe,
        () => {
          setDailyAudioPlaying(false);
        },
        rate
      );
    },
    [audioEnabled]
  );

  const speakDailyBilingual = useCallback(
    (text: string, voiceGender: 'male' | 'female' = 'male', rate?: number) => {
      if (!audioEnabled || !text.trim()) return;
      setDailyAudioPlaying(true);
      playBilingualAudio(
        text,
        voiceGender,
        () => {
          setDailyAudioPlaying(false);
        },
        rate
      );
    },
    [audioEnabled]
  );

  const stopDailySpeech = useCallback(() => {
    stopGermanAudio();
    setDailyAudioPlaying(false);
  }, []);

  useEffect(() => {
    engineRef.current = new VoiceSessionEngine();
    dailyEngineRef.current = new VoiceSessionEngine();
    setSpeechSupported(
      getSpeechRecognitionCtor() !== null ||
        (typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia))
    );

    return () => {
      liveClientRef.current?.stop();
      liveClientRef.current = null;
      engineRef.current?.stop();
      dailyEngineRef.current?.stop();
      [recognitionRef.current, dailyRecRef.current].forEach((r) => {
        if (r) {
          try {
            r.stop();
          } catch {
            // ignore
          }
        }
      });
      stopGermanAudio();
    };
  }, []);

  // Load 8 personas overview + real speaking minutes quota
  const loadPersonas = useCallback(async () => {
    setLoadingPersonas(true);
    try {
      const data = await fetchDailyPersonas(apiLocale);
      setOverview(data);
    } catch (err) {
      setDailyError(err instanceof Error ? err.message : 'Personalar yuklanmadi.');
    } finally {
      setLoadingPersonas(false);
    }
    try {
      setQuota(await fetchMyQuota());
    } catch {
      // Guest or offline fallback
    }
  }, [apiLocale]);

  useEffect(() => {
    void loadPersonas();
  }, [loadPersonas]);

  // Sync URL query params mode=exam & level=B1|B2
  useEffect(() => {
    setActiveTab(initialModeParam === 'exam' ? 'exam' : 'daily');
  }, [initialModeParam]);

  useEffect(() => {
    if (initialLevelParam === 'B1' || initialLevelParam === 'B2') {
      setLevel(initialLevelParam);
      const matchingTopic = EXAM_TOPICS.find((tp) => tp.level === initialLevelParam);
      if (matchingTopic) {
        setSelectedTopicId(matchingTopic.id);
      }
    }
  }, [initialLevelParam]);

  const handleStartDailyPersona = useCallback(
    async (
      persona: DailyPersona,
      opts?: {
        missionId?: string;
        dialogueMode?: 'mission' | 'free_chat' | 'grammar_topic' | 'exam_prep';
        learnerLevel?: 'A1' | 'A2' | 'B1' | 'B2' | 'C1';
        voiceGender?: 'male' | 'female';
        forceNew?: boolean;
      }
    ) => {
      setDailyBusy(true);
      setDailyError('');
      setRedemittelOpen(false);
      setOpenTranslations({});
      stopDailySpeech();
      try {
        const chosenMission = opts?.missionId || selectedMissions[persona.id] || persona.missions[0]?.id;
        const chosenVoice =
          opts?.voiceGender ||
          voiceByPersona[persona.id] ||
          (persona.default_voice === 'female' ? 'female' : 'male');
        const state = await createDailySpeakingSession({
          persona_id: persona.id,
          mission_id: chosenMission,
          dialogue_mode: opts?.dialogueMode ?? selectedDialogueMode,
          focus_topic: focusTopic ?? undefined,
          learner_level: opts?.learnerLevel ?? selectedLearnerLevel,
          voice_gender: chosenVoice,
          force_new: opts?.forceNew ?? true,
          locale: apiLocale,
        });
        setSetupModalPersona(null);
        setDailySession(state);
        setDailyCallStarted(false);
        setDailyTextOpen(false);
        setDailyElapsedSec(0);
      } catch (err) {
        setDailyError(err instanceof Error ? err.message : 'Suhbatni boshlab bo‘lmadi.');
      } finally {
        setDailyBusy(false);
      }
    },
    [apiLocale, focusTopic, selectedDialogueMode, selectedLearnerLevel, selectedMissions, stopDailySpeech, voiceByPersona]
  );

  // Auto-open 2-step setup modal if ?persona=... passed from Main Page
  useEffect(() => {
    const focus = topicName(initialFocusParam, locale) ? initialFocusParam : null;
    if ((!initialPersonaParam && !focus) || !overview || dailySession) return;
    const autoStartKey = `${initialPersonaParam ?? ''}|${focus ?? ''}`;
    if (autoStartedPersonaRef.current === autoStartKey) return;
    const found =
      overview.personas.find((p) => p.id === initialPersonaParam) ?? (focus ? overview.personas[0] : undefined);
    if (found) {
      autoStartedPersonaRef.current = autoStartKey;
      setFocusTopic(focus);
      if (focus) setSelectedDialogueMode('grammar_topic');
      setSetupModalPersona(found);
      // A planned topic already answers the first question: what to practise
      setSetupStep(focus ? 2 : 1);
    }
  }, [initialPersonaParam, initialFocusParam, locale, overview, dailySession]);

  // Daily timer (starts only once user clicks the big Start button inside the card)
  useEffect(() => {
    if (!dailySession || dailySession.status !== 'in_progress' || !dailyCallStarted) return;
    const id = setInterval(() => setDailyElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [dailySession, dailyCallStarted]);

  // Exam timer. Turns go over HTTP, so the voice socket's state must not pause it.
  useEffect(() => {
    if (!sessionActive) return;
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [sessionActive]);

  const submitDailyTurn = async (rawText: string) => {
    const cleaned = rawText.trim();
    if (!dailySession || !cleaned || dailyBusy) return;

    setDailyBusy(true);
    setDailyError('');
    setDailyInput('');
    setRedemittelOpen(false);
    stopDailySpeech();

    try {
      const updated = await submitDailySpeakingTurn(dailySession.session_id, {
        learner_text: cleaned,
        duration_sec: dailyElapsedSec,
        locale: apiLocale,
      });
      setDailySession(updated);
      const lastTurn = updated.turns[updated.turns.length - 1];
      if (lastTurn?.persona_reply_de) {
        const combined = [lastTurn.persona_reaction_local, lastTurn.persona_reply_de]
          .filter(Boolean)
          .join(' ')
          .trim();
        const vg: 'male' | 'female' = updated.voice_gender === 'female' ? 'female' : 'male';
        speakDailyBilingual(combined, vg, updated.persona.tts_rate);
      }
    } catch (err) {
      setDailyError(err instanceof Error ? err.message : t.sprechen.errorReply);
    } finally {
      setDailyBusy(false);
    }
  };

  const handleToggleDailyVoice = async () => {
    if (dailyListening) {
      try {
        dailyRecRef.current?.stop();
      } catch {
        // ignore
      }
      setDailyListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setSpeechSupported(false);
      return;
    }

    stopDailySpeech();
    setDailyError('');
    dailySpokenRef.current = '';
    setDailyInterim('');

    if (dailyEngineRef.current) {
      await dailyEngineRef.current.requestMicAndStartAnalyser((frame) => {
        setDailySamples(new Float32Array(frame));
      });
    }

    const rec = new Ctor();
    rec.lang = 'de-DE';
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (event) => {
      let finalChunk = '';
      let interimChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const part = res[0]?.transcript ?? '';
        if (res.isFinal) {
          finalChunk += `${part} `;
        } else {
          interimChunk += part;
        }
      }
      if (finalChunk) {
        dailySpokenRef.current = `${dailySpokenRef.current} ${finalChunk}`.trim();
      }
      setDailyInterim(`${dailySpokenRef.current} ${interimChunk}`.trim());
    };
    rec.onerror = () => {
      setDailyListening(false);
      dailyEngineRef.current?.stop();
      setDailySamples(null);
    };
    rec.onend = () => {
      setDailyListening(false);
      dailyEngineRef.current?.stop();
      setDailySamples(null);
      const captured = dailySpokenRef.current.trim();
      dailySpokenRef.current = '';
      setDailyInterim('');
      if (captured) {
        void submitDailyTurn(captured);
      }
    };

    dailyRecRef.current = rec;
    try {
      rec.start();
      setDailyListening(true);
    } catch {
      setDailyListening(false);
    }
  };

  const handleCompleteDailySession = async () => {
    if (!dailySession || dailyBusy) return;
    if (dailyListening) {
      try {
        dailyRecRef.current?.stop();
      } catch {
        // ignore
      }
      setDailyListening(false);
    }
    liveClientRef.current?.stop();
    liveClientRef.current = null;
    setLiveStatus('idle');
    stopDailySpeech();
    dailyEngineRef.current?.stop();

    setDailyBusy(true);
    setDailyError('');
    try {
      const done = await completeDailySpeakingSession(dailySession.session_id, {
        duration_sec: dailyElapsedSec,
        locale: apiLocale,
      });
      setDailySession(done);
      void loadPersonas();
    } catch (err) {
      setDailyError(err instanceof Error ? err.message : t.sprechen.errorEvaluate);
    } finally {
      setDailyBusy(false);
    }
  };

  // ── Exam Mode Handlers ───────────────────────────────────────────────────
  const handleMicTest = async () => {
    if (!engineRef.current) return;
    if (testingMic) {
      engineRef.current.stop();
      setTestingMic(false);
      setSamples(null);
      return;
    }

    const perm = await engineRef.current.requestMicAndStartAnalyser((frame, _db, highNoise) => {
      setSamples(new Float32Array(frame));
      setNoiseWarning(highNoise);
    });
    setMicPermission(perm);
    if (perm === 'granted') {
      setTestingMic(true);
      setLiveAnnouncement(t.sprechen.micStatusReady);
    } else {
      setTextInputOpen(true);
      setLiveAnnouncement(t.sprechen.micStatusDenied);
    }
  };

  const handleStartExamSession = () => {
    setErrorMsg('');
    setPracticeHint('');
    engineRef.current?.connectSocket((q) => setConnection(q));
    setSessionActive(true);
    setExaminerState('intro');
    setElapsedSec(0);
    const introPrompt = selectedTopic.introDe;
    setTranscript([
      {
        id: 'line-0',
        speaker: 'examiner',
        textDe: introPrompt,
        tStart: 0,
        tEnd: 8,
      },
    ]);
    speakGerman(introPrompt);
    setLiveAnnouncement(`${t.sprechen.states.intro}`);
  };

  const submitExamLearnerTurn = async (rawText: string) => {
    const cleaned = rawText.trim();
    if (!cleaned || examinerThinking || evaluating) return;

    setErrorMsg('');
    const startSec = elapsedSec;
    const learnerLine: TranscriptLine = {
      id: `learner-${Date.now()}`,
      speaker: 'learner',
      textDe: cleaned,
      tStart: startSec,
      tEnd: startSec + Math.max(3, Math.round(cleaned.split(/\s+/).length / 2)),
    };

    const updatedHistory = [...transcript, learnerLine];
    setTranscript(updatedHistory);
    setExaminerThinking(true);

    try {
      const reply = await sendSprechenReply({
        level,
        mode,
        state: examinerState,
        learner_text: cleaned,
        history: transcript.map((item) => ({
          speaker: item.speaker,
          text: item.textDe,
        })),
        locale: apiLocale,
      });

      const replyText = reply.examiner_reply || EXAMINER_PROMPTS.qa;
      if (reply.next_state && STATE_ORDER.includes(reply.next_state)) {
        setExaminerState(reply.next_state);
      } else if (examinerState === 'intro') {
        setExaminerState('speak');
      } else if (examinerState === 'speak') {
        setExaminerState('qa');
      }

      if (mode === 'practice' && reply.feedback_hint) {
        setPracticeHint(reply.feedback_hint);
      }

      setTranscript((prev) => [
        ...prev,
        {
          id: `examiner-${Date.now()}`,
          speaker: 'examiner',
          textDe: replyText,
          tStart: elapsedSec,
          tEnd: elapsedSec + 7,
        },
      ]);
      speakGerman(replyText);
      setLiveAnnouncement(replyText);
    } catch (err) {
      const detail = err instanceof Error ? err.message : '';
      setErrorMsg(detail ? `${t.sprechen.errorReply} (${detail})` : t.sprechen.errorReply);
    } finally {
      setExaminerThinking(false);
    }
  };

  const handleToggleExamVoiceCapture = () => {
    const Ctor = getSpeechRecognitionCtor();
    const useMediaRecorder = isMiniApp || !Ctor;

    if (useMediaRecorder) {
      if (examSttRecorder.recording) {
        setIsListening(false);
        setInterimSpeech('Ovoz matnga o‘girilmoqda...');
        void examSttRecorder.stopAndTranscribe().finally(() => {
          setInterimSpeech('');
        });
        return;
      }
      stopGermanAudio();
      setErrorMsg('');
      void examSttRecorder.startRecording().then((started) => {
        if (started) {
          setIsListening(true);
          setMicPermission('granted');
          setInterimSpeech('Eshitilmoqda... (to‘xtatish uchun yana bosing)');
          setLiveAnnouncement(t.sprechen.listeningNow);
        }
      });
      return;
    }

    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
      return;
    }

    if (!Ctor) {
      setSpeechSupported(false);
      setTextInputOpen(true);
      return;
    }

    stopGermanAudio();
    spokenBufferRef.current = '';
    setInterimSpeech('');
    setErrorMsg('');

    const rec = new Ctor();
    rec.lang = 'de-DE';
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (event) => {
      let finalChunk = '';
      let interimChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const part = res[0]?.transcript ?? '';
        if (res.isFinal) {
          finalChunk += `${part} `;
        } else {
          interimChunk += part;
        }
      }
      if (finalChunk) {
        spokenBufferRef.current = `${spokenBufferRef.current} ${finalChunk}`.trim();
      }
      setInterimSpeech(`${spokenBufferRef.current} ${interimChunk}`.trim());
    };
    rec.onerror = () => setIsListening(false);
    rec.onend = () => {
      setIsListening(false);
      const captured = spokenBufferRef.current.trim();
      setInterimSpeech('');
      spokenBufferRef.current = '';
      if (captured) {
        void submitExamLearnerTurn(captured);
      }
    };

    recognitionRef.current = rec;
    try {
      rec.start();
      setIsListening(true);
      setMicPermission('granted');
      setLiveAnnouncement(t.sprechen.listeningNow);
    } catch {
      setIsListening(false);
    }
  };

  const handleAdvanceState = () => {
    const idx = STATE_ORDER.indexOf(examinerState);
    if (idx < STATE_ORDER.length - 1) {
      const next = STATE_ORDER[idx + 1];
      setExaminerState(next);
      const nextPrompt = EXAMINER_PROMPTS[next];
      setTranscript((prev) => [
        ...prev,
        {
          id: `line-${Date.now()}`,
          speaker: 'examiner',
          textDe: nextPrompt,
          tStart: elapsedSec,
          tEnd: elapsedSec + 8,
        },
      ]);
      speakGerman(nextPrompt);
      setLiveAnnouncement(t.sprechen.states[next]);
    }
  };

  const handleSendExamText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim()) return;
    const toSend = textInput.trim();
    setTextInput('');
    await submitExamLearnerTurn(toSend);
  };

  const handleFinishExam = async () => {
    if (evaluating) return;
    if (!transcript.some((line) => line.speaker === 'learner')) {
      setErrorMsg(t.sprechen.needAtLeastOneTurn);
      return;
    }
    if (recognitionRef.current && isListening) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
    }
    stopGermanAudio();
    engineRef.current?.stop();

    setEvaluating(true);
    setErrorMsg('');
    try {
      const result = await evaluateSprechenSession(
        level,
        transcript,
        apiLocale
      );
      router.push(`/results/${encodeURIComponent(result.id)}`);
    } catch (err) {
      const detail = err instanceof Error ? err.message : '';
      setErrorMsg(detail ? `${t.sprechen.errorEvaluate} (${detail})` : t.sprechen.errorEvaluate);
      setEvaluating(false);
    }
  };

  const filteredPersonas = useMemo(() => {
    if (!overview) return [];
    if (cefrFilter === 'all') return overview.personas;
    return overview.personas.filter((p) => p.cefr_badge.includes(cefrFilter));
  }, [overview, cefrFilter]);

  const micLabel =
    micPermission === 'granted'
      ? t.sprechen.micStatusReady
      : micPermission === 'denied'
        ? t.sprechen.micStatusDenied
        : t.sprechen.micStatusNotChecked;

  return (
    <div className="container stack-lg" style={{ paddingTop: '2.25rem', paddingBottom: '3.5rem' }}>
      <div className="sr-only" aria-live="assertive" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* Top Header (hidden during active single-card Daily call) */}
      {!(activeTab === 'daily' && dailySession) && (
        <div className="stack-sm">
          {activeTab === 'exam' && (
            <div>
              <Link
                href="/mock"
                className="xs font-mono"
                style={{
                  color: 'var(--ink-muted)',
                  textDecoration: 'none',
                  fontWeight: 600,
                }}
              >
                ← Mock markaziga qaytish
              </Link>
            </div>
          )}
          <header className="row-between" style={{ gap: '1rem' }}>
            <div className="stack-xs">
              <span className="kicker kicker-accent">
                {activeTab === 'daily' ? t.sprechen.daily.kicker : t.sprechen.kicker}
              </span>
              <h1 className="display-title">
                {activeTab === 'daily' ? t.sprechen.daily.title : t.sprechen.title}
              </h1>
              {activeTab === 'daily' && (
                <p className="muted" style={{ maxWidth: '64ch' }}>
                  {t.sprechen.daily.subtitle}
                </p>
              )}
            </div>

            <button
              type="button"
              className="btn btn-outline btn-sm"
              aria-pressed={audioEnabled}
              onClick={() => {
                setAudioEnabled((prev) => {
                  if (prev) stopGermanAudio();
                  return !prev;
                });
              }}
            >
              {t.sprechen.audioVoiceLabel}: {audioEnabled ? t.sprechen.audioOn : t.sprechen.audioOff}
            </button>
          </header>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* TAB 1: DAILY SPRECHEN ("GAPLASHISH" — 8 PERSONAS + MICRO-FEEDBACK) */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      {activeTab === 'daily' && (
        <div className="stack-lg">
          {dailyError && (
            <div
              role="alert"
              className="panel row-between"
              style={{
                borderColor: 'var(--accent)',
                backgroundColor: 'var(--accent-tint)',
                gap: '0.75rem',
                flexWrap: 'wrap',
                alignItems: 'center',
              }}
            >
              <p className="small" style={{ color: 'var(--accent)', fontWeight: 500, margin: 0 }}>
                {dailyError}
              </p>
              {/(tugadi|limit|tarif|Standart)/i.test(dailyError) && (
                <Link href="/pricing" className="btn btn-primary btn-sm">
                  {locale === 'ru'
                    ? 'Смотреть тарифы →'
                    : locale === 'de'
                      ? 'Tarife ansehen →'
                      : 'Tariflarni ko‘rish →'}
                </Link>
              )}
            </div>
          )}

          {/* View A: 8-Persona Gallery */}
          {!dailySession && (
            <div className="stack-lg">
              {/* Centered Clean Persona Hero */}
              <div className="stack-sm" style={{ textAlign: 'center', alignItems: 'center', paddingTop: '0.5rem' }}>
                <span className="tag tag-accent font-mono">
                  AI Speaking · {overview?.personas.length ?? 10} ta Nemis Personasi · A1–C1
                </span>
                <h2 className="display-title" style={{ maxWidth: '22ch' }}>
                  doycha <span className="sw-gradient-text">AI Personalar</span>
                </h2>
              </div>

              {/* Filter + Today Stats Bar */}
              <div
                className="panel row-between"
                style={{
                  gap: '0.85rem',
                  borderRadius: '16px',
                  padding: '0.75rem 1rem',
                  border: '1px solid var(--rule)',
                  boxShadow: '0 1px 4px rgba(15, 23, 42, 0.03)',
                }}
              >
                <div className="row-wrap" style={{ gap: '0.4rem' }}>
                  {(
                    [
                      { id: 'all', label: t.sprechen.daily.filterAll },
                      { id: 'A1', label: 'A1' },
                      { id: 'A2–B1', label: 'A2–B1' },
                      { id: 'B1', label: 'B1' },
                      { id: 'B2', label: 'B2' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      className={cefrFilter === f.id ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
                      onClick={() => setCefrFilter(f.id)}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {overview && (
                  <div className="row-wrap font-mono xs" style={{ gap: '0.5rem' }}>
                    {quota && (
                      <span
                        className="tag"
                        style={{
                          whiteSpace: 'nowrap',
                          borderColor: !quota.is_unlimited && quota.speaking_total_remaining_min <= 5 ? 'var(--rose)' : 'rgba(16, 185, 129, 0.35)',
                          backgroundColor: !quota.is_unlimited && quota.speaking_total_remaining_min <= 5 ? 'var(--rose-tint)' : 'var(--emerald-tint)',
                          color: !quota.is_unlimited && quota.speaking_total_remaining_min <= 5 ? 'var(--rose)' : 'var(--emerald)',
                        }}
                      >
                        {quota.is_unlimited
                          ? 'Daqiqa: Cheksiz'
                          : `${quota.speaking_total_remaining_min} daq${quota.bonus_minutes > 0 ? ` (+${quota.bonus_minutes})` : ''}`}
                      </span>
                    )}
                    <span className="tag" style={{ whiteSpace: 'nowrap' }}>
                      {t.sprechen.daily.sessionsTodayLabel}:{' '}
                      <strong>
                        {overview.sessions_today}
                        {!overview.is_premium && overview.free_daily_limit > 0
                          ? ` / ${overview.free_daily_limit}`
                          : ''}
                      </strong>
                    </span>
                    <span className="tag tag-accent" style={{ whiteSpace: 'nowrap' }}>
                      <strong>+{overview.xp_today} XP</strong>
                    </span>
                  </div>
                )}
              </div>

              {loadingPersonas ? (
                <div className="sw-persona-grid">
                  {[1, 2, 3, 4].map((n) => (
                    <div key={n} className="sw-persona-card">
                      <div className="skeleton" style={{ height: '190px', width: '100%', borderRadius: '18px' }} />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="sw-persona-grid">
                  {filteredPersonas.map((p) => {
                    const activeMissionId = selectedMissions[p.id] || p.missions[0]?.id;
                    const activeMission =
                      p.missions.find((m) => m.id === activeMissionId) || p.missions[0];
                    const chosenVoice: 'male' | 'female' =
                      voiceByPersona[p.id] || (p.default_voice === 'female' ? 'female' : 'male');

                    return (
                      <article
                        key={p.id}
                        className="sw-persona-card"
                        style={{
                          border: '1px solid var(--rule)',
                          boxShadow: '0 2px 10px rgba(15, 23, 42, 0.04)',
                        }}
                      >
                        <div className="stack-sm">
                          <div className="row-between" style={{ gap: '0.75rem', alignItems: 'center' }}>
                            <div className="row-wrap" style={{ gap: '0.75rem', alignItems: 'center' }}>
                              <PersonaAvatar
                                avatarKey={p.avatar_key}
                                name={p.name}
                                size={56}
                                accentColor={p.theme_color}
                                tintColor={p.tint_color}
                                animated
                              />
                              <h2
                                style={{
                                  fontSize: '1.25rem',
                                  fontWeight: 700,
                                  lineHeight: 1.2,
                                  color: 'var(--ink)',
                                }}
                              >
                                {p.name}
                              </h2>
                            </div>

                            <span
                              className="font-mono"
                              style={{
                                fontSize: '0.7rem',
                                fontWeight: 700,
                                padding: '0.22rem 0.6rem',
                                borderRadius: '999px',
                                backgroundColor: p.tint_color,
                                color: p.theme_color,
                                border: `1px solid ${p.theme_color}25`,
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {p.feature_badge || p.cefr_badge}
                            </span>
                          </div>

                          <p
                            className="small muted"
                            style={{
                              lineHeight: 1.45,
                              display: '-webkit-box',
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: 'vertical',
                              overflow: 'hidden',
                            }}
                          >
                            {p.tagline}
                          </p>

                          {/* Compact Inline Voice Segmented Toggle */}
                          <div
                            style={{
                              display: 'inline-grid',
                              gridTemplateColumns: '1fr 1fr',
                              gap: '0.25rem',
                              padding: '0.2rem',
                              borderRadius: '10px',
                              backgroundColor: 'var(--surface-alt)',
                              border: '1px solid var(--rule)',
                            }}
                          >
                            {(['male', 'female'] as const).map((vg) => {
                              const active = chosenVoice === vg;
                              return (
                                <button
                                  key={vg}
                                  type="button"
                                  onClick={() =>
                                    setVoiceByPersona((prev) => ({ ...prev, [p.id]: vg }))
                                  }
                                  style={{
                                    padding: '0.4rem 0.65rem',
                                    borderRadius: '8px',
                                    border: 'none',
                                    backgroundColor: active ? 'var(--surface)' : 'transparent',
                                    color: active ? 'var(--ink)' : 'var(--ink-muted)',
                                    boxShadow: active ? '0 1px 3px rgba(15, 23, 42, 0.08)' : 'none',
                                    cursor: 'pointer',
                                    textAlign: 'center',
                                    fontSize: '0.78rem',
                                    fontWeight: active ? 700 : 500,
                                  }}
                                >
                                  {vg === 'male'
                                    ? t.sprechen.daily.voiceMale
                                    : t.sprechen.daily.voiceFemale}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={dailyBusy}
                          onClick={() => {
                            setFocusTopic(null);
                            setSetupModalPersona(p);
                            setSetupStep(1);
                          }}
                          style={{
                            width: '100%',
                            padding: '0.75rem 1rem',
                            borderRadius: '10px',
                            border: 'none',
                            backgroundColor: p.theme_color,
                            color: '#FFFFFF',
                            fontWeight: 700,
                            fontSize: '0.9rem',
                            cursor: 'pointer',
                          }}
                        >
                          {dailyBusy
                            ? '...'
                            : `${p.name} ${t.sprechen.daily.startWithPersonaBtn}`}
                        </button>
                      </article>
                    );
                  })}
                </div>
              )}

              {/* 2-Step Goal & CEFR Level Modal (Compact iOS Bottom Sheet inside Telegram Mini App) */}
              {setupModalPersona && (
                isMiniApp ? (
                  <div
                    role="dialog"
                    aria-modal="true"
                    aria-label={
                      setupStep === 1
                        ? t.sprechen.daily.setupGoalTitle
                        : t.sprechen.daily.setupLevelTitle
                    }
                    className="tma-sheet-overlay"
                    onClick={(e) => {
                      if (e.target === e.currentTarget && !dailyBusy) {
                        setSetupModalPersona(null);
                      }
                    }}
                  >
                    <div className="tma-sheet-card">
                      <span className="tma-sheet-grabber" aria-hidden="true" />

                      <div className="tma-sheet-head">
                        <PersonaAvatar
                          avatarKey={setupModalPersona.avatar_key}
                          name={setupModalPersona.name}
                          size={44}
                          accentColor={setupModalPersona.theme_color}
                          tintColor={setupModalPersona.tint_color}
                          animated
                        />
                        <div className="tma-sheet-head-meta">
                          <strong>
                            {setupStep === 1
                              ? t.sprechen.daily.setupGoalTitle
                              : topicName(focusTopic, locale, t.sprechen.daily.setupLevelTitle)}
                          </strong>
                          <span>
                            {setupModalPersona.name} ·{' '}
                            {setupStep === 1
                              ? t.sprechen.daily.setupGoalSubtitle
                              : t.sprechen.daily.setupLevelNote}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="tma-sheet-close"
                          aria-label="Yopish"
                          disabled={dailyBusy}
                          onClick={() => {
                            haptic.select();
                            setSetupModalPersona(null);
                          }}
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                            <line x1="18" y1="6" x2="6" y2="18" />
                            <line x1="6" y1="6" x2="18" y2="18" />
                          </svg>
                        </button>
                      </div>

                      {setupStep === 1 ? (
                        <div className="tma-ios-group">
                          {(
                            [
                              {
                                id: 'mission' as const,
                                num: '01',
                                title: t.sprechen.daily.modeMissionTitle,
                                sub: t.sprechen.daily.modeMissionSub,
                                color: '#2563EB',
                              },
                              {
                                id: 'free_chat' as const,
                                num: '02',
                                title: t.sprechen.daily.modeFreeChatTitle,
                                sub: t.sprechen.daily.modeFreeChatSub,
                                color: '#D97706',
                              },
                              {
                                id: 'grammar_topic' as const,
                                num: '03',
                                title: t.sprechen.daily.modeGrammarTitle,
                                sub: t.sprechen.daily.modeGrammarSub,
                                color: '#1B204A',
                              },
                              {
                                id: 'exam_prep' as const,
                                num: '04',
                                title: t.sprechen.daily.modeExamPrepTitle,
                                sub: t.sprechen.daily.modeExamPrepSub,
                                color: '#F05545',
                              },
                            ]
                          ).map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              className="tma-ios-row tma-sheet-mode-row"
                              onClick={() => {
                                haptic.select();
                                setFocusTopic(null);
                                setSelectedDialogueMode(item.id);
                                setSetupStep(2);
                              }}
                            >
                              <span className="tma-ios-row-left">
                                <span
                                  className="tma-ios-icon-box font-mono"
                                  style={{
                                    background: item.color,
                                    color: '#FFFFFF',
                                    fontSize: '0.74rem',
                                    fontWeight: 800,
                                    width: '34px',
                                    height: '34px',
                                  }}
                                >
                                  {item.num}
                                </span>
                                <span className="tma-sheet-row-text">
                                  <strong>{item.title}</strong>
                                  <span>{item.sub}</span>
                                </span>
                              </span>
                              <span className="tma-ios-row-value" aria-hidden="true">
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M9 18l6-6-6-6" />
                                </svg>
                              </span>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <>
                          <div className="tma-ios-group">
                            {(
                              [
                                {
                                  lvl: 'A1' as const,
                                  title: locale === 'ru' ? 'A1 · Начальный' : locale === 'de' ? 'A1 · Anfänger' : 'A1 · Boshlang‘ich',
                                  target: 'A2',
                                },
                                {
                                  lvl: 'A2' as const,
                                  title: locale === 'ru' ? 'A2 · Элементарный' : locale === 'de' ? 'A2 · Grundlagen' : 'A2 · Elementar',
                                  target: 'B1',
                                },
                                {
                                  lvl: 'B1' as const,
                                  title: locale === 'ru' ? 'B1 · Средний' : locale === 'de' ? 'B1 · Mittelstufe' : 'B1 · O‘rta',
                                  target: 'B2',
                                },
                                {
                                  lvl: 'B2' as const,
                                  title: locale === 'ru' ? 'B2 · Выше среднего' : locale === 'de' ? 'B2 · Fortgeschritten' : 'B2 · Yuqori O‘rta',
                                  target: 'C1',
                                },
                                {
                                  lvl: 'C1' as const,
                                  title: locale === 'ru' ? 'C1 · Продвинутый' : locale === 'de' ? 'C1 · Kompetent' : 'C1 · Mukammal',
                                  target: 'C1+',
                                },
                              ]
                            ).map((item) => {
                              const active = selectedLearnerLevel === item.lvl;
                              return (
                                <button
                                  key={item.lvl}
                                  type="button"
                                  disabled={dailyBusy}
                                  aria-pressed={active}
                                  className={`tma-ios-row tma-sheet-level-row${active ? ' is-selected' : ''}`}
                                  onClick={() => {
                                    haptic.select();
                                    setSelectedLearnerLevel(item.lvl);
                                  }}
                                >
                                  <span className="tma-ios-row-left">
                                    <span className="tma-sheet-lvl-badge font-mono">
                                      {item.lvl}
                                    </span>
                                    <span className="tma-ios-row-label">{item.title}</span>
                                  </span>
                                  <span className="tma-ios-row-value font-mono" style={{ fontSize: '0.72rem' }}>
                                    → {item.target}
                                    <span className="tma-onboarding-radio" aria-hidden="true" />
                                  </span>
                                </button>
                              );
                            })}
                          </div>

                          {dailyError && (
                            <div className="tma-ios-alert is-error" role="alert">
                              <span>{dailyError}</span>
                              {/limit|freemium/i.test(dailyError) && (
                                <>
                                  {' '}
                                  <Link href="/pricing" style={{ color: 'var(--tma-accent)', fontWeight: 700 }}>
                                    {locale === 'ru' ? 'Тарифы →' : locale === 'de' ? 'Tarife →' : 'Tariflar →'}
                                  </Link>
                                </>
                              )}
                            </div>
                          )}

                          <div className="tma-sheet-actions">
                            <button
                              type="button"
                              className="tma-onboarding-primary-btn"
                              style={{ marginTop: 0 }}
                              disabled={dailyBusy}
                              onClick={() => {
                                haptic.impact('medium');
                                void handleStartDailyPersona(setupModalPersona, {
                                  dialogueMode: selectedDialogueMode,
                                  learnerLevel: selectedLearnerLevel,
                                  voiceGender:
                                    voiceByPersona[setupModalPersona.id] ||
                                    (setupModalPersona.default_voice === 'female' ? 'female' : 'male'),
                                  forceNew: true,
                                });
                              }}
                            >
                              {dailyBusy
                                ? locale === 'ru'
                                  ? 'Подготовка...'
                                  : locale === 'de'
                                    ? 'Wird geladen...'
                                    : 'Tayyorlanmoqda...'
                                : locale === 'ru'
                                  ? `Начать (${selectedLearnerLevel}) →`
                                  : locale === 'de'
                                    ? `Starten (${selectedLearnerLevel}) →`
                                    : `Boshlash (${selectedLearnerLevel}) →`}
                            </button>
                            <button
                              type="button"
                              className="tma-ios-text-btn"
                              disabled={dailyBusy}
                              onClick={() => {
                                haptic.select();
                                setDailyError('');
                                setSetupStep(1);
                              }}
                            >
                              {t.sprechen.daily.backBtn}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                ) : (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label={
                    setupStep === 1
                      ? t.sprechen.daily.setupGoalTitle
                      : t.sprechen.daily.setupLevelTitle
                  }
                  className="sw-modal-overlay"
                  onClick={(e) => {
                    if (e.target === e.currentTarget && !dailyBusy) {
                      setSetupModalPersona(null);
                    }
                  }}
                >
                  <div className="sw-modal-card stack-sm" style={{ padding: '1.35rem 1.5rem' }}>
                    {setupStep === 1 ? (
                      <>
                        <div className="stack-xs" style={{ textAlign: 'center', alignItems: 'center' }}>
                          <PersonaAvatar
                            avatarKey={setupModalPersona.avatar_key}
                            name={setupModalPersona.name}
                            size={60}
                            accentColor={setupModalPersona.theme_color}
                            tintColor={setupModalPersona.tint_color}
                            animated
                          />
                          <h2 style={{ fontSize: '1.45rem', fontWeight: 700, marginTop: '0.35rem' }}>
                            {t.sprechen.daily.setupGoalTitle}
                          </h2>
                          <p className="small muted">
                            <strong style={{ color: setupModalPersona.theme_color }}>
                              {setupModalPersona.name}
                            </strong>{' '}
                            {t.sprechen.daily.setupGoalSubtitle}
                          </p>
                        </div>

                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',
                            gap: '0.85rem',
                          }}
                        >
                          {(
                            [
                              {
                                id: 'grammar_topic' as const,
                                title: t.sprechen.daily.modeGrammarTitle,
                                sub: t.sprechen.daily.modeGrammarSub,
                                badge: t.sprechen.daily.modeGrammarBadge,
                                color: 'var(--ink)',
                                bg: 'var(--surface-alt)',
                              },
                              {
                                id: 'mission' as const,
                                title: t.sprechen.daily.modeMissionTitle,
                                sub: t.sprechen.daily.modeMissionSub,
                                badge: t.sprechen.daily.modeMissionBadge,
                                color: '#2563EB',
                                bg: '#EFF6FF',
                              },
                              {
                                id: 'exam_prep' as const,
                                title: t.sprechen.daily.modeExamPrepTitle,
                                sub: t.sprechen.daily.modeExamPrepSub,
                                badge: t.sprechen.daily.modeExamPrepBadge,
                                color: '#DC2626',
                                bg: '#FEF2F2',
                              },
                              {
                                id: 'free_chat' as const,
                                title: t.sprechen.daily.modeFreeChatTitle,
                                sub: t.sprechen.daily.modeFreeChatSub,
                                badge: t.sprechen.daily.modeFreeChatBadge,
                                color: '#D97706',
                                bg: '#FFFBEB',
                              },
                            ]
                          ).map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                setFocusTopic(null);
                                setSelectedDialogueMode(item.id);
                                setSetupStep(2);
                              }}
                              style={{
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                textAlign: 'center',
                                gap: '0.45rem',
                                padding: '1.15rem 0.9rem',
                                borderRadius: '14px',
                                border: `1.5px solid ${item.color}40`,
                                backgroundColor: item.bg,
                                cursor: 'pointer',
                              }}
                            >
                              <span
                                style={{
                                  width: '40px',
                                  height: '40px',
                                  borderRadius: '10px',
                                  backgroundColor: item.color,
                                  color: '#FFFFFF',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontWeight: 700,
                                  fontSize: '0.85rem',
                                }}
                              >
                                {item.id === 'mission'
                                  ? '01'
                                  : item.id === 'free_chat'
                                  ? '02'
                                  : item.id === 'grammar_topic'
                                  ? '03'
                                  : '04'}
                              </span>
                              <strong style={{ color: item.color, fontSize: '0.98rem' }}>
                                {item.title}
                              </strong>
                              <span className="xs muted">{item.sub}</span>
                              <span
                                className="font-mono"
                                style={{
                                  fontSize: '0.7rem',
                                  fontWeight: 600,
                                  padding: '0.2rem 0.6rem',
                                  borderRadius: '999px',
                                  backgroundColor: '#FFFFFF',
                                  color: item.color,
                                }}
                              >
                                {item.badge}
                              </span>
                            </button>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() => setSetupModalPersona(null)}
                          className="btn btn-outline"
                          style={{ width: '100%', borderRadius: '10px' }}
                        >
                          {t.sprechen.daily.backBtn}
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="stack-xs" style={{ textAlign: 'center' }}>
                          <h2 style={{ fontSize: '1.45rem', fontWeight: 700 }}>
                            {topicName(focusTopic, locale, t.sprechen.daily.setupLevelTitle)}
                          </h2>
                          <div
                            style={{
                              padding: '0.75rem 1rem',
                              borderRadius: '12px',
                              backgroundColor: '#EFF6FF',
                              border: '1px solid #BFDBFE',
                              color: '#1E3A8A',
                              fontSize: '0.84rem',
                              lineHeight: 1.45,
                            }}
                          >
                            {t.sprechen.daily.setupLevelNote}
                          </div>
                        </div>

                        <div className="stack-xs">
                          {(
                            [
                              { lvl: 'A1' as const, title: 'A1 — Boshlang‘ich (Beginner)', sub: 'Sodda so‘zlar va iboralar', target: 'A2' },
                              { lvl: 'A2' as const, title: 'A2 — Elementar (Elementary)', sub: 'Kundalik mavzular va oddiy muloqot', target: 'B1' },
                              { lvl: 'B1' as const, title: 'B1 — O‘rta (Intermediate)', sub: 'Mustaqil fikr bildirish va nutq', target: 'B2' },
                              { lvl: 'B2' as const, title: 'B2 — Yuqori O‘rta (Upper-Inter)', sub: 'Erkin va ravon muloqot', target: 'C1' },
                              { lvl: 'C1' as const, title: 'C1 — Mukammal (Advanced)', sub: 'Chuqur akademik va professional nutq', target: 'C1+' },
                            ]
                          ).map((item) => {
                            const active = selectedLearnerLevel === item.lvl;
                            return (
                              <button
                                key={item.lvl}
                                type="button"
                                disabled={dailyBusy}
                                aria-pressed={active}
                                onClick={() => setSelectedLearnerLevel(item.lvl)}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: '0.75rem',
                                  padding: '0.68rem 0.9rem',
                                  borderRadius: '12px',
                                  border: active
                                    ? `2px solid ${setupModalPersona.theme_color}`
                                    : '1.5px solid var(--rule)',
                                  backgroundColor: active ? setupModalPersona.tint_color : 'var(--surface)',
                                  cursor: 'pointer',
                                  textAlign: 'left',
                                  transition: 'border-color 140ms ease, background-color 140ms ease',
                                }}
                              >
                                <div className="stack-xs">
                                  <strong
                                    style={{
                                      fontSize: '0.96rem',
                                      color: active ? setupModalPersona.theme_color : 'var(--ink)',
                                    }}
                                  >
                                    {active ? '✓ ' : ''}
                                    {item.title}
                                  </strong>
                                  <span className="xs muted">{item.sub}</span>
                                </div>
                                <span
                                  className="font-mono"
                                  style={{
                                    fontSize: '0.74rem',
                                    fontWeight: 700,
                                    padding: '0.3rem 0.7rem',
                                    borderRadius: '999px',
                                    backgroundColor: active ? setupModalPersona.theme_color : '#EEF2FF',
                                    color: active ? '#FFFFFF' : '#4338CA',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  {setupModalPersona.name} {t.sprechen.daily.personaReplyLevelPrefix}{' '}
                                  {item.target}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        <div className="stack-xs" style={{ paddingTop: '0.2rem' }}>
                          {dailyError && (
                            <div
                              role="alert"
                              className="stack-xs"
                              style={{
                                padding: '0.75rem 0.95rem',
                                borderRadius: '12px',
                                backgroundColor: '#FFF1F2',
                                border: '1px solid #FDA4AF',
                                color: '#BE123C',
                                fontSize: '0.84rem',
                                fontWeight: 600,
                              }}
                            >
                              <span>{dailyError}</span>
                              {/limit|freemium/i.test(dailyError) && (
                                <Link
                                  href="/pricing"
                                  style={{
                                    color: 'var(--accent)',
                                    fontWeight: 800,
                                    textDecoration: 'underline',
                                  }}
                                >
                                  Standart / Premiumga o‘tish →
                                </Link>
                              )}
                            </div>
                          )}

                          <button
                            type="button"
                            disabled={dailyBusy}
                            onClick={() => {
                              void handleStartDailyPersona(setupModalPersona, {
                                dialogueMode: selectedDialogueMode,
                                learnerLevel: selectedLearnerLevel,
                                voiceGender:
                                  voiceByPersona[setupModalPersona.id] ||
                                  (setupModalPersona.default_voice === 'female' ? 'female' : 'male'),
                                forceNew: true,
                              });
                            }}
                            className="btn btn-primary"
                            style={{
                              width: '100%',
                              minHeight: '52px',
                              borderRadius: '16px',
                              fontSize: '1rem',
                              fontWeight: 800,
                              background: `linear-gradient(135deg, ${setupModalPersona.theme_color} 0%, var(--accent) 100%)`,
                            }}
                          >
                            {dailyBusy
                              ? 'Tayyorlanmoqda...'
                              : `${setupModalPersona.name} bilan suhbatni boshlash (${selectedLearnerLevel}) →`}
                          </button>

                          <button
                            type="button"
                            disabled={dailyBusy}
                            onClick={() => {
                              setDailyError('');
                              setSetupStep(1);
                            }}
                            className="btn btn-outline"
                            style={{ width: '100%', borderRadius: '14px' }}
                          >
                            {t.sprechen.daily.backBtn}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
                )
              )}
            </div>
          )}

          {/* View B: Full-Duplex Gemini Live Audio Single Card (CefrSpeak-style) */}
          {dailySession && dailySession.status === 'in_progress' && (() => {
            const stageState: StageState =
              liveStatus === 'speaking' || dailyAudioPlaying
                ? 'speaking'
                : liveStatus === 'listening'
                ? 'listening'
                : liveStatus === 'connecting' || dailyBusy
                ? 'thinking'
                : 'idle';
            const statusLabel = !dailyCallStarted
              ? 'Boshlash uchun tugmani bosing'
              : liveStatus === 'connecting'
              ? 'Iltimos, kuting...'
              : liveStatus === 'speaking' || dailyAudioPlaying
              ? t.sprechen.daily.statusSpeaking
              : liveStatus === 'listening'
              ? t.sprechen.daily.statusListening
              : dailyBusy
              ? t.sprechen.daily.statusThinking
              : 'Tinglayapman...';
            const currentEmotion = dailySession.persona.default_emotion || 'happy';
            const voiceGender: 'male' | 'female' =
              dailySession.voice_gender === 'female' ? 'female' : 'male';
            const modeLabel =
              dailySession.focus_topic
                ? topicName(dailySession.focus_topic, locale, t.sprechen.daily.modeGrammarTitle)
                : dailySession.dialogue_mode === 'free_chat'
                ? t.sprechen.daily.modeFreeChatTitle
                : dailySession.dialogue_mode === 'grammar_topic'
                ? t.sprechen.daily.modeGrammarTitle
                : dailySession.dialogue_mode === 'exam_prep'
                ? t.sprechen.daily.modeExamPrepTitle
                : t.sprechen.daily.modeMissionTitle;

            const startLiveCall = async () => {
              setDailyError('');
              stopDailySpeech();
              liveClientRef.current?.stop();
              setLiveHistory([]);
              setLiveMicLevel(0);
              setTimeWarningMsg('');
              setLiveStreamingUser('');
              setLiveStreamingModel('');
              setShowCallHelpers(false);
              setDailyElapsedSec(0);
              setDailyCallStarted(true);
              setLiveStatus('connecting');

              const client = new DailyLiveCallClient({
                onStatusChange: (s) => {
                  setLiveStatus(s);
                  if (s !== 'listening') {
                    setLiveMicLevel(0);
                  }
                },
                onReadyMeta: (meta) => {
                  if (meta.max_duration_sec) {
                    setMaxCallSec(meta.max_duration_sec);
                  }
                },
                onTimeWarning: (_secLeft, msg) => {
                  setTimeWarningMsg(msg);
                },
                onTimeLimitReached: (_dur, msg) => {
                  setTimeWarningMsg(msg);
                  setLiveStatus('idle');
                  setLiveMicLevel(0);
                  void handleCompleteDailySession();
                },
                onQuotaExceeded: (msg) => {
                  setDailyError(msg);
                  setDailyCallStarted(false);
                  setLiveStatus('idle');
                  setLiveMicLevel(0);
                  void fetchMyQuota().then(setQuota).catch(() => {});
                },
                onMicLevel: (rms) => {
                  const now = performance.now();
                  if (now - lastMicUpdateRef.current >= 90) {
                    lastMicUpdateRef.current = now;
                    setLiveMicLevel(rms);
                  }
                },
                onUserTranscript: (tx) => setLiveStreamingUser(tx),
                onModelTranscript: (tx) => setLiveStreamingModel(tx),
                onTurnComplete: (userText, modelText) => {
                  setLiveStreamingUser('');
                  setLiveStreamingModel('');
                  setLiveHistory((prev) => {
                    const next = [...prev];
                    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                    if (userText) {
                      next.unshift({ id: `u-${stamp}`, role: 'user', text: userText });
                    }
                    if (modelText) {
                      next.unshift({ id: `m-${stamp}`, role: 'model', text: modelText });
                    }
                    return next.slice(0, 40);
                  });
                },
                onTurnSaved: (payload) => {
                  setDailySession((prev) =>
                    prev
                      ? {
                          ...prev,
                          turn_count: payload.turn_count,
                          xp_earned: payload.xp_earned,
                          used_vocab_words: payload.used_vocab_words,
                        }
                      : prev
                  );
                },
                onError: (msg) => {
                  setDailyError(msg);
                },
              });
              liveClientRef.current = client;
              await client.start(dailySession.session_id, apiLocale);
            };

            return (
              <div
                className="stack-md"
                style={{ maxWidth: '780px', width: '100%', marginInline: 'auto' }}
              >
                {/* Minimal Top Bar: ← Personalar + Single Context Pill */}
                <div className="row-between" style={{ gap: '0.75rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    style={{ borderRadius: '999px', backgroundColor: 'var(--surface)' }}
                    disabled={dailyBusy}
                    onClick={() => {
                      liveClientRef.current?.stop();
                      liveClientRef.current = null;
                      setLiveStatus('idle');
                      setLiveMicLevel(0);
                      stopDailySpeech();
                      setDailyCallStarted(false);
                      setDailyTextOpen(false);
                      setDailySession(null);
                    }}
                  >
                    ← Personalar
                  </button>

                  <div
                    className="tag"
                    style={{
                      backgroundColor: 'var(--surface)',
                      padding: '0.4rem 0.9rem',
                      gap: '0.5rem',
                      fontSize: '0.76rem',
                    }}
                  >
                    <span>Deutsch</span>
                    <span style={{ opacity: 0.4 }}>·</span>
                    <span style={{ color: dailySession.persona.theme_color, fontWeight: 700 }}>
                      {modeLabel}
                    </span>
                    <span style={{ opacity: 0.4 }}>·</span>
                    <span>
                      {dailySession.persona.name} ({dailySession.learner_level}→{dailySession.target_reply_level})
                    </span>
                  </div>
                </div>

                {/* ONE Single Central White Card */}
                <div
                  className="sw-stage-card"
                  style={{
                    maxWidth: '780px',
                    boxShadow: `0 20px 50px rgba(15, 23, 42, 0.06), 0 0 40px ${dailySession.persona.theme_color}14`,
                  }}
                >
                  <AnimatedPersonaStage
                    personaId={dailySession.persona.id}
                    personaName={dailySession.persona.name}
                    roleLabel={dailySession.persona.role}
                    voiceGender={voiceGender}
                    voiceMaleLabel={t.sprechen.daily.voiceMale}
                    voiceFemaleLabel={t.sprechen.daily.voiceFemale}
                    stageState={stageState}
                    emotion={currentEmotion}
                    themeColor={dailySession.persona.theme_color}
                    tintColor={dailySession.persona.tint_color}
                    elapsedSec={dailyElapsedSec}
                    timerLabel={`${t.sprechen.daily.timerLabel} (max ${Math.floor(maxCallSec / 60)}:00)`}
                    statusLabel={statusLabel}
                    showTimer={dailyCallStarted}
                    micLevel={liveStatus === 'listening' ? liveMicLevel : 0}
                  />

                  {timeWarningMsg && (
                    <div
                      role="status"
                      style={{
                        maxWidth: '520px',
                        width: '100%',
                        marginInline: 'auto',
                        padding: '0.6rem 0.9rem',
                        borderRadius: '12px',
                        backgroundColor: 'var(--amber-tint)',
                        border: '1px solid var(--amber)',
                        color: 'var(--amber)',
                        fontSize: '0.82rem',
                        fontWeight: 700,
                        textAlign: 'center',
                      }}
                    >
                      {timeWarningMsg}
                    </div>
                  )}

                  {/* Call-Only Scaffolding Cards (collapsed behind toggle pill for clean focus) */}
                  {dailyCallStarted &&
                    (dailySession.recommended_vocab.length > 0 ||
                      dailySession.fluency_helpers.length > 0) && (
                      <div
                        className="stack-xs"
                        style={{
                          width: '100%',
                          maxWidth: '580px',
                          marginInline: 'auto',
                          alignItems: 'center',
                        }}
                      >
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setShowCallHelpers((prev) => !prev)}
                          style={{
                            borderRadius: '999px',
                            border: '1px solid var(--rule)',
                            backgroundColor: 'var(--surface-alt)',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                          }}
                        >
                          {showCallHelpers
                            ? locale === 'ru'
                              ? 'Скрыть подсказки'
                              : locale === 'de'
                                ? 'Hilfen ausblenden'
                                : 'Yopish'
                            : locale === 'ru'
                              ? `Подсказки (${dailySession.recommended_vocab.length + dailySession.fluency_helpers.length})`
                              : locale === 'de'
                                ? `Hilfen (${dailySession.recommended_vocab.length + dailySession.fluency_helpers.length})`
                                : `Yordamchi so‘zlar (${dailySession.recommended_vocab.length + dailySession.fluency_helpers.length})`}
                        </button>

                        {showCallHelpers && (
                          <div className="stack-sm" style={{ width: '100%' }}>
                            {dailySession.recommended_vocab.length > 0 && (
                              <div
                                className="stack-xs"
                                style={{
                                  padding: '0.8rem 0.95rem',
                                  borderRadius: '14px',
                                  backgroundColor: '#FEF9E7',
                                  border: '1px solid #FDE68A',
                                }}
                              >
                                <div className="row-between" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
                                  <span
                                    className="font-mono"
                                    style={{ fontSize: '0.68rem', fontWeight: 700, color: '#92400E' }}
                                  >
                                    {t.sprechen.daily.vocabCardTitlePrefix} {dailySession.target_reply_level}{' '}
                                    SO‘ZLAR (DEUTSCH)
                                  </span>
                                  <span
                                    className="font-mono"
                                    style={{
                                      fontSize: '0.66rem',
                                      fontWeight: 700,
                                      padding: '0.16rem 0.5rem',
                                      borderRadius: '999px',
                                      backgroundColor: '#FDE68A',
                                      color: '#78350F',
                                    }}
                                  >
                                    {t.sprechen.daily.vocabBonusBadge}
                                  </span>
                                </div>
                                <div className="row-wrap" style={{ gap: '0.4rem' }}>
                                  {dailySession.recommended_vocab.map((item) => {
                                    const used = dailySession.used_vocab_words.includes(item.word);
                                    return (
                                      <button
                                        key={item.word}
                                        type="button"
                                        onClick={() => {
                                          playGermanAudio(item.word, undefined, 0.92);
                                        }}
                                        style={{
                                          padding: '0.32rem 0.68rem',
                                          borderRadius: '10px',
                                          border: used ? '1.5px solid #059669' : '1px solid #FCD34D',
                                          backgroundColor: used ? '#D1FAE5' : '#FFFFFF',
                                          color: used ? '#065F46' : '#78350F',
                                          fontSize: '0.78rem',
                                          cursor: 'pointer',
                                        }}
                                      >
                                        <strong>{used ? `✓ ${item.word}` : item.word}</strong>{' '}
                                        <span style={{ opacity: 0.8 }}>({item.translation})</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {dailySession.fluency_helpers.length > 0 && (
                              <div
                                className="stack-xs"
                                style={{
                                  padding: '0.8rem 0.95rem',
                                  borderRadius: '14px',
                                  backgroundColor: '#F8FAFC',
                                  border: '1px solid #E2E8F0',
                                }}
                              >
                                <span
                                  className="font-mono"
                                  style={{ fontSize: '0.68rem', fontWeight: 700, color: '#3730A3' }}
                                >
                                  {t.sprechen.daily.fluencyHelpersTitle}
                                </span>
                                <div className="row-wrap" style={{ gap: '0.4rem' }}>
                                  {dailySession.fluency_helpers.map((fh) => (
                                    <button
                                      key={fh.de}
                                      type="button"
                                      title={fh.translation}
                                      onClick={() => {
                                        playGermanAudio(fh.de, undefined, 0.94);
                                      }}
                                      style={{
                                        padding: '0.3rem 0.65rem',
                                        borderRadius: '10px',
                                        border: '1px solid #C7D2FE',
                                        backgroundColor: '#EEF2FF',
                                        color: '#312E81',
                                        fontSize: '0.76rem',
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                      }}
                                    >
                                      {fh.de}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                  {/* Single Centered 80px Circular Button (Mic before call → Rose Hang-Up during call) */}
                  {!dailyCallStarted ? (
                    <div className="sw-call-controls">
                      <div className="sw-call-action">
                        <button
                          type="button"
                          disabled={dailyBusy}
                          onClick={() => void startLiveCall()}
                          aria-label="Boshlash uchun bosing"
                          className="sw-call-circle-btn sw-call-circle-mic"
                        >
                          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                            <rect x="9" y="2" width="6" height="12" rx="3" stroke="currentColor" strokeWidth="2.2" />
                            <path d="M5 10v2a7 7 0 0 0 14 0v-2" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                            <line x1="12" y1="19" x2="12" y2="22" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                          </svg>
                        </button>
                        <span className="small" style={{ fontWeight: 700, color: 'var(--ink)' }}>
                          Boshlash uchun bosing
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="stack-sm" style={{ alignItems: 'center' }}>
                      <div className="sw-call-controls">
                        <div className="sw-call-action">
                          <button
                            type="button"
                            disabled={dailyBusy}
                            onClick={handleCompleteDailySession}
                            aria-label={t.sprechen.daily.hangUpLabel}
                            className="sw-call-circle-btn sw-call-circle-hangup"
                          >
                            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                              <path
                                d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"
                                stroke="currentColor"
                                strokeWidth="2.2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                              <line x1="3" y1="3" x2="21" y2="21" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
                            </svg>
                          </button>
                          <span className="xs muted" style={{ fontWeight: 600 }}>
                            {t.sprechen.daily.hangUpLabel}
                          </span>
                        </div>
                      </div>

                      {/* Subtle Optional Text Input Toggle */}
                      {!dailyTextOpen ? (
                        <button
                          type="button"
                          onClick={() => setDailyTextOpen(true)}
                          className="btn btn-ghost btn-sm"
                          style={{ borderRadius: '999px', fontSize: '0.78rem' }}
                        >
                          {t.sprechen.textFallbackToggle}
                        </button>
                      ) : (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const cleaned = dailyInput.trim();
                            if (!cleaned) return;
                            setDailyInput('');
                            if (liveClientRef.current) {
                              liveClientRef.current.sendText(cleaned);
                            } else {
                              void submitDailyTurn(cleaned);
                            }
                          }}
                          className="row-wrap"
                          style={{
                            width: '100%',
                            maxWidth: '580px',
                            gap: '0.5rem',
                            alignItems: 'stretch',
                            paddingTop: '0.25rem',
                          }}
                        >
                          <input
                            type="text"
                            className="input"
                            style={{ flex: '1 1 220px', borderRadius: '12px' }}
                            value={dailyInput}
                            onChange={(e) => setDailyInput(e.target.value)}
                            placeholder="O‘zbekcha yoki nemischa yozing..."
                            disabled={dailyBusy}
                          />
                          <button
                            type="submit"
                            disabled={dailyBusy || !dailyInput.trim()}
                            style={{
                              padding: '0.65rem 1.2rem',
                              borderRadius: '12px',
                              border: 'none',
                              backgroundColor: dailySession.persona.theme_color,
                              color: '#FFFFFF',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            {t.sprechen.daily.sendBtn}
                          </button>
                        </form>
                      )}
                    </div>
                  )}

                  {/* SUHBAT FEEDBACK TARIXI inside the SAME white card */}
                  {dailyCallStarted && (liveHistory.length > 0 || liveStreamingModel || liveStreamingUser) && (
                    <div
                      style={{
                        width: '100%',
                        maxWidth: '580px',
                        marginInline: 'auto',
                        borderTop: '1px solid var(--rule)',
                        paddingTop: '1.25rem',
                      }}
                      className="stack-sm"
                    >
                      <div className="row-between">
                        <span className="kicker">{t.sprechen.daily.feedbackHistoryTitle}</span>
                        {dailySession.xp_earned > 0 && (
                          <span className="tag tag-accent font-mono">+{dailySession.xp_earned} XP</span>
                        )}
                      </div>

                      <div
                        className="stack-xs"
                        style={{ maxHeight: '280px', overflowY: 'auto', paddingRight: '0.25rem' }}
                      >
                        {liveStreamingModel && (
                          <div
                            className="stack-xs"
                            style={{
                              padding: '0.85rem 1rem',
                              borderRadius: '16px',
                              backgroundColor: '#EEF2FF',
                              border: '1px solid #C7D2FE',
                            }}
                          >
                            <span className="xs" style={{ fontWeight: 700, color: dailySession.persona.theme_color }}>
                              {dailySession.persona.name} AI Feedback
                            </span>
                            <p className="small" style={{ color: '#0F172A', lineHeight: 1.55 }}>
                              {liveStreamingModel}
                            </p>
                          </div>
                        )}

                        {liveStreamingUser && (
                          <div
                            className="stack-xs"
                            style={{
                              padding: '0.75rem 1rem',
                              borderRadius: '14px',
                              backgroundColor: '#F1F5F9',
                              border: '1px solid #CBD5E1',
                            }}
                          >
                            <span className="xs muted" style={{ fontWeight: 700 }}>Siz</span>
                            <p className="small muted">{liveStreamingUser}</p>
                          </div>
                        )}

                        {liveHistory.map((item) => (
                          <div
                            key={item.id}
                            className="stack-xs"
                            style={{
                              padding: '0.9rem 1rem',
                              borderRadius: '16px',
                              backgroundColor: item.role === 'model' ? '#F8FAFC' : '#FFFFFF',
                              border: '1px solid #E2E8F0',
                            }}
                          >
                            <span
                              className="xs"
                              style={{
                                fontWeight: 700,
                                color: item.role === 'model' ? dailySession.persona.theme_color : 'var(--ink-muted)',
                              }}
                            >
                              {item.role === 'model' ? `${dailySession.persona.name} AI Feedback` : 'Siz'}
                            </span>
                            <p className="small" style={{ color: '#0F172A', lineHeight: 1.55 }}>
                              {item.text}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* View C: Daily Mission Completion Summary */}
          {dailySession && dailySession.status === 'completed' && dailySession.summary && (
            <div className="stack-md">
              <DisclaimerBanner />

              <div className="grid-12" style={{ gap: '1.25rem' }}>
                <div className="col-5 panel stack-sm">
                  <span className="kicker kicker-accent">{t.sprechen.daily.summaryTitle}</span>
                  <div className="font-mono" style={{ fontSize: '2.75rem', fontWeight: 600, lineHeight: 1 }}>
                    {dailySession.summary.estimated_band}
                  </div>
                  <p className="font-mono small muted">
                    {dailySession.summary.accuracy_estimate_pct}% · +{dailySession.summary.xp_total} XP ·{' '}
                    {dailySession.summary.streak_days} kun Streak
                  </p>
                  <p className="small">{dailySession.summary.coach_summary}</p>
                  <div className="row-wrap" style={{ paddingTop: '0.5rem' }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => setDailySession(null)}
                    >
                      {t.sprechen.daily.nextPersonaBtn}
                    </button>
                    <Link href="/plan" className="btn btn-outline">
                      {t.sprechen.daily.goToPlanBtn}
                    </Link>
                  </div>
                </div>

                <div className="col-7 panel stack-sm">
                  <span className="kicker">{t.sprechen.daily.savedPhrasesTitle}</span>
                  <div className="stack-xs">
                    {dailySession.summary.saved_phrases.map((sp, idx) => (
                      <div
                        key={idx}
                        className="row-between"
                        style={{
                          padding: '0.7rem 0.85rem',
                          border: '1px solid var(--rule)',
                          borderRadius: '4px',
                          gap: '0.75rem',
                        }}
                      >
                        <div className="stack-xs">
                          <span lang="de" className="small" style={{ fontWeight: 600 }}>
                            {sp.natural_de}
                          </span>
                          <span className="xs muted">{sp.note}</span>
                        </div>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => playGermanAudio(sp.natural_de, undefined, 0.94)}
                        >
                          {t.sprechen.daily.listeningBtn}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* TAB 2: EXAM MODE (MOCK — QA DROP BUTTON REMOVED + 5 EXAM TOPICS)   */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      {activeTab === 'exam' && (
        <div className="stack-lg">
          {/* Exam Topic Selector + Level */}
          <section className="stack-sm">
            <div className="row-between" style={{ gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <span className="kicker">{t.sprechen.examTopicLabel}</span>
              <div className="lang-switch" role="group" aria-label="Level selection">
                {(['A1', 'A2', 'B1', 'B2'] as const).map((lv) => {
                  const count = allExamTopics.filter((tp) => tp.level === lv).length;
                  return (
                    <button
                      key={lv}
                      type="button"
                      className="lang-btn"
                      aria-pressed={level === lv}
                      disabled={sessionActive}
                      onClick={() => {
                        setLevel(lv);
                        const firstMatch = allExamTopics.find((tp) => tp.level === lv);
                        if (firstMatch) setSelectedTopicId(firstMatch.id);
                      }}
                    >
                      {lv} ({count})
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="sw-exam-topic-grid">
              {allExamTopics
                .filter((tp) => tp.level === level)
                .map((tp, idx) => {
                  const isSelected = selectedTopicId === tp.id;
                  return (
                    <button
                      key={tp.id}
                      type="button"
                      disabled={sessionActive}
                      aria-pressed={isSelected}
                      className={`sw-exam-topic-card${tp.isNew ? ' is-new' : ''}${isSelected ? ' is-selected' : ''}`}
                      onClick={() => {
                        setSelectedTopicId(tp.id);
                        setLevel(tp.level);
                      }}
                    >
                      <div className="stack-xs" style={{ width: '100%' }}>
                        <div className="row-between" style={{ alignItems: 'center', gap: '0.4rem' }}>
                          <span
                            className="font-mono xs"
                            style={{
                              fontWeight: 700,
                              opacity: isSelected ? 0.85 : 0.72,
                            }}
                          >
                            MOCK {String(idx + 1).padStart(2, '0')} · {tp.level}
                          </span>
                          <div className="row-wrap" style={{ gap: '0.35rem', alignItems: 'center' }}>
                            {tp.isNew && (
                              <span
                                className="font-mono"
                                style={{
                                  fontSize: '0.6rem',
                                  fontWeight: 800,
                                  padding: '0.1rem 0.42rem',
                                  borderRadius: '4px',
                                  backgroundColor: 'var(--accent)',
                                  color: '#FFFFFF',
                                }}
                              >
                                YANGI
                              </span>
                            )}
                            {isSelected && (
                              <span
                                className="font-mono"
                                style={{
                                  fontSize: '0.6rem',
                                  fontWeight: 800,
                                  padding: '0.1rem 0.42rem',
                                  borderRadius: '4px',
                                  backgroundColor: 'rgba(255, 255, 255, 0.16)',
                                  color: 'inherit',
                                }}
                              >
                                TANLANDI
                              </span>
                            )}
                          </div>
                        </div>

                        <strong className="small" style={{ fontWeight: 800, lineHeight: 1.35 }}>
                          {tp.title}
                        </strong>

                        <span lang="de" className="sw-exam-topic-preview">
                          {tp.introDe}
                        </span>
                      </div>

                      <div
                        className="row-between"
                        style={{
                          width: '100%',
                          paddingTop: '0.6rem',
                          borderTop: isSelected
                            ? '1px solid rgba(255, 255, 255, 0.16)'
                            : '1px solid var(--rule)',
                        }}
                      >
                        <span className="font-mono xs" style={{ opacity: 0.75 }}>
                          Teil 1–3 · AI-imtihonchi
                        </span>
                        <span
                          className="font-mono xs"
                          style={{
                            fontWeight: 700,
                            color: isSelected ? '#F5B7AB' : 'var(--accent)',
                          }}
                        >
                          {isSelected ? 'Faol' : 'Tanlash →'}
                        </span>
                      </div>
                    </button>
                  );
                })}
            </div>

            {/* Structured Teil 1 / Teil 2 / Teil 3 Guide Card */}
            {(() => {
              const activeTopic =
                allExamTopics.find((tp) => tp.id === selectedTopicId) ??
                allExamTopics.find((tp) => tp.level === level) ??
                EXAM_TOPICS[0];
              return (
                <div className="panel stack-sm" style={{ borderLeft: '3px solid var(--accent)' }}>
                  <div className="row-between row-wrap" style={{ gap: '0.5rem', alignItems: 'center' }}>
                    <span className="kicker kicker-accent">
                      {activeTopic.level} · IMTIHON BOSQICHLARI (TEIL 1–{activeTopic.parts.length})
                    </span>
                    <span className="xs font-mono muted">{activeTopic.title}</span>
                  </div>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                      gap: '0.75rem',
                    }}
                  >
                    {activeTopic.parts.map((part) => (
                      <div
                        key={part.label}
                        className="rule-all stack-xs"
                        style={{
                          padding: '0.75rem',
                          borderRadius: '10px',
                          backgroundColor: 'var(--surface-alt)',
                        }}
                      >
                        <div className="row-between" style={{ gap: '0.4rem', alignItems: 'center' }}>
                          <span className="font-mono xs" style={{ fontWeight: 700, color: 'var(--accent)' }}>
                            {part.label}
                          </span>
                          <span className="font-mono xs muted">{part.duration}</span>
                        </div>
                        <strong className="small" style={{ lineHeight: 1.3 }}>
                          {part.title}
                        </strong>
                        <ul style={{ margin: 0, paddingLeft: '1.1rem', display: 'grid', gap: '0.2rem' }}>
                          {part.points.map((pt) => (
                            <li key={pt} className="xs muted" style={{ lineHeight: 1.35 }}>
                              {pt}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
          </section>

          {/* Pre-flight Check & Mode Selector */}
          <section className="grid-12" aria-label={t.sprechen.preflightTitle}>
            <div className="col-7 panel stack-md">
              <div className="row-between rule-b" style={{ paddingBottom: '0.625rem' }}>
                <span className="kicker">{t.sprechen.preflightTitle}</span>
                <span className="xs muted">{t.sprechen.connGood}</span>
              </div>

              <div className="grid-12" style={{ gap: '0.75rem' }}>
                <div className="col-4 stack-xs rule-all" style={{ padding: '0.75rem' }}>
                  <span className="kicker">{t.sprechen.micPermission}</span>
                  <span className="small" style={{ fontWeight: 600 }}>
                    {micLabel}
                  </span>
                </div>
                <div className="col-4 stack-xs rule-all" style={{ padding: '0.75rem' }}>
                  <span className="kicker">{t.sprechen.noiseLevel}</span>
                  <span
                    className="small"
                    style={{ fontWeight: 600, color: noiseWarning ? 'var(--accent)' : 'var(--ink)' }}
                  >
                    {noiseWarning ? t.sprechen.noiseHigh : t.sprechen.noiseOk}
                  </span>
                </div>
                <div className="col-4 stack-xs rule-all" style={{ padding: '0.75rem' }}>
                  <span className="kicker">{t.sprechen.connectionLabel}</span>
                  <span className="small" style={{ fontWeight: 600 }}>
                    {t.sprechen.connGood}
                  </span>
                </div>
              </div>

              <AcousticWaveform
                active={testingMic || isListening || sessionActive}
                samples={samples}
                height={72}
                label="Live microphone acoustic waveform"
              />

              <div className="row-wrap sw-mobile-sticky-bar">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={handleMicTest}
                  disabled={evaluating}
                >
                  {testingMic ? t.sprechen.micTestStop : t.sprechen.micTestStart}
                </button>

                {!sessionActive ? (
                  <button type="button" className="btn btn-primary" onClick={handleStartExamSession}>
                    {t.sprechen.startSession}
                  </button>
                ) : (
                  <>
                    {speechSupported && (
                      <button
                        type="button"
                        className={`btn ${isListening ? 'btn-primary' : 'btn-dark'}`}
                        onClick={handleToggleExamVoiceCapture}
                        disabled={examinerThinking || evaluating}
                      >
                        {isListening ? t.sprechen.speakStopBtn : t.sprechen.speakStartBtn}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={handleAdvanceState}
                      disabled={evaluating}
                    >
                      {t.sprechen.advanceState}
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={handleFinishExam}
                      disabled={evaluating}
                    >
                      {evaluating ? t.sprechen.evaluatingSession : t.sprechen.endSession}
                    </button>
                  </>
                )}
              </div>

              {isListening && (
                <div
                  role="status"
                  aria-live="polite"
                  style={{
                    padding: '0.75rem',
                    border: '1px solid var(--accent)',
                    backgroundColor: 'var(--accent-tint)',
                  }}
                >
                  <div className="row-wrap xs" style={{ fontWeight: 600, color: 'var(--accent)' }}>
                    <span className="live-dot" aria-hidden="true" />
                    <span>{t.sprechen.listeningNow}</span>
                  </div>
                  {interimSpeech && (
                    <p lang="de" className="small" style={{ marginTop: '0.35rem' }}>
                      {interimSpeech}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Right 5 cols: Exam Mode vs Practice Mode */}
            <div className="col-5 panel stack-sm">
              <span className="kicker">{t.sprechen.modeSelectLabel}</span>

              <button
                type="button"
                className="stack-xs"
                onClick={() => setMode('exam')}
                aria-pressed={mode === 'exam'}
                style={{
                  textAlign: 'left',
                  padding: '0.875rem',
                  border: `1px solid ${mode === 'exam' ? 'var(--accent)' : 'var(--rule)'}`,
                  backgroundColor: mode === 'exam' ? 'var(--accent-tint)' : 'var(--surface)',
                  cursor: 'pointer',
                }}
              >
                <span className="small" style={{ fontWeight: 600 }}>
                  1. {t.sprechen.modeExam}
                </span>
                <span className="xs muted">{t.sprechen.modeExamDesc}</span>
              </button>

              <button
                type="button"
                className="stack-xs"
                onClick={() => setMode('practice')}
                aria-pressed={mode === 'practice'}
                style={{
                  textAlign: 'left',
                  padding: '0.875rem',
                  border: `1px solid ${mode === 'practice' ? 'var(--accent)' : 'var(--rule)'}`,
                  backgroundColor: mode === 'practice' ? 'var(--accent-tint)' : 'var(--surface)',
                  cursor: 'pointer',
                }}
              >
                <span className="small" style={{ fontWeight: 600 }}>
                  2. {t.sprechen.modePractice}
                </span>
                <span className="xs muted">{t.sprechen.modePracticeDesc}</span>
              </button>

              {mode === 'practice' && practiceHint && (
                <div
                  className="xs"
                  style={{
                    padding: '0.75rem',
                    border: '1px solid var(--rule)',
                    backgroundColor: 'var(--bg)',
                  }}
                >
                  {practiceHint}
                </div>
              )}

              <div className="rule-t row-between" style={{ paddingTop: '0.75rem' }}>
                <span className="kicker">{t.sprechen.timerLabel}</span>
                <span className="font-mono" style={{ fontSize: '1.375rem', fontWeight: 600 }} aria-live="polite">
                  {formatTimer(elapsedSec)}
                </span>
              </div>
            </div>
          </section>

          {/* Examiner State Machine Indicator */}
          <section aria-label="Examiner stages" className="stack-xs">
            <div className="state-machine">
              {STATE_ORDER.map((st, idx) => {
                const currentIdx = STATE_ORDER.indexOf(examinerState);
                const status = !sessionActive
                  ? 'idle'
                  : idx < currentIdx
                    ? 'done'
                    : idx === currentIdx
                      ? 'active'
                      : 'upcoming';

                return (
                  <div key={st} className="state-step" data-status={status}>
                    <span className="kicker">{idx + 1}</span>
                    <span className="small" style={{ fontWeight: 600 }}>
                      {t.sprechen.states[st]}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {errorMsg && (
            <div
              role="alert"
              className="row-between"
              style={{
                padding: '0.75rem 1rem',
                border: '1px solid var(--accent)',
                backgroundColor: 'var(--accent-tint)',
                borderRadius: '10px',
                gap: '0.75rem',
                flexWrap: 'wrap',
                alignItems: 'center',
              }}
            >
              <p className="small" style={{ color: 'var(--accent)', fontWeight: 500, margin: 0 }}>
                {errorMsg}
              </p>
              {/(tugadi|limit|tarif|Standart)/i.test(errorMsg) && (
                <Link href="/pricing" className="btn btn-primary btn-sm">
                  {locale === 'ru'
                    ? 'Смотреть тарифы →'
                    : locale === 'de'
                      ? 'Tarife ansehen →'
                      : 'Tariflarni ko‘rish →'}
                </Link>
              )}
            </div>
          )}

          {/* Live Transcript & Text Input */}
          <section className="panel stack-md" aria-label={t.sprechen.transcriptTitle}>
            <div className="row-between rule-b" style={{ paddingBottom: '0.625rem' }}>
              <span className="kicker">{t.sprechen.transcriptTitle}</span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setTextInputOpen((v) => !v)}
              >
                {t.sprechen.textFallbackToggle}
              </button>
            </div>

            {transcript.length === 0 ? (
              <p className="small muted">{t.sprechen.transcriptEmpty}</p>
            ) : (
              <ul style={{ listStyle: 'none', padding: 0 }} className="stack-sm">
                {transcript.map((line) => (
                  <li
                    key={line.id}
                    className="rule-l"
                    style={{
                      paddingLeft: '0.875rem',
                      borderLeftColor: line.speaker === 'examiner' ? 'var(--ink)' : 'var(--accent)',
                      borderLeftWidth: '2px',
                    }}
                  >
                    <div className="xs muted">
                      <strong>
                        {line.speaker === 'examiner'
                          ? t.sprechen.speakerExaminer
                          : t.sprechen.speakerLearner}
                      </strong>{' '}
                      · <span className="font-mono">{formatTimer(line.tStart)}</span>
                    </div>
                    <p lang="de" className="small" style={{ marginTop: '0.25rem' }}>
                      {line.textDe}
                    </p>
                  </li>
                ))}
              </ul>
            )}

            {examinerThinking && (
              <p className="xs muted" role="status" aria-live="polite">
                {t.sprechen.examinerThinking}
              </p>
            )}

            {textInputOpen && (
              <form onSubmit={handleSendExamText} className="row-wrap rule-t" style={{ paddingTop: '0.875rem' }}>
                <input
                  type="text"
                  lang="de"
                  className="input"
                  style={{ flex: '1 1 240px' }}
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder={t.sprechen.textPlaceholder}
                  aria-label={t.sprechen.textPlaceholder}
                  disabled={!sessionActive || examinerThinking || evaluating}
                />
                <button
                  type="submit"
                  className="btn btn-dark"
                  disabled={!sessionActive || !textInput.trim() || examinerThinking || evaluating}
                >
                  {t.sprechen.sendText}
                </button>
              </form>
            )}
          </section>

          <DisclaimerBanner compact />
        </div>
      )}
    </div>
  );
}

export default function SprechenPage() {
  return (
    <Suspense
      fallback={
        <div className="container stack-md" style={{ paddingTop: '2.5rem', paddingBottom: '3rem' }}>
          <div className="skeleton" style={{ height: '24px', width: '200px' }} />
          <div className="skeleton" style={{ height: '160px', width: '100%' }} />
        </div>
      }
    >
      <SprechenContent />
    </Suspense>
  );
}
