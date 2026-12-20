// Personal dictionary: words the user never wants flagged as misspelled.

export function normalizeWord(word) {
  return String(word || '').trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').toLowerCase();
}

export function addWord(list, word) {
  const w = String(word || '').trim();
  if (!normalizeWord(w)) return list.slice();
  if (hasWord(list, w)) return list.slice();
  return [...list, w].sort((a, b) => a.localeCompare(b));
}

export function removeWord(list, word) {
  const key = normalizeWord(word);
  return list.filter((w) => normalizeWord(w) !== key);
}

export function hasWord(list, word) {
  const key = normalizeWord(word);
  return !!key && list.some((w) => normalizeWord(w) === key);
}

/** Parse a pasted block of words (newline, comma or space separated). */
export function parseWordList(text) {
  const out = [];
  for (const raw of String(text || '').split(/[\n,]+/)) {
    const w = raw.trim();
    if (w && !out.some((x) => normalizeWord(x) === normalizeWord(w))) out.push(w);
  }
  return out;
}
