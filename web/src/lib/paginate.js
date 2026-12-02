// Turns chapters into book pages. Pure logic: the caller supplies fits(blocks), which says whether a list of blocks
// fits on one page (the browser measures real layout; tests use a character budget).
export const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// A block is a chapter heading {t:'h'} or a paragraph {t:'p'}. A paragraph that continues from the previous page has cont:true.
export const chapterBlocks = (chapter, ch) => [
  { t: 'h', ch, n: ch + 1, title: chapter.title, plain: !!chapter.plain },
  ...chapter.paragraphs.map((text, p) => ({ t: 'p', ch, p, text, first: p === 0 })),
];

export const charFits = (budget = 900) => blocks => blocks.reduce((n, b) => n + (b.t === 'h' ? 120 : b.text.length + 4), 0) <= budget;

const close = (page, pages) => {
  const ps = page.blocks.filter(b => b.t === 'p');
  page.startP = ps.length ? ps[0].p : 0; page.endP = ps.length ? ps[ps.length - 1].p : 0;
  pages.push(page);
};

// recto: in a two-page spread, every chapter starts on a right-hand page, so a blank page is inserted when needed.
export async function paginate(chapters, fits, { recto = false, tick } = {}) {
  const pages = [];
  for (let ch = 0; ch < chapters.length; ch++) {
    if (recto && pages.length % 2 === 1) pages.push({ blank: true, blocks: [], ch, startP: 0, endP: 0 });
    let page = { blocks: [], ch, chapterStart: true };
    const next = () => { close(page, pages); page = { blocks: [], ch, chapterStart: false }; };
    for (const b of chapterBlocks(chapters[ch], ch)) {
      let blk = b;
      while (blk) {
        if (fits([...page.blocks, blk])) { page.blocks.push(blk); blk = null; continue; }
        if (blk.t === 'p') {                     // split the paragraph at the last word that still fits
          const words = blk.text.split(' ');
          let lo = 0, hi = words.length - 1;
          while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (fits([...page.blocks, { ...blk, text: words.slice(0, mid).join(' ') }])) lo = mid; else hi = mid - 1; }
          if (lo > 0) {
            page.blocks.push({ ...blk, text: words.slice(0, lo).join(' ') });
            blk = { ...blk, text: words.slice(lo).join(' '), cont: true, first: false };
            next(); continue;
          }
        }
        if (page.blocks.length === 0) { page.blocks.push(blk); blk = null; }   // cannot ever fit: keep it rather than loop
        else next();
      }
    }
    close(page, pages);
    if (tick) await tick();
  }
  return pages;
}

export function blocksToHtml(blocks, { hl, now, sel, notes } = {}) {
  return blocks.map(b => {
    if (b.t === 'h') return `<h2 class="chap">${b.plain ? '' : `<span>Chapter ${b.n}</span>`}${esc(b.title)}</h2><div class="orn" aria-hidden="true">\u2766</div>`;   // EPUB chapters carry their own heading
    const k = `${b.ch}:${b.p}`;
    const c = [b.first && !b.cont ? 'dc' : '', b.cont ? 'cont' : '', hl?.has(k) ? 'hl' : '', now === k ? 'now' : '', sel === k ? 'sel' : '', notes?.has(k) ? 'nt' : ''].filter(Boolean).join(' ');
    return `<p data-ch="${b.ch}" data-p="${b.p}"${c ? ` class="${c}"` : ''}>${esc(b.text)}</p>`;
  }).join('');
}

export const pageFor = (pages, ch, p) => pages.findIndex(g => !g.blank && g.ch === ch && g.startP <= p && p <= g.endP);

/* ---- book geometry: faces are the things you can see on a page: cover, endpaper, title, credits, text pages, the end ---- */
export const faceBase = wide => (wide ? 4 : 3);
export function buildFaces(pages, wide) {
  const f = [{ k: 'cover' }];
  if (wide) f.push({ k: 'endpaper' });
  f.push({ k: 'title' }, { k: 'credits' });
  pages.forEach((page, i) => f.push(page.blank ? { k: 'blank' } : { k: 'text', page, i }));
  f.push({ k: 'end' });
  return f;
}
export const maxSpread = (faces, wide) => (wide ? Math.ceil((faces.length - 1) / 2) : faces.length - 1);
// wide: spread 0 is the closed book (cover on the right); spread s shows faces 2s-1 (left) and 2s (right). Narrow: one face per spread.
export const spreadFaces = (s, wide) => (wide ? (s === 0 ? [null, 0] : [2 * s - 1, 2 * s]) : [null, s]);
export const spreadOfFace = (i, wide) => (wide ? Math.ceil(i / 2) : i);
export const faceAt = (faces, i) => (i == null ? null : faces[i] || { k: 'blank' });
