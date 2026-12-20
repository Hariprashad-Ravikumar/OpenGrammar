// Small text utilities shared by the checker and the UI.

/** Replace text[start, end) with replacement. */
export function applyReplacement(text, start, end, replacement) {
  return text.slice(0, start) + replacement + text.slice(end);
}

/**
 * Find the single edited region between two strings.
 * Returns { start, oldEnd, newEnd } so that old[start,oldEnd) became new[start,newEnd).
 */
export function diffRegion(oldText, newText) {
  let start = 0;
  const minLen = Math.min(oldText.length, newText.length);
  while (start < minLen && oldText[start] === newText[start]) start++;
  let oldEnd = oldText.length;
  let newEnd = newText.length;
  while (oldEnd > start && newEnd > start && oldText[oldEnd - 1] === newText[newEnd - 1]) {
    oldEnd--;
    newEnd--;
  }
  return { start, oldEnd, newEnd };
}

/**
 * Keep issues valid while the user types: shift issues after the edit, drop the ones
 * that touch it. Issues have { offset, length }.
 */
export function rebaseIssues(issues, oldText, newText) {
  if (oldText === newText) return issues.slice();
  const { start, oldEnd, newEnd } = diffRegion(oldText, newText);
  const delta = newEnd - oldEnd;
  const out = [];
  const inserted = newText.slice(start, newEnd);
  const wordAtStart = /\w/.test(inserted[0] || '') || (oldEnd > start && /\w/.test(oldText[start]));
  const wordAtEnd = /\w/.test(inserted[inserted.length - 1] || '') || (oldEnd > start && /\w/.test(oldText[oldEnd - 1]));
  for (const issue of issues) {
    const end = issue.offset + issue.length;
    if (end <= start) {
      // Before the edit. If the edit is glued to the end of this word, the user is
      // still typing it, so the old result no longer applies.
      if (end === start && wordAtStart) continue;
      out.push(issue);
    } else if (issue.offset >= oldEnd) {
      if (issue.offset === oldEnd && wordAtEnd) continue;
      out.push({ ...issue, offset: issue.offset + delta });
    }
  }
  return out;
}

/** Sentence that contains `offset`, as { start, end, text }. */
export function sentenceAt(text, offset) {
  const re = /[^.!?\n]+(?:[.!?]+["')\]]*|\n|$)/g;
  let m;
  while ((m = re.exec(text))) {
    if (m[0].length === 0) {
      re.lastIndex++;
      continue;
    }
    const start = m.index;
    const end = m.index + m[0].length;
    if (offset >= start && offset < end) {
      const lead = m[0].length - m[0].trimStart().length;
      const trail = m[0].length - m[0].trimEnd().length;
      return { start: start + lead, end: end - trail, text: m[0].trim() };
    }
  }
  return { start: 0, end: text.length, text: text.trim() };
}

/** Split text into sentences with their offsets. */
export function splitSentences(text) {
  const out = [];
  const re = /[^.!?\n]+(?:[.!?]+["')\]]*|(?=\n)|$)/g;
  let m;
  while ((m = re.exec(text))) {
    if (m[0].length === 0) {
      re.lastIndex++;
      continue;
    }
    const raw = m[0];
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const lead = raw.length - raw.trimStart().length;
    out.push({ start: m.index + lead, end: m.index + lead + trimmed.length, text: trimmed });
  }
  return out;
}

export function countWords(text) {
  const m = String(text || '').match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu);
  return m ? m.length : 0;
}

/** Keep a replacement's capitalisation in line with the text it replaces. */
export function matchCase(original, replacement) {
  if (!replacement) return replacement;
  if (original && original[0] === original[0].toUpperCase() && original[0] !== original[0].toLowerCase()) {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}
