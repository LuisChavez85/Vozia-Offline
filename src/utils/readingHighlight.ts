export interface SentenceWindow {
  text: string;
  startRatio: number;
  endRatio: number;
}

const ABBREVIATIONS = new Set([
  'sr',
  'sra',
  'srta',
  'dr',
  'dra',
  'prof',
  'etc',
  'pág',
  'pag',
  'págs',
  'p',
  'pp',
  'cap',
  'vol',
  'núm',
  'num',
  'ej',
  'aprox',
  'ud',
  'uds',
  'vs',
  'mr',
  'mrs',
  'ms',
  'st',
]);

export function splitIntoSentences(paragraph: string): string[] {
  const cleaned = paragraph.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];

  const sentences: string[] = [];
  let start = 0;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch !== '.' && ch !== '!' && ch !== '?' && ch !== '…') continue;

    // Consume consecutive closing punctuation or quotes
    let end = i + 1;
    while (end < cleaned.length && /[.!?…"»”)’'\]]/.test(cleaned[end])) {
      end++;
    }

    // Check abbreviation before period
    if (ch === '.') {
      const before = cleaned.slice(start, i);
      const lastWordMatch = before.match(/([A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+)$/);
      const lastWord = lastWordMatch ? lastWordMatch[1].toLowerCase() : '';
      if (ABBREVIATIONS.has(lastWord) || (lastWord.length === 1 && end < cleaned.length)) {
        i = end - 1;
        continue;
      }
    }

    // Split only if end of paragraph or followed by whitespace + uppercase/opening quote/¿/¡
    const after = cleaned.slice(end);
    if (!after.trim()) {
      const seg = cleaned.slice(start).trim();
      if (seg) sentences.push(seg);
      start = cleaned.length;
      break;
    }

    if (/^\s+[A-ZÁÉÍÓÚÜÑ0-9¿¡«"“‘(—-]/.test(after)) {
      const seg = cleaned.slice(start, end).trim();
      if (seg) sentences.push(seg);
      start = end;
      while (start < cleaned.length && /\s/.test(cleaned[start])) start++;
      i = start - 1;
    }
  }

  if (start < cleaned.length) {
    const tail = cleaned.slice(start).trim();
    if (tail) sentences.push(tail);
  }

  return sentences.length > 0 ? sentences : [cleaned];
}

export function computeSentenceWindows(sentences: string[]): SentenceWindow[] {
  if (sentences.length === 0) return [];
  const weights = sentences.map((s) => {
    const commaCount = (s.match(/[,;:—]/g) ?? []).length;
    return Math.max(8, s.length + commaCount * 6);
  });
  const total = weights.reduce((sum, w) => sum + w, 0) || 1;

  let cursor = 0;
  return sentences.map((text, idx) => {
    const startRatio = cursor / total;
    cursor += weights[idx];
    const endRatio = idx === sentences.length - 1 ? 1 : cursor / total;
    return { text, startRatio, endRatio };
  });
}

export function getActiveSentenceIndex(
  windows: SentenceWindow[],
  progressRatio: number
): number {
  if (windows.length <= 1) return 0;
  const clamped = Math.max(0, Math.min(1, progressRatio));
  for (let i = 0; i < windows.length; i++) {
    if (clamped < windows[i].endRatio) return i;
  }
  return windows.length - 1;
}

export function getSentenceIndexFromCharIndex(
  sentences: string[],
  charIndex: number
): number {
  if (sentences.length <= 1) return 0;
  let cursor = 0;
  for (let i = 0; i < sentences.length; i++) {
    cursor += sentences[i].length + 1;
    if (charIndex < cursor) return i;
  }
  return sentences.length - 1;
}
