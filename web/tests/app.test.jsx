import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, within, waitFor, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../src/App.jsx';

beforeEach(() => { cleanup(); localStorage.clear(); localStorage.setItem('os:country', 'US'); location.hash = ''; });

describe('Reading Room app (demo mode)', () => {
  it('shows the lobby with six wings and a popular shelf', async () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'The Reading Room' })).toBeTruthy();
    for (const w of ['Science', 'Mathematics', 'Technology', 'Business', 'Social Sciences', 'Literature']) expect(screen.getByRole('heading', { name: w })).toBeTruthy();
    expect(await screen.findAllByRole('button', { name: /by OpenStax/ })).toBeTruthy();
  });
  it('opens a wing, filters by shelf and changes the sort', async () => {
    const u = userEvent.setup(); render(<App />);
    await u.click(screen.getByRole('button', { name: /^Mathematics/ }));
    expect(await screen.findByRole('button', { name: /Calculus, Vol. 1/ })).toBeTruthy();
    await u.click(screen.getByRole('button', { name: 'Statistics' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: /Calculus, Vol. 1/ })).toBeNull());
    expect(screen.getByRole('button', { name: /Introductory Statistics/ })).toBeTruthy();
    await u.click(screen.getByRole('button', { name: 'All shelves' }));
    await u.selectOptions(screen.getByLabelText(/Sort by/), 'newest');
    await waitFor(() => { const names = screen.getAllByRole('button', { name: / by / }).map(b => b.getAttribute('aria-label')); expect(names[0]).toMatch(/Introductory Statistics/); });
  });
  it('pulls a book and shows licence stamps that follow its licence', async () => {
    const u = userEvent.setup(); render(<App />);
    await u.click(screen.getByRole('button', { name: /^Technology/ }));
    await u.click(await screen.findByRole('button', { name: /Demo: Open Access Monograph/ }));
    const dlg = await screen.findByRole('dialog');
    const stamp = n => [...dlg.querySelectorAll('.stamp')].find(x => x.textContent.startsWith(n)).textContent;
    expect(stamp('Translate')).toMatch(/Blocked/); expect(stamp('AI chat')).toMatch(/Blocked/); expect(stamp('Read')).toMatch(/Allowed/);
  });
  it('region-gates public-domain books and lets the reader change country', async () => {
    const u = userEvent.setup(); localStorage.setItem('os:country', 'UG'); render(<App />);
    await u.click(screen.getByRole('button', { name: /^Literature/ }));
    await u.click(await screen.findByRole('button', { name: /Public domain in the US only/ }));
    const dlg = await screen.findByRole('dialog');
    expect(within(dlg).getByText(/only openly available in: United States/)).toBeTruthy();
    expect(within(dlg).getByRole('button', { name: 'Read' }).disabled).toBe(true);
  });
  it('desk works and persists on the device', async () => {
    const u = userEvent.setup(); render(<App />);
    await u.click(screen.getByRole('button', { name: /^Science/ }));
    await u.click(await screen.findByRole('button', { name: /Biology 2e/ }));
    await u.click(await screen.findByRole('button', { name: 'Put on my desk' }));
    expect(JSON.parse(localStorage.getItem('os:desk'))).toBeTruthy(); expect(Object.keys(JSON.parse(localStorage.getItem('os:desk'))).length).toBe(1);
    await u.click(screen.getByRole('button', { name: 'Close' }));
    await u.click(screen.getByRole('button', { name: 'My desk' }));
    expect(await screen.findByRole('heading', { name: 'Your reading desk' })).toBeTruthy();
    expect(screen.getByText('Biology 2e')).toBeTruthy();
  });
  it('catalogue search finds books and shows index cards', async () => {
    const u = userEvent.setup(); render(<App />);
    await u.type(screen.getByLabelText('Search the catalogue'), 'dracula');
    expect(await screen.findByRole('heading', { name: 'Card catalogue' })).toBeTruthy();
    expect(await screen.findByText('Bram Stoker', { exact: false })).toBeTruthy();
  });
});
