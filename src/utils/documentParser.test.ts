import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {
  parseEpubBytes,
  parsePlainTextContent,
  stripHtmlToParagraphs,
} from './documentParser';

test('stripHtmlToParagraphs deduplicates heading when first paragraph matches title', () => {
  const res = stripHtmlToParagraphs(
    '<html><head><title>x</title></head><body><h1>Capítulo Uno</h1><p>El alba llegó despacio.</p></body></html>'
  );
  assert.equal(res.title, 'Capítulo Uno');
  assert.deepEqual(res.paragraphs, ['El alba llegó despacio.']);
});

test('parseEpubBytes handles single quotes, namespaced OPF tags, and URL-encoded chapter paths', async () => {
  const zip = new JSZip();
  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0"?><container version="1.0"><rootfiles><rootfile full-path='OEBPS/content.opf'/></rootfiles></container>`
  );
  zip.file(
    'OEBPS/content.opf',
    `<opf:package xmlns:opf="http://www.idpf.org/2007/opf" xmlns:dc="http://purl.org/dc/elements/1.1/">
      <opf:metadata><dc:title>Novela de prueba</dc:title><dc:creator>Ana Ruiz</dc:creator></opf:metadata>
      <opf:manifest>
        <opf:item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
        <opf:item media-type="application/xhtml+xml" href="cap%201.xhtml" id="c1"/>
      </opf:manifest>
      <opf:spine><opf:itemref idref="nav"/><opf:itemref idref="c1"/></opf:spine>
    </opf:package>`
  );
  zip.file('OEBPS/nav.xhtml', '<html><body><nav>Índice</nav></body></html>');
  zip.file(
    'OEBPS/cap 1.xhtml',
    '<html><body><h2>Inicio</h2><p>Primera línea del libro.</p><p>Segunda línea del libro.</p></body></html>'
  );

  const buf = await zip.generateAsync({ type: 'uint8array' });
  const parsed = await parseEpubBytes(buf, 'novela_prueba.epub');

  assert.equal(parsed.title, 'Novela de prueba');
  assert.equal(parsed.author, 'Ana Ruiz');
  assert.equal(parsed.format, 'epub');
  assert.equal(parsed.chapters.length, 1);
  assert.equal(parsed.chapters[0].title, 'Inicio');
  assert.deepEqual(parsed.chapters[0].paragraphs, [
    'Primera línea del libro.',
    'Segunda línea del libro.',
  ]);
});

test('parseEpubBytes detects DRM encryption clearly in Spanish', async () => {
  const zip = new JSZip();
  zip.file(
    'META-INF/encryption.xml',
    '<encryption><EncryptedData><CipherData><CipherReference URI="OEBPS/ch1.xhtml"/></CipherData></EncryptedData></encryption>'
  );
  zip.file('META-INF/container.xml', '<container/>');
  const buf = await zip.generateAsync({ type: 'uint8array' });

  await assert.rejects(() => parseEpubBytes(buf, 'protegido.epub'), /DRM/i);
});

test('parsePlainTextContent splits markdown and chapter headings cleanly', () => {
  const txt = `Capítulo 1: Llegada\n\nCaminó hasta el muelle.\n\nCapítulo 2: Partida\n\nEl viento cambió al anochecer.`;
  const parsed = parsePlainTextContent(txt, 'cuaderno.txt');
  assert.equal(parsed.chapters.length, 2);
  assert.equal(parsed.chapters[0].title, 'Capítulo 1: Llegada');
  assert.equal(parsed.chapters[1].title, 'Capítulo 2: Partida');
});

test('validateEpubZipSafety blocks excessive entries and oversized XHTML', async () => {
  const { validateEpubZipSafety } = await import('./documentParser');
  const zip = new JSZip();
  zip.file('OEBPS/ch1.xhtml', '<html><body>' + 'a'.repeat(500) + '</body></html>');
  zip.file('OEBPS/ch2.xhtml', '<html><body>hola</body></html>');
  const loaded = await JSZip.loadAsync(await zip.generateAsync({ type: 'uint8array' }));

  assert.throws(
    () =>
      validateEpubZipSafety(loaded, {
        maxEntries: 1,
        maxUncompressedBytes: 1024 * 1024,
        maxEntryTextBytes: 1024 * 1024,
      }),
    /demasiados elementos/i
  );

  assert.throws(
    () =>
      validateEpubZipSafety(loaded, {
        maxEntries: 100,
        maxUncompressedBytes: 1024 * 1024,
        maxEntryTextBytes: 100,
      }),
    /demasiado grande/i
  );
});

test('parseDocxBytes extracts metadata, splits headings into chapters, and ignores deleted changes', async () => {
  const { parseDocxBytes, detectDocumentKind, stripRtfToText } = await import('./documentParser');
  const zip = new JSZip();
  zip.file(
    'docProps/core.xml',
    `<?xml version="1.0"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Informe Editorial</dc:title><dc:creator>Luis Gómez</dc:creator></cp:coreProperties>`
  );
  zip.file(
    'word/document.xml',
    `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
      <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Introducción</w:t></w:r></w:p>
      <w:p><w:r><w:t>Primer párrafo del documento Word </w:t></w:r><w:del><w:r><w:delText>borrado</w:delText></w:r></w:del><w:r><w:t>con acentos &amp; comillas.</w:t></w:r></w:p>
      <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Conclusión</w:t></w:r></w:p>
      <w:p><w:r><w:t>Cierre final listo para escucharse en voz alta.</w:t></w:r></w:p>
    </w:body></w:document>`
  );

  const buf = await zip.generateAsync({ type: 'uint8array' });
  const parsed = await parseDocxBytes(buf, 'informe.docx');

  assert.equal(parsed.format, 'doc');
  assert.equal(parsed.title, 'Informe Editorial');
  assert.equal(parsed.author, 'Luis Gómez');
  assert.equal(parsed.chapters.length, 2);
  assert.equal(parsed.chapters[0].title, 'Introducción');
  assert.equal(parsed.chapters[0].paragraphs[0], 'Primer párrafo del documento Word con acentos & comillas.');
  assert.equal(parsed.chapters[1].title, 'Conclusión');

  assert.equal(detectDocumentKind({ name: 'acta.doc', type: 'application/msword' } as File), 'doc');
  assert.equal(detectDocumentKind({ name: 'libro.docx', type: '' } as File), 'docx');
  assert.match(stripRtfToText('{\\rtf1\\ansi Hola \\par Mundo.}'), /Hola[\s\S]*Mundo\./);
});
