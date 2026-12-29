import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSentenceWindows,
  getActiveSentenceIndex,
  getSentenceIndexFromCharIndex,
  splitIntoSentences,
} from './readingHighlight';

test('splitIntoSentences separates Spanish sentences without breaking abbreviations', () => {
  const text =
    'El Sr. Alonso abrió la puerta. ¿Qué había detrás? Nadie lo sabía todavía… ¡Qué silencio!';
  const sentences = splitIntoSentences(text);
  assert.equal(sentences.length, 4);
  assert.equal(sentences[0], 'El Sr. Alonso abrió la puerta.');
  assert.equal(sentences[1], '¿Qué había detrás?');
  assert.equal(sentences[2], 'Nadie lo sabía todavía…');
  assert.equal(sentences[3], '¡Qué silencio!');
});

test('computeSentenceWindows spans cleanly from 0 to 1', () => {
  const windows = computeSentenceWindows(['Primera oración corta.', 'Segunda oración bastante más larga para ponderar el tiempo.']);
  assert.equal(windows.length, 2);
  assert.equal(windows[0].startRatio, 0);
  assert.equal(windows[1].endRatio, 1);
  assert.ok(windows[0].endRatio < 0.45);
});

test('getActiveSentenceIndex tracks progress ratio accurately', () => {
  const windows = computeSentenceWindows([
    'Uno dos tres cuatro cinco.',
    'Seis siete ocho nueve diez.',
  ]);
  assert.equal(getActiveSentenceIndex(windows, 0), 0);
  assert.equal(getActiveSentenceIndex(windows, 0.2), 0);
  assert.equal(getActiveSentenceIndex(windows, 0.8), 1);
  assert.equal(getActiveSentenceIndex(windows, 1.0), 1);
});

test('getSentenceIndexFromCharIndex maps speechSynthesis charIndex to active sentence', () => {
  const sentences = ['Primera frase.', 'Segunda frase más larga.'];
  assert.equal(getSentenceIndexFromCharIndex(sentences, 3), 0);
  assert.equal(getSentenceIndexFromCharIndex(sentences, 18), 1);
  assert.equal(getSentenceIndexFromCharIndex(sentences, 999), 1);
});
