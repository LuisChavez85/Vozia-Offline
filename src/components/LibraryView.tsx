import {
  LayoutGrid,
  List,
  Moon,
  Search,
  Sun,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useMemo } from 'react';
import type {
  BookFormat,
  BookItem,
  LibraryDensity,
  ReadingProgress,
} from '../types';
import {
  filterAndSortBooks,
  formatDuration,
  getFormatLabel,
  type LibraryFilters,
} from '../utils/library';
import { BookCover } from './BookCover';

interface LibraryViewProps {
  books: BookItem[];
  progressMap: Record<string, ReadingProgress>;
  filters: LibraryFilters;
  density: LibraryDensity;
  theme: 'light' | 'dark';
  onFiltersChange: (next: LibraryFilters) => void;
  onDensityChange: (next: LibraryDensity) => void;
  onToggleTheme: () => void;
  onOpenBook: (book: BookItem) => void;
  onDeleteBook: (bookId: string) => void;
  onOpenUpload: () => void;
}

const FORMAT_TABS: { id: BookFormat | 'all'; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'audiobook', label: 'Audiolibros' },
  { id: 'pdf', label: 'PDF' },
  { id: 'epub', label: 'EPUB' },
  { id: 'doc', label: 'Word' },
  { id: 'txt', label: 'Texto' },
];

export function LibraryView({
  books,
  progressMap,
  filters,
  density,
  theme,
  onFiltersChange,
  onDensityChange,
  onToggleTheme,
  onOpenBook,
  onDeleteBook,
  onOpenUpload,
}: LibraryViewProps) {
  const genres = useMemo(() => {
    const set = new Set<string>();
    books.forEach((b) => set.add(b.genre));
    return ['all', ...Array.from(set).sort((a, b) => a.localeCompare(b, 'es'))];
  }, [books]);

  const filteredBooks = useMemo(
    () => filterAndSortBooks(books, progressMap, filters),
    [books, progressMap, filters]
  );

  return (
    <div className="mx-auto max-w-[1280px] px-5 sm:px-8 pt-10 pb-28">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-[#E4DDD2] dark:border-[#2F2B26]">
        <div>
          <h1 className="font-display text-4xl sm:text-5xl font-medium tracking-tight text-[#1C1917] dark:text-[#F1EDE5]">
            Biblioteca
          </h1>
          <p className="mt-1.5 text-sm text-[#665F57] dark:text-[#9E978C] tabular-nums">
            {filteredBooks.length} obra{filteredBooks.length === 1 ? '' : 's'} visible{filteredBooks.length === 1 ? '' : 's'}
            {filters.profile === 'kids' ? ' en perfil infantil' : ' en el catálogo completo'}
          </p>
        </div>

        {/* Workspace utility toggles (profile + theme + density) */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() =>
              onFiltersChange({
                ...filters,
                profile: filters.profile === 'adult' ? 'kids' : 'adult',
              })
            }
            className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium border border-[#E4DDD2] dark:border-[#2F2B26] text-[#1C1917] dark:text-[#F1EDE5] hover:bg-[#F3EFE8] dark:hover:bg-[#1E1C19] transition-colors whitespace-nowrap shrink-0"
            title="Cambiar entre perfil adulto e infantil"
          >
            <UserCheck className="h-3.5 w-3.5 text-[#1B4332] dark:text-[#C8A878]" />
            Perfil: {filters.profile === 'adult' ? 'Adulto' : 'Infantil'}
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium border border-[#E4DDD2] dark:border-[#2F2B26] text-[#1C1917] dark:text-[#F1EDE5] hover:bg-[#F3EFE8] dark:hover:bg-[#1E1C19] transition-colors whitespace-nowrap shrink-0"
            aria-label={theme === 'light' ? 'Activar modo oscuro' : 'Activar modo claro'}
          >
            {theme === 'light' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
            {theme === 'light' ? 'Oscuro' : 'Claro'}
          </button>

          <div
            role="group"
            aria-label="Densidad de vista"
            className="inline-flex items-center border border-[#E4DDD2] dark:border-[#2F2B26]"
          >
            <button
              type="button"
              onClick={() => onDensityChange('grid')}
              aria-label="Vista en cuadrícula"
              aria-pressed={density === 'grid'}
              className={`px-2.5 py-2 transition-colors ${
                density === 'grid'
                  ? 'bg-[#1B4332] text-[#FAF8F4] dark:bg-[#C8A878] dark:text-[#141311]'
                  : 'text-[#665F57] dark:text-[#9E978C] hover:text-[#1C1917] dark:hover:text-[#F1EDE5]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDensityChange('compact')}
              aria-label="Vista en lista compacta"
              aria-pressed={density === 'compact'}
              className={`px-2.5 py-2 transition-colors ${
                density === 'compact'
                  ? 'bg-[#1B4332] text-[#FAF8F4] dark:bg-[#C8A878] dark:text-[#141311]'
                  : 'text-[#665F57] dark:text-[#9E978C] hover:text-[#1C1917] dark:hover:text-[#F1EDE5]'
              }`}
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="py-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#E4DDD2] dark:border-[#2F2B26]">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F3EFE8] dark:bg-[#1E1C19] w-fit">
          {FORMAT_TABS.map((tab) => {
            const active = filters.format === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onFiltersChange({ ...filters, format: tab.id })}
                className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#FAF8F4] dark:bg-[#141311] text-[#1C1917] dark:text-[#F1EDE5] shadow-xs'
                    : 'text-[#665F57] dark:text-[#9E978C] hover:text-[#1C1917] dark:hover:text-[#F1EDE5]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 flex-1 lg:justify-end">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="pointer-events-none h-4 w-4 text-[#665F57] dark:text-[#9E978C] absolute left-3 top-1/2 -translate-y-1/2" />
            <label htmlFor="library-search" className="sr-only">
              Buscar por título, autor, narrador o tema
            </label>
            <input
              id="library-search"
              type="search"
              value={filters.query}
              onChange={(e) => onFiltersChange({ ...filters, query: e.target.value })}
              placeholder="Buscar título, autor o narrador..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-transparent border border-[#E4DDD2] dark:border-[#2F2B26] text-[#1C1917] dark:text-[#F1EDE5] placeholder:text-[#665F57]/70 dark:placeholder:text-[#9E978C]/70 focus:border-[#1B4332] dark:focus:border-[#C8A878] outline-none"
            />
          </div>

          <label htmlFor="genre-select" className="sr-only">
            Filtrar por género
          </label>
          <select
            id="genre-select"
            value={filters.genre}
            onChange={(e) => onFiltersChange({ ...filters, genre: e.target.value })}
            className="px-3 py-2 text-xs font-medium bg-transparent border border-[#E4DDD2] dark:border-[#2F2B26] text-[#1C1917] dark:text-[#F1EDE5] outline-none"
          >
            <option value="all" className="bg-[#FAF8F4] dark:bg-[#1E1C19]">
              Todos los géneros
            </option>
            {genres
              .filter((g) => g !== 'all')
              .map((g) => (
                <option key={g} value={g} className="bg-[#FAF8F4] dark:bg-[#1E1C19]">
                  {g}
                </option>
              ))}
          </select>

          <label htmlFor="status-select" className="sr-only">
            Filtrar por estado de lectura
          </label>
          <select
            id="status-select"
            value={filters.status}
            onChange={(e) =>
              onFiltersChange({
                ...filters,
                status: e.target.value as LibraryFilters['status'],
              })
            }
            className="px-3 py-2 text-xs font-medium bg-transparent border border-[#E4DDD2] dark:border-[#2F2B26] text-[#1C1917] dark:text-[#F1EDE5] outline-none"
          >
            <option value="all" className="bg-[#FAF8F4] dark:bg-[#1E1C19]">
              Todos los estados
            </option>
            <option value="in_progress" className="bg-[#FAF8F4] dark:bg-[#1E1C19]">
              En curso
            </option>
            <option value="finished" className="bg-[#FAF8F4] dark:bg-[#1E1C19]">
              Terminados
            </option>
            <option value="unread" className="bg-[#FAF8F4] dark:bg-[#1E1C19]">
              Sin empezar
            </option>
          </select>

          <label htmlFor="sort-select" className="sr-only">
            Ordenar por
          </label>
          <select
            id="sort-select"
            value={filters.sortBy}
            onChange={(e) =>
              onFiltersChange({
                ...filters,
                sortBy: e.target.value as LibraryFilters['sortBy'],
              })
            }
            className="px-3 py-2 text-xs font-medium bg-transparent border border-[#E4DDD2] dark:border-[#2F2B26] text-[#1C1917] dark:text-[#F1EDE5] outline-none"
          >
            <option value="recent" className="bg-[#FAF8F4] dark:bg-[#1E1C19]">
              Más recientes
            </option>
            <option value="title" className="bg-[#FAF8F4] dark:bg-[#1E1C19]">
              Título (A–Z)
            </option>
            <option value="author" className="bg-[#FAF8F4] dark:bg-[#1E1C19]">
              Autor (A–Z)
            </option>
            <option value="duration" className="bg-[#FAF8F4] dark:bg-[#1E1C19]">
              Mayor duración
            </option>
          </select>
        </div>
      </div>

      {/* Empty State */}
      {filteredBooks.length === 0 ? (
        <div className="py-20 text-center">
          <h2 className="font-display text-3xl text-[#1C1917] dark:text-[#F1EDE5]">
            Sin resultados para esta búsqueda
          </h2>
          <p className="mt-2 text-sm text-[#665F57] dark:text-[#9E978C]">
            Prueba a limpiar los filtros o sube un nuevo PDF o ebook a tu biblioteca.
          </p>
          <div className="mt-6 flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={() =>
                onFiltersChange({
                  query: '',
                  format: 'all',
                  genre: 'all',
                  status: 'all',
                  sortBy: 'recent',
                  profile: filters.profile,
                })
              }
              className="px-4 py-2 text-xs font-medium border border-[#E4DDD2] dark:border-[#2F2B26] text-[#1C1917] dark:text-[#F1EDE5] hover:bg-[#F3EFE8] dark:hover:bg-[#1E1C19]"
            >
              Limpiar filtros
            </button>
            <button
              type="button"
              onClick={onOpenUpload}
              className="px-4 py-2 text-xs font-medium bg-[#1B4332] text-[#FAF8F4] dark:bg-[#C8A878] dark:text-[#141311]"
            >
              Subir libro
            </button>
          </div>
        </div>
      ) : density === 'grid' ? (
        <div className="pt-10 grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-x-6 gap-y-10">
          {filteredBooks.map((book) => {
            const prog = progressMap[book.id];
            const pct = prog?.percent ?? 0;
            return (
              <article key={book.id} className="group flex flex-col">
                <button
                  type="button"
                  onClick={() => onOpenBook(book)}
                  className="text-left focus-visible:outline-offset-4"
                >
                  <BookCover
                    book={book}
                    className="group-hover:-translate-y-1 transition-transform duration-200 ease-out"
                  />
                  {pct > 0 && (
                    <div className="mt-2.5 h-[2px] w-full bg-[#E4DDD2] dark:bg-[#2F2B26]">
                      <div
                        className="h-full bg-[#1B4332] dark:bg-[#C8A878]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  )}
                  <h3 className="mt-3 font-display text-xl font-semibold leading-snug text-[#1C1917] dark:text-[#F1EDE5] group-hover:text-[#1B4332] dark:group-hover:text-[#C8A878] transition-colors">
                    {book.title}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#665F57] dark:text-[#9E978C] truncate">
                    {book.author}
                  </p>
                  <p className="mt-1 text-xs text-[#665F57]/85 dark:text-[#9E978C]/85 tabular-nums">
                    {getFormatLabel(book.format)} · {formatDuration(book.durationMinutes)}
                    {pct > 0 ? ` · ${pct}%` : ''}
                  </p>
                </button>
                {book.isUserUpload && (
                  <button
                    type="button"
                    onClick={() => onDeleteBook(book.id)}
                    className="mt-2 inline-flex items-center gap-1 text-[11px] text-[#665F57] dark:text-[#9E978C] hover:text-red-700 dark:hover:text-red-400 w-fit transition-colors"
                    aria-label={`Eliminar ${book.title}`}
                  >
                    <Trash2 className="h-3 w-3" />
                    Eliminar archivo
                  </button>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto pt-4">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E4DDD2] dark:border-[#2F2B26] text-xs text-[#665F57] dark:text-[#9E978C]">
                <th className="py-3 pr-4 font-medium">Título</th>
                <th className="py-3 px-4 font-medium">Autor</th>
                <th className="py-3 px-4 font-medium hidden sm:table-cell">Narrador</th>
                <th className="py-3 px-4 font-medium hidden md:table-cell">Formato</th>
                <th className="py-3 px-4 font-medium text-right">Duración</th>
                <th className="py-3 pl-4 font-medium text-right">Progreso</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4DDD2]/70 dark:divide-[#2F2B26]/70">
              {filteredBooks.map((book) => {
                const pct = progressMap[book.id]?.percent ?? 0;
                return (
                  <tr
                    key={book.id}
                    className="hover:bg-[#F3EFE8]/60 dark:hover:bg-[#1E1C19]/60 transition-colors"
                  >
                    <td className="py-3.5 pr-4">
                      <button
                        type="button"
                        onClick={() => onOpenBook(book)}
                        className="font-display text-lg font-semibold text-[#1C1917] dark:text-[#F1EDE5] hover:text-[#1B4332] dark:hover:text-[#C8A878] text-left"
                      >
                        {book.title}
                      </button>
                    </td>
                    <td className="py-3.5 px-4 text-sm text-[#665F57] dark:text-[#9E978C]">
                      {book.author}
                    </td>
                    <td className="py-3.5 px-4 text-sm text-[#665F57] dark:text-[#9E978C] hidden sm:table-cell">
                      {book.narrator}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#665F57] dark:text-[#9E978C] hidden md:table-cell">
                      {getFormatLabel(book.format)}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#665F57] dark:text-[#9E978C] text-right tabular-nums whitespace-nowrap">
                      {formatDuration(book.durationMinutes)}
                    </td>
                    <td className="py-3.5 pl-4 text-xs text-right tabular-nums whitespace-nowrap">
                      <div className="inline-flex items-center gap-3">
                        <span className="text-[#1C1917] dark:text-[#F1EDE5]">
                          {pct === 100 ? 'Terminado' : pct > 0 ? `${pct}%` : 'Sin empezar'}
                        </span>
                        {book.isUserUpload && (
                          <button
                            type="button"
                            onClick={() => onDeleteBook(book.id)}
                            aria-label={`Eliminar ${book.title}`}
                            className="text-[#665F57] hover:text-red-700 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
