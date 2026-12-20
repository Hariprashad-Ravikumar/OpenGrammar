// Combine results from LanguageTool and the local rules into one clean list.

import { hasWord } from './dictionary.js';

const PRIORITY = { correctness: 0, clarity: 1, style: 2 };

function overlaps(a, b) {
  return a.offset < b.offset + b.length && b.offset < a.offset + a.length;
}

/**
 * @param {object[]} issues  raw issues from every source
 * @param {object} opts { dictionary: string[], dismissed: Set<string>, disabledRuleIds: string[] }
 * Returns issues sorted by offset. Whole-sentence issues are kept but marked inline:false
 * so the page only underlines word-level problems.
 */
export function mergeIssues(issues, opts = {}) {
  const dictionary = opts.dictionary || [];
  const dismissed = opts.dismissed || new Set();
  const disabled = new Set(opts.disabledRuleIds || []);
  const candidates = issues.filter((i) => {
    if (disabled.has(i.ruleId)) return false;
    if (dismissed.has(dismissKey(i))) return false;
    if (i.kind === 'spelling' && hasWord(dictionary, i.original)) return false;
    return true;
  });

  const inline = candidates.filter((i) => i.kind !== 'long');
  const sentenceLevel = candidates.filter((i) => i.kind === 'long').map((i) => ({ ...i, inline: false }));

  inline.sort((a, b) => (PRIORITY[a.category] ?? 9) - (PRIORITY[b.category] ?? 9) || a.offset - b.offset || b.length - a.length);
  const kept = [];
  for (const i of inline) {
    if (kept.some((k) => overlaps(k, i))) continue;
    kept.push({ ...i, inline: true });
  }
  return [...kept, ...sentenceLevel].sort((a, b) => a.offset - b.offset || (a.inline === b.inline ? 0 : a.inline ? -1 : 1));
}

/** Key used to remember a dismissed card: same rule on the same words. */
export function dismissKey(issue) {
  return `${issue.ruleId}|${String(issue.original).toLowerCase()}`;
}

export function countByCategory(issues) {
  const counts = { correctness: 0, clarity: 0, style: 0 };
  for (const i of issues) if (i.category in counts) counts[i.category]++;
  return counts;
}

/** Score from 0 to 100 that drops as issues per 100 words rise. */
export function writingScore(issues, wordCount) {
  if (!wordCount) return 100;
  const weight = { correctness: 3, clarity: 1.5, style: 1 };
  const penalty = issues.reduce((sum, i) => sum + (weight[i.category] || 1), 0);
  const per100 = (penalty / wordCount) * 100;
  // Smooth falloff: about 82 at 10 weighted issues per 100 words, about 37 at 50.
  return Math.max(0, Math.min(100, Math.round(100 * Math.exp(-per100 / 50))));
}
