import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Logo from './Logo.jsx';
import { paginate, blocksToHtml, charFits, buildFaces, maxSpread, spreadFaces, spreadOfFace, faceAt, faceBase, pageFor } from './lib/paginate.js';
import { pageTurnSound, haptic } from './lib/sound.js';
import { PALETTE, hashCode } from './lib/constants.js';
import { BRAND } from './lib/brand.js';

export const FONTS = {
  serif: { label: 'Classic serif', css: 'Georgia,"Iowan Old Style","Palatino Linotype",serif', ls: 0 },
  palatino: { label: 'Palatino', css: '"Palatino Linotype",Palatino,"Book Antiqua",Georgia,serif', ls: 0 },
  sans: { label: 'Clean sans', css: 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif', ls: 0 },
  readable: { label: 'Easy reading (wide spacing)', css: 'Verdana,"Trebuchet MS",sans-serif', ls: 0.04 },
};
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const ASPECT = 1.42;

function geometry(W, H) {
  const wide = W >= 860 && H >= 520;
  let pw, ph;
  if (wide) { ph = Math.min(H - 24, ((W - 64) / 2) * ASPECT); pw = ph / ASPECT; } else { pw = W - 12; ph = H - 12; }
  pw = Math.max(200, Math.floor(pw)); ph = Math.max(280, Math.floor(ph));
  const px = Math.max(18, Math.round(pw * 0.09)), pt = Math.round(ph * 0.085);
  return { wide, pw, ph, px, pt, tw: pw - 2 * px, th: ph - 2 * pt };
}
const textStyle = (prefs, wide) => ({ fontFamily: (FONTS[prefs.font] || FONTS.serif).css, fontSize: prefs.size - (wide ? 1 : 2), lineHeight: prefs.lh, letterSpacing: (FONTS[prefs.font] || FONTS.serif).ls + 'em' });

// Measures real layout in a hidden box that has exactly the same typography as a page. With no layout engine
// (tests, server) it falls back to a character budget, so the book still paginates.
function makeFits(w, h, style) {
  const el = document.createElement('div'); el.className = 'pg-text pg-measure';
  Object.assign(el.style, { position: 'absolute', left: '-9999px', top: '0', width: w + 'px', height: h + 'px', overflow: 'hidden', visibility: 'hidden', ...style, fontSize: typeof style.fontSize === 'number' ? style.fontSize + 'px' : style.fontSize });
  document.body.appendChild(el);
  el.innerHTML = '<p>x</p>'; const layout = el.clientHeight > 0;
  return { fits: layout ? blocks => { el.innerHTML = blocksToHtml(blocks); return el.scrollHeight <= el.clientHeight + 1; } : charFits(900), done: () => el.remove() };
}

/* ---------- the faces of the book ---------- */
function Cover({ book, color, onOpen }) {
  return (
    <div className="face cover-face" style={{ '--cv': color }} onClick={onOpen}>
      <div className="cv-frame"><div className="cv-title">{book.title}</div><div className="cv-orn">❦</div><div className="cv-author">{book.authors}</div></div>
      <div className="cv-logo"><Logo size={34} title="" /><span>{BRAND.name}</span></div>
      <button className="bk-open" onClick={e => { e.stopPropagation(); onOpen(); }}>Open book</button>
    </div>);
}
const Endpaper = ({ color }) => <div className="face endpaper-face" style={{ '--cv': color }} aria-hidden="true" />;
const TitlePage = ({ book }) => <div className="face paper-face center-face"><div className="tp-title">{book.title}</div><div className="orn">❦</div><div className="tp-author">{book.authors}</div><div className="tp-pub">{BRAND.name}</div></div>;
function Credits({ book, attribution }) {
  return (
    <div className="face paper-face credits-face"><div>
      <p><b>{book.title}</b></p><p>{book.authors}</p>{book.publication_year ? <p>First published {book.publication_year}</p> : null}
      <p className="cr-lic">{attribution}</p>
      <p>This copy is shared under its open licence. Read it, listen to it and keep it offline, within what that licence allows.</p>
      <p className="cr-brand">Read with {BRAND.name} · {BRAND.company}</p>
    </div></div>);
}
const EndPage = () => <div className="face paper-face center-face"><div className="orn big">❦</div><div className="tp-author">The end</div><p className="note" style={{ textAlign: 'center' }}>Thank you for reading. Pull another book from the shelf.</p></div>;
const Blank = () => <div className="face paper-face" aria-hidden="true" />;

function TextFace({ face, cx }) {
  const { page, i } = face, g = cx.g, odd = i % 2 === 1;
  const html = useMemo(() => blocksToHtml(page.blocks, { hl: cx.hl, now: cx.now, sel: cx.sel, notes: cx.notes }), [page, cx.hl, cx.now, cx.sel, cx.notes]);
  const marked = cx.marks.some(m => m.ch === page.ch && m.p === page.startP);
  return (
    <div className={'face paper-face text-face ' + (odd ? 'verso' : 'recto')} style={{ padding: `${g.pt}px ${g.px}px` }}>
      {!page.chapterStart && <div className="pg-run" style={{ top: Math.round(g.pt * 0.42) }}>{odd ? cx.book.title : cx.chapters[page.ch]?.title}</div>}
      <div className="pg-text" style={{ width: g.tw, height: g.th, ...cx.ts }} dangerouslySetInnerHTML={{ __html: html }} />
      <div className="pg-num" style={{ bottom: Math.round(g.pt * 0.4) }}>{i + 1}</div>
      <button className={'ribbon' + (marked ? ' on' : '')} aria-label={marked ? 'Remove bookmark from this page' : 'Bookmark this page'} aria-pressed={marked}
        onClick={e => { e.stopPropagation(); cx.toggleMark(page.ch, page.startP, cx.chapters[page.ch].paragraphs[page.startP]); }} />
    </div>);
}
function Face({ face, cx }) {
  if (!face) return null;
  switch (face.k) {
    case 'cover': return <Cover book={cx.book} color={cx.color} onOpen={cx.open} />;
    case 'endpaper': return <Endpaper color={cx.color} />;
    case 'title': return <TitlePage book={cx.book} />;
    case 'credits': return <Credits book={cx.book} attribution={cx.attribution} />;
    case 'text': return <TextFace face={face} cx={cx} />;
    case 'end': return <EndPage />;
    default: return <Blank />;
  }
}

/* ---------- the book ---------- */
export default function BookView({ book, chapters, attribution, prefs, ch, p, picked, speaking, resumed, marks, hl, notes, onPosition, onSelect, onToggleMark, onClosedChange }) {
  const stage = useRef(null);
  const [size, setSize] = useState({ W: window.innerWidth || 1024, H: Math.max(420, (window.innerHeight || 768) - 130) });
  useLayoutEffect(() => {
    const m = () => { const r = stage.current?.getBoundingClientRect(); if (r && r.width > 0 && r.height > 0) setSize({ W: Math.floor(r.width), H: Math.floor(r.height) }); };
    m(); const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(m) : null; ro?.observe(stage.current); addEventListener('resize', m);
    return () => { ro?.disconnect(); removeEventListener('resize', m); };
  }, []);
  const g = useMemo(() => geometry(size.W, size.H), [size.W, size.H]);
  const ts = useMemo(() => textStyle(prefs, g.wide), [prefs.font, prefs.size, prefs.lh, g.wide]); // eslint-disable-line

  const [pages, setPages] = useState(null);
  useEffect(() => {
    let dead = false; const m = makeFits(g.tw, g.th, ts);
    paginate(chapters, m.fits, { recto: g.wide, tick: () => new Promise(r => setTimeout(r)) }).then(pg => { if (!dead) { m.done(); setPages(pg); } });
    return () => { dead = true; m.done(); };
  }, [chapters, g.tw, g.th, g.wide, ts]); // eslint-disable-line

  const faces = useMemo(() => (pages ? buildFaces(pages, g.wide) : []), [pages, g.wide]);
  const smax = faces.length ? maxSpread(faces, g.wide) : 0;
  const base = faceBase(g.wide);
  const [cur, setCur] = useState(0);
  const [turn, setTurn] = useState(null);                  // {dir: 1 | -1, t: 0..1, drag?}
  const curRef = useRef(0), turnRef = useRef(null), smaxRef = useRef(0), raf = useRef(0), pos = useRef({ ch, p }), laid = useRef(false);
  curRef.current = cur; turnRef.current = turn; smaxRef.current = smax;
  const animOn = prefs.anim !== false && !reduced();

  const visiblePage = useCallback(s => { for (const fi of spreadFaces(s, g.wide)) { const f = faceAt(faces, fi); if (f?.k === 'text') return f; } return null; }, [faces, g.wide]);
  const commit = useCallback(s => { setCur(s); if (prefs.sound) pageTurnSound(); haptic(); }, [prefs.sound]);

  useEffect(() => {                                        // first layout: open at the saved place, otherwise show the closed book
    if (!pages) return;
    const i = pageFor(pages, pos.current.ch, pos.current.p);
    if (!laid.current) { laid.current = true; setCur(resumed && i >= 0 ? spreadOfFace(i + base, g.wide) : 0); }
    else if (curRef.current > 0 && i >= 0) setCur(spreadOfFace(i + base, g.wide));   // re-flowed after a size or font change: stay on your page
  }, [pages]); // eslint-disable-line
  useEffect(() => {                                        // turning pages moves your reading position
    const f = visiblePage(cur); if (!f) return;
    if (pos.current.ch !== f.page.ch || pos.current.p !== f.page.startP) { pos.current = { ch: f.page.ch, p: f.page.startP }; onPosition(f.page.ch, f.page.startP); }
  }, [cur, faces]); // eslint-disable-line
  useEffect(() => {                                        // position changed from outside (contents, bookmark, listen mode)
    if (!pages || (ch === pos.current.ch && p === pos.current.p)) return;
    pos.current = { ch, p };
    const i = pageFor(pages, ch, p); if (i < 0) return;
    const fi = i + base; if (spreadFaces(curRef.current, g.wide).includes(fi)) return;
    const t = spreadOfFace(fi, g.wide);
    if (speaking && t === curRef.current + 1) startTurn(1); else { cancelAnimationFrame(raf.current); setTurn(null); commit(t); }
  }, [ch, p]); // eslint-disable-line
  useEffect(() => { onClosedChange?.(cur === 0); }, [cur]); // eslint-disable-line

  const can = dir => !turnRef.current && (dir > 0 ? curRef.current < smaxRef.current : curRef.current > 0);
  const animate = (dir, from, to, ms) => {
    cancelAnimationFrame(raf.current); const t0 = performance.now();
    const step = now => {
      const k = Math.min(1, (now - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2, t = from + (to - from) * e;
      if (k < 1) { setTurn({ dir, t }); raf.current = requestAnimationFrame(step); }
      else { setTurn(null); if (to >= 1) commit(curRef.current + dir); }
    };
    raf.current = requestAnimationFrame(step);
  };
  function startTurn(dir) {
    if (!can(dir)) return;
    if (!animOn) { commit(curRef.current + dir); return; }
    setTurn({ dir, t: 0 }); animate(dir, 0, 1, 560);
  }
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  useEffect(() => {
    const k = e => {
      if (e.target.closest?.('input,textarea,select')) return;
      if (['ArrowRight', 'PageDown'].includes(e.key) || (e.key === ' ' && !e.shiftKey)) { e.preventDefault(); startTurn(1); }
      else if (['ArrowLeft', 'PageUp'].includes(e.key) || (e.key === ' ' && e.shiftKey)) { e.preventDefault(); startTurn(-1); }
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }); // eslint-disable-line

  /* ---- touch, mouse and pen: drag the page to turn it; tap the edges to turn; tap text to pick a paragraph ---- */
  const drag = useRef(null);
  const down = e => { if (e.button > 0 || e.target.closest('button,input,select,a')) return; drag.current = { x: e.clientX, y: e.clientY, at: performance.now(), on: false, dir: 0 }; };
  const move = e => {
    const d = drag.current; if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.on) {
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        const dir = dx < 0 ? 1 : -1;
        if (animOn && can(dir)) { d.on = true; d.dir = dir; stage.current?.setPointerCapture?.(e.pointerId); cancelAnimationFrame(raf.current); setTurn({ dir, t: 0, drag: true }); } else drag.current = null;
      }
      return;
    }
    setTurn({ dir: d.dir, t: Math.max(0, Math.min(1, (d.dir > 0 ? -dx : dx) / (g.pw * (g.wide ? 1 : 0.9)))), drag: true });
  };
  const up = e => {
    const d = drag.current; drag.current = null; if (!d) return;
    if (d.on) {
      const dx = e.clientX - d.x, t = Math.max(0, Math.min(1, (d.dir > 0 ? -dx : dx) / (g.pw * (g.wide ? 1 : 0.9)))), v = Math.abs(dx) / Math.max(1, performance.now() - d.at);
      const done = t > 0.3 || (v > 0.6 && t > 0.06); animate(d.dir, t, done ? 1 : 0, 280); return;
    }
    const r = stage.current?.getBoundingClientRect();
    if (r && r.width > 0) { const x = (e.clientX - r.left) / r.width; if (x < 0.18) return startTurn(-1); if (x > 0.82) return startTurn(1); }
    const el = e.target.closest?.('p[data-p]'); if (el) onSelect(Number(el.dataset.ch), Number(el.dataset.p));
  };

  /* ---- render ---- */
  const color = PALETTE[hashCode(book.id) % PALETTE.length];
  const cx = { g, ts, book, chapters, attribution, color, marks, hl, notes, now: speaking ? `${ch}:${p}` : null, sel: picked ? `${ch}:${p}` : null, toggleMark: onToggleMark, open: () => startTurn(1) };
  const t = turn ? turn.t : 0, dir = turn?.dir || 0;
  const ang = dir > 0 ? -(g.wide ? 180 : 100) * t : dir < 0 ? -(g.wide ? 180 : 100) * (1 - t) : 0;
  const [L, R] = spreadFaces(cur, g.wide);
  let baseL = L, baseR = R, leafA = null, leafB = null;
  if (dir > 0) { baseR = g.wide ? R + 2 : R + 1; leafA = R; leafB = g.wide ? R + 1 : null; }
  if (dir < 0) { if (g.wide) { baseL = L - 2 >= 1 ? L - 2 : null; leafB = L; leafA = L - 1; } else { baseR = R; leafA = R - 1; } }
  const F = i => <Face face={faceAt(faces, i)} cx={cx} />;
  const open = !g.wide ? 1 : cur === 0 ? (dir > 0 ? t : 0) : (cur === 1 && dir < 0 ? 1 - t : 1);
  const shift = g.wide ? -(g.pw / 2) * (1 - open) : 0;
  const prog = smax ? cur / smax : 0, shade = Math.sin(t * Math.PI);
  const vp = visiblePage(cur), pageNo = vp ? vp.i + 1 : 0, total = pages ? pages.length : 0;            // blank pages count, as in a printed book
  const left = vp && pages ? pages.slice(vp.i + 1).filter(x => x.ch === vp.page.ch && !x.blank).reduce((n, x) => n + x.blocks.reduce((m, b) => m + (b.t === 'p' ? b.text.split(' ').length : 0), 0), 0) : 0;

  return (
    <div className="bk-wrap">
      <div className="bk-stage" ref={stage} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; if (turnRef.current?.drag) animate(turnRef.current.dir, turnRef.current.t, 0, 200); }}>
        {!pages && <div className="bk-wait" role="status">Typesetting the book…</div>}
        {pages && <div className="bk-book" style={{ width: g.wide ? g.pw * 2 : g.pw, height: g.ph, transform: `translateX(${shift}px)` }}>
          {g.wide && open > 0.02 && <div className="bk-edge l" style={{ width: 3 + prog * 13 }} aria-hidden="true" />}
          {g.wide ? <div className="bk-edge r" style={{ width: 3 + (1 - prog) * 13 }} aria-hidden="true" /> : null}
          {g.wide && baseL != null && <div className="bk-pg left" style={{ width: g.pw, height: g.ph }}>{F(baseL)}</div>}
          <div className="bk-pg right" style={{ width: g.pw, height: g.ph, left: g.wide ? g.pw : 0 }}>{F(baseR)}{turn && <div className="bk-under" style={{ opacity: shade * 0.5 }} />}</div>
          {g.wide && <div className="bk-gutter" style={{ left: g.pw - 14, opacity: open }} aria-hidden="true" />}
          {turn && leafA != null && (
            <div className="bk-leaf" style={{ width: g.pw, height: g.ph, left: g.wide ? g.pw : 0, transform: `rotateY(${ang}deg)`, opacity: g.wide ? 1 : 1 - Math.max(0, (Math.abs(ang) - 40) / 70) }}>
              <div className="lf a">{F(leafA)}<div className="lf-shade" style={{ opacity: shade * 0.35 }} /></div>
              <div className="lf b">{leafB != null ? F(leafB) : <Blank />}<div className="lf-shade rev" style={{ opacity: shade * 0.35 }} /></div>
            </div>)}
        </div>}
      </div>
      <div className="bk-foot">
        <button className="btn" onClick={() => startTurn(-1)} disabled={!pages || cur === 0 || !!turn} aria-label="Previous page">‹</button>
        <input type="range" min="1" max={Math.max(1, total)} value={pageNo || 1} disabled={!total || !!turn} aria-label="Go to page"
          onChange={e => { const i = Number(e.target.value) - 1; cancelAnimationFrame(raf.current); setTurn(null); commit(spreadOfFace(i + base, g.wide)); }} />
        <span className="bk-pos" aria-live="polite">{pageNo ? `Page ${pageNo} of ${total}${left > 0 ? ` · about ${Math.max(1, Math.round(left / 230))} min left in chapter` : ''}` : 'Cover'}</span>
        <button className="btn" onClick={() => startTurn(1)} disabled={!pages || cur >= smax || !!turn} aria-label="Next page">›</button>
      </div>
    </div>
  );
}
