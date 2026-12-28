// The assistant panel: review all suggestions, rewrite, read the tone, and draft text.

import { h, clear, clamp } from './dom.js';
import { COLORS } from './styles.js';
import { countByCategory, writingScore } from '../lib/issues.js';
import { analyzeTone, readingEase } from '../lib/tone.js';
import { countWords, sentenceAt } from '../lib/text.js';

const MODES = [
  ['improve', 'Improve'],
  ['shorter', 'Shorter'],
  ['clearer', 'Clearer'],
  ['simplify', 'Simpler'],
  ['expand', 'Longer'],
  ['formal', 'Formal'],
  ['casual', 'Casual'],
  ['friendly', 'Friendly'],
  ['confident', 'Confident'],
  ['academic', 'Academic'],
  ['technical', 'Technical'],
  ['professional', 'Professional'],
  ['active', 'Active voice'],
];

const TABS = [
  ['review', 'Review'],
  ['rewrite', 'Rewrite'],
  ['tone', 'Tone'],
  ['write', 'Write'],
];

export class Panel {
  constructor(app, ui) {
    this.app = app;
    this.ui = ui;
    this.tab = 'review';
    this.isOpen = false;
    this.el = h('div', { class: 'panel', role: 'dialog', 'aria-label': 'OpenGrammar', style: { display: 'none' } });
    this.el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.close();
    });
    this.target = null; // { start, end, text } captured when the panel opens
  }

  open(tab) {
    this.isOpen = true;
    this.captureTarget();
    this.tab = tab || (this.target && this.target.selection ? 'rewrite' : 'review');
    this.el.style.display = '';
    this.refresh();
    this.position();
  }

  captureTarget() {
    const s = this.app.session;
    if (!s) return;
    const sel = s.adapter.getSelection();
    const text = s.adapter.getText();
    this.target = sel.end > sel.start ? { start: sel.start, end: sel.end, text: text.slice(sel.start, sel.end), selection: true } : { start: 0, end: text.length, text, selection: false };
  }

  /** The text can change while the panel is open, for example after "Fix all". Work on what is there now. */
  syncTarget() {
    const s = this.app.session;
    const t = this.target;
    if (!s || !t) return;
    const text = s.adapter.getText();
    if (text.slice(t.start, t.end) !== t.text || (!t.selection && t.end !== text.length)) this.captureTarget();
  }

  close() {
    this.isOpen = false;
    this.el.style.display = 'none';
  }

  position() {
    const s = this.app.session;
    if (!s) return;
    const vr = s.adapter.visibleRect();
    const w = 360;
    const ph = this.el.offsetHeight || 400;
    // Prefer the right side of the field, then below it, then the left, then overlap.
    let left = vr.left + vr.width + 10;
    let top = vr.top;
    if (left + w > innerWidth - 8) {
      if (vr.top + vr.height + 10 + ph <= innerHeight - 8) {
        left = vr.left + vr.width - w;
        top = vr.top + vr.height + 10;
      } else if (vr.left - w - 10 >= 8) {
        left = vr.left - w - 10;
      } else {
        left = vr.left + vr.width - w;
      }
    }
    if (top + ph > innerHeight - 8) top = innerHeight - ph - 8;
    this.el.style.left = `${clamp(left, 8, innerWidth - w - 8)}px`;
    this.el.style.top = `${clamp(top, 8, innerHeight - 100)}px`;
  }

  /**
   * Called when a background check or a server ping finishes. Only the review tab shows check results.
   * Redrawing another tab would throw away a rewrite that is on its way or a request being typed.
   */
  update() {
    if (!this.isOpen) return;
    const before = this.target;
    this.syncTarget();
    if (this.tab === 'review' || (this.tab === 'tone' && this.target !== before)) return this.refresh();
    const footer = this.el.querySelector('.pf');
    if (footer) footer.replaceWith(this.renderFooter());
  }

  refresh() {
    if (!this.isOpen) return;
    this.syncTarget();
    clear(this.el);
    const head = h('div', { class: 'ph' }, h('span', { class: 'logo' }, 'OG'), h('span', { class: 'brand' }, 'OpenGrammar'), h('button', { class: 'x', type: 'button', 'aria-label': 'Close', onclick: () => this.close() }, '×'));
    const tabs = h('div', { class: 'tabs', role: 'tablist' });
    for (const [id, label] of TABS) {
      tabs.appendChild(h('button', { class: `tab${this.tab === id ? ' on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(this.tab === id), onclick: () => { this.tab = id; this.refresh(); } }, label));
    }
    const body = h('div', { class: 'pb' });
    if (this.tab === 'review') this.renderReview(body);
    if (this.tab === 'rewrite') this.renderRewrite(body);
    if (this.tab === 'tone') this.renderTone(body);
    if (this.tab === 'write') this.renderWrite(body);
    this.el.append(head, tabs, body, this.renderFooter());
  }

  renderFooter() {
    const st = this.app.status || {};
    const lt = st.languageTool;
    const ol = st.ollama;
    return h(
      'div',
      { class: 'pf' },
      h('span', {}, 'LanguageTool: ', lt ? h('b', { class: lt.ok ? 'ok' : 'bad' }, lt.ok ? 'connected' : 'not reachable') : 'checking…'),
      h('span', {}, 'AI: ', ol ? h('b', { class: ol.ok ? 'ok' : 'bad' }, ol.ok ? this.app.settings.ollamaModel : 'not reachable') : 'checking…'),
      h('button', { class: 'link', type: 'button', onclick: () => this.app.openOptions() }, 'Settings'),
    );
  }

  // ---- Review ----
  renderReview(body) {
    const s = this.app.session;
    if (!s) return;
    if (s.status === 'offline') {
      body.appendChild(
        h('div', { class: 'item' },
          h('b', {}, 'LanguageTool is not reachable'),
          h('div', { class: 'msg' }, `OpenGrammar expects a LanguageTool server at ${this.app.settings.languageToolUrl}. Start it with "docker compose up -d" from the OpenGrammar folder, or change the address in Settings. Style checks below still work.`),
          s.error ? h('div', { class: 'err' }, s.error) : null,
        ),
      );
    }
    const text = s.adapter.getText();
    const words = countWords(text);
    const counts = countByCategory(s.issues);
    const score = writingScore(s.issues, words);
    const ringColor = score >= 85 ? '#1f9d63' : score >= 65 ? '#f59e0b' : COLORS.correctness;
    body.appendChild(
      h('div', { class: 'score' },
        h('div', { class: 'ring', style: { border: `4px solid ${ringColor}` } }, String(score)),
        h('div', {},
          h('div', {}, h('b', {}, `${s.issues.length} suggestion${s.issues.length === 1 ? '' : 's'}`), h('span', { class: 'muted' }, ` · ${words} words`)),
          h('div', { class: 'counts' },
            h('span', {}, h('span', { class: 'dot correctness', style: { display: 'inline-block' } }), ` Correctness ${counts.correctness}`),
            h('span', {}, h('span', { class: 'dot clarity', style: { display: 'inline-block' } }), ` Clarity ${counts.clarity}`),
            h('span', {}, h('span', { class: 'dot style', style: { display: 'inline-block' } }), ` Style ${counts.style}`),
          ),
        ),
      ),
    );
    const fixable = s.issues.filter((i) => i.category === 'correctness' && i.replacements && i.replacements.length && i.inline);
    if (fixable.length > 1) {
      body.appendChild(h('div', { class: 'row', style: { marginBottom: '10px' } }, h('button', { class: 'btn primary', type: 'button', onclick: () => { this.app.applyAll(fixable); } }, `Fix ${fixable.length} correctness issues`)));
    }
    if (!s.issues.length && s.status !== 'offline') body.appendChild(h('div', { class: 'muted' }, s.status === 'checking' ? 'Checking…' : 'Nothing to fix here.'));
    for (const issue of s.issues) {
      const item = h('div', { class: 'item' });
      item.appendChild(h('div', { class: 'head' }, h('span', { class: `dot ${issue.category}` }), h('span', { class: 'title' }, issue.title)));
      const row = h('div', { class: 'row' });
      if (issue.kind !== 'long' && issue.original.trim()) row.appendChild(h('span', { class: 'old' }, truncate(issue.original.trim(), 40)));
      for (const r of (issue.replacements || []).slice(0, 3)) {
        row.appendChild(h('button', { class: `rep${r.trim() === '' ? ' remove' : ''}`, type: 'button', onclick: () => { this.app.apply(issue, r); } }, r.trim() === '' ? 'Remove' : r));
      }
      if (issue.aiFix) {
        const out = h('div');
        const btn = h('button', { class: 'btn', type: 'button' }, 'Rewrite with AI');
        btn.addEventListener('click', () => this.ui.aiRewriteSentence(issue, issue.aiFix, btn, out));
        row.appendChild(btn);
        item.append(row, h('div', { class: 'msg' }, issue.message), out);
      } else {
        item.append(row, h('div', { class: 'msg' }, issue.message));
      }
      item.appendChild(h('div', { class: 'row' }, h('button', { class: 'link', type: 'button', onclick: () => this.app.dismiss(issue) }, 'Dismiss')));
      body.appendChild(item);
    }
  }

  // ---- Rewrite ----
  renderRewrite(body) {
    const t = this.target;
    if (!t || !t.text.trim()) {
      body.appendChild(h('div', { class: 'muted' }, 'Type something first, or select the words you want to rewrite.'));
      return;
    }
    body.appendChild(h('div', { class: 'muted' }, t.selection ? `Rewriting your selection (${countWords(t.text)} words).` : `Rewriting the whole field (${countWords(t.text)} words). Select text first to rewrite part of it.`));
    const out = h('div');
    const chips = h('div', { class: 'chips' });
    for (const [mode, label] of MODES) {
      chips.appendChild(h('button', { class: 'chip', type: 'button', onclick: (e) => this.runRewrite(mode, e.currentTarget, out) }, label));
    }
    body.append(chips);
    const singleWord = t.selection && /^[\p{L}'’-]+$/u.test(t.text.trim());
    if (singleWord) {
      const wordBtn = h('button', { class: 'btn', type: 'button' }, `Define "${t.text.trim()}" and find synonyms`);
      wordBtn.addEventListener('click', () => this.runWord(wordBtn, out));
      body.appendChild(h('div', { class: 'row' }, wordBtn));
    }
    body.appendChild(out);
  }

  async runRewrite(mode, chip, out) {
    this.syncTarget();
    const t = this.target;
    for (const c of chip.parentElement.children) c.classList.toggle('on', c === chip);
    clear(out).appendChild(h('div', { class: 'muted' }, 'Rewriting with your local model…'));
    try {
      const res = await this.app.ai('rewrite', { text: t.text, mode });
      clear(out).appendChild(h('div', { class: 'ai' }, res.text));
      out.appendChild(
        h('div', { class: 'row' },
          h('button', { class: 'btn primary', type: 'button', onclick: () => {
            if (this.app.replaceChecked(t.start, t.end, t.text, res.text)) {
              this.target = { ...t, end: t.start + res.text.length, text: res.text };
              this.refresh();
            } else {
              clear(out).appendChild(h('div', { class: 'err' }, 'Your text changed while this was being written. Pick a style again to use the new text.'));
            }
          } }, 'Replace'),
          h('button', { class: 'btn', type: 'button', onclick: () => copy(res.text) }, 'Copy'),
          h('button', { class: 'btn', type: 'button', onclick: () => this.runRewrite(mode, chip, out) }, 'Try again'),
        ),
      );
    } catch (err) {
      clear(out).appendChild(h('div', { class: 'err' }, String(err.message || err)));
    }
  }

  async runWord(btn, out) {
    this.syncTarget();
    const t = this.target;
    const s = this.app.session;
    const sentence = sentenceAt(s.adapter.getText(), t.start).text;
    btn.disabled = true;
    clear(out).appendChild(h('div', { class: 'muted' }, 'Looking it up…'));
    try {
      const { data } = await this.app.ai('word', { word: t.text.trim(), sentence });
      clear(out);
      if (data.definition) out.appendChild(h('div', { class: 'ai' }, data.definition));
      const chips = h('div', { class: 'chips' });
      for (const syn of data.synonyms) {
        chips.appendChild(h('button', { class: 'chip', type: 'button', title: 'Replace the word', onclick: () => { if (this.app.replaceChecked(t.start, t.end, t.text, syn)) this.close(); } }, syn));
      }
      if (data.synonyms.length) out.append(h('h4', {}, 'Synonyms (click to use)'), chips);
    } catch (err) {
      clear(out).appendChild(h('div', { class: 'err' }, String(err.message || err)));
    } finally {
      btn.disabled = false;
    }
  }

  // ---- Tone ----
  renderTone(body) {
    const t = this.target;
    const text = t ? t.text : '';
    if (!text.trim()) {
      body.appendChild(h('div', { class: 'muted' }, 'Type something first.'));
      return;
    }
    const tone = analyzeTone(text);
    const ease = readingEase(text);
    body.appendChild(h('div', { class: 'muted' }, t.selection ? 'Tone of your selection' : 'Tone of the whole field'));
    body.appendChild(h('div', { class: 'chips' }, tone.tones.map((x) => h('span', { class: 'chip on' }, x.name))));
    const bar = h('div', { class: 'bar' }, h('i', { style: { left: `calc(${Math.round(tone.formality * 100)}% - 2px)` } }));
    body.append(h('h4', {}, `Formality: ${tone.formalityLabel}`), bar, h('div', { class: 'scale' }, h('span', {}, 'Informal'), h('span', {}, 'Neutral'), h('span', {}, 'Formal')));
    if (ease !== null) {
      const label = ease >= 70 ? 'easy to read' : ease >= 50 ? 'fairly easy to read' : ease >= 30 ? 'hard to read' : 'very hard to read';
      body.appendChild(h('div', { class: 'msg' }, `Reading ease ${ease} (${label}) · ${tone.words} words in ${tone.sentences} sentence${tone.sentences === 1 ? '' : 's'}`));
    }

    body.appendChild(h('h4', {}, 'Deeper read with AI'));
    const aiOut = h('div');
    const toneBtn = h('button', { class: 'btn', type: 'button' }, 'How will this come across?');
    toneBtn.addEventListener('click', async () => {
      toneBtn.disabled = true;
      clear(aiOut).appendChild(h('div', { class: 'muted' }, 'Reading…'));
      try {
        const { data } = await this.app.ai('tone', { text });
        clear(aiOut);
        if (data.tones.length) aiOut.appendChild(h('div', { class: 'chips' }, data.tones.map((x) => h('span', { class: 'chip' }, `${x.name} ${Math.round(x.score * 100)}%`))));
        if (data.summary) aiOut.appendChild(h('div', { class: 'ai' }, data.summary));
        if (data.audience) aiOut.appendChild(h('div', { class: 'msg' }, `Seems written for: ${data.audience}`));
        if (data.suggestions.length) aiOut.appendChild(h('ul', { class: 'tips' }, data.suggestions.map((x) => h('li', {}, x))));
      } catch (err) {
        clear(aiOut).appendChild(h('div', { class: 'err' }, String(err.message || err)));
      } finally {
        toneBtn.disabled = false;
      }
    });
    body.append(h('div', { class: 'row' }, toneBtn), aiOut);

    body.appendChild(h('h4', {}, 'Feedback for a reader'));
    const audience = h('select', { class: 'in' },
      h('option', { value: 'general' }, 'General reader'),
      h('option', { value: 'academic' }, 'Academic (paper, thesis)'),
      h('option', { value: 'technical' }, 'Technical (docs, specs)'),
      h('option', { value: 'professional' }, 'Professional (work email)'),
    );
    const fbOut = h('div');
    const fbBtn = h('button', { class: 'btn', type: 'button' }, 'Get feedback');
    fbBtn.addEventListener('click', async () => {
      fbBtn.disabled = true;
      clear(fbOut).appendChild(h('div', { class: 'muted' }, 'Reviewing…'));
      try {
        const { data } = await this.app.ai('feedback', { text, audience: audience.value });
        clear(fbOut);
        if (data.overall) fbOut.appendChild(h('div', { class: 'ai' }, data.overall));
        for (const it of data.items) {
          fbOut.appendChild(h('div', { class: 'item' }, it.quote ? h('div', { class: 'old', style: { textDecoration: 'none' } }, `“${truncate(it.quote, 80)}”`) : null, h('div', {}, h('b', {}, it.problem)), h('div', { class: 'msg' }, it.suggestion)));
        }
        if (!data.overall && !data.items.length) fbOut.appendChild(h('div', { class: 'muted' }, 'The model gave no feedback. Try again or use a larger model.'));
      } catch (err) {
        clear(fbOut).appendChild(h('div', { class: 'err' }, String(err.message || err)));
      } finally {
        fbBtn.disabled = false;
      }
    });
    body.append(audience, h('div', { class: 'row' }, fbBtn), fbOut);
  }

  // ---- Write ----
  renderWrite(body) {
    const s = this.app.session;
    const prompt = h('textarea', { class: 'in', placeholder: 'What should I write? For example: a polite reply declining the meeting, or three title ideas for this post.' });
    const useContext = h('input', { type: 'checkbox', checked: true });
    const out = h('div');
    const go = h('button', { class: 'btn primary', type: 'button' }, 'Generate');
    go.addEventListener('click', async () => {
      if (!prompt.value.trim()) return prompt.focus();
      go.disabled = true;
      clear(out).appendChild(h('div', { class: 'muted' }, 'Writing with your local model…'));
      try {
        const context = useContext.checked && s ? s.adapter.getText().slice(-4000) : '';
        const res = await this.app.ai('draft', { instruction: prompt.value.trim(), context });
        clear(out).appendChild(h('div', { class: 'ai' }, res.text));
        this.syncTarget();
        const t = this.target;
        const insertAt = t && t.selection ? t : { start: t ? t.end : 0, end: t ? t.end : 0, text: '' };
        out.appendChild(
          h('div', { class: 'row' },
            h('button', { class: 'btn primary', type: 'button', onclick: () => { this.app.replaceChecked(insertAt.start, insertAt.end, insertAt.text, insertAt.text || insertAt.start === 0 ? res.text : `${needsSpace(s.adapter.getText(), insertAt.start)}${res.text}`); } }, t && t.selection ? 'Replace selection' : 'Insert'),
            h('button', { class: 'btn', type: 'button', onclick: () => copy(res.text) }, 'Copy'),
          ),
        );
      } catch (err) {
        clear(out).appendChild(h('div', { class: 'err' }, String(err.message || err)));
      } finally {
        go.disabled = false;
      }
    });
    body.append(prompt, h('label', { class: 'muted', style: { display: 'flex', gap: '6px', alignItems: 'center', margin: '6px 0' } }, useContext, 'Use what is already in the field as context'), h('div', { class: 'row' }, go), out);
  }
}

function needsSpace(text, pos) {
  const before = text.slice(0, pos);
  if (!before) return '';
  if (/\n$/.test(before)) return '';
  return /[.!?]$/.test(before.trimEnd()) ? (before.endsWith(' ') ? '' : ' ') : '\n';
}

function truncate(s, n) {
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    /* clipboard can be blocked by the page; ignore */
  }
}
