// Turns an EPUB (or a single HTML file) into plain chapters {title, paragraphs[]} for the page-turning reader.
// Text only: images, tables and fancy layout are dropped, which keeps pages fast and readable on any phone.
const clean = s => String(s).replace(/\s+/g, ' ').trim();

const SKIP = /\b(titlepage|halftitlepage|imprint|colophon|copyright-page|uncopyright|toc|landmarks|cover|endnotes|backmatter|frontmatter|loi|lot)\b/;
const KEEP = /\b(foreword|preface|introduction|prologue|epilogue|chapter|part|bodymatter|volume|book|act|scene)\b/;

export function htmlToChapters(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const types = [...doc.querySelectorAll('[epub\\:type]')].slice(0, 12).map(e => e.getAttribute('epub:type')).join(' ');
  if (SKIP.test(types) && !KEEP.test(types)) return [];                   // title page, imprint, colophon, endnotes, contents...
  doc.querySelectorAll('a[epub\\:type~="noteref"]').forEach(a => a.remove());   // footnote numbers
  doc.querySelectorAll('br').forEach(br => br.replaceWith(' '));
  const title = clean(doc.querySelector('h1,h2,h3')?.textContent || doc.title || '');
  const blocks = [...doc.querySelectorAll('p,blockquote,li')].filter(e => !e.querySelector('p,blockquote,li'));
  const paragraphs = blocks.map(e => clean(e.textContent)).filter(Boolean);
  return paragraphs.length ? [{ title: title || 'Untitled', paragraphs }] : [];
}

export async function epubToChapters(buffer) {
  const { default: JSZip } = await import('jszip');            // loaded only when someone opens an EPUB
  const zip = await JSZip.loadAsync(buffer);
  const read = async path => { const f = zip.file(path) || zip.file(decodeURIComponent(path)); if (!f) throw new Error('Damaged EPUB: missing ' + path); return f.async('string'); };
  const xml = s => new DOMParser().parseFromString(s, 'application/xml');
  const opfPath = xml(await read('META-INF/container.xml')).getElementsByTagName('rootfile')[0]?.getAttribute('full-path');
  if (!opfPath) throw new Error('Damaged EPUB: no package file');
  const opf = xml(await read(opfPath)), dir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';
  const items = {}; for (const i of opf.getElementsByTagName('item')) items[i.getAttribute('id')] = i.getAttribute('href');
  const order = [...opf.getElementsByTagName('itemref')].map(r => items[r.getAttribute('idref')]).filter(Boolean);
  const chapters = [];
  for (const href of order) {
    if (!/\.(x?html?)$/i.test(href.split('#')[0])) continue;
    const [c] = htmlToChapters(await read(dir + href.split('#')[0]));
    if (c && c.paragraphs.join(' ').length >= 80) chapters.push({ ...c, plain: true });   // skips covers, blank pages and one-line title pages
  }
  if (!chapters.length) throw new Error('This EPUB has no readable text.');
  return chapters;
}
