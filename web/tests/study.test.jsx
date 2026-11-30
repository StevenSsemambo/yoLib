import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../src/App.jsx';
import { toggleHighlight, addNote, addCard, gradeCard, dueCards, exportMarkdown, getStudy } from '../src/lib/study.js';

const NOW = new Date('2026-11-29T10:00:00Z'); const B = { id: 'b1', title: 'Book One' };
beforeEach(() => { cleanup(); localStorage.clear(); localStorage.setItem('os:country', 'US'); localStorage.setItem('os:rdprefs', JSON.stringify({ view: 'scroll' })); location.hash = ''; });

describe('study engine', () => {
  it('toggles highlights and ignores empty notes and cards', () => {
    expect(toggleHighlight('b1', 0, 2)).toBe(true); expect(toggleHighlight('b1', 0, 2)).toBe(false);
    addNote(B, 0, 0, 'q', '   '); addCard(B, 0, 0, 'front', ''); const s = getStudy(); expect(s.notes).toHaveLength(0); expect(s.cards).toHaveLength(0);
  });
  it('spaces reviews: again today, good +1 day, easy skips a box', () => {
    const c = addCard(B, 0, 0, 'Q', 'A', NOW);
    expect(dueCards(getStudy().cards, NOW)).toHaveLength(1);
    expect(gradeCard(c.id, 'good', NOW)).toMatchObject({ box: 1, due: '2026-11-30' });
    expect(gradeCard(c.id, 'easy', NOW)).toMatchObject({ box: 3, due: '2026-12-06' });
    expect(gradeCard(c.id, 'again', NOW)).toMatchObject({ box: 0, due: '2026-11-29' });
    expect(gradeCard(c.id, 'easy', NOW)).toMatchObject({ box: 2, due: '2026-12-02' });
    expect(dueCards(getStudy().cards, new Date('2026-12-01T00:00:00Z'))).toHaveLength(0);
  });
  it('caps the box at the last interval', () => {
    const c = addCard(B, 0, 0, 'Q', 'A', NOW); for (let i = 0; i < 6; i++) gradeCard(c.id, 'easy', NOW);
    expect(getStudy().cards[0].box).toBe(5);
  });
  it('exports notes, highlights and cards as markdown', () => {
    toggleHighlight('b1', 1, 0); addNote(B, 1, 0, 'A quoted passage', 'My thought'); addCard(B, 1, 0, 'What?', 'That.');
    const md = exportMarkdown(getStudy(), NOW);
    for (const t of ['# My study notes', '## Book One', 'chapter 2, paragraph 1', '> A quoted passage', 'My thought', '**Q:** What?', '**A:** That.']) expect(md).toContain(t);
  });
});

describe('study tools in the reader', () => {
  it('highlights, adds a note, makes a flashcard, then reviews it', async () => {
    const u = userEvent.setup(); location.hash = '#/read/d-guide'; render(<App />);
    const para = (await screen.findByText(/A library is a promise/));
    await u.click(para);
    await u.click(screen.getByRole('button', { name: 'Highlight' }));
    expect(para.className).toMatch(/hl/); expect(getStudy().hl['d-guide']).toEqual([{ ch: 0, p: 0 }]);
    await u.click(screen.getByRole('button', { name: 'Add note' }));
    await u.type(screen.getByLabelText('Note'), 'Remember this');
    await u.click(screen.getByRole('button', { name: 'Save note' }));
    expect(await screen.findByText(/Remember this/)).toBeTruthy();
    await u.click(screen.getByRole('button', { name: 'Flashcard' }));
    expect(screen.getByLabelText('Front').value).toMatch(/main idea/);
    await u.click(screen.getByRole('button', { name: 'Save card' }));
    expect(getStudy().cards).toHaveLength(1);

    location.hash = '#/study';
    expect(await screen.findByRole('heading', { name: 'Study' })).toBeTruthy();
    await u.click(await screen.findByRole('button', { name: /Start review \(1 due\)/ }));
    await u.click(await screen.findByRole('button', { name: /Show answer/ }));
    expect(screen.getByText(/A library is a promise/)).toBeTruthy();
    await u.click(screen.getByRole('button', { name: /Good/ }));
    expect(await screen.findByText(/All caught up/)).toBeTruthy();
    expect(getStudy().cards[0].box).toBe(1);
  });
  it('builds a cloze card from selected text', async () => {
    const u = userEvent.setup(); location.hash = '#/read/d-guide'; render(<App />);
    const para = await screen.findByText(/A library is a promise/); await u.click(para);
    const real = window.getSelection; window.getSelection = () => ({ toString: () => 'a promise' });
    await u.click(screen.getByRole('button', { name: 'Flashcard' })); window.getSelection = real;
    expect(screen.getByLabelText('Front').value).toMatch(/A library is _____ that knowledge/); expect(screen.getByLabelText('Back').value).toBe('a promise');
  });
  it('study page can delete notes and shows an empty state', async () => {
    const u = userEvent.setup(); addNote(B, 0, 0, 'quote', 'temp note'); location.hash = '#/study'; render(<App />);
    await u.click(await screen.findByRole('button', { name: /Delete note: temp note/ }));
    await waitFor(() => expect(screen.getAllByText('No notes yet.').length).toBe(1));
  });
});
