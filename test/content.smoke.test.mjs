/* global document */
// Loads the real content script in jsdom with a fake chrome API and a canned
// LanguageTool answer, then drives it the way a user would.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { parseCheckResponse } from '../src/lib/languagetool.js';
import { mergeSettings } from '../src/lib/settings.js';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/lt-check.json', import.meta.url), 'utf8'));
const fixtureText = readFileSync(new URL('./fixtures/lt-check.txt', import.meta.url), 'utf8');

const dom = new JSDOM('<!doctype html><body><textarea id="t" style="height:120px"></textarea></body>', { pretendToBeVisual: true, url: 'https://example.com/' });
const w = dom.window;
for (const k of ['window', 'document', 'location', 'navigator', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame', 'InputEvent', 'Node', 'innerWidth', 'innerHeight']) {
  Object.defineProperty(globalThis, k, { value: k === 'window' ? w : typeof w[k] === 'function' ? w[k].bind(w) : w[k], configurable: true, writable: true });
}
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };

const sent = [];
const store = { sync: { settings: { minFieldHeight: 0 } }, local: {} }; // jsdom has no layout, so every field is 0px tall
globalThis.chrome = {
  storage: {
    sync: { get: async () => ({ settings: store.sync.settings }), set: async (v) => Object.assign(store.sync, v) },
    local: { get: async () => ({ dictionary: store.local.dictionary }), set: async (v) => Object.assign(store.local, v) },
    onChanged: { addListener() {} },
  },
  runtime: {
    lastError: undefined,
    getURL: (p) => p,
    onMessage: { addListener() {} },
    sendMessage(msg, cb) {
      sent.push(msg);
      setTimeout(() => {
        if (msg.type === 'check') cb({ issues: parseCheckResponse(fixture, msg.text, mergeSettings()) });
        else if (msg.type === 'status') cb({ status: { languageTool: { ok: true }, ollama: { ok: false } } });
        else if (msg.type === 'ai') cb({ result: { text: 'They are going to receive the package tomorrow.' } });
        else cb({ error: 'unexpected' });
      }, 5);
    },
  },
};

const { app } = await import('../src/content/main.js');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('checks a textarea, shows a count and fixes everything from the panel', async () => {
  await wait(20);
  const ta = document.getElementById('t');
  ta.value = fixtureText;
  ta.focus();
  ta.dispatchEvent(new w.FocusEvent('focusin', { bubbles: true }));
  await wait(150);

  assert.ok(sent.some((m) => m.type === 'check' && m.text === fixtureText), 'sent text to LanguageTool');
  const originals = app.session.issues.map((i) => i.original);
  for (const word of ['recieve', 'the the', 'tomorow']) assert.ok(originals.includes(word), `${word} flagged`);
  assert.ok(app.session.issues.some((i) => i.kind === 'passive'), 'local passive-voice check ran');

  const root = document.querySelector('opengrammar-root').shadowRoot;
  await wait(40);
  const badge = root.querySelector('.badge');
  assert.equal(badge.textContent, String(app.session.issues.length));

  badge.click();
  const fixAll = [...root.querySelectorAll('.panel button')].find((b) => /^Fix \d+ correctness/.test(b.textContent));
  assert.ok(fixAll, 'panel offers to fix correctness issues');
  fixAll.click();
  assert.equal(ta.value, 'Their going to receive the package tomorrow, and it was delivered by the courier.');
});

test('adding a word to the dictionary hides it', async () => {
  const ta = document.getElementById('t');
  ta.value = 'Ollamma is great.';
  ta.dispatchEvent(new w.InputEvent('input', { bubbles: true }));
  app.session.lt = [{ id: 'x', source: 'languagetool', offset: 0, length: 7, original: 'Ollamma', category: 'correctness', kind: 'spelling', title: 'Spelling', message: '', replacements: ['Llama'], ruleId: 'MORFOLOGIK_RULE_EN_US' }];
  app.session.recompute();
  assert.equal(app.session.issues.filter((i) => i.kind === 'spelling').length, 1);
  await app.addWord('ollamma');
  assert.equal(app.session.issues.filter((i) => i.kind === 'spelling').length, 0);
  assert.deepEqual(store.local.dictionary, ['ollamma']);
});

test('a rewrite from the panel replaces the selection', async () => {
  const ta = document.getElementById('t');
  ta.value = 'Their going to recieve it.';
  ta.dispatchEvent(new w.InputEvent('input', { bubbles: true }));
  ta.setSelectionRange(0, ta.value.length);
  app.ui.openPanel('rewrite');
  const root = document.querySelector('opengrammar-root').shadowRoot;
  const chip = [...root.querySelectorAll('.chip')].find((c) => c.textContent === 'Formal');
  chip.click();
  await wait(30);
  const replace = [...root.querySelectorAll('.panel button')].find((b) => b.textContent === 'Replace');
  assert.ok(replace, 'shows the rewrite with a Replace button');
  replace.click();
  assert.equal(ta.value, 'They are going to receive the package tomorrow.');
  assert.ok(sent.some((m) => m.type === 'ai' && m.task === 'rewrite' && m.payload.mode === 'formal'));
});

test('a rewrite works on the current text after the text changed with the panel open', async () => {
  const ta = document.getElementById('t');
  const set = (v) => { ta.value = v; ta.setSelectionRange(v.length, v.length); ta.dispatchEvent(new w.InputEvent('input', { bubbles: true })); };
  set('I will recieve it.');
  app.ui.openPanel('review');
  set('I will receive it.');
  const root = document.querySelector('opengrammar-root').shadowRoot;
  [...root.querySelectorAll('.tab')].find((b) => b.textContent === 'Rewrite').click();
  [...root.querySelectorAll('.chip')].find((c) => c.textContent === 'Formal').click();
  await wait(30);
  [...root.querySelectorAll('.panel button')].find((b) => b.textContent === 'Replace').click();
  assert.equal(ta.value, 'They are going to receive the package tomorrow.');
});

test('a background check that finishes during a rewrite does not lose it', async () => {
  const ta = document.getElementById('t');
  const text = 'I will receive it.';
  ta.value = text;
  ta.setSelectionRange(text.length, text.length);
  ta.dispatchEvent(new w.InputEvent('input', { bubbles: true }));
  app.ui.openPanel('rewrite');
  const root = document.querySelector('opengrammar-root').shadowRoot;
  [...root.querySelectorAll('.chip')].find((c) => c.textContent === 'Formal').click();
  app.session.recompute();
  await wait(30);
  const replace = [...root.querySelectorAll('.panel button')].find((b) => b.textContent === 'Replace');
  assert.ok(replace, 'the rewrite still arrives');
  replace.click();
  assert.equal(ta.value, 'They are going to receive the package tomorrow.');
});

test('stale replacements are refused', () => {
  const ta = document.getElementById('t');
  ta.value = 'abc def';
  ta.dispatchEvent(new w.InputEvent('input', { bubbles: true }));
  assert.equal(app.replaceChecked(0, 3, 'xyz', 'nope'), false);
  assert.equal(ta.value, 'abc def');
});
