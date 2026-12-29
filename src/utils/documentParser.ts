import JSZip from 'jszip';
import type { BookFormat, Chapter } from '../types';
import { splitLongParagraph } from './library';

export interface ParsedDocument {
  title: string;
  author: string;
  format: BookFormat;
  fileName: string;
  pageCount?: number;
  chapters: Chapter[];
  durationMinutes: number;
  wordCount: number;
}

export function decodeHtmlEntities(input: string): string {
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
    .replace(/&laquo;/gi, '«')
    .replace(/&raquo;/gi, '»')
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCharCode(parseInt(hex, 16)));
}

export function stripHtmlToParagraphs(html: string): { title?: string; paragraphs: string[] } {
  const titleMatch = html.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i);
  const rawTitle = titleMatch
    ? decodeHtmlEntities(titleMatch[1].replace(/<[^>]+>/g, ' '))
        .replace(/\s+/g, ' ')
        .trim()
    : undefined;

  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<head[\s\S]*?<\/head>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|blockquote|section|article)>/gi, '\n\n')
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

  return { title, paragraphs };
}

export function normalizeParagraphsForNarration(rawParagraphs: string[]): string[] {
  const out: string[] = [];
  for (const p of rawParagraphs) {
    const trimmed = p.replace(/\s+/g, ' ').trim();
    if (trimmed.length < 2) continue;
    out.push(...splitLongParagraph(trimmed, 360));
  }
  return out;
}

export function resolveZipPath(baseDir: string, relativeHref: string): string {
  const cleanHref = relativeHref.split('#')[0].split('?')[0];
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

function getXmlAttr(tag: string, attrName: string): string | undefined {
  const re = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i');
  const match = tag.match(re);
  const val = match ? (match[1] ?? match[2]) : undefined;
  return val !== undefined ? decodeHtmlEntities(val) : undefined;
}

function countWordsInChapters(chapters: Chapter[]): number {
  return chapters.reduce(
    (sum, ch) =>
      sum +
      ch.paragraphs.reduce(
        (pSum, p) => pSum + p.split(/\s+/).filter(Boolean).length,
        0
      ),
    0
  );
}

function deriveBaseTitle(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^.]+$/, '');
  return withoutExt.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Documento sin título';
}

function findZipEntry(zip: JSZip, targetPath: string): JSZip.JSZipObject | null {
  const direct = zip.file(targetPath);
  if (direct) return direct;

  try {
    const decoded = decodeURIComponent(targetPath);
    const byDecoded = zip.file(decoded);
    if (byDecoded) return byDecoded;
  } catch {
    // Ignore malformed URI sequence
  }

  const lower = targetPath.toLowerCase();
  const matchedName = Object.keys(zip.files).find(
    (name) => name.toLowerCase() === lower || name.toLowerCase().endsWith(`/${lower}`)
  );
  return matchedName ? zip.file(matchedName) : null;
}

function getPosixDirname(p: string): string {
  const idx = p.lastIndexOf('/');
  return idx === -1 ? '' : p.slice(0, idx);
}

export async function parseEpubBytes(
  bytes: ArrayBuffer | Uint8Array,
  fileName: string
): Promise<ParsedDocument> {
  const baseTitle = deriveBaseTitle(fileName);
  const zip = await JSZip.loadAsync(bytes);

  // Detect Adobe / Readium / LCP DRM protection early with a friendly message
  const encryptionFile = findZipEntry(zip, 'META-INF/encryption.xml');
  if (encryptionFile) {
    const encXml = await encryptionFile.async('text');
    const isFontObfuscationOnly =
      /idpf\.org\/2008\/embedding|adobe\.com\/adept\/xmlenc|font/i.test(encXml) &&
      !/\.x?html/i.test(encXml);
    if (!isFontObfuscationOnly && /CipherData|EncryptedData/i.test(encXml)) {
      throw new Error(
        'Este EPUB parece estar protegido con DRM y no se puede leer directamente. Prueba con una copia sin DRM o en formato PDF/TXT.'
      );
    }
  }

  const containerFile = findZipEntry(zip, 'META-INF/container.xml');
  if (!containerFile) {
    throw new Error('Archivo EPUB inválido: no se encontró META-INF/container.xml.');
  }

  const containerXml = await containerFile.async('text');
  const rootfileTag = containerXml.match(/<(?:[a-z0-9_-]+:)?rootfile\b[^>]*>/i)?.[0];
  const opfPath = rootfileTag ? getXmlAttr(rootfileTag, 'full-path') : undefined;
  if (!opfPath) {
    throw new Error('Archivo EPUB inválido: no se encontró el manifiesto principal (OPF).');
  }

  const opfFile = findZipEntry(zip, opfPath);
  if (!opfFile) {
    throw new Error('Archivo EPUB inválido: no se pudo abrir el archivo de metadatos OPF.');
  }

  const opfXml = await opfFile.async('text');
  const opfDir = getPosixDirname(opfPath);

  const titleMatch = opfXml.match(/<(?:[a-z0-9_-]+:)?title\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9_-]+:)?title>/i);
  const creatorMatch = opfXml.match(/<(?:[a-z0-9_-]+:)?creator\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9_-]+:)?creator>/i);
  const metaTitle = titleMatch
    ? decodeHtmlEntities(titleMatch[1].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim().slice(0, 140)
    : baseTitle;
  const metaAuthor = creatorMatch
    ? decodeHtmlEntities(creatorMatch[1].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim().slice(0, 100)
    : 'Autor desconocido';

  const manifest = new Map<string, { href: string; mediaType: string; properties: string }>();
  const itemRegex = /<(?:[a-z0-9_-]+:)?item\b[^>]*>/gi;
  let itemMatch: RegExpExecArray | null;
  while ((itemMatch = itemRegex.exec(opfXml)) !== null) {
    const tag = itemMatch[0];
    const id = getXmlAttr(tag, 'id');
    const href = getXmlAttr(tag, 'href');
    const mediaType = getXmlAttr(tag, 'media-type') ?? '';
    const properties = getXmlAttr(tag, 'properties') ?? '';
    if (id && href) {
      manifest.set(id, { href, mediaType, properties });
    }
  }

  const spineIds: string[] = [];
  const itemrefRegex = /<(?:[a-z0-9_-]+:)?itemref\b[^>]*>/gi;
  let refMatch: RegExpExecArray | null;
  while ((refMatch = itemrefRegex.exec(opfXml)) !== null) {
    const idref = getXmlAttr(refMatch[0], 'idref');
    if (idref) spineIds.push(idref);
  }

  const chapters: Chapter[] = [];
  let chapterNum = 1;

  for (const id of spineIds) {
    const entry = manifest.get(id);
    if (!entry) continue;
    if (/\bnav\b/i.test(entry.properties)) continue;
    const isHtml =
      entry.mediaType.includes('html') ||
      entry.mediaType.includes('xml') ||
      /\.(xhtml|html|htm|xml)$/i.test(entry.href);
    if (!isHtml) continue;

    const filePath = resolveZipPath(opfDir, entry.href);
    const contentFile = findZipEntry(zip, filePath);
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
    if (chapters.length >= 160) break;
  }

  // Fallback: if spine was missing/empty, scan HTML documents sorted alphabetically
  if (chapters.length === 0) {
    const htmlEntries = Object.keys(zip.files)
      .filter((name) => /\.(xhtml|html|htm)$/i.test(name) && !zip.files[name].dir)
      .sort((a, b) => a.localeCompare(b));

    for (const name of htmlEntries) {
      const html = await zip.file(name)!.async('text');
      const parsed = stripHtmlToParagraphs(html);
      const normalized = normalizeParagraphsForNarration(parsed.paragraphs);
      if (normalized.length === 0) continue;
      chapters.push({
        id: `ch-${chapterNum}`,
        title: parsed.title || `Capítulo ${chapterNum}`,
        paragraphs: normalized,
      });
      chapterNum++;
      if (chapters.length >= 160) break;
    }
  }

  if (chapters.length === 0) {
    throw new Error('No se encontraron capítulos de texto legibles en este EPUB.');
  }

  const wordCount = countWordsInChapters(chapters);
  return {
    title: metaTitle || baseTitle,
    author: metaAuthor || 'Autor desconocido',
    format: 'epub',
    fileName,
    chapters,
    durationMinutes: Math.max(1, Math.ceil(wordCount / 145)),
    wordCount,
  };
}

export function parsePlainTextContent(textRaw: string, fileName: string): ParsedDocument {
  const baseTitle = deriveBaseTitle(fileName);
  const text = textRaw.replace(/\r\n/g, '\n').trim();
  if (!text) {
    throw new Error('El archivo de texto está vacío.');
  }

  const sections = text.split(/(?=^#{1,2}\s+.+$|^Cap[íi]tulo\s+\w+.*$)/im);
  const chapters: Chapter[] = [];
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

  const finalChapters =
    chapters.length > 0
      ? chapters
      : [{ id: 'sec-1', title: baseTitle, paragraphs: normalizeParagraphsForNarration([text]) }];
  const wordCount = countWordsInChapters(finalChapters);

  return {
    title: baseTitle,
    author: 'Biblioteca personal',
    format: 'txt',
    fileName,
    chapters: finalChapters,
    durationMinutes: Math.max(1, Math.ceil(wordCount / 145)),
    wordCount,
  };
}

export async function parsePdfClient(
  bytes: ArrayBuffer,
  fileName: string
): Promise<ParsedDocument> {
  const baseTitle = deriveBaseTitle(fileName);
  const unpdf = await import('unpdf');
  const data = new Uint8Array(bytes.slice(0));
  const extracted = await unpdf.extractText(data, { mergePages: false });
  const pages = Array.isArray(extracted.text) ? extracted.text : [String(extracted.text ?? '')];

  let metaTitle = baseTitle;
  let metaAuthor = 'Autor desconocido';
  try {
    const meta = await unpdf.getMeta(new Uint8Array(bytes.slice(0)));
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

  const chapters: Chapter[] = [];
  pages.forEach((pageText, idx) => {
    const pageNum = idx + 1;
    // Handle both double-newline paragraphs and PDF single-newline sentence breaks
    const normalizedText = pageText.replace(/\r\n/g, '\n').replace(/-\n(?=[a-záéíóúüñ])/gi, '');
    let rawLines = normalizedText
      .split(/\n\s*\n/)
      .map((block) => block.replace(/\s+/g, ' ').trim())
      .filter((block) => block.length >= 2);
    if (rawLines.length <= 1 && normalizedText.includes('\n')) {
      const grouped: string[] = [];
      let current = '';
      for (const line of normalizedText.split('\n')) {
        const l = line.trim();
        if (!l) {
          if (current) {
            grouped.push(current);
            current = '';
          }
          continue;
        }
        current = current ? `${current} ${l}` : l;
        if (/[.!?…]["»”)]*$/.test(l) && current.length >= 160) {
          grouped.push(current);
          current = '';
        }
      }
      if (current) grouped.push(current);
      if (grouped.length > 0) rawLines = grouped;
    }
    const paragraphs = normalizeParagraphsForNarration(
      rawLines.length > 0 ? rawLines : [normalizedText]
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

  const limitedChapters = chapters.slice(0, 160);
  const wordCount = countWordsInChapters(limitedChapters);

  return {
    title: metaTitle,
    author: metaAuthor,
    format: 'pdf',
    fileName,
    pageCount: extracted.totalPages || pages.length,
    chapters: limitedChapters,
    durationMinutes: Math.max(1, Math.ceil(wordCount / 145)),
    wordCount,
  };
}

export function detectDocumentKind(file: File): 'pdf' | 'epub' | 'txt' | null {
  const lowerName = file.name.toLowerCase();
  const mime = (file.type || '').toLowerCase();

  if (lowerName.endsWith('.pdf') || mime === 'application/pdf') return 'pdf';
  if (lowerName.endsWith('.epub') || mime.includes('epub')) return 'epub';
  if (lowerName.endsWith('.txt') || lowerName.endsWith('.md') || mime.startsWith('text/')) {
    return 'txt';
  }
  return null;
}

export async function parseDocumentFile(file: File): Promise<ParsedDocument> {
  const kind = detectDocumentKind(file);
  if (!kind) {
    throw new Error(
      'Formato no admitido. Selecciona un archivo EPUB sin DRM, PDF con texto, TXT o MD.'
    );
  }
  if (file.size > 40 * 1024 * 1024) {
    throw new Error('El archivo supera el límite de 40 MB.');
  }

  if (kind === 'epub') {
    const buffer = await file.arrayBuffer();
    return parseEpubBytes(buffer, file.name);
  }

  if (kind === 'txt') {
    const text = await file.text();
    return parsePlainTextContent(text, file.name);
  }

  // PDF: parse client-side first (instant, zero upload size limits)
  const buffer = await file.arrayBuffer();
  return parsePdfClient(buffer, file.name);
}
