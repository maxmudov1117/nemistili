'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useI18n } from '@/lib/i18n/context';
import { useTelegram } from '@/lib/telegram/context';
import { useVoiceRecorder } from '@/lib/useVoiceRecorder';
import {
  ApiError,
  createPlacementSession,
  fetchLatestPlacementSession,
  fetchPlacementHistory,
  fetchPlacementTrackAudioBlobUrl,
  recordPlacementAudioPlay,
  replyPlacementSprechen,
  submitPlacementSection,
  type PlacementGoal,
  type PlacementHistoryItem,
  type PlacementSectionCode,
  type PlacementSessionState,
} from '@/lib/api';
import { CefrScaleBar } from '@/components/CefrScaleBar';
import { AcousticWaveform } from '@/components/AcousticWaveform';
import { DisclaimerBanner } from '@/components/DisclaimerBanner';
import { playGermanAudio, stopGermanAudio } from '@/lib/germanTts';
import { VoiceSessionEngine } from '@/lib/voiceClient';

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

function formatMMSS(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

const SECTION_LABEL_MAP: Record<PlacementSectionCode, string> = {
  lesen: 'Lesen',
  sprachbausteine: 'Sprachbausteine',
  hoeren: 'Hören',
  schreiben: 'Schreiben',
  sprechen: 'Sprechen',
};

const STEP_INDEX: Record<PlacementSectionCode | 'result', number> = {
  lesen: 0,
  sprachbausteine: 1,
  hoeren: 2,
  schreiben: 3,
  sprechen: 4,
  result: 5,
};

export default function PlacementPage() {
  const router = useRouter();
  const { t, locale, formatDate } = useI18n();
  const { isMiniApp } = useTelegram();
  const apiLocale = locale === 'ru' ? 'ru' : locale === 'de' ? 'de' : 'uz';

  const [loadingInit, setLoadingInit] = useState(true);
  const [session, setSession] = useState<PlacementSessionState | null>(null);
  const [inRunView, setInRunView] = useState(false);
  const [history, setHistory] = useState<PlacementHistoryItem[]>([]);
  const [goal, setGoal] = useState<PlacementGoal>('unknown');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [tierNotice, setTierNotice] = useState('');

  // Telemetry per active section
  const sectionStartedAtRef = useRef<number>(Date.now());
  const tabSwitchesRef = useRef<number>(0);

  // Objective answers (Lesen, Sprachbausteine, Hören)
  const [lesenAnswers, setLesenAnswers] = useState<Record<string, string>>({});
  const [sbAnswers, setSbAnswers] = useState<Record<string, string>>({});
  const [hoerenAnswers, setHoerenAnswers] = useState<Record<string, string>>({});

  // Hören prep countdown & playback state
  const [prepTimers, setPrepTimers] = useState<Record<string, number>>({});
  const [prepReady, setPrepReady] = useState<Record<string, boolean>>({});
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);
  const [audioLoadingTrackId, setAudioLoadingTrackId] = useState<string | null>(null);
  const hoerenAudioRef = useRef<HTMLAudioElement | null>(null);
  const hoerenBlobUrlsRef = useRef<Record<string, string>>({});

  // Schreiben
  const [schreibenText, setSchreibenText] = useState('');
  const [schreibenRemainingSec, setSchreibenRemainingSec] = useState(300);

  // Sprechen (real mic + Web Speech API + interactive Part B)
  const engineRef = useRef<VoiceSessionEngine | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const [micPermission, setMicPermission] = useState<'unknown' | 'granted' | 'denied'>('unknown');
  const [speechSupported, setSpeechSupported] = useState(true);
  const [micSamples, setMicSamples] = useState<Float32Array | null>(null);
  const [recordingTarget, setRecordingTarget] = useState<'part_a' | 'part_b' | null>(null);
  const [partATranscript, setPartATranscript] = useState('');
  const [partBDraft, setPartBDraft] = useState('');
  const [interimSpeech, setInterimSpeech] = useState('');
  const [spokenSec, setSpokenSec] = useState(0);
  const [dialogueTurns, setDialogueTurns] = useState<
    Array<{ speaker: 'examiner' | 'learner'; text: string; timestamp_sec: number }>
  >([]);
  const [examinerBusy, setExaminerBusy] = useState(false);
  const recorderTargetRef = useRef<'part_a' | 'part_b' | null>(null);
  const placementSttRecorder = useVoiceRecorder({
    language: 'de',
    onTranscript: (text) => {
      if (!text.trim()) return;
      if (recorderTargetRef.current === 'part_a') {
        setPartATranscript((prev) => `${prev} ${text}`.trim());
      } else if (recorderTargetRef.current === 'part_b') {
        setPartBDraft((prev) => `${prev} ${text}`.trim());
      }
    },
    onError: (msg) => setErrorMsg(msg),
  });

  // Result item review toggle
  const [showReview, setShowReview] = useState(false);

  const stopHoerenAudio = useCallback(() => {
    if (hoerenAudioRef.current) {
      try {
        hoerenAudioRef.current.pause();
        hoerenAudioRef.current.src = '';
      } catch {
        // ignore cleanup error
      }
      hoerenAudioRef.current = null;
    }
    setPlayingTrackId(null);
  }, []);

  const stopRecording = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    setRecordingTarget(null);
    setInterimSpeech('');
  }, []);

  const handleApiFailure = useCallback(
    (err: unknown, fallback: string) => {
      if (err instanceof ApiError && err.status === 401) {
        router.replace('/auth?next=%2Fplacement');
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : fallback);
    },
    [router]
  );

  // Initial load: fetch latest active/completed session & user history
  useEffect(() => {
    let active = true;
    engineRef.current = new VoiceSessionEngine();
    setSpeechSupported(
      getSpeechRecognitionCtor() !== null ||
        (typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia))
    );

    (async () => {
      try {
        const [latestRes, histRes] = await Promise.allSettled([
          fetchLatestPlacementSession(),
          fetchPlacementHistory(),
        ]);
        if (!active) return;

        if (histRes.status === 'fulfilled') {
          setHistory(histRes.value);
        }
        if (latestRes.status === 'fulfilled') {
          const latest = latestRes.value;
          setSession(latest);
          if (latest.status === 'completed') {
            setInRunView(false);
          }
        }
      } catch (err) {
        if (active) handleApiFailure(err, 'Ma’lumotlarni yuklab bo‘lmadi.');
      } finally {
        if (active) setLoadingInit(false);
      }
    })();

    return () => {
      active = false;
      stopGermanAudio();
      stopHoerenAudio();
      stopRecording();
      engineRef.current?.stop();
      Object.values(hoerenBlobUrlsRef.current).forEach((u) => URL.revokeObjectURL(u));
      hoerenBlobUrlsRef.current = {};
    };
  }, [handleApiFailure, stopHoerenAudio, stopRecording]);

  // Reset section timer & visibility counter whenever current_section changes
  useEffect(() => {
    sectionStartedAtRef.current = Date.now();
    tabSwitchesRef.current = 0;
    setErrorMsg('');

    const onVisChange = () => {
      if (document.visibilityState === 'hidden') {
        tabSwitchesRef.current += 1;
      }
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => document.removeEventListener('visibilitychange', onVisChange);
  }, [session?.current_section, session?.session_id]);

  // Initialize Hören prep timers & Sprechen starter prompt when Stage 2 unlocks
  useEffect(() => {
    if (!session?.stage2) return;
    const tracks = session.stage2.hoeren.tracks;
    setPrepTimers((prev) => {
      const next = { ...prev };
      tracks.forEach((tr) => {
        if (next[tr.track_id] === undefined) {
          next[tr.track_id] = tr.prep_seconds;
        }
      });
      return next;
    });
    if (session.current_section === 'sprechen' && dialogueTurns.length === 0) {
      setDialogueTurns([
        {
          speaker: 'examiner',
          text: session.stage2.sprechen.part_b.starter_examiner_de,
          timestamp_sec: 0,
        },
      ]);
    }
  }, [session?.stage2, session?.current_section, dialogueTurns.length]);

  // Tick Hören prep countdowns while on Hören step
  useEffect(() => {
    if (!inRunView || session?.current_section !== 'hoeren' || !session.stage2) return;
    const id = setInterval(() => {
      setPrepTimers((prev) => {
        let changed = false;
        const next: Record<string, number> = { ...prev };
        for (const [k, v] of Object.entries(next)) {
          if (v > 0) {
            next[k] = v - 1;
            changed = true;
            if (next[k] === 0) {
              setPrepReady((r) => ({ ...r, [k]: true }));
            }
          }
        }
        return changed ? next : prev;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [inRunView, session?.current_section, session?.stage2]);

  // Tick Schreiben countdown timer
  useEffect(() => {
    if (!inRunView || session?.current_section !== 'schreiben' || !session.stage2) return;
    setSchreibenRemainingSec(session.stage2.schreiben.time_limit_seconds);
    const id = setInterval(() => {
      setSchreibenRemainingSec((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [inRunView, session?.current_section, session?.stage2]);

  // Tick real Sprechen recording duration ONLY while actively recording
  useEffect(() => {
    if (!recordingTarget) return;
    const id = setInterval(() => {
      setSpokenSec((s) => s + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [recordingTarget]);

  const resetLocalInputs = () => {
    setLesenAnswers({});
    setSbAnswers({});
    setHoerenAnswers({});
    setPrepTimers({});
    setPrepReady({});
    setSchreibenText('');
    setPartATranscript('');
    setPartBDraft('');
    setDialogueTurns([]);
    setSpokenSec(0);
    setTierNotice('');
    setShowReview(false);
    stopHoerenAudio();
    stopRecording();
    stopGermanAudio();
  };

  const handleStartNew = async (forceNew: boolean) => {
    setSubmitting(true);
    setErrorMsg('');
    try {
      resetLocalInputs();
      const created = await createPlacementSession(goal, forceNew);
      setSession(created);
      setInRunView(true);
    } catch (err) {
      handleApiFailure(err, 'Sessiyani boshlab bo‘lmadi.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResumeActive = () => {
    if (!session) return;
    setErrorMsg('');
    setInRunView(true);
  };

  const handlePlayHoerenTrack = async (trackId: string) => {
    if (!session || playingTrackId || audioLoadingTrackId) return;
    setErrorMsg('');
    setAudioLoadingTrackId(trackId);
    try {
      const playRes = await recordPlacementAudioPlay(session.session_id, trackId);
      setSession((prev) =>
        prev
          ? {
              ...prev,
              replays_used: { ...prev.replays_used, [trackId]: playRes.replays_used },
            }
          : prev
      );

      let blobUrl = hoerenBlobUrlsRef.current[trackId];
      if (!blobUrl) {
        blobUrl = await fetchPlacementTrackAudioBlobUrl(session.session_id, trackId);
        hoerenBlobUrlsRef.current[trackId] = blobUrl;
      }

      stopHoerenAudio();
      const audio = new Audio(blobUrl);
      hoerenAudioRef.current = audio;
      setPlayingTrackId(trackId);
      audio.onended = () => {
        if (hoerenAudioRef.current === audio) hoerenAudioRef.current = null;
        setPlayingTrackId(null);
      };
      audio.onerror = () => {
        if (hoerenAudioRef.current === audio) hoerenAudioRef.current = null;
        setPlayingTrackId(null);
        setErrorMsg('Audio oqimini ijro etishda xatolik yuz berdi.');
      };
      await audio.play();
    } catch (err) {
      setPlayingTrackId(null);
      handleApiFailure(err, 'Audioni ijro etib bo‘lmadi.');
    } finally {
      setAudioLoadingTrackId(null);
    }
  };

  const handleCheckMic = async () => {
    setErrorMsg('');
    const engine = engineRef.current;
    if (!engine) return;
    const status = await engine.requestMicAndStartAnalyser((samples) => {
      setMicSamples(samples);
    });
    setMicPermission(status);
  };

  const toggleRecording = async (target: 'part_a' | 'part_b') => {
    const Ctor = getSpeechRecognitionCtor();
    const useMediaRecorder = isMiniApp || !Ctor;

    if (useMediaRecorder) {
      if (placementSttRecorder.recording) {
        setRecordingTarget(null);
        setInterimSpeech('Ovoz matnga o‘girilmoqda...');
        await placementSttRecorder.stopAndTranscribe();
        setInterimSpeech('');
        return;
      }
      stopRecording();
      setErrorMsg('');
      recorderTargetRef.current = target;
      const started = await placementSttRecorder.startRecording();
      if (started) {
        setRecordingTarget(target);
        setMicPermission('granted');
        setInterimSpeech('Eshitilmoqda... (to‘xtatish uchun yana bosing)');
      }
      return;
    }

    if (recordingTarget === target) {
      stopRecording();
      return;
    }
    stopRecording();
    setErrorMsg('');

    if (micPermission === 'unknown' && engineRef.current) {
      const status = await engineRef.current.requestMicAndStartAnalyser((samples) => {
        setMicSamples(samples);
      });
      setMicPermission(status);
      if (status === 'denied') return;
    }
    if (micPermission === 'denied') return;

    if (!Ctor) {
      setSpeechSupported(false);
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = 'de-DE';
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (event) => {
        let finalChunk = '';
        let interimChunk = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const txt = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) {
            finalChunk += `${txt} `;
          } else {
            interimChunk += txt;
          }
        }
        if (finalChunk.trim()) {
          if (target === 'part_a') {
            setPartATranscript((prev) => `${prev} ${finalChunk}`.trim());
          } else {
            setPartBDraft((prev) => `${prev} ${finalChunk}`.trim());
          }
        }
        setInterimSpeech(interimChunk.trim());
      };
      rec.onerror = () => {
        setRecordingTarget(null);
        setInterimSpeech('');
      };
      rec.onend = () => {
        setRecordingTarget(null);
        setInterimSpeech('');
      };
      recognitionRef.current = rec;
      setRecordingTarget(target);
      rec.start();
    } catch {
      setSpeechSupported(false);
      setRecordingTarget(null);
    }
  };

  const handleSendPartBTurn = async () => {
    if (!session || !partBDraft.trim() || examinerBusy) return;
    stopRecording();
    const userText = partBDraft.trim();
    const nextTurns = [
      ...dialogueTurns,
      { speaker: 'learner' as const, text: userText, timestamp_sec: Math.max(10, spokenSec) },
    ];
    setDialogueTurns(nextTurns);
    setPartBDraft('');
    setExaminerBusy(true);
    setErrorMsg('');

    try {
      const res = await replyPlacementSprechen(session.session_id, {
        history: nextTurns.map((turn) => ({
          role: turn.speaker === 'examiner' ? 'assistant' : 'user',
          text: turn.text,
        })),
        user_text: userText,
        locale: apiLocale,
      });
      setDialogueTurns((prev) => [
        ...prev,
        { speaker: 'examiner', text: res.examiner_reply, timestamp_sec: Math.max(15, spokenSec + 4) },
      ]);
      playGermanAudio(res.examiner_reply);
    } catch (err) {
      handleApiFailure(err, 'Imtihonchi javobini olib bo‘lmadi.');
    } finally {
      setExaminerBusy(false);
    }
  };

  const handleSubmitCurrentSection = async () => {
    if (!session || session.current_section === 'result' || submitting) return;
    const sec = session.current_section;
    setSubmitting(true);
    setErrorMsg('');
    stopHoerenAudio();
    stopRecording();
    stopGermanAudio();

    const elapsedMs = Math.max(1000, Date.now() - sectionStartedAtRef.current);
    const tabs = tabSwitchesRef.current;

    try {
      let updated: PlacementSessionState;
      if (sec === 'lesen') {
        updated = await submitPlacementSection(session.session_id, 'lesen', {
          answers: lesenAnswers,
          time_spent_ms: elapsedMs,
          tab_switches: tabs,
          locale: apiLocale,
        });
      } else if (sec === 'sprachbausteine') {
        updated = await submitPlacementSection(session.session_id, 'sprachbausteine', {
          answers: sbAnswers,
          time_spent_ms: elapsedMs,
          tab_switches: tabs,
          locale: apiLocale,
        });
        if (updated.adaptive_tier) {
          setTierNotice(`${t.placement.adaptiveTierBanner}: ${updated.adaptive_tier}`);
        }
      } else if (sec === 'hoeren') {
        updated = await submitPlacementSection(session.session_id, 'hoeren', {
          answers: hoerenAnswers,
          time_spent_ms: elapsedMs,
          tab_switches: tabs,
          locale: apiLocale,
        });
      } else if (sec === 'schreiben') {
        updated = await submitPlacementSection(session.session_id, 'schreiben', {
          text_content: schreibenText,
          time_spent_ms: elapsedMs,
          tab_switches: tabs,
          locale: apiLocale,
        });
      } else {
        const finalDialogue = [...dialogueTurns];
        if (partBDraft.trim()) {
          finalDialogue.push({
            speaker: 'learner',
            text: partBDraft.trim(),
            timestamp_sec: Math.max(15, spokenSec),
          });
        }
        const usingFallback = micPermission !== 'granted' || !speechSupported;
        updated = await submitPlacementSection(session.session_id, 'sprechen', {
          part_a_transcript: partATranscript,
          dialogue_turns: finalDialogue,
          input_mode: usingFallback ? 'text_fallback' : 'voice',
          audio_duration_sec: spokenSec,
          time_spent_ms: elapsedMs,
          tab_switches: tabs,
          locale: apiLocale,
        });
        // Refresh history after completion
        fetchPlacementHistory()
          .then((list) => setHistory(list))
          .catch(() => undefined);
      }
      setSession(updated);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      handleApiFailure(err, 'Bo‘lim javoblarini saqlab bo‘lmadi.');
    } finally {
      setSubmitting(false);
    }
  };

  const schreibenWordCount = useMemo(
    () => schreibenText.trim().split(/\s+/).filter(Boolean).length,
    [schreibenText]
  );

  const steps = [
    t.placement.stepLesen,
    t.placement.stepSprachbausteine,
    t.placement.stepHoren,
    t.placement.stepSchreiben,
    t.placement.stepSprechen,
    t.placement.stepResult,
  ];

  const activeStepIdx = session ? STEP_INDEX[session.current_section] ?? 0 : 0;

  if (loadingInit) {
    return (
      <div className="container stack-md" style={{ paddingTop: '2.5rem', paddingBottom: '3rem' }}>
        <div className="skeleton" style={{ height: '18px', width: '180px' }} />
        <div className="skeleton" style={{ height: '40px', width: '70%' }} />
        <div className="skeleton" style={{ height: '180px', width: '100%' }} />
      </div>
    );
  }

  return (
    <div className="container stack-lg" style={{ paddingTop: '2.25rem', paddingBottom: '3.5rem' }}>
      <header className="stack-xs">
        <span className="kicker kicker-accent">{t.placement.kicker}</span>
        <h1 className="display-title">{t.placement.title}</h1>
        <p className="muted">{t.placement.subtitle}</p>
      </header>

      {errorMsg && (
        <div
          role="alert"
          className="panel"
          style={{ borderColor: 'var(--accent)', backgroundColor: 'var(--accent-tint)' }}
        >
          <p className="small" style={{ color: 'var(--accent)', fontWeight: 500 }}>
            {errorMsg}
          </p>
        </div>
      )}

      {/* Intro / Resume & History Screen */}
      {!inRunView && (
        <div className="stack-lg">
          {session && session.status === 'in_progress' && (
            <section
              className="panel stack-sm"
              style={{ borderColor: 'var(--accent)', backgroundColor: 'var(--accent-tint)' }}
            >
              <div className="row-between">
                <span className="kicker kicker-accent">{t.placement.resumeTitle}</span>
                <span className="tag font-mono">
                  Form {session.variant_code} · {steps[activeStepIdx]}
                </span>
              </div>
              <p className="small">{t.placement.resumeDesc}</p>
              <div className="row-wrap">
                <button type="button" className="btn btn-primary" onClick={handleResumeActive}>
                  {t.placement.resumeBtn}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={submitting}
                  onClick={() => handleStartNew(true)}
                >
                  {t.placement.startBtn}
                </button>
              </div>
            </section>
          )}

          {(!session || session.status !== 'in_progress') && (
            <section className="panel stack-md">
              <div className="stack-xs">
                <label className="label" htmlFor="placement-goal-select">
                  {t.placement.goalLabel}
                </label>
                <div className="row-wrap" id="placement-goal-select">
                  {(
                    [
                      { value: 'unknown', label: t.placement.goalUnknown },
                      { value: 'A2', label: 'A2' },
                      { value: 'B1', label: 'B1' },
                      { value: 'B2', label: 'B2' },
                    ] as const
                  ).map((g) => (
                    <button
                      key={g.value}
                      type="button"
                      className={goal === g.value ? 'btn btn-dark' : 'btn btn-ghost'}
                      onClick={() => setGoal(g.value)}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="row-wrap">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={submitting}
                  onClick={() => handleStartNew(true)}
                >
                  {submitting ? t.placement.submittingBtn : t.placement.startBtn}
                </button>
                {session?.status === 'completed' && session.result && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setInRunView(true)}
                  >
                    {t.placement.stepResult}: {session.result.estimated_cefr}
                  </button>
                )}
              </div>
            </section>
          )}

          {history.length > 0 && (
            <section className="panel stack-sm">
              <span className="kicker">{t.placement.historyTitle}</span>
              <div className="table-wrap table-wrap-cards">
                <table className="swiss-table swiss-table-cards" style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr className="font-mono xs muted" style={{ textAlign: 'left', borderBottom: '1px solid var(--rule)' }}>
                      <th style={{ padding: '0.5rem' }}>Sana</th>
                      <th style={{ padding: '0.5rem' }}>Form / Track</th>
                      <th style={{ padding: '0.5rem' }}>CEFR</th>
                      <th style={{ padding: '0.5rem' }}>Ball</th>
                      <th style={{ padding: '0.5rem' }}>Dual-Gate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((h) => (
                      <tr key={h.session_id} style={{ borderBottom: '1px solid var(--rule)' }}>
                        <td data-label="Sana" className="font-mono small" style={{ padding: '0.5rem' }}>
                          {h.completed_at ? formatDate(h.completed_at) : '—'}
                        </td>
                        <td data-label="Form / Track" className="font-mono small" style={{ padding: '0.5rem' }}>
                          {h.variant_code} · {h.adaptive_tier || 'B1'}
                        </td>
                        <td data-label="CEFR" className="font-mono small" style={{ padding: '0.5rem', fontWeight: 600 }}>
                          {h.estimated_cefr || '—'}
                        </td>
                        <td data-label="Ball" className="font-mono small" style={{ padding: '0.5rem' }}>
                          {h.overall_percent}%
                        </td>
                        <td data-label="Dual-Gate" className="font-mono xs" style={{ padding: '0.5rem' }}>
                          <span className="tag" style={{ borderColor: h.dual_gate_passed ? 'var(--ink)' : 'var(--accent)' }}>
                            {h.dual_gate_passed ? t.placement.gatePassed : t.placement.gateFailed}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {/* Active 6-Step Placement Diagnostic */}
      {inRunView && session && (
        <div className="stack-lg">
          {/* Swiss 6-step responsive horizontal stepper */}
          <ol
            aria-label="Placement diagnostic steps"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))',
              listStyle: 'none',
              padding: 0,
              border: '1px solid var(--rule)',
              backgroundColor: 'var(--surface)',
              borderRadius: '4px',
              overflow: 'hidden',
            }}
          >
            {steps.map((label, idx) => (
              <li
                key={label}
                className="font-mono xs"
                style={{
                  padding: '0.65rem 0.75rem',
                  borderRight: idx < steps.length - 1 ? '1px solid var(--rule)' : 'none',
                  borderBottom: '1px solid var(--rule)',
                  backgroundColor:
                    activeStepIdx === idx
                      ? 'var(--ink)'
                      : activeStepIdx > idx
                        ? 'var(--surface-alt)'
                        : 'var(--surface)',
                  color: activeStepIdx === idx ? 'var(--surface)' : 'var(--ink)',
                }}
              >
                {label}
              </li>
            ))}
          </ol>

          {tierNotice && session.current_section !== 'result' && (
            <div className="panel" style={{ borderColor: 'var(--ink)', backgroundColor: 'var(--surface-alt)' }}>
              <p className="font-mono small">{tierNotice}</p>
            </div>
          )}

          {/* STEP 1: LESEN */}
          {session.current_section === 'lesen' && (
            <section className="panel stack-md" aria-label="Lesen diagnostic">
              <div className="row-between">
                <span className="kicker">
                  {session.stage1.lesen.title_de} · Form {session.variant_code}
                </span>
                <span className="tag font-mono">Teil 1 + Teil 2 · 8 Savol</span>
              </div>

              {/* Teil 1: Globalverstehen / Zuordnung */}
              <div className="stack-sm">
                <h2 className="section-title">{session.stage1.lesen.part1.part_label}</h2>
                <p className="small muted" lang="de">
                  {session.stage1.lesen.part1.instructions_de}
                </p>

                <div
                  className="stack-xs"
                  style={{
                    padding: '0.9rem',
                    backgroundColor: 'var(--surface-alt)',
                    border: '1px solid var(--rule)',
                    borderRadius: '4px',
                  }}
                >
                  {session.stage1.lesen.part1.headings.map((h) => (
                    <p key={h.key} lang="de" className="small">
                      <strong className="font-mono">{h.key}:</strong> {h.text}
                    </p>
                  ))}
                </div>

                {session.stage1.lesen.part1.items.map((item) => (
                  <div
                    key={item.id}
                    className="stack-sm"
                    style={{ padding: '0.9rem', border: '1px solid var(--rule)', borderRadius: '4px' }}
                  >
                    <p lang="de" className="font-serif">
                      {item.text_de}
                    </p>
                    <div className="row-wrap">
                      {session.stage1.lesen.part1.headings.map((h) => {
                        const selected = lesenAnswers[item.id] === h.key;
                        return (
                          <button
                            key={h.key}
                            type="button"
                            className={selected ? 'btn btn-dark' : 'btn btn-ghost'}
                            onClick={() => setLesenAnswers((prev) => ({ ...prev, [item.id]: h.key }))}
                          >
                            {h.key}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {/* Teil 2: Detailverstehen */}
              <div className="stack-sm" style={{ paddingTop: '1rem', borderTop: '1px solid var(--rule)' }}>
                <h2 className="section-title">{session.stage1.lesen.part2.part_label}</h2>
                <p className="small muted" lang="de">
                  {session.stage1.lesen.part2.instructions_de}
                </p>

                <article
                  lang="de"
                  className="font-serif stack-xs"
                  style={{
                    padding: '1.15rem',
                    backgroundColor: 'var(--surface-alt)',
                    borderLeft: '2px solid var(--ink)',
                  }}
                >
                  <strong style={{ fontSize: '1.05rem' }}>{session.stage1.lesen.part2.title_de}</strong>
                  <p style={{ lineHeight: 1.65 }}>{session.stage1.lesen.part2.passage_de}</p>
                </article>

                {session.stage1.lesen.part2.items.map((q) => (
                  <fieldset
                    key={q.id}
                    style={{ border: '1px solid var(--rule)', padding: '0.9rem', margin: 0, borderRadius: '4px' }}
                    className="stack-xs"
                  >
                    <legend className="label" lang="de">
                      {q.prompt_de}
                    </legend>
                    <div className="stack-xs">
                      {(q.options || []).map((opt) => (
                        <label
                          key={opt.value}
                          lang="de"
                          className="row-wrap"
                          style={{
                            padding: '0.6rem 0.75rem',
                            border: `1px solid ${lesenAnswers[q.id] === opt.value ? 'var(--accent)' : 'var(--rule)'}`,
                            borderRadius: '4px',
                            cursor: 'pointer',
                          }}
                        >
                          <input
                            type="radio"
                            name={q.id}
                            checked={lesenAnswers[q.id] === opt.value}
                            onChange={() => setLesenAnswers((prev) => ({ ...prev, [q.id]: opt.value }))}
                          />
                          <span className="small">{opt.label}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ))}
              </div>

              <div className="row-between sw-mobile-sticky-bar">
                <span className="font-mono xs muted">
                  {Object.keys(lesenAnswers).length} / 8
                </span>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={submitting}
                  onClick={handleSubmitCurrentSection}
                >
                  {submitting ? t.placement.submittingBtn : t.placement.submitSection}
                </button>
              </div>
            </section>
          )}

          {/* STEP 2: SPRACHBAUSTEINE */}
          {session.current_section === 'sprachbausteine' && (
            <section className="panel stack-md" aria-label="Sprachbausteine diagnostic">
              <div className="row-between">
                <span className="kicker">{session.stage1.sprachbausteine.title_de}</span>
                <span className="tag font-mono">8 Lücken</span>
              </div>

              <p className="small muted" lang="de">
                {session.stage1.sprachbausteine.instructions_de}
              </p>

              <article
                lang="de"
                className="font-serif"
                style={{
                  padding: '1.15rem',
                  backgroundColor: 'var(--surface-alt)',
                  borderLeft: '2px solid var(--ink)',
                  whiteSpace: 'pre-wrap',
                  lineHeight: 1.75,
                }}
              >
                {session.stage1.sprachbausteine.passage_de.split(/(\[\[\d+\]\])/g).map((chunk, idx) => {
                  const m = /^\[\[(\d+)\]\]$/.exec(chunk);
                  if (!m) return <React.Fragment key={idx}>{chunk}</React.Fragment>;
                  const gapNum = Number(m[1]);
                  const matchedItem = session.stage1.sprachbausteine.items.find(
                    (it) => it.gap_number === gapNum
                  );
                  const chosen = matchedItem ? sbAnswers[matchedItem.id] : undefined;
                  const chosenOpt = matchedItem?.options?.find((o) => o.value === chosen);
                  return (
                    <span
                      key={idx}
                      className="font-mono xs"
                      style={{
                        display: 'inline-block',
                        padding: '0.1rem 0.45rem',
                        marginInline: '0.15rem',
                        border: '1px solid var(--ink)',
                        backgroundColor: chosen ? 'var(--ink)' : 'var(--surface)',
                        color: chosen ? 'var(--surface)' : 'var(--ink)',
                        borderRadius: '4px',
                      }}
                    >
                      [{gapNum}] {chosenOpt ? chosenOpt.label.replace(/^[a-c]\)\s*/i, '') : '___'}
                    </span>
                  );
                })}
              </article>

              <div className="grid-12">
                {session.stage1.sprachbausteine.items.map((q) => (
                  <div
                    key={q.id}
                    className="col-6 stack-xs"
                    style={{
                      padding: '0.8rem',
                      border: '1px solid var(--rule)',
                      borderRadius: '4px',
                      marginBottom: '0.75rem',
                    }}
                  >
                    <span className="font-mono small" style={{ fontWeight: 600 }}>
                      Lücke [{q.gap_number}]
                    </span>
                    <div className="stack-xs">
                      {(q.options || []).map((opt) => (
                        <label
                          key={opt.value}
                          lang="de"
                          className="row-wrap"
                          style={{
                            padding: '0.45rem 0.6rem',
                            border: `1px solid ${sbAnswers[q.id] === opt.value ? 'var(--accent)' : 'var(--rule)'}`,
                            borderRadius: '4px',
                            cursor: 'pointer',
                          }}
                        >
                          <input
                            type="radio"
                            name={q.id}
                            checked={sbAnswers[q.id] === opt.value}
                            onChange={() => setSbAnswers((prev) => ({ ...prev, [q.id]: opt.value }))}
                          />
                          <span className="small">{opt.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="row-between sw-mobile-sticky-bar">
                <span className="font-mono xs muted">{Object.keys(sbAnswers).length} / 8</span>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={submitting}
                  onClick={handleSubmitCurrentSection}
                >
                  {submitting ? t.placement.submittingBtn : t.placement.submitSection}
                </button>
              </div>
            </section>
          )}

          {/* STEP 3: HÖREN (Adaptive Tier + Server Replay Enforcement) */}
          {session.current_section === 'hoeren' && session.stage2 && (
            <section className="panel stack-md" aria-label="Hören diagnostic">
              <div className="row-between">
                <span className="kicker">
                  {session.stage2.hoeren.title_de} · Track {session.adaptive_tier}
                </span>
                <span className="tag font-mono">3 Tracks · 6 Savol</span>
              </div>

              {session.stage2.hoeren.tracks.map((tr) => {
                const used = session.replays_used[tr.track_id] || 0;
                const remaining = Math.max(0, tr.max_replays - used);
                const prepLeft = prepTimers[tr.track_id] ?? 0;
                const unlocked = prepReady[tr.track_id] || prepLeft === 0 || used > 0;
                const isPlayingThis = playingTrackId === tr.track_id;
                const isLoadingThis = audioLoadingTrackId === tr.track_id;

                return (
                  <div
                    key={tr.track_id}
                    className="stack-sm"
                    style={{ padding: '1rem', border: '1px solid var(--rule)', borderRadius: '4px' }}
                  >
                    <div className="row-between">
                      <div>
                        <span className="kicker">{tr.part_label}</span>
                        <h3 className="small" lang="de" style={{ fontWeight: 600 }}>
                          {tr.title_de}
                        </h3>
                      </div>
                      <span className="tag font-mono">
                        {t.placement.replaysLeft}: {remaining} / {tr.max_replays}
                      </span>
                    </div>

                    <AcousticWaveform active={isPlayingThis} height={48} label={`Audio ${tr.track_id}`} />

                    {!unlocked ? (
                      <div className="row-between" style={{ padding: '0.5rem', backgroundColor: 'var(--surface-alt)' }}>
                        <span className="font-mono small">
                          {t.placement.prepCountdownLabel}: <strong>{prepLeft}s</strong>
                        </span>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          onClick={() => {
                            setPrepTimers((p) => ({ ...p, [tr.track_id]: 0 }));
                            setPrepReady((r) => ({ ...r, [tr.track_id]: true }));
                          }}
                        >
                          {t.placement.skipPrepBtn}
                        </button>
                      </div>
                    ) : (
                      <div className="row-wrap">
                        <button
                          type="button"
                          className="btn btn-dark"
                          disabled={remaining <= 0 || Boolean(playingTrackId) || Boolean(audioLoadingTrackId)}
                          onClick={() => handlePlayHoerenTrack(tr.track_id)}
                        >
                          {isLoadingThis || isPlayingThis
                            ? t.placement.playingAudio
                            : remaining <= 0
                              ? t.placement.replayLocked
                              : t.placement.playAudio}
                        </button>
                      </div>
                    )}

                    {tr.questions.map((q) => (
                      <fieldset
                        key={q.id}
                        style={{ border: '1px solid var(--rule)', padding: '0.75rem', margin: 0, borderRadius: '4px' }}
                        className="stack-xs"
                      >
                        <legend className="label" lang="de">
                          {q.prompt_de}
                        </legend>
                        {(q.options || []).map((opt) => (
                          <label
                            key={opt.value}
                            lang="de"
                            className="row-wrap"
                            style={{
                              padding: '0.5rem 0.65rem',
                              border: `1px solid ${hoerenAnswers[q.id] === opt.value ? 'var(--accent)' : 'var(--rule)'}`,
                              borderRadius: '4px',
                              cursor: 'pointer',
                            }}
                          >
                            <input
                              type="radio"
                              name={q.id}
                              checked={hoerenAnswers[q.id] === opt.value}
                              onChange={() => setHoerenAnswers((prev) => ({ ...prev, [q.id]: opt.value }))}
                            />
                            <span className="small">{opt.label}</span>
                          </label>
                        ))}
                      </fieldset>
                    ))}
                  </div>
                );
              })}

              <div className="row-between sw-mobile-sticky-bar">
                <span className="font-mono xs muted">{Object.keys(hoerenAnswers).length} / 6</span>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={submitting}
                  onClick={handleSubmitCurrentSection}
                >
                  {submitting ? t.placement.submittingBtn : t.placement.submitSection}
                </button>
              </div>
            </section>
          )}

          {/* STEP 4: SCHREIBEN */}
          {session.current_section === 'schreiben' && session.stage2 && (
            <section className="panel stack-md" aria-label="Schreiben diagnostic">
              <div className="row-between">
                <span className="kicker">
                  {session.stage2.schreiben.title_de} · Track {session.adaptive_tier}
                </span>
                <span className="tag font-mono">{formatMMSS(schreibenRemainingSec)}</span>
              </div>

              <div
                lang="de"
                className="stack-xs"
                style={{
                  padding: '1rem',
                  backgroundColor: 'var(--surface-alt)',
                  borderLeft: '2px solid var(--ink)',
                }}
              >
                <p className="font-serif">{session.stage2.schreiben.prompt_de}</p>
                <p className="font-mono xs muted">{t.placement.leitpunkteTitle}</p>
                <ul className="small" style={{ paddingLeft: '1.2rem' }}>
                  {session.stage2.schreiben.leitpunkte.map((lp, idx) => (
                    <li key={idx}>{lp}</li>
                  ))}
                </ul>
              </div>

              <div className="field">
                <div className="row-between">
                  <label htmlFor="placement-schreiben-editor" className="label">
                    {t.placement.stepSchreiben}
                  </label>
                  <span className="font-mono xs muted">
                    {t.placement.wordCountLabel}: <strong>{schreibenWordCount}</strong> (
                    {session.stage2.schreiben.min_words}–{session.stage2.schreiben.max_words})
                  </span>
                </div>
                <textarea
                  id="placement-schreiben-editor"
                  lang="de"
                  className="textarea"
                  style={{ minHeight: '190px' }}
                  value={schreibenText}
                  onChange={(e) => setSchreibenText(e.target.value)}
                  placeholder={t.placement.schreibenPlaceholder}
                />
              </div>

              <div className="row-between sw-mobile-sticky-bar">
                <span className="font-mono xs muted">min {session.stage2.schreiben.min_words} Wörter</span>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={submitting}
                  onClick={handleSubmitCurrentSection}
                >
                  {submitting ? t.placement.submittingBtn : t.placement.submitSection}
                </button>
              </div>
            </section>
          )}

          {/* STEP 5: SPRECHEN (Real Mic + Part A + Part B Interactive Planen) */}
          {session.current_section === 'sprechen' && session.stage2 && (
            <section className="panel stack-md" aria-label="Sprechen diagnostic">
              <div className="row-between">
                <span className="kicker kicker-accent">
                  {t.placement.speakingPromptLabel} · {session.adaptive_tier}
                </span>
                <span className="font-mono xs muted">
                  REC {formatMMSS(spokenSec)}
                </span>
              </div>

              {/* Real Mic Pre-check & Waveform */}
              <div className="stack-sm" style={{ padding: '0.85rem', border: '1px solid var(--rule)', borderRadius: '4px' }}>
                <div className="row-between">
                  <button
                    type="button"
                    className={micPermission === 'granted' ? 'btn btn-ghost' : 'btn btn-dark'}
                    onClick={handleCheckMic}
                  >
                    {micPermission === 'granted' ? t.placement.micReadyLabel : t.placement.micCheckBtn}
                  </button>
                  <span className="font-mono xs muted">
                    {recordingTarget ? `LIVE · ${formatMMSS(spokenSec)}` : micPermission.toUpperCase()}
                  </span>
                </div>
                <AcousticWaveform active={Boolean(recordingTarget)} samples={micSamples} height={56} label="Live mic input" />
                {(micPermission === 'denied' || !speechSupported) && (
                  <p className="small" style={{ color: 'var(--accent)' }}>
                    {t.placement.micDeniedNotice}
                  </p>
                )}
              </div>

              {/* Part A: Monologue */}
              <div className="stack-sm" style={{ padding: '1rem', border: '1px solid var(--rule)', borderRadius: '4px' }}>
                <span className="kicker">{t.placement.partALabel}</span>
                <p lang="de" className="font-serif">
                  {session.stage2.sprechen.part_a.prompt_de}
                </p>
                <div className="row-wrap">
                  {session.stage2.sprechen.part_a.guiding_points.map((gp) => (
                    <span key={gp} className="tag font-mono" lang="de">
                      {gp}
                    </span>
                  ))}
                </div>

                {micPermission !== 'denied' && speechSupported && (
                  <div className="row-wrap">
                    <button
                      type="button"
                      className={recordingTarget === 'part_a' ? 'btn btn-primary' : 'btn btn-dark'}
                      onClick={() => toggleRecording('part_a')}
                    >
                      {recordingTarget === 'part_a' ? t.placement.recordStop : t.placement.recordStart}
                    </button>
                    {recordingTarget === 'part_a' && interimSpeech && (
                      <span className="small muted" lang="de">
                        {interimSpeech}
                      </span>
                    )}
                  </div>
                )}

                <textarea
                  lang="de"
                  className="textarea"
                  style={{ minHeight: '95px' }}
                  value={partATranscript}
                  onChange={(e) => setPartATranscript(e.target.value)}
                  readOnly={micPermission === 'granted' && speechSupported}
                  placeholder={
                    micPermission === 'denied' || !speechSupported
                      ? t.placement.textFallbackLabel
                      : 'STT transkript bu yerda paydo bo‘ladi...'
                  }
                />
              </div>

              {/* Part B: Collaborative Planning Dialogue */}
              <div className="stack-sm" style={{ padding: '1rem', border: '1px solid var(--rule)', borderRadius: '4px' }}>
                <span className="kicker">{t.placement.partBLabel}</span>
                <p lang="de" className="font-serif">
                  {session.stage2.sprechen.part_b.prompt_de}
                </p>

                <div className="stack-xs" style={{ padding: '0.75rem', backgroundColor: 'var(--surface-alt)', borderRadius: '4px' }}>
                  {dialogueTurns.map((turn, idx) => (
                    <div key={idx} className="stack-xs" style={{ borderBottom: '1px solid var(--rule)', paddingBottom: '0.5rem' }}>
                      <span className="font-mono xs muted">
                        {turn.speaker === 'examiner' ? t.placement.examinerLabel : t.placement.learnerLabel}
                      </span>
                      <p lang="de" className="small">
                        {turn.text}
                      </p>
                    </div>
                  ))}
                </div>

                {micPermission !== 'denied' && speechSupported && (
                  <div className="row-wrap">
                    <button
                      type="button"
                      className={recordingTarget === 'part_b' ? 'btn btn-primary' : 'btn btn-dark'}
                      onClick={() => toggleRecording('part_b')}
                    >
                      {recordingTarget === 'part_b' ? t.placement.recordStop : t.placement.recordStart}
                    </button>
                    {recordingTarget === 'part_b' && interimSpeech && (
                      <span className="small muted" lang="de">
                        {interimSpeech}
                      </span>
                    )}
                  </div>
                )}

                <div className="row-wrap" style={{ alignItems: 'stretch' }}>
                  <input
                    type="text"
                    lang="de"
                    className="input"
                    style={{ flex: '1 1 220px', minWidth: 0 }}
                    value={partBDraft}
                    onChange={(e) => setPartBDraft(e.target.value)}
                    placeholder="Ich würde vorschlagen, dass wir..."
                  />
                  <button
                    type="button"
                    className="btn btn-dark"
                    disabled={examinerBusy || !partBDraft.trim()}
                    onClick={handleSendPartBTurn}
                  >
                    {examinerBusy ? '...' : t.placement.sendTurnBtn}
                  </button>
                </div>
              </div>

              {(micPermission === 'denied' || !speechSupported) && (
                <p className="font-mono xs muted">{t.placement.textFallbackNotice}</p>
              )}

              <div className="row-between sw-mobile-sticky-bar">
                <span className="font-mono xs muted">Part A + Part B</span>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={submitting}
                  onClick={handleSubmitCurrentSection}
                >
                  {submitting ? t.placement.submittingBtn : t.placement.finishBtn}
                </button>
              </div>
            </section>
          )}

          {/* STEP 6: RESULT (Dual-Gate + 5 Skills + Real Explanations) */}
          {session.current_section === 'result' && session.result && (
            <section className="stack-md" aria-live="polite">
              <DisclaimerBanner />

              <div className="grid-12">
                <div className="col-5 panel stack-sm" style={{ marginBottom: '1rem' }}>
                  <span className="kicker">{t.placement.estimatedLevel}</span>
                  <div className="font-mono" style={{ fontSize: '3.25rem', fontWeight: 600, lineHeight: 1 }}>
                    {session.result.estimated_cefr}
                  </div>
                  <p className="font-mono small muted">
                    {session.result.overall_percent} / 100 · ±{session.result.confidence_margin}% · Track{' '}
                    {session.result.adaptive_tier} ({session.variant_code})
                  </p>
                  <div className="row-wrap" style={{ paddingTop: '0.75rem' }}>
                    <Link href="/plan" className="btn btn-primary">
                      {t.placement.goToPlan}
                    </Link>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      disabled={submitting}
                      onClick={() => handleStartNew(true)}
                    >
                      {t.placement.retakeBtn}
                    </button>
                  </div>
                </div>

                <div className="col-7 panel stack-xs" style={{ marginBottom: '1rem' }}>
                  <span className="kicker">{t.placement.skillBreakdownTitle}</span>
                  {session.result.sections.map((sec) => (
                    <CefrScaleBar
                      key={sec.section_code}
                      label={SECTION_LABEL_MAP[sec.section_code]}
                      band={sec.cefr_band}
                      score={Math.round(sec.score_percent)}
                      confidenceMargin={
                        sec.section_code === 'sprechen' ? session.result?.confidence_margin : undefined
                      }
                      highlight={sec.section_code === 'sprechen'}
                    />
                  ))}
                </div>
              </div>

              {/* Dual-Gate Card */}
              <div className="panel stack-sm">
                <span className="kicker">{t.placement.dualGateTitle}</span>
                <div className="grid-12">
                  <div
                    className="col-6 stack-xs"
                    style={{
                      padding: '0.85rem',
                      border: `1px solid ${session.result.dual_gate.written_passed ? 'var(--ink)' : 'var(--accent)'}`,
                      borderRadius: '4px',
                      marginBottom: '0.5rem',
                    }}
                  >
                    <span className="font-mono xs muted">{t.placement.writtenGateLabel}</span>
                    <div className="row-between">
                      <strong className="font-mono">
                        {session.result.dual_gate.written_points_225} / 225 ({session.result.dual_gate.written_gate_pct}%)
                      </strong>
                      <span className="tag font-mono">
                        {session.result.dual_gate.written_passed
                          ? t.placement.gatePassed
                          : t.placement.gateFailed}
                      </span>
                    </div>
                  </div>
                  <div
                    className="col-6 stack-xs"
                    style={{
                      padding: '0.85rem',
                      border: `1px solid ${session.result.dual_gate.oral_passed ? 'var(--ink)' : 'var(--accent)'}`,
                      borderRadius: '4px',
                      marginBottom: '0.5rem',
                    }}
                  >
                    <span className="font-mono xs muted">{t.placement.oralGateLabel}</span>
                    <div className="row-between">
                      <strong className="font-mono">
                        {session.result.dual_gate.oral_points_75} / 75 ({session.result.dual_gate.oral_gate_pct}%)
                      </strong>
                      <span className="tag font-mono">
                        {session.result.dual_gate.oral_passed
                          ? t.placement.gatePassed
                          : t.placement.gateFailed}
                      </span>
                    </div>
                  </div>
                </div>
                {session.result.dual_gate.gate_mismatch && (
                  <p className="small" style={{ color: 'var(--accent)' }}>
                    {t.placement.gateMismatchNotice}
                  </p>
                )}
              </div>

              {/* Weak Skills propagated to Learning Plan */}
              {session.result.weak_skills.length > 0 && (
                <div className="panel stack-xs">
                  <span className="kicker">{t.placement.weakSkillsTitle}</span>
                  <div className="row-wrap">
                    {session.result.weak_skills.map((skill) => (
                      <span key={skill} className="tag font-mono">
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Expandable Item & Productive Reviews */}
              <div className="panel stack-sm">
                <div className="row-between">
                  <span className="kicker">{t.placement.reviewToggleBtn}</span>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setShowReview((s) => !s)}
                  >
                    {showReview ? '−' : '+'}
                  </button>
                </div>

                {showReview && (
                  <div className="stack-sm">
                    {session.result.item_reviews.map((rev) => {
                      const expl =
                        locale === 'ru'
                          ? rev.explanation_ru || rev.explanation_uz
                          : locale === 'de'
                            ? rev.explanation_de || rev.explanation_uz
                            : rev.explanation_uz;
                      return (
                        <div
                          key={rev.item_id}
                          className="stack-xs"
                          style={{
                            padding: '0.75rem',
                            border: `1px solid ${rev.is_correct ? 'var(--rule)' : 'var(--accent)'}`,
                            borderRadius: '4px',
                          }}
                        >
                          <div className="row-between">
                            <span className="font-mono xs muted">
                              {rev.section_code.toUpperCase()} · {rev.item_id}
                            </span>
                            <span className="font-mono xs">
                              {rev.is_correct ? 'OK' : `X (${String(rev.submitted ?? '—')} → ${String(rev.correct_answer)})`}
                            </span>
                          </div>
                          <p className="small" lang="de">
                            {rev.prompt_de}
                          </p>
                          <p className="small muted">{expl}</p>
                        </div>
                      );
                    })}

                    {(['schreiben', 'sprechen'] as const).map((prodKey) => {
                      const pr = session.result?.productive_reviews?.[prodKey];
                      if (!pr) return null;
                      return (
                        <div
                          key={prodKey}
                          className="stack-xs"
                          style={{ padding: '0.75rem', border: '1px solid var(--rule)', borderRadius: '4px' }}
                        >
                          <span className="font-mono xs kicker">{prodKey.toUpperCase()}</span>
                          <p className="small">{pr.feedback_uz || pr.feedback_de}</p>
                          {pr.corrected_text_de && pr.corrected_text_de !== pr.original_text_de && (
                            <p className="small font-serif" lang="de" style={{ borderLeft: '2px solid var(--ink)', paddingLeft: '0.75rem' }}>
                              {pr.corrected_text_de}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
