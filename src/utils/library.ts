import type {
  BookFormat,
  BookItem,
  Chapter,
  ProfileMode,
  ReadingProgress,
  SeriesGroup,
} from '../types';

export interface LibraryFilters {
  query: string;
  format: BookFormat | 'all';
  genre: string;
  status: 'all' | 'in_progress' | 'finished' | 'unread';
  sortBy: 'recent' | 'title' | 'author' | 'duration';
  profile: ProfileMode;
}

export function formatDuration(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hours === 0) return `${mins} min`;
  if (mins === 0) return `${hours} h`;
  return `${hours} h ${mins} min`;
}

export function estimateReadingMinutesFromParagraphs(chapters: Chapter[]): number {
  const words = chapters.reduce((acc, ch) => {
    const chWords = ch.paragraphs.reduce(
      (pAcc, p) => pAcc + p.trim().split(/\s+/).filter(Boolean).length,
      0
    );
    return acc + chWords;
  }, 0);
  return Math.max(1, Math.ceil(words / 145));
}

export function countTotalParagraphs(chapters: Chapter[]): number {
  return chapters.reduce((sum, ch) => sum + ch.paragraphs.length, 0);
}

export function getFlatParagraphIndex(
  chapters: Chapter[],
  chapterIndex: number,
  paragraphIndex: number
): number {
  let offset = 0;
  for (let i = 0; i < Math.min(chapterIndex, chapters.length); i++) {
    offset += chapters[i].paragraphs.length;
  }
  const currentLen = chapters[chapterIndex]?.paragraphs.length ?? 0;
  return offset + Math.min(Math.max(0, paragraphIndex), Math.max(0, currentLen - 1));
}

export function calculateProgressPercent(
  chapters: Chapter[],
  chapterIndex: number,
  paragraphIndex: number
): number {
  const total = countTotalParagraphs(chapters);
  if (total <= 1) return chapterIndex >= 0 ? 100 : 0;
  const flatIndex = getFlatParagraphIndex(chapters, chapterIndex, paragraphIndex);
  const percent = Math.round(((flatIndex + 1) / total) * 100);
  return Math.min(100, Math.max(1, percent));
}

export function filterAndSortBooks(
  books: BookItem[],
  progressMap: Record<string, ReadingProgress>,
  filters: LibraryFilters
): BookItem[] {
  const q = filters.query.trim().toLowerCase();

  const filtered = books.filter((book) => {
    if (filters.profile === 'kids' && book.audience !== 'kids') {
      return false;
    }
    if (filters.format !== 'all' && book.format !== filters.format) {
      return false;
    }
    if (filters.genre !== 'all' && book.genre !== filters.genre) {
      return false;
    }
    const prog = progressMap[book.id];
    const isFinished = Boolean(prog?.finished || (prog?.percent ?? 0) >= 100);
    const isInProgress = Boolean(prog && prog.percent > 0 && !isFinished);
    if (filters.status === 'finished' && !isFinished) return false;
    if (filters.status === 'in_progress' && !isInProgress) return false;
    if (filters.status === 'unread' && (isInProgress || isFinished)) return false;

    if (q) {
      const haystack = [
        book.title,
        book.subtitle ?? '',
        book.author,
        book.narrator,
        book.genre,
        book.seriesName ?? '',
        ...book.tags,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    switch (filters.sortBy) {
      case 'title':
        return a.title.localeCompare(b.title, 'es');
      case 'author':
        return a.author.localeCompare(b.author, 'es');
      case 'duration':
        return b.durationMinutes - a.durationMinutes;
      case 'recent':
      default:
        return new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime();
    }
  });
}

export function getContinueListeningBooks(
  books: BookItem[],
  progressMap: Record<string, ReadingProgress>,
  profile: ProfileMode
): BookItem[] {
  return books
    .filter((book) => {
      if (profile === 'kids' && book.audience !== 'kids') return false;
      const p = progressMap[book.id];
      if (!p) return false;
      if (p.archivedFromContinue || p.finished) return false;
      return p.percent > 0 && p.percent < 100;
    })
    .sort((a, b) => {
      const tA = new Date(progressMap[a.id]?.updatedAt ?? 0).getTime();
      const tB = new Date(progressMap[b.id]?.updatedAt ?? 0).getTime();
      return tB - tA;
    });
}

export function groupBooksBySeries(
  books: BookItem[],
  progressMap: Record<string, ReadingProgress>,
  profile: ProfileMode
): SeriesGroup[] {
  const map = new Map<string, BookItem[]>();
  for (const book of books) {
    if (profile === 'kids' && book.audience !== 'kids') continue;
    if (!book.seriesName) continue;
    const existing = map.get(book.seriesName) ?? [];
    existing.push(book);
    map.set(book.seriesName, existing);
  }

  const groups: SeriesGroup[] = [];
  for (const [name, list] of map.entries()) {
    const sorted = [...list].sort(
      (a, b) => (a.seriesIndex ?? 999) - (b.seriesIndex ?? 999)
    );
    const completedCount = sorted.filter((b) => {
      const p = progressMap[b.id];
      return Boolean(p?.finished || (p?.percent ?? 0) >= 100);
    }).length;
    const avgPercent =
      sorted.reduce((sum, b) => sum + (progressMap[b.id]?.percent ?? 0), 0) /
      Math.max(1, sorted.length);
    const maxPlanned = sorted.reduce(
      (max, b) => Math.max(max, b.seriesTotal ?? sorted.length),
      sorted.length
    );

    groups.push({
      name,
      books: sorted,
      completedCount,
      totalBooks: sorted.length,
      totalPlanned: maxPlanned,
      progressPercent: Math.round(avgPercent),
    });
  }

  return groups.sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

export function buildSpoilerFreeExcerpt(
  chapters: Chapter[],
  currentChapterIndex: number,
  currentParagraphIndex: number,
  maxChars = 6000
): string {
  const parts: string[] = [];
  for (let c = 0; c <= Math.min(currentChapterIndex, chapters.length - 1); c++) {
    const ch = chapters[c];
    parts.push(`--- ${ch.title} ---`);
    const endP =
      c === currentChapterIndex
        ? Math.min(currentParagraphIndex, ch.paragraphs.length - 1)
        : ch.paragraphs.length - 1;
    for (let p = 0; p <= endP; p++) {
      parts.push(ch.paragraphs[p]);
    }
  }
  const combined = parts.join('\n\n');
  if (combined.length <= maxChars) return combined;
  return combined.slice(combined.length - maxChars);
}

export function splitLongParagraph(text: string, maxLength = 520): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxLength) return [cleaned];

  const sentences = cleaned.match(/[^.!?…]+[.!?…]+["»”)]*|[^.!?…]+$/g) ?? [cleaned];
  const chunks: string[] = [];
  let current = '';

  for (const raw of sentences) {
    const sentence = raw.trim();
    if (!sentence) continue;
    if (!current) {
      current = sentence;
    } else if ((current + ' ' + sentence).length <= maxLength) {
      current += ' ' + sentence;
    } else {
      chunks.push(current);
      current = sentence;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export function getFormatLabel(format: BookFormat): string {
  switch (format) {
    case 'audiobook':
      return 'Audiolibro';
    case 'pdf':
      return 'PDF';
    case 'epub':
      return 'EPUB';
    case 'doc':
      return 'Word';
    case 'txt':
      return 'Texto';
  }
}

export function getRemainingMinutes(
  durationMinutes: number,
  percent: number
): number {
  const clamped = Math.min(100, Math.max(0, percent));
  return Math.max(0, Math.round(durationMinutes * ((100 - clamped) / 100)));
}

export interface BookSearchResult {
  chapterIndex: number;
  paragraphIndex: number;
  chapterTitle: string;
  snippet: string;
}

export function searchInBook(
  chapters: Chapter[],
  rawQuery: string,
  maxResults = 30
): BookSearchResult[] {
  const query = rawQuery.trim().toLowerCase();
  if (query.length < 2) return [];

  const results: BookSearchResult[] = [];
  for (let c = 0; c < chapters.length; c++) {
    const ch = chapters[c];
    for (let p = 0; p < ch.paragraphs.length; p++) {
      const text = ch.paragraphs[p];
      const matchIdx = text.toLowerCase().indexOf(query);
      if (matchIdx === -1) continue;

      const start = Math.max(0, matchIdx - 38);
      const end = Math.min(text.length, matchIdx + query.length + 62);
      const prefix = start > 0 ? '…' : '';
      const suffix = end < text.length ? '…' : '';
      results.push({
        chapterIndex: c,
        paragraphIndex: p,
        chapterTitle: ch.title,
        snippet: `${prefix}${text.slice(start, end).trim()}${suffix}`,
      });
      if (results.length >= maxResults) return results;
    }
  }
  return results;
}
