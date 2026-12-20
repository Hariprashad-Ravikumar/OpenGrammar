// Development harness: runs the real content script in an ordinary web page by giving it
// a stand-in for the chrome.* APIs. Requests go straight to your local servers, so start
// LanguageTool with CORS allowed, for example:
//   java -cp "languagetool-server.jar" org.languagetool.server.HTTPServer --port 8081 --allow-origin "*"
// Then serve the repo root (npx http-server .) and open /demo/preview.html.

import { mergeSettings } from '../src/lib/settings.js';
import { checkText, ping } from '../src/lib/languagetool.js';
import { runTask, listModels } from '../src/lib/ollama.js';

const read = (area) => JSON.parse(localStorage.getItem(`og:${area}`) || '{}');
const write = (area, obj) => localStorage.setItem(`og:${area}`, JSON.stringify({ ...read(area), ...obj }));
const listeners = [];

function storageArea(area) {
  return {
    get: async (key) => {
      const all = read(area);
      return key ? { [key]: all[key] } : all;
    },
    set: async (obj) => {
      const changes = Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, { newValue: v }]));
      write(area, obj);
      for (const fn of listeners) fn(changes, area);
    },
  };
}

async function handle(msg) {
  const settings = mergeSettings(read('sync').settings);
  if (msg.type === 'check') return checkText(msg.text, settings);
  if (msg.type === 'ai') return { result: await runTask(settings, msg.task, msg.payload) };
  if (msg.type === 'status') {
    const [lt, ol] = await Promise.allSettled([ping(settings), listModels(settings)]);
    return { status: { languageTool: { ok: lt.status === 'fulfilled' }, ollama: { ok: ol.status === 'fulfilled' } } };
  }
  return { ok: true };
}

window.chrome = {
  runtime: {
    lastError: undefined,
    id: 'preview',
    getURL: (path) => new URL(`../${path}`, import.meta.url).href,
    onMessage: { addListener() {} },
    sendMessage(msg, cb) {
      handle(msg).then(cb, (err) => cb({ error: String(err.message || err) }));
    },
  },
  storage: { sync: storageArea('sync'), local: storageArea('local'), onChanged: { addListener: (fn) => listeners.push(fn) } },
};
