// Mirror of asset_permissions() in the database. The database is authoritative; this lets the UI
// grey out buttons without a round trip and lets importers pre-check records before inserting.
export const LICENSES = {
  'CC0':         { read:1, download:1, redistribute:1, translate:1, ai:1, nc:0, region:0 },
  'PD':          { read:1, download:1, redistribute:1, translate:1, ai:1, nc:0, region:1 },
  'CC-BY':       { read:1, download:1, redistribute:1, translate:1, ai:1, nc:0, region:0 },
  'CC-BY-SA':    { read:1, download:1, redistribute:1, translate:1, ai:1, nc:0, region:0 },
  'CC-BY-NC':    { read:1, download:1, redistribute:1, translate:1, ai:1, nc:1, region:0 },
  'CC-BY-NC-SA': { read:1, download:1, redistribute:1, translate:1, ai:1, nc:1, region:0 },
  'CC-BY-ND':    { read:1, download:1, redistribute:1, translate:0, ai:0, nc:0, region:0 },
  'LINK':        { read:1, download:0, redistribute:0, translate:0, ai:0, nc:0, region:0 },
};

// Map a licence URL from a source feed to a code. Unrecognised input returns null, and null means
// "do not publish". We match licence URLs only, never guess from prose like "free to read".
export function parseLicenseUrl(url = '') {
  const m = String(url).toLowerCase().match(/creativecommons\.org\/(licenses|publicdomain)\/([a-z-]+)\//);
  if (!m) return null;
  if (m[1] === 'publicdomain') return m[2] === 'zero' ? 'CC0' : m[2] === 'mark' ? 'PD' : null;
  const code = 'CC-' + m[2].toUpperCase();
  return LICENSES[code] ? code : null;
}

export function permissions(asset, { country = null, commercial = false } = {}) {
  const none = { read:false, download:false, share:false, translate:false, ai:false, external:false, reason:'not_verified' };
  if (!asset || asset.verification_status !== 'verified') return none;
  const l = LICENSES[asset.license_code];
  if (!l) return { ...none, reason: 'unknown_license' };
  const regionOk = !asset.countries_allowed || asset.countries_allowed.includes('*') || (!!country && asset.countries_allowed.includes(country.toUpperCase()));   // '*' = everywhere
  const blocked = (l.nc && commercial) || !regionOk;
  const hosted = asset.access_type === 'hosted';
  return {
    read: !!l.read && !blocked,
    download: !!l.download && !blocked && hosted,
    share: !!l.redistribute && !blocked && hosted,
    translate: !!l.translate && !blocked,
    ai: !!l.ai && !blocked,
    external: !hosted,
    reason: !regionOk ? 'region' : (l.nc && commercial ? 'noncommercial' : null),
  };
}

// Importer pre-check. Mirrors the database triggers so refusals happen before any insert.
export function canPublish(rec, source) {
  const reasons = [];
  const l = LICENSES[rec.license_code];
  if (!l) reasons.push('unknown or missing licence');
  if (!rec.license_url) reasons.push('no licence URL');
  if (!rec.license_evidence) reasons.push('no licence evidence copied from source');
  if (rec.access_type === 'hosted') {
    if (l && !l.redistribute) reasons.push('licence does not allow hosting');
    if (!source?.allowlisted) reasons.push('source not allowlisted');
  }
  if (l?.region && !(rec.countries_allowed?.length)) reasons.push('region-dependent licence needs countries_allowed');
  return { ok: reasons.length === 0, reasons };
}
