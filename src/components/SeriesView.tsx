import type { BookItem, ReadingProgress, SeriesGroup } from '../types';
import { formatDuration, getFormatLabel } from '../utils/library';
import { BookCover } from './BookCover';

interface SeriesViewProps {
  seriesGroups: SeriesGroup[];
  progressMap: Record<string, ReadingProgress>;
  onOpenBook: (book: BookItem) => void;
}

export function SeriesView({ seriesGroups, progressMap, onOpenBook }: SeriesViewProps) {
  return (
    <div className="mx-auto max-w-[1280px] px-5 sm:px-8 pt-10 pb-28">
      <div className="pb-8 border-b border-[#E4DDD2] dark:border-[#2F2B26]">
        <h1 className="font-display text-4xl sm:text-5xl font-medium tracking-tight text-[#1C1917] dark:text-[#F1EDE5]">
          Series y colecciones
        </h1>
        <p className="mt-1.5 text-sm text-[#665F57] dark:text-[#9E978C]">
          Volúmenes ordenados cronológicamente con el avance global de cada ciclo.
        </p>
      </div>

      {seriesGroups.length === 0 ? (
        <div className="py-20 text-center">
          <h2 className="font-display text-3xl text-[#1C1917] dark:text-[#F1EDE5]">
            Aún no hay series en este perfil
          </h2>
          <p className="mt-2 text-sm text-[#665F57] dark:text-[#9E978C]">
            Al subir un PDF o EPUB puedes asignarle una serie y número de volumen.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#E4DDD2] dark:divide-[#2F2B26]">
          {seriesGroups.map((group) => (
            <section key={group.name} className="py-12">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
                <div>
                  <p className="text-xs tracking-[0.12em] uppercase text-[#665F57] dark:text-[#9E978C] tabular-nums">
                    {group.completedCount} de {group.totalBooks} completados ·{' '}
                    {group.totalBooks < group.totalPlanned
                      ? `${group.totalPlanned} previstos en total`
                      : 'Serie reunida'}
                  </p>
                  <h2 className="mt-1 font-display text-3xl sm:text-4xl font-medium text-[#1C1917] dark:text-[#F1EDE5]">
                    {group.name}
                  </h2>
                </div>

                <div className="w-full sm:w-56">
                  <div className="flex items-center justify-between text-xs text-[#665F57] dark:text-[#9E978C] mb-1.5 tabular-nums">
                    <span>Progreso del ciclo</span>
                    <span>{group.progressPercent}%</span>
                  </div>
                  <div className="h-[2px] w-full bg-[#E4DDD2] dark:bg-[#2F2B26]">
                    <div
                      className="h-full bg-[#1B4332] dark:bg-[#C8A878] transition-all duration-300"
                      style={{ width: `${group.progressPercent}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-7">
                {group.books.map((book) => {
                  const pct = progressMap[book.id]?.percent ?? 0;
                  return (
                    <article key={book.id} className="group">
                      <button
                        type="button"
                        onClick={() => onOpenBook(book)}
                        className="w-full text-left flex flex-col focus-visible:outline-offset-4"
                      >
                        <BookCover
                          book={book}
                          className="group-hover:-translate-y-1 transition-transform duration-200"
                        />
                        {pct > 0 && (
                          <div className="mt-2.5 h-[2px] w-full bg-[#E4DDD2] dark:bg-[#2F2B26]">
                            <div
                              className="h-full bg-[#1B4332] dark:bg-[#C8A878]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        )}
                        <p className="mt-3 text-xs text-[#665F57] dark:text-[#9E978C] tabular-nums">
                          Volumen {book.seriesIndex ?? '—'} · {getFormatLabel(book.format)}
                        </p>
                        <h3 className="mt-0.5 font-display text-xl font-semibold leading-snug text-[#1C1917] dark:text-[#F1EDE5] group-hover:text-[#1B4332] dark:group-hover:text-[#C8A878] transition-colors">
                          {book.title}
                        </h3>
                        <p className="mt-0.5 text-xs text-[#665F57] dark:text-[#9E978C] tabular-nums">
                          {formatDuration(book.durationMinutes)}
                          {pct === 100 ? ' · Terminado' : pct > 0 ? ` · ${pct}%` : ''}
                        </p>
                      </button>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
