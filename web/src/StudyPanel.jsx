import React from 'react';
import { toggleHighlight, addNote, addCard } from './lib/study.js';

// Highlight / note / flashcard tools for one paragraph. Used inline in scroll view and as a dock in book view.
export default function StudyPanel({ id, book, ch, p, text, hl, notes, showNotes, edit, setEdit, notify }) {
  return (
    <>
      {showNotes && notes.map(n => <aside key={n.id} className="rd-note">✎ {n.text}</aside>)}
      <div className="rd-actions" role="group" aria-label="Study tools for this paragraph">
        <button className="btn" onMouseDown={e => e.preventDefault()} onClick={() => notify(toggleHighlight(id, ch, p) ? 'Highlighted' : 'Highlight removed')}>{hl ? 'Remove highlight' : 'Highlight'}</button>
        <button className="btn" onMouseDown={e => e.preventDefault()} onClick={() => setEdit({ type: 'note' })}>Add note</button>
        <button className="btn" onMouseDown={e => e.preventDefault()} onClick={() => {
          const sel = (window.getSelection?.().toString() || '').trim();
          setEdit(sel && sel.length < text.length && text.includes(sel) ? { type: 'card', front: text.replace(sel, '_____'), back: sel } : { type: 'card', front: 'What is the main idea of this passage?', back: text });
        }}>Flashcard</button>
      </div>
      {edit?.type === 'note' && (
        <form className="rd-form" onSubmit={e => { e.preventDefault(); addNote(book, ch, p, text, new FormData(e.target).get('note')); setEdit(null); notify('Note saved'); }}>
          <label>Note<textarea name="note" rows="3" autoFocus required /></label><button className="btn p" type="submit">Save note</button><button className="btn" type="button" onClick={() => setEdit(null)}>Cancel</button>
        </form>)}
      {edit?.type === 'card' && (
        <form className="rd-form" onSubmit={e => { e.preventDefault(); const f = new FormData(e.target); addCard(book, ch, p, f.get('front'), f.get('back')); setEdit(null); notify('Flashcard saved'); }}>
          <label>Front<textarea name="front" rows="2" defaultValue={edit.front} required /></label>
          <label>Back<textarea name="back" rows="3" defaultValue={edit.back} required /></label>
          <button className="btn p" type="submit">Save card</button><button className="btn" type="button" onClick={() => setEdit(null)}>Cancel</button>
        </form>)}
    </>
  );
}
