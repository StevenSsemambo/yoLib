import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, within, waitFor, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../src/App.jsx';

beforeEach(() => { cleanup(); localStorage.clear(); localStorage.setItem('os:country', 'US'); localStorage.setItem('os:rdprefs', JSON.stringify({ view: 'scroll' })); location.hash = ''; });

describe('in-app reader', () => {
  it('opens the hosted guide from its book card and reads chapters', async () => {
    const u = userEvent.setup(); render(<App />);
    await u.click(screen.getByRole('button', { name: /^Technology/ }));
    await u.click(await screen.findByRole('button', { name: /Open Reader.s Guide/ }));
    await u.click(await screen.findByRole('button', { name: 'Read here' }));
    expect(await screen.findByRole('heading', { name: 'Why free books exist' })).toBeTruthy();
    await u.click(screen.getByRole('button', { name: /Next chapter/ }));
    expect(await screen.findByRole('heading', { name: 'Reading a licence in ten seconds' })).toBeTruthy();
    const saved = JSON.parse(localStorage.getItem('os:reading')).books['d-guide'];
    expect(saved.ch).toBe(1); expect(saved.pct).toBeGreaterThan(0);
  });
  it('resumes where you stopped, and bookmarks appear on your desk', async () => {
    const u = userEvent.setup();
    localStorage.setItem('os:reading', JSON.stringify({ books: { 'd-guide': { id: 'd-guide', title: 'The Open Reader’s Guide', authors: 'x', ch: 3, p: 1, pct: 50, updated: 1 } }, days: {}, marks: {} }));
    location.hash = '#/read/d-guide'; render(<App />);
    expect(await screen.findByRole('heading', { name: 'How to read well' })).toBeTruthy();
    await u.click(screen.getByRole('button', { name: 'Bookmark' }));
    await u.click(screen.getByRole('button', { name: /Close/ }));
    await u.click(await screen.findByRole('button', { name: 'My desk' }));
    expect(await screen.findByRole('heading', { name: 'Bookmarks' })).toBeTruthy();
  });
  it('refuses to open books that are not hosted, with a clear message', async () => {
    location.hash = '#/read/d1'; render(<App />);
    expect((await screen.findByRole('alert')).textContent).toMatch(/opens at its source/);
  });
  it('shows continue-reading on the lobby', async () => {
    localStorage.setItem('os:reading', JSON.stringify({ books: { 'd-guide': { id: 'd-guide', title: 'The Open Reader’s Guide', authors: 'The OpenShelf project', ch: 1, p: 0, pct: 30, updated: 5 } }, days: {}, marks: {} }));
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Continue reading' })).toBeTruthy();
    expect(screen.getByText(/30% read/)).toBeTruthy();
  });
});

describe('quick find and discovery', () => {
  it('opens with / , finds a book by typing, and opens its card with Enter', async () => {
    const u = userEvent.setup(); render(<App />);
    await u.keyboard('/');
    const box = await screen.findByRole('combobox', { name: 'Quick find' });
    await u.type(box, 'dracula');
    expect(await screen.findByRole('option', { name: /Dracula/ })).toBeTruthy();
    await u.keyboard('{Enter}');
    await waitFor(() => expect(location.hash).toMatch(/book=/));
    expect(await screen.findByRole('dialog', { name: /Dracula/ })).toBeTruthy();
  });
  it('jumps to a wing from quick find', async () => {
    const u = userEvent.setup(); render(<App />);
    await u.click(screen.getByRole('button', { name: 'Open quick find' }));
    await u.type(screen.getByRole('combobox', { name: 'Quick find' }), 'math');
    await u.click(await screen.findByRole('option', { name: /Mathematics/ }));
    expect(await screen.findByRole('heading', { name: 'Mathematics' })).toBeTruthy();
  });
  it('Surprise me pulls a random book', async () => {
    const u = userEvent.setup(); render(<App />);
    await u.click(screen.getByRole('button', { name: 'Surprise me' }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });
  it('book cards suggest more from the same shelf', async () => {
    const u = userEvent.setup(); render(<App />);
    await u.click(screen.getByRole('button', { name: /^Mathematics/ }));
    await u.click(await screen.findByRole('button', { name: /Calculus, Vol. 1/ }));
    const dlg = await screen.findByRole('dialog');
    expect(await within(dlg).findByText('More from this shelf')).toBeTruthy();
    expect(within(dlg).getByRole('button', { name: 'Calculus, Vol. 2' })).toBeTruthy();
  });
});
