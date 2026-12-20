import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeTone, readingEase, syllableCount } from '../src/lib/tone.js';

test('casual text reads as informal', () => {
  const t = analyzeTone("hey guys, gonna be late lol, it's super busy!!");
  assert.equal(t.formalityLabel, 'Informal');
  assert.ok(t.tones.some((x) => x.name === 'Casual'));
});

test('formal text reads as formal', () => {
  const t = analyzeTone('Dear Dr. Smith, I respectfully request an extension. Furthermore, the data are therefore incomplete. Sincerely, Hari');
  assert.equal(t.formalityLabel, 'Formal');
});

test('empty text is neutral', () => {
  const t = analyzeTone('');
  assert.equal(t.words, 0);
  assert.equal(t.formalityLabel, 'Neutral');
});

test('unsure wording is picked up', () => {
  const t = analyzeTone('I think maybe we could perhaps try it, probably.');
  assert.equal(t.tones[0].name, 'Unsure');
});

test('syllables and reading ease behave sensibly', () => {
  assert.equal(syllableCount('cat'), 1);
  assert.equal(syllableCount('table'), 2);
  assert.ok(readingEase('The cat sat on the mat.') > readingEase('Notwithstanding considerable methodological heterogeneity, investigators characterised multidimensional relationships.'));
  assert.equal(readingEase(''), null);
});
