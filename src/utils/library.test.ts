import test from 'node:test';
import assert from 'node:assert/strict';
import type { BookItem, ReadingProgress } from '../types';
import {
  buildSpoilerFreeExcerpt,
  calculateProgressPercent,
  filterAndSortBooks,
  formatDuration,
  getContinueListeningBooks,
  getRemainingMinutes,
  groupBooksBySeries,
  searchInBook,
  splitLongParagraph,
} from './library';

const sampleBooks: BookItem[] = [
  {
    id: 'b1',
    title: 'La sombra del archivo',
    author: 'Elena Valdés',
    narrator: 'Clara',
    format: 'audiobook',
    language: 'es',
    genre: 'Ficción literaria',
    year: 2024,
    durationMinutes: 120,
    synopsis: 'Sinopsis 1',
    seriesName: 'Crónicas de Niebla',
    seriesIndex: 1,
    seriesTotal: 3,
    audience: 'adult',
    defaultVoice: 'Kore',
    tags: ['misterio', 'archivo'],
    addedAt: '2026-12-01T10:00:00Z',
    chapters: [
      { id: 'c1', title: 'Capítulo I', paragraphs: ['Párrafo uno.', 'Párrafo dos.'] },
      { id: 'c2', title: 'Capítulo II', paragraphs: ['Párrafo tres.', 'Párrafo cuatro.'] },
    ],
  },
  {
    id: 'b2',
    title: 'El reloj de arena azul',
    author: 'Nicolás Herrera',
    narrator: 'Sofía',
    format: 'epub',
    language: 'es',
    genre: 'Fábula infantil',
    year: 2025,
    durationMinutes: 45,
    synopsis: 'Sinopsis 2',
    audience: 'kids',
    defaultVoice: 'Zephyr',
    tags: ['infantil', 'fábula'],
    addedAt: '2026-12-10T10:00:00Z',
    chapters: [
      { id: 'c1', title: 'Inicio', paragraphs: ['Había una vez un faro.'] },
    ],
  },
  {
    id: 'b3',
    title: 'Cartas del sur',
    author: 'Elena Valdés',
    narrator: 'Gabriel',
    format: 'pdf',
    language: 'es',
    genre: 'Ficción literaria',
    year: 2025,
    durationMinutes: 90,
    synopsis: 'Sinopsis 3',
    seriesName: 'Crónicas de Niebla',
    seriesIndex: 2,
    seriesTotal: 3,
    audience: 'adult',
    defaultVoice: 'Gabriel',
    tags: ['costa', 'cartas'],
    addedAt: '2026-12-20T10:00:00Z',
    chapters: [
      { id: 'c1', title: 'Carta I', paragraphs: ['Querido amigo del puerto.'] },
    ],
  },
];

test('formatDuration formats minutes and hours cleanly in Spanish', () => {
  assert.equal(formatDuration(45), '45 min');
  assert.equal(formatDuration(60), '1 h');
  assert.equal(formatDuration(135), '2 h 15 min');
  assert.equal(formatDuration(-5), '0 min');
});

test('calculateProgressPercent computes flat paragraph percentage accurately', () => {
  const ch = sampleBooks[0].chapters;
  assert.equal(calculateProgressPercent(ch, 0, 0), 25);
  assert.equal(calculateProgressPercent(ch, 0, 1), 50);
  assert.equal(calculateProgressPercent(ch, 1, 0), 75);
  assert.equal(calculateProgressPercent(ch, 1, 1), 100);
});

test('filterAndSortBooks enforces kids profile and searches narrator', () => {
  const kidsOnly = filterAndSortBooks(sampleBooks, {}, {
    query: '',
    format: 'all',
    genre: 'all',
    status: 'all',
    sortBy: 'recent',
    profile: 'kids',
  });
  assert.equal(kidsOnly.length, 1);
  assert.equal(kidsOnly[0].id, 'b2');

  const byNarrator = filterAndSortBooks(sampleBooks, {}, {
    query: 'Gabriel',
    format: 'all',
    genre: 'all',
    status: 'all',
    sortBy: 'title',
    profile: 'adult',
  });
  assert.equal(byNarrator.length, 1);
  assert.equal(byNarrator[0].id, 'b3');
});

test('getContinueListeningBooks excludes archived and finished books', () => {
  const progressMap: Record<string, ReadingProgress> = {
    b1: { chapterIndex: 0, paragraphIndex: 1, percent: 50, updatedAt: '2026-12-21T10:00:00Z' },
    b2: { chapterIndex: 0, paragraphIndex: 0, percent: 40, updatedAt: '2026-12-22T10:00:00Z', archivedFromContinue: true },
    b3: { chapterIndex: 0, paragraphIndex: 0, percent: 100, updatedAt: '2026-12-23T10:00:00Z', finished: true },
  };
  const result = getContinueListeningBooks(sampleBooks, progressMap, 'adult');
  assert.equal(result.length, 1);
  assert.equal(result[0].id, 'b1');
});

test('groupBooksBySeries calculates order and completion percentage', () => {
  const progressMap: Record<string, ReadingProgress> = {
    b1: { chapterIndex: 1, paragraphIndex: 1, percent: 100, updatedAt: '2026-12-22T10:00:00Z', finished: true },
    b3: { chapterIndex: 0, paragraphIndex: 0, percent: 20, updatedAt: '2026-12-22T10:00:00Z' },
  };
  const groups = groupBooksBySeries(sampleBooks, progressMap, 'adult');
  assert.equal(groups.length, 1);
  assert.equal(groups[0].name, 'Crónicas de Niebla');
  assert.equal(groups[0].completedCount, 1);
  assert.equal(groups[0].totalBooks, 2);
  assert.equal(groups[0].totalPlanned, 3);
  assert.equal(groups[0].progressPercent, 60);
});

test('buildSpoilerFreeExcerpt never includes future paragraphs', () => {
  const excerpt = buildSpoilerFreeExcerpt(sampleBooks[0].chapters, 0, 0);
  assert.ok(excerpt.includes('Párrafo uno.'));
  assert.ok(!excerpt.includes('Párrafo dos.'));
  assert.ok(!excerpt.includes('Párrafo tres.'));
});

test('splitLongParagraph chunks long text along sentence boundaries', () => {
  const longText =
    'Primera oración larga para probar la división natural. Segunda oración también bastante extensa para superar el límite. Tercera oración final del bloque.';
  const chunks = splitLongParagraph(longText, 70);
  assert.ok(chunks.length >= 2);
  for (const chunk of chunks) {
    assert.ok(chunk.length <= 100);
  }
});

test('getRemainingMinutes clamps values correctly', () => {
  assert.equal(getRemainingMinutes(100, 25), 75);
  assert.equal(getRemainingMinutes(100, 100), 0);
  assert.equal(getRemainingMinutes(100, 0), 100);
});

test('searchInBook finds case-insensitive matches with chapter context and respects min length', () => {
  assert.deepEqual(searchInBook(sampleBooks[0].chapters, 'a'), []);
  const hits = searchInBook(sampleBooks[0].chapters, 'TRES');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].chapterIndex, 1);
  assert.equal(hits[0].paragraphIndex, 0);
  assert.equal(hits[0].chapterTitle, 'Capítulo II');
  assert.ok(hits[0].snippet.includes('Párrafo tres.'));
});
