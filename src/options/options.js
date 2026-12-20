import { mergeSettings } from '../lib/settings.js';
import { addWord, removeWord, parseWordList } from '../lib/dictionary.js';

const $ = (id) => document.getElementById(id);
const TEXT_FIELDS = ['languageToolUrl', 'ollamaUrl', 'ollamaModel'];
const SELECTS = ['language', 'preferredVariants'];
const NUMBERS = ['minFieldHeight', 'checkDelayMs'];
const FLAGS = ['enabled', 'checkSingleLineInputs', 'respectSpellcheckOff'];

let settings = mergeSettings();
let dictionary = [];
let saveTimer = 0;

function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => chrome.storage.sync.set({ settings }), 250);
}

function pill(label, title, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'pill';
  b.textContent = label;
  b.title = title;
  b.addEventListener('click', onClick);
  return b;
}

function renderWords() {
  const box = $('words');
  box.textContent = '';
  if (!dictionary.length) box.textContent = 'No words yet.';
  for (const w of dictionary) {
    box.appendChild(pill(w, 'Remove', async () => {
      dictionary = removeWord(dictionary, w);
      await chrome.storage.local.set({ dictionary });
      renderWords();
    }));
  }
}

function renderDisabledRules() {
  const box = $('disabledRules');
  box.textContent = '';
  if (!settings.rules.disabledRuleIds.length) box.textContent = 'None.';
  for (const id of settings.rules.disabledRuleIds) {
    box.appendChild(pill(id, 'Turn back on', () => {
      settings.rules.disabledRuleIds = settings.rules.disabledRuleIds.filter((r) => r !== id);
      save();
      renderDisabledRules();
    }));
  }
}

/** Ask for access to a non-local server address before saving it. */
async function ensureAccess(url) {
  try {
    const u = new URL(url);
    if (['localhost', '127.0.0.1'].includes(u.hostname) && u.protocol === 'http:') return true;
    return await chrome.permissions.request({ origins: [`${u.protocol}//${u.hostname}/*`] });
  } catch {
    return false;
  }
}

async function test(kind) {
  const out = kind === 'lt' ? $('ltResult') : $('olResult');
  out.textContent = 'Testing…';
  out.className = 'muted';
  clearTimeout(saveTimer);
  await chrome.storage.sync.set({ settings });
  const res = await chrome.runtime.sendMessage({ type: 'status' });
  const s = kind === 'lt' ? res.status.languageTool : res.status.ollama;
  if (kind === 'lt') {
    out.textContent = s.ok ? `Connected. ${s.languages} languages available.` : s.error;
  } else if (s.ok) {
    const models = $('models');
    models.textContent = '';
    for (const m of s.models) {
      const o = document.createElement('option');
      o.value = m;
      models.appendChild(o);
    }
    out.textContent = s.hasModel ? `Connected. "${settings.ollamaModel}" is ready.` : `Connected, but "${settings.ollamaModel}" is not pulled. Run: ollama pull ${settings.ollamaModel}`;
  } else {
    out.textContent = s.error;
  }
  out.className = s.ok ? 'ok' : 'bad';
}

async function init() {
  const [{ settings: stored }, { dictionary: words }] = await Promise.all([chrome.storage.sync.get('settings'), chrome.storage.local.get('dictionary')]);
  settings = mergeSettings(stored);
  dictionary = Array.isArray(words) ? words : [];

  for (const id of [...TEXT_FIELDS, ...SELECTS]) {
    $(id).value = settings[id];
    $(id).addEventListener('change', async () => {
      const value = $(id).value.trim();
      if ((id === 'languageToolUrl' || id === 'ollamaUrl') && !(await ensureAccess(value))) {
        $(id).value = settings[id];
        return;
      }
      settings = mergeSettings({ ...settings, [id]: value });
      save();
    });
  }
  for (const id of NUMBERS) {
    $(id).value = settings[id];
    $(id).addEventListener('change', () => {
      const n = Number($(id).value);
      if (Number.isFinite(n)) {
        settings[id] = n;
        save();
      }
    });
  }
  for (const id of FLAGS) {
    $(id).checked = settings[id];
    $(id).addEventListener('change', () => {
      settings[id] = $(id).checked;
      save();
    });
  }
  for (const box of document.querySelectorAll('[data-rule]')) {
    box.checked = settings.rules[box.dataset.rule];
    box.addEventListener('change', () => {
      settings.rules[box.dataset.rule] = box.checked;
      save();
    });
  }
  $('longSentenceWords').value = settings.rules.longSentenceWords;
  $('longSentenceWords').addEventListener('change', () => {
    settings.rules.longSentenceWords = Math.max(10, Number($('longSentenceWords').value) || 35);
    save();
  });
  $('oxfordComma').value = settings.rules.oxfordComma;
  $('oxfordComma').addEventListener('change', () => {
    settings.rules.oxfordComma = $('oxfordComma').value;
    save();
  });
  $('disabledSites').value = settings.disabledSites.join('\n');
  $('disabledSites').addEventListener('change', () => {
    settings.disabledSites = $('disabledSites').value.split('\n').map((s) => s.trim()).filter(Boolean);
    save();
  });

  $('addWord').addEventListener('click', async () => {
    dictionary = addWord(dictionary, $('newWord').value);
    $('newWord').value = '';
    await chrome.storage.local.set({ dictionary });
    renderWords();
  });
  $('newWord').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') $('addWord').click();
  });
  $('importWords').addEventListener('click', async () => {
    for (const w of parseWordList($('bulk').value)) dictionary = addWord(dictionary, w);
    await chrome.storage.local.set({ dictionary });
    $('bulk').value = '';
    renderWords();
  });
  $('exportWords').addEventListener('click', () => {
    $('bulk').value = dictionary.join('\n');
  });
  $('testLt').addEventListener('click', () => test('lt'));
  $('testOl').addEventListener('click', () => test('ol'));

  renderWords();
  renderDisabledRules();
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.settings) {
      settings = mergeSettings(changes.settings.newValue);
      renderDisabledRules();
    }
  });
}

init();
