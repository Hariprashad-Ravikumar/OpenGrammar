// Client for a LanguageTool server running on the user's own machine.
// API reference: https://languagetool.org/http-api/ (POST /v2/check).

const PUNCTUATION_CATEGORIES = new Set(['PUNCTUATION', 'TYPOGRAPHY', 'COMPOUNDING']);
const CONFUSED_CATEGORIES = new Set(['CONFUSED_WORDS', 'COLLOCATIONS', 'SEMANTICS']);
const STYLE_CATEGORIES = new Set(['STYLE', 'REDUNDANCY', 'PLAIN_ENGLISH', 'REPETITIONS_STYLE', 'CASING_STYLE', 'TEXT_ANALYSIS', 'MISC_STYLE', 'WIKIPEDIA', 'GENDER_NEUTRALITY']);

/** Build the form body for POST /v2/check. */
export function buildCheckParams(text, settings) {
  const params = new URLSearchParams();
  params.set('text', text);
  params.set('language', settings.language || 'auto');
  if ((settings.language || 'auto') === 'auto' && settings.preferredVariants) {
    params.set('preferredVariants', settings.preferredVariants);
  }
  const disabledCategories = [];
  const rules = settings.rules || {};
  if (rules.spelling === false) disabledCategories.push('TYPOS');
  if (rules.punctuation === false) disabledCategories.push('PUNCTUATION', 'TYPOGRAPHY');
  if (rules.confusedWords === false) disabledCategories.push('CONFUSED_WORDS');
  if (rules.languageToolStyle === false) disabledCategories.push('STYLE', 'REDUNDANCY', 'PLAIN_ENGLISH', 'REPETITIONS_STYLE');
  if (disabledCategories.length) params.set('disabledCategories', disabledCategories.join(','));
  const disabledRules = (rules.disabledRuleIds || []).filter(Boolean);
  if (disabledRules.length) params.set('disabledRules', disabledRules.join(','));
  return params;
}

/** Decide which bucket a LanguageTool match belongs to. */
export function classifyMatch(match) {
  const rule = match.rule || {};
  const cat = (rule.category && rule.category.id) || '';
  const issueType = rule.issueType || '';
  if (issueType === 'misspelling' || cat === 'TYPOS') return { category: 'correctness', kind: 'spelling' };
  if (CONFUSED_CATEGORIES.has(cat)) return { category: 'correctness', kind: 'confused' };
  if (PUNCTUATION_CATEGORIES.has(cat) || issueType === 'typographical' || issueType === 'whitespace') {
    return { category: 'correctness', kind: 'punctuation' };
  }
  if (STYLE_CATEGORIES.has(cat) || issueType === 'style' || issueType === 'register' || issueType === 'locale-violation') {
    return { category: 'style', kind: 'style' };
  }
  return { category: 'correctness', kind: 'grammar' };
}

/** Turn a /v2/check response into OpenGrammar issues. */
export function parseCheckResponse(json, text, settings = {}) {
  const rules = settings.rules || {};
  const issues = [];
  for (const m of (json && json.matches) || []) {
    if (typeof m.offset !== 'number' || typeof m.length !== 'number') continue;
    if (m.offset < 0 || m.offset + m.length > text.length) continue;
    const { category, kind } = classifyMatch(m);
    if (kind === 'grammar' && rules.grammar === false) continue;
    if (kind === 'spelling' && rules.spelling === false) continue;
    const rule = m.rule || {};
    issues.push({
      id: `lt:${rule.id || 'rule'}:${m.offset}:${m.length}`,
      source: 'languagetool',
      offset: m.offset,
      length: m.length,
      original: text.slice(m.offset, m.offset + m.length),
      category,
      kind,
      title: m.shortMessage || (rule.category && rule.category.name) || 'Suggestion',
      message: m.message || '',
      replacements: (m.replacements || []).slice(0, 5).map((r) => r.value),
      ruleId: rule.id || '',
      ruleDescription: rule.description || '',
    });
  }
  return issues;
}

export async function checkText(text, settings, fetchImpl = fetch) {
  const url = `${settings.languageToolUrl}/v2/check`;
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: buildCheckParams(text, settings).toString(),
  });
  if (!res.ok) throw new Error(`LanguageTool answered ${res.status}`);
  const json = await res.json();
  return { issues: parseCheckResponse(json, text, settings), language: json.language || null };
}

export async function ping(settings, fetchImpl = fetch) {
  const res = await fetchImpl(`${settings.languageToolUrl}/v2/languages`);
  if (!res.ok) throw new Error(`LanguageTool answered ${res.status}`);
  const langs = await res.json();
  return { ok: true, languages: Array.isArray(langs) ? langs.length : 0 };
}
