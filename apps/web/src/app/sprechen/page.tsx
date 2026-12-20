'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useI18n } from '@/lib/i18n/context';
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
  sendSprechenReply,
  submitDailySpeakingTurn,
  type CefrLevel,
  type DailyPersona,
  type DailyPersonasOverview,
  type DailySessionState,
} from '@/lib/api';
import { playGermanAudio, stopGermanAudio } from '@/lib/germanTts';
import { AcousticWaveform } from '@/components/AcousticWaveform';
import { AnimatedPersonaStage, type StageState } from '@/components/AnimatedPersonaStage';
import { DisclaimerBanner } from '@/components/DisclaimerBanner';
import { PersonaAvatar } from '@/components/PersonaAvatar';

const STATE_ORDER: ExaminerState[] = ['intro', 'prep', 'speak', 'qa', 'wrap_up'];

const EXAM_TOPICS: Array<{ id: string; level: 'B1' | 'B2'; title: string; introDe: string }> = [
  {
    id: 'ausflug',
    level: 'B1',
    title: 'Wochenendausflug für unsere Deutschgruppe planen',
    introDe:
      'Guten Tag! Willkommen zur B1-Sprechen-Simulation. Heute planen wir gemeinsam einen Wochenendausflug für unsere Deutschgruppe.',
  },
  {
    id: 'abschied',
    level: 'B1',
    title: 'Abschiedsfeier für unsere Kursleiterin organisieren',
    introDe:
      'Guten Tag! Unser Deutschkurs geht bald zu Ende. Planen Sie gemeinsam mit mir eine kleine Überraschungsfeier für unsere Kursleiterin.',
  },
  {
    id: 'gesundheit',
    level: 'B1',
    title: 'Gesund leben im Arbeits- und Studienalltag',
    introDe:
      'Guten Tag! Im heutigen Gespräch sprechen wir über das Thema „Gesund leben trotz Stress“. Welche Rolle spielen Sport und Ernährung für Sie?',
  },
  {
    id: 'homeoffice',
    level: 'B2',
    title: 'Homeoffice vs. Präsenzpflicht im Unternehmen',
    introDe:
      'Guten Tag zur B2-Diskussion! Immer mehr Firmen verlangen wieder mehr Präsenztage im Büro. Wie bewerten Sie Vor- und Nachteile des Homeoffice?',
  },
  {
    id: 'umwelt',
    level: 'B2',
    title: 'Nachhaltige Mobilität in Großstädten fördern',
    introDe:
      'Guten Tag! In unserer B2-Runde geht es heute um umweltfreundlichen Stadtverkehr. Sollten Innenstädte künftig weitgehend autofrei werden?',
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
  const router = useRouter();
  const searchParams = useSearchParams();
  const apiLocale = locale === 'ru' ? 'ru' : locale === 'de' ? 'de' : 'uz';

  const initialModeParam = searchParams.get('mode');
  const initialPersonaParam = searchParams.get('persona');

  const [activeTab, setActiveTab] = useState<'daily' | 'exam'>(
    initialModeParam === 'exam' ? 'exam' : 'daily'
  );
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [speechSupported, setSpeechSupported] = useState(true);

  // ── Daily Mode ("Gaplashish") State ──────────────────────────────────────
  const [overview, setOverview] = useState<DailyPersonasOverview | null>(null);
  const [loadingPersonas, setLoadingPersonas] = useState(true);
  const [cefrFilter, setCefrFilter] = useState<'all' | 'A2–B1' | 'B1' | 'B2'>('all');
  const [selectedMissions, setSelectedMissions] = useState<Record<string, string>>({});
  const [voiceByPersona, setVoiceByPersona] = useState<Record<string, 'male' | 'female'>>({});
  const [setupModalPersona, setSetupModalPersona] = useState<DailyPersona | null>(null);
  const [setupStep, setSetupStep] = useState<1 | 2>(1);
  const [selectedDialogueMode, setSelectedDialogueMode] = useState<
    'mission' | 'free_chat' | 'grammar_topic' | 'exam_prep'
  >('mission');
  const [selectedLearnerLevel, setSelectedLearnerLevel] = useState<'A1' | 'A2' | 'B1' | 'B2' | 'C1'>('B1');
  const [dailySession, setDailySession] = useState<DailySessionState | null>(null);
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
  const [selectedTopicId, setSelectedTopicId] = useState<string>(EXAM_TOPICS[0].id);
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
    () => EXAM_TOPICS.find((tp) => tp.id === selectedTopicId) ?? EXAM_TOPICS[0],
    [selectedTopicId]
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

  const stopDailySpeech = useCallback(() => {
    stopGermanAudio();
    setDailyAudioPlaying(false);
  }, []);

  useEffect(() => {
    engineRef.current = new VoiceSessionEngine();
    dailyEngineRef.current = new VoiceSessionEngine();
    setSpeechSupported(getSpeechRecognitionCtor() !== null);

    return () => {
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

  // Load 8 personas overview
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
  }, [apiLocale]);

  useEffect(() => {
    void loadPersonas();
  }, [loadPersonas]);

  // Sync URL query param mode=exam
  useEffect(() => {
    if (initialModeParam === 'exam') {
      setActiveTab('exam');
    }
  }, [initialModeParam]);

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
          learner_level: opts?.learnerLevel ?? selectedLearnerLevel,
          voice_gender: chosenVoice,
          force_new: opts?.forceNew ?? true,
          locale: apiLocale,
        });
        setSetupModalPersona(null);
        setDailySession(state);
        setDailyElapsedSec(0);
        speakDailyGerman(state.opening_de, state.persona.tts_rate);
      } catch (err) {
        setDailyError(err instanceof Error ? err.message : 'Suhbatni boshlab bo‘lmadi.');
      } finally {
        setDailyBusy(false);
      }
    },
    [apiLocale, selectedDialogueMode, selectedLearnerLevel, selectedMissions, speakDailyGerman, stopDailySpeech, voiceByPersona]
  );

  // Auto-open 2-step setup modal if ?persona=... passed from Main Page
  useEffect(() => {
    if (!initialPersonaParam || !overview || dailySession) return;
    if (autoStartedPersonaRef.current === initialPersonaParam) return;
    const found = overview.personas.find((p) => p.id === initialPersonaParam);
    if (found) {
      autoStartedPersonaRef.current = initialPersonaParam;
      setSetupModalPersona(found);
      setSetupStep(1);
    }
  }, [initialPersonaParam, overview, dailySession]);

  // Daily timer
  useEffect(() => {
    if (!dailySession || dailySession.status !== 'in_progress') return;
    const id = setInterval(() => setDailyElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [dailySession]);

  // Exam timer
  useEffect(() => {
    if (!sessionActive || connection === 'reconnecting') return;
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [sessionActive, connection]);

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
        speakDailyGerman(lastTurn.persona_reply_de, updated.persona.tts_rate);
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
        topic: `${selectedTopic.title} (Goethe/telc ${selectedTopic.level})`,
        learner_text: cleaned,
        history: updatedHistory.map((item) => ({
          speaker: item.speaker,
          text: item.textDe,
        })),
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
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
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
        mode,
        selectedTopic.title,
        transcript,
        elapsedSec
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

      {/* Top Header + Audio Toggle */}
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

      {/* Dual-Mode Swiss Switcher */}
      <div
        role="tablist"
        aria-label="Sprechen mode switcher"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          border: '1px solid var(--rule)',
          borderRadius: '4px',
          overflow: 'hidden',
        }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'daily'}
          onClick={() => {
            stopGermanAudio();
            setActiveTab('daily');
          }}
          className="font-mono small"
          style={{
            padding: '0.85rem 1rem',
            border: 0,
            borderRight: '1px solid var(--rule)',
            backgroundColor: activeTab === 'daily' ? 'var(--ink)' : 'var(--surface)',
            color: activeTab === 'daily' ? 'var(--surface)' : 'var(--ink)',
            fontWeight: 600,
            cursor: 'pointer',
            textAlign: 'left',
          }}
        >
          {t.sprechen.daily.tabDaily}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'exam'}
          onClick={() => {
            stopGermanAudio();
            setActiveTab('exam');
          }}
          className="font-mono small"
          style={{
            padding: '0.85rem 1rem',
            border: 0,
            backgroundColor: activeTab === 'exam' ? 'var(--ink)' : 'var(--surface)',
            color: activeTab === 'exam' ? 'var(--surface)' : 'var(--ink)',
            fontWeight: 600,
            cursor: 'pointer',
            textAlign: 'left',
          }}
        >
          {t.sprechen.daily.tabExam}
        </button>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* TAB 1: DAILY SPRECHEN ("GAPLASHISH" — 8 PERSONAS + MICRO-FEEDBACK) */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      {activeTab === 'daily' && (
        <div className="stack-lg">
          {dailyError && (
            <div
              role="alert"
              className="panel"
              style={{ borderColor: 'var(--accent)', backgroundColor: 'var(--accent-tint)' }}
            >
              <p className="small" style={{ color: 'var(--accent)', fontWeight: 500 }}>
                {dailyError}
              </p>
            </div>
          )}

          {/* View A: 8-Persona Gallery */}
          {!dailySession && (
            <div className="stack-md">
              {/* Filter + Today Stats Bar */}
              <div className="panel row-between" style={{ gap: '1rem' }}>
                <div className="row-wrap" style={{ gap: '0.4rem' }}>
                  {(
                    [
                      { id: 'all', label: t.sprechen.daily.filterAll },
                      { id: 'A2–B1', label: 'A2–B1' },
                      { id: 'B1', label: 'B1' },
                      { id: 'B2', label: 'B2' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      className={cefrFilter === f.id ? 'btn btn-dark btn-sm' : 'btn btn-ghost btn-sm'}
                      onClick={() => setCefrFilter(f.id)}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {overview && (
                  <div className="row-wrap font-mono xs" style={{ gap: '1rem' }}>
                    <span>
                      {t.sprechen.daily.sessionsTodayLabel}:{' '}
                      <strong>
                        {overview.sessions_today}
                        {!overview.is_premium && overview.free_daily_limit > 0
                          ? ` / ${overview.free_daily_limit}`
                          : ''}
                      </strong>
                    </span>
                    <span style={{ color: 'var(--accent)' }}>
                      {t.sprechen.daily.xpTodayLabel}: <strong>+{overview.xp_today} XP</strong>
                    </span>
                  </div>
                )}
              </div>

              {loadingPersonas ? (
                <div className="grid-12" style={{ gap: '1rem' }}>
                  {[1, 2, 3, 4].map((n) => (
                    <div key={n} className="col-6 panel">
                      <div className="skeleton" style={{ height: '140px', width: '100%' }} />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid-12" style={{ gap: '1rem' }}>
                  {filteredPersonas.map((p) => {
                    const activeMissionId = selectedMissions[p.id] || p.missions[0]?.id;
                    const activeMission =
                      p.missions.find((m) => m.id === activeMissionId) || p.missions[0];
                    const chosenVoice: 'male' | 'female' =
                      voiceByPersona[p.id] || (p.default_voice === 'female' ? 'female' : 'male');

                    return (
                      <article
                        key={p.id}
                        className="col-6 panel stack-sm"
                        style={{
                          justifyContent: 'space-between',
                          borderRadius: '14px',
                          border: `1.5px solid ${p.theme_color}35`,
                          backgroundColor: '#FFFFFF',
                          boxShadow: `0 6px 20px ${p.theme_color}12`,
                        }}
                      >
                        <div className="stack-sm">
                          <div className="row-between" style={{ gap: '0.75rem', alignItems: 'flex-start' }}>
                            <div className="row-wrap" style={{ gap: '0.85rem', alignItems: 'center' }}>
                              <PersonaAvatar
                                avatarKey={p.avatar_key}
                                name={p.name}
                                size={60}
                                accentColor={p.theme_color}
                                tintColor={p.tint_color}
                                animated
                              />
                              <div className="stack-xs">
                                <span
                                  className="font-mono"
                                  style={{
                                    fontSize: '0.68rem',
                                    fontWeight: 700,
                                    letterSpacing: '0.06em',
                                    color: p.theme_color,
                                  }}
                                >
                                  {p.mood_kicker || p.cefr_badge}
                                </span>
                                <h2
                                  style={{
                                    fontSize: '1.3rem',
                                    fontWeight: 700,
                                    lineHeight: 1.15,
                                    color: 'var(--ink)',
                                  }}
                                >
                                  {p.name}
                                </h2>
                                <span className="xs muted">
                                  {p.role} · {p.cefr_badge}
                                </span>
                              </div>
                            </div>

                            <span
                              className="font-mono"
                              style={{
                                fontSize: '0.7rem',
                                fontWeight: 700,
                                padding: '0.25rem 0.65rem',
                                borderRadius: '999px',
                                backgroundColor: p.tint_color,
                                color: p.theme_color,
                                border: `1px solid ${p.theme_color}30`,
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {p.feature_badge || p.cefr_badge}
                            </span>
                          </div>

                          <p className="small muted" style={{ lineHeight: 1.45 }}>
                            {p.tagline}
                          </p>

                          {/* Mission Selector inside Persona Card */}
                          <div className="stack-xs" style={{ paddingTop: '0.15rem' }}>
                            <span className="kicker">{t.sprechen.daily.chooseMissionLabel}</span>
                            <div className="row-wrap" style={{ gap: '0.4rem' }}>
                              {p.missions.map((m) => (
                                <button
                                  key={m.id}
                                  type="button"
                                  className={
                                    activeMission?.id === m.id
                                      ? 'btn btn-dark btn-sm'
                                      : 'btn btn-outline btn-sm'
                                  }
                                  onClick={() =>
                                    setSelectedMissions((prev) => ({ ...prev, [p.id]: m.id }))
                                  }
                                >
                                  {m.title}
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Voice Gender Toggle */}
                          <div className="stack-xs" style={{ paddingTop: '0.25rem' }}>
                            <span
                              className="font-mono"
                              style={{
                                fontSize: '0.68rem',
                                letterSpacing: '0.06em',
                                color: 'var(--ink-muted)',
                                fontWeight: 600,
                              }}
                            >
                              {t.sprechen.daily.voiceSelectLabel}
                            </span>
                            <div
                              style={{
                                display: 'grid',
                                gridTemplateColumns: '1fr 1fr',
                                gap: '0.5rem',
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
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '0.5rem',
                                      padding: '0.5rem 0.7rem',
                                      borderRadius: '10px',
                                      border: active
                                        ? `1.5px solid #0F172A`
                                        : '1px solid var(--rule)',
                                      backgroundColor: active ? '#0F172A' : '#F8FAFC',
                                      color: active ? '#FFFFFF' : 'var(--ink)',
                                      cursor: 'pointer',
                                      textAlign: 'left',
                                      fontSize: '0.78rem',
                                      fontWeight: 600,
                                    }}
                                  >
                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                                      <circle
                                        cx="12"
                                        cy="8"
                                        r="4"
                                        stroke={active ? '#FFFFFF' : p.theme_color}
                                        strokeWidth="2"
                                      />
                                      <path
                                        d="M5 20 C5 16 19 16 19 20"
                                        stroke={active ? '#FFFFFF' : p.theme_color}
                                        strokeWidth="2"
                                        strokeLinecap="round"
                                      />
                                    </svg>
                                    <span>
                                      {vg === 'male'
                                        ? t.sprechen.daily.voiceMale
                                        : t.sprechen.daily.voiceFemale}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={dailyBusy}
                          onClick={() => {
                            setSetupModalPersona(p);
                            setSetupStep(1);
                          }}
                          style={{
                            width: '100%',
                            padding: '0.8rem 1rem',
                            borderRadius: '10px',
                            border: 'none',
                            backgroundColor: p.theme_color,
                            color: '#FFFFFF',
                            fontWeight: 700,
                            fontSize: '0.92rem',
                            cursor: 'pointer',
                            boxShadow: `0 4px 12px ${p.theme_color}40`,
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

              {/* 2-Step Goal & CEFR Level Modal */}
              {setupModalPersona && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label={
                    setupStep === 1
                      ? t.sprechen.daily.setupGoalTitle
                      : t.sprechen.daily.setupLevelTitle
                  }
                  style={{
                    position: 'fixed',
                    inset: 0,
                    zIndex: 80,
                    backgroundColor: 'rgba(15, 23, 42, 0.55)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '1rem',
                    overflowY: 'auto',
                  }}
                  onClick={(e) => {
                    if (e.target === e.currentTarget) setSetupModalPersona(null);
                  }}
                >
                  <div
                    className="panel stack-md"
                    style={{
                      maxWidth: '580px',
                      width: '100%',
                      borderRadius: '20px',
                      padding: '1.75rem',
                      backgroundColor: '#FFFFFF',
                      boxShadow: '0 24px 60px rgba(15, 23, 42, 0.25)',
                    }}
                  >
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
                            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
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
                                color: '#7C3AED',
                                bg: '#F5F3FF',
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
                            {t.sprechen.daily.setupLevelTitle}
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
                                onClick={() => {
                                  setSelectedLearnerLevel(item.lvl);
                                  void handleStartDailyPersona(setupModalPersona, {
                                    dialogueMode: selectedDialogueMode,
                                    learnerLevel: item.lvl,
                                    voiceGender:
                                      voiceByPersona[setupModalPersona.id] ||
                                      (setupModalPersona.default_voice === 'female' ? 'female' : 'male'),
                                    forceNew: true,
                                  });
                                }}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: '0.75rem',
                                  padding: '0.85rem 1rem',
                                  borderRadius: '12px',
                                  border: active
                                    ? `2px solid ${setupModalPersona.theme_color}`
                                    : '1px solid var(--rule)',
                                  backgroundColor: active ? setupModalPersona.tint_color : '#FFFFFF',
                                  cursor: 'pointer',
                                  textAlign: 'left',
                                }}
                              >
                                <div className="stack-xs">
                                  <strong
                                    style={{
                                      fontSize: '0.96rem',
                                      color: active ? setupModalPersona.theme_color : 'var(--ink)',
                                    }}
                                  >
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
                                    backgroundColor: '#EEF2FF',
                                    color: '#4338CA',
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

                        <button
                          type="button"
                          onClick={() => setSetupStep(1)}
                          className="btn btn-outline"
                          style={{ width: '100%', borderRadius: '10px' }}
                        >
                          {t.sprechen.daily.backBtn}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* View B: Active Bilingual Stage + Micro-Feedback Conversation */}
          {dailySession && dailySession.status === 'in_progress' && (() => {
            const latestTurn =
              dailySession.turns.length > 0
                ? dailySession.turns[dailySession.turns.length - 1]
                : null;
            const stageState: StageState = dailyAudioPlaying
              ? 'speaking'
              : dailyListening
              ? 'listening'
              : dailyBusy
              ? 'thinking'
              : 'idle';
            const statusLabel =
              stageState === 'speaking'
                ? t.sprechen.daily.statusSpeaking
                : stageState === 'listening'
                ? t.sprechen.daily.statusListening
                : stageState === 'thinking'
                ? t.sprechen.daily.statusThinking
                : t.sprechen.daily.statusReady;
            const currentEmotion =
              latestTurn?.emotion || dailySession.persona.default_emotion || 'happy';
            const currentGermanSpeech = latestTurn
              ? latestTurn.persona_reply_de
              : dailySession.opening_de;
            const currentLocalIntroOrReaction = latestTurn
              ? latestTurn.persona_reaction_local
              : dailySession.opening_intro_local;
            const currentTranslation = latestTurn
              ? latestTurn.persona_reply_translation
              : dailySession.opening_de_translation;
            const currentTransKey = latestTurn ? `turn-${latestTurn.turn_index}` : 'opening';

            return (
              <div className="stack-md">
                {/* Compact Header & Goals Progress */}
                <div
                  className="panel stack-sm"
                  style={{
                    borderRadius: '14px',
                    borderTop: `3px solid ${dailySession.persona.theme_color}`,
                  }}
                >
                  <div className="row-between" style={{ gap: '0.75rem', flexWrap: 'wrap' }}>
                    <div className="row-wrap" style={{ gap: '0.5rem', alignItems: 'center' }}>
                      <span
                        className="tag font-mono"
                        style={{
                          backgroundColor: dailySession.persona.tint_color,
                          color: dailySession.persona.theme_color,
                          borderColor: `${dailySession.persona.theme_color}40`,
                          fontWeight: 700,
                        }}
                      >
                        {dailySession.learner_level} → {dailySession.target_reply_level}
                      </span>
                      <span className="tag font-mono" style={{ borderColor: 'var(--accent)', fontWeight: 700 }}>
                        +{dailySession.xp_earned} XP
                      </span>
                      <span className="font-mono xs muted">
                        {dailySession.turn_count}/{dailySession.max_turns} · {dailySession.mission.title}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={dailyBusy}
                      onClick={() => {
                        stopDailySpeech();
                        setDailySession(null);
                      }}
                    >
                      {t.sprechen.daily.changePersonaBtn}
                    </button>
                  </div>

                  {/* 3 Mission Goals Live Checklist */}
                  <div className="grid-12" style={{ gap: '0.45rem' }}>
                    {dailySession.mission.goals.map((goalText, gIdx) => {
                      const done = dailySession.completed_goals.includes(gIdx);
                      return (
                        <div
                          key={gIdx}
                          className="col-4"
                          style={{
                            padding: '0.45rem 0.65rem',
                            border: `1px solid ${done ? dailySession.persona.theme_color : 'var(--rule)'}`,
                            backgroundColor: done ? dailySession.persona.tint_color : 'var(--surface-alt)',
                            color: done ? dailySession.persona.theme_color : 'var(--ink)',
                            borderRadius: '8px',
                          }}
                        >
                          <span className="font-mono xs" style={{ fontWeight: 600 }}>
                            {done ? '[✓]' : `[${gIdx + 1}]`} {goalText}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Animated Character Stage Centerpiece */}
                <div
                  className="panel stack-md"
                  style={{
                    borderRadius: '18px',
                    padding: '1.5rem 1.25rem',
                    backgroundColor: '#FFFFFF',
                    boxShadow: `0 12px 32px ${dailySession.persona.theme_color}12`,
                  }}
                >
                  <AnimatedPersonaStage
                    personaId={dailySession.persona.id}
                    personaName={dailySession.persona.name}
                    roleLabel={dailySession.persona.role}
                    voiceGender={dailySession.voice_gender === 'female' ? 'female' : 'male'}
                    voiceMaleLabel={t.sprechen.daily.voiceMale}
                    voiceFemaleLabel={t.sprechen.daily.voiceFemale}
                    stageState={stageState}
                    emotion={currentEmotion}
                    themeColor={dailySession.persona.theme_color}
                    tintColor={dailySession.persona.tint_color}
                    elapsedSec={dailyElapsedSec}
                    timerLabel={t.sprechen.daily.timerLabel}
                    statusLabel={statusLabel}
                  />

                  {/* Bilingual Current Turn Bubble: Uzbek Reaction/Intro + Spoken German */}
                  <div
                    className="stack-xs"
                    style={{
                      padding: '1rem 1.15rem',
                      borderRadius: '14px',
                      backgroundColor: dailySession.persona.tint_color,
                      border: `1px solid ${dailySession.persona.theme_color}30`,
                    }}
                  >
                    {currentLocalIntroOrReaction && (
                      <p className="small" style={{ color: '#1E293B', lineHeight: 1.5, fontWeight: 500 }}>
                        {currentLocalIntroOrReaction}
                      </p>
                    )}
                    <div
                      className="row-between"
                      style={{ gap: '0.75rem', alignItems: 'flex-start', paddingTop: '0.25rem' }}
                    >
                      <p
                        lang="de"
                        className="font-serif"
                        style={{ fontSize: '1.12rem', fontWeight: 600, color: '#0F172A', flex: 1 }}
                      >
                        {currentGermanSpeech}
                      </p>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        style={{ whiteSpace: 'nowrap', backgroundColor: '#FFFFFF' }}
                        onClick={() =>
                          speakDailyGerman(currentGermanSpeech, dailySession.persona.tts_rate)
                        }
                      >
                        {t.sprechen.daily.listeningBtn}
                      </button>
                    </div>
                    <div className="row-wrap" style={{ gap: '0.75rem', alignItems: 'center' }}>
                      {currentTranslation && (
                        <button
                          type="button"
                          onClick={() =>
                            setOpenTranslations((prev) => ({
                              ...prev,
                              [currentTransKey]: !prev[currentTransKey],
                            }))
                          }
                          style={{
                            border: 'none',
                            background: 'none',
                            padding: 0,
                            color: dailySession.persona.theme_color,
                            fontSize: '0.78rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            textDecoration: 'underline',
                          }}
                        >
                          {openTranslations[currentTransKey]
                            ? t.sprechen.daily.hideTranslationBtn
                            : t.sprechen.daily.showTranslationBtn}
                        </button>
                      )}
                      {!latestTurn && (
                        <span className="xs muted">{dailySession.opening_hint}</span>
                      )}
                    </div>
                    {openTranslations[currentTransKey] && currentTranslation && (
                      <p
                        className="xs"
                        style={{
                          padding: '0.5rem 0.75rem',
                          borderRadius: '8px',
                          backgroundColor: '#FFFFFF',
                          color: '#334155',
                        }}
                      >
                        {currentTranslation}
                      </p>
                    )}
                  </div>

                  {/* Amber Recommended Target-Level Words Card (+10 XP) */}
                  {dailySession.recommended_vocab.length > 0 && (
                    <div
                      className="stack-xs"
                      style={{
                        padding: '0.9rem 1rem',
                        borderRadius: '14px',
                        backgroundColor: '#FEF9E7',
                        border: '1px solid #FDE68A',
                      }}
                    >
                      <div className="row-between" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
                        <span
                          className="font-mono"
                          style={{ fontSize: '0.72rem', fontWeight: 700, color: '#92400E' }}
                        >
                          {t.sprechen.daily.vocabCardTitlePrefix} {dailySession.target_reply_level}{' '}
                          SO‘ZLAR (DEUTSCH)
                        </span>
                        <span
                          className="font-mono"
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            padding: '0.2rem 0.6rem',
                            borderRadius: '999px',
                            backgroundColor: '#FDE68A',
                            color: '#78350F',
                          }}
                        >
                          {t.sprechen.daily.vocabBonusBadge}
                        </span>
                      </div>
                      <div className="row-wrap" style={{ gap: '0.5rem' }}>
                        {dailySession.recommended_vocab.map((item) => {
                          const used = dailySession.used_vocab_words.includes(item.word);
                          return (
                            <button
                              key={item.word}
                              type="button"
                              onClick={() => {
                                playGermanAudio(item.word, undefined, 0.92);
                                setDailyInput((prev) =>
                                  prev.toLowerCase().includes(item.word.toLowerCase())
                                    ? prev
                                    : `${prev}${prev.trim() ? ' ' : ''}${item.word}`
                                );
                              }}
                              style={{
                                padding: '0.38rem 0.78rem',
                                borderRadius: '999px',
                                border: used ? '1.5px solid #059669' : '1px solid #FCD34D',
                                backgroundColor: used ? '#D1FAE5' : '#FFFFFF',
                                color: used ? '#065F46' : '#78350F',
                                fontSize: '0.82rem',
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

                  {/* Cool Slate Fluency Helpers Card */}
                  {dailySession.fluency_helpers.length > 0 && (
                    <div
                      className="stack-xs"
                      style={{
                        padding: '0.9rem 1rem',
                        borderRadius: '14px',
                        backgroundColor: '#F8FAFC',
                        border: '1px solid #E2E8F0',
                      }}
                    >
                      <span
                        className="font-mono"
                        style={{ fontSize: '0.72rem', fontWeight: 700, color: '#3730A3' }}
                      >
                        {t.sprechen.daily.fluencyHelpersTitle}
                      </span>
                      <div className="row-wrap" style={{ gap: '0.45rem' }}>
                        {dailySession.fluency_helpers.map((fh) => (
                          <button
                            key={fh.de}
                            type="button"
                            title={fh.translation}
                            onClick={() =>
                              setDailyInput((prev) =>
                                prev.trim() ? `${prev} ${fh.de}` : `${fh.de} `
                              )
                            }
                            style={{
                              padding: '0.35rem 0.72rem',
                              borderRadius: '999px',
                              border: '1px solid #CBD5E1',
                              backgroundColor: '#FFFFFF',
                              color: '#1E293B',
                              fontSize: '0.8rem',
                              fontWeight: 500,
                              cursor: 'pointer',
                            }}
                          >
                            {fh.de}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Mission Redemittel Rescue Drawer */}
                  <div className="stack-xs">
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      style={{ alignSelf: 'flex-start' }}
                      onClick={() => setRedemittelOpen((o) => !o)}
                    >
                      {redemittelOpen
                        ? t.sprechen.daily.redemittelCloseBtn
                        : t.sprechen.daily.redemittelBtn}
                    </button>

                    {redemittelOpen && (
                      <div className="stack-xs" style={{ paddingTop: '0.25rem' }}>
                        {dailySession.rescue_redemittel.map((r, idx) => (
                          <div
                            key={idx}
                            className="row-between"
                            style={{
                              padding: '0.6rem 0.8rem',
                              border: '1px solid var(--rule)',
                              backgroundColor: 'var(--surface-alt)',
                              borderRadius: '8px',
                              gap: '0.75rem',
                              flexWrap: 'wrap',
                            }}
                          >
                            <div className="stack-xs" style={{ flex: 1, minWidth: '200px' }}>
                              <span lang="de" className="small" style={{ fontWeight: 600 }}>
                                {r.de}
                              </span>
                              <span className="xs muted">{r.translation}</span>
                            </div>
                            <div className="row-wrap" style={{ gap: '0.4rem' }}>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() => speakDailyGerman(r.de, 0.92)}
                              >
                                {t.sprechen.daily.listeningBtn}
                              </button>
                              <button
                                type="button"
                                className="btn btn-dark btn-sm"
                                onClick={() => {
                                  setDailyInput(r.de);
                                  setRedemittelOpen(false);
                                }}
                              >
                                {t.sprechen.daily.usePhraseBtn}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Voice & Text Reply Controls + Central Red Hang-Up Button */}
                  <div className="stack-sm" style={{ paddingTop: '0.25rem' }}>
                    {dailyListening && (
                      <div className="stack-xs">
                        <AcousticWaveform active samples={dailySamples} height={44} label="Daily voice waveform" />
                        {dailyInterim && (
                          <p lang="de" className="small muted">
                            {dailyInterim}
                          </p>
                        )}
                      </div>
                    )}

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void submitDailyTurn(dailyInput);
                      }}
                      className="row-wrap"
                      style={{ gap: '0.5rem', alignItems: 'stretch' }}
                    >
                      {speechSupported && (
                        <button
                          type="button"
                          className={dailyListening ? 'btn btn-primary' : 'btn btn-dark'}
                          disabled={dailyBusy}
                          onClick={handleToggleDailyVoice}
                          style={{ borderRadius: '10px' }}
                        >
                          {dailyListening
                            ? t.sprechen.daily.micTapToStop
                            : t.sprechen.daily.micTapToSpeak}
                        </button>
                      )}
                      <input
                        type="text"
                        lang="de"
                        className="input"
                        style={{ flex: '1 1 240px', borderRadius: '10px' }}
                        value={dailyInput}
                        onChange={(e) => setDailyInput(e.target.value)}
                        placeholder={t.sprechen.daily.inputPlaceholder}
                        disabled={dailyBusy || dailySession.turn_count >= dailySession.max_turns}
                      />
                      <button
                        type="submit"
                        disabled={
                          dailyBusy ||
                          !dailyInput.trim() ||
                          dailySession.turn_count >= dailySession.max_turns
                        }
                        style={{
                          padding: '0.65rem 1.15rem',
                          borderRadius: '10px',
                          border: 'none',
                          backgroundColor: dailySession.persona.theme_color,
                          color: '#FFFFFF',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {dailyBusy ? '...' : t.sprechen.daily.sendBtn}
                      </button>
                    </form>

                    {/* Red Circular Hang-Up Button */}
                    <div
                      className="stack-xs"
                      style={{ alignItems: 'center', paddingTop: '0.75rem' }}
                    >
                      <button
                        type="button"
                        disabled={dailyBusy}
                        onClick={handleCompleteDailySession}
                        aria-label={t.sprechen.daily.hangUpLabel}
                        style={{
                          width: '62px',
                          height: '62px',
                          borderRadius: '999px',
                          border: 'none',
                          backgroundColor: '#E11D48',
                          color: '#FFFFFF',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          boxShadow: '0 8px 24px rgba(225, 29, 72, 0.35)',
                        }}
                      >
                        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                          <path
                            d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          <line x1="3" y1="3" x2="21" y2="21" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                        </svg>
                      </button>
                      <span className="xs muted">{t.sprechen.daily.hangUpLabel}</span>
                    </div>
                  </div>
                </div>

                {/* SUHBAT FEEDBACK TARIXI */}
                <div className="panel stack-md" style={{ borderRadius: '16px' }}>
                  <span className="kicker">{t.sprechen.daily.feedbackHistoryTitle}</span>

                  {dailySession.turns.length === 0 ? (
                    <div
                      className="stack-xs"
                      style={{
                        padding: '0.9rem 1rem',
                        borderRadius: '12px',
                        backgroundColor: 'var(--surface-alt)',
                        border: '1px solid var(--rule)',
                      }}
                    >
                      <strong className="small" style={{ color: '#4338CA' }}>
                        {dailySession.persona.name} Intro
                      </strong>
                      {dailySession.opening_intro_local && (
                        <p className="small">{dailySession.opening_intro_local}</p>
                      )}
                      <p lang="de" className="small muted">
                        {dailySession.opening_de}
                      </p>
                    </div>
                  ) : (
                    [...dailySession.turns].reverse().map((turn) => (
                      <div key={turn.turn_index} className="stack-sm">
                        {/* Learner Utterance & Micro-Feedback */}
                        <div
                          className="stack-xs"
                          style={{
                            padding: '0.85rem 1rem',
                            border: '1px solid var(--rule)',
                            borderLeft: `3px solid ${dailySession.persona.theme_color}`,
                            borderRadius: '10px',
                          }}
                        >
                          <div className="row-between">
                            <span className="font-mono xs muted">
                              #{turn.turn_index} · {t.sprechen.speakerLearner}
                            </span>
                            <span className="font-mono xs" style={{ color: dailySession.persona.theme_color, fontWeight: 700 }}>
                              +{turn.xp_delta} XP
                            </span>
                          </div>
                          <p lang="de" className="small" style={{ fontWeight: 600 }}>
                            {turn.learner_text_de}
                          </p>

                          <div
                            className="stack-xs"
                            style={{
                              marginTop: '0.35rem',
                              padding: '0.65rem 0.85rem',
                              borderRadius: '8px',
                              backgroundColor: turn.micro_feedback.is_natural
                                ? '#F0FDF4'
                                : 'var(--accent-tint)',
                              border: `1px solid ${
                                turn.micro_feedback.is_natural ? '#BBF7D0' : 'var(--accent)'
                              }`,
                            }}
                          >
                            <div className="row-between" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
                              <span
                                className="font-mono xs"
                                style={{
                                  fontWeight: 700,
                                  color: turn.micro_feedback.is_natural ? '#15803D' : 'var(--accent)',
                                }}
                              >
                                {turn.micro_feedback.is_natural
                                  ? t.sprechen.daily.naturalBadge
                                  : `${t.sprechen.daily.fixBadge}${
                                      turn.micro_feedback.issue_tag
                                        ? ` · ${turn.micro_feedback.issue_tag}`
                                        : ''
                                    }`}
                              </span>
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                onClick={() =>
                                  speakDailyGerman(
                                    turn.micro_feedback.is_natural && turn.micro_feedback.b2_upgrade_de
                                      ? turn.micro_feedback.b2_upgrade_de
                                      : turn.micro_feedback.corrected_de,
                                    0.94
                                  )
                                }
                              >
                                {t.sprechen.daily.listeningBtn}
                              </button>
                            </div>
                            {!turn.micro_feedback.is_natural && (
                              <p lang="de" className="small" style={{ fontWeight: 600 }}>
                                {t.sprechen.daily.naturalVariantLabel}: {turn.micro_feedback.corrected_de}
                              </p>
                            )}
                            {turn.micro_feedback.is_natural && turn.micro_feedback.b2_upgrade_de && (
                              <p lang="de" className="small" style={{ fontWeight: 500 }}>
                                {t.sprechen.daily.b2UpgradeLabel}: {turn.micro_feedback.b2_upgrade_de}
                              </p>
                            )}
                            <p className="xs muted">{turn.micro_feedback.explanation}</p>
                          </div>
                        </div>

                        {/* Bilingual Persona Reply History Item */}
                        <div
                          className="stack-xs"
                          style={{
                            padding: '0.85rem 1rem',
                            borderRadius: '10px',
                            backgroundColor: dailySession.persona.tint_color,
                            border: `1px solid ${dailySession.persona.theme_color}25`,
                          }}
                        >
                          <div className="row-between">
                            <span
                              className="font-mono xs"
                              style={{ color: dailySession.persona.theme_color, fontWeight: 700 }}
                            >
                              {dailySession.persona.name} Feedback
                            </span>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() =>
                                speakDailyGerman(turn.persona_reply_de, dailySession.persona.tts_rate)
                              }
                            >
                              {t.sprechen.daily.listeningBtn}
                            </button>
                          </div>
                          {turn.persona_reaction_local && (
                            <p className="small" style={{ color: '#1E293B' }}>
                              {turn.persona_reaction_local}
                            </p>
                          )}
                          <p lang="de" className="font-serif small" style={{ fontWeight: 600 }}>
                            {turn.persona_reply_de}
                          </p>
                          {turn.persona_reply_translation && (
                            <p className="xs muted">{turn.persona_reply_translation}</p>
                          )}
                        </div>
                      </div>
                    ))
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
          <section className="panel stack-sm">
            <div className="row-between" style={{ gap: '0.75rem', flexWrap: 'wrap' }}>
              <span className="kicker">{t.sprechen.examTopicLabel}</span>
              <div className="lang-switch" role="group" aria-label="Level selection">
                {(['B1', 'B2'] as const).map((lv) => (
                  <button
                    key={lv}
                    type="button"
                    className="lang-btn"
                    aria-pressed={level === lv}
                    disabled={sessionActive}
                    onClick={() => {
                      setLevel(lv);
                      const firstMatch = EXAM_TOPICS.find((tp) => tp.level === lv);
                      if (firstMatch) setSelectedTopicId(firstMatch.id);
                    }}
                  >
                    {lv}
                  </button>
                ))}
              </div>
            </div>

            <div className="row-wrap" style={{ gap: '0.5rem' }}>
              {EXAM_TOPICS.map((tp) => (
                <button
                  key={tp.id}
                  type="button"
                  disabled={sessionActive}
                  className={selectedTopicId === tp.id ? 'btn btn-dark btn-sm' : 'btn btn-outline btn-sm'}
                  onClick={() => {
                    setSelectedTopicId(tp.id);
                    setLevel(tp.level);
                  }}
                >
                  [{tp.level}] {tp.title}
                </button>
              ))}
            </div>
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

              <div className="row-wrap">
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
            <p
              role="alert"
              className="small"
              style={{
                color: 'var(--accent)',
                fontWeight: 500,
                padding: '0.75rem 1rem',
                border: '1px solid var(--accent)',
                backgroundColor: 'var(--accent-tint)',
              }}
            >
              {errorMsg}
            </p>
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
