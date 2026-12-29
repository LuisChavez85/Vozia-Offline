export interface PlayClipOptions {
  playbackRate?: number;
  startRatio?: number;
  preferWebAudio?: boolean;
  onProgress?: (ratio: number, currentTime: number, duration: number) => void;
  onEnded?: () => void;
  onError?: (message: string) => void;
}

export interface AudioBufferPayload {
  arrayBuffer: ArrayBuffer;
  mimeType: string;
}

export function isValidWavHeader(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength <= 44) return false;
  const view = new Uint8Array(buffer, 0, 12);
  const riff = String.fromCharCode(view[0], view[1], view[2], view[3]);
  const wave = String.fromCharCode(view[8], view[9], view[10], view[11]);
  return riff === 'RIFF' && wave === 'WAVE';
}

export function isPlayAbortError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: string }).name;
  return name === 'AbortError';
}

type AudioContextCtor = typeof AudioContext;

function getAudioContextConstructor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

// 50ms valid silent mono 16-bit PCM WAV (reliable on mobile Safari & Android Chrome)
const SILENT_50MS_WAV_DATA_URI = (() => {
  const sampleRate = 8000;
  const numSamples = 400; // 50ms
  const byteRate = sampleRate * 2;
  const dataSize = numSamples * 2;
  const bytes = new Uint8Array(44 + dataSize);
  const view = new DataView(bytes.buffer);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) bytes[offset + i] = s.charCodeAt(i);
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return typeof btoa === 'function' ? `data:audio/wav;base64,${btoa(binary)}` : '';
})();

/**
 * Dual-engine audio player built for reliable playback on installed mobile PWAs
 * (Android Chrome WebAPK & iOS Safari Home Screen WebApp).
 *
 * - Unlocks BOTH AudioContext and a DOM-attached <audio playsInline> synchronously on user tap.
 * - Uses HTMLAudioElement for reading (lock-screen Media Session / Bluetooth) and automatically
 *   falls back to the unlocked Web Audio API AudioContext if async blob playback is blocked or fails.
 * - Uses Web Audio API directly for voice previews so previews play reliably on the first tap.
 */
export class MobileAudioPlayer {
  private audioEl: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private activeBuffer: AudioBuffer | null = null;
  private activeBlobUrl: string | null = null;
  private progressTimer: number | null = null;
  private htmlUnlocked = false;
  private playGen = 0;
  private usingWebAudio = false;
  private webAudioStartCtxTime = 0;
  private webAudioOffsetSec = 0;
  private webAudioRate = 1;
  private activeCallbacks: Pick<PlayClipOptions, 'onProgress' | 'onEnded' | 'onError'> = {};

  private ensureAudioElement(): HTMLAudioElement | null {
    if (typeof document === 'undefined') return null;
    if (!this.audioEl) {
      const el = document.createElement('audio');
      el.preload = 'auto';
      el.setAttribute('playsinline', '');
      el.setAttribute('webkit-playsinline', '');
      el.style.display = 'none';
      el.dataset.voziaAudio = 'true';
      document.body.appendChild(el);
      this.audioEl = el;
    }
    return this.audioEl;
  }

  private ensureAudioContext(): AudioContext | null {
    if (this.audioCtx) return this.audioCtx;
    const Ctor = getAudioContextConstructor();
    if (!Ctor) return null;
    try {
      this.audioCtx = new Ctor();
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  /**
   * Call synchronously inside click/tap handlers so mobile browsers grant playback
   * permission before any async `/api/tts` fetch completes.
   */
  public unlock(): void {
    const ctx = this.ensureAudioContext();
    if (ctx) {
      try {
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
        // Play a 1-sample silent buffer synchronously to permanently unlock iOS/Android AudioContext
        const silentBuf = ctx.createBuffer(1, 1, Math.max(8000, ctx.sampleRate || 22050));
        const src = ctx.createBufferSource();
        src.buffer = silentBuf;
        src.connect(ctx.destination);
        src.start(0);
      } catch {
        // Ignore browser quirks
      }
    }

    const el = this.ensureAudioElement();
    if (el && !this.htmlUnlocked && SILENT_50MS_WAV_DATA_URI) {
      // Only unlock when element is idle so we never race with an active playback src
      if (el.paused && !this.activeBlobUrl) {
        el.muted = false;
        el.volume = 1;
        el.src = SILENT_50MS_WAV_DATA_URI;
        el.play()
          .then(() => {
            if (!this.activeBlobUrl && el.src === SILENT_50MS_WAV_DATA_URI) {
              el.pause();
            }
            this.htmlUnlocked = true;
          })
          .catch(() => {
            // AudioContext fallback will handle playback if HTMLAudioElement stays locked
          });
      }
    }
  }

  public stop(): void {
    this.playGen += 1;
    this.usingWebAudio = false;
    this.activeCallbacks = {};

    if (this.progressTimer !== null) {
      window.clearInterval(this.progressTimer);
      this.progressTimer = null;
    }

    if (this.activeSource) {
      try {
        this.activeSource.onended = null;
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // Already stopped
      }
      this.activeSource = null;
    }
    this.activeBuffer = null;

    if (this.audioEl) {
      this.audioEl.onended = null;
      this.audioEl.onerror = null;
      this.audioEl.ontimeupdate = null;
      try {
        this.audioEl.pause();
      } catch {
        // Ignore
      }
    }

    if (this.activeBlobUrl) {
      try {
        URL.revokeObjectURL(this.activeBlobUrl);
      } catch {
        // Ignore
      }
      this.activeBlobUrl = null;
    }
  }

  public setPlaybackRate(rate: number): void {
    const safeRate = Math.max(0.5, Math.min(2.5, Number.isFinite(rate) ? rate : 1));
    if (this.usingWebAudio && this.activeSource && this.audioCtx && this.activeBuffer) {
      // Preserve current playback position when changing speed in Web Audio
      const elapsed = Math.max(0, this.audioCtx.currentTime - this.webAudioStartCtxTime);
      this.webAudioOffsetSec = Math.min(
        this.activeBuffer.duration,
        this.webAudioOffsetSec + elapsed * this.webAudioRate
      );
      this.webAudioStartCtxTime = this.audioCtx.currentTime;
      this.webAudioRate = safeRate;
      try {
        this.activeSource.playbackRate.value = safeRate;
      } catch {
        // Ignore
      }
    } else if (this.audioEl) {
      this.audioEl.playbackRate = safeRate;
    }
  }

  public seekRatio(rawRatio: number): boolean {
    const ratio = Math.max(0, Math.min(0.995, rawRatio));
    if (this.usingWebAudio && this.activeBuffer && this.audioCtx) {
      const targetSec = ratio * this.activeBuffer.duration;
      this.startWebAudioNode(
        this.activeBuffer,
        targetSec,
        this.webAudioRate,
        this.playGen
      );
      return true;
    }
    if (
      this.audioEl &&
      this.audioEl.duration &&
      Number.isFinite(this.audioEl.duration) &&
      !this.audioEl.paused
    ) {
      this.audioEl.currentTime = Math.max(0, Math.min(this.audioEl.duration - 0.05, ratio * this.audioEl.duration));
      return true;
    }
    return false;
  }

  public async play(
    payload: AudioBufferPayload,
    options: PlayClipOptions = {}
  ): Promise<void> {
    this.stop();
    const gen = this.playGen;
    const rate = Math.max(0.5, Math.min(2.5, options.playbackRate ?? 1));
    const startRatio = Math.max(0, Math.min(0.99, options.startRatio ?? 0));
    this.activeCallbacks = {
      onProgress: options.onProgress,
      onEnded: options.onEnded,
      onError: options.onError,
    };

    const preferWebAudio = Boolean(options.preferWebAudio);
    if (preferWebAudio) {
      const ok = await this.tryPlayWebAudio(payload.arrayBuffer, rate, startRatio, gen);
      if (ok || gen !== this.playGen) return;
      const htmlOk = await this.tryPlayHtmlAudio(payload, rate, startRatio, gen);
      if (!htmlOk && gen === this.playGen) {
        this.activeCallbacks.onError?.('Toca de nuevo para escuchar el audio.');
      }
      return;
    }

    // Primary path for full reading: HTMLAudioElement (supports lock screen & Media Session)
    const htmlOk = await this.tryPlayHtmlAudio(payload, rate, startRatio, gen);
    if (htmlOk || gen !== this.playGen) return;

    // Seamless fallback for mobile PWAs that block async HTMLAudioElement blob playback
    const webOk = await this.tryPlayWebAudio(payload.arrayBuffer, rate, startRatio, gen);
    if (!webOk && gen === this.playGen) {
      this.activeCallbacks.onError?.(
        'Tu navegador bloqueó la reproducción automática. Pulsa de nuevo en reproducir.'
      );
    }
  }

  private async tryPlayHtmlAudio(
    payload: AudioBufferPayload,
    rate: number,
    startRatio: number,
    gen: number
  ): Promise<boolean> {
    const el = this.ensureAudioElement();
    if (!el) return false;

    const mime = payload.mimeType && payload.mimeType.startsWith('audio/')
      ? payload.mimeType
      : 'audio/wav';
    const blob = new Blob([payload.arrayBuffer], { type: mime });
    const url = URL.createObjectURL(blob);
    this.activeBlobUrl = url;
    this.usingWebAudio = false;

    return new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };

      el.muted = false;
      el.volume = 1;
      el.playbackRate = rate;
      el.src = url;
      el.load();

      el.ontimeupdate = () => {
        if (gen !== this.playGen || !el.duration || !Number.isFinite(el.duration)) return;
        const ratio = Math.max(0, Math.min(1, el.currentTime / el.duration));
        this.activeCallbacks.onProgress?.(ratio, el.currentTime, el.duration);
      };

      el.onended = () => {
        if (gen !== this.playGen) return;
        this.activeCallbacks.onEnded?.();
      };

      el.onerror = () => {
        if (gen !== this.playGen) {
          finish(false);
          return;
        }
        if (!settled) {
          finish(false);
        } else {
          // Runtime decode failure after play() resolved: fall back to Web Audio
          void this.tryPlayWebAudio(payload.arrayBuffer, rate, 0, gen).then((ok) => {
            if (!ok && gen === this.playGen) {
              this.activeCallbacks.onError?.('No se pudo reproducir el fragmento de audio.');
            }
          });
        }
      };

      el.play()
        .then(() => {
          if (gen !== this.playGen) {
            finish(false);
            return;
          }
          this.htmlUnlocked = true;
          if (startRatio > 0 && el.duration && Number.isFinite(el.duration)) {
            try {
              el.currentTime = Math.max(0, Math.min(el.duration - 0.05, startRatio * el.duration));
            } catch {
              // Ignore seek before metadata
            }
          }
          finish(true);
        })
        .catch(() => {
          finish(false);
        });
    });
  }

  private async tryPlayWebAudio(
    arrayBuffer: ArrayBuffer,
    rate: number,
    startRatio: number,
    gen: number
  ): Promise<boolean> {
    const ctx = this.ensureAudioContext();
    if (!ctx) return false;

    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      if (gen !== this.playGen) return false;

      // Always slice() because decodeAudioData detaches the passed ArrayBuffer
      const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
      if (gen !== this.playGen) return false;

      this.activeBuffer = decoded;
      this.usingWebAudio = true;
      const startSec = Math.max(0, Math.min(decoded.duration - 0.05, startRatio * decoded.duration));
      this.startWebAudioNode(decoded, startSec, rate, gen);
      return true;
    } catch {
      return false;
    }
  }

  private startWebAudioNode(
    buffer: AudioBuffer,
    offsetSec: number,
    rate: number,
    gen: number
  ): void {
    const ctx = this.audioCtx;
    if (!ctx) return;

    if (this.progressTimer !== null) {
      window.clearInterval(this.progressTimer);
      this.progressTimer = null;
    }
    if (this.activeSource) {
      try {
        this.activeSource.onended = null;
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // Ignore
      }
      this.activeSource = null;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    source.connect(ctx.destination);

    this.activeSource = source;
    this.webAudioOffsetSec = offsetSec;
    this.webAudioRate = rate;
    this.webAudioStartCtxTime = ctx.currentTime;

    source.onended = () => {
      if (gen !== this.playGen || this.activeSource !== source) return;
      if (this.progressTimer !== null) {
        window.clearInterval(this.progressTimer);
        this.progressTimer = null;
      }
      this.activeSource = null;
      this.activeCallbacks.onEnded?.();
    };

    this.progressTimer = window.setInterval(() => {
      if (gen !== this.playGen || !this.audioCtx || this.activeSource !== source) return;
      const elapsed = Math.max(0, this.audioCtx.currentTime - this.webAudioStartCtxTime);
      const pos = Math.min(buffer.duration, this.webAudioOffsetSec + elapsed * this.webAudioRate);
      const ratio = buffer.duration > 0 ? Math.max(0, Math.min(1, pos / buffer.duration)) : 0;
      this.activeCallbacks.onProgress?.(ratio, pos, buffer.duration);
    }, 100);

    source.start(0, offsetSec);
  }

  public dispose(): void {
    this.stop();
    if (this.audioEl) {
      this.audioEl.remove();
      this.audioEl = null;
    }
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }
}
