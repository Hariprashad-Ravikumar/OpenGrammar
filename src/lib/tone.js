// Fast tone and formality estimate that runs without any model. The AI panel can give a
// deeper reading through Ollama; this one is instant and always available.

import { countWords, splitSentences } from './text.js';

const LEXICON = {
  positive: ['thanks', 'thank', 'great', 'glad', 'happy', 'excited', 'love', 'appreciate', 'wonderful', 'excellent', 'awesome', 'pleased', 'delighted', 'congrats', 'congratulations', 'amazing', 'good', 'nice', 'fantastic', 'enjoy'],
  negative: ['unfortunately', 'sorry', 'disappointed', 'problem', 'issue', 'fail', 'failed', 'bad', 'wrong', 'angry', 'frustrated', 'annoyed', 'terrible', 'awful', 'hate', 'upset', 'concern', 'worried', 'delay', 'mistake'],
  urgent: ['asap', 'urgent', 'immediately', 'now', 'deadline', 'today', 'critical', 'right away'],
  tentative: ['maybe', 'perhaps', 'might', 'possibly', 'i think', 'i guess', 'kind of', 'sort of', 'hopefully', 'just', 'somewhat', 'probably'],
  confident: ['will', 'definitely', 'certainly', 'clearly', 'confident', 'sure', 'guarantee', 'commit', 'ensure'],
  informal: ['hey', 'gonna', 'wanna', 'gotta', 'yeah', 'yep', 'nope', 'lol', 'btw', 'kinda', 'sorta', 'cool', 'stuff', 'ok', 'okay', 'awesome', 'super', 'guys'],
  formal: ['therefore', 'furthermore', 'moreover', 'regards', 'sincerely', 'pursuant', 'hereby', 'accordingly', 'consequently', 'nevertheless', 'respectfully', 'kindly', 'dear', 'whereas'],
};

function countTerms(lower, terms) {
  let n = 0;
  for (const t of terms) {
    const re = new RegExp(`(?<![a-z])${t.replace(/ /g, '\\s+')}(?![a-z])`, 'g');
    n += (lower.match(re) || []).length;
  }
  return n;
}

export function analyzeTone(text) {
  const words = countWords(text);
  if (!words) return { words: 0, formality: 0.5, formalityLabel: 'Neutral', tones: [], sentences: 0 };
  const lower = String(text).toLowerCase();
  const c = Object.fromEntries(Object.entries(LEXICON).map(([k, v]) => [k, countTerms(lower, v)]));
  const contractions = (lower.match(/\b\w+['’](s|re|ve|ll|d|t|m)\b/g) || []).length;
  const exclamations = (text.match(/!/g) || []).length;
  const emoji = (text.match(/\p{Extended_Pictographic}/gu) || []).length;
  const sentences = splitSentences(text);
  const avgLen = words / Math.max(1, sentences.length);

  // Formality: start neutral and move with the signals, scaled by text length.
  const scale = Math.max(1, words / 25);
  let formality = 0.5;
  formality += (c.formal * 0.12) / scale;
  formality -= ((c.informal * 0.12) + (contractions * 0.05) + (exclamations * 0.06) + (emoji * 0.1)) / scale;
  formality += Math.max(-0.1, Math.min(0.15, (avgLen - 14) * 0.01));
  formality = Math.max(0, Math.min(1, formality));

  const raw = [
    ['Friendly', c.positive + exclamations * 0.5 + emoji * 0.5],
    ['Concerned', c.negative],
    ['Urgent', c.urgent],
    ['Unsure', c.tentative],
    ['Confident', c.confident],
    ['Casual', c.informal + contractions * 0.3],
    ['Formal', c.formal],
  ];
  const tones = raw
    .filter(([, v]) => v > 0)
    .map(([name, v]) => ({ name, score: Math.min(1, v / scale / 2) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  return {
    words,
    sentences: sentences.length,
    formality: Math.round(formality * 100) / 100,
    formalityLabel: formality >= 0.65 ? 'Formal' : formality <= 0.35 ? 'Informal' : 'Neutral',
    tones: tones.length ? tones : [{ name: 'Neutral', score: 0.5 }],
  };
}

/** Rough reading ease (Flesch). Higher is easier. */
export function readingEase(text) {
  const words = countWords(text);
  const sentences = Math.max(1, splitSentences(text).length);
  if (!words) return null;
  const syllables = (String(text).toLowerCase().match(/[a-z]+/g) || []).reduce((s, w) => s + syllableCount(w), 0);
  return Math.round((206.835 - 1.015 * (words / sentences) - 84.6 * (syllables / words)) * 10) / 10;
}

export function syllableCount(word) {
  let w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 0;
  if (w.length <= 3) return 1;
  w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const groups = w.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}
