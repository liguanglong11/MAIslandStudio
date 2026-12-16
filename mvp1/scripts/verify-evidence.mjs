#!/usr/bin/env node
// Network-backed provenance check for mvp1/data/evidence.json.
// This is separate from the normal test suite: the app itself never needs internet.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DATA = path.join(ROOT, 'mvp1/data/evidence.json');
const OUT = path.join(ROOT, 'mvp1/acceptance/evidence-verification.json');
const data = JSON.parse(fs.readFileSync(DATA, 'utf8'));
const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', mdash: '—', ndash: '–', hellip: '…', copy: '©', trade: '™' };
function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi, (m, k) => {
    if (k[0] === '#') { try { return String.fromCodePoint(k[1].toLowerCase() === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10)); } catch { return m; } }
    return named[k.toLowerCase()] ?? m;
  });
}
const norm = (s) => decodeEntities(String(s)).replace(/\s+/g, ' ').trim();
function visible(raw) {
  return norm(raw.replace(/<(script|style|noscript|svg|template)\b[^>]*>.*?<\/\1\s*>/gis, ' ').replace(/<[^>]+>/g, ' '));
}
function titleOf(raw) { const m = raw.match(/<title[^>]*>(.*?)<\/title>/is); return m ? norm(m[1]) : null; }
async function get(url, { json = false } = {}) {
  const r = await fetch(url, { headers: { 'user-agent': 'maisland-mvp1-evidence-verification', accept: json ? 'application/vnd.github+json' : 'text/html,*/*' }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return json ? r.json() : r.text();
}
const cache = new Map();
async function fetchSource(url) {
  if (cache.has(url)) return cache.get(url);
  let promise;
  const gh = url.match(/^https:\/\/github\.com\/([^/]+\/[^/]+)\/issues\/(\d+)$/);
  if (gh) promise = get(`https://api.github.com/repos/${gh[1]}/issues/${gh[2]}`, { json: true }).then((j) => ({ title: j.title, text: norm(j.body || ''), method: 'GitHub Issue API body' }));
  else promise = get(url).then((raw) => ({ title: titleOf(raw), text: visible(raw), rawText: norm(raw), method: 'official page title/meta/visible text' }));
  cache.set(url, promise); return promise;
}
const results = [];
for (const e of data.records) {
  try {
    const src = await fetchSource(e.source_url);
    const text = src.method === 'GitHub Issue API body' ? src.text : `${src.rawText}\n${src.text}`;
    const titleOk = norm(src.title) === norm(e.source_title);
    const quoteOk = norm(e.quote).length >= 10 && text.includes(norm(e.quote));
    results.push({ evidence_id: e.evidence_id, title_ok: titleOk, quote_ok: quoteOk, title: src.title, method: src.method });
    console.log(`${titleOk && quoteOk ? 'OK  ' : 'FAIL'} ${e.evidence_id} title=${titleOk} quote=${quoteOk}`);
  } catch (error) { results.push({ evidence_id: e.evidence_id, error: error.message }); console.log(`FAIL ${e.evidence_id} fetch: ${error.message}`); }
}
const summary = { checked_at: new Date().toISOString(), total: results.length, title_ok: results.filter((r) => r.title_ok).length, quote_ok: results.filter((r) => r.quote_ok).length, failures: results.filter((r) => r.error || !r.title_ok || !r.quote_ok), results };
fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(summary, null, 2) + '\n');
console.log(`\n${summary.title_ok}/${summary.total} titles, ${summary.quote_ok}/${summary.total} quotes verified. Wrote ${path.relative(ROOT, OUT)}`);
if (summary.failures.length) process.exit(1);
