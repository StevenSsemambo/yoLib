// Reading life, saved on this device: progress per book, bookmarks, and daily reading time (for streaks).
import { useEffect, useState } from 'react';
const K = 'os:reading', EVT = 'os:reading-changed';
const read = () => { try { const s = JSON.parse(localStorage.getItem(K) || '{}'); return { books: s.books || {}, days: s.days || {}, marks: s.marks || {} }; } catch { return { books: {}, days: {}, marks: {} }; } };
const write = s => { try { localStorage.setItem(K, JSON.stringify(s)); window.dispatchEvent(new Event(EVT)); } catch { /* storage full or blocked */ } };
export const dayKey = (d = new Date()) => d.toISOString().slice(0, 10);

export const getReading = read;
export function saveProgress(book, ch, p, pct) {
  const s = read();
  s.books[book.id] = { id: book.id, title: book.title, authors: book.authors, ch, p, pct: Math.round(pct), updated: Date.now() };
  write(s);
}
export function addSeconds(sec, d = new Date()) { const s = read(); const k = dayKey(d); s.days[k] = (s.days[k] || 0) + sec; write(s); }
export function toggleMark(bookId, ch, p, label) {
  const s = read(); const list = s.marks[bookId] || [];
  const i = list.findIndex(m => m.ch === ch && m.p === p);
  if (i >= 0) list.splice(i, 1); else list.push({ ch, p, label: String(label).slice(0, 80) });
  s.marks[bookId] = list; write(s); return i < 0;
}
// A day counts when you read for at least a minute. The streak is consecutive counted days ending today
// (or yesterday, so one missed morning does not erase it until the day is over).
export function streakOf(days, now = new Date()) {
  const ok = k => (days[k] || 0) >= 60;
  const d = new Date(now); if (!ok(dayKey(d))) d.setUTCDate(d.getUTCDate() - 1);
  let n = 0; while (ok(dayKey(d))) { n++; d.setUTCDate(d.getUTCDate() - 1); }
  return n;
}
export function weekMinutes(days, now = new Date()) {
  let t = 0; const d = new Date(now);
  for (let i = 0; i < 7; i++) { t += days[dayKey(d)] || 0; d.setUTCDate(d.getUTCDate() - 1); }
  return Math.round(t / 60);
}
export function useReading() {
  const [s, set] = useState(read);
  useEffect(() => { const f = () => set(read()); window.addEventListener(EVT, f); window.addEventListener('storage', f); return () => { window.removeEventListener(EVT, f); window.removeEventListener('storage', f); }; }, []);
  return { ...s, streak: streakOf(s.days), week: weekMinutes(s.days),
    continuing: Object.values(s.books).filter(b => b.pct < 100).sort((a, b) => b.updated - a.updated) };
}
