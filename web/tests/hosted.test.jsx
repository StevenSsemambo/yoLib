import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, cleanup, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import JSZip from 'jszip';

// A tiny Standard-Ebooks-shaped EPUB: a title page (skipped) and two chapters.
const text = s => `<p>${s.repeat(4)}</p><p>${s.repeat(3)}</p>`;
async function epub() {
  const z = new JSZip(); z.file('mimetype', 'application/epub+zip');
  z.file('META-INF/container.xml', '<?xml version="1.0"?><container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="epub/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
  const files = { 'titlepage.xhtml': ['titlepage', 'Title', '<p>Pride and Prejudice by Jane Austen, a long enough title page to pass the length test, if it were not skipped.</p>'], 'c1.xhtml': ['chapter', 'Chapter I', text('It is a truth universally acknowledged in this test book. ')], 'c2.xhtml': ['chapter', 'Chapter II', text('Mr. Bennet was among the earliest of those who waited. ')] };
  z.file('epub/content.opf', `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><manifest>${Object.keys(files).map((f, i) => `<item id="i${i}" href="${f}" media-type="application/xhtml+xml"/>`).join('')}</manifest><spine>${Object.keys(files).map((_, i) => `<itemref idref="i${i}"/>`).join('')}</spine></package>`);
  for (const [f, [t, h, b]] of Object.entries(files)) z.file('epub/' + f, `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body><section epub:type="${t}"><h2>${h}</h2>${b}</section></body></html>`);
  const u8 = await z.generateAsync({ type: 'uint8array' }); return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
}
const entry = { id: 'pride-and-prejudice', title: 'Pride and Prejudice', author: 'Jane Austen', year: 1813, deathYear: 1817, wing: 'literature', shelf: 'Classic Novels', file: 'books/pride-and-prejudice.epub', bytes: 5000, source: { name: 'Standard Ebooks', page: 'https://standardebooks.org' }, countries: ['*'], basis: 'author died in 1817, over 100 years ago' };
const extra = { ...entry, id: 'treasure-island', title: 'Treasure Island', author: 'Robert Louis Stevenson', file: 'books/treasure-island.epub' };

async function boot(country = 'UG') {
  cleanup(); localStorage.clear(); localStorage.setItem('os:country', country); localStorage.setItem('os:rdprefs', JSON.stringify({ view: 'book', anim: false })); location.hash = '';
  const buf = await epub();
  globalThis.fetch = vi.fn(async url => {
    const u = String(url);
    if (u.endsWith('books/catalogue.json')) return { ok: true, status: 200, json: async () => ({ books: [entry, extra] }) };
    if (u.endsWith('.epub')) return { ok: true, status: 200, arrayBuffer: async () => buf };
    return { ok: false, status: 404 };
  });
  vi.resetModules(); const { default: App } = await import('../src/App.jsx'); return render(<App />);
}
beforeEach(() => { sessionStorage.setItem('os:splash', '1'); });

describe('books hosted with the site', () => {
  it('marks them, lists them on the lobby, and filters to them', async () => {
    const u = userEvent.setup(); await boot();
    expect(await screen.findByRole('heading', { name: 'Read right here in YoLib' })).toBeTruthy();
    expect((await screen.findAllByRole('button', { name: /Pride and Prejudice by Jane Austen, opens in YoLib/ })).length).toBeGreaterThan(0);
    await u.click(screen.getByRole('button', { name: /^Mathematics/ }));
    await screen.findByRole('button', { name: /Calculus, Vol. 1/ });
    await u.click(screen.getByRole('button', { name: 'Opens in YoLib' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: /Calculus, Vol. 1/ })).toBeNull());
    expect(screen.getByText('No books on this shelf.')).toBeTruthy();                // no hosted maths books yet
  });
  it('opens in the page-turning reader, for a reader in Uganda, using the real EPUB text', async () => {
    const u = userEvent.setup(); await boot('UG');
    await u.click(await screen.findByRole('button', { name: /^Literature/ }));
    await u.click(await screen.findByRole('button', { name: /Pride and Prejudice by Jane Austen, opens in YoLib/ }));
    const dlg = await screen.findByRole('dialog');
    const read = within(dlg).getByRole('button', { name: 'Read here' }); expect(read.disabled).toBe(false);
    expect(within(dlg).getByText(/Public domain.*over 100 years ago/)).toBeTruthy();
    await u.click(read);
    expect(await screen.findByRole('button', { name: 'Open book' })).toBeTruthy();
    await u.keyboard('{ArrowRight}{ArrowRight}');
    expect((await screen.findAllByText(/It is a truth universally acknowledged in this test book/)).length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toMatch(/a long enough title page/);       // the title page was skipped
    expect(globalThis.fetch).toHaveBeenCalledWith(expect.objectContaining({ href: expect.stringContaining('books/pride-and-prejudice.epub') }));
  });
  it('link-out books say plainly that they open elsewhere', async () => {
    const u = userEvent.setup(); await boot();
    await u.click(await screen.findByRole('button', { name: /^Mathematics/ }));
    await u.click(await screen.findByRole('button', { name: /Calculus, Vol. 1/ }));
    const dlg = await screen.findByRole('dialog');
    expect(within(dlg).getByRole('button', { name: 'Read at source ↗' })).toBeTruthy();
    expect(within(dlg).getByText(/Not hosted in YoLib yet, so this opens on openstax\.org/)).toBeTruthy();
  });
  it('carries on quietly when no books were downloaded', async () => {
    cleanup(); localStorage.clear(); localStorage.setItem('os:country', 'US'); location.hash = '';
    globalThis.fetch = vi.fn(async () => ({ ok: false, status: 404 }));
    vi.resetModules(); const { default: App } = await import('../src/App.jsx'); render(<App />);
    expect(await screen.findByRole('heading', { name: 'Choose a wing' })).toBeTruthy();
    expect(await screen.findByRole('heading', { name: 'Read right here in YoLib' })).toBeTruthy();   // the bundled guide is always hosted
    expect(screen.queryByRole('button', { name: /Treasure Island/ })).toBeNull();
  });
});
