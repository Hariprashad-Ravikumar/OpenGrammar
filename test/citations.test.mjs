import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { formatApa, formatMla, formatChicago, formatCitation, parseName, parseDate, extractMetadata } from '../src/lib/citations.js';

const article = {
  type: 'article',
  authors: ['Ada Lovelace', 'Charles Babbage'],
  title: 'Notes on the analytical engine',
  container: 'Journal of Computing History',
  date: '2021-03-05',
  volume: '12',
  issue: '3',
  pages: '45-67',
  doi: '10.1234/jch.2021.45',
};

const webpage = {
  type: 'webpage',
  authors: [{ given: 'Grace', family: 'Hopper' }],
  title: 'How Compilers Work',
  container: 'Example Blog',
  date: { year: 2024, month: 7, day: 9 },
  url: 'https://example.com/compilers',
};

const book = {
  type: 'book',
  authors: ['Donald E. Knuth'],
  title: 'The Art of Computer Programming',
  publisher: 'Addison-Wesley',
  date: '1997',
  edition: '3rd',
};

test('parseName handles both orders and particles', () => {
  assert.deepEqual(parseName('Ada Lovelace'), { given: 'Ada', family: 'Lovelace' });
  assert.deepEqual(parseName('Lovelace, Ada'), { given: 'Ada', family: 'Lovelace' });
  assert.deepEqual(parseName('Ludwig van Beethoven'), { given: 'Ludwig', family: 'van Beethoven' });
  assert.equal(parseName(''), null);
});

test('parseDate reads common formats', () => {
  assert.deepEqual(parseDate('2021-03-05T10:00:00Z'), { year: 2021, month: 3, day: 5 });
  assert.deepEqual(parseDate('March 5, 2021'), { year: 2021, month: 3, day: 5 });
  assert.deepEqual(parseDate('5 Mar 2021'), { year: 2021, month: 3, day: 5 });
  assert.deepEqual(parseDate('2019'), { year: 2019 });
  assert.deepEqual(parseDate(''), {});
});

test('APA journal article', () => {
  assert.equal(
    formatApa(article).text,
    'Lovelace, A., & Babbage, C. (2021, March 5). Notes on the analytical engine. Journal of Computing History, 12(3), 45–67. https://doi.org/10.1234/jch.2021.45',
  );
  assert.match(formatApa(article).html, /<i>Journal of Computing History<\/i>, <i>12<\/i>\(3\)/);
});

test('APA web page and book', () => {
  assert.equal(formatApa(webpage).text, 'Hopper, G. (2024, July 9). How compilers work. Example Blog. https://example.com/compilers');
  assert.equal(formatApa(book).text, 'Knuth, D. E. (1997). The art of computer programming (3rd ed.). Addison-Wesley.');
});

test('MLA journal article, web page and book', () => {
  assert.equal(
    formatMla(article).text,
    'Lovelace, Ada, and Charles Babbage. "Notes on the analytical engine." Journal of Computing History, vol. 12, no. 3, 5 Mar. 2021, pp. 45-67, https://doi.org/10.1234/jch.2021.45.',
  );
  assert.equal(formatMla(webpage).text, 'Hopper, Grace. "How Compilers Work." Example Blog, 9 July 2024, example.com/compilers.');
  assert.equal(formatMla(book).text, 'Knuth, Donald E. The Art of Computer Programming. 3rd ed., Addison-Wesley, 1997.');
});

test('MLA uses et al. for three or more authors', () => {
  const s = { ...webpage, authors: ['A One', 'B Two', 'C Three'] };
  assert.match(formatMla(s).text, /^One, A, et al\./);
});

test('Chicago journal article, web page and book', () => {
  assert.equal(
    formatChicago(article).text,
    'Lovelace, Ada, and Charles Babbage. "Notes on the analytical engine." Journal of Computing History 12, no. 3 (2021): 45–67. https://doi.org/10.1234/jch.2021.45.',
  );
  assert.equal(formatChicago(webpage).text, 'Hopper, Grace. "How Compilers Work." Example Blog, July 9, 2024. https://example.com/compilers.');
  assert.equal(formatChicago(book).text, 'Knuth, Donald E. The Art of Computer Programming. 3rd ed. Addison-Wesley, 1997.');
});

test('a source with no author or date still formats', () => {
  const s = { type: 'webpage', title: 'Release notes', container: 'Docs', url: 'https://x.dev/notes', accessed: '2026-12-01' };
  assert.equal(formatApa(s).text, 'Release notes. (n.d.). Docs. Retrieved December 1, 2026, from https://x.dev/notes');
  assert.match(formatMla(s).text, /Accessed 1 Dec\. 2026\.$/);
  assert.match(formatChicago(s).text, /accessed December 1, 2026\./);
});

test('formatCitation picks the style', () => {
  assert.equal(formatCitation(book, 'mla').text, formatMla(book).text);
  assert.equal(formatCitation(book, 'unknown').text, formatApa(book).text);
});

test('extractMetadata reads Google Scholar tags', () => {
  const { window } = new JSDOM(`<!doctype html><head>
    <meta name="citation_title" content="Lattice results">
    <meta name="citation_author" content="Ravikumar, Hari">
    <meta name="citation_author" content="Engelhardt, Michael">
    <meta name="citation_journal_title" content="Physical Review D">
    <meta name="citation_publication_date" content="2025/02/14">
    <meta name="citation_volume" content="111"><meta name="citation_issue" content="3">
    <meta name="citation_firstpage" content="034501">
    <meta name="citation_doi" content="10.1103/PhysRevD.111.034501">
  </head>`);
  const m = extractMetadata(window.document, 'https://journals.example/abs', new Date(2026, 11, 20));
  assert.equal(m.type, 'article');
  assert.deepEqual(m.authors, [{ given: 'Hari', family: 'Ravikumar' }, { given: 'Michael', family: 'Engelhardt' }]);
  assert.deepEqual(m.date, { year: 2025, month: 2, day: 14 });
  assert.equal(m.doi, '10.1103/PhysRevD.111.034501');
  assert.equal(m.pages, '034501');
  assert.equal(formatApa(m).text, 'Ravikumar, H., & Engelhardt, M. (2025, February 14). Lattice results. Physical Review D, 111(3), 034501. https://doi.org/10.1103/PhysRevD.111.034501');
});

test('extractMetadata falls back to Open Graph and JSON-LD', () => {
  const { window } = new JSDOM(`<!doctype html><head><title>Fallback</title>
    <meta property="og:title" content="A post about tests">
    <meta property="og:site_name" content="Dev Notes">
    <script type="application/ld+json">{"@type":"BlogPosting","author":{"@type":"Person","name":"Lin Chen"},"datePublished":"2023-11-02"}</script>
  </head>`);
  const m = extractMetadata(window.document, 'https://dev.example/post', new Date(2026, 0, 2));
  assert.equal(m.type, 'webpage');
  assert.equal(m.title, 'A post about tests');
  assert.equal(m.container, 'Dev Notes');
  assert.deepEqual(m.authors, [{ given: 'Lin', family: 'Chen' }]);
  assert.deepEqual(m.date, { year: 2023, month: 11, day: 2 });
  assert.deepEqual(m.accessed, { year: 2026, month: 1, day: 2 });
  assert.equal(m.url, 'https://dev.example/post');
});
