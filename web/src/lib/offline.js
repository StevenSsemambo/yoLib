// Offline reading packs: the full text of a hosted book, saved on this device (IndexedDB), so it reads with no connection.
// Only books whose licence allows downloading can be saved. Falls back to memory where IndexedDB is missing.
import { useEffect, useState } from 'react';
const DB = 'yolib', STORE = 'packs', EVT = 'os:offline-changed';
const mem = new Map();
let dbp = null;
const open = () => dbp ||= new Promise((res, rej) => {
  if (typeof indexedDB === 'undefined') return res(null);
  const rq = indexedDB.open(DB, 1);
  rq.onupgradeneeded = () => rq.result.createObjectStore(STORE, { keyPath: 'id' });
  rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error);
});
const wrap = rq => new Promise((res, rej) => { rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); });
const store = async mode => { const db = await open(); return db ? db.transaction(STORE, mode).objectStore(STORE) : null; };
const changed = () => window.dispatchEvent(new Event(EVT));

export async function savePack(book, chapters, attribution) {
  const bytes = new Blob([JSON.stringify(chapters)]).size;
  const pack = { id: book.id, book: { id: book.id, title: book.title, authors: book.authors, description: book.description, publication_year: book.publication_year, read_count: book.read_count, shelf_slug: book.shelf_slug, assets: book.assets }, chapters, attribution, bytes, savedAt: Date.now() };
  const s = await store('readwrite'); if (s) await wrap(s.put(pack)); else mem.set(pack.id, pack);
  changed(); return pack;
}
export async function getPack(id) { const s = await store('readonly'); return s ? (await wrap(s.get(id))) || null : mem.get(id) || null; }
export async function listPacks() {
  const s = await store('readonly'); const all = s ? await wrap(s.getAll()) : [...mem.values()];
  return all.map(({ chapters, ...meta }) => meta).sort((a, b) => b.savedAt - a.savedAt);
}
export async function removePack(id) { const s = await store('readwrite'); if (s) await wrap(s.delete(id)); else mem.delete(id); changed(); }
export async function clearPacks() { const s = await store('readwrite'); if (s) await wrap(s.clear()); else mem.clear(); changed(); }
export async function storageEstimate() { try { const e = await navigator.storage?.estimate?.(); return e ? { used: e.usage || 0, quota: e.quota || 0 } : null; } catch { return null; } }
export const fmtBytes = n => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB';

export function useOffline() {
  const [packs, set] = useState([]);
  useEffect(() => { let dead = false; const load = () => listPacks().then(p => !dead && set(p), () => {}); load(); window.addEventListener(EVT, load); return () => { dead = true; window.removeEventListener(EVT, load); }; }, []);
  return { packs, ids: new Set(packs.map(p => p.id)), total: packs.reduce((n, p) => n + p.bytes, 0) };
}
