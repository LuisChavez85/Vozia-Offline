import { Check, Loader2, Square, Volume2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  VOICE_OPTIONS,
  type NarrationStyle,
  type VoiceId,
  type VoiceOption,
} from '../types';
import {
  fetchTtsAudioBlobUrl,
  SILENT_WAV_DATA_URI,
} from '../utils/audioClient';

const VOICE_SAMPLES: Record<VoiceId, string> = {
  Kore: '¡Qué alegría leer contigo! Soy Clara, de México, con una voz cálida y expresiva.',
  Zephyr: 'Hola, soy Sofía, de Argentina. Te acompaño con una lectura serena y cercana.',
  Lucia: '¡Hola! Soy Lucía, de España. ¿Empezamos un nuevo capítulo juntos?',
  Elena: 'Hola, soy Elena, de España. Me encanta dar vida a cada página con claridad.',
  Valentina: 'Hola, soy Valentina, de Argentina. Mi tono es grave y cálido, ideal para literatura.',
  Camila: 'Hola, soy Camila, de Colombia. Te leo con una cadencia suave, natural y amable.',
  Mariana: 'Hola, soy Mariana, de México. Leo tus libros y documentos con un ritmo ágil y claro.',
  Alba: 'Hola, soy Alba, de España. Narro tus audiolibros con una voz rica, cercana y muy expresiva.',
  Esther: '¡Hola! Soy Esther, de España. Me encanta leer cada historia con dicción clara y natural.',
  Angelina: 'Hola, soy Angelina, de España. Te acompaño con una voz luminosa, ágil y entonada.',
  Puck: 'Hola, soy Diego, de España. Te acompaño con una entonación equilibrada y ágil.',
  Fenrir: 'Hola, soy Tomás, de España. Una voz serena y firme para historia y clásicos.',
  Victor: 'Hola, soy Víctor, de España. Mi registro grave y cálido es ideal para novelas y cartas.',
  Alvaro: 'Hola, soy Álvaro, de España. Lectura nítida de alta definición para ensayos largos.',
  Nicolas: 'Hola, soy Nicolás, de Colombia. Te leo con una voz profunda, sobria y reposada.',
  Emilio: 'Hola, soy Emilio, de México. Una narración natural y pausada para disfrutar sin prisa.',
  Gabriel: 'Hola, soy Gabriel, de España. Registro profundo y firme para crónicas y misterio.',
  Bruno: 'Hola, soy Bruno, de España. Te leo con una voz cálida, firme y de ritmo cinematográfico.',
  Rodrigo: 'Hola, soy Rodrigo, de España. Mi tono sereno y expresivo es ideal para ficción y ensayo.',
  Martin: 'Hola, soy Martín, de España. Una voz grave y reposada para disfrutar cada capítulo con calma.',
};

const ACCENT_FILTERS = ['Todas', 'México', 'Colombia', 'Argentina', 'España'] as const;
type AccentFilter = (typeof ACCENT_FILTERS)[number];

// Shared in-memory preview audio cache so re-testing any voice is instant
const previewUrlCache = new Map<string, string>();
const previewInFlight = new Map<string, Promise<string>>();

interface VoicePickerProps {
  selectedVoice: VoiceId;
  narrationStyle?: NarrationStyle;
  compact?: boolean;
  onSelect: (voiceId: VoiceId) => void;
  onBeforePreview?: () => void;
}

export function VoicePicker({
  selectedVoice,
  narrationStyle = 'literaria',
  compact = false,
  onSelect,
  onBeforePreview,
}: VoicePickerProps) {
  const [previewingId, setPreviewingId] = useState<VoiceId | null>(null);
  const [loadingId, setLoadingId] = useState<VoiceId | null>(null);
  const [error, setError] = useState('');
  const [accentFilter, setAccentFilter] = useState<AccentFilter>('Todas');

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUnlockedRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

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

    const cacheKey = `local|${voice.id}|${narrationStyle}`;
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
    const timeoutId = window.setTimeout(() => controller.abort(), 45000);

    try {
      let pending = previewInFlight.get(cacheKey);
      if (!pending) {
        pending = (async () => {
          const url = await fetchTtsAudioBlobUrl({
            text: sampleText,
            voice: voice.id,
            style: narrationStyle,
            language: 'es-ES',
            signal: controller.signal,
          });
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
      <p className="text-[11px] leading-snug text-[#665F57] dark:text-[#9E978C]">
        20 voces neuronales en español (10 mujeres y 10 hombres) de México, Colombia, Argentina y España. Sin límite diario de uso.
      </p>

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

      {renderGroup('Voces femeninas', femaleVoices)}
      {renderGroup('Voces masculinas', maleVoices)}
      {error && (
        <div
          className="text-xs leading-relaxed p-2.5 bg-amber-50 dark:bg-amber-950/35 border border-amber-300/60 dark:border-amber-700/60 text-amber-950 dark:text-amber-100"
          role="alert"
        >
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
