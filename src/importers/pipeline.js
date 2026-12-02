import { parseLicenseUrl, canPublish } from '../lib/licenseGate.js';
import { mapCategories } from './categories.js';

const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const licName = code => code.replace(/^CC-/, 'CC ');
// Sources whose own published policy lets us treat a record as public domain in listed countries.
// A source is added here only after a human has read its policy. Everything else needs a CC URL.
export const PD_SOURCES = new Set(['Project Gutenberg']);
const MAX_DESC = 800; // keeps the database small at scale

export function credit(rec, code) {
  const by = rec.authors?.length ? ` by ${rec.authors.join(', ')}` : '';
  const where = code === 'PD' ? (rec.countries_allowed.includes('*') ? ' (public domain: the author died over 100 years ago)' : ` (public domain in: ${rec.countries_allowed.join(', ')})`) : ` (${rec.license_url})`;
  return `\u201c${rec.title}\u201d${by}, via ${rec.source_name}, under ${licName(code)}${where}.`;
}

// Record shape (produced by each source adapter):
// { source_id, source_name, title, authors[], description, language, year, isbn, publisher, cover_url,
//   subjects_text, license_url, license_evidence, assets:[{format, external_url}],
//   license_code_hint?:'PD', countries_allowed?:[], uploader_declared?:boolean }
//
// Imports ACCESS LINKS only (access_type 'external'). Copying files into our storage is a separate,
// later step that also needs an allowlisted source and a redistribution licence.
// Books we cannot shelve into a wing are still published (found through search) unless holdUnshelved is set.
export async function processRecords(records, { db, source, write = false, holdUnshelved = false }) {
  const report = { imported: [], pending: [], refused: [], skipped: [] };
  const seen = new Set();

  for (const rec of records) {
    const label = { source_id: rec.source_id, title: rec.title };
    const why = new Set();
    const trustedPd = PD_SOURCES.has(rec.source_name) && rec.license_code_hint === 'PD' && rec.countries_allowed?.length > 0;
    const code = trustedPd ? 'PD' : parseLicenseUrl(rec.license_url);
    if (!rec.title) why.add('no title');
    if (!code) why.add('unrecognised or missing licence URL');
    if (code === 'PD' && !trustedPd) why.add('public domain claims are only accepted from reviewed sources with countries listed');
    const assets = [], fmts = new Set();
    for (const a of rec.assets || []) {
      if (a.external_url?.startsWith('https://') && !fmts.has(a.format)) { fmts.add(a.format); assets.push(a); }
    }
    if (!assets.length) why.add('no https access link');
    if (code) {
      canPublish({ access_type: 'external', license_code: code, license_url: rec.license_url, license_evidence: rec.license_evidence,
        countries_allowed: trustedPd ? rec.countries_allowed : undefined }, source).reasons.forEach(r => why.add(r));
    }
    if (why.size) { report.refused.push({ ...label, reasons: [...why] }); continue; }

    const key = rec.isbn ? 'isbn:' + rec.isbn : 'ta:' + norm(rec.title) + '|' + norm(rec.authors?.[0]);
    if (seen.has(key)) { report.skipped.push({ ...label, reason: 'duplicate within this run' }); continue; }
    seen.add(key);
    if (await db.assetExists(source.id, rec.source_id)) { report.skipped.push({ ...label, reason: 'already imported' }); continue; }
    if (rec.isbn && await db.bookByIsbn(rec.isbn)) { report.skipped.push({ ...label, reason: 'ISBN already in catalogue' }); continue; }

    const cat = mapCategories(`${rec.title} ${rec.subjects_text || ''}`);
    const shelf = cat ? `${cat.wingName} \u203a ${cat.sub}` : null;
    const hold = !cat && holdUnshelved;
    if (!write) { (hold ? report.pending : report.imported).push({ ...label, license: code, shelf }); continue; }

    let bookId = null;
    try {
      bookId = await db.insertBook({
        title: rec.title, description: rec.description ? String(rec.description).slice(0, MAX_DESC) : null, isbn: rec.isbn || null,
        language: rec.language || 'en', publication_year: rec.year || null, publisher: rec.publisher || null,
        cover_url: rec.cover_url || null, status: 'pending',
      });
      for (const name of rec.authors || []) await db.linkAuthor(bookId, await db.upsertAuthor(name));
      for (const a of assets) {
        await db.insertAsset({
          book_id: bookId, source_id: source.id, license_code: code, format: a.format, access_type: 'external',
          external_url: a.external_url, license_url: rec.license_url, license_evidence: rec.license_evidence,
          attribution: credit(rec, code), verification_status: 'verified', source_record_id: rec.source_id,
          countries_allowed: trustedPd ? rec.countries_allowed : null, uploader_declared: !!rec.uploader_declared,
        });
      }
      if (cat) {
        const wingId = await db.ensureCategory(cat.wing, cat.wingName, null);
        await db.linkCategory(bookId, await db.ensureCategory(cat.subSlug, cat.sub, wingId));
      }
      if (hold) report.pending.push({ ...label, license: code, note: 'verified but held: needs a category' });
      else { await db.setStatus(bookId, 'active'); report.imported.push({ ...label, license: code, shelf }); }
    } catch (e) {
      if (bookId) await db.deleteBook(bookId).catch(() => {});
      report.refused.push({ ...label, reasons: ['database refused: ' + e.message] });
    }
  }
  return report;
}
