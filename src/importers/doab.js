// DOAB adapter via OAI-PMH (the official harvesting protocol). Confirm the endpoint and which
// dc:rights values your records carry on a dry run. Records without a Creative Commons URL are refused.
import { XMLParser } from 'fast-xml-parser';
export const DOAB_OAI = process.env.DOAB_OAI_URL || 'https://directory.doabooks.org/oai/request';

const MULTI = ['record', 'creator', 'subject', 'identifier', 'rights', 'description', 'title', 'language', 'date', 'publisher'];
const parser = new XMLParser({ ignoreAttributes: false, removeNSPrefix: true, isArray: n => MULTI.includes(n) });
const txt = v => (v && typeof v === 'object' ? v['#text'] ?? '' : v ?? '');

export function parseOaiPage(xml) {
  const root = parser.parse(xml)['OAI-PMH'];
  if (!root) throw new Error('Not an OAI-PMH response');
  if (root.error) throw new Error('OAI error: ' + JSON.stringify(root.error));
  const lr = root.ListRecords;
  if (!lr) return { records: [], token: null };
  const tok = txt(lr.resumptionToken);
  return { records: (lr.record || []).map(toRecord).filter(Boolean), token: String(tok || '').trim() || null };
}

function toRecord(rec) {
  if (rec.header?.['@_status'] === 'deleted' || !rec.metadata?.dc) return null;
  const dc = rec.metadata.dc, list = k => (dc[k] || []).map(txt).map(String).filter(Boolean);
  const rights = list('rights');
  const m = rights.join(' ').match(/https?:\/\/creativecommons\.org\/[^\s"<>|]+/i);
  const ids = list('identifier');
  const assets = [];
  for (let u of ids.filter(x => /^https?:\/\//i.test(x))) {
    if (u.startsWith('http://doi.org') || u.startsWith('http://dx.doi.org')) u = u.replace('http://', 'https://');
    assets.push({ format: /\.pdf($|\?)/i.test(u) ? 'pdf' : 'html', external_url: u });
  }
  const isbn = ids.map(x => x.replace(/[-\s]/g, '').match(/97[89]\d{10}/)?.[0]).find(Boolean) || null;
  const year = Number((list('date')[0] || '').match(/\d{4}/)?.[0]) || null;
  return {
    source_id: String(rec.header.identifier), source_name: 'DOAB', title: list('title')[0], authors: list('creator'),
    description: list('description')[0] || '', language: list('language')[0] || 'en', year, isbn,
    publisher: list('publisher')[0] || null, cover_url: null, subjects_text: list('subject').join(' '),
    license_url: m ? m[0] : '', license_evidence: rights.join(' | '), assets,
  };
}

export async function* harvest({ baseUrl = DOAB_OAI, from, set, delayMs = 1000, userAgent, fetchImpl = fetch, maxPages = Infinity } = {}) {
  let token = null;
  for (let page = 0; page < maxPages; page++) {
    const qs = token ? `verb=ListRecords&resumptionToken=${encodeURIComponent(token)}`
      : `verb=ListRecords&metadataPrefix=oai_dc${from ? `&from=${from}` : ''}${set ? `&set=${encodeURIComponent(set)}` : ''}`;
    const r = await fetchImpl(`${baseUrl}?${qs}`, { headers: { 'User-Agent': userAgent || 'OpenShelfImporter' } });
    if (!r.ok) throw new Error(`OAI ${r.status}`);
    const { records, token: next } = parseOaiPage(await r.text());
    yield records;
    if (!next) return;
    token = next;
    await new Promise(res => setTimeout(res, delayMs));
  }
}
