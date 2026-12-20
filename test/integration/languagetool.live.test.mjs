// Runs against a real LanguageTool server. Skipped unless LT_URL is set, for example:
//   LT_URL=http://localhost:8081 npm run test:integration
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkText, ping } from '../../src/lib/languagetool.js';
import { mergeSettings } from '../../src/lib/settings.js';

const url = process.env.LT_URL;

test('live LanguageTool finds spelling and repeated words', { skip: !url && 'LT_URL not set' }, async () => {
  const settings = mergeSettings({ languageToolUrl: url, language: 'en-US' });
  const status = await ping(settings);
  assert.ok(status.languages > 0);
  const text = 'I will recieve the the parcel tomorow.';
  const { issues } = await checkText(text, settings);
  const originals = issues.map((i) => i.original);
  assert.ok(originals.includes('recieve'), originals.join(', '));
  assert.ok(originals.includes('tomorow'), originals.join(', '));
  assert.ok(originals.includes('the the'), originals.join(', '));
});
