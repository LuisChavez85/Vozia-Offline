export type BookFormat = 'audiobook' | 'pdf' | 'epub' | 'doc' | 'txt';
export type AudienceRating = 'adult' | 'kids';
export type VoiceGender = 'female' | 'male';
export type VoiceId =
  | 'Kore'
  | 'Zephyr'
  | 'Lucia'
  | 'Elena'
  | 'Valentina'
  | 'Camila'
  | 'Mariana'
  | 'Alba'
  | 'Esther'
  | 'Angelina'
  | 'Puck'
  | 'Fenrir'
  | 'Victor'
  | 'Alvaro'
  | 'Nicolas'
  | 'Emilio'
  | 'Gabriel'
  | 'Bruno'
  | 'Rodrigo'
  | 'Martin';
export type NarrationStyle = 'literaria' | 'serena' | 'expresiva';
export type AppView = 'home' | 'library' | 'series' | 'reader' | 'wishlist';
export type ProfileMode = 'adult' | 'kids';
export type LibraryDensity = 'grid' | 'compact';

export interface VoiceOption {
  id: VoiceId;
  name: string;
  gender: VoiceGender;
  accent: string;
  tone: string;
  description: string;
}

export const VOICE_OPTIONS: VoiceOption[] = [
  // === 10 VOCES FEMENINAS ===
  {
    id: 'Kore',
    name: 'Clara',
    gender: 'female',
    accent: 'México',
    tone: 'Alta · Cálida',
    description: 'Voz neuronal de alta definición (es-MX). Muy expresiva y clara para novelas y ensayo.',
  },
  {
    id: 'Zephyr',
    name: 'Sofía',
    gender: 'female',
    accent: 'Argentina',
    tone: 'Alta · Serena',
    description: 'Voz neuronal de alta definición (es-AR). Cercana, íntima y fluida para relatos largos.',
  },
  {
    id: 'Camila',
    name: 'Camila',
    gender: 'female',
    accent: 'Colombia',
    tone: 'Suave y natural',
    description: 'Cadencia amable y limpia (es-CO), cómoda para escuchar durante horas sin fatiga.',
  },
  {
    id: 'Alba',
    name: 'Alba',
    gender: 'female',
    accent: 'España',
    tone: 'Íntima · Audiolibro',
    description: 'Voz cálida entrenada para novela larga (es-ES), gran rango expresivo y dicción cuidada.',
  },
  {
    id: 'Lucia',
    name: 'Lucía',
    gender: 'female',
    accent: 'España',
    tone: 'Muy expresiva',
    description: 'Entonación viva y natural (es-ES) con gran rango melódico para ficción y diálogo.',
  },
  {
    id: 'Esther',
    name: 'Esther',
    gender: 'female',
    accent: 'España',
    tone: 'Expresiva · Serena',
    description: 'Narración pausada y rica en matices (es-ES), ideal para lectura literaria sin prisa.',
  },
  {
    id: 'Angelina',
    name: 'Angelina',
    gender: 'female',
    accent: 'España',
    tone: 'Clara · Luminosa',
    description: 'Timbre brillante y ágil (es-ES) con excelente articulación y ritmo fluido.',
  },
  {
    id: 'Elena',
    name: 'Elena',
    gender: 'female',
    accent: 'España',
    tone: 'Clara y viva',
    description: 'Timbre luminoso y ágil (es-ES) con excelente dicción y ritmo editorial.',
  },
  {
    id: 'Valentina',
    name: 'Valentina',
    gender: 'female',
    accent: 'Argentina',
    tone: 'Grave y cálida',
    description: 'Contralto expresivo (es-AR) con matices profundos ideal para crónica y literatura.',
  },
  {
    id: 'Mariana',
    name: 'Mariana',
    gender: 'female',
    accent: 'México',
    tone: 'Alta · Ágil',
    description: 'Voz neuronal mexicana (es-MX) fresca y precisa para ensayo, estudio y lectura diaria.',
  },

  // === 10 VOCES MASCULINAS ===
  {
    id: 'Puck',
    name: 'Diego',
    gender: 'male',
    accent: 'España',
    tone: 'Clara y ágil',
    description: 'Entonación equilibrada y expresiva (es-ES) para no ficción, noticias y lectura fluida.',
  },
  {
    id: 'Nicolas',
    name: 'Nicolás',
    gender: 'male',
    accent: 'Colombia',
    tone: 'Grave y profunda',
    description: 'Voz masculina colombiana (es-CO) de tono profundo, sobria y reposada.',
  },
  {
    id: 'Bruno',
    name: 'Bruno',
    gender: 'male',
    accent: 'España',
    tone: 'Cercana · Natural',
    description: 'Voz conversacional entrenada para audiolibro (es-ES), relajada y nada robótica.',
  },
  {
    id: 'Rodrigo',
    name: 'Rodrigo',
    gender: 'male',
    accent: 'España',
    tone: 'Madura · Cálida',
    description: 'Timbre maduro y sereno de alta calidad (es-ES), ideal para ensayo y liderazgo.',
  },
  {
    id: 'Martin',
    name: 'Martín',
    gender: 'male',
    accent: 'España',
    tone: 'Documental · Grave',
    description: 'Voz profunda y pausada estilo documental (es-ES) para historia y ciencia.',
  },
  {
    id: 'Victor',
    name: 'Víctor',
    gender: 'male',
    accent: 'España',
    tone: 'Barítono cálido',
    description: 'Timbre grave y envolvente (es-ES) con gran naturalidad para cartas y narrativa.',
  },
  {
    id: 'Fenrir',
    name: 'Tomás',
    gender: 'male',
    accent: 'España',
    tone: 'Serena y firme',
    description: 'Dicción pausada con carácter (es-ES), muy natural en historia y clásicos.',
  },
  {
    id: 'Alvaro',
    name: 'Álvaro',
    gender: 'male',
    accent: 'España',
    tone: 'Alta · Sobria',
    description: 'Modelo neuronal de alta definición (es-ES) con lectura nítida y ritmo constante.',
  },
  {
    id: 'Emilio',
    name: 'Emilio',
    gender: 'male',
    accent: 'México',
    tone: 'Natural y serena',
    description: 'Voz mexicana cálida y pausada (es-MX), agradable para libros de ensayo y divulgación.',
  },
  {
    id: 'Gabriel',
    name: 'Gabriel',
    gender: 'male',
    accent: 'España',
    tone: 'Profunda y firme',
    description: 'Voz de locución con registro grave (es-ES) ideal para thrillers y crónicas extensas.',
  },
];

export const NARRATION_STYLES: { id: NarrationStyle; label: string; prompt: string }[] = [
  {
    id: 'literaria',
    label: 'Literaria',
    prompt: 'Narrador profesional de audiolibro literario, voz natural, cálida, clara y bien entonada, con pausas orgánicas en la puntuación.',
  },
  {
    id: 'serena',
    label: 'Pausada',
    prompt: 'Lectura calmada, íntima y serena, ideal para escuchar de noche, dicción suave y ritmo ligeramente más lento.',
  },
  {
    id: 'expresiva',
    label: 'Expresiva',
    prompt: 'Interpretación narrativa expresiva y cercana, diferenciando matices emocionales sin exagerar, dicción impecable.',
  },
];

export interface Chapter {
  id: string;
  title: string;
  paragraphs: string[];
  pageNumber?: number;
}

export interface Bookmark {
  id: string;
  bookId: string;
  chapterIndex: number;
  paragraphIndex: number;
  excerpt: string;
  note: string;
  createdAt: string;
}

export interface ReadingProgress {
  chapterIndex: number;
  paragraphIndex: number;
  percent: number;
  updatedAt: string;
  archivedFromContinue?: boolean;
  finished?: boolean;
}

export interface BookItem {
  id: string;
  title: string;
  subtitle?: string;
  author: string;
  narrator: string;
  format: BookFormat;
  language: string;
  genre: string;
  year: number;
  durationMinutes: number;
  pageCount?: number;
  synopsis: string;
  coverUrl?: string;
  coverCropClass?: string;
  coverAccent?: string;
  seriesName?: string;
  seriesIndex?: number;
  seriesTotal?: number;
  audience: AudienceRating;
  defaultVoice: VoiceId;
  tags: string[];
  isUserUpload?: boolean;
  hasOriginalPdf?: boolean;
  fileName?: string;
  addedAt: string;
  chapters: Chapter[];
}

export interface WishlistEntry {
  id: string;
  title: string;
  author: string;
  format: BookFormat;
  note: string;
  addedAt: string;
}

export interface ReaderSettings {
  fontSize: number;
  lineHeight: number;
  fontFamily: 'lora' | 'sans';
  voiceId: VoiceId;
  narrationStyle: NarrationStyle;
  playbackRate: number;
  autoScroll: boolean;
}

export interface SeriesGroup {
  name: string;
  books: BookItem[];
  completedCount: number;
  totalBooks: number;
  totalPlanned: number;
  progressPercent: number;
}
