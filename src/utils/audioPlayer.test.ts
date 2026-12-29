import test from 'node:test';
import assert from 'node:assert/strict';
import { isPlayAbortError, isValidWavHeader } from './audioPlayer';
import { base64ToArrayBuffer } from './audioClient';

test('isValidWavHeader validates RIFF/WAVE binary headers accurately', () => {
  const wav = new Uint8Array(64);
  wav.set(Buffer.from('RIFF'), 0);
  wav.set(Buffer.from('WAVE'), 8);
  assert.equal(isValidWavHeader(wav.buffer), true);

  const html = Buffer.from('<!doctype html><html><body>error page</body></html>');
  assert.equal(isValidWavHeader(html.buffer.slice(html.byteOffset, html.byteOffset + html.byteLength)), false);

  const tiny = new Uint8Array(24);
  assert.equal(isValidWavHeader(tiny.buffer), false);
});

test('base64ToArrayBuffer decodes base64 audio bytes accurately', () => {
  const input = Buffer.from('RIFF\x24\x00\x00\x00WAVE', 'binary');
  const buf = base64ToArrayBuffer(input.toString('base64'));
  assert.equal(buf.byteLength, input.length);
  assert.deepEqual(new Uint8Array(buf), new Uint8Array(input));
});

test('isPlayAbortError detects DOM AbortError safely', () => {
  assert.equal(isPlayAbortError({ name: 'AbortError' }), true);
  assert.equal(isPlayAbortError({ name: 'NotAllowedError' }), false);
  assert.equal(isPlayAbortError(null), false);
});
