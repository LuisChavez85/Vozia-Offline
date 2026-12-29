import { FileText, Loader2, Upload, X } from 'lucide-react';
import { useRef, useState, type DragEvent, type FormEvent } from 'react';
import {
  VOICE_OPTIONS,
  type AudienceRating,
  type BookItem,
  type VoiceId,
} from '../types';
import {
  detectDocumentKind,
  parseDocumentFile,
  type ParsedDocument,
} from '../utils/documentParser';
import { readJsonResponse } from '../utils/http';
import { formatDuration, getFormatLabel } from '../utils/library';
import { useModalA11y } from '../utils/useModalA11y';
import { VoicePicker } from './VoicePicker';

interface UploadModalProps {
  open: boolean;
  onClose: () => void;
  onSaveBook: (book: BookItem, originalBlob?: Blob) => Promise<void>;
}

const COVER_SWATCHES = ['#1B4332', '#2C3E50', '#4A3728', '#3F2E3E', '#2F3E46'];

export function UploadModal({ open, onClose, onSaveBook }: UploadModalProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [parsed, setParsed] = useState<ParsedDocument | null>(null);

  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [genre, setGenre] = useState('Biblioteca personal');
  const [seriesName, setSeriesName] = useState('');
  const [audience, setAudience] = useState<AudienceRating>('adult');
  const [voiceId, setVoiceId] = useState<VoiceId>('Kore');
  const [accent, setAccent] = useState(COVER_SWATCHES[0]);

  const resetAll = () => {
    setSelectedFile(null);
    setParsed(null);
    setTitle('');
    setAuthor('');
    setGenre('Biblioteca personal');
    setSeriesName('');
    setAudience('adult');
    setVoiceId('Kore');
    setError('');
    setParsing(false);
    setSaving(false);
  };

  const handleClose = () => {
    resetAll();
    onClose();
  };

  useModalA11y(open, dialogRef, handleClose);

  if (!open) return null;

  const processFile = async (file: File) => {
    setError('');
    const kind = detectDocumentKind(file);
    if (!kind) {
      setError('Formato no admitido. Selecciona un archivo PDF, EPUB sin DRM, Word (.doc/.docx), TXT o MD.');
      return;
    }
    if (file.size > 40 * 1024 * 1024) {
      setError('El archivo supera el límite máximo de 40 MB.');
      return;
    }

    setSelectedFile(file);
    setParsing(true);
    try {
      let parsedData: ParsedDocument;
      try {
        // Parse directly in the browser (instant, works offline and avoids proxy size/HTML errors)
        parsedData = await parseDocumentFile(file);
      } catch (localErr) {
        const localMsg = localErr instanceof Error ? localErr.message : '';
        const shouldUseServer =
          localMsg === 'SERVER_DOC_REQUIRED' ||
          (kind === 'pdf' && !/DRM|escaneado|vacío|inválido/i.test(localMsg));
        if (!shouldUseServer) {
          throw localErr;
        }
        const formData = new FormData();
        formData.append('file', file);
        const res = await fetch('/api/parse-document', {
          method: 'POST',
          body: formData,
        });
        const data = await readJsonResponse<ParsedDocument & { error?: string }>(
          res,
          kind === 'doc'
            ? 'No se pudo procesar este archivo Word (.doc). Intenta guardarlo como .docx o PDF.'
            : 'No se pudo procesar este PDF. Verifica que contenga texto legible y no esté protegido.'
        );
        if (!res.ok) {
          throw new Error(data.error || 'No se pudo procesar el documento.');
        }
        parsedData = data;
      }

      setParsed(parsedData);
      setTitle(parsedData.title);
      setAuthor(parsedData.author);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Error inesperado leyendo el archivo.'
      );
      setSelectedFile(null);
    } finally {
      setParsing(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processFile(file);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!parsed || !selectedFile) return;
    if (!title.trim()) {
      setError('Introduce un título para guardar la obra.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const chosenVoice = VOICE_OPTIONS.find((v) => v.id === voiceId);
      const newBook: BookItem = {
        id: `upload-${Date.now()}`,
        title: title.trim(),
        author: author.trim() || 'Autor desconocido',
        narrator: chosenVoice?.name ?? 'Clara',
        format: parsed.format,
        language: 'es',
        genre: genre.trim() || 'Biblioteca personal',
        year: new Date().getFullYear(),
        durationMinutes: parsed.durationMinutes,
        pageCount: parsed.pageCount,
        synopsis: `Documento subido manualmente (${parsed.fileName}). Contiene ${parsed.chapters.length} ${
          parsed.format === 'pdf' ? 'páginas' : 'secciones'
        } y aproximadamente ${parsed.wordCount.toLocaleString('es-ES')} palabras listas para lectura y narración sincronizada.`,
        coverAccent: accent,
        seriesName: seriesName.trim() || undefined,
        audience,
        defaultVoice: voiceId,
        tags: ['subido', parsed.format],
        isUserUpload: true,
        hasOriginalPdf: parsed.format === 'pdf',
        fileName: parsed.fileName,
        addedAt: new Date().toISOString(),
        chapters: parsed.chapters,
      };
      await onSaveBook(newBook, parsed.format === 'pdf' ? selectedFile : undefined);
      resetAll();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo guardar el libro en la biblioteca local.'
      );
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-[#FAF8F4] dark:bg-[#1A1815] border border-[#E4DDD2] dark:border-[#2F2B26] p-6 sm:p-8 shadow-2xl outline-none"
      >
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-[#E4DDD2] dark:border-[#2F2B26]">
          <div>
            <h2
              id="upload-modal-title"
              className="font-display text-3xl font-medium text-[#1C1917] dark:text-[#F1EDE5]"
            >
              Subir libro o documento
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#665F57] dark:text-[#9E978C]">
              Admite PDF, EPUB sin DRM, Word (.doc y .docx), TXT y MD (máx. 40 MB). Se prepara para lectura y narración sincronizada.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Cerrar ventana"
            className="p-1.5 text-[#665F57] dark:text-[#9E978C] hover:text-[#1C1917] dark:hover:text-[#F1EDE5]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!parsed ? (
          <div className="pt-6">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              className={`border border-dashed px-6 py-12 text-center transition-colors ${
                dragging
                  ? 'border-[#1B4332] dark:border-[#C8A878] bg-[#1B4332]/5 dark:bg-[#C8A878]/8'
                  : 'border-[#CFC6B8] dark:border-[#3A352E] bg-[#F3EFE8]/60 dark:bg-[#141311]/50'
              }`}
            >
              {parsing ? (
                <div className="flex flex-col items-center gap-3">
                  <Loader2 className="h-6 w-6 animate-spin text-[#1B4332] dark:text-[#C8A878]" />
                  <p className="text-sm font-medium text-[#1C1917] dark:text-[#F1EDE5]">
                    Analizando capítulos y texto de {selectedFile?.name}...
                  </p>
                </div>
              ) : (
                <>
                  <Upload className="h-6 w-6 mx-auto text-[#665F57] dark:text-[#9E978C]" />
                  <p className="mt-3 font-book text-base text-[#1C1917] dark:text-[#F1EDE5]">
                    Arrastra tu PDF, EPUB o archivo Word aquí
                  </p>
                  <p className="mt-1 text-xs text-[#665F57] dark:text-[#9E978C]">
                    Compatible con documentos .doc y .docx. Los PDF conservan además su vista original paralela.
                  </p>
                  <input
                    ref={inputRef}
                    type="file"
                    accept=".pdf,.epub,.doc,.docx,.txt,.md,application/pdf,application/epub+zip,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) void processFile(file);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    className="mt-5 px-5 py-2.5 text-sm font-medium bg-[#1B4332] text-[#FAF8F4] dark:bg-[#C8A878] dark:text-[#141311] hover:bg-[#143326] dark:hover:bg-[#d6b889] transition-colors"
                  >
                    Seleccionar archivo
                  </button>
                </>
              )}
            </div>

            {error && (
              <p className="mt-4 text-xs text-red-700 dark:text-red-400" role="alert">
                {error}
              </p>
            )}
          </div>
        ) : (
          <form onSubmit={handleSave} className="pt-6 space-y-5">
            <div className="flex items-start gap-3 p-3.5 bg-[#F3EFE8] dark:bg-[#141311] border border-[#E4DDD2] dark:border-[#2F2B26]">
              <FileText className="h-4 w-4 text-[#1B4332] dark:text-[#C8A878] mt-0.5 shrink-0" />
              <div className="text-xs text-[#665F57] dark:text-[#9E978C] min-w-0">
                <p className="font-medium text-[#1C1917] dark:text-[#F1EDE5] truncate">
                  {parsed.fileName}
                </p>
                <p className="mt-0.5 tabular-nums">
                  {getFormatLabel(parsed.format)} · {parsed.chapters.length}{' '}
                  {parsed.format === 'pdf'
                    ? parsed.chapters.length === 1
                      ? 'página'
                      : 'páginas'
                    : parsed.chapters.length === 1
                      ? 'sección'
                      : 'secciones'}{' '}
                  · {parsed.wordCount.toLocaleString('es-ES')} palabras · ~
                  {formatDuration(parsed.durationMinutes)} de escucha
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label
                  htmlFor="up-title"
                  className="block text-xs font-medium text-[#665F57] dark:text-[#9E978C] mb-1.5"
                >
                  Título de la obra
                </label>
                <input
                  id="up-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-transparent border border-[#E4DDD2] dark:border-[#2F2B26] text-[#1C1917] dark:text-[#F1EDE5] focus:border-[#1B4332] dark:focus:border-[#C8A878] outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="up-author"
                  className="block text-xs font-medium text-[#665F57] dark:text-[#9E978C] mb-1.5"
                >
                  Autor
                </label>
                <input
                  id="up-author"
                  type="text"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-transparent border border-[#E4DDD2] dark:border-[#2F2B26] text-[#1C1917] dark:text-[#F1EDE5] outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="up-genre"
                  className="block text-xs font-medium text-[#665F57] dark:text-[#9E978C] mb-1.5"
                >
                  Género
                </label>
                <input
                  id="up-genre"
                  type="text"
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-transparent border border-[#E4DDD2] dark:border-[#2F2B26] text-[#1C1917] dark:text-[#F1EDE5] outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="up-audience"
                  className="block text-xs font-medium text-[#665F57] dark:text-[#9E978C] mb-1.5"
                >
                  Perfil
                </label>
                <select
                  id="up-audience"
                  value={audience}
                  onChange={(e) => setAudience(e.target.value as AudienceRating)}
                  className="w-full px-3 py-2 text-sm bg-transparent border border-[#E4DDD2] dark:border-[#2F2B26] text-[#1C1917] dark:text-[#F1EDE5] outline-none"
                >
                  <option value="adult" className="bg-[#FAF8F4] dark:bg-[#1E1C19]">
                    Adulto
                  </option>
                  <option value="kids" className="bg-[#FAF8F4] dark:bg-[#1E1C19]">
                    Infantil / Familiar
                  </option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="up-series"
                  className="block text-xs font-medium text-[#665F57] dark:text-[#9E978C] mb-1.5"
                >
                  Serie (opcional)
                </label>
                <input
                  id="up-series"
                  type="text"
                  value={seriesName}
                  onChange={(e) => setSeriesName(e.target.value)}
                  placeholder="Ej. Lecturas de arquitectura"
                  className="w-full px-3 py-2 text-sm bg-transparent border border-[#E4DDD2] dark:border-[#2F2B26] text-[#1C1917] dark:text-[#F1EDE5] outline-none"
                />
              </div>

              <div className="sm:col-span-2 pt-2 border-t border-[#E4DDD2] dark:border-[#2F2B26]">
                <p className="text-xs font-medium text-[#1C1917] dark:text-[#F1EDE5] mb-2">
                  Voz inicial de narración (puedes escuchar muestras antes de elegir)
                </p>
                <VoicePicker
                  selectedVoice={voiceId}
                  onSelect={setVoiceId}
                  compact
                />
              </div>

              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-medium text-[#665F57] dark:text-[#9E978C]">
                  Color de encuadernación
                </span>
                <div className="flex items-center gap-2">
                  {COVER_SWATCHES.map((swatch) => (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() => setAccent(swatch)}
                      aria-label={`Elegir color ${swatch}`}
                      className={`h-6 w-6 rounded-full transition-transform ${
                        accent === swatch ? 'ring-2 ring-offset-2 ring-[#1B4332] dark:ring-[#C8A878] dark:ring-offset-[#1A1815] scale-110' : ''
                      }`}
                      style={{ backgroundColor: swatch }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {error && (
              <p className="text-xs text-red-700 dark:text-red-400" role="alert">
                {error}
              </p>
            )}

            <div className="pt-3 flex items-center justify-end gap-3 border-t border-[#E4DDD2] dark:border-[#2F2B26]">
              <button
                type="button"
                onClick={resetAll}
                className="px-4 py-2 text-xs font-medium text-[#665F57] dark:text-[#9E978C] hover:text-[#1C1917] dark:hover:text-[#F1EDE5]"
              >
                Elegir otro archivo
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#1B4332] text-[#FAF8F4] dark:bg-[#C8A878] dark:text-[#141311] hover:bg-[#143326] dark:hover:bg-[#d6b889] disabled:opacity-60 transition-colors"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Guardar y abrir lectura
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
