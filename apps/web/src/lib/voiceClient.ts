'use client';

export type ExaminerState = 'intro' | 'prep' | 'speak' | 'qa' | 'wrap_up';
export type ConnectionQuality = 'good' | 'fair' | 'poor' | 'reconnecting';
export type SessionMode = 'exam' | 'practice';

export interface TranscriptLine {
  id: string;
  speaker: 'examiner' | 'learner';
  textDe: string;
  tStart: number;
  tEnd: number;
}

export interface VoiceTelemetry {
  micPermission: 'unknown' | 'granted' | 'denied';
  rmsDb: number; // e.g. -60 to 0 dBFS
  noiseWarning: boolean;
  connection: ConnectionQuality;
  rttMs: number;
  resumeToken: string;
  reconnectSecondsLeft: number;
}

export const EXAMINER_PROMPTS: Record<ExaminerState, string> = {
  intro:
    'Guten Tag! Willkommen zur B1-Sprechen-Simulation. Heute planen wir gemeinsam einen Wochenendausflug für unsere Deutschgruppe.',
  prep:
    'Sie haben 60 Sekunden Vorbereitungszeit. Überlegen Sie: Wohin fahren wir, wie kommen wir dorthin und was nehmen wir mit?',
  speak:
    'Bitte beginnen Sie jetzt mit Ihrem Vorschlag. Sprechen Sie etwa ein bis zwei Minuten.',
  qa:
    'Vielen Dank! Eine Rückfrage: Was machen wir, wenn es am Samstag plötzlich regnet?',
  wrap_up:
    'Ausgezeichnet, vielen Dank für das Gespräch. Ihre Auswertung wird jetzt nach der 6-Kriterien-Rubrik erstellt.',
};

export class VoiceSessionEngine {
  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private dataArray: Uint8Array<ArrayBuffer> | null = null;
  private ws: WebSocket | null = null;
  private rafId: number | null = null;
  private reconnectTimer: ReturnType<typeof setInterval> | null = null;
  private resumeToken: string;

  constructor() {
    this.resumeToken = `sw_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
  }

  getResumeToken(): string {
    return this.resumeToken;
  }

  async requestMicAndStartAnalyser(
    onAudioFrame: (samples: Float32Array, rmsDb: number, noiseWarning: boolean) => void
  ): Promise<'granted' | 'denied'> {
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return 'denied';
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

      this.audioCtx = new AudioCtx();
      // iOS Safari quirk: AudioContext starts suspended until user gesture resumes it
      if (this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume();
      }

      const source = this.audioCtx.createMediaStreamSource(this.stream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.78;
      source.connect(this.analyser);

      const bufferLength = this.analyser.frequencyBinCount;
      this.dataArray = new Uint8Array(new ArrayBuffer(bufferLength));

      const sampleBuffer = new Float32Array(32);

      const loop = () => {
        if (!this.analyser || !this.dataArray) return;
        this.analyser.getByteTimeDomainData(this.dataArray);

        let sumSquares = 0;
        for (let i = 0; i < this.dataArray.length; i++) {
          const normalized = (this.dataArray[i] - 128) / 128;
          sumSquares += normalized * normalized;
        }
        const rms = Math.sqrt(sumSquares / this.dataArray.length);
        const rmsDb = Math.max(-60, Math.round(20 * Math.log10(Math.max(rms, 0.001))));
        const noiseWarning = rmsDb > -28;

        const step = Math.floor(this.dataArray.length / sampleBuffer.length);
        for (let b = 0; b < sampleBuffer.length; b++) {
          const val = Math.abs((this.dataArray[b * step] - 128) / 128);
          sampleBuffer[b] = Math.min(1, val * 2.6);
        }

        onAudioFrame(sampleBuffer, rmsDb, noiseWarning);
        this.rafId = window.requestAnimationFrame(loop);
      };

      this.rafId = window.requestAnimationFrame(loop);
      return 'granted';
    } catch {
      return 'denied';
    }
  }

  connectSocket(onQualityChange: (q: ConnectionQuality, rttMs: number) => void): void {
    const wsUrl = process.env.NEXT_PUBLIC_VOICE_WS_URL;
    if (!wsUrl) {
      // Resilient local/demo telemetry when Voice WS backend is not configured
      onQualityChange('good', 48);
      return;
    }

    try {
      this.ws = new WebSocket(`${wsUrl}?resume_token=${encodeURIComponent(this.resumeToken)}`);
      const start = performance.now();
      this.ws.onopen = () => {
        const rtt = Math.round(performance.now() - start);
        const quality: ConnectionQuality = rtt < 120 ? 'good' : rtt < 300 ? 'fair' : 'poor';
        onQualityChange(quality, rtt);
      };
      this.ws.onclose = () => {
        onQualityChange('reconnecting', 0);
      };
    } catch {
      onQualityChange('fair', 145);
    }
  }

  startReconnectCountdown(
    onTick: (secondsLeft: number) => void,
    onRecovered: () => void
  ): void {
    this.clearReconnectTimer();
    let remaining = 30;
    onTick(remaining);

    this.reconnectTimer = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        this.clearReconnectTimer();
        onRecovered();
      } else {
        onTick(remaining);
      }
    }, 1000);
  }

  clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearInterval(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  stop(): void {
    this.clearReconnectTimer();
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => undefined);
      this.audioCtx = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.analyser = null;
    this.dataArray = null;
  }
}
