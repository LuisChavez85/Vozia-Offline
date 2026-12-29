import assert from 'node:assert/strict';
import { test } from 'node:test';
import { VOICE_OPTIONS } from '../types.ts';
import { getVoiceLabel } from './audioEngine.ts';

test('VOICE_OPTIONS contains exactly 20 unique neural voices (10 female, 10 male) without Mateo', () => {
  assert.equal(VOICE_OPTIONS.length, 20);
  const ids = new Set(VOICE_OPTIONS.map((v) => v.id));
  assert.equal(ids.size, 20);
  assert.equal(VOICE_OPTIONS.filter((v) => v.gender === 'female').length, 10);
  assert.equal(VOICE_OPTIONS.filter((v) => v.gender === 'male').length, 10);
  assert.equal(VOICE_OPTIONS.some((v) => v.name === 'Mateo'), false);
  assert.equal(getVoiceLabel('Alba'), 'Alba');
  assert.equal(getVoiceLabel('Esther'), 'Esther');
  assert.equal(getVoiceLabel('Angelina'), 'Angelina');
  assert.equal(getVoiceLabel('Bruno'), 'Bruno');
  assert.equal(getVoiceLabel('Rodrigo'), 'Rodrigo');
  assert.equal(getVoiceLabel('Martin'), 'Martín');
});

test('VOICE_OPTIONS covers Mexico, Colombia, Argentina, and Spain cleanly', () => {
  const accents = new Set(VOICE_OPTIONS.map((v) => v.accent));
  assert.ok(accents.has('México'));
  assert.ok(accents.has('Colombia'));
  assert.ok(accents.has('Argentina'));
  assert.ok(accents.has('España'));
});
