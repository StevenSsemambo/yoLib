// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import JSZip from 'jszip';

let server, base, dir, epub;
beforeAll(async () => {
  const z = new JSZip(); z.file('mimetype', 'application/epub+zip'); z.file('pad.txt', 'x'.repeat(2000)); epub = await z.generateAsync({ type: 'nodebuffer' });
  server = http.createServer((req, res) => {
    if (req.url === '/good.epub') { res.setHeader('content-type', 'application/epub+zip'); return res.end(epub); }
    if (req.url === '/html.epub') { res.setHeader('content-type', 'text/html'); return res.end('<html>'.repeat(400)); }
    res.statusCode = 404; res.end('nope');
  });
  await new Promise(r => server.listen(0, r)); base = 'http://127.0.0.1:' + server.address().port;
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yolib-'));
});
afterAll(() => { server.closeAllConnections?.(); server.close(); });
// async on purpose: a synchronous child would block this process, which is also serving the test files
const run = (m, extra = []) => new Promise(resolve => execFile('node', ['scripts/fetch-books.mjs', '--manifest', m, '--dir', path.join(dir, 'out'), ...extra], { encoding: 'utf8', timeout: 30000, env: { ...process.env, FETCH_DELAY_MS: '0' } }, (err, stdout, stderr) => resolve({ status: err ? (err.code ?? 1) : 0, stdout, stderr })));
const manifest = books => { const f = path.join(dir, 'm.json'); fs.writeFileSync(f, JSON.stringify({ books })); return f; };
const entry = (id, urls, death = 1817) => ({ id, title: id, author: 'A', deathYear: death, year: 1800, wing: 'literature', shelf: 'Classic Novels', sources: urls.map((u, i) => ({ name: 'S' + i, url: base + u, page: base })) });

describe('fetch-books script', () => {
  it('downloads real EPUBs, falls back to the next source, rejects non-EPUBs, and writes the catalogue', async () => {
    const r = await run(manifest([entry('one', ['/missing.epub', '/good.epub']), entry('two', ['/html.epub']), entry('three', ['/good.epub'], 1950)]), ['--soft']);
    expect(r.status).toBe(0);
    expect(fs.existsSync(path.join(dir, 'out', 'one.epub'))).toBe(true); expect(fs.existsSync(path.join(dir, 'out', 'two.epub'))).toBe(false);
    const cat = JSON.parse(fs.readFileSync(path.join(dir, 'out', 'catalogue.json'), 'utf8')).books;
    expect(cat.map(b => b.id)).toEqual(['one', 'three']);
    expect(cat[0]).toMatchObject({ file: 'books/one.epub', source: { name: 'S1' }, countries: ['*'] }); expect(cat[0].sha256).toHaveLength(64);
    expect(cat[1].countries).toEqual(['US']);                                  // author died 1950: United States only
    expect(r.stdout).toMatch(/not an EPUB/); expect(r.stdout).toMatch(/1 could not be downloaded \(two\)/);
  });
  it('does not download again when the file is already there, and honours --only', async () => {
    const r = await run(manifest([entry('one', ['/missing.epub']), entry('three', ['/missing.epub'])]), ['--only', 'one', '--soft']);
    expect(r.stdout).toMatch(/have one/); expect(r.stdout).not.toMatch(/three/);
  });
  it('fails the build only if you are not in soft mode and nothing could be fetched', async () => {
    const m = manifest([entry('zzz', ['/missing.epub'])]);
    expect((await run(m)).status).toBe(1); expect((await run(m, ['--soft'])).status).toBe(0);
  });
});
