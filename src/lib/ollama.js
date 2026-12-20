// Client for a local Ollama server (https://github.com/ollama/ollama/blob/main/docs/api.md).
// Used for rewrites, tone feedback, word choice and drafting. Text never leaves the machine.

export const REWRITE_MODES = {
  improve: 'Fix grammar and make the text clearer and smoother. Keep the meaning and the voice.',
  shorter: 'Make the text shorter and more direct. Keep every fact.',
  clearer: 'Make the text easier to understand. Use plain words and short sentences.',
  simplify: 'Rewrite for a general reader at about an 8th-grade reading level.',
  expand: 'Expand the text with a little more detail and explanation, without adding new facts.',
  formal: 'Make the tone more formal and polished.',
  casual: 'Make the tone more relaxed and conversational.',
  friendly: 'Make the tone warmer and friendlier.',
  confident: 'Make the writer sound more confident. Remove hedging words.',
  academic: 'Rewrite in an academic register suitable for a paper or thesis. Be precise and avoid casual words.',
  technical: 'Rewrite for a technical audience. Be precise and concise.',
  professional: 'Rewrite in a professional business tone.',
  active: 'Rewrite the text in the active voice. Name who does the action if the text makes it clear.',
  split: 'Split the text into two or three shorter sentences.',
};

const SYSTEM_EDITOR =
  'You are a careful copy editor. You return only the edited text: no preamble, no quotes around it, no notes. ' +
  'Keep names, numbers, dates, links and technical terms exactly as they are. Do not invent facts. ' +
  'Keep the original language. Keep line breaks unless asked to change them.';

export function buildRewriteMessages(text, mode, extra = '') {
  const instruction = REWRITE_MODES[mode] || REWRITE_MODES.improve;
  return [
    { role: 'system', content: SYSTEM_EDITOR },
    { role: 'user', content: `${instruction}${extra ? ' ' + extra : ''}\n\nText:\n${text}` },
  ];
}

export function buildToneMessages(text) {
  return [
    {
      role: 'system',
      content:
        'You analyse the tone of writing. Answer with JSON only, in this shape: ' +
        '{"tones":[{"name":"Friendly","score":0.8}],"formality":"formal|neutral|informal","audience":"who it seems written for","summary":"one sentence on how it will come across","suggestions":["short tip"]}. ' +
        'Give at most three tones and at most three suggestions.',
    },
    { role: 'user', content: text },
  ];
}

export const AUDIENCES = {
  general: 'a general reader',
  academic: 'an academic reviewer reading a paper or thesis',
  technical: 'an engineer reading technical documentation',
  professional: 'a busy colleague or manager reading a work message',
};

export function buildFeedbackMessages(text, audience = 'general') {
  const who = AUDIENCES[audience] || AUDIENCES.general;
  return [
    {
      role: 'system',
      content:
        `You review writing for ${who}. Answer with JSON only: ` +
        '{"overall":"one sentence","items":[{"quote":"exact words from the text","problem":"what is wrong","suggestion":"how to fix it"}]}. ' +
        'Give at most five items. Quote the text exactly.',
    },
    { role: 'user', content: text },
  ];
}

export function buildWordMessages(word, sentence) {
  return [
    {
      role: 'system',
      content:
        'You are a dictionary and thesaurus. Answer with JSON only: ' +
        '{"definition":"short definition as used in the sentence","synonyms":["word"]}. ' +
        'Give up to six synonyms that fit the sentence.',
    },
    { role: 'user', content: `Word: ${word}\nSentence: ${sentence}` },
  ];
}

export function buildDraftMessages(instruction, context = '') {
  return [
    {
      role: 'system',
      content:
        'You help people write. Follow the request and return only the text to insert, with no preamble. ' +
        'Do not invent specific facts such as names, numbers or dates; use a placeholder like [date] instead.',
    },
    { role: 'user', content: context ? `Request: ${instruction}\n\nWhat I have written so far:\n${context}` : `Request: ${instruction}` },
  ];
}

/** Strip the wrappers small models like to add around an answer. */
export function cleanModelText(raw) {
  let t = String(raw || '').trim();
  t = t.replace(/^```[a-z]*\n?/i, '').replace(/\n?```$/, '').trim();
  t = t.replace(/^(?:sure|okay|ok|certainly)[,!.]?\s+/i, '');
  t = t.replace(/^(?:here(?:'s| is) (?:the |a |your )?(?:edited|rewritten|revised|improved|updated)?\s*(?:text|version|sentence|draft)?[^:\n]*:)\s*/i, '');
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith('“') && t.endsWith('”'))) t = t.slice(1, -1).trim();
  return t;
}

/** Parse a JSON answer, tolerating text around the object. */
export function parseJsonAnswer(raw) {
  const s = String(raw || '').trim();
  try {
    return JSON.parse(s);
  } catch {
    const start = s.indexOf('{');
    const end = s.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(s.slice(start, end + 1));
      } catch {
        /* fall through */
      }
    }
  }
  return null;
}

export async function chat(settings, messages, { json = false, temperature = 0.3, signal, fetchImpl = fetch } = {}) {
  const res = await fetchImpl(`${settings.ollamaUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: settings.ollamaModel,
      messages,
      stream: false,
      ...(json ? { format: 'json' } : {}),
      options: { temperature },
    }),
    signal,
  });
  if (res.status === 403) {
    throw new Error('Ollama refused the request (403). Start Ollama with OLLAMA_ORIGINS=chrome-extension://* so it accepts calls from the extension.');
  }
  if (res.status === 404) {
    throw new Error(`Ollama has no model named "${settings.ollamaModel}". Run: ollama pull ${settings.ollamaModel}`);
  }
  if (!res.ok) throw new Error(`Ollama answered ${res.status}`);
  const data = await res.json();
  return (data && data.message && data.message.content) || '';
}

/** Run one AI task. Returns { text } or { data } depending on the task. */
export async function runTask(settings, task, payload, opts = {}) {
  switch (task) {
    case 'rewrite': {
      const out = await chat(settings, buildRewriteMessages(payload.text, payload.mode, payload.extra), opts);
      return { text: cleanModelText(out) };
    }
    case 'tone': {
      const out = await chat(settings, buildToneMessages(payload.text), { ...opts, json: true, temperature: 0.1 });
      return { data: normalizeTone(parseJsonAnswer(out)) };
    }
    case 'feedback': {
      const out = await chat(settings, buildFeedbackMessages(payload.text, payload.audience), { ...opts, json: true, temperature: 0.2 });
      return { data: normalizeFeedback(parseJsonAnswer(out), payload.text) };
    }
    case 'word': {
      const out = await chat(settings, buildWordMessages(payload.word, payload.sentence), { ...opts, json: true, temperature: 0.1 });
      const data = parseJsonAnswer(out) || {};
      return { data: { definition: String(data.definition || ''), synonyms: toStringList(data.synonyms).slice(0, 6) } };
    }
    case 'draft': {
      const out = await chat(settings, buildDraftMessages(payload.instruction, payload.context), { ...opts, temperature: 0.7 });
      return { text: cleanModelText(out) };
    }
    default:
      throw new Error(`Unknown AI task: ${task}`);
  }
}

export function normalizeTone(data) {
  const d = data || {};
  const tones = (Array.isArray(d.tones) ? d.tones : [])
    .map((t) => (typeof t === 'string' ? { name: t, score: 0.5 } : { name: String(t.name || ''), score: clamp01(Number(t.score)) }))
    .filter((t) => t.name)
    .slice(0, 3);
  return {
    tones,
    formality: ['formal', 'neutral', 'informal'].includes(String(d.formality).toLowerCase()) ? String(d.formality).toLowerCase() : 'neutral',
    audience: String(d.audience || ''),
    summary: String(d.summary || ''),
    suggestions: toStringList(d.suggestions).slice(0, 3),
  };
}

export function normalizeFeedback(data, text = '') {
  const d = data || {};
  const items = (Array.isArray(d.items) ? d.items : [])
    .map((i) => ({ quote: String(i.quote || ''), problem: String(i.problem || ''), suggestion: String(i.suggestion || '') }))
    .filter((i) => i.problem || i.suggestion)
    .slice(0, 5)
    .map((i) => ({ ...i, offset: i.quote ? text.indexOf(i.quote) : -1 }));
  return { overall: String(d.overall || ''), items };
}

function toStringList(v) {
  return (Array.isArray(v) ? v : []).map((x) => String(x).trim()).filter(Boolean);
}

function clamp01(n) {
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0.5;
}

export async function listModels(settings, fetchImpl = fetch) {
  const res = await fetchImpl(`${settings.ollamaUrl}/api/tags`);
  if (!res.ok) throw new Error(`Ollama answered ${res.status}`);
  const data = await res.json();
  return ((data && data.models) || []).map((m) => m.name);
}
