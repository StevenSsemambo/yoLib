// Downloads the EPUBs listed in books.manifest.json into public/books so YoLib can host and read them itself.
// Run by hand (`npm run fetch-books`) or automatically before every build (see "prebuild" in package.json).
//   --soft          never fail the build: skip what cannot be downloaded and carry on
//   --force         download again even if the file is already there
//   --only a,b      only these book ids
//   --manifest F  --dir D   use another manifest or output folder (used by the tests)
// Polite by design: identifies itself, waits between requests, caps file size, and checks every file is a real EPUB.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { pdCountries, pdBasis } from '../../src/lib/pd.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), has = f => args.includes('--' + f), val = f => (args.includes('--' + f) ? args[args.indexOf('--' + f) + 1] : null);
const soft = has('soft'), force = has('force');
const manifestPath = val('manifest') || path.join(here, 'books.manifest.json');
const outDir = val('dir') || path.join(here, '..', 'public', 'books');
const only = val('only')?.split(',');
const delay = Number(process.env.FETCH_DELAY_MS ?? 2500), MAX = 30 * 1024 * 1024;
const UA = `YoLibBookFetcher/0.7 (${process.env.CONTACT_EMAIL || 'set CONTACT_EMAIL'})`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log('[books]', ...a);

async function download(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/epub+zip,*/*' }, redirect: 'follow' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const len = Number(res.headers.get('content-length') || 0); if (len > MAX) throw new Error('file too large');
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX) throw new Error('file too large');
  if (buf.length < 1000 || buf[0] !== 0x50 || buf[1] !== 0x4b) throw new Error('not an EPUB (not a zip file)');
  return buf;
}

let manifest;
try { manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')); } catch (e) { log('Cannot read manifest:', e.message); process.exit(soft ? 0 : 1); }
fs.mkdirSync(outDir, { recursive: true });
const catalogue = [], failed = [];
const year = new Date().getFullYear();
let first = true;
for (const b of manifest.books.filter(x => !only || only.includes(x.id))) {
  const file = path.join(outDir, b.id + '.epub');
  let src = null, buf = null;
  if (!force && fs.existsSync(file) && fs.statSync(file).size > 1000) { buf = fs.readFileSync(file); src = b.sources.find(s => s.name === b.usedSource) || b.sources[0]; log('have', b.id); }
  else {
    for (const s of b.sources) {
      if (!first) await sleep(delay); first = false;
      try { buf = await download(s.url); src = s; fs.writeFileSync(file, buf); log('downloaded', b.id, 'from', s.name, `(${Math.round(buf.length / 1024)} KB)`); break; }
      catch (e) { log('could not get', b.id, 'from', s.name + ':', e.message); }
    }
  }
  if (!buf) { failed.push(b.id); continue; }
  catalogue.push({
    id: b.id, title: b.title, author: b.author, year: b.year, deathYear: b.deathYear, wing: b.wing, shelf: b.shelf,
    file: 'books/' + b.id + '.epub', bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex'),
    source: { name: src.name, page: src.page }, countries: pdCountries(b.deathYear, year), basis: pdBasis(b.deathYear, year),
  });
}
fs.writeFileSync(path.join(outDir, 'catalogue.json'), JSON.stringify({ generated: new Date().toISOString(), books: catalogue }, null, 1));
log(`done: ${catalogue.length} books ready${failed.length ? `, ${failed.length} could not be downloaded (${failed.join(', ')})` : ''}`);
process.exit(failed.length && !soft && catalogue.length === 0 ? 1 : 0);
