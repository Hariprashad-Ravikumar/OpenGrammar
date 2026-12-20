// Citation formatting for APA (7th), MLA (9th) and Chicago (17th, notes-bibliography,
// bibliography entry). Works offline from page metadata the user can edit.
//
// Source shape:
// { type: 'webpage'|'article'|'book', authors: [{ given, family }] | [{ literal }],
//   title, container (site, journal or book series), publisher, date: { year, month, day },
//   accessed: { year, month, day }, url, doi, volume, issue, pages, edition }

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MLA_MONTHS = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];

/** Parse "Ada Lovelace", "Lovelace, Ada" or "Lovelace, A. M." into { given, family }. */
export function parseName(raw) {
  const s = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!s) return null;
  if (s.includes(',')) {
    const [family, given] = s.split(',', 2).map((x) => x.trim());
    return { given: given || '', family };
  }
  const parts = s.split(' ');
  if (parts.length === 1) return { given: '', family: parts[0] };
  // Keep particles like "van der" with the family name.
  let i = parts.length - 1;
  while (i > 1 && /^(van|von|der|de|da|di|del|la|le|du|bin|al)$/i.test(parts[i - 1])) i--;
  return { given: parts.slice(0, i).join(' '), family: parts.slice(i).join(' ') };
}

export function normalizeAuthors(authors) {
  return (authors || [])
    .map((a) => (typeof a === 'string' ? parseName(a) : a))
    .filter((a) => a && (a.family || a.literal));
}

function initials(given) {
  return String(given || '')
    .split(/[\s]+/)
    .filter(Boolean)
    .map((part) => part.split('-').map((p) => (p ? p[0].toUpperCase() + '.' : '')).join('-'))
    .join(' ');
}

function fullName(a) {
  if (a.literal) return a.literal;
  return [a.given, a.family].filter(Boolean).join(' ');
}

function invertedName(a) {
  if (a.literal) return a.literal;
  return a.given ? `${a.family}, ${a.given}` : a.family;
}

function apaName(a) {
  if (a.literal) return a.literal;
  const i = initials(a.given);
  return i ? `${a.family}, ${i}` : a.family;
}

function endPunct(s) {
  const t = String(s || '').trim();
  return /[.?!]$/.test(t) ? t : `${t}.`;
}

function doiUrl(doi) {
  if (!doi) return '';
  const d = String(doi).trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, '');
  return `https://doi.org/${d}`;
}

function sentenceCase(title) {
  // APA asks for sentence case in titles of works. Keep acronyms and words after a colon.
  const t = String(title || '').trim();
  return t
    .split(/(\s+)/)
    .map((w, idx, arr) => {
      if (/^\s+$/.test(w)) return w;
      const prev = arr.slice(0, idx).join('').trimEnd();
      const first = idx === 0 || /[:?!.]$/.test(prev);
      if (first) return w[0].toUpperCase() + w.slice(1);
      if (/[A-Z].*[A-Z]/.test(w) || /\d/.test(w)) return w; // acronyms, model names
      return w.toLowerCase();
    })
    .join('');
}

function apaDate(date) {
  if (!date || !date.year) return '(n.d.)';
  if (date.month) {
    return `(${date.year}, ${MONTHS[date.month - 1]}${date.day ? ` ${date.day}` : ''})`;
  }
  return `(${date.year})`;
}

function apaAuthors(authors) {
  const a = authors.map(apaName);
  if (a.length === 0) return '';
  if (a.length === 1) return a[0];
  if (a.length <= 20) return `${a.slice(0, -1).join(', ')}, & ${a[a.length - 1]}`;
  return `${a.slice(0, 19).join(', ')}, . . . ${a[a.length - 1]}`;
}

function mlaAuthors(authors) {
  if (authors.length === 0) return '';
  if (authors.length === 1) return invertedName(authors[0]);
  if (authors.length === 2) return `${invertedName(authors[0])}, and ${fullName(authors[1])}`;
  return `${invertedName(authors[0])}, et al.`;
}

function chicagoAuthors(authors) {
  if (authors.length === 0) return '';
  if (authors.length === 1) return invertedName(authors[0]);
  if (authors.length <= 10) {
    const rest = authors.slice(1).map(fullName);
    return `${invertedName(authors[0])}, ${rest.length > 1 ? rest.slice(0, -1).join(', ') + ', and ' + rest[rest.length - 1] : 'and ' + rest[0]}`;
  }
  return `${invertedName(authors[0])}, ${authors.slice(1, 7).map(fullName).join(', ')}, et al.`;
}

function mlaDate(date) {
  if (!date || !date.year) return '';
  if (date.month) return `${date.day ? date.day + ' ' : ''}${MLA_MONTHS[date.month - 1]} ${date.year}`;
  return String(date.year);
}

function chicagoDate(date) {
  if (!date || !date.year) return 'n.d.';
  if (date.month) return `${MONTHS[date.month - 1]}${date.day ? ' ' + date.day : ''}, ${date.year}`;
  return String(date.year);
}

function stripProtocol(url) {
  return String(url || '').replace(/^https?:\/\//, '').replace(/\/$/, '');
}

/** Italic segments are wrapped in *asterisks* in `parts`; we render to text and HTML. */
function render(parts) {
  const joined = parts.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  const text = joined.replace(/\*/g, '');
  const html = escapeHtml(joined).replace(/\*([^*]+)\*/g, '<i>$1</i>');
  return { text, html };
}

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function formatApa(src) {
  const s = normalizeSource(src);
  const authors = apaAuthors(s.authors);
  const date = apaDate(s.date);
  const link = s.doi ? doiUrl(s.doi) : s.url;
  if (s.type === 'article') {
    const vol = s.volume ? `, *${s.volume}*${s.issue ? `(${s.issue})` : ''}` : '';
    const pages = s.pages ? `, ${s.pages.replace(/-/g, '–')}` : '';
    const head = authors ? `${endPunct(authors)} ${date}.` : `${endPunct(sentenceCase(s.title))} ${date}.`;
    return render([head, authors ? endPunct(sentenceCase(s.title)) : '', s.container ? `*${s.container}*${vol}${pages}.` : '', link]);
  }
  if (s.type === 'book') {
    const ed = s.edition ? ` (${s.edition} ed.)` : '';
    const head = authors ? `${endPunct(authors)} ${date}.` : `*${sentenceCase(s.title)}*${ed}. ${date}.`;
    return render([head, authors ? `*${sentenceCase(s.title)}*${ed}.` : '', s.publisher ? endPunct(s.publisher) : '', link]);
  }
  // Web page. Site name is left out when it matches the author.
  const site = s.container && s.container !== fullName(s.authors[0] || {}) ? endPunct(s.container) : '';
  const head = authors ? `${endPunct(authors)} ${date}.` : `*${sentenceCase(s.title)}*. ${date}.`;
  const retrieved = !s.date.year && s.accessed.year ? `Retrieved ${MONTHS[s.accessed.month - 1]} ${s.accessed.day}, ${s.accessed.year}, from` : '';
  return render([head, authors ? `*${sentenceCase(s.title)}*.` : '', site, retrieved, link]);
}

export function formatMla(src) {
  const s = normalizeSource(src);
  const authors = mlaAuthors(s.authors);
  const parts = [];
  if (authors) parts.push(endPunct(authors));
  if (s.type === 'book') {
    parts.push(`*${s.title}*.`);
    const ed = s.edition ? `${s.edition} ed., ` : '';
    const tail = [s.publisher, mlaDate(s.date)].filter(Boolean).join(', ');
    if (ed || tail) parts.push(endPunct(`${ed}${tail}`));
    if (s.doi) parts.push(endPunct(doiUrl(s.doi)));
    return render(parts);
  }
  parts.push(`"${endPunct(s.title)}"`);
  const container = [];
  if (s.container) container.push(`*${s.container}*`);
  if (s.type === 'article') {
    if (s.volume) container.push(`vol. ${s.volume}`);
    if (s.issue) container.push(`no. ${s.issue}`);
  } else if (s.publisher && s.publisher !== s.container) {
    container.push(s.publisher);
  }
  const date = mlaDate(s.date);
  if (date) container.push(date);
  if (s.pages) container.push(`pp. ${s.pages}`);
  const loc = s.doi ? doiUrl(s.doi) : stripProtocol(s.url);
  if (loc) container.push(loc);
  if (container.length) parts.push(endPunct(container.join(', ')));
  if (s.type === 'webpage' && !s.date.year && s.accessed.year) {
    parts.push(`Accessed ${s.accessed.day} ${MLA_MONTHS[s.accessed.month - 1]} ${s.accessed.year}.`);
  }
  return render(parts);
}

export function formatChicago(src) {
  const s = normalizeSource(src);
  const authors = chicagoAuthors(s.authors);
  const parts = [];
  if (authors) parts.push(endPunct(authors));
  const link = s.doi ? doiUrl(s.doi) : s.url;
  if (s.type === 'book') {
    parts.push(`*${s.title}*.`);
    if (s.edition) parts.push(`${s.edition} ed.`);
    const pub = [s.publisher, s.date.year].filter(Boolean).join(', ');
    if (pub) parts.push(endPunct(pub));
    if (link) parts.push(endPunct(link));
    return render(parts);
  }
  parts.push(`"${endPunct(s.title)}"`);
  if (s.type === 'article') {
    let j = s.container ? `*${s.container}*` : '';
    if (s.volume) j += ` ${s.volume}`;
    if (s.issue) j += `, no. ${s.issue}`;
    j += ` (${s.date.year || 'n.d.'})`;
    if (s.pages) j += `: ${s.pages.replace(/-/g, '–')}`;
    parts.push(endPunct(j.trim()));
  } else {
    const bits = [s.container, s.date.year ? chicagoDate(s.date) : ''].filter(Boolean);
    if (!s.date.year && s.accessed.year) bits.push(`accessed ${chicagoDate(s.accessed)}`);
    if (bits.length) parts.push(endPunct(bits.join(', ')));
  }
  if (link) parts.push(endPunct(link));
  return render(parts);
}

export function formatCitation(src, style = 'apa') {
  if (style === 'mla') return formatMla(src);
  if (style === 'chicago') return formatChicago(src);
  return formatApa(src);
}

/** Parse "2024-03-05", "2024/3/5", "March 5, 2024" or "2024" into { year, month, day }. */
export function parseDate(raw) {
  const s = String(raw || '').trim();
  if (!s) return {};
  let m = s.match(/^(\d{4})(?:[-/](\d{1,2})(?:[-/](\d{1,2}))?)?/);
  if (m) return clean({ year: +m[1], month: m[2] ? +m[2] : undefined, day: m[3] ? +m[3] : undefined });
  m = s.match(/^([A-Za-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})/);
  if (m) {
    const month = monthIndex(m[1]);
    if (month) return { year: +m[3], month, day: +m[2] };
  }
  m = s.match(/^(\d{1,2})\s+([A-Za-z]+)\.?\s+(\d{4})/);
  if (m) {
    const month = monthIndex(m[2]);
    if (month) return { year: +m[3], month, day: +m[1] };
  }
  m = s.match(/(\d{4})/);
  return m ? { year: +m[1] } : {};
}

function monthIndex(name) {
  const n = name.toLowerCase().slice(0, 3);
  const i = MONTHS.findIndex((mo) => mo.toLowerCase().startsWith(n));
  return i === -1 ? undefined : i + 1;
}

function clean(obj) {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && !Number.isNaN(v)));
}

export function normalizeSource(src) {
  const s = src || {};
  const type = ['webpage', 'article', 'book'].includes(s.type) ? s.type : 'webpage';
  return {
    type,
    authors: normalizeAuthors(s.authors),
    title: String(s.title || 'Untitled').trim(),
    container: String(s.container || '').trim(),
    publisher: String(s.publisher || '').trim(),
    date: typeof s.date === 'string' ? parseDate(s.date) : s.date || {},
    accessed: typeof s.accessed === 'string' ? parseDate(s.accessed) : s.accessed || {},
    url: String(s.url || '').trim(),
    doi: String(s.doi || '').trim(),
    volume: String(s.volume || '').trim(),
    issue: String(s.issue || '').trim(),
    pages: String(s.pages || '').trim(),
    edition: String(s.edition || '').trim(),
  };
}

/**
 * Read citation metadata from a page: Highwire/Google Scholar tags (citation_*),
 * Dublin Core, Open Graph and JSON-LD. `doc` is a DOM Document.
 */
export function extractMetadata(doc, url = '', now = new Date()) {
  const meta = (name) =>
    Array.from(doc.querySelectorAll(`meta[name="${name}" i], meta[property="${name}" i]`))
      .map((m) => (m.getAttribute('content') || '').trim())
      .filter(Boolean);
  const first = (...names) => {
    for (const n of names) {
      const v = meta(n)[0];
      if (v) return v;
    }
    return '';
  };

  let ld = {};
  for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const parsed = JSON.parse(script.textContent);
      const items = Array.isArray(parsed) ? parsed : parsed['@graph'] || [parsed];
      const hit = items.find((it) => /Article|BlogPosting|NewsArticle|ScholarlyArticle|Book|WebPage/i.test(String(it['@type'])));
      if (hit) {
        ld = hit;
        break;
      }
    } catch {
      /* ignore bad JSON-LD */
    }
  }
  const ldAuthors = (Array.isArray(ld.author) ? ld.author : ld.author ? [ld.author] : [])
    .map((a) => (typeof a === 'string' ? a : a && a.name))
    .filter(Boolean);

  let authorNames = meta('citation_author');
  if (!authorNames.length) authorNames = meta('dc.creator');
  if (!authorNames.length && ldAuthors.length) authorNames = ldAuthors;
  if (!authorNames.length) authorNames = meta('author').filter((a) => !/^https?:/.test(a));
  // "A and B" or "A, B" inside one tag.
  if (authorNames.length === 1 && / and /i.test(authorNames[0]) && !authorNames[0].includes(',')) {
    authorNames = authorNames[0].split(/ and /i);
  }

  const journal = first('citation_journal_title');
  const isBook = !!first('citation_isbn') || /Book/i.test(String(ld['@type'] || '')) || first('og:type') === 'book';
  const type = journal ? 'article' : isBook ? 'book' : 'webpage';
  const firstPage = first('citation_firstpage');
  const lastPage = first('citation_lastpage');

  const publisherLd = ld.publisher && (typeof ld.publisher === 'string' ? ld.publisher : ld.publisher.name);
  const title =
    first('citation_title', 'dc.title', 'og:title', 'twitter:title') || ld.headline || ld.name || (doc.title || '').trim();

  return {
    type,
    authors: authorNames.map(parseName).filter(Boolean),
    title,
    container: journal || first('og:site_name', 'application-name') || publisherLd || '',
    publisher: first('citation_publisher', 'dc.publisher') || publisherLd || '',
    date: parseDate(first('citation_publication_date', 'citation_date', 'dc.date', 'article:published_time', 'datePublished') || ld.datePublished || ''),
    accessed: { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() },
    url: first('citation_public_url', 'og:url') || url,
    doi: first('citation_doi', 'dc.identifier').replace(/^doi:\s*/i, '').match(/^10\./) ? first('citation_doi', 'dc.identifier').replace(/^doi:\s*/i, '') : '',
    volume: first('citation_volume'),
    issue: first('citation_issue'),
    pages: firstPage ? (lastPage ? `${firstPage}-${lastPage}` : firstPage) : '',
  };
}
