import express from 'express';
import dotenv from 'dotenv';
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import JSZip from 'jszip';
import { extractText, getMeta } from 'unpdf';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  ALLOWED_PIPER_VOICE_IDS,
  getPiperVoicesStatus,
  resolveGeminiVoice,
  synthesizeWithPiper,
} from './server/piperTts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.use(express.json({ limit: '2mb' }));

// Module-scope Gemini clients (per SDK guidelines)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// Dedicated v1beta client required for gemini-3.8-flash-lite-tts
// Fail fast (no 32s exponential retries) so rate limits surface immediately.
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
    timeout: 12000,
  },
});

const ALLOWED_VOICES = ALLOWED_PIPER_VOICE_IDS;
const ALLOWED_STYLES: Record<string, string> = {
  literaria:
    'Narrador profesional de audiolibro literario, voz natural, cálida, clara y bien entonada, con pausas orgánicas en la puntuación.',
  serena:
    'Lectura calmada, íntima y serena, ideal para escuchar de noche, dicción suave y ritmo ligeramente más lento.',
  expresiva:
    'Interpretación narrativa expresiva y cercana, diferenciando matices emocionales sin exagerar, dicción impecable.',
};

// Bounded in-memory LRU + tmpdir disk cache for synthesized narration clips
const TTS_CACHE_MAX = 80;
const TTS_DISK_DIR = path.join(os.tmpdir(), 'folio-tts-cache');
const ttsCache = new Map<string, { audioBase64: string; mimeType: string }>();
const ttsInFlight = new Map<string, Promise<{ audioBase64: string; mimeType: string }>>();

interface TtsQuotaCooldown {
  until: number;
  isDailyLimit: boolean;
  retryLabel: string;
  errorMessage: string;
}
let ttsQuotaCooldown: TtsQuotaCooldown | null = null;

try {
  fs.mkdirSync(TTS_DISK_DIR, { recursive: true });
} catch {
  // Optional disk cache
}

function parseRetrySeconds(message: string): number {
  const m = message.match(/retry in\s*(?:(\d+)h)?\s*(?:(\d+)m)?\s*(?:(\d+(?:\.\d+)?)s)?/i);
  if (!m) return 60;
  const h = m[1] ? Number(m[1]) : 0;
  const min = m[2] ? Number(m[2]) : 0;
  const s = m[3] ? Math.ceil(Number(m[3])) : 0;
  return Math.max(10, h * 3600 + min * 60 + s);
}

function formatWaitLabel(seconds: number): string {
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))} s`;
  if (seconds < 3600) return `${Math.ceil(seconds / 60)} min`;
  const h = Math.floor(seconds / 3600);
  const m = Math.ceil((seconds % 3600) / 60);
  return m > 0 && m < 60 ? `${h} h ${m} min` : `${h} h`;
}

function getCachedTts(key: string) {
  const hit = ttsCache.get(key);
  if (hit) {
    ttsCache.delete(key);
    ttsCache.set(key, hit);
    return hit;
  }
  const diskPath = path.join(TTS_DISK_DIR, `${key}.wav`);
  try {
    if (fs.existsSync(diskPath)) {
      const buf = fs.readFileSync(diskPath);
      if (buf.length > 44) {
        const loaded = { audioBase64: buf.toString('base64'), mimeType: 'audio/wav' };
        ttsCache.set(key, loaded);
        return loaded;
      }
    }
  } catch {
    // Ignore disk read failure
  }
  return undefined;
}

function setCachedTts(key: string, value: { audioBase64: string; mimeType: string }) {
  if (ttsCache.size >= TTS_CACHE_MAX) {
    const oldest = ttsCache.keys().next().value;
    if (oldest) ttsCache.delete(oldest);
  }
  ttsCache.set(key, value);
  try {
    if (value.mimeType.includes('wav')) {
      fs.writeFileSync(path.join(TTS_DISK_DIR, `${key}.wav`), Buffer.from(value.audioBase64, 'base64'));
    }
  } catch {
    // Ignore disk write failure
  }
}

// Strict upload configuration: memory storage, 25 MB limit, allowlisted formats
const ALLOWED_EXTENSIONS = new Set(['.pdf', '.epub', '.txt', '.md']);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      cb(new Error('Formato no soportado. Sube un archivo PDF, EPUB, TXT o MD.'));
      return;
    }
    cb(null, true);
  },
});

interface ParsedChapter {
  id: string;
  title: string;
  paragraphs: string[];
  pageNumber?: number;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&ldquo;|&rdquo;/gi, '"')
    .replace(/&lsquo;|&rsquo;/gi, "'")
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&hellip;/gi, '…')
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function stripHtmlToParagraphs(html: string): { title?: string; paragraphs: string[] } {
  const titleMatch = html.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i);
  const rawTitle = titleMatch
    ? decodeHtmlEntities(titleMatch[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()
    : undefined;

  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<head[\s\S]*?<\/head>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|blockquote)>/gi, '\n\n')
    .replace(/<[^>]+>/g, '');

  const decoded = decodeHtmlEntities(cleaned);
  const paragraphs = decoded
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter((p) => p.length >= 2);

  const title = rawTitle && rawTitle.length <= 120 ? rawTitle : undefined;
  if (title && paragraphs.length > 1 && paragraphs[0].toLowerCase() === title.toLowerCase()) {
    paragraphs.shift();
  }

  return {
    title,
    paragraphs,
  };
}

function splitLongText(text: string, maxLength = 520): string[] {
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

function normalizeParagraphsForNarration(rawParagraphs: string[]): string[] {
  const out: string[] = [];
  for (const p of rawParagraphs) {
    const trimmed = p.replace(/\s+/g, ' ').trim();
    if (trimmed.length < 2) continue;
    out.push(...splitLongText(trimmed, 520));
  }
  return out;
}

async function parsePdfBuffer(buffer: Buffer, baseTitle: string) {
  const data = new Uint8Array(buffer);
  const extracted = await extractText(data, { mergePages: false });
  const pages = Array.isArray(extracted.text) ? extracted.text : [String(extracted.text ?? '')];

  let metaTitle = baseTitle;
  let metaAuthor = 'Autor desconocido';
  try {
    const meta = await getMeta(data);
    const info = meta?.info as unknown as Record<string, unknown> | undefined;
    if (typeof info?.Title === 'string' && info.Title.trim().length > 1) {
      metaTitle = info.Title.trim().slice(0, 140);
    }
    if (typeof info?.Author === 'string' && info.Author.trim().length > 1) {
      metaAuthor = info.Author.trim().slice(0, 100);
    }
  } catch {
    // Metadata optional
  }

  const chapters: ParsedChapter[] = [];
  pages.forEach((pageText, idx) => {
    const pageNum = idx + 1;
    const rawLines = pageText
      .split(/\n\s*\n/)
      .map((block) => block.replace(/\s+/g, ' ').trim())
      .filter((block) => block.length >= 2);
    const paragraphs = normalizeParagraphsForNarration(
      rawLines.length > 0 ? rawLines : [pageText]
    );
    if (paragraphs.length > 0) {
      chapters.push({
        id: `page-${pageNum}`,
        title: `Página ${pageNum}`,
        paragraphs,
        pageNumber: pageNum,
      });
    }
  });

  if (chapters.length === 0) {
    throw new Error(
      'No se pudo extraer texto legible de este PDF. Es posible que sea un documento escaneado como imagen.'
    );
  }

  // Group very large PDFs softly? Keep up to 120 pages readable cleanly.
  return {
    title: metaTitle,
    author: metaAuthor,
    pageCount: extracted.totalPages || pages.length,
    chapters: chapters.slice(0, 120),
  };
}

function resolveZipPath(baseDir: string, relativeHref: string): string {
  const cleanHref = relativeHref.split('#')[0];
  const combined = baseDir ? `${baseDir}/${cleanHref}` : cleanHref;
  const parts = combined.split('/');
  const resolved: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      resolved.pop();
    } else {
      resolved.push(part);
    }
  }
  return resolved.join('/');
}

async function parseEpubBuffer(buffer: Buffer, baseTitle: string) {
  const zip = await JSZip.loadAsync(buffer);
  const containerFile = zip.file('META-INF/container.xml');
  if (!containerFile) {
    throw new Error('Archivo EPUB inválido: falta META-INF/container.xml.');
  }
  const containerXml = await containerFile.async('text');
  const rootfileMatch = containerXml.match(/full-path="([^"]+)"/i);
  if (!rootfileMatch) {
    throw new Error('Archivo EPUB inválido: no se encontró el manifiesto OPF.');
  }

  const opfPath = rootfileMatch[1];
  const opfFile = zip.file(opfPath);
  if (!opfFile) {
    throw new Error('Archivo EPUB inválido: no se pudo leer el archivo OPF.');
  }
  const opfXml = await opfFile.async('text');
  const opfDir = path.posix.dirname(opfPath) === '.' ? '' : path.posix.dirname(opfPath);

  const titleMatch = opfXml.match(/<dc:title[^>]*>([\s\S]*?)<\/dc:title>/i);
  const creatorMatch = opfXml.match(/<dc:creator[^>]*>([\s\S]*?)<\/dc:creator>/i);
  const metaTitle = titleMatch
    ? decodeHtmlEntities(titleMatch[1].replace(/<[^>]+>/g, '')).trim().slice(0, 140)
    : baseTitle;
  const metaAuthor = creatorMatch
    ? decodeHtmlEntities(creatorMatch[1].replace(/<[^>]+>/g, '')).trim().slice(0, 100)
    : 'Autor desconocido';

  const manifest = new Map<string, { href: string; mediaType: string }>();
  const itemRegex = /<item\b[^>]*>/gi;
  let itemMatch: RegExpExecArray | null;
  while ((itemMatch = itemRegex.exec(opfXml)) !== null) {
    const tag = itemMatch[0];
    const idM = tag.match(/\bid="([^"]+)"/i);
    const hrefM = tag.match(/\bhref="([^"]+)"/i);
    const typeM = tag.match(/\bmedia-type="([^"]+)"/i);
    if (idM && hrefM) {
      manifest.set(idM[1], {
        href: decodeHtmlEntities(hrefM[1]),
        mediaType: typeM ? typeM[1] : '',
      });
    }
  }

  const spineIds: string[] = [];
  const itemrefRegex = /<itemref\b[^>]*idref="([^"]+)"[^>]*>/gi;
  let refMatch: RegExpExecArray | null;
  while ((refMatch = itemrefRegex.exec(opfXml)) !== null) {
    spineIds.push(refMatch[1]);
  }

  const chapters: ParsedChapter[] = [];
  let chapterNum = 1;
  for (const id of spineIds) {
    const entry = manifest.get(id);
    if (!entry) continue;
    const isHtml =
      entry.mediaType.includes('html') || /\.(xhtml|html|htm)$/i.test(entry.href);
    if (!isHtml) continue;
    const filePath = resolveZipPath(opfDir, entry.href);
    const contentFile = zip.file(filePath) ?? zip.file(decodeURIComponent(filePath));
    if (!contentFile) continue;

    const html = await contentFile.async('text');
    const parsed = stripHtmlToParagraphs(html);
    const normalized = normalizeParagraphsForNarration(parsed.paragraphs);
    if (normalized.length === 0) continue;

    chapters.push({
      id: `ch-${chapterNum}`,
      title: parsed.title || `Capítulo ${chapterNum}`,
      paragraphs: normalized,
    });
    chapterNum++;
    if (chapters.length >= 120) break;
  }

  if (chapters.length === 0) {
    throw new Error('No se encontraron capítulos de texto legibles en este EPUB.');
  }

  return {
    title: metaTitle || baseTitle,
    author: metaAuthor || 'Autor desconocido',
    pageCount: undefined,
    chapters,
  };
}

function parsePlainTextBuffer(buffer: Buffer, baseTitle: string) {
  const text = buffer.toString('utf8').replace(/\r\n/g, '\n').trim();
  if (!text) {
    throw new Error('El archivo de texto está vacío.');
  }

  const sections = text.split(/(?=^#{1,2}\s+.+$|^Cap[íi]tulo\s+\w+.*$)/im);
  const chapters: ParsedChapter[] = [];
  let idx = 1;

  for (const rawSection of sections) {
    const trimmed = rawSection.trim();
    if (!trimmed) continue;
    const lines = trimmed.split('\n');
    const firstLine = lines[0].trim();
    const looksLikeHeading =
      /^#{1,2}\s+/.test(firstLine) || /^Cap[íi]tulo\s+/i.test(firstLine);

    const title = looksLikeHeading
      ? firstLine.replace(/^#{1,2}\s+/, '').slice(0, 120)
      : sections.length === 1
        ? baseTitle
        : `Sección ${idx}`;

    const bodyText = looksLikeHeading ? lines.slice(1).join('\n') : trimmed;
    const rawParas = bodyText
      .split(/\n{2,}/)
      .map((p) => p.replace(/\s+/g, ' ').trim())
      .filter((p) => p.length >= 2);

    const paragraphs = normalizeParagraphsForNarration(rawParas);
    if (paragraphs.length === 0) continue;

    chapters.push({
      id: `sec-${idx}`,
      title,
      paragraphs,
    });
    idx++;
  }

  return {
    title: baseTitle,
    author: 'Biblioteca personal',
    pageCount: undefined,
    chapters: chapters.length > 0 ? chapters : [{ id: 'sec-1', title: baseTitle, paragraphs: normalizeParagraphsForNarration([text]) }],
  };
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, hasGeminiKey: Boolean(process.env.GEMINI_API_KEY) });
});

app.get('/api/voices', (_req, res) => {
  res.json({ voices: getPiperVoicesStatus() });
});

app.post('/api/parse-document', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'Debes seleccionar un archivo PDF, EPUB, TXT o MD.' });
      return;
    }

    const originalName = path.basename(req.file.originalname);
    const ext = path.extname(originalName).toLowerCase();
    const baseTitle = path
      .basename(originalName, ext)
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || 'Documento sin título';

    let result;
    if (ext === '.pdf') {
      result = await parsePdfBuffer(req.file.buffer, baseTitle);
    } else if (ext === '.epub') {
      result = await parseEpubBuffer(req.file.buffer, baseTitle);
    } else {
      result = parsePlainTextBuffer(req.file.buffer, baseTitle);
    }

    const totalWords = result.chapters.reduce(
      (sum, ch) =>
        sum +
        ch.paragraphs.reduce(
          (pSum, p) => pSum + p.split(/\s+/).filter(Boolean).length,
          0
        ),
      0
    );

    const format = ext === '.pdf' ? 'pdf' : ext === '.epub' ? 'epub' : 'txt';

    res.json({
      title: result.title,
      author: result.author,
      format,
      fileName: originalName,
      pageCount: result.pageCount,
      chapters: result.chapters,
      durationMinutes: Math.max(1, Math.ceil(totalWords / 145)),
      wordCount: totalWords,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Error al procesar el documento.';
    res.status(400).json({ error: message });
  }
});

// Handle multer file-size/type errors cleanly
app.use(
  (
    err: Error,
    _req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    if (err && err.message) {
      res.status(400).json({ error: err.message });
      return;
    }
    next(err);
  }
);

app.post('/api/tts', async (req, res) => {
  try {
    const requestedEngine = req.body?.engine === 'gemini' ? 'gemini' : 'local';
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const requestedVoice = typeof req.body?.voice === 'string' ? req.body.voice : 'Kore';
    const voice = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : 'Kore';
    const styleKey =
      typeof req.body?.style === 'string' && req.body.style in ALLOWED_STYLES
        ? req.body.style
        : 'literaria';
    const language =
      typeof req.body?.language === 'string' && /^[a-z]{2}(-[A-Z]{2})?$/.test(req.body.language)
        ? req.body.language
        : 'es-ES';

    if (!text) {
      res.status(400).json({ error: 'No se proporcionó texto para narrar.' });
      return;
    }

    if (text.length > 2000) {
      res.status(400).json({ error: 'El fragmento supera el límite permitido para narración.' });
      return;
    }

    const cacheKey = crypto
      .createHash('sha256')
      .update(`${requestedEngine}|${voice}|${styleKey}|${language}|${text}`)
      .digest('hex');

    const cached = getCachedTts(cacheKey);
    if (cached) {
      res.json({ ...cached, engine: requestedEngine, cached: true });
      return;
    }

    // Default unlimited local neural voices (Piper ONNX: 2 female high-quality + 3 male)
    if (requestedEngine === 'local') {
      let pendingLocal = ttsInFlight.get(cacheKey);
      if (!pendingLocal) {
        pendingLocal = (async () => {
          const synth = await synthesizeWithPiper(text, voice, styleKey);
          const payload = {
            audioBase64: synth.audioBase64,
            mimeType: synth.mimeType,
          };
          setCachedTts(cacheKey, payload);
          return payload;
        })().finally(() => {
          ttsInFlight.delete(cacheKey);
        });
        ttsInFlight.set(cacheKey, pendingLocal);
      }
      const payload = await pendingLocal;
      res.json({ ...payload, engine: 'local', cached: false });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        code: 'MISSING_KEY',
        error:
          'Falta configurar GEMINI_API_KEY en Settings > Secrets para la narración IA en la nube.',
      });
      return;
    }

    // Fast circuit-breaker while upstream rate limit is active (re-checks after at most 45s)
    if (ttsQuotaCooldown && Date.now() < ttsQuotaCooldown.until) {
      const remaining = Math.max(1, Math.ceil((ttsQuotaCooldown.until - Date.now()) / 1000));
      res.status(429).json({
        code: 'QUOTA_EXCEEDED',
        isDailyLimit: ttsQuotaCooldown.isDailyLimit,
        retryAfterSeconds: remaining,
        retryLabel: ttsQuotaCooldown.retryLabel,
        error: ttsQuotaCooldown.errorMessage,
      });
      return;
    }

    let pending = ttsInFlight.get(cacheKey);
    if (!pending) {
      pending = (async () => {
        const interaction = await audioAi.interactions.create(
          {
            model: 'gemini-3.8-flash-lite-tts',
            input: [
              {
                type: 'text',
                text,
                annotations: [
                  {
                    type: 'speech_metadata',
                    style: ALLOWED_STYLES[styleKey],
                  },
                ],
              },
            ],
            response_format: { type: 'audio' },
            generation_config: {
              speech_config: [
                {
                  language,
                  voice: resolveGeminiVoice(voice),
                },
              ],
            },
            store: false,
          },
          { maxRetries: 0, timeout: 12000 }
        );

        const audio = interaction.output_audio;
        if (!audio?.data) {
          throw new Error('El servicio de voz no devolvió audio.');
        }

        const payload = {
          audioBase64: audio.data,
          mimeType: audio.mime_type || 'audio/wav',
        };
        ttsQuotaCooldown = null;
        setCachedTts(cacheKey, payload);
        return payload;
      })().finally(() => {
        ttsInFlight.delete(cacheKey);
      });
      ttsInFlight.set(cacheKey, pending);
    }

    const payload = await pending;
    res.json({ ...payload, cached: false });
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : 'Error generando la narración de voz.';
    const statusMatch =
      typeof err === 'object' && err !== null && 'status' in err
        ? Number((err as { status?: unknown }).status)
        : 0;

    if (statusMatch === 403 || rawMsg.includes('PERMISSION_DENIED') || rawMsg.includes('API_KEY_INVALID')) {
      res.status(403).json({
        code: 'AUTH_ERROR',
        error:
          'Revisa la clave de API en Settings > Secrets para habilitar la narración realista.',
      });
      return;
    }
    if (statusMatch === 429 || rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('Rate limit')) {
      const isDailyLimit = /per day|free tier/i.test(rawMsg);
      const parsedSeconds = parseRetrySeconds(rawMsg);
      const retryLabel = formatWaitLabel(parsedSeconds);
      const friendlyMessage = isDailyLimit
        ? `Se alcanzó el límite diario de voz IA en la nube (10 solicitudes/día en el plan gratuito; se renueva en aprox. ${retryLabel}). Puedes seguir escuchando al instante con las 14 voces neuronales integradas.`
        : `Límite temporal de voz IA en la nube alcanzado (reintento en aprox. ${retryLabel}). Cambiamos a las voces neuronales integradas.`;

      // Remember cooldown up to 45s so repeated clicks respond in <5ms, while still recovering promptly if key changes
      ttsQuotaCooldown = {
        until: Date.now() + Math.min(45, parsedSeconds) * 1000,
        isDailyLimit,
        retryLabel,
        errorMessage: friendlyMessage,
      };
      res.status(429).json({
        code: 'QUOTA_EXCEEDED',
        isDailyLimit,
        retryAfterSeconds: Math.min(45, parsedSeconds),
        retryLabel,
        error: friendlyMessage,
      });
      return;
    }
    if (/timeout|aborted|ETIMEDOUT/i.test(rawMsg)) {
      res.status(504).json({
        code: 'TIMEOUT',
        error: 'La síntesis de voz IA tardó demasiado. Puedes continuar al instante con las voces neuronales integradas.',
      });
      return;
    }
    res.status(500).json({ code: 'TTS_ERROR', error: rawMsg });
  }
});

app.post('/api/summarize', async (req, res) => {
  try {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 140) : '';
    const chapterTitle =
      typeof req.body?.chapterTitle === 'string' ? req.body.chapterTitle.trim().slice(0, 120) : '';
    const excerpt =
      typeof req.body?.excerpt === 'string' ? req.body.excerpt.trim().slice(0, 8000) : '';

    if (!excerpt) {
      res.status(400).json({ error: 'No hay suficiente texto leído para resumir.' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error:
          'Falta configurar GEMINI_API_KEY en Settings > Secrets para generar resúmenes.',
      });
      return;
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'Eres un editor literario en español. Redacta un resumen breve, elegante y estrictamente SIN SPOILERS de lo leído hasta el punto exacto indicado. No inventes ni adelantes nada posterior al fragmento proporcionado. Máximo 3 puntos concisos en prosa cuidada (80-130 palabras en total).',
      input: `Libro: "${title || 'Obra actual'}"\nPunto actual: ${chapterTitle || 'Fragmento actual'}\n\nTexto leído hasta aquí:\n${excerpt}\n\nResume dónde se quedó el lector y qué detalles conviene recordar.`,
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const summary = interaction.output_text?.trim();
    if (!summary) {
      res.status(502).json({ error: 'No se pudo generar el resumen en este momento.' });
      return;
    }

    res.json({ summary });
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : 'Error generando el resumen.';
    res.status(500).json({ error: rawMsg });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Folio server listening on http://localhost:${PORT}`);
  });
}

startServer();
