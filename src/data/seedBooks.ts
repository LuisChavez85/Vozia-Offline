import type { BookItem, Bookmark, ReadingProgress, WishlistEntry } from '../types';

export const HERO_IMAGE = '/src/assets/images/hero_editorial_library_1798481777003.jpg';

export const SEED_BOOKS: BookItem[] = [
  {
    id: 'sombra-del-archivo',
    title: 'La sombra del archivo',
    subtitle: 'Cuadernos de un bibliotecario olvidado',
    author: 'Elena Valdés',
    narrator: 'Clara',
    format: 'audiobook',
    language: 'es',
    genre: 'Ficción literaria',
    year: 2025,
    durationMinutes: 428,
    synopsis:
      'Cuando el último conservador de un claustro gallego hereda siete volúmenes sin firma, descubre un registro minucioso de conversaciones que nadie recuerda haber tenido. Una novela serena sobre la memoria, el silencio y las palabras que sobreviven a quienes las escribieron.',
    coverUrl: '/src/assets/images/cover_sombra_archivo_1798481778954.jpg',
    coverCropClass: 'scale-[1.22]',
    coverAccent: '#1B4332',
    seriesName: 'Crónicas del Claustro',
    seriesIndex: 1,
    seriesTotal: 3,
    audience: 'adult',
    defaultVoice: 'Kore',
    tags: ['literatura', 'misterio', 'memoria'],
    addedAt: '2026-12-24T12:00:00Z',
    chapters: [
      {
        id: 'sa-1',
        title: 'Capítulo I · La llave del ala norte',
        paragraphs: [
          'La lluvia llevaba tres días golpeando los arcos de piedra sin prisa, como si supiera que dentro del archivo el tiempo se mide en estaciones y no en horas. Alonso abrió la verja con la llave de hierro tibio que el antiguo bibliotecario había dejado sobre el atril.',
          'Al cruzar el umbral lo recibió un aroma antiguo y sereno: papel de algodón, cera de abeja y madera húmeda de castaño. Ninguna lámpara permanecía encendida, pero una claridad pálida entraba por el claustro cubierto de hiedra y dibujaba rectángulos suaves sobre el suelo.',
          'Sobre la mesa central descansaba un legajo atado con cinta de lino oscuro. No llevaba título ni fecha, solo una breve línea trazada con tinta ferrogálica: «Todo lo que olvidamos busca un lector que lo nombre antes del invierno».',
        ],
      },
      {
        id: 'sa-2',
        title: 'Capítulo II · Márgenes a lápiz',
        paragraphs: [
          'Durante la primera semana, Alonso catalogó cada tomo con la disciplina meticulosa que le habían enseñado en Madrid. Sin embargo, al llegar al cuarto volumen advirtió una caligrafía menuda en los márgenes interiores, casi invisible si no se inclinaba la página hacia la ventana.',
          'No eran correcciones ni citas eruditas. Eran pequeños recuerdos cotidianos escritos por tres manos distintas a lo largo de sesenta años: la hora exacta en que floreció el cerezo del patio, el nombre de un viajero perdido en la niebla y una promesa hecha junto al río.',
          'Comprendió entonces que el archivo no había sido levantado para conservar únicamente libros cerrados, sino para guardar el murmullo de quienes se detuvieron un instante a escucharlos.',
        ],
      },
    ],
  },
  {
    id: 'cartas-del-sur',
    title: 'Cartas desde el faro del sur',
    subtitle: 'Correspondencia marítima (1952–1968)',
    author: 'Elena Valdés',
    narrator: 'Víctor',
    format: 'epub',
    language: 'es',
    genre: 'Epistolar',
    year: 2026,
    durationMinutes: 265,
    synopsis:
      'A través de dieciséis años de cartas enviadas desde un cabo atlántico, dos hermanos reconstruyen el vínculo que la distancia y las mareas intentaron borrar. Un retrato íntimo sobre la paciencia y el oficio de observar el horizonte.',
    coverUrl: '/src/assets/images/cover_cartas_sur_1798481778165.jpg',
    coverCropClass: 'scale-[1.15]',
    coverAccent: '#2C3E50',
    seriesName: 'Crónicas del Claustro',
    seriesIndex: 2,
    seriesTotal: 3,
    audience: 'adult',
    defaultVoice: 'Victor',
    tags: ['mar', 'cartas', 'historia'],
    addedAt: '2026-12-22T10:30:00Z',
    chapters: [
      {
        id: 'cs-1',
        title: 'Carta I · Noviembre sobre la bahía',
        paragraphs: [
          'Querida Isabel: te escribo mientras el viento del norte limpia el cristal de la linterna. El mar lleva toda la tarde de un color pizarra que recuerda al paño de nuestro padre los domingos de invierno.',
          'Me preguntas si no pesa demasiado el silencio de esta punta de roca. Al principio uno confunde la calma con la ausencia, pero al cabo de unos meses el oído aprende a distinguir el ritmo de las olas según cambia la marea.',
          'Ayer encontré en el cajón del escritorio el compás de latón que creíamos perdido. Lo dejé junto al mapa de la ría por si decides volver antes de primavera.',
        ],
      },
      {
        id: 'cs-2',
        title: 'Carta II · El regreso del velero blanco',
        paragraphs: [
          'Esta mañana divisamos la vela mayor cruzando la línea de niebla poco después del alba. El cartero me confirmó que la correspondencia de diciembre ya espera en el muelle de la villa.',
          'He aprendido a cocinar el pan con menos prisa y a leer dos páginas cada noche antes de revisar el giro de la lente. Cuando todo funciona como debe, la luz gira sin hacer ruido alguno.',
        ],
      },
    ],
  },
  {
    id: 'botanica-del-silencio',
    title: 'Botánica del silencio',
    subtitle: 'Notas sobre jardines interiores y plantas de sombra',
    author: 'Marta Peñalver',
    narrator: 'Sofía',
    format: 'pdf',
    language: 'es',
    genre: 'Ensayo',
    year: 2024,
    durationMinutes: 192,
    pageCount: 184,
    synopsis:
      'Un ensayo luminoso que recorre la relación entre las plantas de hoja perenne, la arquitectura doméstica y la atención serena. Escrito con precisión de naturalista y calidez de cronista.',
    coverUrl: '/src/assets/images/cover_botanica_silencio_1798481778090.jpg',
    coverCropClass: 'scale-100',
    coverAccent: '#556B2F',
    audience: 'adult',
    defaultVoice: 'Zephyr',
    tags: ['naturaleza', 'ensayo', 'calma'],
    addedAt: '2026-12-20T09:15:00Z',
    chapters: [
      {
        id: 'bs-1',
        title: 'I · Elogio de la luz oblicua',
        paragraphs: [
          'Casi todos los manuales de jardinería comienzan celebrando el sol de mediodía, pero las especies más longevas de una casa prosperan gracias a una luz más modesta: la que entra de soslayo entre dos cortinas de lino.',
          'Una rama de olivo dispuesta en un frasco de vidrio antiguo no exige ceremonia. Apenas necesita agua fresca y una superficie de piedra donde proyectar su sombra cambiante a lo largo de la tarde.',
          'Observar el crecimiento lento de una hoja enseña una forma distinta de medir los días, ajena a la urgencia continua de las pantallas.',
        ],
        },
      {
        id: 'bs-2',
        title: 'II · El tiempo de las raíces',
        paragraphs: [
          'Lo esencial de un jardín ocurre siempre bajo la superficie, allí donde no alcanza la mirada. Quien trasplanta con demasiada frecuencia impide que la planta reconozca su nuevo hogar.',
          'Del mismo modo, la lectura atenta pide quietud: volver sobre una frase hermosa hasta que su cadencia eche raíz en la memoria.',
        ],
      },
    ],
  },
  {
    id: 'atlas-de-las-estrellas',
    title: 'Atlas de las estrellas quietas',
    subtitle: 'Historia breve de la orientación nocturna',
    author: 'Julián Mercader',
    narrator: 'Diego',
    format: 'audiobook',
    language: 'es',
    genre: 'Divulgación',
    year: 2025,
    durationMinutes: 318,
    synopsis:
      'Desde los astrolabios medievales de latón hasta los observatorios de altura, este recorrido explica cómo la humanidad aprendió a leer el cielo para orientarse en tierra y en alta mar.',
    coverUrl: '/src/assets/images/cover_atlas_estrellas_1798481778331.jpg',
    coverCropClass: 'scale-100',
    coverAccent: '#2B2B2B',
    seriesName: 'Biblioteca del Observatorio',
    seriesIndex: 1,
    seriesTotal: 2,
    audience: 'adult',
    defaultVoice: 'Puck',
    tags: ['astronomía', 'historia', 'ciencia'],
    addedAt: '2026-12-18T16:40:00Z',
    chapters: [
      {
        id: 'ae-1',
        title: 'Capítulo I · El peso del latón',
        paragraphs: [
          'Sostener un astrolabio de hace cinco siglos produce una impresión inmediata: no parece un objeto frágil de museo, sino una brújula de bolsillo pensada para resistir el viento de cubierta.',
          'En sus círculos grabados con buril convivían el cielo de invierno y el de verano. Bastaba alinear una estrella conocida con la alidada para averiguar la hora exacta sin necesidad de reloj mecánico.',
          'Cada ciudad poseía su propia lámina metálica, tallada según su latitud, recordándonos que el horizonte cambia ligeramente con cada paso hacia el norte o hacia el sur.',
        ],
      },
      {
        id: 'ae-2',
        title: 'Capítulo II · Nombres árabes y mapas de tinta',
        paragraphs: [
          'Muchas de las estrellas más brillantes conservan hoy los nombres que les dieron los astrónomos de Córdoba, Toledo y Bagdad. Son palabras que viajan a través de los siglos sin pedir permiso.',
          'Cuando miramos una constelación despejada, observamos al mismo tiempo una cartografía física y un archivo colectivo de la imaginación humana.',
        ],
      },
    ],
  },
  {
    id: 'arquitectura-del-tiempo',
    title: 'La arquitectura del tiempo',
    subtitle: 'Espacios diseñados para detener la prisa',
    author: 'Inés Salgado',
    narrator: 'Tomás',
    format: 'pdf',
    language: 'es',
    genre: 'Arquitectura',
    year: 2026,
    durationMinutes: 236,
    pageCount: 212,
    synopsis:
      'Escaleras de travertino, patios silenciosos y bibliotecas bañadas por cenitales. Un paseo riguroso por las proporciones que convierten un edificio en un refugio habitable.',
    coverUrl: '/src/assets/images/cover_arquitectura_tiempo_1798481781075.jpg',
    coverCropClass: 'scale-[1.2]',
    coverAccent: '#785A3A',
    seriesName: 'Biblioteca del Observatorio',
    seriesIndex: 2,
    seriesTotal: 2,
    audience: 'adult',
    defaultVoice: 'Fenrir',
    tags: ['arquitectura', 'diseño', 'ensayo'],
    addedAt: '2026-12-15T11:00:00Z',
    chapters: [
      {
        id: 'at-1',
        title: 'I · El giro de la escalera',
        paragraphs: [
          'Una escalera helicoidal no se limita a unir dos pisos; obliga al cuerpo a describir una curva suave que desacelera el paso y prepara la mirada para lo que aguarda arriba.',
          'Cuando la luz desciende por un óculo cenital, cada peldaño de piedra travertino registra la hora con una precisión más amable que la de un cronómetro.',
        ],
      },
      {
        id: 'at-2',
        title: 'II · La proporción del silencio',
        paragraphs: [
          'Las mejores salas de lectura comparten una virtud invisible: absorben el ruido sobrante sin ahogar la voz humana. Madera sin barniz brillante, alfombras de lana y muros gruesos hacen el resto.',
        ],
      },
    ],
  },
  {
    id: 'reloj-de-arena-azul',
    title: 'El reloj de arena azul',
    subtitle: 'Cuentos para escuchar antes de dormir',
    author: 'Nicolás Herrera',
    narrator: 'Sofía',
    format: 'epub',
    language: 'es',
    genre: 'Infantil y juvenil',
    year: 2025,
    durationMinutes: 64,
    synopsis:
      'Una colección de relatos serenos protagonizados por una gaviota curiosa, un relojero de nubes y una linterna de bolsillo. Pensado para acompañar la hora del descanso con imaginación y calma.',
    coverAccent: '#1E3A5F',
    audience: 'kids',
    defaultVoice: 'Zephyr',
    tags: ['infantil', 'cuentos', 'noche'],
    addedAt: '2026-12-12T18:00:00Z',
    chapters: [
      {
        id: 'ra-1',
        title: 'Cuento I · La gaviota que coleccionaba botones',
        paragraphs: [
          'En un pueblo blanco junto al puerto vivía una gaviota llamada Brisa que no coleccionaba caracolas ni monedas, sino botones de nácar perdidos por los marineros.',
          'Cada tarde los ordenaba por tamaño sobre el tejado del mercado, y cuando el sol se escondía detrás del monte, brillaban igual que un puñado de estrellas recién lavadas.',
          'Los niños del puerto aseguraban que quien encontraba un botón azul podía pedir un deseo silencioso antes de cerrar la ventana.',
        ],
      },
      {
        id: 'ra-2',
        title: 'Cuento II · El taller del viento tranquilo',
        paragraphs: [
          'En lo alto del faro, cuando todos ya dormían, un relojero diminuto daba cuerda al reloj de arena azul que medía la duración de los sueños bonitos.',
          'Cada grano caía tan despacio que nunca despertaba a nadie, ni siquiera al gato gris que roncaba sobre el alféizar.',
        ],
      },
    ],
  },
];

export const SEED_PROGRESS: Record<string, ReadingProgress> = {
  'sombra-del-archivo': {
    chapterIndex: 0,
    paragraphIndex: 1,
    percent: 33,
    updatedAt: '2026-12-28T09:10:00Z',
  },
  'cartas-del-sur': {
    chapterIndex: 0,
    paragraphIndex: 0,
    percent: 20,
    updatedAt: '2026-12-27T21:15:00Z',
  },
  'botanica-del-silencio': {
    chapterIndex: 1,
    paragraphIndex: 1,
    percent: 100,
    finished: true,
    updatedAt: '2026-12-25T19:30:00Z',
  },
};

export const SEED_BOOKMARKS: Bookmark[] = [
  {
    id: 'bm-1',
    bookId: 'sombra-del-archivo',
    chapterIndex: 0,
    paragraphIndex: 2,
    excerpt: '«Todo lo que olvidamos busca un lector que lo nombre antes del invierno».',
    note: 'Frase central del primer capítulo para retomar después.',
    createdAt: '2026-12-27T18:20:00Z',
  },
];

export const SEED_WISHLIST: WishlistEntry[] = [
  {
    id: 'wl-1',
    title: 'Memorias de una librería de puerto',
    author: 'Clara Montes',
    format: 'audiobook',
    note: 'Preferible en voz femenina pausada.',
    addedAt: '2026-12-20T14:00:00Z',
  },
  {
    id: 'wl-2',
    title: 'Historia tipográfica del siglo XX',
    author: 'Andrés Ferrer',
    format: 'pdf',
    note: 'Edición ilustrada para leer con calma.',
    addedAt: '2026-12-23T11:30:00Z',
  },
];
