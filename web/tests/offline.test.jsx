import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, cleanup, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../src/App.jsx';
import { savePack, getPack, listPacks, removePack, clearPacks, fmtBytes } from '../src/lib/offline.js';

const book = { id: 'offline-only', title: 'Pack Only Book', authors: 'Nobody', assets: [{ id: 'a', verification_status: 'verified', access_type: 'hosted', license_code: 'CC0', format: 'html', storage_path: 'x', license_url: 'u', countries_allowed: null }] };
beforeEach(async () => { cleanup(); localStorage.clear(); localStorage.setItem('os:country', 'US'); localStorage.setItem('os:rdprefs', JSON.stringify({ view: 'scroll' })); location.hash = ''; await clearPacks(); });

describe('offline pack store', () => {
  it('saves, lists without the heavy text, reads back and removes', async () => {
    const chapters = [{ title: 'One', paragraphs: ['Hello world.'] }];
    const k = await savePack(book, chapters, 'credit'); expect(k.bytes).toBeGreaterThan(10);
    const list = await listPacks(); expect(list).toHaveLength(1); expect(list[0].chapters).toBeUndefined(); expect(list[0].title).toBeUndefined();
    expect((await getPack('offline-only')).chapters[0].title).toBe('One');
    await removePack('offline-only'); expect(await getPack('offline-only')).toBeNull();
  });
  it('formats sizes', () => { expect(fmtBytes(500)).toBe('500 B'); expect(fmtBytes(2048)).toBe('2.0 KB'); expect(fmtBytes(3 * 1048576)).toBe('3.0 MB'); });
});
describe('offline reading in the app', () => {
  it('saves a hosted book, shows it on the desk, and removes it', async () => {
    const u = userEvent.setup(); render(<App />);
    await u.click(screen.getByRole('button', { name: /^Technology/ }));
    await u.click(await screen.findByRole('button', { name: /Open Reader.s Guide/ }));
    const dlg = await screen.findByRole('dialog');
    await u.click(within(dlg).getByRole('button', { name: 'Save offline' }));
    expect(await within(dlg).findByRole('button', { name: 'Remove offline copy' })).toBeTruthy();
    await u.click(within(dlg).getByRole('button', { name: 'Close' }));
    await u.click(screen.getByRole('button', { name: 'My desk' }));
    expect(await screen.findByRole('heading', { name: 'Offline reading packs' })).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Read offline' })).toBeTruthy();
    await u.click(screen.getByRole('button', { name: /Remove offline copy of/ }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Read offline' })).toBeNull());
  });
  it('does not offer offline saving for books that open at their source', async () => {
    const u = userEvent.setup(); render(<App />);
    await u.click(screen.getByRole('button', { name: /^Mathematics/ }));
    await u.click(await screen.findByRole('button', { name: /Calculus, Vol. 1/ }));
    expect(within(await screen.findByRole('dialog')).queryByRole('button', { name: 'Save offline' })).toBeNull();
  });
  it('reads a saved book from the device even when the catalogue does not know it (no connection)', async () => {
    await savePack(book, [{ title: 'Saved chapter', paragraphs: ['Only on this device.'] }], 'credit');
    location.hash = '#/read/offline-only'; render(<App />);
    expect(await screen.findByRole('heading', { name: 'Saved chapter' })).toBeTruthy();
    expect(screen.getByText('Only on this device.')).toBeTruthy();
  });
});
