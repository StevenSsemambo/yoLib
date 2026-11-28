// Two implementations of the same small interface: Supabase REST (service role) and in-memory (tests, dry runs).
export function supabaseDb(url, serviceKey) {
  const H = { apikey: serviceKey, Authorization: 'Bearer ' + serviceKey, 'Content-Type': 'application/json' };
  async function req(path, { method = 'GET', body, prefer } = {}) {
    const r = await fetch(`${url}/rest/v1/${path}`, { method, headers: { ...H, ...(prefer ? { Prefer: prefer } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const t = await r.text();
    if (!r.ok) throw new Error(`${method} ${path.split('?')[0]} -> ${r.status} ${t}`);
    return t ? JSON.parse(t) : null;
  }
  const q = encodeURIComponent;
  return {
    async getSource(name) { return (await req(`sources?name=eq.${q(name)}&select=*`))[0] || null; },
    async assetExists(sid, rid) { return (await req(`book_assets?source_id=eq.${sid}&source_record_id=eq.${q(rid)}&select=id&limit=1`)).length > 0; },
    async bookByIsbn(isbn) { return (await req(`books?isbn=eq.${q(isbn)}&select=id&limit=1`)).length > 0; },
    async insertBook(b) { return (await req('books', { method: 'POST', body: b, prefer: 'return=representation' }))[0].id; },
    async upsertAuthor(name) { return (await req('authors?on_conflict=name', { method: 'POST', body: { name }, prefer: 'resolution=merge-duplicates,return=representation' }))[0].id; },
    async linkAuthor(book_id, author_id) { await req('book_authors?on_conflict=book_id,author_id', { method: 'POST', body: { book_id, author_id }, prefer: 'resolution=ignore-duplicates' }); },
    async insertAsset(a) { await req('book_assets', { method: 'POST', body: a }); },
    async ensureCategory(slug, name, parent_id) {
      const f = await req(`categories?slug=eq.${q(slug)}&select=id&limit=1`);
      if (f.length) return f[0].id;
      return (await req('categories', { method: 'POST', body: { slug, name, parent_id }, prefer: 'return=representation' }))[0].id;
    },
    async linkCategory(book_id, category_id) { await req('book_categories?on_conflict=book_id,category_id', { method: 'POST', body: { book_id, category_id }, prefer: 'resolution=ignore-duplicates' }); },
    async setStatus(id, status) { await req(`books?id=eq.${id}`, { method: 'PATCH', body: { status } }); },
    async deleteBook(id) { await req(`books?id=eq.${id}`, { method: 'DELETE' }); },
    async logJob(j) { await req('ingestion_jobs', { method: 'POST', body: j }); },
  };
}

export function memoryDb({ failAsset = false } = {}) {
  const s = { books: [], assets: [], authors: new Map(), cats: new Map(), links: [], n: 0 };
  const id = p => `${p}${++s.n}`;
  return {
    state: s,
    async getSource() { return null; },
    async assetExists(sid, rid) { return s.assets.some(a => a.source_id === sid && a.source_record_id === rid); },
    async bookByIsbn(isbn) { return s.books.some(b => b.isbn === isbn); },
    async insertBook(b) { const row = { ...b, id: id('b') }; s.books.push(row); return row.id; },
    async upsertAuthor(name) { if (!s.authors.has(name)) s.authors.set(name, id('a')); return s.authors.get(name); },
    async linkAuthor(b, a) { s.links.push(['author', b, a]); },
    async insertAsset(a) { if (failAsset) throw new Error('gate: simulated refusal'); s.assets.push(a); },
    async ensureCategory(slug, name, parent) { if (!s.cats.has(slug)) s.cats.set(slug, { id: id('c'), name, parent }); return s.cats.get(slug).id; },
    async linkCategory(b, c) { s.links.push(['cat', b, c]); },
    async setStatus(bid, status) { s.books.find(b => b.id === bid).status = status; },
    async deleteBook(bid) { s.books = s.books.filter(b => b.id !== bid); },
    async logJob() {},
  };
}
