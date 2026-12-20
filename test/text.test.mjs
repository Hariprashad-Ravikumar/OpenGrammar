import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyReplacement, diffRegion, rebaseIssues, sentenceAt, splitSentences, countWords, matchCase } from '../src/lib/text.js';

test('applyReplacement swaps a range', () => {
  assert.equal(applyReplacement('I has a cat', 2, 5, 'have'), 'I have a cat');
});

test('diffRegion finds a single edit', () => {
  assert.deepEqual(diffRegion('hello world', 'hello big world'), { start: 6, oldEnd: 6, newEnd: 10 });
  assert.deepEqual(diffRegion('abc', 'abc'), { start: 3, oldEnd: 3, newEnd: 3 });
});

test('rebaseIssues shifts issues after an edit and drops touched ones', () => {
  const oldText = 'Teh cat sat on teh mat';
  const issues = [
    { offset: 0, length: 3 },
    { offset: 15, length: 3 },
  ];
  const newText = 'Teh big cat sat on teh mat';
  const out = rebaseIssues(issues, oldText, newText);
  assert.deepEqual(out, [
    { offset: 0, length: 3 },
    { offset: 19, length: 3 },
  ]);
});

test('rebaseIssues drops an issue when the user keeps typing that word', () => {
  const out = rebaseIssues([{ offset: 0, length: 3 }], 'Teh cat', 'Tehx cat');
  assert.deepEqual(out, []);
});

test('rebaseIssues drops an issue the edit lands inside', () => {
  const out = rebaseIssues([{ offset: 4, length: 3 }], 'the cta sat', 'the cat sat');
  assert.deepEqual(out, []);
});

test('sentenceAt and splitSentences', () => {
  const text = 'First one. Second one here! Third?';
  assert.deepEqual(sentenceAt(text, 13), { start: 11, end: 27, text: 'Second one here!' });
  assert.deepEqual(
    splitSentences(text).map((s) => s.text),
    ['First one.', 'Second one here!', 'Third?'],
  );
  const s = splitSentences(text)[2];
  assert.equal(text.slice(s.start, s.end), 'Third?');
});

test('countWords counts contractions as one word', () => {
  assert.equal(countWords("It's a well-known test, isn't it?"), 6);
  assert.equal(countWords(''), 0);
});

test('matchCase keeps a leading capital', () => {
  assert.equal(matchCase('Teh', 'the'), 'The');
  assert.equal(matchCase('teh', 'the'), 'the');
});
