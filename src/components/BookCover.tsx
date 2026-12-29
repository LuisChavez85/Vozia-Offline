import { useState } from 'react';
import type { BookItem } from '../types';
import { getFormatLabel } from '../utils/library';

interface BookCoverProps {
  book: BookItem;
  className?: string;
  showTitleOnFallback?: boolean;
}

export function BookCover({
  book,
  className = '',
  showTitleOnFallback = true,
}: BookCoverProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(book.coverUrl && !imgFailed);

  if (showImage) {
    return (
      <div
        className={`relative aspect-[3/4] overflow-hidden bg-[#ECE6DC] dark:bg-[#23201C] cover-spine-shadow ${className}`}
      >
        <img
          src={book.coverUrl}
          alt={`Portada de ${book.title}`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`h-full w-full object-cover transition-transform duration-500 ease-out ${
            book.coverCropClass ?? 'scale-100'
          }`}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/15 via-transparent to-transparent w-4"
        />
      </div>
    );
  }

  const accent = book.coverAccent || '#1B4332';

  if (!showTitleOnFallback) {
    return (
      <div
        className={`relative aspect-[3/4] overflow-hidden cover-spine-shadow flex items-center justify-center text-[#F5F1E8] ${className}`}
        style={{ backgroundColor: accent }}
        aria-hidden="true"
      >
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/10 via-transparent to-black/30" />
        <div className="pointer-events-none absolute inset-1 border border-[#F5F1E8]/30" />
        <span className="relative z-10 font-display text-lg font-semibold leading-none">
          {book.title.trim().charAt(0).toUpperCase() || 'F'}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`relative aspect-[3/4] overflow-hidden cover-spine-shadow flex flex-col justify-between p-5 text-[#F5F1E8] ${className}`}
      style={{ backgroundColor: accent }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/10 via-transparent to-black/30"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-3 border border-[#F5F1E8]/25"
      />
      <div className="relative z-10 text-[11px] tracking-[0.18em] uppercase text-[#F5F1E8]/75 font-sans">
        {getFormatLabel(book.format)}
      </div>
      <div className="relative z-10 my-auto py-2">
        <h4 className="font-display text-xl sm:text-2xl font-semibold leading-tight tracking-tight text-balance">
          {book.title}
        </h4>
      </div>
      <div className="relative z-10 pt-2 border-t border-[#F5F1E8]/20">
        <p className="font-book italic text-xs sm:text-sm text-[#F5F1E8]/85 truncate">
          {book.author}
        </p>
      </div>
    </div>
  );
}
