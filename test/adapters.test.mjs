/* global document */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><body></body>', { pretendToBeVisual: true });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.Node = dom.window.Node;
globalThis.getComputedStyle = dom.window.getComputedStyle;
globalThis.InputEvent = dom.window.InputEvent;

const { buildTextModel, offsetToPosition, positionToOffset, findEditableRoot, TextControlAdapter } = await import('../src/content/adapters.js');
const { mergeSettings } = await import('../src/lib/settings.js');

function html(markup) {
  const div = document.createElement('div');
  div.innerHTML = markup;
  document.body.appendChild(div);
  return div;
}

test('text model joins blocks with newlines and maps offsets both ways', () => {
  const root = html('<p>Hello <b>wrold</b>.</p><p>Second line<br>third</p>');
  const model = buildTextModel(root);
  assert.equal(model.text, 'Hello wrold.\nSecond line\nthird');
  const start = model.text.indexOf('wrold');
  const pos = offsetToPosition(model, start);
  assert.equal(pos.node.nodeValue, 'wrold');
  assert.equal(pos.offset, 0);
  assert.equal(positionToOffset(model, pos.node, 2), start + 2);
  const third = model.text.indexOf('third');
  assert.equal(offsetToPosition(model, third).node.nodeValue, 'third');
});

test('text model skips our own UI and non-editable islands', () => {
  const root = html('<div>Keep this <span contenteditable="false">not this</span> and this</div>');
  const model = buildTextModel(root, (n) => n.getAttribute('contenteditable') === 'false');
  assert.equal(model.text, 'Keep this  and this\n'.trimEnd());
});

test('positionToOffset handles element positions', () => {
  const root = html('<p>One</p><p>Two</p>');
  const model = buildTextModel(root);
  assert.equal(positionToOffset(model, root, 1), model.text.indexOf('Two'));
  assert.equal(positionToOffset(model, root, 2), model.text.length);
});

test('findEditableRoot picks fields and skips code editors and opt-outs', () => {
  const s = mergeSettings({ minFieldHeight: 0 });
  const box = html('<textarea id="t"></textarea><input id="i" type="text"><div class="cm-editor"><div id="cm" contenteditable="true"></div></div><textarea id="off" data-opengrammar="off"></textarea><textarea id="nospell" spellcheck="false"></textarea><input id="pw" type="password">');
  const $ = (id) => box.querySelector('#' + id);
  assert.equal(findEditableRoot($('t'), s), $('t'));
  assert.equal(findEditableRoot($('i'), s), null);
  assert.equal(findEditableRoot($('i'), { ...s, checkSingleLineInputs: true }), $('i'));
  assert.equal(findEditableRoot($('pw'), { ...s, checkSingleLineInputs: true }), null);
  assert.equal(findEditableRoot($('cm'), s), null);
  assert.equal(findEditableRoot($('off'), s), null);
  assert.equal(findEditableRoot($('nospell'), s), null);
  assert.equal(findEditableRoot($('nospell'), { ...s, respectSpellcheckOff: false }), $('nospell'));
});

test('textarea adapter replaces a range and fires input', () => {
  const ta = document.createElement('textarea');
  ta.value = 'I has a cat';
  document.body.appendChild(ta);
  let fired = 0;
  ta.addEventListener('input', () => fired++);
  const a = new TextControlAdapter(ta);
  a.replaceRange(2, 5, 'have');
  assert.equal(ta.value, 'I have a cat');
  assert.equal(fired, 1);
  a.destroy();
});
