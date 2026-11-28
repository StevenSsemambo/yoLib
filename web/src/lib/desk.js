// "My desk": local first (works offline), synced to library_items when signed in.
import { useEffect, useState, useCallback } from 'react';
import { LIVE, supabase } from './supabase.js';
const KEY = 'os:desk';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
const write = d => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* ignore */ } };

export function useDesk(session) {
  const [desk, setDesk] = useState(read);
  const uid = session?.user?.id;
  useEffect(() => {                       // on sign-in: pull remote items, push local-only ones
    if (!LIVE || !uid) return;
    (async () => {
      const { data } = await supabase.from('library_items').select('book_id,books(id,title,book_authors(authors(name)))');
      const merged = { ...read() };
      for (const r of data || []) if (r.books && !merged[r.book_id]) merged[r.book_id] = { id: r.book_id, title: r.books.title, authors: (r.books.book_authors || []).map(x => x.authors?.name).filter(Boolean).join('; ') };
      const local = Object.keys(merged).filter(id => !(data || []).some(r => r.book_id === id));
      if (local.length) await supabase.from('library_items').upsert(local.map(book_id => ({ user_id: uid, book_id })));
      write(merged); setDesk(merged);
    })().catch(() => {});
  }, [uid]);
  const toggle = useCallback(book => {
    const d = { ...read() }; const had = !!d[book.id];
    if (had) delete d[book.id]; else d[book.id] = { id: book.id, title: book.title, authors: book.authors };
    write(d); setDesk(d);
    if (LIVE && uid) (had ? supabase.from('library_items').delete().eq('user_id', uid).eq('book_id', book.id) : supabase.from('library_items').upsert({ user_id: uid, book_id: book.id })).then(() => {}, () => {});
    return !had;
  }, [uid]);
  return { desk, toggle };
}
