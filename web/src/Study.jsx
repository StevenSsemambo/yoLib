import React, { useEffect, useState } from 'react';
import { useStudy, gradeCard, removeNote, removeCard, dueCards, exportMarkdown, getStudy } from './lib/study.js';

export default function Study({ onBack, onJump }) {
  const study = useStudy();
  const [queue, setQueue] = useState(null), [show, setShow] = useState(false), [done, setDone] = useState(0);
  const start = () => { setQueue(dueCards(getStudy().cards).map(c => c.id)); setShow(false); setDone(0); };
  const card = queue && study.cards.find(c => c.id === queue[0]);
  const grade = g => {
    if (!card) return;
    gradeCard(card.id, g);
    setQueue(q => (g === 'again' ? [...q.slice(1), q[0]] : q.slice(1))); setShow(false); setDone(n => n + (g === 'again' ? 0 : 1));
  };
  useEffect(() => {
    if (!card) return undefined;
    const k = e => {
      if (!show && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); setShow(true); }
      else if (show && ['1', '2', '3'].includes(e.key)) grade(['again', 'good', 'easy'][Number(e.key) - 1]);
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }); // eslint-disable-line
  const download = () => {
    const url = URL.createObjectURL(new Blob([exportMarkdown(getStudy())], { type: 'text/markdown' }));
    const a = document.createElement('a'); a.href = url; a.download = 'my-study-notes.md'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const hlCount = Object.values(study.hl).reduce((n, l) => n + l.length, 0);

  if (queue) return (
    <>
      <button className="back" onClick={() => setQueue(null)}>‹ Study</button>
      <h1>Review</h1>
      {card ? (
        <div className="flash" aria-live="polite">
          <div className="note">{card.title} · {queue.length} left</div>
          <div className="fc-front">{card.front}</div>
          {show ? (<>
            <div className="fc-back">{card.back}</div>
            <div className="btns"><button className="btn" onClick={() => grade('again')}>Again <kbd>1</kbd></button><button className="btn p" onClick={() => grade('good')}>Good <kbd>2</kbd></button><button className="btn" onClick={() => grade('easy')}>Easy <kbd>3</kbd></button></div>
          </>) : <div className="btns"><button className="btn p" onClick={() => setShow(true)}>Show answer <kbd>Space</kbd></button></div>}
        </div>
      ) : <div className="empty" role="status"><b className="serif" style={{ fontSize: 22 }}>All caught up.</b><br />You reviewed {done} card{done === 1 ? '' : 's'}. Come back tomorrow.</div>}
    </>
  );
  return (
    <>
      <button className="back" onClick={onBack}>‹ All wings</button>
      <h1>Study</h1>
      <p className="lead">Highlights, notes and flashcards from your reading. Open a book in the reader, tap a paragraph, and choose what to keep.</p>
      <div className="stats">
        <div><b>{study.due}</b>cards due today</div><div><b>{study.cards.length}</b>flashcards</div><div><b>{study.notes.length}</b>notes</div><div><b>{hlCount}</b>highlights</div>
      </div>
      <div className="btns"><button className="btn p" disabled={!study.due} onClick={start}>{study.due ? `Start review (${study.due} due)` : 'Nothing due'}</button>
        <button className="btn" disabled={!study.notes.length && !study.cards.length && !hlCount} onClick={download}>Export notes</button></div>
      <div className="sect"><h2>Notes</h2></div>
      {study.notes.length ? <div className="cards">{study.notes.map(n => (
        <div key={n.id} className="icard"><span className="mono">{n.title} · ch. {n.ch + 1}</span><small>“{n.quote}…”</small><b style={{ fontSize: 15 }}>{n.text}</b>
          <div className="btns"><button className="btn" onClick={() => onJump(n.bookId, n.ch, n.p)}>Open in book</button><button className="btn" onClick={() => removeNote(n.id)} aria-label={`Delete note: ${n.text}`}>Delete</button></div></div>))}</div>
        : <div className="empty">No notes yet.</div>}
      <div className="sect"><h2>Flashcards</h2></div>
      {study.cards.length ? <div className="cards">{study.cards.map(c => (
        <div key={c.id} className="icard"><span className="mono">{c.title} · box {c.box + 1} · due {c.due}</span><b>{c.front}</b><small>{c.back}</small>
          <div className="btns"><button className="btn" onClick={() => removeCard(c.id)} aria-label={`Delete card: ${c.front}`}>Delete</button></div></div>))}</div>
        : <div className="empty">No flashcards yet.</div>}
    </>
  );
}
