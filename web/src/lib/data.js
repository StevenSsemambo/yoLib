import { LIVE, supabase } from './supabase.js';
import { demoSearch, demoShelves, demoCounts, DEMO } from './demo.js';
import { GUIDE_ID, GUIDE_CHAPTERS } from './content.js';

// Network first; if the network fails, fall back to the last good answer saved on this device.
const IDX = 'os:cidx', MAXC = 40;
async function cached(key, fn) {
  try {
    const v = await fn();
    try {
      localStorage.setItem('os:c:' + key, JSON.stringify(v));
      const idx = JSON.parse(localStorage.getItem(IDX) || '[]').filter(k => k !== key); idx.push(key);
      while (idx.length > MAXC) localStorage.removeItem('os:c:' + idx.shift());
      localStorage.setItem(IDX, JSON.stringify(idx));
    } catch { /* storage full or blocked: fine */ }
    return { ...v, stale: false };
  } catch (e) {
    let raw = null; try { raw = localStorage.getItem('os:c:' + key); } catch { /* ignore */ }
    if (raw) return { ...JSON.parse(raw), stale: true };
    throw e;
  }
}
const need = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

export async function searchBooks(p) {
  if (!LIVE) return demoSearch(p);
  return cached('s:' + JSON.stringify(p), async () => {
    const rows = need(await supabase.rpc('search_books', { p_q: p.q || null, p_wing: p.wing || null, p_shelf: p.shelf || null, p_sort: p.sort || 'title', p_limit: p.limit || 24, p_offset: p.offset || 0 }));
    return { rows: rows.map(r => ({ ...r, authors: r.authors || '' })), total: rows[0] ? Number(rows[0].total) : 0 };
  });
}
export async function wingCounts() {
  if (!LIVE) return { counts: demoCounts() };
  return cached('counts', async () => ({ counts: Object.fromEntries(need(await supabase.rpc('catalog_counts')).map(r => [r.wing, Number(r.books)])) }));
}
export async function shelvesOf(wing) {
  if (!LIVE) return { shelves: demoShelves(wing) };
  return cached('shelves:' + wing, async () => {
    const cats = need(await supabase.from('categories').select('id,slug,name,parent_id'));
    const w = cats.find(c => c.slug === wing);
    return { shelves: w ? cats.filter(c => c.parent_id === w.id).map(c => ({ slug: c.slug, name: c.name })).sort((a, b) => a.name.localeCompare(b.name)) : [] };
  });
}
export async function getBook(id) {
  if (!LIVE) { const b = DEMO.find(x => x.id === id); if (!b) throw new Error('Book not found'); return { book: b }; }
  return cached('book:' + id, async () => {
    const b = need(await supabase.from('books').select('id,title,description,publication_year,read_count,language,publisher,book_authors(authors(name)),book_categories(categories(slug,parent_id)),book_assets(id,format,access_type,external_url,license_code,license_url,attribution,countries_allowed,uploader_declared,verification_status)').eq('id', id).single());
    const shelf = (b.book_categories || []).map(x => x.categories).find(c => c?.parent_id);
    return { book: { ...b, shelf_slug: shelf?.slug || null, authors: (b.book_authors || []).map(x => x.authors?.name).filter(Boolean).join('; '), assets: b.book_assets || [] } };
  });
}
export async function recordRead(id) { if (LIVE) { try { await supabase.rpc('record_read', { p_book: id }); } catch { /* best effort */ } } }
export async function sendReport(book_id, reason, details) {
  if (!LIVE) return;
  const { data: { session } } = await supabase.auth.getSession();
  need(await supabase.from('reports').insert({ book_id, reason, details: details || null, reporter_id: session?.user.id ?? null }));
}

// Text of a book we host. Demo mode has one bundled book. Live hosted files will arrive through a signed-URL
// function in a later step; until then the reader says so instead of failing silently.
export async function getContent(book) {
  if (book.id === GUIDE_ID) return { chapters: GUIDE_CHAPTERS };
  throw new Error('In-app reading for hosted files is not enabled yet. Open the book at its source.');
}
