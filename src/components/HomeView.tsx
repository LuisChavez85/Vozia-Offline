import { ArrowRight, Headphones, X } from 'lucide-react';
import { HERO_IMAGE } from '../data/seedBooks';
import type { BookItem, ProfileMode, ReadingProgress } from '../types';
import {
  formatDuration,
  getFormatLabel,
  getRemainingMinutes,
} from '../utils/library';
import { BookCover } from './BookCover';

interface HomeViewProps {
  books: BookItem[];
  continueBooks: BookItem[];
  progressMap: Record<string, ReadingProgress>;
  seriesCount: number;
  profile: ProfileMode;
  onOpenBook: (book: BookItem) => void;
  onArchiveContinue: (bookId: string) => void;
  onBrowseLibrary: () => void;
  onOpenUpload: () => void;
}

export function HomeView({
  books,
  continueBooks,
  progressMap,
  seriesCount,
  profile,
  onOpenBook,
  onArchiveContinue,
  onBrowseLibrary,
  onOpenUpload,
}: HomeViewProps) {
  const visibleBooks = books.filter((b) =>
    profile === 'kids' ? b.audience === 'kids' : true
  );
  const finishedCount = visibleBooks.filter(
    (b) => progressMap[b.id]?.finished || (progressMap[b.id]?.percent ?? 0) >= 100
  ).length;
  const totalMinutesListened = visibleBooks.reduce((sum, b) => {
    const pct = progressMap[b.id]?.percent ?? 0;
    return sum + Math.round((b.durationMinutes * pct) / 100);
  }, 0);

  const featuredContinue = continueBooks[0];

  return (
    <div className="mx-auto max-w-[1280px] px-5 sm:px-8 pb-24">
      {/* Editorial Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch pt-8 sm:pt-12 pb-12 border-b border-[#E4DDD2] dark:border-[#2F2B26]">
        <div className="lg:col-span-5 flex flex-col justify-between py-2">
          <div>
            <p className="text-xs tracking-[0.14em] uppercase text-[#665F57] dark:text-[#9E978C] mb-5">
              {profile === 'kids' ? 'Edición infantil · Lectura acompañada' : 'Audiolibros · PDF · Ebooks'}
            </p>
            <h1 className="font-display text-[clamp(2.6rem,4.4vw,4rem)] font-medium leading-[1.06] tracking-tight text-[#1C1917] dark:text-[#F1EDE5] text-balance">
              Tu biblioteca, leída en voz alta y sin prisa.
            </h1>
            <p className="mt-6 font-book text-base sm:text-[17px] leading-[1.75] text-[#665F57] dark:text-[#9E978C] max-w-[46ch]">
              Reúne tus audiolibros, sube cualquier PDF o ebook y sigue cada párrafo en la página mientras una voz masculina o femenina natural lo narra en tiempo real.
            </p>
          </div>

          <div className="mt-10 flex flex-wrap items-center gap-6">
            <button
              type="button"
              onClick={() =>
                featuredContinue ? onOpenBook(featuredContinue) : onBrowseLibrary()
              }
              className="inline-flex items-center gap-2.5 px-6 py-3 text-sm font-medium bg-[#1B4332] text-[#FAF8F4] dark:bg-[#C8A878] dark:text-[#141311] hover:bg-[#143326] dark:hover:bg-[#d6b889] transition-colors duration-150 whitespace-nowrap shrink-0"
            >
              <Headphones className="h-4 w-4" />
              {featuredContinue ? 'Continuar leyendo' : 'Explorar biblioteca'}
            </button>
            <button
              type="button"
              onClick={onOpenUpload}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1C1917] dark:text-[#F1EDE5] border-b border-[#1C1917]/30 dark:border-[#F1EDE5]/30 hover:border-[#1B4332] dark:hover:border-[#C8A878] pb-0.5 transition-colors whitespace-nowrap shrink-0"
            >
              Subir PDF o EPUB
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="lg:col-span-7 relative min-h-[280px] sm:min-h-[380px] lg:min-h-[440px] overflow-hidden bg-[#E9E2D7] dark:bg-[#1E1C19]">
          <img
            src={HERO_IMAGE}
            alt="Sala de lectura minimalista con estanterías de madera oscura, sillón de piel y lámpara de latón"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-center lg:h-full"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/45 via-black/10 to-transparent"
          />
          {featuredContinue && (
            <button
              type="button"
              onClick={() => onOpenBook(featuredContinue)}
              className="absolute bottom-5 left-5 right-5 sm:right-auto sm:max-w-sm text-left bg-[#FAF8F4]/95 dark:bg-[#141311]/95 backdrop-blur-sm px-5 py-3.5 border border-[#E4DDD2] dark:border-[#2F2B26] hover:bg-[#FAF8F4] dark:hover:bg-[#1E1C19] transition-colors"
            >
              <p className="text-[11px] tracking-[0.12em] uppercase text-[#665F57] dark:text-[#9E978C]">
                En curso · {progressMap[featuredContinue.id]?.percent ?? 0}%
              </p>
              <p className="mt-0.5 font-display text-xl font-semibold text-[#1C1917] dark:text-[#F1EDE5] truncate">
                {featuredContinue.title}
              </p>
              <p className="text-xs text-[#665F57] dark:text-[#9E978C] truncate">
                {featuredContinue.author} · {featuredContinue.chapters[progressMap[featuredContinue.id]?.chapterIndex ?? 0]?.title}
              </p>
            </button>
          )}
        </div>
      </section>

      {/* Quiet 4-Column Summary Row */}
      <section
        aria-label="Resumen de la biblioteca"
        className="grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[#E4DDD2] dark:divide-[#2F2B26] border-b border-[#E4DDD2] dark:border-[#2F2B26]"
      >
        {[
          { label: 'Obras en catálogo', value: String(visibleBooks.length) },
          { label: 'Lecturas en curso', value: String(continueBooks.length) },
          { label: 'Series activas', value: String(seriesCount) },
          { label: 'Tiempo recorrido', value: formatDuration(totalMinutesListened) },
        ].map((stat) => (
          <div key={stat.label} className="py-6 md:px-6 first:md:pl-0 last:md:pr-0">
            <p className="text-xs text-[#665F57] dark:text-[#9E978C]">{stat.label}</p>
            <p className="mt-1.5 font-display text-3xl font-medium tabular-nums text-[#1C1917] dark:text-[#F1EDE5]">
              {stat.value}
            </p>
          </div>
        ))}
      </section>

      {/* Continue Listening Section */}
      {continueBooks.length > 0 && (
        <section className="pt-14 pb-12 border-b border-[#E4DDD2] dark:border-[#2F2B26]">
          <div className="flex items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="font-display text-3xl sm:text-4xl font-medium tracking-tight text-[#1C1917] dark:text-[#F1EDE5]">
                Continuar leyendo
              </h2>
              <p className="mt-1 text-sm text-[#665F57] dark:text-[#9E978C]">
                Retoma exactamente en el último párrafo escuchado o archiva lo que dejaste en pausa.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {continueBooks.map((book) => {
              const prog = progressMap[book.id];
              const pct = prog?.percent ?? 0;
              const remaining = getRemainingMinutes(book.durationMinutes, pct);
              const chTitle = book.chapters[prog?.chapterIndex ?? 0]?.title ?? '';

              return (
                <article
                  key={book.id}
                  className="group flex gap-5 sm:gap-6 items-start pb-6 border-b border-[#E4DDD2]/70 dark:border-[#2F2B26]/70"
                >
                  <button
                    type="button"
                    onClick={() => onOpenBook(book)}
                    className="w-24 sm:w-28 shrink-0 focus-visible:outline-offset-2"
                    aria-label={`Abrir ${book.title}`}
                  >
                    <BookCover
                      book={book}
                      className="group-hover:scale-[1.02] transition-transform duration-200"
                    />
                  </button>
                  <div className="min-w-0 flex-1 flex flex-col justify-between self-stretch py-0.5">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs text-[#665F57] dark:text-[#9E978C]">
                          {getFormatLabel(book.format)} · {formatDuration(remaining)} restantes
                        </p>
                        <button
                          type="button"
                          onClick={() => onArchiveContinue(book.id)}
                          className="text-[#665F57] dark:text-[#9E978C] hover:text-[#1C1917] dark:hover:text-[#F1EDE5] p-1 -mr-1 -mt-1 transition-colors"
                          aria-label={`Ocultar ${book.title} de Continuar leyendo`}
                          title="Ocultar de Continuar leyendo"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenBook(book)}
                        className="mt-1 text-left"
                      >
                        <h3 className="font-display text-2xl font-semibold leading-tight text-[#1C1917] dark:text-[#F1EDE5] group-hover:text-[#1B4332] dark:group-hover:text-[#C8A878] transition-colors">
                          {book.title}
                        </h3>
                      </button>
                      <p className="mt-0.5 text-sm text-[#665F57] dark:text-[#9E978C]">
                        {book.author} · Narrado por {book.narrator}
                      </p>
                      <p className="mt-2 font-book italic text-xs text-[#665F57] dark:text-[#9E978C] truncate">
                        {chTitle}
                      </p>
                    </div>

                    <div className="mt-4">
                      <div className="h-[2px] w-full bg-[#E4DDD2] dark:bg-[#2F2B26] overflow-hidden">
                        <div
                          className="h-full bg-[#1B4332] dark:bg-[#C8A878] transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="mt-2 flex items-center justify-between text-xs text-[#665F57] dark:text-[#9E978C] tabular-nums">
                        <span>{pct}% completado</span>
                        <button
                          type="button"
                          onClick={() => onOpenBook(book)}
                          className="font-medium text-[#1B4332] dark:text-[#C8A878] hover:underline"
                        >
                          Abrir estudio
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Curated Collection Grid */}
      <section className="pt-14">
        <div className="flex items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="font-display text-3xl sm:text-4xl font-medium tracking-tight text-[#1C1917] dark:text-[#F1EDE5]">
              Selección editorial
            </h2>
            <p className="mt-1 text-sm text-[#665F57] dark:text-[#9E978C]">
              {finishedCount > 0
                ? `${finishedCount} obra${finishedCount === 1 ? '' : 's'} terminada${finishedCount === 1 ? '' : 's'} en tu colección.`
                : 'Audiolibros y textos listos para leer y escuchar al mismo tiempo.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onBrowseLibrary}
            className="text-sm font-medium text-[#1B4332] dark:text-[#C8A878] hover:underline whitespace-nowrap shrink-0"
          >
            Ver todo el catálogo
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-6 gap-y-10">
          {visibleBooks.slice(0, 6).map((book) => {
            const pct = progressMap[book.id]?.percent ?? 0;
            return (
              <article key={book.id} className="group flex flex-col">
                <button
                  type="button"
                  onClick={() => onOpenBook(book)}
                  className="text-left flex flex-col focus-visible:outline-offset-4"
                >
                  <BookCover
                    book={book}
                    className="group-hover:-translate-y-1 transition-transform duration-200 ease-out"
                  />
                  {pct > 0 && (
                    <div className="mt-2.5 h-[2px] w-full bg-[#E4DDD2] dark:bg-[#2F2B26] overflow-hidden">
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
                  </p>
                </button>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
