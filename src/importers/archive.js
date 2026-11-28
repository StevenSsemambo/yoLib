// Internet Archive adapter (official Advanced Search API). Licences here are typed in by uploaders, so:
//  - you must name a collection you have reviewed and trust (no blind harvesting),
//  - lending-library items are excluded,
//  - assets are marked uploader_declared so the app can say "licence declared by uploader".
export const IA_SEARCH = 'https://archive.org/advancedsearch.php';
const first = v => (Array.isArray(v) ? v[0] : v) ?? '';
const list = v => (v == null ? [] : Array.isArray(v) ? v : [v]);

export function normalizeArchive(docs) {
  return docs.map(d => ({
    source_id: 'ia:' + d.identifier, source_name: 'Internet Archive', title: String(first(d.title)).trim(),
    authors: list(d.creator).map(String), description: String(first(d.description)).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(),
    language: String(first(d.language) || 'en').slice(0, 8), year: Number(String(first(d.date)).match(/\d{4}/)?.[0]) || null,
    isbn: null, publisher: String(first(d.publisher)) || null, cover_url: null, subjects_text: list(d.subject).join(' '),
    license_url: String(first(d.licenseurl)), license_evidence: String(first(d.licenseurl)), uploader_declared: true,
    assets: [{ format: 'html', external_url: `https://archive.org/details/${d.identifier}` }],
  }));
}

export async function* searchArchive({ collection, rows = 100, maxPages = 100, delayMs = 1000, userAgent, fetchImpl = fetch } = {}) {
  if (!collection) throw new Error('Name a reviewed collection with --collection <id>');
  const q = `collection:(${collection}) AND mediatype:texts AND licenseurl:(*creativecommons.org*) AND NOT collection:(inlibrary)`;
  for (let page = 1; page <= maxPages; page++) {
    const p = new URLSearchParams({ q, rows: String(rows), page: String(page), output: 'json' });
    for (const f of ['identifier', 'title', 'creator', 'date', 'description', 'subject', 'language', 'licenseurl', 'publisher']) p.append('fl[]', f);
    const r = await fetchImpl(`${IA_SEARCH}?${p}`, { headers: { 'User-Agent': userAgent || 'OpenShelfImporter' } });
    if (!r.ok) throw new Error(`Archive.org ${r.status}`);
    const docs = (await r.json()).response?.docs || [];
    if (!docs.length) return;
    yield normalizeArchive(docs);
    if (docs.length < rows) return;
    await new Promise(res => setTimeout(res, delayMs));
  }
}
