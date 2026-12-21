'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { transcribePracticeAudio } from './api';

export interface UseVoiceRecorderOptions {
  language?: string;
  maxDurationSec?: number;
  onTranscript?: (text: string) => void;
  onError?: (message: string) => void;
}

function pickSupportedAudioMimeType(): string | undefined {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    return undefined;
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/aac',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    } catch {
      // Ignore browser quirks
    }
  }
  return undefined;
}

/**
 * Cross-platform voice recorder using MediaRecorder + backend STT (/v1/practice/stt).
 * Works reliably inside Android/iOS Telegram WebView where Web Speech API is unavailable or flaky.
 */
export function useVoiceRecorder(options: UseVoiceRecorderOptions = {}) {
  const { language = 'de', maxDurationSec = 90, onTranscript, onError } = options;

  const [supported, setSupported] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [error, setError] = useState<string>('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const mimeTypeRef = useRef<string>('audio/webm');
  const onTranscriptRef = useRef(onTranscript);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
    onErrorRef.current = onError;
  }, [onTranscript, onError]);

  useEffect(() => {
    const ok =
      typeof window !== 'undefined' &&
      typeof MediaRecorder !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia);
    setSupported(ok);
  }, []);

  const cleanupStream = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    mediaRecorderRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // Ignore cleanup errors
      }
      cleanupStream();
    };
  }, [cleanupStream]);

  const stopAndTranscribe = useCallback(async (): Promise<string> => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === 'inactive') {
      cleanupStream();
      setRecording(false);
      return '';
    }

    const blob = await new Promise<Blob>((resolve) => {
      const handleStop = () => {
        const mime = recorder.mimeType || mimeTypeRef.current || 'audio/webm';
        resolve(new Blob(chunksRef.current, { type: mime }));
        chunksRef.current = [];
        cleanupStream();
      };
      recorder.addEventListener('stop', handleStop, { once: true });
      try {
        recorder.stop();
      } catch {
        resolve(new Blob(chunksRef.current, { type: mimeTypeRef.current || 'audio/webm' }));
        chunksRef.current = [];
        cleanupStream();
      }
    });

    setRecording(false);
    if (blob.size < 256) {
      return '';
    }

    setTranscribing(true);
    setError('');
    try {
      const res = await transcribePracticeAudio(blob, language);
      const text = (res.transcript || '').trim();
      if (text) {
        onTranscriptRef.current?.(text);
      }
      return text;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Ovozni matnga o‘girib bo‘lmadi.';
      setError(msg);
      onErrorRef.current?.(msg);
      return '';
    } finally {
      setTranscribing(false);
    }
  }, [cleanupStream, language]);

  const startRecording = useCallback(async (): Promise<boolean> => {
    if (!supported) {
      const msg = 'Qurilmangizda ovoz yozish qo‘llab-quvvatlanmaydi.';
      setError(msg);
      onErrorRef.current?.(msg);
      return false;
    }
    setError('');
    chunksRef.current = [];

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = pickSupportedAudioMimeType();
      mimeTypeRef.current = mimeType || 'audio/mp4';

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setRecording(true);

      timerRef.current = window.setTimeout(() => {
        void stopAndTranscribe();
      }, maxDurationSec * 1000);

      return true;
    } catch (err) {
      cleanupStream();
      setRecording(false);
      const name = err instanceof Error ? err.name : '';
      const msg =
        name === 'NotAllowedError' || name === 'PermissionDeniedError'
          ? 'Mikrofonga ruxsat berilmadi. Telegram/qurilma sozlamalaridan ruxsat bering.'
          : 'Mikrofonni ishga tushirib bo‘lmadi.';
      setError(msg);
      onErrorRef.current?.(msg);
      return false;
    }
  }, [cleanupStream, maxDurationSec, stopAndTranscribe, supported]);

  return {
    supported,
    recording,
    transcribing,
    error,
    startRecording,
    stopAndTranscribe,
  };
}
