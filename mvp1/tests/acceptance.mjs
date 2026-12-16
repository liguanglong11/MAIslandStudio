#!/usr/bin/env node
// Actual HTTP acceptance against the running real-LLM server.
// Usage: source scripts/env.sh && node mvp1/tests/acceptance.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = process.env.MVP1_BASE_URL || 'http://127.0.0.1:3210';
const DB_PATH = process.env.MVP0_DB_PATH || path.join(ROOT, '.data/mvp0.sqlite');
const outFile = path.join(ROOT, 'mvp1/acceptance/http-acceptance.json');
const out = { checked_at: new Date().toISOString(), base_url: BASE, provider: null, model: null, results: [], real_llm: null };
let failed = 0;
async function check(name, fn) { try { const detail = await fn(); out.results.push({ name, pass: true, detail: detail ?? null }); console.log('PASS ' + name); } catch (e) { failed += 1; out.results.push({ name, pass: false, error: e.message }); console.log('FAIL ' + name + ': ' + e.message); } }
const page = async (p) => { const r = await fetch(BASE + p); return { status: r.status, text: await r.text(), headers: r.headers }; };
const formPost = (need) => fetch(BASE + '/match', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ need }).toString() });
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };

await check('MVP-0 pages still work', async () => {
  for (const p of ['/tools', '/tools/excalidraw', '/opportunities', '/opportunities/opp-excalidraw-selfhost']) { const r = await page(p); assert(r.status === 200, p + ' -> ' + r.status); }
  const t = await page('/tools'); assert(t.text.includes('Visual Studio Code'), 'tools page data'); return '4 old pages return 200';
});
await check('health counts match current database (tools/evidence)', async () => {
  const j = await (await fetch(BASE + '/health')).json(); const db = new DatabaseSync(DB_PATH, { readOnly: true }); const exp = { tools: Number(db.prepare('SELECT COUNT(*) n FROM tools').get().n), opportunities: Number(db.prepare('SELECT COUNT(*) n FROM opportunities').get().n), relations: Number(db.prepare('SELECT COUNT(*) n FROM tool_opportunities').get().n), evidence: Number(db.prepare('SELECT COUNT(*) n FROM evidence').get().n) }; db.close();
  assert(exp.tools >= 14 && exp.evidence >= 29, 'baseline growth floor'); assert(j.counts.tools === exp.tools && j.counts.opportunities === exp.opportunities && j.counts.relations === exp.relations, 'counts'); assert(j.evidence === exp.evidence, 'evidence=' + j.evidence);
  return j;
});
await check('GET /match is a real UI and says real LLM', async () => {
  const r = await page('/match'); assert(r.status === 200, 'status'); assert(r.text.includes('name="need"') && r.text.includes('开始证据匹配'), 'form');
  assert(!r.text.includes('Mock 模式：'), 'must not be mock'); const pm = r.text.match(/模型：<strong>([^<]+)<\/strong> \/ <code>([^<]+)<\/code>/);
  assert(!!pm, 'provider/model banner'); out.provider = pm[1]; out.model = pm[2]; assert(out.provider && out.model, 'meta'); return { provider: out.provider, model: out.model };
});
await check('real natural-language need returns a candidate with evidence', async () => {
  const need = '我想找一个能整理笔记、免费、而且可以自己掌控笔记文件的工具。';
  const r = await formPost(need); const t = await r.text(); assert(r.status === 200, 'status ' + r.status);
  assert(t.includes('需求理解结果'), 'requirement section'); assert(t.includes('Obsidian'), 'expected Obsidian');
  assert(t.includes('evidence_id: <code>ev-obsidian-01</code>'), 'evidence id'); assert(t.includes('The free and flexible app for your private thoughts.'), 'stored quote');
  assert(t.includes('https://obsidian.md/'), 'source url'); assert(t.includes('推荐理由'), 'reason'); assert(t.includes('不确定性'), 'uncertainty');
  out.real_llm = { query: need, expected: 'Obsidian', page_bytes: Buffer.byteLength(t) }; return { candidate: 'Obsidian', evidence: 'ev-obsidian-01' };
});
await check('recommended source URL is reachable', async () => {
  const r = await fetch('https://obsidian.md/', { method: 'GET' }); assert(r.status === 200, 'source HTTP ' + r.status); return r.url;
});
await check('evidence ids on the page exist and are verified in DB', async () => {
  const t = (await page('/match')).text; // page form has no evidence; real evidence check below uses the response from a fresh request
  const r = await formPost('我想找一个能整理笔记、免费、而且可以自己掌控笔记文件的工具。'); const html = await r.text(); assert(r.status === 200, 'status');
  const ids = [...new Set([...html.matchAll(/evidence_id: <code>([^<]+)<\/code>/g)].map((m) => m[1]))]; assert(ids.length > 0, 'no evidence ids in page');
  const db = new DatabaseSync(DB_PATH, { readOnly: true }); let verified = 0; for (const id of ids) { const row = db.prepare('SELECT * FROM evidence WHERE evidence_id = ?').get(id); assert(row && row.verification_status === 'verified', 'not verified: ' + id); verified += 1; } db.close(); return { ids, verified };
});
await check('a need outside the tool library is refused as insufficient evidence', async () => {
  const r = await formPost('有能自动剪辑视频、加字幕并生成视频的免费软件吗？'); const t = await r.text(); assert(r.status === 200, 'status');
  assert(t.includes('资料不足'), 'no insufficient state'); assert(!t.includes('推荐理由（仅由引用的证据支持）'), 'must not show candidate reasoning'); return '资料不足 page';
});
out.failed = failed; out.passed = out.results.filter((r) => r.pass).length; out.total = out.results.length;
fs.mkdirSync(path.dirname(outFile), { recursive: true }); fs.writeFileSync(outFile, JSON.stringify(out, null, 2) + '\n');
console.log(`\n${failed ? 'FAILED' : 'PASS'} ${out.passed}/${out.total} real HTTP acceptance checks; provider=${out.provider}; model=${out.model}; checked_at=${out.checked_at}`);
process.exit(failed ? 1 : 0);
