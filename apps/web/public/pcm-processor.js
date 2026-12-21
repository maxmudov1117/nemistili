/**
 * AudioWorkletProcessor that downsamples microphone audio from hardware sampleRate
 * (e.g., 44.1 kHz / 48 kHz) to 16,000 Hz mono Int16 PCM in 1,024-sample (64 ms) chunks.
 */
class PcmProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._targetRate = 16000;
    this._chunkSize = 1024;
    this._outBuffer = new Int16Array(this._chunkSize);
    this._outPos = 0;
    this._ratio = sampleRate / this._targetRate;
    this._readPos = 0;
    this._acc = 0;
    this._accCount = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0] || input[0].length === 0) {
      return true;
    }

    const channel = input[0];
    for (let i = 0; i < channel.length; i++) {
      this._acc += channel[i];
      this._accCount += 1;
      this._readPos += 1;

      if (this._readPos >= this._ratio) {
        this._readPos -= this._ratio;
        const avg = this._accCount > 0 ? this._acc / this._accCount : 0;
        this._acc = 0;
        this._accCount = 0;

        const clamped = Math.max(-1, Math.min(1, avg));
        this._outBuffer[this._outPos++] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;

        if (this._outPos >= this._chunkSize) {
          let sumSq = 0;
          for (let j = 0; j < this._chunkSize; j++) {
            const norm = this._outBuffer[j] / 32768;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / this._chunkSize);
          const packet = this._outBuffer.slice(0);
          this.port.postMessage({ pcm: packet.buffer, rms }, [packet.buffer]);
          this._outPos = 0;
        }
      }
    }

    return true;
  }
}

registerProcessor('pcm-processor', PcmProcessor);
