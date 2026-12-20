import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCheckParams, classifyMatch, parseCheckResponse, checkText } from '../src/lib/languagetool.js';
import { mergeSettings } from '../src/lib/settings.js';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/lt-check.json', import.meta.url), 'utf8'));
const text = readFileSync(new URL('./fixtures/lt-check.txt', import.meta.url), 'utf8');

test('buildCheckParams maps rule toggles to LanguageTool parameters', () => {
  const s = mergeSettings({ rules: { spelling: false, punctuation: false, disabledRuleIds: ['EN_QUOTES'] } });
  const p = buildCheckParams('Hello', s);
  assert.equal(p.get('text'), 'Hello');
  assert.equal(p.get('language'), 'auto');
  assert.equal(p.get('preferredVariants'), 'en-US');
  assert.equal(p.get('disabledCategories'), 'TYPOS,PUNCTUATION,TYPOGRAPHY');
  assert.equal(p.get('disabledRules'), 'EN_QUOTES');
});

test('buildCheckParams sends no preferredVariants for a fixed language', () => {
  const p = buildCheckParams('Hi', mergeSettings({ language: 'en-GB' }));
  assert.equal(p.get('language'), 'en-GB');
  assert.equal(p.has('preferredVariants'), false);
});

test('classifyMatch buckets common categories', () => {
  assert.deepEqual(classifyMatch({ rule: { issueType: 'misspelling', category: { id: 'TYPOS' } } }), { category: 'correctness', kind: 'spelling' });
  assert.deepEqual(classifyMatch({ rule: { issueType: 'grammar', category: { id: 'CONFUSED_WORDS' } } }), { category: 'correctness', kind: 'confused' });
  assert.deepEqual(classifyMatch({ rule: { issueType: 'typographical', category: { id: 'PUNCTUATION' } } }), { category: 'correctness', kind: 'punctuation' });
  assert.deepEqual(classifyMatch({ rule: { issueType: 'style', category: { id: 'REDUNDANCY' } } }), { category: 'style', kind: 'style' });
  assert.deepEqual(classifyMatch({ rule: { issueType: 'grammar', category: { id: 'GRAMMAR' } } }), { category: 'correctness', kind: 'grammar' });
});

test('parseCheckResponse reads a real LanguageTool 6.6 answer', () => {
  const issues = parseCheckResponse(fixture, text, mergeSettings());
  const byRule = Object.fromEntries(issues.map((i) => [i.original, i]));
  assert.equal(byRule.recieve.kind, 'spelling');
  assert.equal(byRule.recieve.replacements[0], 'receive');
  assert.equal(byRule.tomorow.replacements[0], 'tomorrow');
  assert.equal(byRule['the the'].kind, 'grammar');
  for (const i of issues) assert.equal(text.slice(i.offset, i.offset + i.length), i.original);
});

test('parseCheckResponse skips matches outside the text', () => {
  const issues = parseCheckResponse({ matches: [{ offset: 50, length: 3, rule: {} }] }, 'short', {});
  assert.deepEqual(issues, []);
});

test('checkText posts form data and parses the reply', async () => {
  let seen;
  const fakeFetch = async (url, init) => {
    seen = { url, init };
    return { ok: true, json: async () => fixture };
  };
  const res = await checkText(text, mergeSettings(), fakeFetch);
  assert.equal(seen.url, 'http://localhost:8081/v2/check');
  assert.equal(seen.init.method, 'POST');
  assert.match(seen.init.body, /^text=/);
  assert.equal(res.issues.length, fixture.matches.length);
});

test('checkText reports a server error', async () => {
  const fakeFetch = async () => ({ ok: false, status: 500 });
  await assert.rejects(checkText('x', mergeSettings(), fakeFetch), /500/);
});
