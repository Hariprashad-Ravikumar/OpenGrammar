// Content-script controller. Finds the field you are typing in, keeps its suggestions up
// to date and wires the UI to the background worker.

import { mergeSettings, isSiteEnabled } from '../lib/settings.js';
import { runStyleRules } from '../lib/style-rules.js';
import { mergeIssues, dismissKey } from '../lib/issues.js';
import { rebaseIssues, matchCase } from '../lib/text.js';
import { addWord } from '../lib/dictionary.js';
import { extractMetadata } from '../lib/citations.js';
import { createAdapter, findEditableRoot } from './adapters.js';
import { OverlayUI } from './ui.js';

const MAX_CHARS = 20000;

function send(message) {
  return new Promise((resolve, reject) => {
    try {
      chrome.runtime.sendMessage(message, (res) => {
        const err = chrome.runtime.lastError;
        if (err) return reject(new Error(err.message));
        if (!res) return reject(new Error('No answer from the extension.'));
        if (res.error) return reject(new Error(res.error));
        resolve(res);
      });
    } catch (err) {
      reject(err);
    }
  });
}

class Session {
  constructor(app, el) {
    this.app = app;
    this.el = el;
    this.adapter = createAdapter(el);
    this.text = this.adapter.getText();
    this.lt = [];
    this.local = [];
    this.issues = [];
    this.status = 'idle';
    this.error = '';
    this.timer = 0;
    this.seq = 0;
    this.onInput = () => this.handleInput();
    el.addEventListener('input', this.onInput);
    this.runLocal();
    this.scheduleCheck(50);
  }

  handleInput() {
    const next = this.adapter.getText();
    this.lt = rebaseIssues(this.lt, this.text, next);
    this.text = next;
    this.runLocal();
    this.scheduleCheck();
  }

  runLocal() {
    this.local = this.text.length <= MAX_CHARS ? runStyleRules(this.text, this.app.settings.rules) : [];
    this.recompute();
  }

  scheduleCheck(delay = this.app.settings.checkDelayMs) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.check(), delay);
  }

  async check() {
    const seq = ++this.seq;
    const text = this.adapter.getText();
    this.text = text;
    if (!text.trim() || text.length > MAX_CHARS) {
      this.lt = [];
      this.status = 'idle';
      this.recompute();
      return;
    }
    this.status = 'checking';
    this.app.ui.render();
    try {
      const res = await send({ type: 'check', text });
      if (seq !== this.seq) return;
      const now = this.adapter.getText();
      this.lt = now === text ? res.issues : rebaseIssues(res.issues, text, now);
      this.text = now;
      this.status = 'idle';
      this.error = '';
      this.app.status.languageTool = { ok: true };
    } catch (err) {
      if (seq !== this.seq) return;
      this.status = 'offline';
      this.error = String(err.message || err);
      this.app.status.languageTool = { ok: false, error: this.error };
    }
    this.recompute();
  }

  recompute() {
    const { settings, dictionary, dismissed } = this.app;
    this.issues = mergeIssues([...this.lt, ...this.local], { dictionary, dismissed, disabledRuleIds: settings.rules.disabledRuleIds });
    this.app.ui.render();
    this.app.ui.panel.refresh();
  }

  destroy() {
    clearTimeout(this.timer);
    this.el.removeEventListener('input', this.onInput);
    this.adapter.destroy();
  }
}

class App {
  constructor() {
    this.settings = mergeSettings();
    this.dictionary = [];
    this.dismissed = new Set();
    this.status = {};
    this.session = null;
    this.ui = null;
    this.active = false;
  }

  async init() {
    const [{ settings }, { dictionary }] = await Promise.all([chrome.storage.sync.get('settings'), chrome.storage.local.get('dictionary')]);
    this.settings = mergeSettings(settings);
    this.dictionary = Array.isArray(dictionary) ? dictionary : [];
    chrome.storage.onChanged.addListener((changes) => this.onStorage(changes));
    chrome.runtime.onMessage.addListener((msg, _sender, reply) => this.onMessage(msg, reply));
    this.updateActive();
  }

  updateActive() {
    const want = isSiteEnabled(this.settings, location.hostname);
    if (want && !this.active) this.start();
    if (!want && this.active) this.stop();
  }

  start() {
    this.active = true;
    this.ui = this.ui || new OverlayUI(this);
    this.onFocusIn = (e) => this.handleFocus(e.composedPath ? e.composedPath()[0] : e.target);
    this.onPointerUp = (e) => this.handlePointer(e);
    this.onSelection = () => this.ui && this.ui.render();
    this.onViewport = () => this.ui && this.ui.render();
    document.addEventListener('focusin', this.onFocusIn, true);
    document.addEventListener('pointerup', this.onPointerUp, true);
    document.addEventListener('selectionchange', this.onSelection);
    window.addEventListener('scroll', this.onViewport, true);
    window.addEventListener('resize', this.onViewport);
    this.resizeObserver = new ResizeObserver(() => this.ui && this.ui.render());
    if (document.activeElement) this.handleFocus(document.activeElement);
    this.pingServers();
  }

  stop() {
    this.active = false;
    document.removeEventListener('focusin', this.onFocusIn, true);
    document.removeEventListener('pointerup', this.onPointerUp, true);
    document.removeEventListener('selectionchange', this.onSelection);
    window.removeEventListener('scroll', this.onViewport, true);
    window.removeEventListener('resize', this.onViewport);
    if (this.resizeObserver) this.resizeObserver.disconnect();
    this.detach();
    if (this.ui) this.ui.hide();
  }

  async pingServers() {
    try {
      const res = await send({ type: 'status' });
      this.status = res.status;
      if (this.ui) this.ui.panel.refresh();
    } catch {
      /* the worker may be starting; the next check will update the status */
    }
  }

  handleFocus(target) {
    if (!this.ui || this.ui.contains(target)) return;
    const root = findEditableRoot(target, this.settings);
    if (!root) {
      if (target && target !== document.body && target !== document.documentElement) this.ui.hide();
      return;
    }
    if (this.session && this.session.el === root) {
      this.ui.show();
      return;
    }
    this.attach(root);
  }

  attach(el) {
    this.detach();
    this.session = new Session(this, el);
    this.resizeObserver.observe(el);
    this.ui.show();
  }

  detach() {
    if (!this.session) return;
    if (this.resizeObserver) this.resizeObserver.unobserve(this.session.el);
    this.session.destroy();
    this.session = null;
  }

  handlePointer(e) {
    if (!this.session || !this.ui) return;
    const path = e.composedPath();
    if (path.includes(this.ui.host)) return;
    if (!path.includes(this.session.el)) {
      this.ui.closeCard();
      return;
    }
    const hit = this.ui.hitTest(e.clientX, e.clientY);
    if (hit) this.ui.openCard(hit.issue, hit.rect);
    else this.ui.closeCard();
  }

  /** Replace [start,end) only if it still holds `expected`. Returns true on success. */
  replaceChecked(start, end, expected, replacement) {
    const s = this.session;
    if (!s) return false;
    const text = s.adapter.getText();
    if (text.slice(start, end) !== expected) return false;
    s.adapter.replaceRange(start, end, replacement);
    s.handleInput();
    return true;
  }

  apply(issue, replacement) {
    const fixed = issue.kind === 'wordy' || issue.kind === 'hedge' ? replacement : matchCase(issue.original, replacement);
    this.replaceChecked(issue.offset, issue.offset + issue.length, issue.original, fixed);
  }

  applyAll(issues) {
    // Work from the end so earlier offsets stay valid.
    for (const issue of issues.slice().sort((a, b) => b.offset - a.offset)) this.apply(issue, issue.replacements[0]);
  }

  dismiss(issue) {
    this.dismissed.add(dismissKey(issue));
    if (this.session) this.session.recompute();
  }

  async addWord(word) {
    this.dictionary = addWord(this.dictionary, word);
    await chrome.storage.local.set({ dictionary: this.dictionary });
    if (this.session) this.session.recompute();
  }

  async disableRule(ruleId) {
    const rules = { ...this.settings.rules, disabledRuleIds: Array.from(new Set([...this.settings.rules.disabledRuleIds, ruleId])) };
    this.settings = mergeSettings({ ...this.settings, rules });
    await chrome.storage.sync.set({ settings: this.settings });
    if (this.session) this.session.recompute();
  }

  async ai(task, payload) {
    try {
      const res = await send({ type: 'ai', task, payload });
      this.status.ollama = { ok: true };
      return res.result;
    } catch (err) {
      if (/fetch|reachable|Failed/i.test(String(err.message))) this.status.ollama = { ok: false };
      throw err;
    }
  }

  openOptions() {
    send({ type: 'openOptions' }).catch(() => {});
  }

  onStorage(changes) {
    if (changes.settings) {
      this.settings = mergeSettings(changes.settings.newValue);
      this.updateActive();
      if (this.session) {
        this.session.runLocal();
        this.session.scheduleCheck(50);
      }
    }
    if (changes.dictionary) {
      this.dictionary = Array.isArray(changes.dictionary.newValue) ? changes.dictionary.newValue : [];
      if (this.session) this.session.recompute();
    }
  }

  onMessage(msg, reply) {
    if (!msg || typeof msg !== 'object') return false;
    if (msg.type === 'getCitationMeta') {
      if (window.top !== window) return false; // only the main frame answers
      reply({ meta: extractMetadata(document, location.href) });
      return false;
    }
    if (msg.type === 'openPanel') {
      if (this.session && this.ui) {
        this.ui.show();
        this.ui.openPanel();
      }
      return false;
    }
    return false;
  }
}

const app = new App();
app.init().catch((err) => console.warn('[OpenGrammar] failed to start:', err));

export { app };
