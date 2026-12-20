import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeIssues, dismissKey, countByCategory, writingScore } from '../src/lib/issues.js';

const sp = { offset: 0, length: 4, original: 'Teh', category: 'correctness', kind: 'spelling', ruleId: 'MORFOLOGIK_RULE_EN_US' };
const passive = { offset: 2, length: 10, original: 'h was done', category: 'clarity', kind: 'passive', ruleId: 'OG_PASSIVE' };
const later = { offset: 20, length: 3, original: 'foo', category: 'style', kind: 'hedge', ruleId: 'OG_HEDGE' };
const long = { offset: 0, length: 30, original: 'x', category: 'clarity', kind: 'long', ruleId: 'OG_LONG' };

test('higher priority issues win overlaps; sentence-level ones are kept apart', () => {
  const out = mergeIssues([passive, sp, later, long]);
  assert.deepEqual(out.filter((i) => i.inline).map((i) => i.ruleId), ['MORFOLOGIK_RULE_EN_US', 'OG_HEDGE']);
  assert.equal(out.find((i) => i.kind === 'long').inline, false);
});

test('personal dictionary hides spelling issues only', () => {
  const out = mergeIssues([sp, passive], { dictionary: ['teh'] });
  assert.deepEqual(out.map((i) => i.kind), ['passive']);
});

test('dismissed and disabled issues are dropped', () => {
  assert.deepEqual(mergeIssues([sp], { dismissed: new Set([dismissKey(sp)]) }), []);
  assert.deepEqual(mergeIssues([later], { disabledRuleIds: ['OG_HEDGE'] }), []);
});

test('counts and score', () => {
  assert.deepEqual(countByCategory([sp, passive, later]), { correctness: 1, clarity: 1, style: 1 });
  assert.equal(writingScore([], 100), 100);
  assert.ok(writingScore([sp, sp, sp], 50) < writingScore([later], 50));
  assert.equal(writingScore([sp], 0), 100);
});
