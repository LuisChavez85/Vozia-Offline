import assert from 'node:assert/strict';
import { test } from 'node:test';
import { VOICE_OPTIONS } from '../types.ts';
import {
  formatCooldownLabel,
  getVoiceLabel,
  parseRetryDelaySeconds,
} from './audioEngine.ts';

test('parseRetryDelaySeconds parses hours, minutes, and seconds from 429 message', () => {
  assert.equal(
    parseRetryDelaySeconds('Please retry in 1h31m48s or upgrade your tier.'),
    3600 + 31 * 60 + 48
  );
  assert.equal(parseRetryDelaySeconds('Please retry in 42.5s'), 43);
  assert.equal(parseRetryDelaySeconds('Rate limit exceeded'), 60);
});

test('formatCooldownLabel formats human-readable Spanish wait labels', () => {
  assert.equal(formatCooldownLabel(35), '35 s');
  assert.equal(formatCooldownLabel(125), '3 min');
  assert.equal(formatCooldownLabel(5508), '1 h 32 min');
});

test('VOICE_OPTIONS contains exactly 14 unique neural voices (7 female, 7 male) without Mateo', () => {
  assert.equal(VOICE_OPTIONS.length, 14);
  const ids = new Set(VOICE_OPTIONS.map((v) => v.id));
  assert.equal(ids.size, 14);
  assert.equal(VOICE_OPTIONS.filter((v) => v.gender === 'female').length, 7);
  assert.equal(VOICE_OPTIONS.filter((v) => v.gender === 'male').length, 7);
  assert.equal(VOICE_OPTIONS.some((v) => v.name === 'Mateo'), false);
  assert.equal(getVoiceLabel('Camila'), 'Camila');
  assert.equal(getVoiceLabel('Victor'), 'Víctor');
});
