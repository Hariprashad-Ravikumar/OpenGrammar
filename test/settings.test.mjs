import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, mergeSettings, isSiteEnabled } from '../src/lib/settings.js';

test('mergeSettings keeps defaults and overrides known keys only', () => {
  const s = mergeSettings({ ollamaModel: 'qwen2.5:3b', bogus: 1, rules: { passiveVoice: false, oxfordComma: 'require', nope: true } });
  assert.equal(s.ollamaModel, 'qwen2.5:3b');
  assert.equal(s.rules.passiveVoice, false);
  assert.equal(s.rules.oxfordComma, 'require');
  assert.equal(s.rules.wordyPhrases, true);
  assert.equal('bogus' in s, false);
  assert.equal('nope' in s.rules, false);
});

test('mergeSettings rejects bad enum values and trims URLs', () => {
  const s = mergeSettings({ citationStyle: 'harvard', languageToolUrl: 'http://localhost:8081/', rules: { oxfordComma: 'sometimes' } });
  assert.equal(s.citationStyle, 'apa');
  assert.equal(s.rules.oxfordComma, 'off');
  assert.equal(s.languageToolUrl, 'http://localhost:8081');
});

test('defaults are frozen and merge does not mutate them', () => {
  mergeSettings({ rules: { hedging: false } });
  assert.equal(DEFAULT_SETTINGS.rules.hedging, true);
});

test('isSiteEnabled honours the master switch and disabled sites', () => {
  const s = mergeSettings({ disabledSites: ['example.com'] });
  assert.equal(isSiteEnabled(s, 'mail.example.com'), false);
  assert.equal(isSiteEnabled(s, 'example.org'), true);
  assert.equal(isSiteEnabled({ ...s, enabled: false }, 'example.org'), false);
});
