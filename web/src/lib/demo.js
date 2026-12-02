// Built-in sample catalogue for demo mode. Licences are the ones each source is expected to use;
// years for OpenStax titles are approximate edition years; popularity is made up. Live mode replaces all of it.
import { slugify, titleKey } from './constants.js';
import { GUIDE_META, GUIDE_ID } from './content.js';
import { pdCountries, pdBasis } from '../../../src/lib/pd.js';
const W = { sci: 'science', math: 'mathematics', tech: 'technology', biz: 'business', soc: 'social-sciences', lit: 'literature' };
const SRC = { OpenStax: 'https://openstax.org', LibreTexts: 'https://libretexts.org', Wikibooks: 'https://en.wikibooks.org', 'Standard Ebooks': 'https://standardebooks.org', 'OAPEN (demo)': 'https://www.oapen.org', 'Publisher (demo)': 'https://openlibrary.org' };
const DESC = { 'Life Sciences': 'A free open textbook on living systems.', 'Physical Sciences': 'A free open textbook on matter, energy and the universe.', Calculus: 'A free open calculus text with worked examples.', Algebra: 'A free open text building algebra skills step by step.', Statistics: 'A free open introduction to data and probability.', Programming: 'A community-written programming guide.', 'Digital Culture': 'Demo title that shows how a licence changes what you can do.', Economics: 'A free open textbook on how markets work.', Accounting: 'A free open textbook on financial accounting.', Management: 'A free open textbook on leading organisations.', Sociology: 'A free open textbook on how societies work.', Psychology: 'A free open textbook on mind and behaviour.', Government: 'A free open textbook on how government works.', 'Classic Novels': 'A classic novel in a clean, well-formatted edition.', 'Children\u2019s Classics': 'A classic story for young and old readers.' };
const YR = { 'Biology 2e': 2018, 'Anatomy and Physiology 2e': 2022, Microbiology: 2016, 'Chemistry 2e': 2019, 'University Physics, Vol. 1': 2016, 'Astronomy 2e': 2022, 'Calculus, Vol. 1': 2016, 'Calculus, Vol. 2': 2016, 'Calculus, Vol. 3': 2016, 'Algebra and Trigonometry': 2021, Prealgebra: 2020, 'Introductory Statistics': 2023, 'Principles of Economics 3e': 2022, 'Principles of Accounting, Vol. 1': 2019, Entrepreneurship: 2020, 'Principles of Management': 2019, 'Introduction to Sociology 3e': 2021, 'Psychology 2e': 2020, 'American Government 3e': 2021, 'Pride and Prejudice': 1813, Frankenstein: 1818, Dracula: 1897, 'Moby-Dick': 1851, 'Alice\u2019s Adventures in Wonderland': 1865 };
const DEATH = { 'Pride and Prejudice': 1817, Frankenstein: 1851, Dracula: 1912, 'Moby-Dick': 1891, 'Alice\u2019s Adventures in Wonderland': 1898, 'Demo: Public domain in the US only': 1950 };
const RAW = [
  ['Biology 2e', 'OpenStax', 'sci', 'Life Sciences', 'CC-BY', 'OpenStax'], ['Anatomy and Physiology 2e', 'OpenStax', 'sci', 'Life Sciences', 'CC-BY', 'OpenStax'], ['Microbiology', 'OpenStax', 'sci', 'Life Sciences', 'CC-BY', 'OpenStax'],
  ['Chemistry 2e', 'OpenStax', 'sci', 'Physical Sciences', 'CC-BY', 'OpenStax'], ['University Physics, Vol. 1', 'OpenStax', 'sci', 'Physical Sciences', 'CC-BY', 'OpenStax'], ['Astronomy 2e', 'OpenStax', 'sci', 'Physical Sciences', 'CC-BY', 'OpenStax'], ['General Chemistry', 'LibreTexts', 'sci', 'Physical Sciences', 'CC-BY-NC-SA', 'LibreTexts'],
  ['Calculus, Vol. 1', 'OpenStax', 'math', 'Calculus', 'CC-BY', 'OpenStax'], ['Calculus, Vol. 2', 'OpenStax', 'math', 'Calculus', 'CC-BY', 'OpenStax'], ['Calculus, Vol. 3', 'OpenStax', 'math', 'Calculus', 'CC-BY', 'OpenStax'],
  ['Algebra and Trigonometry', 'OpenStax', 'math', 'Algebra', 'CC-BY', 'OpenStax'], ['Prealgebra', 'OpenStax', 'math', 'Algebra', 'CC-BY', 'OpenStax'], ['Introductory Statistics', 'OpenStax', 'math', 'Statistics', 'CC-BY', 'OpenStax'],
  ['Python Programming', 'Wikibooks contributors', 'tech', 'Programming', 'CC-BY-SA', 'Wikibooks'], ['Java Programming', 'Wikibooks contributors', 'tech', 'Programming', 'CC-BY-SA', 'Wikibooks'],
  ['Demo: Open Access Monograph', 'Demo author', 'tech', 'Digital Culture', 'CC-BY-ND', 'OAPEN (demo)'], ['Demo: Borrow-only Title', 'Demo author', 'tech', 'Digital Culture', 'LINK', 'Publisher (demo)'],
  ['Principles of Economics 3e', 'OpenStax', 'biz', 'Economics', 'CC-BY', 'OpenStax'], ['Principles of Accounting, Vol. 1', 'OpenStax', 'biz', 'Accounting', 'CC-BY', 'OpenStax'], ['Entrepreneurship', 'OpenStax', 'biz', 'Management', 'CC-BY', 'OpenStax'], ['Principles of Management', 'OpenStax', 'biz', 'Management', 'CC-BY', 'OpenStax'],
  ['Introduction to Sociology 3e', 'OpenStax', 'soc', 'Sociology', 'CC-BY', 'OpenStax'], ['Psychology 2e', 'OpenStax', 'soc', 'Psychology', 'CC-BY', 'OpenStax'], ['American Government 3e', 'OpenStax', 'soc', 'Government', 'CC-BY', 'OpenStax'],
  ['Pride and Prejudice', 'Jane Austen', 'lit', 'Classic Novels', 'PD', 'Standard Ebooks'], ['Frankenstein', 'Mary Shelley', 'lit', 'Classic Novels', 'PD', 'Standard Ebooks'], ['Dracula', 'Bram Stoker', 'lit', 'Classic Novels', 'PD', 'Standard Ebooks'], ['Moby-Dick', 'Herman Melville', 'lit', 'Classic Novels', 'PD', 'Standard Ebooks'], ['Alice\u2019s Adventures in Wonderland', 'Lewis Carroll', 'lit', 'Children\u2019s Classics', 'PD', 'Standard Ebooks'],
  ['Demo: Public domain in the US only', 'Demo author (d. 1950)', 'lit', 'Classic Novels', 'PD', 'Standard Ebooks'],
];
const LURL = c => c === 'PD' ? 'https://creativecommons.org/publicdomain/mark/1.0/' : `https://creativecommons.org/licenses/${c.replace('CC-', '').toLowerCase()}/4.0/`;
export const DEMO = RAW.map((r, i) => {
  const [t, a, w, shelf, lic, src] = r, id = 'd' + (i + 1), wing = W[w];
  return {
    id, title: t, authors: a, wing, shelf, shelf_slug: `${wing}-${slugify(shelf)}`, publication_year: YR[t] || null,
    read_count: 100 + ((i + 1) * 7919) % 900, license_codes: [lic], description: DESC[shelf],
    assets: [{ id: 'a' + id, format: 'html', access_type: 'external', external_url: SRC[src], license_code: lic, license_url: lic === 'LINK' ? null : LURL(lic),
      verification_status: 'verified', countries_allowed: lic === 'PD' ? pdCountries(DEATH[t]) : null, uploader_declared: false,
      attribution: `\u201c${t}\u201d by ${a}, via ${src}, under ${lic.replace('CC-', 'CC ')}. (Demo data)` }],
  };
});
DEMO.push({ ...GUIDE_META, assets: [{ id: 'a' + GUIDE_ID, format: 'html', access_type: 'hosted', storage_path: 'demo/guide', external_url: null,
  license_code: 'CC0', license_url: 'https://creativecommons.org/publicdomain/zero/1.0/', verification_status: 'verified', countries_allowed: null, uploader_declared: false,
  attribution: '\u201cThe Open Reader\u2019s Guide\u201d by the YoLib project, dedicated to the public domain under CC0.' }] });
export const isHosted = b => b.assets.some(a => a.access_type === 'hosted');
const normTitle = t => String(t).toLowerCase().replace(/[^a-z0-9]+/g, '');
// Books downloaded by scripts/fetch-books.mjs (public/books/catalogue.json) replace the link-out sample entries.
export function mergeHosted(entries) {
  for (const e of entries) {
    const asset = { id: 'a-' + e.id, format: 'epub', access_type: 'hosted', static_url: e.file, external_url: null, license_code: 'PD', license_url: 'https://creativecommons.org/publicdomain/mark/1.0/',
      verification_status: 'verified', countries_allowed: e.countries, uploader_declared: false,
      attribution: `\u201c${e.title}\u201d by ${e.author}. Public domain (${e.basis}). EPUB from ${e.source.name}, hosted by ${'YoLib'}.` };
    const b = DEMO.find(x => normTitle(x.title) === normTitle(e.title));
    if (b) Object.assign(b, { authors: e.author, publication_year: e.year || b.publication_year, license_codes: ['PD'], assets: [asset] });
    else DEMO.push({ id: 'h-' + e.id, title: e.title, authors: e.author, wing: e.wing, shelf: e.shelf, shelf_slug: `${e.wing}-${slugify(e.shelf)}`, publication_year: e.year,
      read_count: 150 + (e.id.length * 37) % 400, license_codes: ['PD'], description: DESC[e.shelf] || 'A classic, free to read in YoLib.', assets: [asset] });
  }
}
const rank = c => (['CC0', 'PD', 'CC-BY', 'CC-BY-SA'].includes(c) ? 0 : c === 'LINK' ? 2 : 1);
const tc = (a, b) => titleKey(a.title).localeCompare(titleKey(b.title));
const CMP = {
  title: tc, author: (a, b) => a.authors.localeCompare(b.authors) || tc(a, b), pop: (a, b) => b.read_count - a.read_count || tc(a, b),
  newest: (a, b) => (b.publication_year || -1) - (a.publication_year || -1) || tc(a, b), oldest: (a, b) => (a.publication_year || 9999) - (b.publication_year || 9999) || tc(a, b),
  open: (a, b) => rank(a.license_codes[0]) - rank(b.license_codes[0]) || tc(a, b),
};
export function demoSearch({ q, wing, shelf, hosted, sort = 'title', limit = 24, offset = 0 }) {
  const n = (q || '').toLowerCase();
  const list = DEMO.filter(b => (!wing || b.wing === wing) && (!shelf || b.shelf_slug === shelf) && (!hosted || isHosted(b)) && (!n || `${b.title} ${b.authors} ${b.shelf}`.toLowerCase().includes(n)))
    .sort(CMP[sort] || tc);
  return { rows: list.slice(offset, offset + limit).map(({ assets, description, ...r }) => ({ ...r, hosted: assets.some(a => a.access_type === 'hosted'), open_rank: rank(r.license_codes[0]) })), total: list.length };
}
export const demoShelves = wing => [...new Map(DEMO.filter(b => b.wing === wing).map(b => [b.shelf_slug, { slug: b.shelf_slug, name: b.shelf }])).values()];
export const demoCounts = () => Object.fromEntries(Object.entries(Object.groupBy ? Object.groupBy(DEMO, b => b.wing) : DEMO.reduce((m, b) => ((m[b.wing] ||= []).push(b), m), {})).map(([k, v]) => [k, v.length]));
