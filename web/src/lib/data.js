import { LIVE, supabase } from './supabase.js';
import { demoSearch, demoShelves, demoCounts, DEMO, mergeHosted } from './demo.js';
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
// Demo mode: real EPUBs downloaded at build time (scripts/fetch-books.mjs) are listed in books/catalogue.json.
let hostedP = null;
const hosted = () => hostedP ||= (async () => { try { const r = await fetch('books/catalogue.json', { cache: 'no-cache' }); if (r.ok) mergeHosted((await r.json()).books || []); } catch { /* none downloaded: fine */ } })();
const need = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

export async function searchBooks(p) {
  if (!LIVE) { await hosted(); return demoSearch(p); }
  return cached('s:' + JSON.stringify(p), async () => {
    const rows = need(await supabase.rpc('search_books', { p_q: p.q || null, p_wing: p.wing || null, p_shelf: p.shelf || null, p_sort: p.sort || 'title', p_limit: p.limit || 24, p_offset: p.offset || 0, p_hosted: !!p.hosted }));
    return { rows: rows.map(r => ({ ...r, authors: r.authors || '' })), total: rows[0] ? Number(rows[0].total) : 0 };
  });
}
export async function wingCounts() {
  if (!LIVE) { await hosted(); return { counts: demoCounts() }; }
  return cached('counts', async () => ({ counts: Object.fromEntries(need(await supabase.rpc('catalog_counts')).map(r => [r.wing, Number(r.books)])) }));
}
export async function shelvesOf(wing) {
  if (!LIVE) { await hosted(); return { shelves: demoShelves(wing) }; }
  return cached('shelves:' + wing, async () => {
    const cats = need(await supabase.from('categories').select('id,slug,name,parent_id'));
    const w = cats.find(c => c.slug === wing);
    return { shelves: w ? cats.filter(c => c.parent_id === w.id).map(c => ({ slug: c.slug, name: c.name })).sort((a, b) => a.name.localeCompare(b.name)) : [] };
  });
}
export async function getBook(id) {
  if (!LIVE) { await hosted(); const b = DEMO.find(x => x.id === id); if (!b) throw new Error('Book not found'); return { book: b }; }
  return cached('book:' + id, async () => {
    const b = need(await supabase.from('books').select('id,title,description,publication_year,read_count,language,publisher,book_authors(authors(name)),book_categories(categories(slug,parent_id)),book_assets(id,format,access_type,storage_path,external_url,license_code,license_url,attribution,countries_allowed,uploader_declared,verification_status)').eq('id', id).single());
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

// Text of a book we host. Demo mode has one bundled book. In live mode the file comes from private storage through a
// short-lived signed link (see migration 005), and EPUB or HTML is converted to pages. PDF reading is not supported yet.
export async function getContent(book, asset) {
  if (book.id === GUIDE_ID) return { chapters: GUIDE_CHAPTERS };
  if (asset?.static_url) {                                // a book hosted with the site itself (downloaded at build time)
    const res = await fetch(new URL(asset.static_url, document.baseURI));
    if (!res.ok) throw new Error('Could not open this book (' + res.status + ').');
    return { chapters: await (await import('./epub.js')).epubToChapters(await res.arrayBuffer()) };
  }
  if (!LIVE || !asset?.storage_path) throw new Error('This book opens at its source, not in the reader.');
  const { data, error } = await supabase.storage.from('books').createSignedUrl(asset.storage_path, 600);
  if (error) throw new Error('Could not open this book: ' + error.message);
  const res = await fetch(data.signedUrl);
  if (!res.ok) throw new Error('Could not download this book (' + res.status + ').');
  const { epubToChapters, htmlToChapters } = await import('./epub.js');
  if (asset.format === 'epub') return { chapters: await epubToChapters(await res.arrayBuffer()) };
  if (asset.format === 'html') { const c = htmlToChapters(await res.text()); if (!c.length) throw new Error('This file has no readable text.'); return { chapters: c }; }
  throw new Error('This file type cannot be read in the app yet. Open it at its source.');
}
