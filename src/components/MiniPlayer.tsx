import {
  Loader2,
  Maximize2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  X,
} from 'lucide-react';
import { VOICE_OPTIONS, type BookItem, type VoiceId } from '../types';
import { BookCover } from './BookCover';

interface MiniPlayerProps {
  book: BookItem;
  chapterTitle: string;
  progressPercent: number;
  voiceId: VoiceId;
  playbackRate: number;
  isPlaying: boolean;
  isLoading: boolean;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onChangeSpeed: (rate: number) => void;
  onOpenReader: () => void;
  onDismiss: () => void;
}

export function MiniPlayer({
  book,
  chapterTitle,
  progressPercent,
  voiceId,
  playbackRate,
  isPlaying,
  isLoading,
  onTogglePlay,
  onPrev,
  onNext,
  onChangeSpeed,
  onOpenReader,
  onDismiss,
}: MiniPlayerProps) {
  const voice = VOICE_OPTIONS.find((v) => v.id === voiceId);

  return (
    <aside
      aria-label="Reproductor activo"
      className="fixed bottom-0 inset-x-0 z-30 border-t border-[#E4DDD2] dark:border-[#2F2B26] bg-[#FAF8F4]/98 dark:bg-[#1A1815]/98 backdrop-blur-sm"
    >
      <div className="h-[2px] w-full bg-[#E4DDD2] dark:bg-[#2F2B26]">
        <div
          className="h-full bg-[#1B4332] dark:bg-[#C8A878] transition-all duration-300"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      <div className="mx-auto max-w-[1280px] h-16 px-4 sm:px-8 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onOpenReader}
          className="flex items-center gap-3 min-w-0 flex-1 text-left"
        >
          <div className="w-9 shrink-0 hidden sm:block">
            <BookCover book={book} showTitleOnFallback={false} />
          </div>
          <div className="min-w-0">
            <p className="font-display text-lg font-semibold leading-tight text-[#1C1917] dark:text-[#F1EDE5] truncate">
              {book.title}
            </p>
            <p className="text-xs text-[#665F57] dark:text-[#9E978C] truncate">
              {chapterTitle} · Voz: {voice?.name ?? 'Clara'}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onPrev}
            aria-label="Párrafo anterior"
            className="p-2 text-[#665F57] dark:text-[#9E978C] hover:text-[#1C1917] dark:hover:text-[#F1EDE5]"
          >
            <SkipBack className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pausar narración' : 'Reproducir narración'}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#1B4332] text-[#FAF8F4] dark:bg-[#C8A878] dark:text-[#141311] hover:bg-[#143326] dark:hover:bg-[#d6b889] transition-colors"
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : isPlaying ? (
              <Pause className="h-4 w-4" />
            ) : (
              <Play className="h-4 w-4 ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onNext}
            aria-label="Párrafo siguiente"
            className="p-2 text-[#665F57] dark:text-[#9E978C] hover:text-[#1C1917] dark:hover:text-[#F1EDE5]"
          >
            <SkipForward className="h-4 w-4" />
          </button>
        </div>

        <div className="hidden md:flex items-center gap-2 shrink-0">
          <label htmlFor="mini-speed-select" className="sr-only">
            Velocidad de narración
          </label>
          <select
            id="mini-speed-select"
            value={String(playbackRate)}
            onChange={(e) => onChangeSpeed(Number(e.target.value))}
            className="px-2 py-1.5 text-xs font-medium bg-[#FAF8F4] dark:bg-[#141311] border border-[#E4DDD2] dark:border-[#2F2B26] text-[#1C1917] dark:text-[#F1EDE5] tabular-nums outline-none"
          >
            {[0.75, 0.9, 1, 1.15, 1.25, 1.5, 1.75, 2].map((r) => (
              <option key={r} value={String(r)}>
                {r}×
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={onOpenReader}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1C1917] dark:text-[#F1EDE5] border border-[#E4DDD2] dark:border-[#2F2B26] hover:bg-[#F3EFE8] dark:hover:bg-[#25221E]"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            Abrir lectura
          </button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Cerrar reproductor"
            className="p-2 text-[#665F57] dark:text-[#9E978C] hover:text-[#1C1917] dark:hover:text-[#F1EDE5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
