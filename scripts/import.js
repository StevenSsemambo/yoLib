// Usage: node scripts/import.js <openstax|doab|gutenberg|archive> [--write] [--limit N] [--from YYYY-MM-DD] [--file pg_catalog.csv] [--collection ID] [--hold-unshelved]
// Default is a DRY RUN: nothing is written, a report is saved to reports/.
import fs from 'node:fs';
import { fetchOpenStax } from '../src/importers/openstax.js';
import { harvest } from '../src/importers/doab.js';
import { normalizeGutenberg, PG_CATALOG_URL } from '../src/importers/gutenberg.js';
import { searchArchive } from '../src/importers/archive.js';
import { processRecords } from '../src/importers/pipeline.js';
import { memoryDb, supabaseDb } from '../src/importers/db.js';
try { process.loadEnvFile('.env'); } catch {}

const [, , which, ...rest] = process.argv;
const flag = n => rest.includes('--' + n), val = n => rest[rest.indexOf('--' + n) + 1];
const NAMES = { openstax: 'OpenStax', doab: 'DOAB', gutenberg: 'Project Gutenberg', archive: 'Internet Archive' };
if (!NAMES[which]) { console.error('Usage: node scripts/import.js <openstax|doab|gutenberg|archive> [--write] [--limit N] [--from YYYY-MM-DD] [--file pg_catalog.csv] [--collection ID] [--hold-unshelved]'); process.exit(1); }

const write = flag('write'), limit = flag('limit') ? Number(val('limit')) : Infinity;
const ua = `OpenShelfImporter/0.3 (${process.env.CONTACT_EMAIL || 'set CONTACT_EMAIL in .env'})`;
let db = memoryDb(), source = { id: 'dry-run', name: NAMES[which], allowlisted: true };

if (write) {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_KEY) { console.error('Set SUPABASE_URL and SUPABASE_SERVICE_KEY in .env'); process.exit(1); }
  db = supabaseDb(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
  source = await db.getSource(NAMES[which]);
  if (!source) { console.error('Source not found. Did you run seed.sql?'); process.exit(1); }
  if (!source.allowlisted) {
    console.error(`${source.name} is not allowlisted. Read its current terms, then run:\n  update sources set allowlisted = true, terms_checked_at = current_date where name = '${source.name}';`);
    process.exit(1);
  }
}

let records = [];
try {
if (which === 'openstax') records = await fetchOpenStax({ userAgent: ua });
else if (which === 'gutenberg') {
  const csv = flag('file') ? fs.readFileSync(val('file'), 'utf8') : await (await fetch(PG_CATALOG_URL, { headers: { 'User-Agent': ua } })).text();
  records = normalizeGutenberg(csv);
} else if (which === 'archive') { for await (const page of searchArchive({ collection: val('collection'), userAgent: ua, maxPages: Number.isFinite(limit) ? Math.ceil(limit / 100) : 100 })) { records.push(...page); if (records.length >= limit) break; } }
else for await (const page of harvest({ from: val('from'), userAgent: ua, maxPages: Number.isFinite(limit) ? Math.ceil(limit / 100) : Infinity })) { records.push(...page); if (records.length >= limit) break; }
} catch (e) { console.error('Could not fetch from the source:', e.cause?.code || e.message, '\nCheck your internet connection, the endpoint in .env, and the source\'s current API docs.'); process.exit(1); }
records = records.slice(0, limit);

const report = await processRecords(records, { db, source, write, holdUnshelved: flag('hold-unshelved') });
const counts = { fetched: records.length, imported: report.imported.length, pending: report.pending.length, refused: report.refused.length, skipped: report.skipped.length };
const why = {}; report.refused.forEach(r => r.reasons.forEach(x => { why[x] = (why[x] || 0) + 1; }));
fs.mkdirSync('reports', { recursive: true });
const file = `reports/${which}-${new Date().toISOString().slice(0, 10)}${write ? '' : '-dryrun'}.json`;
fs.writeFileSync(file, JSON.stringify({ counts, refusalReasons: why, ...report }, null, 2));
if (write) await db.logJob({ source_id: source.id, finished_at: new Date().toISOString(), imported: counts.imported, refused: counts.refused, log: [counts, why] });
console.log(write ? 'IMPORT' : 'DRY RUN (nothing written)', counts, '\nRefusal reasons:', why, '\nReport:', file);
