// Default settings and helpers for reading them. Everything here is plain data so it
// can be shared by the service worker, content scripts, popup and options page.

export const DEFAULT_SETTINGS = Object.freeze({
  enabled: true,
  languageToolUrl: 'http://localhost:8081',
  language: 'auto',
  preferredVariants: 'en-US',
  ollamaUrl: 'http://localhost:11434',
  ollamaModel: 'llama3.2:3b',
  checkDelayMs: 700,
  minFieldHeight: 30,
  checkSingleLineInputs: false,
  respectSpellcheckOff: true,
  disabledSites: [],
  citationStyle: 'apa',
  rules: {
    spelling: true,
    grammar: true,
    punctuation: true,
    confusedWords: true,
    languageToolStyle: true,
    passiveVoice: true,
    wordyPhrases: true,
    longSentences: true,
    longSentenceWords: 35,
    hedging: true,
    oxfordComma: 'off', // 'off' | 'require' | 'avoid'
    disabledRuleIds: [],
  },
});

/** Deep-merge stored settings over the defaults, ignoring unknown keys. */
export function mergeSettings(stored = {}) {
  const out = structuredCloneSafe(DEFAULT_SETTINGS);
  for (const [key, value] of Object.entries(stored || {})) {
    if (!(key in out)) continue;
    if (key === 'rules' && value && typeof value === 'object') {
      for (const [rk, rv] of Object.entries(value)) {
        if (rk in out.rules && typeof rv === typeof out.rules[rk]) out.rules[rk] = rv;
        else if (rk === 'disabledRuleIds' && Array.isArray(rv)) out.rules[rk] = rv.slice();
      }
    } else if (typeof value === typeof out[key] || (Array.isArray(out[key]) && Array.isArray(value))) {
      out[key] = Array.isArray(value) ? value.slice() : value;
    }
  }
  if (!['off', 'require', 'avoid'].includes(out.rules.oxfordComma)) out.rules.oxfordComma = 'off';
  if (!['apa', 'mla', 'chicago'].includes(out.citationStyle)) out.citationStyle = 'apa';
  out.languageToolUrl = trimSlash(out.languageToolUrl);
  out.ollamaUrl = trimSlash(out.ollamaUrl);
  return out;
}

/** True when the extension should run on this hostname. */
export function isSiteEnabled(settings, hostname) {
  if (!settings.enabled) return false;
  const host = String(hostname || '').toLowerCase();
  return !settings.disabledSites.some((s) => {
    const site = String(s).toLowerCase().trim();
    return site && (host === site || host.endsWith('.' + site));
  });
}

function trimSlash(url) {
  return String(url || '').trim().replace(/\/+$/, '');
}

function structuredCloneSafe(obj) {
  return JSON.parse(JSON.stringify(obj));
}
