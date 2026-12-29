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
