// Background service worker. Content scripts cannot call http://localhost from an https
// page, so every request to LanguageTool and Ollama goes through here.

import { mergeSettings } from '../lib/settings.js';
import { checkText, ping } from '../lib/languagetool.js';
import { runTask, listModels } from '../lib/ollama.js';

const AI_TASKS = new Set(['rewrite', 'tone', 'feedback', 'word', 'draft']);
const MAX_TEXT = 20000;

async function getSettings() {
  const { settings } = await chrome.storage.sync.get('settings');
  return mergeSettings(settings);
}

function explain(err, service, url) {
  const msg = String((err && err.message) || err);
  if (/Failed to fetch|NetworkError|ECONNREFUSED|fetch failed/i.test(msg)) {
    return `${service} is not reachable at ${url}. Is it running?`;
  }
  return msg;
}

async function handle(msg, sender) {
  switch (msg.type) {
    case 'check': {
      const text = String(msg.text || '').slice(0, MAX_TEXT);
      const settings = await getSettings();
      try {
        const { issues, language } = await checkText(text, settings);
        return { issues, language };
      } catch (err) {
        return { error: explain(err, 'LanguageTool', settings.languageToolUrl) };
      }
    }
    case 'ai': {
      if (!AI_TASKS.has(msg.task)) return { error: 'Unknown AI task.' };
      const settings = await getSettings();
      try {
        const result = await runTask(settings, msg.task, msg.payload || {});
        return { result };
      } catch (err) {
        return { error: explain(err, 'Ollama', settings.ollamaUrl) };
      }
    }
    case 'status': {
      const settings = await getSettings();
      const [lt, ol] = await Promise.allSettled([ping(settings), listModels(settings)]);
      return {
        status: {
          languageTool: lt.status === 'fulfilled' ? { ok: true, languages: lt.value.languages } : { ok: false, error: explain(lt.reason, 'LanguageTool', settings.languageToolUrl) },
          ollama:
            ol.status === 'fulfilled'
              ? { ok: true, models: ol.value, hasModel: ol.value.some((m) => m === settings.ollamaModel || m === `${settings.ollamaModel}:latest`) }
              : { ok: false, error: explain(ol.reason, 'Ollama', settings.ollamaUrl) },
        },
      };
    }
    case 'openOptions':
      await chrome.runtime.openOptionsPage();
      return { ok: true };
    default:
      return { error: `Unknown message ${msg.type} from ${sender && sender.id === chrome.runtime.id ? 'extension' : 'unknown sender'}` };
  }
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg || typeof msg !== 'object' || sender.id !== chrome.runtime.id) return false;
  if (msg.type === 'getCitationMeta' || msg.type === 'openPanel') return false; // meant for tabs
  handle(msg, sender).then(reply, (err) => reply({ error: String(err.message || err) }));
  return true; // keep the channel open for the async reply
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'open-panel') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab && tab.id != null) chrome.tabs.sendMessage(tab.id, { type: 'openPanel' }).catch(() => {});
});

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason === 'install') chrome.runtime.openOptionsPage();
});
