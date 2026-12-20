import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addWord, removeWord, hasWord, parseWordList, normalizeWord } from '../src/lib/dictionary.js';

test('add, find and remove words case-insensitively', () => {
  let list = addWord([], 'Kubernetes');
  list = addWord(list, 'kubernetes');
  assert.deepEqual(list, ['Kubernetes']);
  assert.ok(hasWord(list, 'KUBERNETES'));
  assert.ok(hasWord(list, '"Kubernetes,"'));
  list = removeWord(list, 'kubernetes');
  assert.deepEqual(list, []);
});

test('normalizeWord strips surrounding punctuation', () => {
  assert.equal(normalizeWord('(Ollama).'), 'ollama');
});

test('parseWordList splits on newlines and commas and dedupes', () => {
  assert.deepEqual(parseWordList('Ollama, LanguageTool\nollama\n\n  QCD '), ['Ollama', 'LanguageTool', 'QCD']);
});
