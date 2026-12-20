import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findPassiveVoice, findWordyPhrases, findLongSentences, findHedges, findOxfordComma, runStyleRules } from '../src/lib/style-rules.js';
import { applyReplacement } from '../src/lib/text.js';

test('passive voice: catches regular and irregular participles', () => {
  const text = 'The report was written by the team. The bugs were fixed quickly. The cake is eaten.';
  const found = findPassiveVoice(text).map((i) => i.original);
  assert.deepEqual(found, ['was written', 'were fixed', 'is eaten']);
});

test('passive voice: ignores common adjectives like "tired" unless "by" follows', () => {
  assert.deepEqual(findPassiveVoice('I am tired. She was interested in physics.'), []);
  assert.equal(findPassiveVoice('She was surprised by the result.').length, 1);
});

test('wordy phrases suggest a shorter form that keeps capitalisation', () => {
  const text = 'In order to win, we met prior to the game.';
  const issues = findWordyPhrases(text);
  assert.deepEqual(issues.map((i) => [i.original, i.replacements[0]]), [['In order to', 'To'], ['prior to', 'before']]);
  let out = text;
  for (const i of issues.slice().reverse()) out = applyReplacement(out, i.offset, i.offset + i.length, i.replacements[0]);
  assert.equal(out, 'To win, we met before the game.');
});

test('a phrase that should go entirely takes its trailing space with it', () => {
  const text = 'It is important to note that the test passed.';
  const [i] = findWordyPhrases(text);
  assert.equal(applyReplacement(text, i.offset, i.offset + i.length, i.replacements[0]), 'the test passed.');
});

test('wordy phrases do not match inside other words', () => {
  assert.deepEqual(findWordyPhrases('The prior tomatoes.'), []);
});

test('long sentences are flagged above the limit', () => {
  const long = Array.from({ length: 40 }, (_, k) => `word${k}`).join(' ') + '.';
  const issues = findLongSentences(`Short one. ${long}`, 35);
  assert.equal(issues.length, 1);
  assert.match(issues[0].message, /40 words/);
  assert.equal(issues[0].offset, 11);
});

test('hedges are flagged with a removal suggestion', () => {
  const issues = findHedges('I think we should ship it. Maybe tomorrow.');
  assert.deepEqual(issues.map((i) => i.original), ['I think ', 'Maybe ']);
});

test('oxford comma: require mode suggests adding one', () => {
  const text = 'We bought apples, pears and plums.';
  const [i] = findOxfordComma(text, 'require');
  assert.equal(i.original, 'pears');
  assert.equal(applyReplacement(text, i.offset, i.offset + i.length, i.replacements[0]), 'We bought apples, pears, and plums.');
});

test('oxford comma: avoid mode suggests removing it', () => {
  const text = 'We bought apples, pears, and plums.';
  const [i] = findOxfordComma(text, 'avoid');
  assert.equal(applyReplacement(text, i.offset, i.offset + i.length, i.replacements[0]), 'We bought apples, pears and plums.');
});

test('oxford comma: off mode finds nothing', () => {
  assert.deepEqual(findOxfordComma('a, b and c', 'off'), []);
});

test('runStyleRules honours toggles and disabled rule ids', () => {
  const text = 'In order to test, the code was written by me. I think it works.';
  assert.ok(runStyleRules(text, {}).length >= 3);
  const none = runStyleRules(text, { passiveVoice: false, wordyPhrases: false, hedging: false, longSentences: false });
  assert.deepEqual(none, []);
  const noPassive = runStyleRules(text, { disabledRuleIds: ['OG_PASSIVE'] });
  assert.ok(noPassive.every((i) => i.kind !== 'passive'));
});

test('every local issue points at the text it describes', () => {
  const text = 'Due to the fact that it was raining, the game was cancelled, postponed and moved. I guess that is fine.';
  for (const i of runStyleRules(text, { oxfordComma: 'require' })) {
    assert.equal(text.slice(i.offset, i.offset + i.length), i.original, i.ruleId);
  }
});
