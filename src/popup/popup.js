import { mergeSettings, isSiteEnabled } from '../lib/settings.js';
import { formatCitation, parseName, parseDate } from '../lib/citations.js';

const $ = (id) => document.getElementById(id);
const FIELDS = ['title', 'container', 'publisher', 'volume', 'issue', 'pages', 'doi', 'url'];

let settings = mergeSettings();
let host = '';
let current = { html: '', text: '' };

async function saveSettings() {
  await chrome.storage.sync.set({ settings });
}

function readSource() {
  return {
    type: $('type').value,
    authors: $('authors').value.split('\n').map(parseName).filter(Boolean),
    date: parseDate($('date').value),
    accessed: { year: new Date().getFullYear(), month: new Date().getMonth() + 1, day: new Date().getDate() },
    ...Object.fromEntries(FIELDS.map((f) => [f, $(f).value])),
  };
}

function render() {
  current = formatCitation(readSource(), $('style').value);
  // The formatter escapes every value before adding <i> tags, so this HTML is safe.
  $('citation').innerHTML = current.html;
}

function fill(meta) {
  $('type').value = meta.type || 'webpage';
  $('authors').value = (meta.authors || []).map((a) => [a.given, a.family].filter(Boolean).join(' ')).join('\n');
  const d = meta.date || {};
  $('date').value = d.year ? [d.year, d.month && String(d.month).padStart(2, '0'), d.day && String(d.day).padStart(2, '0')].filter(Boolean).join('-') : '';
  for (const f of FIELDS) $(f).value = meta[f] || '';
  render();
}

async function loadStatus() {
  try {
    const res = await chrome.runtime.sendMessage({ type: 'status' });
    const { languageTool: lt, ollama: ol } = res.status;
    $('lt-led').className = `led ${lt.ok ? 'ok' : 'bad'}`;
    $('lt-text').textContent = lt.ok ? `connected (${lt.languages} languages)` : 'not reachable';
    $('lt-text').title = lt.error || '';
    $('ol-led').className = `led ${ol.ok ? 'ok' : 'bad'}`;
    $('ol-text').textContent = ol.ok ? (ol.hasModel ? `ready (${settings.ollamaModel})` : `running, but "${settings.ollamaModel}" is not pulled`) : 'not reachable';
    $('ol-text').title = ol.error || '';
  } catch (err) {
    $('lt-text').textContent = String(err.message || err);
  }
}

async function init() {
  const { settings: stored } = await chrome.storage.sync.get('settings');
  settings = mergeSettings(stored);
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try {
    host = new URL(tab.url).hostname;
  } catch {
    host = '';
  }
  $('host').textContent = host || 'this page';
  $('enabled').checked = settings.enabled;
  $('site').checked = isSiteEnabled({ ...settings, enabled: true }, host);
  $('site').disabled = !host;
  $('style').value = settings.citationStyle;

  $('enabled').addEventListener('change', async (e) => {
    settings.enabled = e.target.checked;
    await saveSettings();
  });
  $('site').addEventListener('change', async (e) => {
    const list = new Set(settings.disabledSites);
    if (e.target.checked) list.delete(host);
    else list.add(host);
    settings.disabledSites = [...list];
    await saveSettings();
  });
  $('style').addEventListener('change', async () => {
    settings.citationStyle = $('style').value;
    await saveSettings();
    render();
  });
  $('options').addEventListener('click', () => chrome.runtime.openOptionsPage());
  document.querySelector('.cite').addEventListener('input', render);
  $('copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ 'text/html': new Blob([current.html], { type: 'text/html' }), 'text/plain': new Blob([current.text], { type: 'text/plain' }) }),
      ]);
    } catch {
      await navigator.clipboard.writeText(current.text);
    }
    $('copied').textContent = 'Copied';
    setTimeout(() => ($('copied').textContent = ''), 1500);
  });

  let meta = { type: 'webpage', title: tab.title || '', url: tab.url || '' };
  try {
    const res = await chrome.tabs.sendMessage(tab.id, { type: 'getCitationMeta' });
    if (res && res.meta) meta = res.meta;
  } catch {
    /* no content script on this page (for example chrome:// pages) */
  }
  fill(meta);
  loadStatus();
}

init();
