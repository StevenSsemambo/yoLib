import { describe, it, expect, beforeEach } from 'vitest';
import { streakOf, weekMinutes, dayKey, saveProgress, addSeconds, toggleMark, getReading } from '../src/lib/reading.js';

const NOW = new Date('2026-11-29T10:00:00Z');
const d = n => { const x = new Date(NOW); x.setUTCDate(x.getUTCDate() - n); return dayKey(x); };
beforeEach(() => localStorage.clear());

describe('streaks', () => {
  it('counts consecutive days with at least a minute of reading', () => {
    expect(streakOf({ [d(0)]: 120, [d(1)]: 60, [d(2)]: 600, [d(4)]: 900 }, NOW)).toBe(3);
  });
  it('keeps yesterday\u2019s streak alive until today is over', () => {
    expect(streakOf({ [d(1)]: 300, [d(2)]: 300 }, NOW)).toBe(2);
  });
  it('is broken by a missed day or by under a minute', () => {
    expect(streakOf({ [d(0)]: 59, [d(1)]: 30 }, NOW)).toBe(0);
    expect(streakOf({ [d(0)]: 100, [d(2)]: 100 }, NOW)).toBe(1);
  });
  it('adds up the last seven days in minutes', () => {
    expect(weekMinutes({ [d(0)]: 600, [d(6)]: 1200, [d(7)]: 6000 }, NOW)).toBe(30);
  });
});
describe('reading store', () => {
  it('saves progress, time and bookmarks', () => {
    saveProgress({ id: 'b1', title: 'T', authors: 'A' }, 2, 1, 44.6);
    addSeconds(90, NOW); addSeconds(30, NOW);
    expect(toggleMark('b1', 2, 1, 'a long label')).toBe(true);
    expect(toggleMark('b1', 2, 1, 'a long label')).toBe(false);
    const s = getReading();
    expect(s.books.b1).toMatchObject({ ch: 2, p: 1, pct: 45 }); expect(s.days[dayKey(NOW)]).toBe(120); expect(s.marks.b1).toEqual([]);
  });
});
