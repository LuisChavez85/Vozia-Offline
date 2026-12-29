import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Header } from './components/Header';
import { HomeView } from './components/HomeView';
import { LibraryView } from './components/LibraryView';
import { MiniPlayer } from './components/MiniPlayer';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ReaderStudio } from './components/ReaderStudio';
import { SeriesView } from './components/SeriesView';
import { UploadModal } from './components/UploadModal';
import { WishlistView } from './components/WishlistView';
import {
  SEED_BOOKMARKS,
  SEED_BOOKS,
  SEED_PROGRESS,
  SEED_WISHLIST,
} from './data/seedBooks';
import {
  type AppView,
  type BookItem,
  type Bookmark,
  type LibraryDensity,
  type ReaderSettings,
  type ReadingProgress,
  type WishlistEntry,
} from './types';
import {
  bindMediaSessionHandlers,
  cacheBlobUrlWithLimit,
  fetchTtsAudioBlobUrl,
  SILENT_WAV_DATA_URI,
  updateMediaSessionMetadata,
  updateMediaSessionPosition,
} from './utils/audioClient';
import {
  calculateProgressPercent,
  getContinueListeningBooks,
  groupBooksBySeries,
  type LibraryFilters,
} from './utils/library';
import {
  computeSentenceWindows,
  getActiveSentenceIndex,
  splitIntoSentences,
} from './utils/readingHighlight';
import {
  deleteUploadedBook,
  loadBookmarks,
  loadProfileMode,
  loadProgressMap,
  loadReaderSettings,
  loadThemeMode,
  loadUploadedBooks,
  loadWishlist,
  saveBookmarks,
  saveProfileMode,
  saveProgressMap,
  saveReaderSettings,
  saveThemeMode,
  saveUploadedBook,
  saveWishlist,
} from './utils/storage';

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('home');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadThemeMode());
  const [density, setDensity] = useState<LibraryDensity>('grid');
  const [uploadOpen, setUploadOpen] = useState(false);

  const [uploadedBooks, setUploadedBooks] = useState<BookItem[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, ReadingProgress>>(() =>
    loadProgressMap(SEED_PROGRESS)
  );
  const [bookmarks, setBookmarks] = useState<Bookmark[]>(() =>
    loadBookmarks(SEED_BOOKMARKS)
  );
  const [wishlist, setWishlist] = useState<WishlistEntry[]>(() =>
    loadWishlist(SEED_WISHLIST)
  );
  const [settings, setSettings] = useState<ReaderSettings>(() => loadReaderSettings());

  const [filters, setFilters] = useState<LibraryFilters>(() => ({
    query: '',
    format: 'all',
    genre: 'all',
    status: 'all',
    sortBy: 'recent',
    profile: loadProfileMode(),
  }));

  const [activeBookId, setActiveBookId] = useState<string>(SEED_BOOKS[0].id);
  const [miniPlayerVisible, setMiniPlayerVisible] = useState<boolean>(false);

  // Playback engine state
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [audioError, setAudioError] = useState('');
  const [audioProgressRatio, setAudioProgressRatio] = useState(0);
  const [activeSentenceIndex, setActiveSentenceIndex] = useState(0);
  const [sleepTimerEnd, setSleepTimerEnd] = useState<number | null>(null);
  const [sleepEndAtChapter, setSleepEndAtChapter] = useState(false);
  const [sleepTimerLabel, setSleepTimerLabel] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUnlockedRef = useRef(false);
  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const inFlightTtsRef = useRef<Map<string, Promise<string>>>(new Map());
  const abortRef = useRef<AbortController | null>(null);
  const playTokenRef = useRef(0);
  const pendingSeekRatioRef = useRef<number | null>(null);
  const isPlayingRef = useRef(false);
  isPlayingRef.current = isPlaying;

  const allBooks = useMemo(
    () => [...uploadedBooks, ...SEED_BOOKS],
    [uploadedBooks]
  );

  const activeBook = useMemo(
    () => allBooks.find((b) => b.id === activeBookId) ?? allBooks[0],
    [allBooks, activeBookId]
  );

  const activeProgress = progressMap[activeBook.id] ?? {
    chapterIndex: 0,
    paragraphIndex: 0,
    percent: calculateProgressPercent(activeBook.chapters, 0, 0),
    updatedAt: new Date().toISOString(),
  };

  const chapterIndex = Math.min(
    activeProgress.chapterIndex,
    Math.max(0, activeBook.chapters.length - 1)
  );
  const currentChapter = activeBook.chapters[chapterIndex] ?? activeBook.chapters[0];
  const paragraphIndex = Math.min(
    activeProgress.paragraphIndex,
    Math.max(0, (currentChapter?.paragraphs.length ?? 1) - 1)
  );

  // Load persisted uploaded books from IndexedDB on mount
  useEffect(() => {
    void loadUploadedBooks().then((list) => {
      if (list.length > 0) {
        list.sort(
          (a, b) => new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime()
        );
        setUploadedBooks(list);
      }
    });
  }, []);

  // Sync Tailwind dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    saveThemeMode(theme);
  }, [theme]);

  // Persist user data
  useEffect(() => saveProgressMap(progressMap), [progressMap]);
  useEffect(() => saveBookmarks(bookmarks), [bookmarks]);
  useEffect(() => saveWishlist(wishlist), [wishlist]);
  useEffect(() => saveReaderSettings(settings), [settings]);
  useEffect(() => saveProfileMode(filters.profile), [filters.profile]);

  // Sync playbackRate on active HTMLAudioElement
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = settings.playbackRate;
    }
  }, [settings.playbackRate]);

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      audioCacheRef.current.forEach((url) => URL.revokeObjectURL(url));
      audioCacheRef.current.clear();
    };
  }, []);

  const stopAudioOutput = useCallback(() => {
    playTokenRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.ontimeupdate = null;
    }
    setIsLoadingAudio(false);
  }, []);

  const unlockAudioElement = useCallback(() => {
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
  }, []);

  const updateProgress = useCallback(
    (book: BookItem, nextCh: number, nextP: number) => {
      const pct = calculateProgressPercent(book.chapters, nextCh, nextP);
      setProgressMap((prev) => ({
        ...prev,
        [book.id]: {
          chapterIndex: nextCh,
          paragraphIndex: nextP,
          percent: pct,
          updatedAt: new Date().toISOString(),
          finished: pct >= 100,
          archivedFromContinue: false,
        },
      }));
    },
    []
  );

  const getNextPosition = useCallback(
    (book: BookItem, chIdx: number, pIdx: number): { ch: number; p: number } | null => {
      const ch = book.chapters[chIdx];
      if (!ch) return null;
      if (pIdx + 1 < ch.paragraphs.length) {
        return { ch: chIdx, p: pIdx + 1 };
      }
      if (chIdx + 1 < book.chapters.length) {
        return { ch: chIdx + 1, p: 0 };
      }
      return null;
    },
    []
  );

  const getPrevPosition = useCallback(
    (book: BookItem, chIdx: number, pIdx: number): { ch: number; p: number } | null => {
      if (pIdx > 0) {
        return { ch: chIdx, p: pIdx - 1 };
      }
      if (chIdx > 0) {
        const prevCh = book.chapters[chIdx - 1];
        return { ch: chIdx - 1, p: Math.max(0, prevCh.paragraphs.length - 1) };
      }
      return null;
    },
    []
  );

  const fetchTtsUrl = useCallback(
    async (
      text: string,
      voice: string,
      style: string,
      language: string,
      signal?: AbortSignal
    ): Promise<string> => {
      const key = `local|${voice}|${style}|${language}|${text}`;
      const cached = audioCacheRef.current.get(key);
      if (cached) return cached;

      const existing = inFlightTtsRef.current.get(key);
      if (existing) return existing;

      const timeoutMs = 45000;
      const timeoutController = new AbortController();
      const timeoutId = window.setTimeout(() => timeoutController.abort(), timeoutMs);
      const onCallerAbort = () => timeoutController.abort();
      signal?.addEventListener('abort', onCallerAbort, { once: true });

      const promise = (async () => {
        try {
          const url = await fetchTtsAudioBlobUrl({
            text,
            voice,
            style,
            language,
            signal: timeoutController.signal,
          });
          cacheBlobUrlWithLimit(audioCacheRef.current, key, url, 60);
          return url;
        } catch (err) {
          if (timeoutController.signal.aborted && !signal?.aborted) {
            const timeoutErr = new Error(
              'La síntesis de voz neuronal tardó demasiado. Pulsa reintentar.'
            ) as Error & { code?: string };
            timeoutErr.code = 'TIMEOUT';
            throw timeoutErr;
          }
          throw err;
        } finally {
          window.clearTimeout(timeoutId);
          signal?.removeEventListener('abort', onCallerAbort);
          inFlightTtsRef.current.delete(key);
        }
      })();

      inFlightTtsRef.current.set(key, promise);
      return promise;
    },
    []
  );

  const playPosition = useCallback(
    async (book: BookItem, chIdx: number, pIdx: number, currentSettings: ReaderSettings) => {
      stopAudioOutput();
      setAudioError('');
      const chapter = book.chapters[chIdx];
      const text = chapter?.paragraphs[pIdx]?.trim();
      if (!text) {
        setIsPlaying(false);
        return;
      }

      const token = playTokenRef.current;
      const sentences = splitIntoSentences(text);
      const sentenceWindows = computeSentenceWindows(sentences);
      const lang = 'es-ES';
      const initialRatio = pendingSeekRatioRef.current ?? 0;
      pendingSeekRatioRef.current = null;
      setAudioProgressRatio(initialRatio);
      setActiveSentenceIndex(getActiveSentenceIndex(sentenceWindows, initialRatio));
      setIsPlaying(true);

      const handleAdvance = () => {
        if (token !== playTokenRef.current) return;
        setAudioProgressRatio(0);
        setActiveSentenceIndex(0);
        const nextPos = getNextPosition(book, chIdx, pIdx);
        if (!nextPos) {
          setIsPlaying(false);
          return;
        }
        if (sleepEndAtChapter && nextPos.ch !== chIdx) {
          setSleepEndAtChapter(false);
          setSleepTimerLabel(null);
          setIsPlaying(false);
          return;
        }
        updateProgress(book, nextPos.ch, nextPos.p);
        void playPosition(book, nextPos.ch, nextPos.p, currentSettings);
      };

      // Unlock HTMLAudioElement synchronously inside user gesture for mobile autoplay
      unlockAudioElement();

      // Unlimited local Piper neural TTS
      setIsLoadingAudio(true);
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const url = await fetchTtsUrl(
          text,
          currentSettings.voiceId,
          currentSettings.narrationStyle,
          lang,
          controller.signal
        );
        if (token !== playTokenRef.current) return;

        if (!audioRef.current) {
          audioRef.current = new Audio();
        }
        const audio = audioRef.current;
        audio.muted = false;
        audio.src = url;
        audio.playbackRate = currentSettings.playbackRate;
        audio.ontimeupdate = () => {
          if (token !== playTokenRef.current || !audio.duration || !Number.isFinite(audio.duration)) {
            return;
          }
          const ratio = Math.max(0, Math.min(1, audio.currentTime / audio.duration));
          setAudioProgressRatio(ratio);
          setActiveSentenceIndex(getActiveSentenceIndex(sentenceWindows, ratio));
          updateMediaSessionPosition(audio.duration, audio.currentTime, audio.playbackRate);
        };
        audio.onended = handleAdvance;
        audio.onerror = () => {
          if (token !== playTokenRef.current) return;
          setIsPlaying(false);
          setIsLoadingAudio(false);
          setAudioError('No se pudo reproducir el fragmento de audio.');
        };
        setIsLoadingAudio(false);
        await audio.play();
        if (initialRatio > 0 && audio.duration && Number.isFinite(audio.duration)) {
          audio.currentTime = Math.max(0, Math.min(audio.duration - 0.05, initialRatio * audio.duration));
        }

        // Gapless prefetch only after current paragraph has started playing
        if (token === playTokenRef.current) {
          const nextPos = getNextPosition(book, chIdx, pIdx);
          if (nextPos) {
            const nextText = book.chapters[nextPos.ch]?.paragraphs[nextPos.p]?.trim();
            if (nextText) {
              void fetchTtsUrl(
                nextText,
                currentSettings.voiceId,
                currentSettings.narrationStyle,
                lang
              ).catch(() => {
                // Silent prefetch failure
              });
            }
          }
        }
      } catch (err) {
        if (controller.signal.aborted || token !== playTokenRef.current) return;
        const message =
          err instanceof Error
            ? err.message
            : 'No se pudo conectar con la narración neuronal.';
        setAudioError(message);
        setIsPlaying(false);
        setIsLoadingAudio(false);
      }
    },
    [
      fetchTtsUrl,
      getNextPosition,
      sleepEndAtChapter,
      stopAudioOutput,
      unlockAudioElement,
      updateProgress,
    ]
  );

  // Sleep timer countdown ticker
  useEffect(() => {
    if (!sleepTimerEnd) return;
    const id = window.setInterval(() => {
      const remainingMs = sleepTimerEnd - Date.now();
      if (remainingMs <= 0) {
        setSleepTimerEnd(null);
        setSleepTimerLabel(null);
        stopAudioOutput();
        setIsPlaying(false);
      } else {
        const mins = Math.ceil(remainingMs / 60000);
        setSleepTimerLabel(`${mins} min`);
      }
    }, 5000);
    return () => window.clearInterval(id);
  }, [sleepTimerEnd, stopAudioOutput]);

  const handleSetSleepTimer = (mode: 'off' | '15' | '30' | '45' | 'chapter') => {
    if (mode === 'off') {
      setSleepTimerEnd(null);
      setSleepEndAtChapter(false);
      setSleepTimerLabel(null);
    } else if (mode === 'chapter') {
      setSleepTimerEnd(null);
      setSleepEndAtChapter(true);
      setSleepTimerLabel('Fin cap.');
    } else {
      const mins = Number(mode);
      setSleepEndAtChapter(false);
      setSleepTimerEnd(Date.now() + mins * 60000);
      setSleepTimerLabel(`${mins} min`);
    }
  };

  const handleOpenBook = (book: BookItem) => {
    if (book.id !== activeBookId) {
      stopAudioOutput();
      setIsPlaying(false);
      setAudioProgressRatio(0);
      setActiveSentenceIndex(0);
      setAudioError('');
      setActiveBookId(book.id);
    }
    setMiniPlayerVisible(true);
    setActiveView('reader');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      stopAudioOutput();
      setIsPlaying(false);
    } else {
      setMiniPlayerVisible(true);
      void playPosition(activeBook, chapterIndex, paragraphIndex, settings);
    }
  }, [activeBook, chapterIndex, isPlaying, paragraphIndex, playPosition, settings, stopAudioOutput]);

  const handleSelectPosition = useCallback(
    (nextCh: number, nextP: number, autoPlay = false) => {
      setAudioProgressRatio(0);
      setActiveSentenceIndex(0);
      updateProgress(activeBook, nextCh, nextP);
      if (autoPlay || isPlaying) {
        setMiniPlayerVisible(true);
        void playPosition(activeBook, nextCh, nextP, settings);
      } else {
        stopAudioOutput();
      }
    },
    [activeBook, isPlaying, playPosition, settings, stopAudioOutput, updateProgress]
  );

  const handlePrevParagraph = useCallback(() => {
    const prev = getPrevPosition(activeBook, chapterIndex, paragraphIndex);
    if (prev) handleSelectPosition(prev.ch, prev.p, isPlaying);
  }, [activeBook, chapterIndex, getPrevPosition, handleSelectPosition, isPlaying, paragraphIndex]);

  const handleNextParagraph = useCallback(() => {
    const next = getNextPosition(activeBook, chapterIndex, paragraphIndex);
    if (next) handleSelectPosition(next.ch, next.p, isPlaying);
  }, [activeBook, chapterIndex, getNextPosition, handleSelectPosition, isPlaying, paragraphIndex]);

  const handleSeekRatio = useCallback(
    (rawRatio: number, startIfPaused = false) => {
      const ratio = Math.max(0, Math.min(0.99, rawRatio));
      const text = currentChapter?.paragraphs[paragraphIndex]?.trim() ?? '';
      const windows = computeSentenceWindows(splitIntoSentences(text));
      setAudioProgressRatio(ratio);
      setActiveSentenceIndex(getActiveSentenceIndex(windows, ratio));
      const audio = audioRef.current;
      if (isPlayingRef.current && audio && audio.duration && Number.isFinite(audio.duration)) {
        audio.currentTime = ratio * audio.duration;
        updateMediaSessionPosition(audio.duration, audio.currentTime, audio.playbackRate);
        return;
      }
      if (startIfPaused) {
        pendingSeekRatioRef.current = ratio;
        setMiniPlayerVisible(true);
        void playPosition(activeBook, chapterIndex, paragraphIndex, settings);
      } else {
        pendingSeekRatioRef.current = ratio;
      }
    },
    [activeBook, chapterIndex, currentChapter, paragraphIndex, playPosition, settings]
  );

  const handleMarkFinished = useCallback(() => {
    stopAudioOutput();
    setIsPlaying(false);
    const lastCh = Math.max(0, activeBook.chapters.length - 1);
    const lastP = Math.max(0, (activeBook.chapters[lastCh]?.paragraphs.length ?? 1) - 1);
    setAudioProgressRatio(1);
    setActiveSentenceIndex(0);
    setProgressMap((prev) => ({
      ...prev,
      [activeBook.id]: {
        chapterIndex: lastCh,
        paragraphIndex: lastP,
        percent: 100,
        updatedAt: new Date().toISOString(),
        finished: true,
        archivedFromContinue: false,
      },
    }));
  }, [activeBook, stopAudioOutput]);

  const handleResetProgress = useCallback(() => {
    stopAudioOutput();
    setIsPlaying(false);
    setAudioProgressRatio(0);
    setActiveSentenceIndex(0);
    pendingSeekRatioRef.current = null;
    updateProgress(activeBook, 0, 0);
  }, [activeBook, stopAudioOutput, updateProgress]);

  const handleSettingsChange = useCallback(
    (partial: Partial<ReaderSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...partial };
        // If user switches voice or narration style mid-playback, re-synthesize current paragraph immediately
        if (
          isPlayingRef.current &&
          (partial.voiceId !== undefined || partial.narrationStyle !== undefined)
        ) {
          void playPosition(activeBook, chapterIndex, paragraphIndex, next);
        }
        return next;
      });
    },
    [activeBook, chapterIndex, paragraphIndex, playPosition]
  );

  const handleAddBookmark = (note: string) => {
    const excerpt = currentChapter?.paragraphs[paragraphIndex] ?? '';
    const entry: Bookmark = {
      id: `bm-${Date.now()}`,
      bookId: activeBook.id,
      chapterIndex,
      paragraphIndex,
      excerpt: excerpt.slice(0, 180),
      note,
      createdAt: new Date().toISOString(),
    };
    setBookmarks((prev) => [entry, ...prev]);
  };

  // Global keyboard shortcuts when inside Lectura
  useEffect(() => {
    if (activeView !== 'reader') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNextParagraph();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrevParagraph();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeView, handleNextParagraph, handlePrevParagraph, handleTogglePlay]);

  // Sync lock-screen / Bluetooth headset metadata & controls via Media Session API
  useEffect(() => {
    const state = isPlaying ? 'playing' : miniPlayerVisible ? 'paused' : 'none';
    updateMediaSessionMetadata(
      {
        title: activeBook.title,
        author: activeBook.author,
        chapterTitle: currentChapter?.title ?? '',
        coverUrl: activeBook.coverUrl,
      },
      state
    );
  }, [activeBook, currentChapter?.title, isPlaying, miniPlayerVisible]);

  useEffect(() => {
    return bindMediaSessionHandlers({
      onPlay: () => {
        if (!isPlayingRef.current) handleTogglePlay();
      },
      onPause: () => {
        if (isPlayingRef.current) handleTogglePlay();
      },
      onPrev: handlePrevParagraph,
      onNext: handleNextParagraph,
      onStop: () => {
        stopAudioOutput();
        setIsPlaying(false);
      },
    });
  }, [handleNextParagraph, handlePrevParagraph, handleTogglePlay, stopAudioOutput]);

  const handleSaveUploadedBook = async (book: BookItem, originalBlob?: Blob) => {
    await saveUploadedBook(book, originalBlob);
    setUploadedBooks((prev) => [book, ...prev]);
    handleOpenBook(book);
  };

  const handleDeleteUploadedBook = async (bookId: string) => {
    await deleteUploadedBook(bookId);
    setUploadedBooks((prev) => prev.filter((b) => b.id !== bookId));
    if (activeBookId === bookId) {
      stopAudioOutput();
      setIsPlaying(false);
      setActiveBookId(SEED_BOOKS[0].id);
      setMiniPlayerVisible(false);
    }
  };

  const handleArchiveContinue = (bookId: string) => {
    setProgressMap((prev) => {
      const existing = prev[bookId];
      if (!existing) return prev;
      return {
        ...prev,
        [bookId]: { ...existing, archivedFromContinue: true },
      };
    });
  };

  const continueBooks = useMemo(
    () => getContinueListeningBooks(allBooks, progressMap, filters.profile),
    [allBooks, progressMap, filters.profile]
  );

  const seriesGroups = useMemo(
    () => groupBooksBySeries(allBooks, progressMap, filters.profile),
    [allBooks, progressMap, filters.profile]
  );

  const showMiniPlayer = miniPlayerVisible && activeView !== 'reader';

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F4] dark:bg-[#141311] text-[#1C1917] dark:text-[#F1EDE5] transition-colors duration-200">
      <Header
        activeView={activeView}
        onNavigate={(view) => {
          setActiveView(view);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenUpload={() => setUploadOpen(true)}
      />

      <main className={`flex-1 ${showMiniPlayer ? 'pb-16' : ''}`}>
        {activeView === 'home' && (
          <HomeView
            books={allBooks}
            continueBooks={continueBooks}
            progressMap={progressMap}
            seriesCount={seriesGroups.length}
            profile={filters.profile}
            onOpenBook={handleOpenBook}
            onArchiveContinue={handleArchiveContinue}
            onBrowseLibrary={() => setActiveView('library')}
            onOpenUpload={() => setUploadOpen(true)}
          />
        )}

        {activeView === 'library' && (
          <LibraryView
            books={allBooks}
            progressMap={progressMap}
            filters={filters}
            density={density}
            theme={theme}
            onFiltersChange={setFilters}
            onDensityChange={setDensity}
            onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
            onOpenBook={handleOpenBook}
            onDeleteBook={handleDeleteUploadedBook}
            onOpenUpload={() => setUploadOpen(true)}
          />
        )}

        {activeView === 'series' && (
          <SeriesView
            seriesGroups={seriesGroups}
            progressMap={progressMap}
            onOpenBook={handleOpenBook}
          />
        )}

        {activeView === 'wishlist' && (
          <WishlistView
            items={wishlist}
            onAdd={(entry) =>
              setWishlist((prev) => [
                {
                  ...entry,
                  id: `wl-${Date.now()}`,
                  addedAt: new Date().toISOString(),
                },
                ...prev,
              ])
            }
            onRemove={(id) =>
              setWishlist((prev) => prev.filter((item) => item.id !== id))
            }
          />
        )}

        {activeView === 'reader' && (
          <ReaderStudio
            book={activeBook}
            chapterIndex={chapterIndex}
            paragraphIndex={paragraphIndex}
            activeSentenceIndex={activeSentenceIndex}
            audioProgressRatio={audioProgressRatio}
            progressPercent={activeProgress.percent}
            bookmarks={bookmarks}
            settings={settings}
            isPlaying={isPlaying}
            isLoadingAudio={isLoadingAudio}
            audioError={audioError}
            sleepTimerLabel={sleepTimerLabel}
            onBack={() => setActiveView('library')}
            onSelectPosition={handleSelectPosition}
            onTogglePlay={handleTogglePlay}
            onPauseForPreview={() => {
              stopAudioOutput();
              setIsPlaying(false);
            }}
            onPrevParagraph={handlePrevParagraph}
            onNextParagraph={handleNextParagraph}
            onSettingsChange={handleSettingsChange}
            onSetSleepTimer={handleSetSleepTimer}
            onAddBookmark={handleAddBookmark}
            onDeleteBookmark={(id) =>
              setBookmarks((prev) => prev.filter((b) => b.id !== id))
            }
            onSeekRatio={handleSeekRatio}
            onMarkFinished={handleMarkFinished}
            onResetProgress={handleResetProgress}
          />
        )}
      </main>

      {activeView !== 'reader' && (
        <footer className="border-t border-[#E4DDD2] dark:border-[#2F2B26] py-8 px-5 sm:px-8">
          <div className="mx-auto max-w-[1280px] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#665F57] dark:text-[#9E978C]">
            <p className="font-display text-lg font-medium text-[#1C1917] dark:text-[#F1EDE5]">
              Vozia Offline
            </p>
            <div className="flex flex-wrap items-center gap-6">
              <button
                type="button"
                onClick={() =>
                  setFilters((f) => ({
                    ...f,
                    profile: f.profile === 'adult' ? 'kids' : 'adult',
                  }))
                }
                className="hover:text-[#1C1917] dark:hover:text-[#F1EDE5]"
              >
                Perfil: {filters.profile === 'adult' ? 'Adulto' : 'Infantil'}
              </button>
              <button
                type="button"
                onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
                className="hover:text-[#1C1917] dark:hover:text-[#F1EDE5]"
              >
                Tema: {theme === 'light' ? 'Papel claro' : 'Noche'}
              </button>
              <button
                type="button"
                onClick={() => setUploadOpen(true)}
                className="hover:text-[#1C1917] dark:hover:text-[#F1EDE5]"
              >
                Subir PDF / EPUB
              </button>
              <PWAInstallButton />
            </div>
          </div>
        </footer>
      )}

      {showMiniPlayer && (
        <MiniPlayer
          book={activeBook}
          chapterTitle={currentChapter?.title ?? ''}
          progressPercent={activeProgress.percent}
          voiceId={settings.voiceId}
          playbackRate={settings.playbackRate}
          isPlaying={isPlaying}
          isLoading={isLoadingAudio}
          onTogglePlay={handleTogglePlay}
          onPrev={handlePrevParagraph}
          onNext={handleNextParagraph}
          onChangeSpeed={(rate) => handleSettingsChange({ playbackRate: rate })}
          onOpenReader={() => setActiveView('reader')}
          onDismiss={() => {
            stopAudioOutput();
            setIsPlaying(false);
            setMiniPlayerVisible(false);
          }}
        />
      )}

      <UploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onSaveBook={handleSaveUploadedBook}
      />
    </div>
  );
}
