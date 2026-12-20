// Adapters give every kind of editable field the same small interface:
//   getText(), getSelection(), replaceRange(start, end, text), rectsForRange(start, end),
//   offsetFromPoint(x, y), visibleRect(), destroy()
// Offsets are UTF-16 indexes into getText(), the same units LanguageTool uses.

const CODE_EDITOR_SELECTOR = '.CodeMirror, .cm-editor, .cm-content, .monaco-editor, .ace_editor, .ProseMirror-code, pre[contenteditable]';
const BLOCK_TAGS = new Set(['ADDRESS', 'ARTICLE', 'ASIDE', 'BLOCKQUOTE', 'DD', 'DIV', 'DL', 'DT', 'FIELDSET', 'FIGCAPTION', 'FIGURE', 'FOOTER', 'FORM', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'HEADER', 'HR', 'LI', 'MAIN', 'NAV', 'OL', 'P', 'PRE', 'SECTION', 'TABLE', 'TR', 'UL']);
const SINGLE_LINE_TYPES = new Set(['text', 'search', '']);

/** Return the element OpenGrammar should attach to, or null. */
export function findEditableRoot(target, settings) {
  if (!target || target.nodeType !== 1) return null;
  let el = target;
  if (el.isContentEditable) {
    while (el.parentElement && el.parentElement.isContentEditable) el = el.parentElement;
  } else if (el.tagName === 'TEXTAREA') {
    if (el.readOnly || el.disabled) return null;
  } else if (el.tagName === 'INPUT') {
    if (!settings.checkSingleLineInputs) return null;
    if (!SINGLE_LINE_TYPES.has((el.getAttribute('type') || '').toLowerCase())) return null;
    if (el.readOnly || el.disabled) return null;
  } else {
    return null;
  }
  if (el.closest('[data-opengrammar="off"]')) return null;
  if (el.closest(CODE_EDITOR_SELECTOR)) return null;
  if (settings.respectSpellcheckOff !== false && el.getAttribute('spellcheck') === 'false') return null;
  const rect = el.getBoundingClientRect();
  if (el.tagName !== 'INPUT' && rect.height < (settings.minFieldHeight || 0)) return null;
  return el;
}

export function createAdapter(el) {
  if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') return new TextControlAdapter(el);
  return new ContentEditableAdapter(el);
}

function insertWithUndo(text) {
  // execCommand keeps the browser's undo stack and fires the events frameworks listen to.
  if (typeof document.execCommand !== 'function') return false;
  try {
    if (text === '') return document.execCommand('delete', false);
    return document.execCommand('insertText', false, text);
  } catch {
    return false;
  }
}

function clipRect(el) {
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  const bl = parseFloat(cs.borderLeftWidth) || 0;
  const bt = parseFloat(cs.borderTopWidth) || 0;
  return { left: r.left + bl, top: r.top + bt, width: el.clientWidth, height: el.clientHeight };
}

const MIRROR_PROPS = [
  'boxSizing', 'width', 'height', 'overflowX', 'overflowY', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth',
  'borderLeftWidth', 'borderStyle', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'fontStyle',
  'fontVariant', 'fontWeight', 'fontStretch', 'fontSize', 'fontSizeAdjust', 'lineHeight', 'fontFamily',
  'fontFeatureSettings', 'fontKerning', 'textAlign', 'textTransform', 'textIndent', 'textDecoration',
  'letterSpacing', 'wordSpacing', 'tabSize', 'MozTabSize', 'direction', 'writingMode',
];

export class TextControlAdapter {
  constructor(el) {
    this.el = el;
    this.kind = el.tagName === 'INPUT' ? 'input' : 'textarea';
    this.mirror = null;
  }

  getText() {
    return this.el.value;
  }

  getSelection() {
    return { start: this.el.selectionStart ?? 0, end: this.el.selectionEnd ?? 0 };
  }

  replaceRange(start, end, text) {
    const el = this.el;
    el.focus({ preventScroll: true });
    el.setSelectionRange(start, end);
    if (!insertWithUndo(text) || el.value.slice(start, start + text.length) !== text) {
      el.setRangeText(text, start, end, 'end');
      el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertReplacementText', data: text }));
    }
  }

  ensureMirror() {
    if (!this.mirror) {
      this.mirror = document.createElement('div');
      this.mirror.setAttribute('data-opengrammar-mirror', '');
      this.mirror.setAttribute('aria-hidden', 'true');
      document.documentElement.appendChild(this.mirror);
    }
    const m = this.mirror;
    const cs = getComputedStyle(this.el);
    for (const p of MIRROR_PROPS) m.style[p] = cs[p];
    const r = this.el.getBoundingClientRect();
    Object.assign(m.style, {
      position: 'fixed',
      left: `${r.left}px`,
      top: `${r.top}px`,
      width: `${r.width}px`,
      height: `${r.height}px`,
      boxSizing: 'border-box',
      visibility: 'hidden',
      pointerEvents: 'none',
      overflow: 'hidden',
      borderColor: 'transparent',
      whiteSpace: this.kind === 'input' ? 'pre' : 'pre-wrap',
      overflowWrap: this.kind === 'input' ? 'normal' : 'break-word',
      zIndex: '-1',
      margin: '0',
    });
    // The real field may show a scrollbar; keep the text box the same width.
    const scrollbar = this.el.offsetWidth - this.el.clientWidth - (parseFloat(cs.borderLeftWidth) || 0) - (parseFloat(cs.borderRightWidth) || 0);
    m.style.paddingRight = `${(parseFloat(cs.paddingRight) || 0) + Math.max(0, scrollbar)}px`;
    return m;
  }

  /** Viewport rects for each range: [[DOMRect...], ...] in the same order as `ranges`. */
  rectsForRanges(ranges) {
    const m = this.ensureMirror();
    const text = this.getText();
    m.textContent = '';
    const sorted = ranges.map((r, i) => ({ ...r, i })).sort((a, b) => a.start - b.start);
    const spans = new Array(ranges.length);
    let pos = 0;
    for (const r of sorted) {
      if (r.start < pos) {
        spans[r.i] = null;
        continue;
      }
      m.appendChild(document.createTextNode(text.slice(pos, r.start)));
      const span = document.createElement('span');
      span.textContent = text.slice(r.start, r.end) || '\u200b';
      m.appendChild(span);
      spans[r.i] = span;
      pos = r.end;
    }
    m.appendChild(document.createTextNode(text.slice(pos) + '\u200b'));
    m.scrollTop = this.el.scrollTop;
    m.scrollLeft = this.el.scrollLeft;
    return spans.map((s) => (s ? Array.from(s.getClientRects()) : []));
  }

  rectsForRange(start, end) {
    return this.rectsForRanges([{ start, end }])[0];
  }

  visibleRect() {
    return clipRect(this.el);
  }

  destroy() {
    if (this.mirror) this.mirror.remove();
    this.mirror = null;
  }
}

/**
 * Builds a flat text model of a contenteditable element. Block boundaries and <br>
 * become "\n" so sentences do not run together.
 */
export function buildTextModel(root, skip = () => false) {
  const segments = [];
  let text = '';
  let pendingBreak = false;
  // A block boundary becomes "\n", but only once real content follows it.
  const flush = () => {
    if (pendingBreak && text.length && !text.endsWith('\n')) text += '\n';
    pendingBreak = false;
  };
  const walk = (node) => {
    if (node.nodeType === 3) {
      const value = node.nodeValue;
      if (value) {
        flush();
        segments.push({ node, start: text.length, end: text.length + value.length });
        text += value;
      }
      return;
    }
    if (node.nodeType !== 1 || skip(node)) return;
    const tag = node.tagName;
    if (tag === 'BR') {
      flush();
      text += '\n';
      return;
    }
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEMPLATE') return;
    const block = BLOCK_TAGS.has(tag);
    if (block) pendingBreak = true;
    for (const child of node.childNodes) walk(child);
    if (block) pendingBreak = true;
  };
  for (const child of root.childNodes) walk(child);
  return { text, segments };
}

/**
 * Map a text offset to a DOM position. At a boundary between two text nodes,
 * "forward" picks the start of the next node (for a range start) and "backward"
 * the end of the previous one (for a range end).
 */
export function offsetToPosition(model, offset, bias = 'forward') {
  const { segments } = model;
  const hit =
    bias === 'forward'
      ? segments.find((s) => offset >= s.start && offset < s.end) || segments.find((s) => offset === s.end)
      : segments.find((s) => offset > s.start && offset <= s.end) || segments.find((s) => offset === s.start);
  if (hit) return { node: hit.node, offset: offset - hit.start };
  // Inside a virtual newline: snap to the next real text.
  const next = segments.find((s) => s.start >= offset);
  if (next) return { node: next.node, offset: 0 };
  const last = segments[segments.length - 1];
  return last ? { node: last.node, offset: last.node.nodeValue.length } : null;
}

/** Map a DOM position back to a text offset. */
export function positionToOffset(model, node, offset) {
  if (node.nodeType === 3) {
    const seg = model.segments.find((s) => s.node === node);
    if (seg) return seg.start + Math.min(offset, seg.end - seg.start);
  }
  // Element position: find the first text node at or after the child index.
  const child = node.childNodes && node.childNodes[offset];
  if (!child) {
    // Position after the last child: the end of the last text inside this node.
    let end = null;
    for (const seg of model.segments) if (node.contains(seg.node)) end = seg.end;
    if (end !== null) return end;
  }
  const anchor = child || node;
  for (const seg of model.segments) {
    const rel = anchor.compareDocumentPosition(seg.node);
    if (seg.node === anchor || rel & Node.DOCUMENT_POSITION_FOLLOWING || rel & Node.DOCUMENT_POSITION_CONTAINED_BY) {
      return seg.start;
    }
  }
  return model.text.length;
}

export class ContentEditableAdapter {
  constructor(el) {
    this.el = el;
    this.kind = 'contenteditable';
    this.model = null;
  }

  refresh() {
    this.model = buildTextModel(this.el, (n) => n.hasAttribute && (n.hasAttribute('data-opengrammar-host') || n.getAttribute('contenteditable') === 'false'));
    return this.model;
  }

  getText() {
    return this.refresh().text;
  }

  rangeFor(start, end) {
    const model = this.model || this.refresh();
    const a = offsetToPosition(model, start);
    const b = offsetToPosition(model, end, end > start ? 'backward' : 'forward');
    if (!a || !b) return null;
    const range = document.createRange();
    range.setStart(a.node, a.offset);
    range.setEnd(b.node, b.offset);
    return range;
  }

  getSelection() {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return { start: 0, end: 0 };
    const r = sel.getRangeAt(0);
    if (!this.el.contains(r.startContainer)) return { start: 0, end: 0 };
    const model = this.refresh();
    return { start: positionToOffset(model, r.startContainer, r.startOffset), end: positionToOffset(model, r.endContainer, r.endOffset) };
  }

  replaceRange(start, end, text) {
    this.refresh();
    const range = this.rangeFor(start, end);
    if (!range) return;
    this.el.focus({ preventScroll: true });
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    if (!insertWithUndo(text)) {
      range.deleteContents();
      if (text) range.insertNode(document.createTextNode(text));
      this.el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertReplacementText', data: text }));
    }
  }

  rectsForRanges(ranges) {
    this.refresh();
    return ranges.map(({ start, end }) => {
      const range = this.rangeFor(start, end);
      return range ? Array.from(range.getClientRects()).filter((r) => r.width > 0 || r.height > 0) : [];
    });
  }

  rectsForRange(start, end) {
    return this.rectsForRanges([{ start, end }])[0];
  }

  visibleRect() {
    return clipRect(this.el);
  }

  destroy() {
    this.model = null;
  }
}
