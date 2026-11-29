import React, { useEffect, useState } from 'react';
import Logo from './Logo.jsx';
import { BRAND } from './lib/brand.js';

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// Plays once per session, only when the app is opened at its front door (not for shared deep links).
export const shouldSplash = () => {
  try { return !sessionStorage.getItem('os:splash') && (location.hash === '' || location.hash === '#/' || location.hash === '#'); } catch { return false; }
};

export default function Splash({ onDone }) {
  const [leaving, setLeaving] = useState(false);
  const finish = () => { try { sessionStorage.setItem('os:splash', '1'); } catch { /* ignore */ } setLeaving(true); setTimeout(onDone, reduced() ? 0 : 350); };
  useEffect(() => { const t = setTimeout(finish, reduced() ? 900 : 2300); return () => clearTimeout(t); }, []); // eslint-disable-line
  return (
    <div className={'splash' + (leaving ? ' out' : '')} role="dialog" aria-label={`${BRAND.name}, welcome`} onClick={finish} onKeyDown={finish} tabIndex={0}>
      <div className="splash-in">
        <Logo size={132} animated />
        <h1 className="splash-name" aria-label={BRAND.name}>{[...BRAND.name].map((c, i) => <span key={i} style={{ '--i': i }} aria-hidden="true">{c}</span>)}</h1>
        <p className="splash-tag">{BRAND.tagline}</p>
      </div>
      <div className="splash-foot"><span>from</span><b>{BRAND.company}</b></div>
      <div className="splash-load" aria-hidden="true"><i /></div>
      <span className="sr" role="status">Loading. Tap to continue.</span>
    </div>
  );
}
