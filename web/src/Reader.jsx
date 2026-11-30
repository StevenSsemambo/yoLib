import React, { useEffect, useRef, useState } from 'react';
import { getBook, getContent } from './lib/data.js';
import { analyse } from './lib/access.js';
import { COMMERCIAL } from './lib/supabase.js';
import { getReading, saveProgress, addSeconds, toggleMark, useReading } from './lib/reading.js';
import { getPack } from './lib/offline.js';
import { useStudy } from './lib/study.js';
import BookView, { FONTS } from './BookView.jsx';
import StudyPanel from './StudyPanel.jsx';

const SYN = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance !== 'undefined' ? window.speechSynthesis : null;
const THEMES = [['paper', 'Paper'], ['sepia', 'Sepia'], ['night', 'Night']];
const DEFAULTS = { theme: 'paper', size: 19, lh: 1.65, rate: 1, view: 'book', font: 'serif', sound: false, anim: true };
const loadPrefs = () => { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('os:rdprefs') || '{}') }; } catch { return { ...DEFAULTS }; } };

export default function Reader({ id, start, country, notify, onExit }) {
  const [st, setSt] = useState({ loading: true });
  const [ch, setCh] = useState(start?.has ? start.ch : 0);
  const [p, setP] = useState(start?.has ? start.p : 0);
  const [prefs, setPrefs] = useState(loadPrefs);
  const [toc, setToc] = useState(false), [setOpen, setSetOpen] = useState(false), [speaking, setSpeaking] = useState(false);
  const [picked, setPicked] = useState(false), [resumed, setResumed] = useState(!!start?.has);
  const [edit, setEdit] = useState(null);
  const box = useRef(null), paras = useRef([]);
  const rd = useReading(), study = useStudy();
  const setPref = (k, v) => setPrefs(o => { const n = { ...o, [k]: v }; try { localStorage.setItem('os:rdprefs', JSON.stringify(n)); } catch { /* ignore */ } return n; });
  const book = prefs.view === 'book';

  useEffect(() => {                       // load the book and its text; only books we host can be read here
    let dead = false;
    (async () => {
      const pack = await getPack(id);                       // a saved offline copy wins: it works with no connection
      let b;
      if (pack) b = pack.book;
      else { try { ({ book: b } = await getBook(id)); } catch (e) { throw new Error(navigator.onLine === false ? 'You are offline and this book is not saved for offline reading.' : e.message); } }
      const A = analyse(b.assets, { country, commercial: COMMERCIAL });
      if (!A.readAsset) throw new Error(A.regionBlocked ? 'This book is not openly available in your country.' : 'This book cannot be read here.');
      if (A.readAsset.access_type !== 'hosted') throw new Error('This book opens at its source, not in the reader.');
      const { chapters } = pack ? { chapters: pack.chapters } : await getContent(b, A.readAsset);
      if (dead) return;
      const saved = getReading().books[id];
      if (!start?.has && saved) { setCh(Math.min(saved.ch, chapters.length - 1)); setP(saved.p); setResumed(true); }
      setSt({ book: b, chapters, attribution: A.readAsset.attribution });
    })().catch(e => !dead && setSt({ error: e.message }));
    return () => { dead = true; };
  }, [id]); // eslint-disable-line

  const chapters = st.chapters || [], chapter = chapters[ch];
  const total = chapters.reduce((n, c) => n + c.paragraphs.length, 0);
  const before = chapters.slice(0, ch).reduce((n, c) => n + c.paragraphs.length, 0);
  const pct = total ? Math.min(100, ((before + p + 1) / total) * 100) : 0;
  useEffect(() => { if (st.book && chapter) saveProgress(st.book, ch, p, pct); }, [ch, p, st.book]); // eslint-disable-line
  useEffect(() => { const t = setInterval(() => { if (document.visibilityState === 'visible') addSeconds(10); }, 10000); return () => clearInterval(t); }, []);
  useEffect(() => { setEdit(null); }, [ch, p]);
  useEffect(() => { if (st.chapters && !book) paras.current[p]?.scrollIntoView?.({ block: 'center' }); }, [st.chapters, book]); // eslint-disable-line
  useEffect(() => { if (speaking && !book) paras.current[p]?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }); }, [p, speaking]); // eslint-disable-line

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
  useEffect(() => { const k = e => e.key === 'Escape' && !e.defaultPrevented && onExit(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []); // eslint-disable-line

  const onScroll = () => {                // scroll view: your place follows the paragraph at the top of the screen
    if (speaking || book) return;
    const i = paras.current.findIndex(el => el && el.getBoundingClientRect().bottom > 140);
    if (i >= 0 && i !== p) setP(i);
  };
  const goChapter = i => { setCh(i); setP(0); setToc(false); setSpeaking(false); setPicked(false); box.current?.scrollTo?.({ top: 0 }); };
  const marks = rd.marks[id] || [];
  const marked = marks.some(m => m.ch === ch && m.p === p);
  const mark = (c, pp, label) => notify(toggleMark(id, c, pp, label ?? chapters[c].paragraphs[pp]) ? 'Bookmark added' : 'Bookmark removed');
  const hlSet = new Set((study.hl[id] || []).map(h => `${h.ch}:${h.p}`));
  const noteSet = new Set(study.notes.filter(n => n.bookId === id).map(n => `${n.ch}:${n.p}`));

  if (st.error) return <div className="reader rd-paper"><div className="rd-page"><p role="alert">{st.error}</p><button className="btn" onClick={onExit}>‹ Back</button></div></div>;
  if (!chapter) return <div className="reader rd-paper"><div className="rd-page"><p role="status">Opening the book…</p></div></div>;
  const panel = (pp, text) => <StudyPanel id={id} book={st.book} ch={ch} p={pp} text={text} hl={hlSet.has(`${ch}:${pp}`)} notes={study.notes.filter(n => n.bookId === id && n.ch === ch && n.p === pp)} showNotes={book} edit={edit} setEdit={setEdit} notify={notify} />;
  return (
    <div className={`reader rd-${prefs.theme} view-${prefs.view}`} style={{ '--fs': prefs.size + 'px', '--lh': prefs.lh }} ref={box} onScroll={onScroll}>
      <progress className="rd-progress" value={Math.round(pct)} max="100" aria-label="Reading progress" />
      <div className="rd-bar" role="toolbar" aria-label="Reader controls">
        <button className="btn" onClick={onExit}>‹ Close</button>
        <button className="btn" aria-expanded={toc} onClick={() => { setToc(x => !x); setSetOpen(false); }}>Contents</button>
        {SYN && <button className="btn p" aria-pressed={speaking} onClick={() => setSpeaking(x => !x)}>{speaking ? 'Pause' : 'Listen'}</button>}
        <button className="btn" aria-expanded={setOpen} onClick={() => { setSetOpen(x => !x); setToc(false); }}>Aa</button>
        {!book && <button className="btn" aria-pressed={marked} onClick={() => mark(ch, p)}>{marked ? 'Bookmarked' : 'Bookmark'}</button>}
      </div>
      {toc && <nav className="rd-toc" aria-label="Chapters">{chapters.map((c, i) => <button key={i} className="chip" aria-current={i === ch ? 'true' : undefined} onClick={() => goChapter(i)}>{i + 1}. {c.title}</button>)}</nav>}
      {setOpen && (
        <div className="rd-set" role="group" aria-label="Reading settings">
          <label>View <select value={prefs.view} onChange={e => setPref('view', e.target.value)}><option value="book">Book (turn pages)</option><option value="scroll">Scroll</option></select></label>
          <label>Theme <select value={prefs.theme} onChange={e => setPref('theme', e.target.value)}>{THEMES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
          <label>Font <select value={prefs.font} onChange={e => setPref('font', e.target.value)}>{Object.entries(FONTS).map(([k, f]) => <option key={k} value={k}>{f.label}</option>)}</select></label>
          <span className="rd-pair"><button className="btn" onClick={() => setPref('size', Math.max(14, prefs.size - 1))} aria-label="Smaller text">A−</button><button className="btn" onClick={() => setPref('size', Math.min(30, prefs.size + 1))} aria-label="Larger text">A+</button></span>
          {SYN && <label>Voice speed <select value={prefs.rate} onChange={e => setPref('rate', Number(e.target.value))}>{[0.8, 1, 1.25, 1.5, 2].map(r => <option key={r} value={r}>{r}×</option>)}</select></label>}
          <label className="rd-check"><input type="checkbox" checked={!!prefs.sound} onChange={e => setPref('sound', e.target.checked)} /> Page-turn sound</label>
          <label className="rd-check"><input type="checkbox" checked={prefs.anim !== false} onChange={e => setPref('anim', e.target.checked)} /> Page-turn animation</label>
        </div>)}
      {book ? (
        <>
          <BookView book={st.book} chapters={chapters} attribution={st.attribution} prefs={prefs} ch={ch} p={p} picked={picked} speaking={speaking} resumed={resumed}
            marks={marks} hl={hlSet} notes={noteSet} onToggleMark={mark}
            onPosition={(c, pp) => { setCh(c); setP(pp); setPicked(false); }} onSelect={(c, pp) => { setCh(c); setP(pp); setPicked(true); }} />
          {picked && !speaking && <div className="rd-dock">{panel(p, chapter.paragraphs[p])}</div>}
        </>
      ) : (
        <article className="rd-page">
          <div className="rd-meta">{st.book.title} · chapter {ch + 1} of {chapters.length} · {Math.round(pct)}% read</div>
          <h2>{chapter.title}</h2>
          {chapter.paragraphs.map((t, i) => {
            const hl = hlSet.has(`${ch}:${i}`);
            return (
              <React.Fragment key={ch + '-' + i}>
                <p ref={el => { paras.current[i] = el; }} tabIndex={0} className={[i === p ? (speaking ? 'now' : 'here') : '', hl ? 'hl' : ''].join(' ').trim() || undefined}
                  onClick={() => setP(i)} onKeyDown={e => e.key === 'Enter' && setP(i)}>{t}</p>
                {study.notes.filter(n => n.bookId === id && n.ch === ch && n.p === i).map(n => <aside key={n.id} className="rd-note">✎ {n.text}</aside>)}
                {i === p && !speaking && panel(i, t)}
              </React.Fragment>);
          })}
          <div className="rd-nav">
            <button className="btn" disabled={ch === 0} onClick={() => goChapter(ch - 1)}>‹ Previous chapter</button>
            <button className="btn p" disabled={ch === chapters.length - 1} onClick={() => goChapter(ch + 1)}>Next chapter ›</button>
          </div>
          <div className="rd-credit">{st.attribution}</div>
        </article>
      )}
    </div>
  );
}
