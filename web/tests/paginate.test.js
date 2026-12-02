import { describe, it, expect } from 'vitest';
import { paginate, charFits, blocksToHtml, pageFor, buildFaces, maxSpread, spreadFaces, spreadOfFace, faceAt, faceBase, esc } from '../src/lib/paginate.js';

const words = n => Array.from({ length: n }, (_, i) => 'word' + i).join(' ');
const chapters = [
  { title: 'One', paragraphs: [words(20), words(20)] },
  { title: 'Two', paragraphs: [words(150), words(10)] },
  { title: 'Three', paragraphs: ['short'] },
];

describe('paginate', () => {
  it('starts every chapter on a new page and keeps all the text', async () => {
    const pages = await paginate(chapters, charFits(500));
    expect(pages.filter(p => p.chapterStart).map(p => p.ch)).toEqual([0, 1, 2]);
    const joined = pages.flatMap(p => p.blocks).filter(b => b.t === 'p' && b.ch === 1 && b.p === 0).map(b => b.text).join(' ');
    expect(joined).toBe(words(150));                          // nothing lost or repeated when a paragraph is split
  });
  it('splits a long paragraph across pages and marks the continuation', async () => {
    const pages = await paginate(chapters, charFits(500));
    const ch1 = pages.filter(p => p.ch === 1);
    expect(ch1.length).toBeGreaterThan(1);
    expect(ch1[1].blocks[0]).toMatchObject({ t: 'p', p: 0, cont: true, first: false });
    expect(ch1[0].endP).toBe(0); expect(ch1[1].startP).toBe(0);
    for (const pg of pages) expect(charFits(500)(pg.blocks)).toBe(true);
  });
  it('never creates an empty page or loops when something cannot fit', async () => {
    const pages = await paginate([{ title: 'X', paragraphs: [words(5)] }], charFits(10));
    expect(pages.length).toBeGreaterThan(0); expect(pages.every(p => p.blocks.length > 0)).toBe(true);
  });
  it('inserts blank pages so chapters start on right-hand pages in a spread', async () => {
    const pages = await paginate(chapters, charFits(500), { recto: true });
    pages.forEach((pg, i) => { if (pg.chapterStart) expect(i % 2).toBe(0); });
    expect(pages.some(p => p.blank)).toBe(true);
  });
  it('finds the page for a reading position', async () => {
    const pages = await paginate(chapters, charFits(500));
    const i = pageFor(pages, 1, 1); expect(pages[i].ch).toBe(1); expect(pages[i].startP <= 1 && 1 <= pages[i].endP).toBe(true);
    expect(pageFor(pages, 9, 0)).toBe(-1);
  });
  it('yields between chapters when asked', async () => {
    let n = 0; await paginate(chapters, charFits(500), { tick: async () => { n++; } }); expect(n).toBe(3);
  });
});
describe('page html', () => {
  it('escapes text and marks drop caps, continuations, highlights and notes', () => {
    const html = blocksToHtml([{ t: 'h', ch: 0, n: 1, title: 'A & B' }, { t: 'p', ch: 0, p: 0, text: '<b>x</b>', first: true }, { t: 'p', ch: 0, p: 1, text: 'y', cont: true }], { hl: new Set(['0:0']), notes: new Set(['0:1']), now: '0:1' });
    expect(html).toContain('A &amp; B'); expect(html).toContain('&lt;b&gt;'); expect(html).not.toContain('<b>');
    expect(html).toMatch(/class="dc hl"/); expect(html).toMatch(/class="cont now nt"/); expect(esc('"')).toBe('&quot;');
  });
});
describe('chapter headings', () => {
  it('prints Chapter N for our own books but not for EPUB chapters that bring their own heading', () => {
    expect(blocksToHtml([{ t: 'h', ch: 0, n: 3, title: 'Reading' }])).toContain('Chapter 3');
    expect(blocksToHtml([{ t: 'h', ch: 0, n: 3, title: 'Chapter III', plain: true }])).not.toContain('<span>');
  });
});
describe('book geometry', () => {
  const pages = Array.from({ length: 5 }, (_, i) => ({ blocks: [], ch: 0, startP: i, endP: i }));
  it('puts cover, endpaper, title and credits before the text in a spread', () => {
    const f = buildFaces(pages, true);
    expect(f.slice(0, 4).map(x => x.k)).toEqual(['cover', 'endpaper', 'title', 'credits']); expect(f[faceBase(true)].k).toBe('text'); expect(f.at(-1).k).toBe('end');
  });
  it('lays out spreads: closed book, then left and right pages', () => {
    expect(spreadFaces(0, true)).toEqual([null, 0]); expect(spreadFaces(1, true)).toEqual([1, 2]); expect(spreadFaces(2, true)).toEqual([3, 4]);
    expect(spreadOfFace(4, true)).toBe(2); expect(spreadOfFace(3, true)).toBe(2); expect(spreadOfFace(0, true)).toBe(0);
    // the first text page is on the right of its spread
    expect(spreadFaces(spreadOfFace(faceBase(true), true), true)[1]).toBe(faceBase(true));
  });
  it('shows one face at a time on a phone', () => {
    const f = buildFaces(pages, false); expect(f.slice(0, 3).map(x => x.k)).toEqual(['cover', 'title', 'credits']);
    expect(spreadFaces(3, false)).toEqual([null, 3]); expect(maxSpread(f, false)).toBe(f.length - 1);
  });
  it('reaches the last face and pads past the end with blank paper', () => {
    const f = buildFaces(pages, true); const smax = maxSpread(f, true);
    expect(spreadFaces(smax, true).includes(f.length - 1)).toBe(true); expect(faceAt(f, f.length + 3).k).toBe('blank'); expect(faceAt(f, null)).toBeNull();
  });
});
