import React from 'react';
// The mark: three book spines that form a Y (two leaning into a standing one), on a shelf.
// The mint dot between the arms is the "open licence" dot used on every spine in the library.
export default function Logo({ size = 96, animated = false, title = 'YoLib logo' }) {
  const a = animated ? 'lg-in' : '';
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} role="img" aria-label={title} className={'logo ' + a}>
      <defs>
        <linearGradient id="lg-brass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f0d38a" /><stop offset="1" stopColor="#b88a2e" /></linearGradient>
        <linearGradient id="lg-wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#9a6a40" /><stop offset="1" stopColor="#6b4326" /></linearGradient>
      </defs>
      <g className="lg-arm lg-a1"><g transform="translate(54 63) rotate(-24)"><rect x="-14" y="-52" width="14" height="52" rx="3" fill="url(#lg-brass)" /><rect x="-14" y="-44" width="14" height="2.5" fill="#6b4a12" opacity=".55" /></g></g>
      <g className="lg-arm lg-a2"><g transform="translate(66 63) rotate(24)"><rect x="0" y="-52" width="14" height="52" rx="3" fill="url(#lg-brass)" /><rect x="0" y="-44" width="14" height="2.5" fill="#6b4a12" opacity=".55" /></g></g>
      <g className="lg-stem"><rect x="54" y="56" width="12" height="48" rx="3" fill="url(#lg-brass)" /><rect x="54" y="62" width="12" height="2.5" fill="#6b4a12" opacity=".55" /></g>
      <circle className="lg-dot" cx="60" cy="24" r="5.5" fill="#5fd6a6" />
      <rect className="lg-shelf" x="16" y="104" width="88" height="8" rx="3" fill="url(#lg-wood)" />
    </svg>
  );
}
