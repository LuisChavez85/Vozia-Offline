import {
  VOICE_OPTIONS,
  type BookItem,
  type Bookmark,
  type ProfileMode,
  type ReaderSettings,
  type ReadingProgress,
  type VoiceId,
  type WishlistEntry,
} from '../types';

const KEYS = {
  progress: 'folio_progress_v1',
  bookmarks: 'folio_bookmarks_v1',
  wishlist: 'folio_wishlist_v1',
  settings: 'folio_settings_v1',
  profile: 'folio_profile_v1',
  theme: 'folio_theme_v1',
};

const DB_NAME = 'folio_library_db';
const DB_VERSION = 1;
const STORE_BOOKS = 'uploaded_books';
const STORE_BLOBS = 'original_files';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_BOOKS)) {
        db.createObjectStore(STORE_BOOKS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveUploadedBook(book: BookItem, originalBlob?: Blob): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_BOOKS, STORE_BLOBS], 'readwrite');
    tx.objectStore(STORE_BOOKS).put(book);
    if (originalBlob) {
      tx.objectStore(STORE_BLOBS).put(originalBlob, book.id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadUploadedBooks(): Promise<BookItem[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_BOOKS, 'readonly');
      const req = tx.objectStore(STORE_BOOKS).getAll();
      req.onsuccess = () => resolve((req.result as BookItem[]) ?? []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function deleteUploadedBook(bookId: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_BOOKS, STORE_BLOBS], 'readwrite');
    tx.objectStore(STORE_BOOKS).delete(bookId);
    tx.objectStore(STORE_BLOBS).delete(bookId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadOriginalFileBlob(bookId: string): Promise<Blob | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_BLOBS, 'readonly');
      const req = tx.objectStore(STORE_BLOBS).get(bookId);
      req.onsuccess = () => resolve((req.result as Blob) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function loadProgressMap(
  defaultProgress: Record<string, ReadingProgress>
): Record<string, ReadingProgress> {
  return safeReadJson<Record<string, ReadingProgress>>(KEYS.progress, defaultProgress);
}

export function saveProgressMap(map: Record<string, ReadingProgress>): void {
  try {
    localStorage.setItem(KEYS.progress, JSON.stringify(map));
  } catch {
    // Ignore quota errors
  }
}

export function loadBookmarks(defaultBookmarks: Bookmark[]): Bookmark[] {
  return safeReadJson<Bookmark[]>(KEYS.bookmarks, defaultBookmarks);
}

export function saveBookmarks(list: Bookmark[]): void {
  try {
    localStorage.setItem(KEYS.bookmarks, JSON.stringify(list));
  } catch {
    // Ignore quota errors
  }
}

export function loadWishlist(defaultWishlist: WishlistEntry[]): WishlistEntry[] {
  return safeReadJson<WishlistEntry[]>(KEYS.wishlist, defaultWishlist);
}

export function saveWishlist(list: WishlistEntry[]): void {
  try {
    localStorage.setItem(KEYS.wishlist, JSON.stringify(list));
  } catch {
    // Ignore quota errors
  }
}

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  fontSize: 19,
  lineHeight: 1.85,
  fontFamily: 'lora',
  voiceId: 'Kore',
  narrationStyle: 'literaria',
  playbackRate: 1.0,
  autoScroll: true,
};

const VALID_VOICE_IDS = new Set<string>(VOICE_OPTIONS.map((v) => v.id));

export function loadReaderSettings(): ReaderSettings {
  const raw = safeReadJson<
    Partial<ReaderSettings> & { useBrowserFallback?: boolean; voiceEngine?: string }
  >(KEYS.settings, {});
  const rawVoice: string = typeof raw.voiceId === 'string' ? raw.voiceId : 'Kore';
  const voiceId: VoiceId =
    rawVoice === 'Charon'
      ? 'Victor'
      : VALID_VOICE_IDS.has(rawVoice)
        ? (rawVoice as VoiceId)
        : 'Kore';
  return {
    fontSize: typeof raw.fontSize === 'number' ? raw.fontSize : DEFAULT_READER_SETTINGS.fontSize,
    lineHeight:
      typeof raw.lineHeight === 'number' ? raw.lineHeight : DEFAULT_READER_SETTINGS.lineHeight,
    fontFamily: raw.fontFamily === 'sans' ? 'sans' : 'lora',
    voiceId,
    narrationStyle:
      raw.narrationStyle === 'serena' || raw.narrationStyle === 'expresiva'
        ? raw.narrationStyle
        : 'literaria',
    playbackRate:
      typeof raw.playbackRate === 'number'
        ? raw.playbackRate
        : DEFAULT_READER_SETTINGS.playbackRate,
    autoScroll: typeof raw.autoScroll === 'boolean' ? raw.autoScroll : true,
  };
}

export function saveReaderSettings(settings: ReaderSettings): void {
  try {
    localStorage.setItem(KEYS.settings, JSON.stringify(settings));
  } catch {
    // Ignore quota errors
  }
}

export function loadProfileMode(): ProfileMode {
  try {
    const val = localStorage.getItem(KEYS.profile);
    return val === 'kids' ? 'kids' : 'adult';
  } catch {
    return 'adult';
  }
}

export function saveProfileMode(profile: ProfileMode): void {
  try {
    localStorage.setItem(KEYS.profile, profile);
  } catch {
    // Ignore
  }
}

export function loadThemeMode(): 'light' | 'dark' {
  try {
    const val = localStorage.getItem(KEYS.theme);
    return val === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function saveThemeMode(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(KEYS.theme, theme);
  } catch {
    // Ignore
  }
}
