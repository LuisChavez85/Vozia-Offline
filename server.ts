import express from 'express';
import dotenv from 'dotenv';
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { extractText, getMeta } from 'unpdf';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { createRateLimiter, pruneDiskCache } from './server/audioQueue';
import {
  ALLOWED_PIPER_VOICE_IDS,
  getPiperVoicesStatus,
  synthesizeWithPiperBuffer,
} from './server/piperTts';
import {
  normalizeParagraphsForNarration,
  parseDocxBytes,
  parseEpubBytes,
  parsePlainTextContent,
  stripHtmlToParagraphs,
  stripRtfToText,
} from './src/utils/documentParser';
import WordExtractor from 'word-extractor';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.use(express.json({ limit: '2mb' }));

// Module-scope Gemini client (per SDK guidelines, used for /api/summarize)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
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

// Bounded in-memory LRU (bytes + count) + LRU-pruned tmpdir disk cache for synthesized WAV clips
const TTS_CACHE_MAX_FILES = 80;
const TTS_CACHE_MAX_BYTES = 20 * 1024 * 1024;
const TTS_DISK_MAX_FILES = 180;
const TTS_DISK_MAX_BYTES = 40 * 1024 * 1024;
const TTS_DISK_DIR = path.join(os.tmpdir(), 'folio-tts-cache');
const ttsCache = new Map<string, { wavBuffer: Buffer; mimeType: string }>();
let ttsCacheBytes = 0;

interface InFlightTtsJob {
  promise: Promise<{ wavBuffer: Buffer; mimeType: string }>;
  controller: AbortController;
  waiters: number;
}
const ttsInFlight = new Map<string, InFlightTtsJob>();
const ttsRateLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 90 });

try {
  fs.mkdirSync(TTS_DISK_DIR, { recursive: true });
  pruneDiskCache(TTS_DISK_DIR, TTS_DISK_MAX_BYTES, TTS_DISK_MAX_FILES);
} catch {
  // Optional disk cache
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
        const now = new Date();
        try {
          fs.utimesSync(diskPath, now, now);
        } catch {
          // Ignore touch failure
        }
        const loaded = { wavBuffer: buf, mimeType: 'audio/wav' };
        setMemoryCachedTts(key, loaded);
        return loaded;
      }
    }
  } catch {
    // Ignore disk read failure
  }
  return undefined;
}

function setMemoryCachedTts(key: string, value: { wavBuffer: Buffer; mimeType: string }) {
  const existing = ttsCache.get(key);
  if (existing) {
    ttsCacheBytes -= existing.wavBuffer.length;
    ttsCache.delete(key);
  }
  while (
    (ttsCache.size >= TTS_CACHE_MAX_FILES ||
      ttsCacheBytes + value.wavBuffer.length > TTS_CACHE_MAX_BYTES) &&
    ttsCache.size > 0
  ) {
    const oldestKey = ttsCache.keys().next().value;
    if (!oldestKey) break;
    const oldest = ttsCache.get(oldestKey);
    if (oldest) ttsCacheBytes -= oldest.wavBuffer.length;
    ttsCache.delete(oldestKey);
  }
  ttsCache.set(key, value);
  ttsCacheBytes += value.wavBuffer.length;
}

function setCachedTts(key: string, value: { wavBuffer: Buffer; mimeType: string }) {
  setMemoryCachedTts(key, value);
  try {
    if (value.mimeType.includes('wav')) {
      fs.writeFileSync(path.join(TTS_DISK_DIR, `${key}.wav`), value.wavBuffer);
      pruneDiskCache(TTS_DISK_DIR, TTS_DISK_MAX_BYTES, TTS_DISK_MAX_FILES);
    }
  } catch {
    // Ignore disk write failure
  }
}

function sendTtsPayload(
  req: express.Request,
  res: express.Response,
  payload: { wavBuffer: Buffer; mimeType: string },
  cached: boolean
) {
  const accept = String(req.headers.accept || '').toLowerCase();
  const wantsBinary =
    req.body?.format === 'binary' ||
    (accept.includes('audio/') && !accept.includes('application/json;only'));
  res.setHeader('X-Folio-Engine', 'local');
  res.setHeader('X-Folio-Cache', cached ? 'hit' : 'miss');
  if (wantsBinary) {
    res.setHeader('Content-Type', payload.mimeType || 'audio/wav');
    res.setHeader('Content-Length', String(payload.wavBuffer.length));
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=86400, no-transform');
    res.status(200).send(payload.wavBuffer);
    return;
  }
  res.json({
    audioBase64: payload.wavBuffer.toString('base64'),
    mimeType: payload.mimeType,
    engine: 'local',
    cached,
  });
}

// Strict upload configuration: memory storage, 40 MB limit (matches client), allowlisted formats
const ALLOWED_EXTENSIONS = new Set(['.pdf', '.epub', '.doc', '.docx', '.txt', '.md']);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 40 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      cb(new Error('Formato no soportado. Sube un archivo PDF, EPUB, Word (.doc/.docx), TXT o MD.'));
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

  return {
    title: metaTitle,
    author: metaAuthor,
    pageCount: extracted.totalPages || pages.length,
    chapters: chapters.slice(0, 160),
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
      res.status(400).json({ error: 'Debes seleccionar un archivo PDF, EPUB, Word (.doc/.docx), TXT o MD.' });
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
      result = await parseEpubBytes(req.file.buffer, originalName);
    } else if (ext === '.docx') {
      result = await parseDocxBytes(req.file.buffer, originalName);
    } else if (ext === '.doc') {
      const buf = req.file.buffer;
      const head = buf.subarray(0, 64).toString('utf8').trimStart().toLowerCase();
      if (buf.length >= 2 && buf[0] === 0x50 && buf[1] === 0x4b) {
        result = await parseDocxBytes(buf, originalName);
      } else if (head.startsWith('{\\rtf')) {
        let rawRtf: string;
        try {
          rawRtf = new TextDecoder('utf-8', { fatal: true }).decode(buf);
        } catch {
          rawRtf = buf.toString('latin1');
        }
        const text = stripRtfToText(rawRtf);
        result = parsePlainTextContent(text, originalName);
        result.author = 'Documento Word';
      } else if (head.startsWith('<!doctype') || head.startsWith('<html') || head.startsWith('<meta')) {
        const htmlParsed = stripHtmlToParagraphs(buf.toString('utf8'));
        const paragraphs = normalizeParagraphsForNarration(htmlParsed.paragraphs);
        if (paragraphs.length === 0) {
          throw new Error('No se encontró texto legible en este archivo Word (.doc).');
        }
        result = {
          title: htmlParsed.title || baseTitle,
          author: 'Documento Word',
          chapters: [
            {
              id: 'doc-1',
              title: htmlParsed.title || baseTitle,
              paragraphs,
            },
          ],
          pageCount: undefined,
        };
      } else {
        const extractor = new WordExtractor();
        const extracted = await extractor.extract(buf);
        const body = extracted.getBody().trim();
        if (!body) {
          throw new Error(
            'No se pudo extraer texto legible de este archivo Word (.doc). Prueba guardarlo como .docx o PDF.'
          );
        }
        result = parsePlainTextContent(body, originalName);
        result.author = 'Documento Word';
      }
    } else {
      result = parsePlainTextContent(req.file.buffer.toString('utf8'), originalName);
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

    const format =
      ext === '.pdf'
        ? 'pdf'
        : ext === '.epub'
          ? 'epub'
          : ext === '.doc' || ext === '.docx'
            ? 'doc'
            : 'txt';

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
  let activeJob: InFlightTtsJob | undefined;
  let releasedWaiter = false;

  try {
    const clientIp = String(
      req.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() ||
        req.ip ||
        req.socket.remoteAddress ||
        'unknown'
    );
    const rate = ttsRateLimiter.check(clientIp);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      res.status(429).json({
        code: 'RATE_LIMIT',
        error: `Demasiadas solicitudes de voz seguidas. Intenta de nuevo en ${rate.retryAfterSeconds} s.`,
      });
      return;
    }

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
      .update(`local|${voice}|${styleKey}|${language}|${text}`)
      .digest('hex');

    const cached = getCachedTts(cacheKey);
    if (cached) {
      sendTtsPayload(req, res, cached, true);
      return;
    }

    let job = ttsInFlight.get(cacheKey);
    if (!job) {
      const controller = new AbortController();
      const promise = (async () => {
        const synth = await synthesizeWithPiperBuffer(text, voice, styleKey, controller.signal);
        const payload = {
          wavBuffer: synth.wavBuffer,
          mimeType: synth.mimeType,
        };
        setCachedTts(cacheKey, payload);
        return payload;
      })().finally(() => {
        ttsInFlight.delete(cacheKey);
      });
      job = { promise, controller, waiters: 0 };
      ttsInFlight.set(cacheKey, job);
    }

    job.waiters += 1;
    activeJob = job;

    const releaseWaiter = (abortIfOrphan: boolean) => {
      if (releasedWaiter || !activeJob) return;
      releasedWaiter = true;
      activeJob.waiters = Math.max(0, activeJob.waiters - 1);
      if (abortIfOrphan && activeJob.waiters === 0) {
        activeJob.controller.abort();
      }
    };

    const onClose = () => {
      if (!res.writableEnded) {
        releaseWaiter(true);
      }
    };
    res.once('close', onClose);

    try {
      const payload = await job.promise;
      res.off('close', onClose);
      releaseWaiter(false);
      if (res.writableEnded || res.destroyed) return;
      sendTtsPayload(req, res, payload, false);
    } catch (err) {
      res.off('close', onClose);
      releaseWaiter(false);
      throw err;
    }
  } catch (err: unknown) {
    if (res.writableEnded || res.destroyed) return;
    if (err instanceof Error && err.name === 'AbortError') {
      res.status(499).json({ code: 'CANCELLED', error: 'Síntesis cancelada.' });
      return;
    }
    const rawMsg = err instanceof Error ? err.message : 'Error generando la narración de voz.';
    if (/timeout|aborted|ETIMEDOUT/i.test(rawMsg)) {
      res.status(504).json({
        code: 'TIMEOUT',
        error: 'La síntesis de voz neuronal tardó demasiado. Inténtalo de nuevo.',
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
