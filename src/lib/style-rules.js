// Style and clarity checks that run instantly in the page, with no server.
// They complement LanguageTool with the preference toggles people usually pay for.

import { countWords, splitSentences } from './text.js';

const IRREGULAR_PARTICIPLES = [
  'arisen', 'awoken', 'beaten', 'become', 'begun', 'bent', 'bet', 'bitten', 'blown', 'broken', 'brought',
  'built', 'bought', 'caught', 'chosen', 'come', 'cut', 'dealt', 'done', 'drawn', 'driven', 'eaten',
  'fallen', 'felt', 'fought', 'found', 'forgiven', 'forgotten', 'frozen', 'given', 'gone', 'grown', 'hung',
  'heard', 'held', 'hidden', 'hit', 'hurt', 'kept', 'known', 'laid', 'led', 'left', 'lent', 'let', 'lost',
  'made', 'meant', 'met', 'paid', 'put', 'read', 'ridden', 'run', 'said', 'seen', 'sent', 'set', 'shaken',
  'shown', 'shut', 'sold', 'sought', 'spent', 'spoken', 'spread', 'stolen', 'struck', 'sung', 'sunk',
  'taken', 'taught', 'thought', 'thrown', 'told', 'torn', 'understood', 'undertaken', 'won', 'woken',
  'worn', 'written',
];

// Words ending in -ed that are usually adjectives after "be", not passive verbs.
const ED_ADJECTIVES = new Set([
  'tired', 'interested', 'excited', 'bored', 'worried', 'scared', 'pleased', 'surprised', 'married',
  'confused', 'satisfied', 'disappointed', 'concerned', 'embarrassed', 'exhausted', 'qualified',
  'needed', 'supposed', 'used', 'based', 'related', 'involved', 'located', 'detailed', 'advanced',
  'experienced', 'limited', 'talented', 'complicated', 'sophisticated', 'dedicated', 'determined',
  'prepared', 'relaxed', 'stressed', 'annoyed', 'amazed', 'shocked', 'thrilled', 'delighted',
]);

const PASSIVE_RE = new RegExp(
  String.raw`\b(am|is|are|was|were|be|been|being|get|gets|got|gotten)\s+(?:(?:not|never|also|already|often|always|being)\s+)?(?:\w+ly\s+)?(\w+ed|${IRREGULAR_PARTICIPLES.join('|')})\b(\s+by\b)?`,
  'gi',
);

export const WORDY_PHRASES = [
  ['in order to', 'to'],
  ['due to the fact that', 'because'],
  ['owing to the fact that', 'because'],
  ['in spite of the fact that', 'although'],
  ['despite the fact that', 'although'],
  ['at this point in time', 'now'],
  ['at the present time', 'now'],
  ['in the event that', 'if'],
  ['for the purpose of', 'to'],
  ['with regard to', 'about'],
  ['with respect to', 'about'],
  ['in regard to', 'about'],
  ['a large number of', 'many'],
  ['a majority of', 'most'],
  ['has the ability to', 'can'],
  ['have the ability to', 'can'],
  ['is able to', 'can'],
  ['are able to', 'can'],
  ['prior to', 'before'],
  ['subsequent to', 'after'],
  ['in close proximity to', 'near'],
  ['make a decision', 'decide'],
  ['made a decision', 'decided'],
  ['come to the conclusion', 'conclude'],
  ['came to the conclusion', 'concluded'],
  ['give consideration to', 'consider'],
  ['take into consideration', 'consider'],
  ['each and every', 'every'],
  ['first and foremost', 'first'],
  ['until such time as', 'until'],
  ['in the near future', 'soon'],
  ['it is important to note that', ''],
  ['it should be noted that', ''],
  ['needless to say,', ''],
  ['the fact that', 'that'],
  ['very unique', 'unique'],
  ['completely finished', 'finished'],
  ['end result', 'result'],
  ['past history', 'history'],
  ['free gift', 'gift'],
  ['basic fundamentals', 'fundamentals'],
];

const HEDGES = [
  'i think', 'i believe', 'i feel like', 'i guess', 'kind of', 'sort of', 'just wanted to', 'maybe',
  'perhaps', 'somewhat', 'a little bit', 'probably', 'hopefully', 'i hope', 'it seems', 'it seems like',
  'in my opinion', 'i was wondering if',
];

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function phraseRegex(phrases) {
  const sorted = phrases.slice().sort((a, b) => b.length - a.length);
  return new RegExp(`(?<![\\p{L}\\p{N}])(${sorted.map(escapeRe).join('|')})(?![\\p{L}\\p{N}])`, 'giu');
}

const WORDY_MAP = new Map(WORDY_PHRASES.map(([k, v]) => [k, v]));
const WORDY_RE = phraseRegex(WORDY_PHRASES.map(([k]) => k));
const HEDGE_RE = phraseRegex(HEDGES);

function issue(id, offset, original, props) {
  return { id: `local:${id}:${offset}:${original.length}`, source: 'local', offset, length: original.length, original, ruleId: `OG_${id.toUpperCase()}`, ...props };
}

export function findPassiveVoice(text) {
  const out = [];
  PASSIVE_RE.lastIndex = 0;
  let m;
  while ((m = PASSIVE_RE.exec(text))) {
    const participle = m[2].toLowerCase();
    const hasBy = !!m[3];
    if (!hasBy && ED_ADJECTIVES.has(participle)) continue;
    const original = m[0].replace(/\s+by$/i, '');
    out.push(
      issue('passive', m.index, original, {
        category: 'clarity',
        kind: 'passive',
        title: 'Passive voice',
        message: 'This sentence uses the passive voice. Naming who does the action usually reads more clearly.',
        replacements: [],
        aiFix: 'active',
      }),
    );
  }
  return out;
}

export function findWordyPhrases(text) {
  const out = [];
  WORDY_RE.lastIndex = 0;
  let m;
  while ((m = WORDY_RE.exec(text))) {
    const original = m[0];
    let replacement = WORDY_MAP.get(original.toLowerCase()) ?? '';
    let length = original.length;
    // When the whole phrase is removed, take the following space with it.
    if (replacement === '' && text[m.index + length] === ' ') length += 1;
    if (replacement && original[0] === original[0].toUpperCase() && original[0] !== original[0].toLowerCase()) {
      replacement = replacement[0].toUpperCase() + replacement.slice(1);
    }
    out.push({
      ...issue('wordy', m.index, text.slice(m.index, m.index + length), {
        category: 'clarity',
        kind: 'wordy',
        title: replacement ? 'Wordy phrase' : 'Unneeded phrase',
        message: replacement ? `"${original}" can usually be shortened to "${replacement}".` : `"${original}" adds words without adding meaning.`,
        replacements: [replacement],
      }),
    });
  }
  return out;
}

export function findLongSentences(text, maxWords = 35) {
  const out = [];
  for (const s of splitSentences(text)) {
    const words = countWords(s.text);
    if (words > maxWords) {
      out.push(
        issue('long', s.start, s.text, {
          category: 'clarity',
          kind: 'long',
          title: 'Long sentence',
          message: `This sentence has ${words} words. Splitting it may make it easier to follow.`,
          replacements: [],
          aiFix: 'split',
        }),
      );
    }
  }
  return out;
}

export function findHedges(text) {
  const out = [];
  HEDGE_RE.lastIndex = 0;
  let m;
  while ((m = HEDGE_RE.exec(text))) {
    let len = m[0].length;
    if (text[m.index + len] === ' ') len += 1;
    out.push(
      issue('hedge', m.index, text.slice(m.index, m.index + len), {
        category: 'style',
        kind: 'hedge',
        title: 'Hedging',
        message: `"${m[0]}" can make you sound unsure. Remove it if you mean what you are saying.`,
        replacements: [''],
        aiFix: 'confident',
      }),
    );
  }
  return out;
}

// Lists like "red, white and blue". Kept simple on purpose: up to three words per item.
const LIST_ITEM = String.raw`[\p{L}\p{N}'’-]+(?: [\p{L}\p{N}'’-]+){0,2}`;
const MISSING_OXFORD_RE = new RegExp(String.raw`(${LIST_ITEM}), (${LIST_ITEM})( (?:and|or) )(${LIST_ITEM})`, 'gu');
const HAS_OXFORD_RE = new RegExp(String.raw`(${LIST_ITEM}), (${LIST_ITEM})(,)( (?:and|or) )`, 'gu');

export function findOxfordComma(text, mode) {
  const out = [];
  if (mode === 'require') {
    MISSING_OXFORD_RE.lastIndex = 0;
    let m;
    while ((m = MISSING_OXFORD_RE.exec(text))) {
      if (/\b(and|or)\b/i.test(m[2])) continue;
      const pos = m.index + m[1].length + 2 + m[2].length;
      out.push(
        issue('oxford', pos, '', {
          category: 'style',
          kind: 'oxford',
          title: 'Add a serial comma',
          message: 'Your settings ask for a comma before the last item in a list.',
          replacements: [','],
        }),
      );
      MISSING_OXFORD_RE.lastIndex = pos + 1;
    }
  } else if (mode === 'avoid') {
    HAS_OXFORD_RE.lastIndex = 0;
    let m;
    while ((m = HAS_OXFORD_RE.exec(text))) {
      const pos = m.index + m[1].length + 2 + m[2].length;
      out.push(
        issue('oxford', pos, ',', {
          category: 'style',
          kind: 'oxford',
          title: 'Remove the serial comma',
          message: 'Your settings ask for no comma before the last item in a list.',
          replacements: [''],
        }),
      );
    }
  }
  // Zero-length insert points still need something to underline: use the previous word.
  return out.map((i) => {
    if (i.length > 0) return i;
    const before = text.slice(0, i.offset);
    const wordStart = before.search(/[\p{L}\p{N}'’-]+$/u);
    const start = wordStart === -1 ? i.offset : wordStart;
    const original = text.slice(start, i.offset);
    return { ...i, offset: start, length: original.length, original, replacements: [original + ','] };
  });
}

/** Run every enabled local rule. */
export function runStyleRules(text, rules = {}) {
  const out = [];
  if (rules.passiveVoice !== false) out.push(...findPassiveVoice(text));
  if (rules.wordyPhrases !== false) out.push(...findWordyPhrases(text));
  if (rules.longSentences !== false) out.push(...findLongSentences(text, rules.longSentenceWords || 35));
  if (rules.hedging !== false) out.push(...findHedges(text));
  if (rules.oxfordComma && rules.oxfordComma !== 'off') out.push(...findOxfordComma(text, rules.oxfordComma));
  const disabled = new Set(rules.disabledRuleIds || []);
  return out.filter((i) => !disabled.has(i.ruleId));
}
