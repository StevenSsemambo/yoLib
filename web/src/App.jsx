import React, { useEffect, useState, useCallback, useRef, createContext, useContext } from 'react';
import { LIVE, supabase, COMMERCIAL } from './lib/supabase.js';
import { WINGS, SORTS, PALETTE, COUNTRIES, hashCode } from './lib/constants.js';
import { searchBooks, wingCounts, shelvesOf, getBook, getContent, recordRead, sendReport } from './lib/data.js';
import { analyse, openState } from './lib/access.js';
import { useDesk } from './lib/desk.js';
import { useReading } from './lib/reading.js';
import Reader from './Reader.jsx';
import Study from './Study.jsx';
import Logo from './Logo.jsx';
import Splash, { shouldSplash } from './Splash.jsx';
import { BRAND } from './lib/brand.js';
import { useStudy } from './lib/study.js';
import { useOffline, savePack, removePack, clearPacks, storageEstimate, fmtBytes } from './lib/offline.js';
import Palette from './Palette.jsx';

const Ctx = createContext(null);
const useApp = () => useContext(Ctx);

/* ---------- tiny hash router: #/path?x=1 ---------- */
const parse = () => { const h = location.hash.slice(1) || '/'; const [path, qs] = h.split('?'); return { path, q: new URLSearchParams(qs || '') }; };
function useRoute() {
  const [r, setR] = useState(parse);
  useEffect(() => { const f = () => setR(parse()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return r;
}
const qs = o => { const s = new URLSearchParams(Object.entries(o).filter(([, v]) => v != null && v !== '')).toString(); return s ? '?' + s : ''; };
const go = (path, o = {}) => { location.hash = path + qs(o); };
const withParam = (r, k, v) => go(r.path, { ...Object.fromEntries(r.q), [k]: v });

function useAsync(fn, deps) {
  const [s, set] = useState({ loading: true });
  useEffect(() => { let dead = false; set({ loading: true }); fn().then(d => !dead && set({ ...d, loading: false }), e => !dead && set({ error: e.message, loading: false })); return () => { dead = true; }; }, deps); // eslint-disable-line
  return s;
}
function useSearch(params) {
  const key = JSON.stringify(params);
  const [st, set] = useState({ rows: [], total: 0, loading: true });
  useEffect(() => {
    let dead = false; set(s => ({ ...s, loading: true, error: null }));
    searchBooks({ ...params, offset: 0 }).then(r => !dead && set({ rows: r.rows, total: r.total, stale: r.stale, loading: false }), e => !dead && set({ rows: [], total: 0, error: e.message, loading: false }));
    return () => { dead = true; };
  }, [key]); // eslint-disable-line
  const more = async () => { const r = await searchBooks({ ...params, offset: st.rows.length }); set(s => ({ ...s, rows: [...s.rows, ...r.rows], total: r.total })); };
  return { ...st, more };
}

/* ---------- pieces ---------- */
const guessCountry = () => { try { return new Intl.Locale(navigator.language).maximize().region || 'US'; } catch { return 'US'; } };
const cname = c => { try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(c); } catch { return c; } };

function Spine({ b, sort, onOpen }) {
  const h = hashCode(b.id), w = 30 + h % 17, ht = 172 + (h >> 3) % 46;
  const tip = sort === 'pop' ? `${b.read_count} reads` : sort === 'newest' || sort === 'oldest' ? (b.publication_year ? `Published ${b.publication_year}` : 'Year not recorded') : b.authors;
  return (
    <button className="spine" title={`${b.title} · ${tip}`} aria-label={`${b.title} by ${b.authors}${b.hosted ? ', opens in YoLib' : ''}`} onClick={() => onOpen(b.id)}
      style={{ background: PALETTE[h % PALETTE.length], width: w, height: ht, '--c': `var(--${openState(b.license_codes)})` }}>
      <span style={{ fontSize: w < 38 ? 12 : 14 }}>{b.title.replace(/[\u2018\u2019]/g, "'")}</span>{b.hosted && <s className="inapp" aria-hidden="true" />}<u aria-hidden="true" />
    </button>
  );
}
function Shelf({ label, code, books, sort, onOpen }) {
  return (
    <div className="shelfwrap">
      <span className="label">{code && <span className="mono">{code}</span>}{label}</span>
      <div className="shelf" role="list">{books.map(b => <div role="listitem" key={b.id} style={{ display: 'contents' }}><Spine b={b} sort={sort} onOpen={onOpen} /></div>)}</div>
      <div className="plank" />
    </div>
  );
}
const chunk = (l, n) => { const o = []; for (let i = 0; i < l.length; i += n) o.push(l.slice(i, i + n)); return o; };
const Legend = () => (
  <div className="legend"><span><i style={{ background: 'var(--ok)' }} />Fully open</span><span><i style={{ background: 'var(--warn)' }} />Open with limits</span><span><i style={{ background: 'var(--bad)' }} />Restricted or link-out</span><span><s className="inapp lg" aria-hidden="true" />Opens in YoLib</span></div>
);
function SortBar({ r, sort }) {
  const only = r.q.get('hosted') === '1';
  return (
    <div className="sortbar"><label>Sort by <select value={sort} onChange={e => withParam(r, 'sort', e.target.value)}>{SORTS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
      <button className="chip" aria-pressed={only} onClick={() => withParam(r, 'hosted', only ? '' : '1')}>Opens in YoLib</button></div>
  );
}
function Status({ s, empty }) {
  if (s.loading && !s.rows?.length) return <div className="empty" role="status">Loading the shelves…</div>;
  if (s.error) return <div className="notice" role="alert">Could not load books: {s.error}. Check your connection.</div>;
  if (!s.rows.length) return <div className="empty">{empty}</div>;
  return s.stale ? <div className="banner" role="status">Offline: showing the last results saved on this device.</div> : null;
}
const EMPTY_LIVE = 'No books here yet. If this is a new project, run an importer (see the README) and refresh.';

/* ---------- pages ---------- */
function Lobby({ open }) {
  const [text, setText] = useState('');
  const counts = useAsync(() => wingCounts(), []);
  const pop = useSearch({ sort: 'pop', limit: 12 });
  const ready = useSearch({ hosted: true, sort: 'title', limit: 12 });
  const { surprise } = useApp(); const rd = useReading(); const st = useStudy();
  return (
    <>
      <div className="eyebrow">Free books · every subject</div>
      <h1>The Reading Room</h1>
      <p className="lead">Walk the shelves, pull a book, and see exactly what its licence lets you do before you open it.</p>
      <label className="drawer"><span>Catalogue</span>
        <input type="search" value={text} placeholder="Title, author or subject" aria-label="Search the catalogue"
          onChange={e => { setText(e.target.value); if (e.target.value) location.replace('#/search' + qs({ q: e.target.value })); }} /></label>
      <div className="btns"><button className="btn" onClick={surprise}>Surprise me</button>{st.due > 0 && <button className="btn" onClick={() => go('/study')}>Study: {st.due} due</button>}<span className="note" style={{ alignSelf: 'center' }}>or press / to find anything</span></div>
      {rd.continuing.length > 0 && (<>
        <div className="sect"><h2>Continue reading</h2></div>
        <div className="cards">{rd.continuing.slice(0, 4).map(b => (
          <button key={b.id} className="icard" onClick={() => go('/read/' + b.id)}><b>{b.title}</b><small>{b.authors} · {b.pct}% read</small><progress value={b.pct} max="100" aria-label="Progress" /></button>))}</div>
      </>)}
      <div className="sect"><h2>Choose a wing</h2></div>
      <div className="wings">
        {WINGS.map(w => (
          <button key={w.slug} className="wing" onClick={() => go('/wing/' + w.slug)}>
            <div className="row1"><h3>{w.name}</h3><span className="plate">{w.code}</span></div>
            <p>{w.blurb}{counts.counts?.[w.slug] != null ? ` ${counts.counts[w.slug]} books.` : ''}</p>
            <div className="mini" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => { const h = hashCode(w.slug + i); return <b key={i} style={{ background: PALETTE[h % PALETTE.length], height: 22 + h % 24 }} />; })}</div>
          </button>
        ))}
      </div>
      {ready.rows.length > 0 && (<>
        <div className="sect"><h2>Read right here in YoLib</h2><span className="note">{ready.total} book{ready.total === 1 ? '' : 's'}</span></div>
        <Shelf label="Opens in the book reader" code="READ" books={ready.rows} sort="title" onOpen={open} />
      </>)}
      <div className="sect"><h2>Popular right now</h2></div>
      <Status s={pop} empty={LIVE ? EMPTY_LIVE : 'No books.'} />
      {pop.rows.length > 0 && <Shelf label="Most read" code="TOP" books={pop.rows} sort="pop" onOpen={open} />}
      <Legend />
    </>
  );
}
function WingPage({ wing, r, open }) {
  const sort = r.q.get('sort') || 'title', shelf = r.q.get('shelf') || '';
  const sh = useAsync(() => shelvesOf(wing.slug), [wing.slug]);
  const s = useSearch({ wing: wing.slug, shelf, sort, hosted: r.q.get('hosted') === '1', limit: 48 });
  return (
    <>
      <button className="back" onClick={() => go('/')}>‹ All wings</button>
      <div className="eyebrow">Wing {wing.code}</div><h1>{wing.name}</h1><p className="lead">{wing.blurb}</p>
      <div className="chips" role="group" aria-label="Shelves">
        <button className="chip" aria-pressed={!shelf} onClick={() => withParam(r, 'shelf', '')}>All shelves</button>
        {(sh.shelves || []).map(x => <button key={x.slug} className="chip" aria-pressed={shelf === x.slug} onClick={() => withParam(r, 'shelf', x.slug)}>{x.name}</button>)}
      </div>
      <SortBar r={r} sort={sort} />
      <Status s={s} empty={LIVE ? EMPTY_LIVE : 'No books on this shelf.'} />
      {chunk(s.rows, 12).map((c, i) => <Shelf key={i} label={`Shelf ${i + 1}`} code={wing.code} books={c} sort={sort} onOpen={open} />)}
      {s.rows.length < s.total && <div className="btns"><button className="btn" onClick={s.more}>Load more shelves ({s.total - s.rows.length} more books)</button></div>}
      <Legend />
    </>
  );
}
function SearchPage({ r, open }) {
  const q = r.q.get('q') || '', sort = r.q.get('sort') || 'title';
  const [text, setText] = useState(q);
  const [dq, setDq] = useState(q);
  useEffect(() => { const t = setTimeout(() => setDq(text), 250); return () => clearTimeout(t); }, [text]);
  const s = useSearch({ q: dq, sort, hosted: r.q.get('hosted') === '1', limit: 24 });
  const wingName = slug => WINGS.find(w => w.slug === slug)?.name || 'Unshelved';
  return (
    <>
      <button className="back" onClick={() => go('/')}>‹ All wings</button>
      <h1>Card catalogue</h1>
      <label className="drawer"><span>Catalogue</span>
        <input type="search" autoFocus value={text} aria-label="Search the catalogue"
          onChange={e => { setText(e.target.value); location.replace('#/search' + qs({ q: e.target.value, sort })); }} /></label>
      <div className="sect"><h2>{s.total} result{s.total === 1 ? '' : 's'}</h2></div>
      <SortBar r={r} sort={sort} />
      <Status s={s} empty="No cards match. Try a shorter word, or walk a wing." />
      <div className="cards">
        {s.rows.map(b => (
          <button key={b.id} className="icard" onClick={() => open(b.id)}>
            <span className="mono">{wingName(b.wing)}{b.shelf ? ` › ${b.shelf}` : ''}</span><b>{b.title}</b><small>{b.authors}{b.publication_year ? ` · ${b.publication_year}` : ''}</small>
          </button>))}
      </div>
      {s.rows.length < s.total && <div className="btns"><button className="btn" onClick={s.more}>Load more</button></div>}
    </>
  );
}
function DeskPage({ open }) {
  const { desk, session } = useApp();
  const list = Object.values(desk);
  const rd = useReading();
  const off = useOffline();
  const est = useAsync(() => storageEstimate().then(e => ({ est: e })), [off.total]);
  const marks = Object.entries(rd.marks).flatMap(([bid, l]) => l.map(m => ({ bid, ...m, title: rd.books[bid]?.title || desk[bid]?.title || 'Book' })));
  return (
    <>
      <button className="back" onClick={() => go('/')}>‹ All wings</button>
      <h1>Your reading desk</h1>
      <div className="desk"><div className="lcard"><div className="eyebrow">Reader card</div><div className="serif" style={{ fontSize: 20 }}>{session?.user?.email || 'Guest reader'}</div><div className="mono note">{list.length} on desk</div></div></div>
      <div className="stats">
        <div><b>{rd.streak}</b>day streak</div><div><b>{rd.week}</b>minutes this week</div><div><b>{Object.keys(rd.books).length}</b>books started</div>
      </div>
      <div className="sect"><h2>Offline reading packs</h2><span className="note">{off.packs.length} saved · {fmtBytes(off.total)}{est.est ? ` of ${fmtBytes(est.est.quota)} available` : ''}</span></div>
      {off.packs.length ? (<>
        <div className="cards">{off.packs.map(k => (
          <div key={k.id} className="icard"><b>{k.title}</b><small>{k.authors} · {fmtBytes(k.bytes)}</small>
            <div className="btns"><button className="btn p" onClick={() => go('/read/' + k.id)}>Read offline</button><button className="btn" onClick={() => removePack(k.id)} aria-label={`Remove offline copy of ${k.title}`}>Remove</button></div></div>))}</div>
        <div className="btns"><button className="btn" onClick={() => clearPacks()}>Remove all offline copies</button></div>
      </>) : <div className="empty">No offline packs yet. Open a book that allows downloads and choose Save offline.</div>}
      {marks.length > 0 && (<><div className="sect"><h2>Bookmarks</h2></div><div className="cards">{marks.map((m, i) => (
        <button key={i} className="icard" onClick={() => go('/read/' + m.bid, { ch: m.ch, p: m.p })}><b>{m.title}</b><small>{m.label}…</small></button>))}</div></>)}
      {list.length ? (
        <div className="cards">{list.map(b => <button key={b.id} className="icard" onClick={() => open(b.id)}><b>{b.title}</b><small>{b.authors}</small></button>)}</div>
      ) : <div className="empty">Your desk is empty. Pull a book from any shelf and choose Put on my desk.</div>}
      <p className="note">{session ? 'Synced to your account.' : 'Saved on this device. Sign in (Settings) to sync across devices.'}</p>
    </>
  );
}

/* ---------- book sheet ---------- */
function Sheet({ children, onClose, label }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus(); const k = e => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []); // eslint-disable-line
  return <div id="veil" onClick={e => e.target.id === 'veil' && onClose()}><div className="sheet" role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} ref={ref}>{children}</div></div>;
}
function BookSheet({ id, r }) {
  const { country, desk, toggle, notify, openSettings } = useApp();
  const st = useAsync(() => getBook(id), [id]);
  const [reporting, setReporting] = useState(false);
  const off = useOffline();
  const rel = useAsync(() => (st.book?.shelf_slug ? searchBooks({ shelf: st.book.shelf_slug, limit: 9 }) : Promise.resolve({ rows: [] })), [id, st.book?.shelf_slug]);
  const close = () => { const o = Object.fromEntries(r.q); delete o.book; go(r.path, o); };
  const b = st.book;
  if (!b) return <Sheet onClose={close} label="Book details">{st.loading ? <p role="status">Opening the book…</p> : <p role="alert">Could not open this book. {st.error}</p>}<div className="btns"><button className="btn" onClick={close}>Close</button></div></Sheet>;
  const A = analyse(b.assets, { country, commercial: COMMERCIAL });
  const onDesk = !!desk[b.id];
  const read = () => {
    if (!A.readAsset) return;
    if (A.readAsset.access_type === 'hosted') { go('/read/' + b.id); return; }
    window.open(A.readAsset.external_url, '_blank', 'noopener,noreferrer'); recordRead(b.id);
  };
  const share = async () => {
    const url = location.href;
    try { if (navigator.share) await navigator.share({ title: b.title, url }); else { await navigator.clipboard.writeText(url); notify('Link copied'); } } catch { /* cancelled */ }
  };
  const report = async e => {
    e.preventDefault(); const f = new FormData(e.target);
    try { await sendReport(b.id, f.get('reason'), f.get('details')); notify('Report received. Thank you.'); setReporting(false); } catch (err) { notify('Could not send: ' + err.message); }
  };
  const h = hashCode(b.id), asset = b.assets?.[0];
  return (
    <Sheet onClose={close} label={`${b.title}, book details`}>
      <div className="bk">
        <div className="cover" style={{ background: PALETTE[h % PALETTE.length] }}><b>{b.title}</b><small>{b.authors}</small></div>
        <div><h2>{b.title}</h2><div className="note">{b.authors}</div>
          {b.description && <p style={{ margin: '8px 0 0' }}>{b.description}</p>}
          <p className="note" style={{ margin: '6px 0 0' }}>{b.publication_year ? `Published ${b.publication_year}` : 'Year not recorded'} · {b.read_count} reads</p></div>
      </div>
      {A.regionBlocked && <div className="notice" role="status">This book is only openly available in: {A.countries.map(cname).join(', ')}. Your country is set to {cname(country)}. <button className="btn" onClick={openSettings}>Change country</button></div>}
      <div className="stamps">{A.stamps.map(s => <div key={s.k} className="stamp" style={{ '--c': `var(--${s.state})` }}><b>{s.label}</b>{s.text}</div>)}</div>
      <div className="btns">
        <button className="btn p" disabled={!A.readAsset} onClick={read}>{A.readAsset?.access_type === 'hosted' ? 'Read here' : A.readAsset?.license_code === 'LINK' ? 'Open original source' : A.readAsset ? 'Read at source ↗' : 'Read'}</button>
        <button className="btn" onClick={() => notify(toggle(b) ? 'On your desk' : 'Returned to shelf')}>{onDesk ? 'Return to shelf' : 'Put on my desk'}</button>
        {A.readAsset?.access_type === 'hosted' && (off.ids.has(b.id)
          ? <button className="btn" onClick={async () => { await removePack(b.id); notify('Offline copy removed'); }}>Remove offline copy</button>
          : <button className="btn" disabled={!A.can.download} onClick={async () => { try { const { chapters } = await getContent(b, A.readAsset); const k = await savePack(b, chapters, A.readAsset.attribution); notify(`Saved for offline reading (${fmtBytes(k.bytes)})`); } catch (e) { notify(e.message); } }}>Save offline</button>)}
        <button className="btn" onClick={share}>Share</button>
      </div>
      {A.readAsset && A.readAsset.access_type !== 'hosted' && <p className="note" style={{ margin: '0 0 8px' }}>Not hosted in {BRAND.name} yet, so this opens on {(() => { try { return new URL(A.readAsset.external_url).hostname.replace(/^www\./, ''); } catch { return 'its original website'; } })()}.</p>}
      {(rel.rows || []).filter(x => x.id !== b.id).length > 0 && (
        <div><div className="note">More from this shelf</div>
          <div className="chips">{rel.rows.filter(x => x.id !== b.id).slice(0, 5).map(x => <button key={x.id} className="chip" onClick={() => withParam(r, 'book', x.id)}>{x.title}</button>)}</div></div>)}
      <div className="credit">
        {asset?.attribution || `“${b.title}” by ${b.authors}.`}
        {b.assets?.some(a => a.uploader_declared) && <div>Licence declared by the uploader, not independently verified.</div>}
        <div className="btns" style={{ marginBottom: 0 }}>
          <button className="btn" onClick={() => setReporting(x => !x)} aria-expanded={reporting}>Report this book</button>
          <button className="btn" onClick={close}>Close</button>
        </div>
        {reporting && (
          <form className="stack" onSubmit={report}>
            <label>Reason <select name="reason" defaultValue="copyright"><option value="copyright">Copyright problem</option><option value="wrong_license">Wrong licence</option><option value="inappropriate">Inappropriate</option><option value="broken">Broken link</option><option value="other">Other</option></select></label>
            <textarea name="details" className="field" rows="3" placeholder="Details (optional)" aria-label="Details" />
            <button className="btn p" type="submit">Send report</button>
          </form>)}
      </div>
    </Sheet>
  );
}

/* ---------- settings ---------- */
function Settings({ onClose }) {
  const { country, setCountry, theme, setTheme, session, install, canInstall } = useApp();
  const [email, setEmail] = useState(''); const [msg, setMsg] = useState('');
  const sendLink = async e => {
    e.preventDefault();
    const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } });
    setMsg(error ? error.message : 'Check your email for the sign-in link.');
  };
  return (
    <Sheet onClose={onClose} label="Settings">
      <h2>Settings</h2>
      <p className="note">{LIVE ? 'Connected to your catalogue.' : 'Demo mode: sample books. Add Supabase keys in .env to go live.'}</p>
      <label>Your country <select value={country} onChange={e => setCountry(e.target.value)}>{[...new Set([country, ...COUNTRIES])].map(c => <option key={c} value={c}>{cname(c)}</option>)}</select></label>
      <p className="note">Some books are public domain only in certain countries, so access depends on where you are.</p>
      <label>Theme <select value={theme} onChange={e => setTheme(e.target.value)}><option value="">Match my device</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
      <div className="btns">{canInstall ? <button className="btn p" onClick={install}>Install {BRAND.name}</button> : <span className="note">To install: use your browser menu, Add to Home screen.</span>}</div>
      {LIVE && (session
        ? <div><p>Signed in as {session.user.email}</p><button className="btn" onClick={() => supabase.auth.signOut()}>Sign out</button></div>
        : <form className="stack" onSubmit={sendLink}><label>Sign in to sync your desk <input className="field" type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" /></label><button className="btn" type="submit">Email me a sign-in link</button>{msg && <p className="note" role="status">{msg}</p>}</form>)}
      <p className="note">{BRAND.name} {BRAND.version} · from {BRAND.company}</p>
      <div className="btns"><button className="btn" onClick={onClose}>Close</button></div>
    </Sheet>
  );
}

/* ---------- app ---------- */
export default function App() {
  const r = useRoute();
  const [country, setCountryS] = useState(() => localStorage.getItem('os:country') || guessCountry());
  const [theme, setThemeS] = useState(() => localStorage.getItem('os:theme') || '');
  const [session, setSession] = useState(null);
  const [online, setOnline] = useState(navigator.onLine);
  const [toast, setToast] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [showPalette, setShowPalette] = useState(false);
  const reading = useReading();
  const study = useStudy();
  const [splash, setSplash] = useState(shouldSplash);
  const [prompt, setPrompt] = useState(null);
  const { desk, toggle } = useDesk(session);
  const setCountry = c => { setCountryS(c); try { localStorage.setItem('os:country', c); } catch { /* ignore */ } };
  const setTheme = t => { setThemeS(t); try { localStorage.setItem('os:theme', t); } catch { /* ignore */ } };
  useEffect(() => { if (theme) document.documentElement.dataset.theme = theme; else delete document.documentElement.dataset.theme; }, [theme]);
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false), bip = e => { e.preventDefault(); setPrompt(e); };
    addEventListener('online', on); addEventListener('offline', off); addEventListener('beforeinstallprompt', bip);
    return () => { removeEventListener('online', on); removeEventListener('offline', off); removeEventListener('beforeinstallprompt', bip); };
  }, []);
  useEffect(() => {
    if (!LIVE) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  const notify = useCallback(m => { setToast(m); setTimeout(() => setToast(''), 2200); }, []);
  useEffect(() => {                       // "/" or Ctrl/Cmd+K opens quick find
    const k = e => {
      const tag = (e.target.tagName || '').toLowerCase(), typing = ['input', 'textarea', 'select'].includes(tag) || e.target.isContentEditable;
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey)) { e.preventDefault(); setShowPalette(true); }
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, []);
  const surprise = useCallback(async () => {
    try {
      const t = (await searchBooks({ limit: 1 })).total; if (!t) return notify('No books yet.');
      const rr = await searchBooks({ limit: 1, offset: Math.floor(Math.random() * t) });
      if (rr.rows[0]) withParam(parse(), 'book', rr.rows[0].id);
    } catch { notify('Could not pick a book.'); }
  }, [notify]);
  const install = async () => { if (!prompt) return; prompt.prompt(); await prompt.userChoice; setPrompt(null); };
  const open = id => withParam(r, 'book', id);
  const wing = r.path.startsWith('/wing/') ? WINGS.find(w => w.slug === r.path.slice(6)) : null;
  const page = r.path === '/study' ? <Study onBack={() => go('/')} onJump={(bid, c, pp) => go('/read/' + bid, { ch: c, p: pp })} /> : r.path === '/desk' ? <DeskPage open={open} /> : r.path === '/search' ? <SearchPage r={r} open={open} /> : wing ? <WingPage wing={wing} r={r} open={open} /> : <Lobby open={open} />;
  const readId = r.path.startsWith('/read/') ? r.path.slice(6) : null;
  const ctx = { surprise, country, setCountry, theme, setTheme, session, desk, toggle, notify, install, canInstall: !!prompt, openSettings: () => setShowSettings(true) };
  const exitReader = () => { if (history.length > 1) history.back(); else go('/'); };
  if (readId) return <Ctx.Provider value={ctx}><Reader id={readId} key={readId} start={{ has: r.q.has('ch'), ch: Number(r.q.get('ch')) || 0, p: Number(r.q.get('p')) || 0 }} country={country} notify={notify} onExit={exitReader} />{toast && <div className="toast" role="status">{toast}</div>}</Ctx.Provider>;
  const actions = [
    { id: 'surprise', label: 'Surprise me', run: () => { setShowPalette(false); surprise(); } },
    { id: 'study', label: 'Study: flashcards and notes', run: () => { setShowPalette(false); go('/study'); } },
    { id: 'desk', label: 'Go to my desk', run: () => { setShowPalette(false); go('/desk'); } },
    { id: 'theme', label: 'Switch light or dark theme', run: () => { setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'); setShowPalette(false); } },
    { id: 'settings', label: 'Settings and country', run: () => { setShowPalette(false); setShowSettings(true); } },
  ];
  return (
    <Ctx.Provider value={ctx}>
      {splash && <Splash onDone={() => setSplash(false)} />}
      <header className="top">
        <button className="brand" onClick={() => go('/')} aria-label={`${BRAND.name} home`}><Logo size={30} title="" />{BRAND.name}</button>
        <span className="sp" />
        <button className="tb" onClick={() => setShowPalette(true)} aria-label="Open quick find">Quick find<kbd>/</kbd></button>
        <button className="tb" aria-current={r.path !== '/desk' && r.path !== '/study' ? 'page' : undefined} onClick={() => go('/')}>Stacks</button>
        <button className="tb" aria-current={r.path === '/study' ? 'page' : undefined} onClick={() => go('/study')}>Study{study.due > 0 && <span className="badge" aria-label={`${study.due} cards due`}>{study.due}</span>}</button>
        <button className="tb" aria-current={r.path === '/desk' ? 'page' : undefined} onClick={() => go('/desk')}>My desk</button>
        <button className="tb" onClick={() => setShowSettings(true)} aria-label="Settings">Settings</button>
      </header>
      {!online && <div className="banner" role="status">You are offline. Saved shelves and your desk still work.</div>}
      {!LIVE && <div className="banner">Demo mode with sample books. Connect Supabase to load the real catalogue.</div>}
      <main>{page}</main>
      {r.q.get('book') && <BookSheet id={r.q.get('book')} r={r} key={r.q.get('book')} />}
      {showSettings && <Settings onClose={() => setShowSettings(false)} />}
      {showPalette && <Palette onClose={() => setShowPalette(false)} recent={reading.continuing} actions={actions} onBook={id => { setShowPalette(false); withParam(parse(), 'book', id); }} onWing={slug => { setShowPalette(false); go('/wing/' + slug); }} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </Ctx.Provider>
  );
}
