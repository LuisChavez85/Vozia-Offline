import {
  ArrowLeft,
  Bookmark as BookmarkIcon,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  FileText,
  Headphones,
  Loader2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  SkipBack,
  SkipForward,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  NARRATION_STYLES,
  VOICE_OPTIONS,
  type BookItem,
  type Bookmark,
  type NarrationStyle,
  type ReaderSettings,
} from '../types';
import { readJsonResponse } from '../utils/http';
import {
  buildSpoilerFreeExcerpt,
  getFormatLabel,
  searchInBook,
} from '../utils/library';
import { computeSentenceWindows, splitIntoSentences } from '../utils/readingHighlight';
import { loadOriginalFileBlob } from '../utils/storage';
import { useModalA11y } from '../utils/useModalA11y';
import { VoicePicker } from './VoicePicker';

interface ReaderStudioProps {
  book: BookItem;
  chapterIndex: number;
  paragraphIndex: number;
  activeSentenceIndex: number;
  audioProgressRatio: number;
  progressPercent: number;
  bookmarks: Bookmark[];
  settings: ReaderSettings;
  isPlaying: boolean;
  isLoadingAudio: boolean;
  audioError: string;
  sleepTimerLabel: string | null;
  onBack: () => void;
  onSelectPosition: (chapterIndex: number, paragraphIndex: number, autoPlay?: boolean) => void;
  onTogglePlay: () => void;
  onPauseForPreview: () => void;
  onPrevParagraph: () => void;
  onNextParagraph: () => void;
  onSettingsChange: (next: Partial<ReaderSettings>) => void;
  onSetSleepTimer: (mode: 'off' | '15' | '30' | '45' | 'chapter') => void;
  onAddBookmark: (note: string) => void;
  onDeleteBookmark: (id: string) => void;
  onSeekRatio: (ratio: number, startIfPaused?: boolean) => void;
  onMarkFinished: () => void;
  onResetProgress: () => void;
}

type SideTab = 'chapters' | 'bookmarks' | 'summary';
type PdfViewMode = 'sync' | 'split' | 'pdf';

export function ReaderStudio({
  book,
  chapterIndex,
  paragraphIndex,
  activeSentenceIndex,
  audioProgressRatio,
  progressPercent,
  bookmarks,
  settings,
  isPlaying,
  isLoadingAudio,
  audioError,
  sleepTimerLabel,
  onBack,
  onSelectPosition,
  onTogglePlay,
  onPauseForPreview,
  onPrevParagraph,
  onNextParagraph,
  onSettingsChange,
  onSetSleepTimer,
  onAddBookmark,
  onDeleteBookmark,
  onSeekRatio,
  onMarkFinished,
  onResetProgress,
}: ReaderStudioProps) {
  const [sideTab, setSideTab] = useState<SideTab>('chapters');
  const [showAudioControls, setShowAudioControls] = useState(true);
  const [showVoiceModal, setShowVoiceModal] = useState(false);
  const [pdfViewMode, setPdfViewMode] = useState<PdfViewMode>('sync');
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [bookmarkNote, setBookmarkNote] = useState('');
  const [showBookmarkForm, setShowBookmarkForm] = useState(false);
  const [bookSearchQuery, setBookSearchQuery] = useState('');

  const [summary, setSummary] = useState('');
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState('');

  const voiceDialogRef = useRef<HTMLDivElement>(null);
  const closeVoiceModal = useCallback(() => setShowVoiceModal(false), []);
  useModalA11y(showVoiceModal, voiceDialogRef, closeVoiceModal);

  const searchResults = useMemo(
    () => searchInBook(book.chapters, bookSearchQuery, 30),
    [book.chapters, bookSearchQuery]
  );

  const activeSentenceRef = useRef<HTMLSpanElement | null>(null);
  const activeParaRef = useRef<HTMLParagraphElement | null>(null);
  const currentChapter = book.chapters[chapterIndex] ?? book.chapters[0];
  const bookBookmarks = bookmarks.filter((b) => b.bookId === book.id);
  const activeVoice = VOICE_OPTIONS.find((v) => v.id === settings.voiceId) ?? VOICE_OPTIONS[0];

  // Always start on readable synchronized text ('sync') so content is immediately visible on mobile and desktop
  useEffect(() => {
    let url: string | null = null;
    setPdfViewMode('sync');
    if (!book.hasOriginalPdf) {
      setPdfUrl(null);
      return;
    }
    void loadOriginalFileBlob(book.id).then((blob) => {
      if (!blob) return;
      url = URL.createObjectURL(blob);
      setPdfUrl(url);
    });
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [book.id, book.hasOriginalPdf]);

  // Smooth auto-scroll following the active sentence/paragraph during live narration
  useEffect(() => {
    if (!settings.autoScroll || !isPlaying || pdfViewMode === 'pdf') return;
    const target = activeSentenceRef.current ?? activeParaRef.current;
    target?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    });
  }, [chapterIndex, paragraphIndex, activeSentenceIndex, settings.autoScroll, isPlaying, pdfViewMode]);

  const handleGenerateSummary = async () => {
    setSummaryLoading(true);
    setSummaryError('');
    try {
      const excerpt = buildSpoilerFreeExcerpt(
        book.chapters,
        chapterIndex,
        paragraphIndex
      );
      const res = await fetch('/api/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: book.title,
          chapterTitle: currentChapter?.title ?? '',
          excerpt,
        }),
      });
      const data = await readJsonResponse<{ summary?: string; error?: string }>(
        res,
        'No se pudo obtener el resumen en este momento.'
      );
      if (!res.ok || !data.summary) {
        throw new Error(data.error || 'No se pudo generar el resumen.');
      }
      setSummary(data.summary);
    } catch (err) {
      setSummaryError(
        err instanceof Error ? err.message : 'Error generando el resumen.'
      );
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleSaveBookmark = () => {
    onAddBookmark(bookmarkNote.trim());
    setBookmarkNote('');
    setShowBookmarkForm(false);
    setSideTab('bookmarks');
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col bg-[#FAF8F4] dark:bg-[#141311]">
      {/* Studio Toolbar */}
      <div className="border-b border-[#E4DDD2] dark:border-[#2F2B26] bg-[#FAF8F4]/98 dark:bg-[#141311]/98 backdrop-blur-sm sticky top-16 z-20">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#665F57] dark:text-[#9E978C] hover:text-[#1C1917] dark:hover:text-[#F1EDE5] whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
              Volver
            </button>
            <span aria-hidden="true" className="text-[#CFC6B8] dark:text-[#3A352E]">
              |
            </span>
            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-2xl font-semibold leading-none text-[#1C1917] dark:text-[#F1EDE5] truncate">
                {book.title}
              </h1>
              <p className="mt-0.5 text-[11px] sm:text-xs text-[#665F57] dark:text-[#9E978C] truncate tabular-nums">
                {currentChapter?.title} · {progressPercent}% · {getFormatLabel(book.format)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {pdfUrl && (
              <div
                role="group"
                aria-label="Modo de visualización PDF"
                className="inline-flex items-center p-0.5 bg-[#F3EFE8] dark:bg-[#1E1C19] border border-[#E4DDD2] dark:border-[#2F2B26]"
              >
                {[
                  { id: 'sync' as PdfViewMode, label: 'Texto' },
                  { id: 'split' as PdfViewMode, label: 'Paralelo' },
                  { id: 'pdf' as PdfViewMode, label: 'PDF' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPdfViewMode(opt.id)}
                    className={`px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      pdfViewMode === opt.id
                        ? 'bg-[#FAF8F4] dark:bg-[#141311] text-[#1C1917] dark:text-[#F1EDE5]'
                        : 'text-[#665F57] dark:text-[#9E978C]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowAudioControls((p) => !p)}
              aria-expanded={showAudioControls}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                showAudioControls
                  ? 'border-[#1B4332] dark:border-[#C8A878] text-[#1B4332] dark:text-[#C8A878] bg-[#1B4332]/6 dark:bg-[#C8A878]/10'
                  : 'border-[#E4DDD2] dark:border-[#2F2B26] text-[#1C1917] dark:text-[#F1EDE5] hover:bg-[#F3EFE8] dark:hover:bg-[#1E1C19]'
              }`}
            >
              <Headphones className="h-3.5 w-3.5" />
              {showAudioControls ? 'Ocultar audio' : 'Mostrar audio'}
              {showAudioControls ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>

            <div className="inline-flex items-center border border-[#E4DDD2] dark:border-[#2F2B26]">
              <button
                type="button"
                onClick={() =>
                  onSettingsChange({ fontSize: Math.max(15, settings.fontSize - 1) })
                }
                aria-label="Reducir tamaño de letra"
                className="px-2 py-1.5 text-[#665F57] dark:text-[#9E978C] hover:text-[#1C1917] dark:hover:text-[#F1EDE5]"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="px-1.5 text-xs tabular-nums text-[#1C1917] dark:text-[#F1EDE5]">
                {settings.fontSize}
              </span>
              <button
                type="button"
                onClick={() =>
                  onSettingsChange({ fontSize: Math.min(26, settings.fontSize + 1) })
                }
                aria-label="Aumentar tamaño de letra"
                className="px-2 py-1.5 text-[#665F57] dark:text-[#9E978C] hover:text-[#1C1917] dark:hover:text-[#F1EDE5]"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowBookmarkForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#E4DDD2] dark:border-[#2F2B26] text-[#1C1917] dark:text-[#F1EDE5] hover:bg-[#F3EFE8] dark:hover:bg-[#1E1C19] whitespace-nowrap shrink-0"
              aria-label="Añadir marcador en este párrafo"
            >
              <BookmarkIcon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Marcar</span>
            </button>
          </div>
        </div>

        {/* Thin continuous progress line */}
        <div className="h-[2px] w-full bg-[#E4DDD2] dark:bg-[#2F2B26]">
          <div
            className="h-full bg-[#1B4332] dark:bg-[#C8A878] transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {/* Collapsible Audio & Voice Studio Bar */}
        {showAudioControls && (
          <div className="border-t border-[#E4DDD2]/80 dark:border-[#2F2B26]/80 bg-[#F3EFE8]/85 dark:bg-[#1B1916]">
            <div className="mx-auto max-w-[1440px] px-4 sm:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3">
              {/* Primary Playback Controls */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onPrevParagraph}
                  aria-label="Párrafo anterior"
                  className="p-2 text-[#665F57] dark:text-[#9E978C] hover:text-[#1C1917] dark:hover:text-[#F1EDE5]"
                >
                  <SkipBack className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={onTogglePlay}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#1B4332] text-[#FAF8F4] dark:bg-[#C8A878] dark:text-[#141311] hover:bg-[#143326] dark:hover:bg-[#d6b889] transition-colors whitespace-nowrap shrink-0"
                >
                  {isLoadingAudio ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : isPlaying ? (
                    <Pause className="h-3.5 w-3.5" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                  {isLoadingAudio
                    ? 'Preparando voz...'
                    : isPlaying
                      ? 'Pausar lectura'
                      : 'Escuchar ahora'}
                </button>

                <button
                  type="button"
                  onClick={onNextParagraph}
                  aria-label="Párrafo siguiente"
                  className="p-2 text-[#665F57] dark:text-[#9E978C] hover:text-[#1C1917] dark:hover:text-[#F1EDE5]"
                >
                  <SkipForward className="h-4 w-4" />
                </button>
              </div>

              {/* Voice Preview Button & Quick Controls */}
              <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-2 sm:gap-2.5 w-full sm:w-auto text-xs">
                <button
                  type="button"
                  onClick={() => setShowVoiceModal(true)}
                  className="col-span-3 sm:col-span-1 inline-flex items-center justify-center sm:justify-start gap-2 px-3 py-1.5 bg-[#FAF8F4] dark:bg-[#141311] border border-[#E4DDD2] dark:border-[#2F2B26] text-[#1C1917] dark:text-[#F1EDE5] hover:border-[#1B4332] dark:hover:border-[#C8A878] transition-colors whitespace-nowrap shrink-0"
                >
                  <Volume2 className="h-3.5 w-3.5 text-[#1B4332] dark:text-[#C8A878]" />
                  <span>
                    {activeVoice.name} ·{' '}
                    <span className="text-[#665F57] dark:text-[#9E978C]">
                      Probar voces
                    </span>
                  </span>
                </button>

                <div className="flex items-center gap-1.5 min-w-0">
                  <label
                    htmlFor="style-select"
                    className="hidden sm:inline text-[#665F57] dark:text-[#9E978C]"
                  >
                    Tono
                  </label>
                  <select
                    id="style-select"
                    value={settings.narrationStyle}
                    onChange={(e) =>
                      onSettingsChange({
                        narrationStyle: e.target.value as NarrationStyle,
                      })
                    }
                    className="w-full sm:w-auto px-2 sm:px-2.5 py-1.5 bg-[#FAF8F4] dark:bg-[#141311] border border-[#E4DDD2] dark:border-[#2F2B26] text-[#1C1917] dark:text-[#F1EDE5] outline-none truncate"
                  >
                    {NARRATION_STYLES.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1.5 min-w-0">
                  <label
                    htmlFor="speed-select"
                    className="hidden sm:inline text-[#665F57] dark:text-[#9E978C]"
                  >
                    Velocidad
                  </label>
                  <select
                    id="speed-select"
                    value={String(settings.playbackRate)}
                    onChange={(e) =>
                      onSettingsChange({ playbackRate: Number(e.target.value) })
                    }
                    className="w-full sm:w-auto px-2 sm:px-2.5 py-1.5 bg-[#FAF8F4] dark:bg-[#141311] border border-[#E4DDD2] dark:border-[#2F2B26] text-[#1C1917] dark:text-[#F1EDE5] tabular-nums outline-none"
                  >
                    {[0.75, 0.9, 1, 1.15, 1.25, 1.5, 1.75, 2].map((r) => (
                      <option key={r} value={String(r)}>
                        {r}×
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1 min-w-0">
                  <Clock className="h-3.5 w-3.5 text-[#665F57] dark:text-[#9E978C] hidden sm:inline" />
                  <label htmlFor="sleep-select" className="sr-only">
                    Temporizador de apagado
                  </label>
                  <select
                    id="sleep-select"
                    value=""
                    onChange={(e) => {
                      const val = e.target.value as 'off' | '15' | '30' | '45' | 'chapter';
                      if (val) onSetSleepTimer(val);
                    }}
                    className="w-full sm:w-auto px-2 sm:px-2.5 py-1.5 bg-[#FAF8F4] dark:bg-[#141311] border border-[#E4DDD2] dark:border-[#2F2B26] text-[#1C1917] dark:text-[#F1EDE5] outline-none truncate"
                  >
                    <option value="">
                      {sleepTimerLabel ? `Apagado: ${sleepTimerLabel}` : 'Apagado'}
                    </option>
                    <option value="off">Desactivado</option>
                    <option value="15">En 15 min</option>
                    <option value="30">En 30 min</option>
                    <option value="45">En 45 min</option>
                    <option value="chapter">Al fin del capítulo</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Inline audio notice (inside sticky header so auto-scroll never hides it) */}
        {audioError && (
          <div
            role="alert"
            className="border-t border-amber-300/70 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/50 px-4 sm:px-8 py-2 text-xs text-amber-950 dark:text-amber-100"
          >
            <div className="mx-auto max-w-[1440px] flex flex-wrap items-center justify-between gap-2.5">
              <span>{audioError}</span>
              <button
                type="button"
                onClick={onTogglePlay}
                className="font-medium underline whitespace-nowrap shrink-0"
              >
                Reintentar
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Optional inline Bookmark Creator */}
      {showBookmarkForm && (
        <div className="border-b border-[#E4DDD2] dark:border-[#2F2B26] bg-[#F3EFE8] dark:bg-[#1E1C19] px-4 sm:px-8 py-3">
          <div className="mx-auto max-w-[780px] flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
            <input
              type="text"
              value={bookmarkNote}
              onChange={(e) => setBookmarkNote(e.target.value)}
              placeholder="Añade una nota opcional para este marcador..."
              className="flex-1 px-3 py-2 text-sm bg-[#FAF8F4] dark:bg-[#141311] border border-[#E4DDD2] dark:border-[#2F2B26] text-[#1C1917] dark:text-[#F1EDE5] outline-none"
            />
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleSaveBookmark}
                className="px-4 py-2 text-xs font-medium bg-[#1B4332] text-[#FAF8F4] dark:bg-[#C8A878] dark:text-[#141311]"
              >
                Guardar marcador
              </button>
              <button
                type="button"
                onClick={() => setShowBookmarkForm(false)}
                className="px-3 py-2 text-xs text-[#665F57] dark:text-[#9E978C]"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Split: Reading Canvas + Optional Original PDF + Side Drawer */}
      <div className="mx-auto w-full max-w-[1440px] flex-1 grid grid-cols-1 lg:grid-cols-12">
        {/* Reading & Optional PDF Region */}
        <div
          className={`lg:col-span-9 grid grid-cols-1 ${
            pdfViewMode === 'split' && pdfUrl ? 'xl:grid-cols-2' : ''
          }`}
        >
          {/* Synchronized Book Typography Canvas with Sentence-Level Highlighting */}
          {pdfViewMode !== 'pdf' && (
            <article className="px-5 sm:px-12 lg:px-16 py-10 sm:py-14 pb-24">
              <div className="mx-auto max-w-[66ch]">
                <header className="mb-9 pb-5 border-b border-[#E4DDD2] dark:border-[#2F2B26]">
                  <p className="text-xs tracking-[0.14em] uppercase text-[#665F57] dark:text-[#9E978C]">
                    {book.author} · {activeVoice.gender === 'female' ? 'Voz femenina' : 'Voz masculina'}: {activeVoice.name} ({activeVoice.accent}) · neuronal
                  </p>
                  <h2 className="mt-2 font-display text-3xl sm:text-4xl font-medium text-[#1C1917] dark:text-[#F1EDE5]">
                    {currentChapter?.title}
                  </h2>
                  <p className="mt-2 text-xs text-[#665F57] dark:text-[#9E978C]">
                    Toca cualquier párrafo para comenzar a escuchar desde allí. La frase activa se sombrea en tiempo real.
                  </p>
                </header>

                {(!currentChapter || currentChapter.paragraphs.length === 0) ? (
                  <div className="py-16 text-center text-sm text-[#665F57] dark:text-[#9E978C]">
                    <p>No se encontró texto legible en esta sección.</p>
                    {pdfUrl && (
                      <button
                        type="button"
                        onClick={() => setPdfViewMode('pdf')}
                        className="mt-4 px-4 py-2 text-xs font-medium bg-[#1B4332] text-[#FAF8F4] dark:bg-[#C8A878] dark:text-[#141311]"
                      >
                        Abrir vista PDF original
                      </button>
                    )}
                  </div>
                ) : (
                  <div
                    className={settings.fontFamily === 'lora' ? 'font-book' : 'font-sans'}
                    style={{
                      fontSize: `${settings.fontSize}px`,
                      lineHeight: settings.lineHeight,
                    }}
                  >
                    {currentChapter.paragraphs.map((paragraph, pIdx) => {
                      const isActivePara = pIdx === paragraphIndex;
                      const isFirst = pIdx === 0;
                      const sentences = isActivePara
                        ? splitIntoSentences(paragraph)
                        : [];
                      const sentenceWindows = isActivePara
                        ? computeSentenceWindows(sentences)
                        : [];

                      return (
                        <div
                          key={`${currentChapter.id}-${pIdx}`}
                          ref={isActivePara ? activeParaRef : null}
                          onClick={() => onSelectPosition(chapterIndex, pIdx, true)}
                          className={`relative px-4 -mx-4 py-3 mb-4 rounded-[4px] cursor-pointer transition-all duration-200 ${
                            isActivePara
                              ? 'bg-[#1B4332]/[0.055] dark:bg-[#C8A878]/[0.09] ring-1 ring-[#1B4332]/20 dark:ring-[#C8A878]/25 text-[#1C1917] dark:text-[#F1EDE5]'
                              : 'text-[#1C1917]/86 dark:text-[#F1EDE5]/80 hover:bg-[#F3EFE8] dark:hover:bg-[#1E1C19]'
                          }`}
                        >
                          {isActivePara ? (
                            <>
                              <p
                                className={
                                  isFirst && settings.fontFamily === 'lora' ? 'drop-cap' : ''
                                }
                              >
                                {sentences.map((sentence, sIdx) => {
                                  const isActiveSentence =
                                    (isPlaying || isLoadingAudio) &&
                                    sIdx === activeSentenceIndex;
                                  const isPausedTarget =
                                    !isPlaying &&
                                    !isLoadingAudio &&
                                    sIdx === activeSentenceIndex;
                                  const isPastSentence =
                                    isPlaying && sIdx < activeSentenceIndex;

                                  return (
                                    <span
                                      key={`${pIdx}-${sIdx}`}
                                      ref={isActiveSentence ? activeSentenceRef : null}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        const win = sentenceWindows[sIdx];
                                        if (win) onSeekRatio(win.startRatio, true);
                                      }}
                                      title="Pulsa para escuchar desde esta frase"
                                      className={`transition-colors duration-200 hover:bg-[#1B4332]/12 dark:hover:bg-[#C8A878]/20 ${
                                        isActiveSentence
                                          ? 'bg-[#1B4332]/20 dark:bg-[#C8A878]/32 text-[#12100E] dark:text-[#FFFDF8] rounded-[3px] px-0.5 py-[1px]'
                                          : isPausedTarget
                                            ? 'bg-[#1B4332]/[0.09] dark:bg-[#C8A878]/[0.14] rounded-[3px] px-0.5'
                                            : isPastSentence
                                              ? 'text-[#1C1917]/65 dark:text-[#F1EDE5]/60'
                                              : ''
                                      }`}
                                    >
                                      {sentence}
                                      {sIdx < sentences.length - 1 ? ' ' : ''}
                                    </span>
                                  );
                                })}
                              </p>

                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="mt-2.5 flex items-center justify-between gap-2 text-[11px] font-sans tracking-[0.06em] uppercase text-[#1B4332] dark:text-[#C8A878]"
                              >
                                <span>
                                  {isLoadingAudio
                                    ? 'Preparando narración...'
                                    : isPlaying
                                      ? `Leyendo · ${activeVoice.name}`
                                      : 'Punto actual de lectura'}
                                </span>
                                <span className="tabular-nums opacity-80">
                                  {Math.round(audioProgressRatio * 100)}%
                                </span>
                              </div>

                              {(isPlaying || audioProgressRatio > 0) && (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className="mt-1.5 flex items-center"
                                >
                                  <input
                                    type="range"
                                    min={0}
                                    max={100}
                                    step={1}
                                    value={Math.round(audioProgressRatio * 100)}
                                    onChange={(e) =>
                                      onSeekRatio(Number(e.target.value) / 100, false)
                                    }
                                    aria-label="Posición dentro del párrafo actual"
                                    className="w-full h-1.5 cursor-pointer accent-[#1B4332] dark:accent-[#C8A878] bg-[#1B4332]/15 dark:bg-[#C8A878]/20 rounded-none"
                                  />
                                </div>
                              )}
                            </>
                          ) : (
                            <p
                              className={
                                isFirst && settings.fontFamily === 'lora' ? 'drop-cap' : ''
                              }
                            >
                              {paragraph}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Chapter Navigation Footer */}
                <footer className="mt-12 pt-6 border-t border-[#E4DDD2] dark:border-[#2F2B26] flex items-center justify-between gap-4">
                  <button
                    type="button"
                    disabled={chapterIndex <= 0}
                    onClick={() => onSelectPosition(chapterIndex - 1, 0, isPlaying)}
                    className="text-sm font-medium text-[#1C1917] dark:text-[#F1EDE5] disabled:opacity-35 hover:text-[#1B4332] dark:hover:text-[#C8A878]"
                  >
                    ← {book.format === 'pdf' ? 'Página anterior' : 'Capítulo anterior'}
                  </button>
                  <span className="text-xs text-[#665F57] dark:text-[#9E978C] tabular-nums">
                    {chapterIndex + 1} / {book.chapters.length}
                  </span>
                  <button
                    type="button"
                    disabled={chapterIndex >= book.chapters.length - 1}
                    onClick={() => onSelectPosition(chapterIndex + 1, 0, isPlaying)}
                    className="text-sm font-medium text-[#1C1917] dark:text-[#F1EDE5] disabled:opacity-35 hover:text-[#1B4332] dark:hover:text-[#C8A878]"
                  >
                    {book.format === 'pdf' ? 'Página siguiente' : 'Capítulo siguiente'} →
                  </button>
                </footer>
              </div>
            </article>
          )}

          {/* Original Embedded PDF Viewer */}
          {pdfUrl && (pdfViewMode === 'split' || pdfViewMode === 'pdf') && (
            <div className="border-t xl:border-t-0 xl:border-l border-[#E4DDD2] dark:border-[#2F2B26] bg-[#EAE5DC] dark:bg-[#100F0D] flex flex-col min-h-[600px]">
              <div className="px-4 py-2 border-b border-[#E4DDD2] dark:border-[#2F2B26] bg-[#F3EFE8] dark:bg-[#1A1815] flex items-center justify-between gap-2 text-xs text-[#665F57] dark:text-[#9E978C]">
                <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                  <FileText className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{book.fileName || book.title}</span>
                </span>
                <a
                  href={`${pdfUrl}#page=${currentChapter?.pageNumber ?? 1}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[#1B4332] dark:text-[#C8A878] hover:underline whitespace-nowrap shrink-0"
                >
                  Abrir PDF
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <iframe
                key={`${pdfUrl}#page=${currentChapter?.pageNumber ?? 1}`}
                src={`${pdfUrl}#page=${currentChapter?.pageNumber ?? 1}`}
                title={`Vista PDF de ${book.title}`}
                className="w-full flex-1 min-h-[620px] bg-white"
              />
            </div>
          )}
        </div>

        {/* Right Side Panel: Chapters, Bookmarks & Spoiler-Free Summary */}
        <aside className="lg:col-span-3 border-t lg:border-t-0 lg:border-l border-[#E4DDD2] dark:border-[#2F2B26] bg-[#F3EFE8]/45 dark:bg-[#181613]">
          <div
            className={`sticky flex flex-col transition-[top] duration-150 ${
              showAudioControls && audioError
                ? 'top-[222px]'
                : showAudioControls
                  ? 'top-[182px]'
                  : audioError
                    ? 'top-[162px]'
                    : 'top-[122px]'
            }`}
          >
            <div
              role="tablist"
              aria-label="Herramientas de lectura"
              className="grid grid-cols-3 border-b border-[#E4DDD2] dark:border-[#2F2B26]"
            >
              {[
                { id: 'chapters' as SideTab, label: book.format === 'pdf' ? 'Páginas' : 'Capítulos' },
                { id: 'bookmarks' as SideTab, label: `Marcas (${bookBookmarks.length})` },
                { id: 'summary' as SideTab, label: 'Resumen' },
              ].map((tab) => {
                const active = sideTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    onClick={() => setSideTab(tab.id)}
                    className={`py-3 text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'text-[#1B4332] dark:text-[#C8A878] border-b-2 border-[#1B4332] dark:border-[#C8A878]'
                        : 'text-[#665F57] dark:text-[#9E978C] hover:text-[#1C1917] dark:hover:text-[#F1EDE5]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="p-5 max-h-[calc(100vh-200px)] overflow-y-auto">
              {sideTab === 'chapters' && (
                <div className="space-y-4">
                  <div className="relative">
                    <Search className="pointer-events-none h-3.5 w-3.5 text-[#665F57] dark:text-[#9E978C] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <label htmlFor="in-book-search" className="sr-only">
                      Buscar dentro del libro
                    </label>
                    <input
                      id="in-book-search"
                      type="search"
                      value={bookSearchQuery}
                      onChange={(e) => setBookSearchQuery(e.target.value)}
                      placeholder="Buscar palabra en el libro..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#FAF8F4] dark:bg-[#141311] border border-[#E4DDD2] dark:border-[#2F2B26] text-[#1C1917] dark:text-[#F1EDE5] placeholder:text-[#665F57]/70 dark:placeholder:text-[#9E978C]/70 focus:border-[#1B4332] dark:focus:border-[#C8A878] outline-none"
                    />
                  </div>

                  {bookSearchQuery.trim().length >= 2 ? (
                    searchResults.length === 0 ? (
                      <p className="text-xs text-[#665F57] dark:text-[#9E978C] py-3">
                        No se encontraron coincidencias para «{bookSearchQuery.trim()}».
                      </p>
                    ) : (
                      <ul className="divide-y divide-[#E4DDD2]/70 dark:divide-[#2F2B26]/70">
                        {searchResults.map((hit, i) => (
                          <li key={`${hit.chapterIndex}-${hit.paragraphIndex}-${i}`}>
                            <button
                              type="button"
                              onClick={() => {
                                onSelectPosition(hit.chapterIndex, hit.paragraphIndex, false);
                                setBookSearchQuery('');
                              }}
                              className="w-full text-left py-2.5 hover:text-[#1B4332] dark:hover:text-[#C8A878] transition-colors"
                            >
                              <p className="text-[11px] font-medium text-[#1B4332] dark:text-[#C8A878]">
                                {hit.chapterTitle}
                              </p>
                              <p className="mt-0.5 text-xs font-book text-[#1C1917] dark:text-[#F1EDE5] line-clamp-2">
                                {hit.snippet}
                              </p>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )
                  ) : (
                    <ul className="divide-y divide-[#E4DDD2]/70 dark:divide-[#2F2B26]/70">
                      {book.chapters.map((ch, idx) => {
                        const active = idx === chapterIndex;
                        return (
                          <li key={ch.id}>
                            <button
                              type="button"
                              onClick={() => onSelectPosition(idx, 0, isPlaying)}
                              className={`w-full text-left py-3 transition-colors flex items-baseline gap-2.5 ${
                                active
                                  ? 'text-[#1B4332] dark:text-[#C8A878] font-medium'
                                  : 'text-[#665F57] dark:text-[#9E978C] hover:text-[#1C1917] dark:hover:text-[#F1EDE5]'
                              }`}
                            >
                              <span className="text-[11px] tabular-nums shrink-0">
                                {String(idx + 1).padStart(2, '0')}.
                              </span>
                              <span className="text-sm leading-snug">{ch.title}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}

              {sideTab === 'bookmarks' && (
                <div className="space-y-4">
                  {bookBookmarks.length === 0 ? (
                    <p className="text-xs leading-relaxed text-[#665F57] dark:text-[#9E978C]">
                      No tienes marcadores en esta obra todavía. Pulsa «Marcar» arriba para guardar una cita o idea.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#E4DDD2]/70 dark:divide-[#2F2B26]/70">
                      {bookBookmarks.map((bm) => (
                        <li key={bm.id} className="py-3.5 first:pt-0">
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                onSelectPosition(bm.chapterIndex, bm.paragraphIndex, false)
                              }
                              className="text-left"
                            >
                              <p className="text-[11px] text-[#1B4332] dark:text-[#C8A878] font-medium tabular-nums">
                                {book.chapters[bm.chapterIndex]?.title ?? 'Capítulo'}
                              </p>
                              <p className="mt-1 font-book italic text-xs text-[#1C1917] dark:text-[#F1EDE5] line-clamp-3">
                                “{bm.excerpt}”
                              </p>
                              {bm.note && (
                                <p className="mt-1.5 text-xs text-[#665F57] dark:text-[#9E978C]">
                                  {bm.note}
                                </p>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteBookmark(bm.id)}
                              aria-label="Eliminar marcador"
                              className="text-[#665F57] hover:text-red-700 dark:hover:text-red-400 p-1 shrink-0"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {sideTab === 'summary' && (
                <div className="space-y-4">
                  <div className="text-xs leading-relaxed text-[#665F57] dark:text-[#9E978C]">
                    <p className="font-medium text-[#1C1917] dark:text-[#F1EDE5] flex items-center gap-1.5">
                      <BookOpen className="h-3.5 w-3.5 text-[#1B4332] dark:text-[#C8A878]" />
                      ¿Dónde me quedé?
                    </p>
                    <p className="mt-1">
                      Resume únicamente los párrafos que ya has alcanzado, sin revelar nada posterior.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleGenerateSummary}
                    disabled={summaryLoading}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium bg-[#1B4332] text-[#FAF8F4] dark:bg-[#C8A878] dark:text-[#141311] hover:bg-[#143326] dark:hover:bg-[#d6b889] disabled:opacity-60"
                  >
                    {summaryLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Headphones className="h-3.5 w-3.5" />
                    )}
                    Generar resumen sin spoilers
                  </button>

                  {summaryError && (
                    <p className="text-xs text-red-700 dark:text-red-400" role="alert">
                      {summaryError}
                    </p>
                  )}

                  {summary && (
                    <div className="pt-3 border-t border-[#E4DDD2] dark:border-[#2F2B26] font-book text-sm leading-relaxed text-[#1C1917] dark:text-[#F1EDE5] whitespace-pre-line">
                      {summary}
                    </div>
                  )}
                </div>
              )}

              {/* Typographic Preferences */}
              <div className="mt-8 pt-5 border-t border-[#E4DDD2] dark:border-[#2F2B26] space-y-3">
                <p className="text-xs font-medium text-[#1C1917] dark:text-[#F1EDE5]">
                  Tipografía del libro
                </p>
                <div className="grid grid-cols-2 gap-1 p-0.5 bg-[#EAE5DC] dark:bg-[#141311]">
                  <button
                    type="button"
                    onClick={() => onSettingsChange({ fontFamily: 'lora' })}
                    className={`py-1.5 text-xs font-book transition-colors ${
                      settings.fontFamily === 'lora'
                        ? 'bg-[#FAF8F4] dark:bg-[#25221E] text-[#1C1917] dark:text-[#F1EDE5]'
                        : 'text-[#665F57] dark:text-[#9E978C]'
                    }`}
                  >
                    Serif editorial
                  </button>
                  <button
                    type="button"
                    onClick={() => onSettingsChange({ fontFamily: 'sans' })}
                    className={`py-1.5 text-xs font-sans transition-colors ${
                      settings.fontFamily === 'sans'
                        ? 'bg-[#FAF8F4] dark:bg-[#25221E] text-[#1C1917] dark:text-[#F1EDE5]'
                        : 'text-[#665F57] dark:text-[#9E978C]'
                    }`}
                  >
                    Sans moderna
                  </button>
                </div>
                <div className="pt-1">
                  <p className="text-[11px] text-[#665F57] dark:text-[#9E978C] mb-1.5">
                    Interlineado
                  </p>
                  <div className="grid grid-cols-3 gap-1 p-0.5 bg-[#EAE5DC] dark:bg-[#141311]">
                    {[
                      { value: 1.55, label: 'Compacto' },
                      { value: 1.85, label: 'Normal' },
                      { value: 2.15, label: 'Amplio' },
                    ].map((opt) => {
                      const active = Math.abs(settings.lineHeight - opt.value) < 0.1;
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => onSettingsChange({ lineHeight: opt.value })}
                          className={`py-1.5 text-[11px] transition-colors ${
                            active
                              ? 'bg-[#FAF8F4] dark:bg-[#25221E] text-[#1C1917] dark:text-[#F1EDE5] font-medium'
                              : 'text-[#665F57] dark:text-[#9E978C]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs text-[#665F57] dark:text-[#9E978C] pt-1">
                  <input
                    type="checkbox"
                    checked={settings.autoScroll}
                    onChange={(e) =>
                      onSettingsChange({ autoScroll: e.target.checked })
                    }
                    className="accent-[#1B4332] dark:accent-[#C8A878]"
                  />
                  Seguir la lectura al narrar
                </label>

                <div className="pt-3 border-t border-[#E4DDD2]/70 dark:border-[#2F2B26]/70 flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={onMarkFinished}
                    className="inline-flex items-center gap-1.5 text-xs text-[#1B4332] dark:text-[#C8A878] hover:underline w-fit"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Marcar como terminado
                  </button>
                  <button
                    type="button"
                    onClick={onResetProgress}
                    className="inline-flex items-center gap-1.5 text-xs text-[#665F57] dark:text-[#9E978C] hover:text-[#1C1917] dark:hover:text-[#F1EDE5] w-fit"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reiniciar lectura
                  </button>
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Minimal Floating Pill When Audio Bar Is Hidden */}
      {!showAudioControls && (
        <div className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-30 flex items-center gap-1 p-1 sm:p-1.5 bg-[#FAF8F4]/95 dark:bg-[#1E1C19]/95 border border-[#E4DDD2] dark:border-[#2F2B26] shadow-lg backdrop-blur-sm">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pausar lectura' : 'Reproducir lectura'}
            className="inline-flex h-9 w-9 items-center justify-center bg-[#1B4332] text-[#FAF8F4] dark:bg-[#C8A878] dark:text-[#141311] hover:bg-[#143326] dark:hover:bg-[#d6b889] transition-colors"
          >
            {isLoadingAudio ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : isPlaying ? (
              <Pause className="h-4 w-4" />
            ) : (
              <Play className="h-4 w-4 ml-0.5" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setShowAudioControls(true)}
            aria-label="Mostrar audio"
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-medium text-[#1C1917] dark:text-[#F1EDE5] hover:bg-[#F3EFE8] dark:hover:bg-[#2A2621] whitespace-nowrap"
          >
            <Volume2 className="h-3.5 w-3.5 text-[#1B4332] dark:text-[#C8A878]" />
            <span className="hidden sm:inline">Mostrar audio</span>
          </button>
        </div>
      )}

      {/* Voice Gallery & Live Preview Modal */}
      {showVoiceModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="voice-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeVoiceModal();
          }}
        >
          <div
            ref={voiceDialogRef}
            tabIndex={-1}
            className="w-full max-w-2xl max-h-[88vh] overflow-y-auto bg-[#FAF8F4] dark:bg-[#1A1815] border border-[#E4DDD2] dark:border-[#2F2B26] p-6 sm:p-8 shadow-2xl outline-none"
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#E4DDD2] dark:border-[#2F2B26]">
              <div>
                <h2
                  id="voice-modal-title"
                  className="font-display text-3xl font-medium text-[#1C1917] dark:text-[#F1EDE5]"
                >
                  Elegir narrador
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-[#665F57] dark:text-[#9E978C]">
                  Pulsa «Escuchar» para probar cada voz femenina o masculina antes de seleccionarla.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowVoiceModal(false)}
                aria-label="Cerrar selector de voces"
                className="p-1.5 text-[#665F57] dark:text-[#9E978C] hover:text-[#1C1917] dark:hover:text-[#F1EDE5]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="pt-6">
              <VoicePicker
                selectedVoice={settings.voiceId}
                narrationStyle={settings.narrationStyle}
                onBeforePreview={onPauseForPreview}
                onSelect={(voiceId) => onSettingsChange({ voiceId })}
              />
            </div>

            <div className="mt-6 pt-4 border-t border-[#E4DDD2] dark:border-[#2F2B26] flex justify-end">
              <button
                type="button"
                onClick={() => setShowVoiceModal(false)}
                className="px-5 py-2 text-sm font-medium bg-[#1B4332] text-[#FAF8F4] dark:bg-[#C8A878] dark:text-[#141311] hover:bg-[#143326] dark:hover:bg-[#d6b889]"
              >
                Listo, usar {activeVoice.name}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
