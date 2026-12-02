import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import { epubToChapters, htmlToChapters } from '../src/lib/epub.js';

const long = 'This sentence is long enough to count as real chapter text in the reader. '.repeat(3);
async function makeEpub(files, spine) {
  const z = new JSZip(); z.file('mimetype', 'application/epub+zip');
  z.file('META-INF/container.xml', '<?xml version="1.0"?><container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
  z.file('OEBPS/content.opf', `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><manifest>${Object.keys(files).map((f, i) => `<item id="i${i}" href="${f}" media-type="application/xhtml+xml"/>`).join('')}</manifest><spine>${spine.map(i => `<itemref idref="i${i}"/>`).join('')}</spine></package>`);
  for (const [f, body] of Object.entries(files)) z.file('OEBPS/' + f, body);
  return z.generateAsync({ type: 'uint8array' });
}
const page = (h, ps) => `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>t</title></head><body><h1>${h}</h1>${ps.map(p => `<p>${p}</p>`).join('')}</body></html>`;

describe('html to chapters', () => {
  it('takes the first heading as the title and keeps only leaf text blocks', () => {
    const [c] = htmlToChapters('<h2> The   Start </h2><p>One <i>two</i></p><blockquote><p>Quote</p></blockquote><ul><li>Item</li></ul><p>  </p>');
    expect(c.title).toBe('The Start'); expect(c.paragraphs).toEqual(['One two', 'Quote', 'Item']);
  });
  it('returns nothing for a page with no text', () => { expect(htmlToChapters('<h1>x</h1><img src="a.png">')).toEqual([]); });
});
describe('front and back matter', () => {
  const sec = (type, body) => `<html xmlns:epub="http://www.idpf.org/2007/ops"><body epub:type="x"><section epub:type="${type}"><h2>Heading</h2>${body}</section></body></html>`;
  it('skips title pages, imprints, colophons, endnotes and contents; keeps chapters and prefaces', () => {
    const p = `<p>${long}</p>`;
    for (const t of ['titlepage', 'imprint', 'colophon', 'uncopyright', 'endnotes', 'toc']) expect(htmlToChapters(sec(t, p))).toEqual([]);
    for (const t of ['chapter', 'preface', 'bodymatter chapter', 'frontmatter preface']) expect(htmlToChapters(sec(t, p))).toHaveLength(1);
  });
  it('drops footnote markers and keeps verse lines apart', () => {
    const [c] = htmlToChapters(sec('chapter', '<p>He left<a epub:type="noteref" href="#n1">1</a> early.</p><p>Line one<br/>line two</p>'));
    expect(c.paragraphs).toEqual(['He left early.', 'Line one line two']);
  });
});
describe('epub to chapters', () => {
  it('reads chapters in spine order and skips the cover and tiny pages', async () => {
    const buf = await makeEpub({ 'cover.xhtml': page('Cover', ['Title']), 'c2.xhtml': page('Second', [long]), 'c1.xhtml': page('First', [long, long]) }, [0, 2, 1]);
    const chapters = await epubToChapters(buf);
    expect(chapters.map(c => c.title)).toEqual(['First', 'Second']); expect(chapters[0].paragraphs).toHaveLength(2);
    expect(chapters.every(c => c.plain)).toBe(true);                       // EPUB chapters keep their own headings
  });
  it('fails clearly for files that are not valid EPUBs', async () => {
    const z = new JSZip(); z.file('hello.txt', 'hi');
    await expect(epubToChapters(await z.generateAsync({ type: 'uint8array' }))).rejects.toThrow(/Damaged EPUB/);
    const empty = await makeEpub({ 'a.xhtml': page('A', ['tiny']) }, [0]);
    await expect(epubToChapters(empty)).rejects.toThrow(/no readable text/);
  });
});
