// OpenStax adapter. FIELD NAMES BELOW ARE FROM MEMORY OF OpenStax's public CMS API: confirm them on
// your first dry run (`npm run import -- openstax`) and adjust FIELDS or the URL (OPENSTAX_API_URL).
export const OPENSTAX_API = process.env.OPENSTAX_API_URL ||
  'https://openstax.org/apps/cms/api/v2/pages/?type=books.Book&fields=title,description,cover_url,license_name,license_url,webview_link,high_resolution_pdf_url,low_resolution_pdf_url,book_state&limit=50';
export const FIELDS = { title: 'title', description: 'description', cover: 'cover_url', licName: 'license_name', licUrl: 'license_url', web: 'webview_link', pdfHi: 'high_resolution_pdf_url', pdfLo: 'low_resolution_pdf_url', state: 'book_state' };

const strip = h => String(h || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

export function normalizeOpenStax(json) {
  const items = Array.isArray(json) ? json : json.items || json.books || [];
  const F = FIELDS, out = [];
  for (const b of items) {
    if (b[F.state] && !['live', 'published'].includes(String(b[F.state]).toLowerCase())) continue;
    const assets = [];
    if (b[F.web]) assets.push({ format: 'html', external_url: b[F.web] });
    const pdf = b[F.pdfHi] || b[F.pdfLo];
    if (pdf) assets.push({ format: 'pdf', external_url: pdf });
    out.push({
      source_id: String(b.id ?? b.slug ?? b[F.title]), source_name: 'OpenStax', title: b[F.title], authors: ['OpenStax'],
      description: strip(b[F.description]), language: 'en', year: null, isbn: null, publisher: 'OpenStax',
      cover_url: b[F.cover] || null, subjects_text: '', license_url: b[F.licUrl] || '',
      license_evidence: [b[F.licName], b[F.licUrl]].filter(Boolean).join(' '), assets,
    });
  }
  return out;
}

export async function fetchOpenStax({ url = OPENSTAX_API, userAgent, fetchImpl = fetch } = {}) {
  const all = []; let offset = 0;
  for (let page = 0; page < 20; page++) {
    const u = url + (url.includes('?') ? '&' : '?') + `offset=${offset}`;
    const r = await fetchImpl(u, { headers: { 'User-Agent': userAgent || 'OpenShelfImporter', Accept: 'application/json' } });
    if (!r.ok) throw new Error(`OpenStax API ${r.status}`);
    const j = await r.json(); const items = Array.isArray(j) ? j : j.items || j.books || [];
    all.push(...items); offset += items.length;
    const total = j.meta?.total_count;
    if (!items.length || total === undefined || offset >= total) break;
    await new Promise(res => setTimeout(res, 1000));
  }
  return normalizeOpenStax(all);
}
