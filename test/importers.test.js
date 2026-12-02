import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseOaiPage, harvest } from '../src/importers/doab.js';
import { normalizeOpenStax } from '../src/importers/openstax.js';
import { processRecords } from '../src/importers/pipeline.js';
import { mapCategories } from '../src/importers/categories.js';
import { memoryDb } from '../src/importers/db.js';
import { normalizeGutenberg, parseCsv } from '../src/importers/gutenberg.js';
import { normalizeArchive, searchArchive } from '../src/importers/archive.js';

// Invented fixtures shaped like OAI-PMH oai_dc responses. Real feeds may differ: always dry-run first.
const rec = (id, body, extra = '') => `<record><header><identifier>${id}</identifier></header><metadata><oai_dc:dc xmlns:oai_dc="http://www.openarchives.org/OAI/2.0/oai_dc/" xmlns:dc="http://purl.org/dc/elements/1.1/">${body}</oai_dc:dc></metadata></record>${extra}`;
const PAGE1 = `<?xml version="1.0"?><OAI-PMH xmlns="http://www.openarchives.org/OAI/2.0/"><ListRecords>
${rec('oai:x:1', '<dc:title>Cell Biology for Everyone</dc:title><dc:creator>Okello, Ruth</dc:creator><dc:creator>Smith, Jo</dc:creator><dc:date>2021-05-01</dc:date><dc:identifier>https://doi.org/10.1/abc</dc:identifier><dc:identifier>ISBN 978-1-234-56789-7</dc:identifier><dc:identifier>https://example.org/book.pdf</dc:identifier><dc:subject>Biology</dc:subject><dc:rights>https://creativecommons.org/licenses/by/4.0/</dc:rights><dc:language>en</dc:language>')}
${rec('oai:x:2', '<dc:title>Open But Unlicensed</dc:title><dc:creator>Doe, A</dc:creator><dc:identifier>https://example.org/b2</dc:identifier><dc:rights>Open access</dc:rights>')}
<record><header status="deleted"><identifier>oai:x:3</identifier></header></record>
<resumptionToken>TOKEN2</resumptionToken></ListRecords></OAI-PMH>`;
const PAGE2 = `<?xml version="1.0"?><OAI-PMH xmlns="http://www.openarchives.org/OAI/2.0/"><ListRecords>
${rec('oai:x:4', '<dc:title>Philosophy Notes</dc:title><dc:creator>Lee, K</dc:creator><dc:identifier>https://example.org/p</dc:identifier><dc:rights>Licensed under https://creativecommons.org/licenses/by-nd/4.0/ by author</dc:rights>')}
<resumptionToken/></ListRecords></OAI-PMH>`;

test('OAI parser extracts fields, licence URL, ISBN, skips deleted, reads token', () => {
  const { records, token } = parseOaiPage(PAGE1);
  assert.equal(token, 'TOKEN2'); assert.equal(records.length, 2);
  const r = records[0];
  assert.equal(r.title, 'Cell Biology for Everyone'); assert.deepEqual(r.authors, ['Okello, Ruth', 'Smith, Jo']);
  assert.equal(r.license_url, 'https://creativecommons.org/licenses/by/4.0/'); assert.equal(r.isbn, '9781234567897'); assert.equal(r.year, 2021);
  assert.deepEqual(r.assets.map(a => a.format).sort(), ['html', 'pdf']);
  assert.equal(records[1].license_url, '');
});
test('harvest follows resumption tokens and stops', async () => {
  const pages = [PAGE1, PAGE2]; let i = 0; const urls = [];
  const fetchImpl = async u => { urls.push(u); return { ok: true, text: async () => pages[i++] }; };
  const got = []; for await (const p of harvest({ baseUrl: 'http://t', delayMs: 0, fetchImpl })) got.push(...p);
  assert.equal(got.length, 3); assert.match(urls[1], /resumptionToken=TOKEN2/); assert.ok(!urls[1].includes('metadataPrefix'));
});
test('OpenStax normaliser maps links, skips non-live, strips html', () => {
  const out = normalizeOpenStax({ items: [
    { id: 1, title: 'Biology 2e', license_name: 'Creative Commons Attribution License', license_url: 'https://creativecommons.org/licenses/by/4.0/', webview_link: 'https://openstax.org/books/biology-2e', high_resolution_pdf_url: 'https://assets.example/b.pdf', description: '<p>Hello <b>world</b></p>', book_state: 'live' },
    { id: 2, title: 'Draft', book_state: 'draft' }] });
  assert.equal(out.length, 1); assert.equal(out[0].description, 'Hello world'); assert.equal(out[0].assets.length, 2);
});
test('category mapper shelves known subjects and leaves the rest unshelved', () => {
  assert.equal(mapCategories('Calculus, Vol. 1').sub, 'Calculus');
  assert.equal(mapCategories('Introduction to Sociology 3e').wing, 'social-sciences');
  assert.equal(mapCategories('Zen and the art of nothing'), null);
});

const source = { id: 's1', name: 'DOAB', allowlisted: true };
const all = () => [...parseOaiPage(PAGE1).records, ...parseOaiPage(PAGE2).records];

test('pipeline: imports verified books, refuses unknown licences, shelves or holds pending', async () => {
  const db = memoryDb();
  const rep = await processRecords(all(), { db, source, write: true });
  assert.equal(rep.imported.length, 2); assert.equal(rep.imported[0].shelf, 'Science \u203a Life Sciences');
  assert.equal(rep.imported[1].shelf, null);                 // ND book: published, found by search, not on a wing shelf
  assert.equal(rep.pending.length, 0);
  assert.equal(rep.refused.length, 1); assert.match(rep.refused[0].reasons[0], /licence/);
  const books = db.state.books;
  assert.equal(books.find(b => b.title === 'Cell Biology for Everyone').status, 'active');
  assert.equal(books.find(b => b.title === 'Philosophy Notes').status, 'active');
  assert.ok(db.state.assets.every(a => a.access_type === 'external' && a.verification_status === 'verified' && a.license_url));
  assert.match(db.state.assets[0].attribution, /Cell Biology for Everyone.*DOAB.*CC BY/);
});
test('pipeline: re-running is idempotent', async () => {
  const db = memoryDb();
  await processRecords(all(), { db, source, write: true });
  const again = await processRecords(all(), { db, source, write: true });
  assert.equal(again.imported.length + again.pending.length, 0); assert.ok(again.skipped.length >= 2);
});
test('pipeline: dry run writes nothing', async () => {
  const db = memoryDb(); const rep = await processRecords(all(), { db, source, write: false });
  assert.equal(db.state.books.length, 0); assert.equal(rep.imported.length, 2);
});
test('pipeline: a database gate refusal rolls the book back', async () => {
  const db = memoryDb({ failAsset: true });
  const rep = await processRecords(all(), { db, source, write: true });
  assert.equal(db.state.books.length, 0); assert.ok(rep.refused.some(r => /database refused/.test(r.reasons[0])));
});
test('pipeline: refuses http-only links and public-domain marks', async () => {
  const base = { source_id: 'z', source_name: 'T', title: 'T', authors: [], license_evidence: 'x' };
  const rep = await processRecords([
    { ...base, source_id: 'a', license_url: 'https://creativecommons.org/licenses/by/4.0/', assets: [{ format: 'html', external_url: 'http://insecure.example' }] },
    { ...base, source_id: 'b', title: 'U', license_url: 'https://creativecommons.org/publicdomain/mark/1.0/', assets: [{ format: 'html', external_url: 'https://ok.example' }] }],
    { db: memoryDb(), source, write: true });
  assert.equal(rep.refused.length, 2);
});

test('pipeline: --hold-unshelved keeps unshelved books pending', async () => {
  const db = memoryDb(); const rep = await processRecords(all(), { db, source, write: true, holdUnshelved: true });
  assert.equal(rep.imported.length, 1); assert.equal(rep.pending.length, 1);
  assert.equal(db.state.books.find(b => b.title === 'Philosophy Notes').status, 'pending');
});

const PG = 'Text#,Type,Issued,Title,Language,Authors,Subjects,LoCC,Bookshelves\r\n' +
  '1342,Text,1998-06-01,"Pride and Prejudice",en,"Austen, Jane, 1775-1817","Courtship -- Fiction; England -- Fiction",PR,"Best Books Ever Listings"\r\n' +
  '99,Sound,2001-01-01,"Some Recording",en,"Nobody, N.",Music,M,\r\n' +
  '5,Text,2000-01-01,"A ""quoted"" title\nwith newline",en;fr,"Doe, John; Roe, Jane",Poetry,PR,\r\n';
test('Gutenberg CSV: parses quotes/newlines, keeps text only, PD limited to US', () => {
  assert.equal(parseCsv(PG).length, 4);
  const recs = normalizeGutenberg(PG);
  assert.equal(recs.length, 2);
  assert.deepEqual(recs[0].authors, ['Austen, Jane']); assert.deepEqual(recs[0].countries_allowed, ['*']);   // Austen died 1817
  assert.deepEqual(recs[1].countries_allowed, ['US']);                                                         // no death year known: stay conservative
  assert.equal(recs[0].assets[0].external_url, 'https://www.gutenberg.org/ebooks/1342');
  assert.equal(recs[1].title, 'A "quoted" title with newline'); assert.equal(recs[1].language, 'en');
  assert.throws(() => normalizeGutenberg('a,b\n1,2'), /header/);
});
test('pipeline: Gutenberg public-domain records import with country limits; same claim from another source is refused', async () => {
  const db = memoryDb(); const pg = { id: 'pg', name: 'Project Gutenberg', allowlisted: true };
  const rep = await processRecords(normalizeGutenberg(PG), { db, source: pg, write: true });
  assert.equal(rep.imported.length, 2); assert.equal(rep.imported[0].shelf, 'Literature \u203a Classic Novels');
  assert.deepEqual(db.state.assets[0].countries_allowed, ['*']); assert.equal(db.state.assets[0].license_code, 'PD'); assert.deepEqual(db.state.assets[1].countries_allowed, ['US']);
  assert.match(db.state.assets[0].attribution, /author died over 100 years ago/); assert.match(db.state.assets[1].attribution, /public domain in: US/);
  const forged = normalizeGutenberg(PG).map(r => ({ ...r, source_name: 'Random Site' }));
  assert.equal((await processRecords(forged, { db: memoryDb(), source: pg, write: true })).refused.length, 2);
});
test('Archive adapter: declared licences, lending excluded in query, requires a collection', async () => {
  const recs = normalizeArchive([{ identifier: 'abc', title: ['T'], creator: 'C', date: '1999-01-01T00:00:00Z', licenseurl: 'https://creativecommons.org/licenses/by/4.0/' }]);
  assert.equal(recs[0].uploader_declared, true); assert.equal(recs[0].year, 1999); assert.equal(recs[0].assets[0].external_url, 'https://archive.org/details/abc');
  const urls = []; const fetchImpl = async u => { urls.push(u); return { ok: true, json: async () => ({ response: { docs: [{ identifier: 'x' }] } }) }; };
  const got = []; for await (const p of searchArchive({ collection: 'mycoll', rows: 100, delayMs: 0, fetchImpl })) got.push(...p);
  assert.equal(got.length, 1); assert.match(decodeURIComponent(urls[0].replace(/\+/g, ' ')), /NOT collection:\(inlibrary\)/);
  await assert.rejects(async () => { for await (const _ of searchArchive({})) {} }, /collection/);
  const db = memoryDb();
  await processRecords(recs, { db, source: { id: 'ia', name: 'Internet Archive', allowlisted: true }, write: true });
  assert.equal(db.state.assets[0].uploader_declared, true);
});
