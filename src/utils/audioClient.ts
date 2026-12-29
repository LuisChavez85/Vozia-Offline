import { readJsonResponse } from './http';

// Tiny valid silent WAV used to unlock HTMLAudioElement inside user gesture on mobile browsers
export const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

export function base64ToBlobUrl(base64: string, mimeType: string): string {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return URL.createObjectURL(new Blob([bytes], { type: mimeType || 'audio/wav' }));
}

export interface FetchTtsParams {
  text: string;
  voice: string;
  style: string;
  language?: string;
  signal?: AbortSignal;
}

/**
 * Fetches synthesized narration audio from `/api/tts`.
 * Requests binary `audio/wav` directly to eliminate JSON base64 overhead (+33%) on mobile.
 * Falls back transparently if a proxy/response returns JSON `{ audioBase64 }`.
 */
export async function fetchTtsAudioBlobUrl({
  text,
  voice,
  style,
  language = 'es-ES',
  signal,
}: FetchTtsParams): Promise<string> {
  const res = await fetch('/api/tts', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'audio/wav, application/json',
    },
    body: JSON.stringify({ text, voice, style, language }),
    signal,
  });

  const contentType = (res.headers.get('content-type') || '').toLowerCase();

  if (res.ok && contentType.startsWith('audio/')) {
    const blob = await res.blob();
    if (blob.size <= 44) {
      throw new Error('El servicio de voz devolvió un clip vacío.');
    }
    return URL.createObjectURL(blob);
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

  return base64ToBlobUrl(data.audioBase64, data.mimeType || 'audio/wav');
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
