import { resolveApiBase } from './api';

let currentAudio: HTMLAudioElement | null = null;
let playbackToken = 0;

function speakWithSpeechSynthesis(
  text: string,
  token: number,
  onEnd?: () => void,
  rate?: number
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
    return;
  }

  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'de-DE';
    const clampedRate =
      typeof rate === 'number' && Number.isFinite(rate) ? Math.max(0.75, Math.min(1.25, rate)) : 0.94;
    utter.rate = clampedRate;

    const voices = window.speechSynthesis.getVoices();
    const deVoice = voices.find((v) => v.lang.toLowerCase().startsWith('de'));
    if (deVoice) {
      utter.voice = deVoice;
    }

    utter.onend = () => {
      if (playbackToken === token) {
        onEnd?.();
      }
    };
    utter.onerror = () => {
      if (playbackToken === token) {
        onEnd?.();
      }
    };

    window.speechSynthesis.speak(utter);
  } catch {
    if (playbackToken === token) {
      onEnd?.();
    }
  }
}

export function stopGermanAudio(): void {
  playbackToken += 1;

  if (currentAudio) {
    try {
      currentAudio.pause();
      currentAudio.currentTime = 0;
      currentAudio.src = '';
    } catch {
      // Ignore audio cleanup errors
    }
    currentAudio = null;
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore synthesis cancel errors
    }
  }
}

export function playGermanAudio(text: string, onEnd?: () => void, rate?: number): () => void {
  const cleanText = text.trim();
  stopGermanAudio();

  if (!cleanText || typeof window === 'undefined') {
    onEnd?.();
    return () => undefined;
  }

  const token = playbackToken;
  const ttsText = cleanText.slice(0, 600);
  const url = `${resolveApiBase()}/practice/tts?tl=de&text=${encodeURIComponent(ttsText)}`;
  const clampedRate =
    typeof rate === 'number' && Number.isFinite(rate) ? Math.max(0.75, Math.min(1.25, rate)) : 1.0;

  try {
    const audio = new Audio(url);
    audio.playbackRate = clampedRate;
    currentAudio = audio;
    let fellBack = false;

    const triggerFallback = () => {
      if (fellBack || playbackToken !== token) return;
      fellBack = true;
      if (currentAudio === audio) {
        currentAudio = null;
      }
      speakWithSpeechSynthesis(cleanText, token, onEnd, rate);
    };

    audio.addEventListener('ended', () => {
      if (currentAudio === audio) {
        currentAudio = null;
      }
      if (playbackToken === token) {
        onEnd?.();
      }
    });

    audio.addEventListener('error', triggerFallback);

    const playPromise = audio.play();
    if (playPromise !== undefined) {
      playPromise.catch(triggerFallback);
    }
  } catch {
    speakWithSpeechSynthesis(cleanText, token, onEnd, rate);
  }

  return () => {
    if (playbackToken === token) {
      stopGermanAudio();
    }
  };
}

/**
 * Play natural bilingual (Uzbek/Russian + German) persona speech using Gemini Neural TTS WAV.
 * Falls back cleanly to browser speechSynthesis so animation state always resolves.
 */
export function playBilingualAudio(
  text: string,
  voiceGender: 'male' | 'female' = 'male',
  onEnd?: () => void,
  rate?: number
): () => void {
  const cleanText = text.trim();
  stopGermanAudio();

  if (!cleanText || typeof window === 'undefined') {
    onEnd?.();
    return () => undefined;
  }

  const token = playbackToken;
  const ttsText = cleanText.slice(0, 850);
  const url = `${resolveApiBase()}/practice/tts?tl=bilingual&voice=${encodeURIComponent(
    voiceGender
  )}&text=${encodeURIComponent(ttsText)}`;
  const clampedRate =
    typeof rate === 'number' && Number.isFinite(rate) ? Math.max(0.75, Math.min(1.25, rate)) : 1.0;

  try {
    const audio = new Audio(url);
    audio.playbackRate = clampedRate;
    currentAudio = audio;
    let fellBack = false;

    const triggerFallback = () => {
      if (fellBack || playbackToken !== token) return;
      fellBack = true;
      if (currentAudio === audio) {
        currentAudio = null;
      }
      speakWithSpeechSynthesis(cleanText, token, onEnd, rate);
    };

    audio.addEventListener('ended', () => {
      if (currentAudio === audio) {
        currentAudio = null;
      }
      if (playbackToken === token) {
        onEnd?.();
      }
    });

    audio.addEventListener('error', triggerFallback);

    const playPromise = audio.play();
    if (playPromise !== undefined) {
      playPromise.catch(triggerFallback);
    }
  } catch {
    speakWithSpeechSynthesis(cleanText, token, onEnd, rate);
  }

  return () => {
    if (playbackToken === token) {
      stopGermanAudio();
    }
  };
}
