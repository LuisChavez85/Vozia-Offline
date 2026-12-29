import { Check, Loader2, Square, Volume2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  VOICE_OPTIONS,
  type NarrationStyle,
  type VoiceEngine,
  type VoiceId,
  type VoiceOption,
} from '../types';
import { readJsonResponse } from '../utils/http';

const VOICE_SAMPLES: Record<VoiceId, string> = {
  Kore: '¡Qué alegría leer contigo! Soy Clara, de México, con una voz cálida y expresiva.',
  Zephyr: 'Hola, soy Sofía, de Argentina. Te acompaño con una lectura serena y cercana.',
  Lucia: '¡Hola! Soy Lucía, de España. ¿Empezamos un nuevo capítulo juntos?',
  Elena: 'Hola, soy Elena, de España. Me encanta dar vida a cada página con claridad.',
  Valentina: 'Hola, soy Valentina, de Argentina. Mi tono es grave y cálido, ideal para literatura.',
  Camila: 'Hola, soy Camila, de Colombia. Te leo con una cadencia suave, natural y amable.',
  Mariana: 'Hola, soy Mariana, de México. Leo tus libros y documentos con un ritmo ágil y claro.',
  Puck: 'Hola, soy Diego, de España. Te acompaño con una entonación equilibrada y ágil.',
  Fenrir: 'Hola, soy Tomás, de España. Una voz serena y firme para historia y clásicos.',
  Victor: 'Hola, soy Víctor, de España. Mi registro grave y cálido es ideal para novelas y cartas.',
  Alvaro: 'Hola, soy Álvaro, de España. Lectura nítida de alta definición para ensayos largos.',
  Nicolas: 'Hola, soy Nicolás, de Colombia. Te leo con una voz profunda, sobria y reposada.',
  Emilio: 'Hola, soy Emilio, de México. Una narración natural y pausada para disfrutar sin prisa.',
  Gabriel: 'Hola, soy Gabriel, de España. Registro profundo y firme para crónicas y misterio.',
};

const ACCENT_FILTERS = ['Todas', 'México', 'Colombia', 'Argentina', 'España'] as const;
type AccentFilter = (typeof ACCENT_FILTERS)[number];

// Shared in-memory preview audio cache so re-testing any voice is instant
const previewUrlCache = new Map<string, string>();
const previewInFlight = new Map<string, Promise<string>>();

const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

function base64ToBlobUrl(base64: string, mimeType: string): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return URL.createObjectURL(new Blob([bytes], { type: mimeType || 'audio/wav' }));
}

interface VoicePickerProps {
  selectedVoice: VoiceId;
  voiceEngine?: VoiceEngine;
  narrationStyle?: NarrationStyle;
  compact?: boolean;
  onSelect: (voiceId: VoiceId) => void;
  onBeforePreview?: () => void;
  onChangeEngine?: (engine: VoiceEngine) => void;
}

export function VoicePicker({
  selectedVoice,
  voiceEngine = 'local',
  narrationStyle = 'literaria',
  compact = false,
  onSelect,
  onBeforePreview,
  onChangeEngine,
}: VoicePickerProps) {
  const [previewingId, setPreviewingId] = useState<VoiceId | null>(null);
  const [loadingId, setLoadingId] = useState<VoiceId | null>(null);
  const [error, setError] = useState('');
  const [activeEngine, setActiveEngine] = useState<VoiceEngine>(voiceEngine);
  const [accentFilter, setAccentFilter] = useState<AccentFilter>('Todas');

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUnlockedRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setActiveEngine(voiceEngine);
  }, [voiceEngine]);

  const stopPreview = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
    }
    setPreviewingId(null);
    setLoadingId(null);
  };

  useEffect(() => {
    return () => {
      stopPreview();
    };
  }, []);

  const unlockAudio = () => {
    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.preload = 'auto';
    }
    if (audioUnlockedRef.current) return;
    const el = audioRef.current;
    el.src = SILENT_WAV_DATA_URI;
    el.muted = true;
    void el
      .play()
      .then(() => {
        el.pause();
        el.muted = false;
        audioUnlockedRef.current = true;
      })
      .catch(() => {
        el.muted = false;
      });
  };

  const handleEngineSwitch = (nextEngine: VoiceEngine) => {
    stopPreview();
    setError('');
    setActiveEngine(nextEngine);
    onChangeEngine?.(nextEngine);
  };

  const handlePreview = async (voice: VoiceOption) => {
    setError('');
    if (previewingId === voice.id || loadingId === voice.id) {
      stopPreview();
      return;
    }

    onBeforePreview?.();
    stopPreview();

    const sampleText = VOICE_SAMPLES[voice.id];
    unlockAudio();

    const cacheKey = `${activeEngine}|${voice.id}|${narrationStyle}`;
    const cachedUrl = previewUrlCache.get(cacheKey);
    if (cachedUrl) {
      if (!audioRef.current) audioRef.current = new Audio();
      audioRef.current.muted = false;
      audioRef.current.src = cachedUrl;
      audioRef.current.onended = () => setPreviewingId(null);
      audioRef.current.onerror = () => {
        setPreviewingId(null);
        setError('No se pudo reproducir la muestra de voz.');
      };
      setPreviewingId(voice.id);
      await audioRef.current.play().catch(() => {
        setPreviewingId(null);
        setError('Pulsa de nuevo para reproducir la muestra.');
      });
      return;
    }

    setLoadingId(voice.id);
    const controller = new AbortController();
    abortRef.current = controller;
    const timeoutId = window.setTimeout(
      () => controller.abort(),
      activeEngine === 'local' ? 22000 : 12000
    );

    try {
      let pending = previewInFlight.get(cacheKey);
      if (!pending) {
        pending = (async () => {
          const res = await fetch('/api/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: sampleText,
              voice: voice.id,
              style: narrationStyle,
              language: 'es-ES',
              engine: activeEngine,
            }),
            signal: controller.signal,
          });
          const data = await readJsonResponse<{
            audioBase64?: string;
            mimeType?: string;
            error?: string;
            code?: string;
          }>(res, 'No se pudo cargar la muestra de voz.');
          if (!res.ok || !data.audioBase64) {
            const err = new Error(data.error || 'No se pudo generar la muestra de voz.') as Error & {
              code?: string;
            };
            err.code = data.code;
            throw err;
          }
          const url = base64ToBlobUrl(data.audioBase64, data.mimeType || 'audio/wav');
          previewUrlCache.set(cacheKey, url);
          return url;
        })().finally(() => {
          previewInFlight.delete(cacheKey);
        });
        previewInFlight.set(cacheKey, pending);
      }

      const url = await pending;
      if (controller.signal.aborted) return;
      if (!audioRef.current) audioRef.current = new Audio();
      audioRef.current.muted = false;
      audioRef.current.src = url;
      audioRef.current.onended = () => setPreviewingId(null);
      audioRef.current.onerror = () => {
        setPreviewingId(null);
        setError('No se pudo reproducir la muestra de voz.');
      };
      setLoadingId(null);
      setPreviewingId(voice.id);
      await audioRef.current.play();
    } catch (err) {
      const msg =
        controller.signal.aborted
          ? 'La muestra de voz tardó demasiado.'
          : err instanceof Error
            ? err.message
            : 'No se pudo probar esta voz.';
      setError(msg);
      setLoadingId(null);
      setPreviewingId(null);
    } finally {
      window.clearTimeout(timeoutId);
    }
  };

  const filteredVoices = useMemo(() => {
    if (accentFilter === 'Todas') return VOICE_OPTIONS;
    return VOICE_OPTIONS.filter((v) => v.accent === accentFilter);
  }, [accentFilter]);

  const femaleVoices = filteredVoices.filter((v) => v.gender === 'female');
  const maleVoices = filteredVoices.filter((v) => v.gender === 'male');

  const renderGroup = (label: string, list: VoiceOption[]) => {
    if (list.length === 0) return null;
    return (
      <div className="space-y-2">
        <p className="text-[11px] tracking-[0.12em] uppercase text-[#665F57] dark:text-[#9E978C]">
          {label} ({list.length})
        </p>
        <div
          className={
            compact
              ? 'space-y-1.5 max-h-52 overflow-y-auto pr-0.5'
              : 'grid grid-cols-1 sm:grid-cols-2 gap-2.5'
          }
        >
          {list.map((voice, idx) => {
            const isSelected = selectedVoice === voice.id;
            const isLoading = loadingId === voice.id;
            const isPreviewing = previewingId === voice.id;
            const spanFull = !compact && list.length % 2 === 1 && idx === list.length - 1;

            return (
              <div
                key={voice.id}
                className={`flex items-center justify-between gap-3 px-3.5 py-2.5 border transition-colors ${
                  spanFull ? 'sm:col-span-2' : ''
                } ${
                  isSelected
                    ? 'border-[#1B4332] dark:border-[#C8A878] bg-[#1B4332]/[0.07] dark:bg-[#C8A878]/[0.12]'
                    : 'border-[#E4DDD2] dark:border-[#2F2B26] bg-[#FAF8F4] dark:bg-[#141311]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelect(voice.id)}
                  className="flex-1 min-w-0 text-left flex items-center gap-2.5"
                  aria-pressed={isSelected}
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                      isSelected
                        ? 'border-[#1B4332] bg-[#1B4332] text-[#FAF8F4] dark:border-[#C8A878] dark:bg-[#C8A878] dark:text-[#141311]'
                        : 'border-[#CFC6B8] dark:border-[#3A352E]'
                    }`}
                  >
                    {isSelected && <Check className="h-2.5 w-2.5" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-[#1C1917] dark:text-[#F1EDE5] leading-tight">
                      {voice.name}
                    </span>
                    <span className="block mt-0.5 text-[11px] font-normal text-[#665F57] dark:text-[#9E978C] leading-tight">
                      {voice.accent} · {voice.tone}
                    </span>
                    {!compact && (
                      <span className="block mt-0.5 text-[11px] text-[#665F57] dark:text-[#9E978C] leading-snug">
                        {voice.description}
                      </span>
                    )}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void handlePreview(voice)}
                  aria-label={
                    isPreviewing
                      ? `Detener muestra de ${voice.name}`
                      : `Escuchar muestra de ${voice.name}`
                  }
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium border whitespace-nowrap shrink-0 transition-colors ${
                    isPreviewing
                      ? 'border-[#1B4332] bg-[#1B4332] text-[#FAF8F4] dark:border-[#C8A878] dark:bg-[#C8A878] dark:text-[#141311]'
                      : 'border-[#E4DDD2] dark:border-[#2F2B26] text-[#1C1917] dark:text-[#F1EDE5] hover:bg-[#F3EFE8] dark:hover:bg-[#1E1C19]'
                  }`}
                >
                  {isLoading ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : isPreviewing ? (
                    <Square className="h-3 w-3" />
                  ) : (
                    <Volume2 className="h-3 w-3" />
                  )}
                  {isLoading ? 'Cargando' : isPreviewing ? 'Detener' : 'Escuchar'}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div
        role="group"
        aria-label="Motor de narración"
        className="grid grid-cols-2 gap-1 p-1 bg-[#EAE5DC] dark:bg-[#141311] border border-[#E4DDD2] dark:border-[#2F2B26]"
      >
        {[
          { id: 'local' as VoiceEngine, label: 'Neurales (14)' },
          { id: 'gemini' as VoiceEngine, label: 'IA nube' },
        ].map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => handleEngineSwitch(opt.id)}
            className={`py-1.5 px-2 text-xs font-medium transition-colors whitespace-nowrap ${
              activeEngine === opt.id
                ? 'bg-[#FAF8F4] dark:bg-[#25221E] text-[#1C1917] dark:text-[#F1EDE5]'
                : 'text-[#665F57] dark:text-[#9E978C]'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {activeEngine === 'local' ? (
        <p className="text-[11px] leading-snug text-[#665F57] dark:text-[#9E978C]">
          14 voces neuronales en español (7 mujeres y 7 hombres) de México, Colombia, Argentina y España. Sin límite diario de uso.
        </p>
      ) : (
        <p className="text-[11px] leading-snug text-[#665F57] dark:text-[#9E978C]">
          Motor opcional en la nube (plan gratuito sujeto a 10 solicitudes/día; si se agota cambia a las voces neuronales integradas).
        </p>
      )}

      {!compact && (
        <div
          role="group"
          aria-label="Filtrar por país"
          className="flex items-center gap-4 overflow-x-auto border-b border-[#E4DDD2] dark:border-[#2F2B26]"
        >
          {ACCENT_FILTERS.map((accent) => {
            const active = accentFilter === accent;
            return (
              <button
                key={accent}
                type="button"
                onClick={() => setAccentFilter(accent)}
                className={`relative pb-2 text-xs whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'font-medium text-[#1B4332] dark:text-[#C8A878]'
                    : 'text-[#665F57] dark:text-[#9E978C] hover:text-[#1C1917] dark:hover:text-[#F1EDE5]'
                }`}
              >
                {accent}
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[1.5px] bg-[#1B4332] dark:bg-[#C8A878]" />
                )}
              </button>
            );
          })}
        </div>
      )}

      {renderGroup('Voces femeninas', femaleVoices)}
      {renderGroup('Voces masculinas', maleVoices)}
      {error && (
        <div
          className="text-xs leading-relaxed p-2.5 bg-amber-50 dark:bg-amber-950/35 border border-amber-300/60 dark:border-amber-700/60 text-amber-950 dark:text-amber-100 flex flex-wrap items-center justify-between gap-2"
          role="alert"
        >
          <span>{error}</span>
          {activeEngine !== 'local' && (
            <button
              type="button"
              onClick={() => handleEngineSwitch('local')}
              className="font-medium underline whitespace-nowrap shrink-0"
            >
              Usar voces neurales gratis
            </button>
          )}
        </div>
      )}
    </div>
  );
}
