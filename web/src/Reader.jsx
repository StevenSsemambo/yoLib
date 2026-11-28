import React, { useEffect, useRef, useState } from 'react';
import { getBook, getContent } from './lib/data.js';
import { analyse } from './lib/access.js';
import { COMMERCIAL } from './lib/supabase.js';
import { getReading, saveProgress, addSeconds, toggleMark, useReading } from './lib/reading.js';

const SYN = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance !== 'undefined' ? window.speechSynthesis : null;
const THEMES = [['paper', 'Paper'], ['sepia', 'Sepia'], ['night', 'Night']];
const loadPrefs = () => { try { return { theme: 'paper', size: 19, lh: 1.7, rate: 1, ...JSON.parse(localStorage.getItem('os:rdprefs') || '{}') }; } catch { return { theme: 'paper', size: 19, lh: 1.7, rate: 1 }; } };

export default function Reader({ id, start, country, notify, onExit }) {
  const [st, setSt] = useState({ loading: true });
  const [ch, setCh] = useState(start?.has ? start.ch : 0);
  const [p, setP] = useState(start?.has ? start.p : 0);
  const [prefs, setPrefs] = useState(loadPrefs);
  const [toc, setToc] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const box = useRef(null), paras = useRef([]);
  const rd = useReading();

  const setPref = (k, v) => setPrefs(o => { const n = { ...o, [k]: v }; try { localStorage.setItem('os:rdprefs', JSON.stringify(n)); } catch { /* ignore */ } return n; });

  useEffect(() => {                       // load the book and its text; only books we host can be read here
    let dead = false;
    (async () => {
      const { book } = await getBook(id);
      const A = analyse(book.assets, { country, commercial: COMMERCIAL });
      if (!A.readAsset) throw new Error(A.regionBlocked ? 'This book is not openly available in your country.' : 'This book cannot be read here.');
      if (A.readAsset.access_type !== 'hosted') throw new Error('This book opens at its source, not in the reader.');
      const { chapters } = await getContent(book, A.readAsset);
      if (dead) return;
      const saved = getReading().books[id];
      if (!start?.has && saved) { setCh(Math.min(saved.ch, chapters.length - 1)); setP(saved.p); }
      setSt({ book, chapters, attribution: A.readAsset.attribution });
    })().catch(e => !dead && setSt({ error: e.message }));
    return () => { dead = true; };
  }, [id]); // eslint-disable-line

  const chapters = st.chapters || [], chapter = chapters[ch];
  const total = chapters.reduce((n, c) => n + c.paragraphs.length, 0);
  const before = chapters.slice(0, ch).reduce((n, c) => n + c.paragraphs.length, 0);
  const pct = total ? Math.min(100, ((before + p + 1) / total) * 100) : 0;

  useEffect(() => { if (st.book && chapter) saveProgress(st.book, ch, p, pct); }, [ch, p, st.book]); // eslint-disable-line
  useEffect(() => {                       // reading time (only while the page is visible) feeds your streak
    const t = setInterval(() => { if (document.visibilityState === 'visible') addSeconds(10); }, 10000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => { if (st.chapters) paras.current[p]?.scrollIntoView?.({ block: 'center' }); }, [st.chapters]); // eslint-disable-line
  useEffect(() => { if (speaking) paras.current[p]?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }); }, [p, speaking]); // eslint-disable-line

  const next = () => {
    if (p + 1 < chapter.paragraphs.length) setP(p + 1);
    else if (ch + 1 < chapters.length) { setCh(ch + 1); setP(0); }
    else setSpeaking(false);
  };
  useEffect(() => {                       // read aloud with the device's own voice
    if (!speaking || !SYN || !chapter) return undefined;
    let dead = false;
    const u = new window.SpeechSynthesisUtterance(chapter.paragraphs[p]);
    u.rate = prefs.rate; u.onend = () => { if (!dead) next(); }; u.onerror = () => {};
    SYN.cancel(); SYN.speak(u);
    return () => { dead = true; SYN.cancel(); };
  }, [speaking, ch, p, prefs.rate]); // eslint-disable-line
  useEffect(() => () => { SYN?.cancel(); }, []);
  useEffect(() => { const k = e => e.key === 'Escape' && onExit(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []); // eslint-disable-line

  const onScroll = () => {                // your place follows the paragraph at the top of the screen
    if (speaking) return;
    const i = paras.current.findIndex(el => el && el.getBoundingClientRect().bottom > 140);
    if (i >= 0 && i !== p) setP(i);
  };
  const goChapter = i => { setCh(i); setP(0); setToc(false); setSpeaking(false); box.current?.scrollTo?.({ top: 0 }); };
  const marked = (rd.marks[id] || []).some(m => m.ch === ch && m.p === p);
  const bookmark = () => notify(toggleMark(id, ch, p, chapter.paragraphs[p]) ? 'Bookmark added' : 'Bookmark removed');

  if (st.error) return <div className="reader rd-paper"><div className="rd-page"><p role="alert">{st.error}</p><button className="btn" onClick={onExit}>‹ Back</button></div></div>;
  if (!chapter) return <div className="reader rd-paper"><div className="rd-page"><p role="status">Opening the book…</p></div></div>;
  return (
    <div className={`reader rd-${prefs.theme}`} style={{ '--fs': prefs.size + 'px', '--lh': prefs.lh }} ref={box} onScroll={onScroll}>
      <progress className="rd-progress" value={Math.round(pct)} max="100" aria-label="Reading progress" />
      <div className="rd-bar" role="toolbar" aria-label="Reader controls">
        <button className="btn" onClick={onExit}>‹ Close</button>
        <button className="btn" aria-expanded={toc} onClick={() => setToc(x => !x)}>Contents</button>
        {SYN && <button className="btn p" aria-pressed={speaking} onClick={() => setSpeaking(x => !x)}>{speaking ? 'Pause' : 'Listen'}</button>}
        {SYN && <label className="rd-lab">Speed <select value={prefs.rate} onChange={e => setPref('rate', Number(e.target.value))}>{[0.8, 1, 1.25, 1.5, 2].map(r => <option key={r} value={r}>{r}×</option>)}</select></label>}
        <button className="btn" onClick={() => setPref('size', Math.max(14, prefs.size - 2))} aria-label="Smaller text">A−</button>
        <button className="btn" onClick={() => setPref('size', Math.min(32, prefs.size + 2))} aria-label="Larger text">A+</button>
        <label className="rd-lab">Theme <select value={prefs.theme} onChange={e => setPref('theme', e.target.value)}>{THEMES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <button className="btn" aria-pressed={marked} onClick={bookmark}>{marked ? 'Bookmarked' : 'Bookmark'}</button>
      </div>
      {toc && <nav className="rd-toc" aria-label="Chapters">{chapters.map((c, i) => <button key={i} className="chip" aria-current={i === ch ? 'true' : undefined} onClick={() => goChapter(i)}>{i + 1}. {c.title}</button>)}</nav>}
      <article className="rd-page">
        <div className="rd-meta">{st.book.title} · chapter {ch + 1} of {chapters.length} · {Math.round(pct)}% read</div>
        <h2>{chapter.title}</h2>
        {chapter.paragraphs.map((t, i) => (
          <p key={ch + '-' + i} ref={el => { paras.current[i] = el; }} tabIndex={0} className={i === p ? (speaking ? 'now' : 'here') : undefined}
            onClick={() => setP(i)} onKeyDown={e => e.key === 'Enter' && setP(i)}>{t}</p>))}
        <div className="rd-nav">
          <button className="btn" disabled={ch === 0} onClick={() => goChapter(ch - 1)}>‹ Previous chapter</button>
          <button className="btn p" disabled={ch === chapters.length - 1} onClick={() => goChapter(ch + 1)}>Next chapter ›</button>
        </div>
        <div className="rd-credit">{st.attribution}</div>
      </article>
    </div>
  );
}
