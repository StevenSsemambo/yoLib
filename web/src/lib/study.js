// Study tools, saved on this device: highlights, notes and flashcards with spaced review (Leitner boxes).
// These are the reader's own personal notes, so they work for every book regardless of licence.
import { useEffect, useState } from 'react';
import { dayKey } from './reading.js';
const K = 'os:study', EVT = 'os:study-changed';
export const INTERVALS = [0, 1, 3, 7, 14, 30]; // days until a card is due again, by box
const read = () => { try { const s = JSON.parse(localStorage.getItem(K) || '{}'); return { hl: s.hl || {}, notes: s.notes || [], cards: s.cards || [] }; } catch { return { hl: {}, notes: [], cards: [] }; } };
const write = s => { try { localStorage.setItem(K, JSON.stringify(s)); window.dispatchEvent(new Event(EVT)); } catch { /* storage full or blocked */ } };
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const plus = (days, now = new Date()) => { const d = new Date(now); d.setUTCDate(d.getUTCDate() + days); return dayKey(d); };

export const getStudy = read;
export function toggleHighlight(bookId, ch, p) {
  const s = read(); const l = s.hl[bookId] || []; const i = l.findIndex(x => x.ch === ch && x.p === p);
  if (i >= 0) l.splice(i, 1); else l.push({ ch, p });
  s.hl[bookId] = l; write(s); return i < 0;
}
export function addNote(book, ch, p, quote, text) {
  const s = read(); const n = { id: uid(), bookId: book.id, title: book.title, ch, p, quote: String(quote).slice(0, 140), text: String(text).trim(), created: Date.now() };
  if (n.text) { s.notes.push(n); write(s); } return n;
}
export function removeNote(id) { const s = read(); s.notes = s.notes.filter(n => n.id !== id); write(s); }
export function addCard(book, ch, p, front, back, now = new Date()) {
  const s = read(); const c = { id: uid(), bookId: book.id, title: book.title, ch, p, front: String(front).trim(), back: String(back).trim(), box: 0, due: dayKey(now), created: Date.now() };
  if (c.front && c.back) { s.cards.push(c); write(s); } return c;
}
export function removeCard(id) { const s = read(); s.cards = s.cards.filter(c => c.id !== id); write(s); }
// again: back to box 0, due today. good: next box. easy: skip a box.
export function gradeCard(id, g, now = new Date()) {
  const s = read(); const c = s.cards.find(x => x.id === id); if (!c) return null;
  c.box = g === 'again' ? 0 : Math.min(5, c.box + (g === 'easy' ? 2 : 1));
  c.due = plus(INTERVALS[c.box], now); write(s); return c;
}
export const dueCards = (cards, now = new Date()) => cards.filter(c => c.due <= dayKey(now));

export function exportMarkdown(study, now = new Date()) {
  const by = {}; const at = id => (by[id] ||= { title: '', hl: [], notes: [], cards: [] });
  study.notes.forEach(n => { const b = at(n.bookId); b.title = n.title; b.notes.push(n); });
  study.cards.forEach(c => { const b = at(c.bookId); b.title = c.title; b.cards.push(c); });
  Object.entries(study.hl).forEach(([id, l]) => { if (l.length) at(id).hl = l; });
  let out = `# My study notes\n\nExported ${dayKey(now)}. These are personal notes; each quote stays under its book's licence.\n`;
  for (const b of Object.values(by)) {
    out += `\n## ${b.title || 'Book'}\n`;
    if (b.hl.length) out += `\nHighlighted passages: ${b.hl.map(h => `chapter ${h.ch + 1}, paragraph ${h.p + 1}`).join('; ')}\n`;
    b.notes.forEach(n => { out += `\n> ${n.quote}\n\n${n.text}\n`; });
    b.cards.forEach(c => { out += `\n**Q:** ${c.front}\n\n**A:** ${c.back}\n`; });
  }
  return out;
}
export function useStudy() {
  const [s, set] = useState(read);
  useEffect(() => { const f = () => set(read()); window.addEventListener(EVT, f); window.addEventListener('storage', f); return () => { window.removeEventListener(EVT, f); window.removeEventListener('storage', f); }; }, []);
  return { ...s, due: dueCards(s.cards).length };
}
