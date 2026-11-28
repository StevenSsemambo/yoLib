import React, { useEffect, useRef, useState } from 'react';
import { searchBooks } from './lib/data.js';
import { WINGS } from './lib/constants.js';

const REC = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;

export default function Palette({ onClose, onBook, onWing, actions, recent }) {
  const [q, setQ] = useState(''), [rows, setRows] = useState([]), [i, setI] = useState(0), [listening, setListening] = useState(false);
  const inp = useRef(null);
  useEffect(() => { inp.current?.focus(); }, []);
  useEffect(() => {
    const n = q.trim(); if (!n) { setRows([]); return undefined; }
    let dead = false; const t = setTimeout(() => searchBooks({ q: n, limit: 6 }).then(r => !dead && setRows(r.rows), () => !dead && setRows([])), 120);
    return () => { dead = true; clearTimeout(t); };
  }, [q]);
  const n = q.trim().toLowerCase();
  const items = [
    ...(!n ? recent.slice(0, 3).map(b => ({ key: 'r' + b.id, group: 'Continue reading', label: b.title, run: () => onBook(b.id) })) : []),
    ...rows.map(b => ({ key: 'b' + b.id, group: 'Books', label: b.title, hint: b.authors, run: () => onBook(b.id) })),
    ...WINGS.filter(w => !n || w.name.toLowerCase().includes(n)).map(w => ({ key: 'w' + w.slug, group: 'Wings', label: w.name, hint: w.code, run: () => onWing(w.slug) })),
    ...actions.filter(a => !n || a.label.toLowerCase().includes(n)).map(a => ({ key: 'a' + a.id, group: 'Actions', label: a.label, run: a.run })),
  ];
  const sel = Math.min(i, Math.max(0, items.length - 1));
  const onKey = e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setI(Math.min(sel + 1, items.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setI(Math.max(sel - 1, 0)); }
    else if (e.key === 'Enter' && items[sel]) { e.preventDefault(); items[sel].run(); }
    else if (e.key === 'Escape') onClose();
  };
  const listen = () => {
    if (!REC) return; const r = new REC(); r.lang = navigator.language || 'en-US'; r.interimResults = false;
    r.onresult = e => { setQ(e.results[0][0].transcript); setI(0); }; r.onend = () => setListening(false); r.onerror = () => setListening(false);
    setListening(true); r.start();
  };
  let last = '';
  return (
    <div id="veil" onClick={e => e.target.id === 'veil' && onClose()}>
      <div className="sheet pal" role="dialog" aria-modal="true" aria-label="Quick find">
        <div className="pal-row">
          <input ref={inp} role="combobox" aria-expanded="true" aria-controls="pal-list" aria-activedescendant={items[sel] ? 'pal-' + items[sel].key : undefined}
            aria-label="Quick find" className="field" placeholder="Find a book, wing or action" value={q} onChange={e => { setQ(e.target.value); setI(0); }} onKeyDown={onKey} />
          {REC && <button className="btn" onClick={listen} aria-label="Search by voice" aria-pressed={listening}>{listening ? 'Listening…' : 'Voice'}</button>}
        </div>
        <ul id="pal-list" role="listbox" className="pal-list">
          {items.map((it, idx) => {
            const head = it.group !== last ? (last = it.group, <li role="presentation" className="pal-group" key={'g' + it.group}>{it.group}</li>) : null;
            return (<React.Fragment key={it.key}>{head}
              <li id={'pal-' + it.key} role="option" aria-selected={idx === sel} className={idx === sel ? 'sel' : ''} onMouseEnter={() => setI(idx)} onClick={it.run}>
                <span>{it.label}</span>{it.hint && <small>{it.hint}</small>}</li></React.Fragment>);
          })}
          {!items.length && <li role="presentation" className="pal-group">Nothing found</li>}
        </ul>
        <div className="note">↑↓ to move · Enter to open · Esc to close</div>
      </div>
    </div>
  );
}
