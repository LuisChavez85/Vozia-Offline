import { readJsonResponse } from './http';

// Tiny valid silent WAV used to unlock HTMLAudioElement inside user gesture on mobile browsers
export const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

export function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export function base64ToBlobUrl(base64: string, mimeType: string): string {
  return URL.createObjectURL(
    new Blob([base64ToArrayBuffer(base64)], { type: mimeType || 'audio/wav' })
  );
}

export interface FetchTtsParams {
  text: string;
  voice: string;
  style: string;
  language?: string;
  signal?: AbortSignal;
}

export interface TtsAudioBufferResult {
  arrayBuffer: ArrayBuffer;
  mimeType: string;
}

/**
 * Fetches synthesized narration audio from `/api/tts` as a raw ArrayBuffer.
 * Works cleanly with both HTMLAudioElement (Blob) and Web Audio API (`decodeAudioData`),
 * eliminating base64 bloat (+33%) and proxy MIME quirks on mobile devices.
 */
export async function fetchTtsAudioBuffer({
  text,
  voice,
  style,
  language = 'es-ES',
  signal,
}: FetchTtsParams): Promise<TtsAudioBufferResult> {
  let res: Response;
  try {
    res = await fetch('/api/tts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'audio/wav, application/json',
      },
      body: JSON.stringify({ text, voice, style, language }),
      signal,
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new Error(
      'No se pudo conectar con el servidor de voces. Verifica tu conexión a internet.'
    );
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();

  if (res.ok && (contentType.startsWith('audio/') || contentType === 'application/octet-stream')) {
    const arrayBuffer = await res.arrayBuffer();
    if (arrayBuffer.byteLength <= 44) {
      throw new Error('El servicio de voz devolvió un clip vacío.');
    }
    return {
      arrayBuffer,
      mimeType: contentType.startsWith('audio/') ? contentType : 'audio/wav',
    };
  }

  // Some mobile proxies rewrite or drop Content-Type; sniff RIFF/WAVE header directly
  if (res.ok && !contentType.includes('application/json') && !contentType.includes('text/html')) {
    const arrayBuffer = await res.arrayBuffer();
    if (arrayBuffer.byteLength > 44) {
      const head = new Uint8Array(arrayBuffer, 0, 4);
      if (head[0] === 0x52 && head[1] === 0x49 && head[2] === 0x46 && head[3] === 0x46) {
        return { arrayBuffer, mimeType: 'audio/wav' };
      }
    }
  }

  const data = await readJsonResponse<{
    audioBase64?: string;
    mimeType?: string;
    error?: string;
    code?: string;
  }>(res, 'El servicio de voz no devolvió una respuesta válida.');

  if (!res.ok || !data.audioBase64) {
    const err = new Error(data.error || 'No se pudo sintetizar la voz.') as Error & {
      status?: number;
      code?: string;
    };
    err.status = res.status;
    err.code = data.code;
    throw err;
  }

  return {
    arrayBuffer: base64ToArrayBuffer(data.audioBase64),
    mimeType: data.mimeType || 'audio/wav',
  };
}

/**
 * Compatibility helper returning a Blob URL for synthesized narration audio.
 */
export async function fetchTtsAudioBlobUrl(params: FetchTtsParams): Promise<string> {
  const result = await fetchTtsAudioBuffer(params);
  return URL.createObjectURL(new Blob([result.arrayBuffer], { type: result.mimeType }));
}

export function cacheBlobUrlWithLimit(
  cache: Map<string, string>,
  key: string,
  url: string,
  maxEntries = 60
): void {
  if (cache.has(key)) {
    cache.delete(key);
    cache.set(key, url);
    return;
  }
  while (cache.size >= maxEntries) {
    const oldestKey = cache.keys().next().value;
    if (!oldestKey) break;
    const oldUrl = cache.get(oldestKey);
    if (oldUrl) URL.revokeObjectURL(oldUrl);
    cache.delete(oldestKey);
  }
  cache.set(key, url);
}

export interface MediaSessionMetadataInfo {
  title: string;
  author: string;
  chapterTitle: string;
  coverUrl?: string;
}

export interface MediaSessionHandlers {
  onPlay: () => void;
  onPause: () => void;
  onPrev: () => void;
  onNext: () => void;
  onStop?: () => void;
}

/**
 * Wires mobile lock-screen / Bluetooth headset controls via the Media Session API.
 */
export function updateMediaSessionMetadata(
  info: MediaSessionMetadataInfo,
  playbackState: 'none' | 'paused' | 'playing'
): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    const artwork =
      info.coverUrl && typeof MediaMetadata !== 'undefined'
        ? [{ src: info.coverUrl, sizes: '512x512', type: 'image/jpeg' }]
        : undefined;
    if (typeof MediaMetadata !== 'undefined') {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: info.chapterTitle ? `${info.title} · ${info.chapterTitle}` : info.title,
        artist: info.author || 'Vozia Offline',
        album: 'Vozia Offline',
        artwork,
      });
    }
    navigator.mediaSession.playbackState = playbackState;
  } catch {
    // Ignore unsupported browser quirks
  }
}

export function bindMediaSessionHandlers(handlers: MediaSessionHandlers): () => void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
    return () => {};
  }
  const actions: Array<[MediaSessionAction, MediaSessionActionHandler | null]> = [
    ['play', handlers.onPlay],
    ['pause', handlers.onPause],
    ['previoustrack', handlers.onPrev],
    ['nexttrack', handlers.onNext],
    ['stop', handlers.onStop ?? handlers.onPause],
  ];
  for (const [action, fn] of actions) {
    try {
      navigator.mediaSession.setActionHandler(action, fn);
    } catch {
      // Unsupported action in this browser
    }
  }
  return () => {
    for (const [action] of actions) {
      try {
        navigator.mediaSession.setActionHandler(action, null);
      } catch {
        // Ignore
      }
    }
  };
}

export function updateMediaSessionPosition(
  durationSeconds: number,
  positionSeconds: number,
  playbackRate: number
): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  if (typeof navigator.mediaSession.setPositionState !== 'function') return;
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return;
  try {
    navigator.mediaSession.setPositionState({
      duration: durationSeconds,
      position: Math.max(0, Math.min(durationSeconds, positionSeconds)),
      playbackRate: Math.max(0.5, Math.min(2.5, playbackRate || 1)),
    });
  } catch {
    // Ignore invalid position state errors
  }
}
