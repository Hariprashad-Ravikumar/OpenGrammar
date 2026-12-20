import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRewriteMessages, cleanModelText, parseJsonAnswer, runTask, normalizeTone, normalizeFeedback, REWRITE_MODES, chat } from '../src/lib/ollama.js';
import { mergeSettings } from '../src/lib/settings.js';

const settings = mergeSettings();

function fakeOllama(content, check) {
  return async (url, init) => {
    if (check) check(url, JSON.parse(init.body));
    return { ok: true, status: 200, json: async () => ({ message: { role: 'assistant', content } }) };
  };
}

test('every rewrite mode builds a system and user message', () => {
  for (const mode of Object.keys(REWRITE_MODES)) {
    const msgs = buildRewriteMessages('hello', mode);
    assert.equal(msgs.length, 2);
    assert.equal(msgs[0].role, 'system');
    assert.match(msgs[1].content, /hello$/);
  }
});

test('cleanModelText removes chatty wrappers', () => {
  assert.equal(cleanModelText('Sure! Here is the rewritten text:\n"We shipped it."'), 'We shipped it.');
  assert.equal(cleanModelText('```\nWe shipped it.\n```'), 'We shipped it.');
  assert.equal(cleanModelText('We shipped it.'), 'We shipped it.');
});

test('parseJsonAnswer tolerates text around JSON', () => {
  assert.deepEqual(parseJsonAnswer('Here you go: {"a": 1} thanks'), { a: 1 });
  assert.equal(parseJsonAnswer('nope'), null);
});

test('rewrite task calls /api/chat with the model and returns clean text', async () => {
  const res = await runTask(settings, 'rewrite', { text: 'we was late', mode: 'formal' }, {
    fetchImpl: fakeOllama('Here is the edited text: We were late.', (url, body) => {
      assert.equal(url, 'http://localhost:11434/api/chat');
      assert.equal(body.model, 'llama3.2:3b');
      assert.equal(body.stream, false);
      assert.equal(body.format, undefined);
    }),
  });
  assert.deepEqual(res, { text: 'We were late.' });
});

test('tone task asks for JSON and normalises it', async () => {
  const res = await runTask(settings, 'tone', { text: 'Thanks so much!' }, {
    fetchImpl: fakeOllama('{"tones":[{"name":"Friendly","score":1.4},"Appreciative"],"formality":"INFORMAL","summary":"Warm.","suggestions":["a","b","c","d"]}', (url, body) => {
      assert.equal(body.format, 'json');
    }),
  });
  assert.deepEqual(res.data.tones, [{ name: 'Friendly', score: 1 }, { name: 'Appreciative', score: 0.5 }]);
  assert.equal(res.data.formality, 'informal');
  assert.equal(res.data.suggestions.length, 3);
});

test('feedback items get offsets into the text', () => {
  const text = 'The results is good.';
  const fb = normalizeFeedback({ overall: 'ok', items: [{ quote: 'results is', problem: 'agreement', suggestion: 'results are' }] }, text);
  assert.equal(fb.items[0].offset, 4);
});

test('normalizeTone survives junk', () => {
  assert.deepEqual(normalizeTone(null), { tones: [], formality: 'neutral', audience: '', summary: '', suggestions: [] });
});

test('helpful errors for a refused origin or a missing model', async () => {
  await assert.rejects(chat(settings, [], { fetchImpl: async () => ({ ok: false, status: 403 }) }), /OLLAMA_ORIGINS/);
  await assert.rejects(chat(settings, [], { fetchImpl: async () => ({ ok: false, status: 404 }) }), /ollama pull llama3.2:3b/);
});

test('unknown task is rejected', async () => {
  await assert.rejects(runTask(settings, 'plagiarism', {}), /Unknown AI task/);
});
