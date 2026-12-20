// Everything OpenGrammar draws in a page: underlines, the field badge, suggestion
// cards, the selection button and the assistant panel.

import { CSS } from './styles.js';
import { h, clear, clamp } from './dom.js';
import { Panel } from './panel.js';
import { sentenceAt } from '../lib/text.js';

export class OverlayUI {
  constructor(app) {
    this.app = app;
    this.host = document.createElement('opengrammar-root');
    this.host.setAttribute('data-opengrammar-host', '');
    this.root = this.host.attachShadow({ mode: 'open' });
    this.root.appendChild(h('style', {}, CSS));
    this.layer = h('div', { class: 'layer' });
    this.clip = h('div', { class: 'clip' });
    this.badge = h('button', { class: 'badge', type: 'button', title: 'OpenGrammar', 'aria-label': 'Open OpenGrammar' });
    this.badge.addEventListener('mousedown', (e) => e.preventDefault());
    this.badge.addEventListener('click', () => this.togglePanel());
    this.selBtn = h('button', { class: 'selbtn', type: 'button', style: { display: 'none' } }, 'Rewrite');
    this.selBtn.addEventListener('mousedown', (e) => e.preventDefault());
    this.selBtn.addEventListener('click', () => this.openPanel('rewrite'));
    this.card = null;
    this.panel = new Panel(app, this);
    this.layer.append(this.clip, this.badge, this.selBtn, this.panel.el);
    this.root.appendChild(this.layer);
    this.hitRects = [];
    this.pool = [];
    this.frame = 0;
    this.visible = false;
    this.activeIssueId = null;
  }

  mount() {
    if (!this.host.isConnected) document.documentElement.appendChild(this.host);
  }

  contains(node) {
    // Nodes inside our shadow root are not "contained" by the host in DOM terms.
    return !!node && (node === this.host || this.host.contains(node) || (node.getRootNode && node.getRootNode() === this.root));
  }

  show() {
    this.visible = true;
    this.mount();
    this.layer.style.display = '';
    this.render();
  }

  hide() {
    this.visible = false;
    this.layer.style.display = 'none';
    this.closeCard();
    this.panel.close();
    this.selBtn.style.display = 'none';
  }

  render() {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.draw();
    });
  }

  draw() {
    const s = this.app.session;
    if (!this.visible || !s || !s.el.isConnected) {
      this.layer.style.display = 'none';
      return;
    }
    this.layer.style.display = '';
    const vr = s.adapter.visibleRect();
    Object.assign(this.clip.style, { left: `${vr.left}px`, top: `${vr.top}px`, width: `${vr.width}px`, height: `${vr.height}px` });

    const inline = s.issues.filter((i) => i.inline);
    const rects = inline.length ? s.adapter.rectsForRanges(inline.map((i) => ({ start: i.offset, end: i.offset + i.length }))) : [];
    this.hitRects = [];
    let used = 0;
    inline.forEach((issue, idx) => {
      for (const r of rects[idx] || []) {
        if (r.bottom < vr.top || r.top > vr.top + vr.height) continue;
        const el = this.pool[used] || this.clip.appendChild(h('div'));
        this.pool[used++] = el;
        el.className = `ul ${issue.category}${issue.id === this.activeIssueId ? ' active' : ''}`;
        Object.assign(el.style, {
          display: '',
          left: `${r.left - vr.left}px`,
          top: issue.id === this.activeIssueId ? `${r.top - vr.top}px` : `${r.bottom - vr.top - 2}px`,
          width: `${Math.max(4, r.width)}px`,
          height: issue.id === this.activeIssueId ? `${r.height}px` : '3px',
        });
        this.hitRects.push({ issue, rect: r });
      }
    });
    for (let k = used; k < this.pool.length; k++) this.pool[k].style.display = 'none';

    // Badge: bottom-right corner of the field.
    const count = s.issues.length;
    this.badge.textContent = s.status === 'offline' ? '!' : count ? String(count > 99 ? '99+' : count) : '✓';
    this.badge.className = `badge${s.status === 'checking' ? ' busy' : ''}${s.status === 'offline' ? ' offline' : !count ? ' clean' : ''}`;
    this.badge.title = s.status === 'offline' ? 'OpenGrammar: LanguageTool is not reachable. Click for details.' : `OpenGrammar: ${count} suggestion${count === 1 ? '' : 's'}`;
    const bx = vr.left + vr.width - 30;
    const by = vr.top + vr.height - 30;
    Object.assign(this.badge.style, { left: `${clamp(bx, 4, innerWidth - 28)}px`, top: `${clamp(by, 4, innerHeight - 28)}px` });

    this.positionSelectionButton();
    if (this.panel.isOpen) this.panel.position();
  }

  positionSelectionButton() {
    const s = this.app.session;
    const sel = s && s.adapter.getSelection();
    if (!s || !sel || sel.end - sel.start < 2 || document.activeElement !== s.el && !s.el.contains(document.activeElement)) {
      this.selBtn.style.display = 'none';
      return;
    }
    const rects = s.adapter.rectsForRange(sel.start, sel.end);
    const last = rects[rects.length - 1];
    if (!last) {
      this.selBtn.style.display = 'none';
      return;
    }
    this.selBtn.style.display = '';
    Object.assign(this.selBtn.style, { left: `${clamp(last.right - 30, 4, innerWidth - 80)}px`, top: `${clamp(last.bottom + 6, 4, innerHeight - 30)}px` });
  }

  hitTest(x, y) {
    for (const { issue, rect } of this.hitRects) {
      if (x >= rect.left - 1 && x <= rect.right + 1 && y >= rect.top - 2 && y <= rect.bottom + 3) return { issue, rect };
    }
    return null;
  }

  // ---- suggestion card ----

  openCard(issue, rect) {
    this.closeCard();
    this.activeIssueId = issue.id;
    const card = h('div', { class: 'card', role: 'dialog', 'aria-label': issue.title });
    const close = h('button', { class: 'x', type: 'button', 'aria-label': 'Close', onclick: () => this.closeCard() }, '×');
    card.appendChild(h('div', { class: 'head' }, h('span', { class: `dot ${issue.category}` }), h('span', { class: 'title' }, issue.title), close));

    const reps = (issue.replacements || []).filter((r) => r !== undefined);
    if (reps.length) {
      const fix = h('div', { class: 'fix' });
      if (issue.original.trim()) fix.appendChild(h('span', { class: 'old' }, issue.original.trim()));
      for (const r of reps.slice(0, 4)) {
        const isRemove = r === '' || r.trim() === '';
        fix.appendChild(
          h('button', { class: `rep${isRemove ? ' remove' : ''}`, type: 'button', onclick: () => { this.app.apply(issue, r); this.closeCard(); } }, isRemove ? 'Remove' : r),
        );
      }
      card.appendChild(fix);
    }
    if (issue.message) card.appendChild(h('div', { class: 'msg' }, issue.message));

    if (issue.aiFix || issue.category !== 'correctness') {
      const out = h('div');
      const mode = issue.aiFix || 'improve';
      const label = { active: 'Rewrite in active voice', split: 'Split this sentence', confident: 'Make it sound confident' }[mode] || 'Rewrite this sentence';
      const btn = h('button', { class: 'btn', type: 'button' }, label);
      btn.addEventListener('click', () => this.aiRewriteSentence(issue, mode, btn, out));
      card.append(h('div', { class: 'row' }, btn), out);
    }

    const foot = h('div', { class: 'foot' });
    foot.appendChild(h('button', { class: 'link', type: 'button', onclick: () => { this.app.dismiss(issue); this.closeCard(); } }, 'Dismiss'));
    if (issue.kind === 'spelling') {
      foot.appendChild(h('button', { class: 'link', type: 'button', onclick: () => { this.app.addWord(issue.original); this.closeCard(); } }, 'Add to dictionary'));
    }
    if (issue.ruleId) {
      foot.appendChild(h('button', { class: 'link', type: 'button', title: issue.ruleId, onclick: () => { this.app.disableRule(issue.ruleId); this.closeCard(); } }, 'Turn off this check'));
    }
    card.appendChild(foot);
    card.addEventListener('mousedown', (e) => {
      if (e.target.tagName === 'BUTTON') e.preventDefault();
    });
    this.layer.appendChild(card);
    this.card = card;

    const cw = 320;
    const ch = card.offsetHeight || 160;
    let top = rect.bottom + 8;
    if (top + ch > innerHeight - 8) top = Math.max(8, rect.top - ch - 8);
    card.style.left = `${clamp(rect.left - 12, 8, innerWidth - cw - 8)}px`;
    card.style.top = `${top}px`;
    this.render();
    close.focus({ preventScroll: true });
  }

  async aiRewriteSentence(issue, mode, btn, out) {
    const s = this.app.session;
    const text = s.adapter.getText();
    const sent = issue.kind === 'long' ? { start: issue.offset, end: issue.offset + issue.length, text: issue.original } : sentenceAt(text, issue.offset);
    btn.disabled = true;
    btn.textContent = 'Rewriting…';
    clear(out);
    try {
      const res = await this.app.ai('rewrite', { text: sent.text, mode });
      const use = h('button', { class: 'btn primary', type: 'button' }, 'Use this');
      use.addEventListener('click', () => {
        this.app.replaceChecked(sent.start, sent.end, sent.text, res.text);
        this.closeCard();
        this.panel.refresh();
      });
      out.append(h('div', { class: 'ai' }, res.text), h('div', { class: 'row' }, use));
    } catch (err) {
      out.appendChild(h('div', { class: 'err' }, String(err.message || err)));
    } finally {
      btn.disabled = false;
      btn.textContent = 'Try again';
    }
  }

  closeCard() {
    if (this.card) this.card.remove();
    this.card = null;
    if (this.activeIssueId) {
      this.activeIssueId = null;
      this.render();
    }
  }

  // ---- panel ----

  openPanel(tab) {
    this.closeCard();
    this.panel.open(tab);
    this.render();
  }

  togglePanel() {
    if (this.panel.isOpen) this.panel.close();
    else this.openPanel(this.app.session && this.app.session.status === 'offline' ? 'review' : undefined);
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.host.remove();
  }
}
