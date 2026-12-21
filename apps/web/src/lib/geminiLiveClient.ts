import { ensureFreshAccessToken, getStoredAccessToken, resolveApiBase } from './api';

export type LiveCallStatus = 'idle' | 'connecting' | 'speaking' | 'listening';

export interface LiveTurnSavedPayload {
  turn_count: number;
  xp_earned: number;
  xp_delta: number;
  used_vocab_words: string[];
  newly_earned_vocab: string[];
}

export interface DailyLiveCallCallbacks {
  onStatusChange: (status: LiveCallStatus) => void;
  onUserTranscript?: (text: string) => void;
  onModelTranscript?: (text: string) => void;
  onTurnComplete?: (userText: string, modelText: string) => void;
  onTurnSaved?: (payload: LiveTurnSavedPayload) => void;
  onMicLevel?: (rms: number) => void;
  onReadyMeta?: (meta: { max_duration_sec?: number; remaining_minutes?: number }) => void;
  onTimeWarning?: (secondsLeft: number, message: string) => void;
  onTimeLimitReached?: (durationSec: number, message: string) => void;
  onQuotaExceeded?: (message: string) => void;
  onError?: (message: string) => void;
}

function buildWsUrl(sessionId: string, token: string, locale: string): string {
  let base = resolveApiBase();
  if (base.startsWith('http://')) {
    base = `ws://${base.slice(7)}`;
  } else if (base.startsWith('https://')) {
    base = `wss://${base.slice(8)}`;
  } else if (typeof window !== 'undefined') {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    base = `${proto}//${window.location.host}${base.startsWith('/') ? '' : '/'}${base}`;
  }
  const params = new URLSearchParams({
    session_id: sessionId,
    token,
    locale,
  });
  return `${base}/practice/daily-speaking/live-ws?${params.toString()}`;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToInt16(base64: string): Int16Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer, 0, Math.floor(bytes.byteLength / 2));
}

/**
 * Full-duplex Gemini Live Audio client (16 kHz PCM mic -> WS -> 24 kHz PCM playback).
 * Directly understands both Uzbek and German speech without Web Speech API de-DE limits.
 */
export class DailyLiveCallClient {
  private ws: WebSocket | null = null;
  private audioCtx: AudioContext | null = null;
  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private scriptNode: ScriptProcessorNode | null = null;
  private silentGain: GainNode | null = null;
  private activeSources: Set<AudioBufferSourceNode> = new Set();
  private nextPlayTime = 0;
  private turnCompletePending = false;
  private isReady = false;
  private stopped = false;
  private userBuffer = '';
  private modelBuffer = '';
  private bargeInChunks = 0;
  private silenceHangover = 0;
  private speechActive = false;
  private static readonly SILENCE_RMS_THRESHOLD = 0.0035;
  private static readonly SILENCE_HANGOVER_CHUNKS = 14;
  private status: LiveCallStatus = 'idle';
  private callbacks: DailyLiveCallCallbacks;
  private visibilityListener: (() => void) | null = null;

  constructor(callbacks: DailyLiveCallCallbacks) {
    this.callbacks = callbacks;
  }

  private attachVisibilityRecovery(): void {
    if (typeof document === 'undefined' || this.visibilityListener) return;
    this.visibilityListener = () => {
      if (this.stopped || !this.audioCtx) return;
      const state = this.audioCtx.state as string;
      if (document.visibilityState === 'visible' && (state === 'suspended' || state === 'interrupted')) {
        void this.audioCtx.resume().catch(() => {
          // ignore browser resume block
        });
      }
    };
    document.addEventListener('visibilitychange', this.visibilityListener);
  }

  private detachVisibilityRecovery(): void {
    if (typeof document === 'undefined' || !this.visibilityListener) return;
    document.removeEventListener('visibilitychange', this.visibilityListener);
    this.visibilityListener = null;
  }

  private attachScriptProcessorFallback(ctx: AudioContext, micSource: MediaStreamAudioSourceNode): void {
    const scriptNode = ctx.createScriptProcessor(2048, 1, 1);
    const ratio = ctx.sampleRate / 16000;
    scriptNode.onaudioprocess = (ev) => {
      const input = ev.inputBuffer.getChannelData(0);
      const outLen = Math.floor(input.length / ratio);
      const out = new Int16Array(outLen);
      let sumSq = 0;
      for (let i = 0; i < outLen; i++) {
        const s = Math.max(-1, Math.min(1, input[Math.floor(i * ratio)] ?? 0));
        out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
        sumSq += s * s;
      }
      const rms = outLen > 0 ? Math.sqrt(sumSq / outLen) : 0;
      this.sendPcmPacket(out.buffer, rms);
    };
    micSource.connect(scriptNode);
    const sink = ctx.createGain();
    sink.gain.value = 0;
    scriptNode.connect(sink);
    sink.connect(ctx.destination);
    this.silentGain = sink;
    this.scriptNode = scriptNode;
  }

  private setStatus(next: LiveCallStatus): void {
    if (this.stopped && next !== 'idle') return;
    if (this.status !== next) {
      this.status = next;
      this.callbacks.onStatusChange(next);
    }
  }

  private stopQueuedPlayback(): void {
    for (const src of this.activeSources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    this.activeSources.clear();
    if (this.audioCtx) {
      this.nextPlayTime = this.audioCtx.currentTime;
    }
  }

  private enqueuePcm24k(base64Data: string): void {
    if (!this.audioCtx || this.stopped) return;
    try {
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume();
      }
      const int16 = base64ToInt16(base64Data);
      if (int16.length === 0) return;

      const audioBuffer = this.audioCtx.createBuffer(1, int16.length, 24000);
      const float32 = audioBuffer.getChannelData(0);
      for (let i = 0; i < int16.length; i++) {
        float32[i] = int16[i] / 32768;
      }

      const src = this.audioCtx.createBufferSource();
      src.buffer = audioBuffer;
      src.connect(this.audioCtx.destination);

      const startAt = Math.max(this.audioCtx.currentTime + 0.02, this.nextPlayTime);
      this.nextPlayTime = startAt + audioBuffer.duration;
      this.activeSources.add(src);
      this.setStatus('speaking');

      src.onended = () => {
        this.activeSources.delete(src);
        if (this.activeSources.size === 0 && !this.stopped) {
          this.turnCompletePending = false;
          this.setStatus('listening');
        }
      };

      src.start(startAt);
    } catch {
      // Ignore malformed chunk
    }
  }

  private sendPcmPacket(pcmBuffer: ArrayBuffer, rms: number): void {
    if (this.stopped || !this.isReady || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    this.callbacks.onMicLevel?.(rms);

    // Client-side barge-in when learner speaks clearly over AI playback
    if (this.status === 'speaking' && rms > 0.32) {
      this.bargeInChunks += 1;
      if (this.bargeInChunks >= 10) {
        this.bargeInChunks = 0;
        this.stopQueuedPlayback();
        this.setStatus('listening');
      }
    } else {
      this.bargeInChunks = 0;
    }

    if (this.ws.bufferedAmount > 131072) return;

    // Client-side Silence Gate: skip sustained silence frames to cut audio input token cost
    // and send audioStreamEnd when speech pauses so Gemini Live VAD replies immediately.
    let shouldEndStream = false;
    if (rms >= DailyLiveCallClient.SILENCE_RMS_THRESHOLD) {
      this.silenceHangover = DailyLiveCallClient.SILENCE_HANGOVER_CHUNKS;
      this.speechActive = true;
    } else if (this.silenceHangover > 0) {
      this.silenceHangover -= 1;
      if (this.silenceHangover === 0 && this.speechActive) {
        shouldEndStream = true;
        this.speechActive = false;
      }
    } else {
      return;
    }

    const payload = {
      realtimeInput: {
        audio: {
          mimeType: 'audio/pcm;rate=16000',
          data: arrayBufferToBase64(pcmBuffer),
        },
      },
    };
    this.ws.send(JSON.stringify(payload));
    if (shouldEndStream) {
      this.ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }));
    }
  }

  async start(sessionId: string, locale = 'uz'): Promise<void> {
    this.stopped = false;
    this.isReady = false;
    this.silenceHangover = 0;
    this.speechActive = false;
    this.userBuffer = '';
    this.modelBuffer = '';
    this.setStatus('connecting');

    // 1. Synchronously create & unlock AudioContext BEFORE any await (mandatory for iOS Safari)
    const AudioCtxCtor =
      typeof window !== 'undefined'
        ? window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        : undefined;
    if (!AudioCtxCtor) {
      this.callbacks.onError?.('Brauzeringiz jonli audio oqimini qo‘llab-quvvatlamaydi.');
      this.stop();
      return;
    }

    const ctx = new AudioCtxCtor();
    this.audioCtx = ctx;
    this.nextPlayTime = ctx.currentTime;
    try {
      void ctx.resume();
      const silentBuf = ctx.createBuffer(1, 1, 22050);
      const silentSrc = ctx.createBufferSource();
      silentSrc.buffer = silentBuf;
      silentSrc.connect(ctx.destination);
      silentSrc.start(0);
    } catch {
      // Non-fatal unlock attempt
    }
    this.attachVisibilityRecovery();

    // Verify HTTPS / getUserMedia availability on mobile devices
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.callbacks.onError?.(
        'Mikrofon faqat HTTPS (xavfsiz ulanish) orqali ishlaydi. Saytni HTTPS orqali oching.'
      );
      this.stop();
      return;
    }

    const token = (await ensureFreshAccessToken()) || getStoredAccessToken();
    if (!token) {
      this.callbacks.onError?.('Avval tizimga kiring.');
      this.stop();
      return;
    }

    if ((ctx.state as string) === 'suspended' || (ctx.state as string) === 'interrupted') {
      try {
        await ctx.resume();
      } catch {
        // Retry on playback chunk
      }
    }
    this.nextPlayTime = ctx.currentTime;

    // 2. Request microphone access (with graceful fallback for mobile hardware constraints)
    try {
      try {
        this.micStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
          },
        });
      } catch (firstErr) {
        const errName = firstErr instanceof Error ? firstErr.name : '';
        if (errName === 'OverconstrainedError' || errName === 'TypeError') {
          this.micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } else {
          throw firstErr;
        }
      }
    } catch (micErr) {
      const errName = micErr instanceof Error ? micErr.name : '';
      if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        this.callbacks.onError?.('Mikrofon topilmadi. Qurilmangizni tekshiring.');
      } else {
        this.callbacks.onError?.(
          'Mikrofonga ruxsat berilmadi. Brauzer sozlamalaridan mikrofonni yoqing.'
        );
      }
      this.stop();
      return;
    }

    // 3. Connect to backend Gemini Live WebSocket proxy
    const wsUrl = buildWsUrl(sessionId, token, locale);
    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.onopen = async () => {
      if (this.stopped || !this.audioCtx || !this.micStream) return;
      try {
        this.micSource = this.audioCtx.createMediaStreamSource(this.micStream);
        if (this.audioCtx.audioWorklet) {
          try {
            await this.audioCtx.audioWorklet.addModule('/pcm-processor.js?v=1');
            if (this.stopped || !this.audioCtx || !this.micSource) return;
            const node = new AudioWorkletNode(this.audioCtx, 'pcm-processor');
            node.port.onmessage = (e: MessageEvent<{ pcm: ArrayBuffer; rms: number }>) => {
              if (e.data?.pcm) {
                this.sendPcmPacket(e.data.pcm, e.data.rms ?? 0);
              }
            };
            this.micSource.connect(node);
            // Connect to a silent zero-gain sink so Chrome/Safari always pull AudioWorklet.process()
            const sink = this.audioCtx.createGain();
            sink.gain.value = 0;
            node.connect(sink);
            sink.connect(this.audioCtx.destination);
            this.silentGain = sink;
            this.workletNode = node;
          } catch {
            // Older mobile WebViews may fail loading AudioWorklet module
            if (!this.stopped && this.audioCtx && this.micSource) {
              this.attachScriptProcessorFallback(this.audioCtx, this.micSource);
            }
          }
        } else {
          this.attachScriptProcessorFallback(this.audioCtx, this.micSource);
        }
      } catch {
        this.callbacks.onError?.('Audio oqimini ishga tushirib bo‘lmadi.');
      }
    };

    ws.onmessage = (event: MessageEvent<string>) => {
      if (this.stopped) return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }

      if (msg.type === 'ready') {
        this.isReady = true;
        this.silenceHangover = 0;
        this.speechActive = false;
        this.callbacks.onReadyMeta?.({
          max_duration_sec: typeof msg.max_duration_sec === 'number' ? msg.max_duration_sec : undefined,
          remaining_minutes: typeof msg.remaining_minutes === 'number' ? msg.remaining_minutes : undefined,
        });
        if (this.status === 'connecting') {
          this.setStatus('listening');
        }
        return;
      }

      if (msg.type === 'time_warning') {
        this.callbacks.onTimeWarning?.(
          typeof msg.seconds_left === 'number' ? msg.seconds_left : 30,
          String(msg.message || 'Suhbat yakunlanishiga 30 soniya qoldi.')
        );
        return;
      }

      if (msg.type === 'time_limit_reached') {
        this.callbacks.onTimeLimitReached?.(
          typeof msg.duration_sec === 'number' ? msg.duration_sec : 360,
          String(msg.message || 'Jonli suhbat vaqti yakunlandi.')
        );
        this.stop();
        return;
      }

      if (msg.type === 'quota_exceeded') {
        this.callbacks.onQuotaExceeded?.(
          String(msg.message || 'Jonli Speaking daqiqa limitingiz tugadi.')
        );
        this.stop();
        return;
      }

      if (msg.type === 'error') {
        this.callbacks.onError?.(String(msg.message || 'Jonli ovozli aloqa xatoligi.'));
        return;
      }

      if (msg.type === 'turn_saved') {
        this.callbacks.onTurnSaved?.(msg as unknown as LiveTurnSavedPayload);
        return;
      }

      const sc = msg.serverContent as
        | {
            interrupted?: boolean;
            turnComplete?: boolean;
            inputTranscription?: { text?: string };
            outputTranscription?: { text?: string };
            modelTurn?: { parts?: Array<{ inlineData?: { data?: string; mimeType?: string }; text?: string }> };
          }
        | undefined;

      if (!sc) return;

      if (sc.interrupted) {
        this.stopQueuedPlayback();
        this.setStatus('listening');
      }

      const inText = sc.inputTranscription?.text;
      if (inText) {
        this.userBuffer += inText;
        this.callbacks.onUserTranscript?.(this.userBuffer.trim());
      }

      const outText = sc.outputTranscription?.text;
      if (outText) {
        this.modelBuffer += outText;
        this.callbacks.onModelTranscript?.(this.modelBuffer.trim());
      }

      const parts = sc.modelTurn?.parts ?? [];
      for (const part of parts) {
        if (part.inlineData?.data) {
          this.enqueuePcm24k(part.inlineData.data);
        }
      }

      if (sc.turnComplete) {
        this.speechActive = false;
        const finalUser = this.userBuffer.trim();
        const finalModel = this.modelBuffer.trim();
        this.userBuffer = '';
        this.modelBuffer = '';

        if (finalUser || finalModel) {
          this.callbacks.onTurnComplete?.(finalUser, finalModel);
        }

        if (this.activeSources.size === 0) {
          this.turnCompletePending = false;
          this.setStatus('listening');
        } else {
          this.turnCompletePending = true;
        }
      }
    };

    ws.onerror = () => {
      if (!this.stopped) {
        this.callbacks.onError?.('Jonli ovoz serveriga ulanib bo‘lmadi.');
      }
    };

    ws.onclose = (ev) => {
      if (!this.stopped && ev.code !== 1000) {
        if (ev.code === 4401) {
          this.callbacks.onError?.('Sessiya muddati tugagan — qayta kiring.');
        } else if (ev.code === 4503) {
          this.callbacks.onError?.('Gemini API kaliti sozlanmagan.');
        }
      }
      if (!this.stopped && this.turnCompletePending === false) {
        this.setStatus('idle');
      }
    };
  }

  sendText(text: string): void {
    const clean = text.trim();
    if (!clean || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.userBuffer = clean;
    this.ws.send(JSON.stringify({ text: clean }));
  }

  stop(): void {
    this.stopped = true;
    this.isReady = false;
    this.silenceHangover = 0;
    this.speechActive = false;
    this.detachVisibilityRecovery();
    this.stopQueuedPlayback();

    if (this.workletNode) {
      try {
        this.workletNode.disconnect();
      } catch {
        // ignore
      }
      this.workletNode = null;
    }

    if (this.silentGain) {
      try {
        this.silentGain.disconnect();
      } catch {
        // ignore
      }
      this.silentGain = null;
    }

    if (this.scriptNode) {
      try {
        this.scriptNode.disconnect();
      } catch {
        // ignore
      }
      this.scriptNode = null;
    }

    if (this.micSource) {
      try {
        this.micSource.disconnect();
      } catch {
        // ignore
      }
      this.micSource = null;
    }

    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      this.micStream = null;
    }

    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: 'end' }));
        }
        this.ws.close(1000);
      } catch {
        // ignore
      }
      this.ws = null;
    }

    if (this.audioCtx) {
      try {
        void this.audioCtx.close();
      } catch {
        // ignore
      }
      this.audioCtx = null;
    }

    this.status = 'idle';
    this.callbacks.onStatusChange('idle');
  }
}
