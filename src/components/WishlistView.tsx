import { Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { BookFormat, WishlistEntry } from '../types';
import { getFormatLabel } from '../utils/library';

interface WishlistViewProps {
  items: WishlistEntry[];
  onAdd: (entry: Omit<WishlistEntry, 'id' | 'addedAt'>) => void;
  onRemove: (id: string) => void;
}

export function WishlistView({ items, onAdd, onRemove }: WishlistViewProps) {
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [format, setFormat] = useState<BookFormat>('audiobook');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !author.trim()) {
      setError('Indica al menos el título y el autor de la obra.');
      return;
    }
    setError('');
    onAdd({
      title: title.trim(),
      author: author.trim(),
      format,
      note: note.trim(),
    });
    setTitle('');
    setAuthor('');
    setNote('');
  };

  return (
    <div className="mx-auto max-w-[1040px] px-5 sm:px-8 pt-10 pb-28">
      <div className="pb-8 border-b border-[#E4DDD2] dark:border-[#2F2B26]">
        <h1 className="font-display text-4xl sm:text-5xl font-medium tracking-tight text-[#1C1917] dark:text-[#F1EDE5]">
          Lista de deseos
        </h1>
        <p className="mt-1.5 text-sm text-[#665F57] dark:text-[#9E978C]">
          Anota próximas lecturas, solicitudes familiares o ediciones pendientes de subir.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="py-8 border-b border-[#E4DDD2] dark:border-[#2F2B26] grid grid-cols-1 md:grid-cols-12 gap-4 items-end"
      >
        <div className="md:col-span-4">
          <label
            htmlFor="wish-title"
            className="block text-xs font-medium text-[#665F57] dark:text-[#9E978C] mb-1.5"
          >
            Título
          </label>
          <input
            id="wish-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ej. Pedro Páramo"
            className="w-full px-3 py-2 text-sm bg-transparent border border-[#E4DDD2] dark:border-[#2F2B26] text-[#1C1917] dark:text-[#F1EDE5] focus:border-[#1B4332] dark:focus:border-[#C8A878] outline-none"
          />
        </div>

        <div className="md:col-span-3">
          <label
            htmlFor="wish-author"
            className="block text-xs font-medium text-[#665F57] dark:text-[#9E978C] mb-1.5"
          >
            Autor
          </label>
          <input
            id="wish-author"
            type="text"
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            placeholder="Ej. Juan Rulfo"
            className="w-full px-3 py-2 text-sm bg-transparent border border-[#E4DDD2] dark:border-[#2F2B26] text-[#1C1917] dark:text-[#F1EDE5] focus:border-[#1B4332] dark:focus:border-[#C8A878] outline-none"
          />
        </div>

        <div className="md:col-span-2">
          <label
            htmlFor="wish-format"
            className="block text-xs font-medium text-[#665F57] dark:text-[#9E978C] mb-1.5"
          >
            Formato
          </label>
          <select
            id="wish-format"
            value={format}
            onChange={(e) => setFormat(e.target.value as BookFormat)}
            className="w-full px-3 py-2 text-sm bg-transparent border border-[#E4DDD2] dark:border-[#2F2B26] text-[#1C1917] dark:text-[#F1EDE5] outline-none"
          >
            <option value="audiobook" className="bg-[#FAF8F4] dark:bg-[#1E1C19]">
              Audiolibro
            </option>
            <option value="pdf" className="bg-[#FAF8F4] dark:bg-[#1E1C19]">
              PDF
            </option>
            <option value="epub" className="bg-[#FAF8F4] dark:bg-[#1E1C19]">
              EPUB
            </option>
            <option value="doc" className="bg-[#FAF8F4] dark:bg-[#1E1C19]">
              Word
            </option>
            <option value="txt" className="bg-[#FAF8F4] dark:bg-[#1E1C19]">
              Texto
            </option>
          </select>
        </div>

        <div className="md:col-span-3">
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium bg-[#1B4332] text-[#FAF8F4] dark:bg-[#C8A878] dark:text-[#141311] hover:bg-[#143326] dark:hover:bg-[#d6b889] transition-colors"
          >
            <Plus className="h-4 w-4" />
            Añadir solicitud
          </button>
        </div>

        <div className="md:col-span-12">
          <label
            htmlFor="wish-note"
            className="block text-xs font-medium text-[#665F57] dark:text-[#9E978C] mb-1.5"
          >
            Nota opcional (voz preferida, edición o idioma)
          </label>
          <input
            id="wish-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ej. Preferiblemente voz masculina serena o edición anotada."
            className="w-full px-3 py-2 text-sm bg-transparent border border-[#E4DDD2] dark:border-[#2F2B26] text-[#1C1917] dark:text-[#F1EDE5] focus:border-[#1B4332] dark:focus:border-[#C8A878] outline-none"
          />
        </div>

        {error && (
          <p className="md:col-span-12 text-xs text-red-700 dark:text-red-400" role="alert">
            {error}
          </p>
        )}
      </form>

      {items.length === 0 ? (
        <p className="py-16 text-center text-sm text-[#665F57] dark:text-[#9E978C]">
          Tu lista de deseos está vacía.
        </p>
      ) : (
        <ul className="divide-y divide-[#E4DDD2] dark:divide-[#2F2B26]">
          {items.map((entry) => (
            <li
              key={entry.id}
              className="py-5 flex items-start justify-between gap-4"
            >
              <div className="min-w-0">
                <h2 className="font-display text-2xl font-semibold text-[#1C1917] dark:text-[#F1EDE5]">
                  {entry.title}
                </h2>
                <p className="mt-0.5 text-sm text-[#665F57] dark:text-[#9E978C]">
                  {entry.author} · {getFormatLabel(entry.format)}
                </p>
                {entry.note && (
                  <p className="mt-1.5 font-book italic text-sm text-[#665F57] dark:text-[#9E978C]">
                    {entry.note}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => onRemove(entry.id)}
                className="p-2 text-[#665F57] dark:text-[#9E978C] hover:text-red-700 dark:hover:text-red-400 transition-colors shrink-0"
                aria-label={`Eliminar ${entry.title} de la lista`}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
