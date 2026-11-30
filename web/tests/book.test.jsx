import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../src/App.jsx';
import { getStudy } from '../src/lib/study.js';

const prefs = o => localStorage.setItem('os:rdprefs', JSON.stringify({ view: 'book', anim: false, ...o }));
beforeEach(() => { cleanup(); localStorage.clear(); localStorage.setItem('os:country', 'US'); location.hash = '#/read/d-guide'; prefs({}); });
const ptr = (el, type, x, y = 300) => fireEvent(el, new MouseEvent(type, { clientX: x, clientY: y, button: 0, bubbles: true, cancelable: true }));
const pos = () => screen.getByText(/Page \d+ of \d+|Cover/).textContent;

describe('book view: opening and turning pages', () => {
  it('starts as a closed book with a cover, then opens to endpaper and title page', async () => {
    const u = userEvent.setup(); render(<App />);
    expect(await screen.findByRole('button', { name: 'Open book' })).toBeTruthy();
    expect(pos()).toBe('Cover');
    expect(screen.getAllByText('The Open Reader’s Guide').length).toBeGreaterThan(0);
    await u.click(screen.getByRole('button', { name: 'Open book' }));
    await waitFor(() => expect(document.querySelector('.title-face, .tp-title')).toBeTruthy());
    expect(document.querySelector('.endpaper-face')).toBeTruthy();
  });
  it('turns to the credits page with the licence credit, then to the first text page', async () => {
    const u = userEvent.setup(); render(<App />);
    await screen.findByRole('button', { name: 'Open book' });
    const next = screen.getByRole('button', { name: 'Next page' });
    await u.click(next); await u.click(next);
    expect(await screen.findByText(/dedicated to the public domain under CC0/)).toBeTruthy();
    expect(screen.getByText(/A library is a promise/)).toBeTruthy();
    expect(pos()).toMatch(/Page 1 of 11/);
  });
  it('turns with the arrow keys and goes back', async () => {
    const u = userEvent.setup(); render(<App />);
    await screen.findByRole('button', { name: 'Open book' });
    await u.keyboard('{ArrowRight}{ArrowRight}');
    expect(await screen.findByText(/A library is a promise/)).toBeTruthy();
    await u.keyboard('{ArrowLeft}');
    await waitFor(() => expect(screen.queryByText(/A library is a promise/)).toBeNull());
  });
  it('chapters start on right-hand pages, with blank pages left between', async () => {
    const u = userEvent.setup(); render(<App />);
    await screen.findByRole('button', { name: 'Open book' });
    await u.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}');
    const heads = [...document.querySelectorAll('h2.chap')].map(h => h.textContent);
    expect(heads.some(h => /Reading a licence in ten seconds/.test(h))).toBe(true);
    expect(document.querySelectorAll('.bk-pg.left .text-face').length).toBe(0);   // the left page of that spread is blank paper
  });
  it('animates a page turn with a 3D leaf, then lands on the next spread', async () => {
    prefs({ anim: true }); const u = userEvent.setup(); render(<App />);
    await screen.findByRole('button', { name: 'Open book' });
    await u.click(screen.getByRole('button', { name: 'Next page' }));
    expect(document.querySelector('.bk-leaf')).toBeTruthy();
    await waitFor(() => expect(document.querySelector('.bk-leaf')).toBeNull(), { timeout: 2500 });
    expect(document.querySelector('.endpaper-face')).toBeTruthy();
  });
  it('turns the page when you drag it, and snaps back if you let go early', async () => {
    prefs({ anim: true }); render(<App />);
    await screen.findByRole('button', { name: 'Open book' });
    const stage = document.querySelector('.bk-stage');
    ptr(stage, 'pointerdown', 600);
    ptr(stage, 'pointermove', 590);
    expect(document.querySelector('.bk-leaf')).toBeNull();                       // under the 12px threshold
    ptr(stage, 'pointermove', 560);
    expect(document.querySelector('.bk-leaf')).toBeTruthy();
    ptr(stage, 'pointerup', 560);     // barely moved: cancels
    await waitFor(() => expect(document.querySelector('.bk-leaf')).toBeNull(), { timeout: 2500 });
    expect(pos()).toBe('Cover');
    ptr(stage, 'pointerdown', 700);
    ptr(stage, 'pointermove', 300);
    ptr(stage, 'pointerup', 300);     // dragged far: completes
    await waitFor(() => expect(document.querySelector('.endpaper-face')).toBeTruthy(), { timeout: 2500 });
  });
  it('jumps with the page slider and through the contents', async () => {
    const u = userEvent.setup(); render(<App />);
    await screen.findByRole('button', { name: 'Open book' });
    fireEvent.change(screen.getByLabelText('Go to page'), { target: { value: '11' } });
    expect(await screen.findByText(/Thank you for reading\. Close this guide/)).toBeTruthy();
    expect(pos()).toMatch(/Page 11 of 11/);
    await u.click(screen.getByRole('button', { name: 'Contents' }));
    await u.click(screen.getByRole('button', { name: /3\. Public domain is local/ }));
    await waitFor(() => expect([...document.querySelectorAll('h2.chap')].some(h => /Public domain is local/.test(h.textContent))).toBe(true));
  });
  it('reopens at the page where you stopped, with no cover', async () => {
    localStorage.setItem('os:reading', JSON.stringify({ books: { 'd-guide': { id: 'd-guide', title: 'T', authors: 'a', ch: 3, p: 0, pct: 50, updated: 1 } }, days: {}, marks: {} }));
    render(<App />);
    await waitFor(() => expect([...document.querySelectorAll('h2.chap')].some(h => /How to read well/.test(h.textContent))).toBe(true));
    expect(screen.queryByRole('button', { name: 'Open book' })).toBeNull();
    expect(pos()).toMatch(/Page 7 of 11/);
  });
});

describe('book view: reading tools', () => {
  async function toFirstPage(u) { await screen.findByRole('button', { name: 'Open book' }); await u.keyboard('{ArrowRight}{ArrowRight}'); return screen.findByText(/A library is a promise/); }
  it('tap a paragraph to highlight it; the highlight shows on the page and is saved', async () => {
    const u = userEvent.setup(); render(<App />);
    const para = await toFirstPage(u); await u.click(para);
    await u.click(await screen.findByRole('button', { name: 'Highlight' }));
    await waitFor(() => expect(document.querySelector('p.hl')).toBeTruthy());
    expect(getStudy().hl['d-guide']).toEqual([{ ch: 0, p: 0 }]);
  });
  it('adds a note and a flashcard from the dock', async () => {
    const u = userEvent.setup(); render(<App />);
    await u.click(await toFirstPage(u));
    await u.click(await screen.findByRole('button', { name: 'Add note' }));
    await u.type(screen.getByLabelText('Note'), 'Book note'); await u.click(screen.getByRole('button', { name: 'Save note' }));
    await waitFor(() => expect(getStudy().notes[0].text).toBe('Book note'));
    expect(await screen.findByText(/Book note/)).toBeTruthy();
    await u.click(screen.getByRole('button', { name: 'Flashcard' })); await u.click(screen.getByRole('button', { name: 'Save card' }));
    await waitFor(() => expect(getStudy().cards).toHaveLength(1));
  });
  it('the ribbon bookmarks the page', async () => {
    const u = userEvent.setup(); render(<App />);
    await toFirstPage(u);
    const rib = screen.getAllByRole('button', { name: 'Bookmark this page' })[0];
    await u.click(rib);
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Remove bookmark from this page' }).length).toBe(1));
    expect(JSON.parse(localStorage.getItem('os:reading')).marks['d-guide']).toHaveLength(1);
  });
  it('settings switch between book view and scroll view', async () => {
    const u = userEvent.setup(); render(<App />);
    await screen.findByRole('button', { name: 'Open book' });
    await u.click(screen.getByRole('button', { name: 'Aa' }));
    await u.selectOptions(screen.getByLabelText('View'), 'scroll');
    expect(await screen.findByRole('heading', { name: 'Why free books exist' })).toBeTruthy();
    expect(JSON.parse(localStorage.getItem('os:rdprefs')).view).toBe('scroll');
  });
  it('re-typesets when the text size changes and keeps your place', async () => {
    const u = userEvent.setup(); render(<App />);
    await toFirstPage(u);
    await u.click(screen.getByRole('button', { name: 'Aa' })); await u.click(screen.getByRole('button', { name: 'Larger text' }));
    expect(await screen.findByText(/A library is a promise/)).toBeTruthy();
  });
});
