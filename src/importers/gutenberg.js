// Project Gutenberg adapter. Uses ONLY their official machine-readable catalogue (CSV), which they
// publish for this purpose and place in the public domain. We never crawl their website: their robot
// policy forbids it. Records link to the book's own Gutenberg page. Gutenberg states its books are
// public domain in the USA. We open a book to every country only when its author died over 100 years ago (see lib/pd.js);
// otherwise the asset is limited to ['US'] and other countries see no access.
import { pdCountries } from '../lib/pd.js';
export const PG_CATALOG_URL = process.env.PG_CATALOG_URL || 'https://www.gutenberg.org/cache/epub/feeds/pg_catalog.csv';
export const PG_POLICY = 'https://www.gutenberg.org/policy/permission.html';

export function parseCsv(text) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); f = ''; if (row.length > 1 || row[0] !== '') rows.push(row); row = []; }
    else f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows;
}

export function normalizeGutenberg(csvText) {
  const rows = parseCsv(csvText.replace(/^\uFEFF/, '')), head = rows.shift() || [];
  const ix = n => head.indexOf(n);
  const [iId, iType, iTitle, iLang, iAuth, iSubj, iShelf] = ['Text#', 'Type', 'Title', 'Language', 'Authors', 'Subjects', 'Bookshelves'].map(ix);
  if (iId < 0 || iTitle < 0) throw new Error('Unexpected Gutenberg CSV header: ' + head.join('|'));
  const out = [];
  for (const r of rows) {
    if (iType >= 0 && r[iType] !== 'Text') continue;
    const id = r[iId]?.trim(); if (!id) continue;
    const rawAuthors = (r[iAuth] || '').split(/;\s*/).filter(Boolean);
    const authors = rawAuthors.map(a => a.replace(/,\s*\d{3,4}\??\s*-\s*\d{0,4}\??\s*$/, '').trim()).filter(Boolean);
    const deaths = rawAuthors.map(a => { const m = a.match(/-\s*(\d{3,4})\??\s*$/); return m ? Number(m[1]) : null; });
    const death = deaths.length && deaths.every(Boolean) ? Math.max(...deaths) : null;   // every author must have a known death year
    out.push({
      source_id: 'pg:' + id, source_name: 'Project Gutenberg', title: (r[iTitle] || '').replace(/\s+/g, ' ').trim(), authors,
      description: '', language: (r[iLang] || 'en').split(/;\s*/)[0], year: null, isbn: null, publisher: null, cover_url: null,
      subjects_text: [r[iSubj], r[iShelf]].filter(Boolean).join(' '),
      license_code_hint: 'PD', countries_allowed: pdCountries(death), license_url: PG_POLICY,
      license_evidence: 'Project Gutenberg catalogue entry; Gutenberg states its books are public domain in the USA',
      assets: [{ format: 'html', external_url: `https://www.gutenberg.org/ebooks/${id}` }],
    });
  }
  return out;
}
