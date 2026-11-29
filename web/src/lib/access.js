// Turns a book's assets into the five licence stamps shown to the reader.
import { LICENSES, permissions } from '../../../src/lib/licenseGate.js';
export const ACTS = [['read', 'Read'], ['download', 'Download'], ['share', 'Share offline'], ['translate', 'Translate'], ['ai', 'AI chat']];
const LK = { read: 'read', download: 'download', share: 'redistribute', translate: 'translate', ai: 'ai' };

export function analyse(assets, { country, commercial = false } = {}) {
  const items = (assets || []).map(a => ({ a, p: permissions(a, { country, commercial }), l: LICENSES[a.license_code] }));
  const region = items.some(i => i.p.reason === 'region');
  const stamps = ACTS.map(([k, label]) => {
    const ok = items.find(i => i.p[k]);
    if (ok) {
      const nc = ok.l?.nc, link = ok.a.license_code === 'LINK';
      return { k, label, state: nc || link ? 'warn' : 'ok', text: nc ? 'Non-commercial' : link ? 'Opens source' : 'Allowed' };
    }
    if (region) return { k, label, state: 'bad', text: 'Not in your region' };
    if (items.some(i => i.p.reason === 'noncommercial')) return { k, label, state: 'bad', text: 'Non-commercial only' };
    if ((k === 'download' || k === 'share') && items.some(i => i.l?.[LK[k]] && i.a.access_type === 'external'))
      return { k, label, state: 'warn', text: 'At the source' };
    return { k, label, state: 'bad', text: 'Blocked' };
  });
  const readAsset = items.find(i => i.p.read)?.a || null;
  const countries = [...new Set(items.flatMap(i => i.a.countries_allowed || []))];
  const can = Object.fromEntries(ACTS.map(([k]) => [k, items.some(i => i.p[k])]));
  return { stamps, readAsset, can, regionBlocked: !readAsset && region, countries };
}

// Dot colour for a spine: green fully open, amber limited, red link-out only.
export function openState(codes = []) {
  if (!codes.length) return 'bad';
  if (codes.every(c => c === 'LINK')) return 'bad';
  return codes.some(c => ['CC0', 'PD', 'CC-BY', 'CC-BY-SA'].includes(c)) ? 'ok' : 'warn';
}
