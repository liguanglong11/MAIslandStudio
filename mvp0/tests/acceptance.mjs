#!/usr/bin/env node
// Runtime acceptance for the running local MVP-0 server.
// Usage: source scripts/env.sh && node mvp0/tests/acceptance.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { DEFAULT_DB_PATH } from '../src/db.mjs';
import { listTools } from '../src/repository.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = process.env.MVP0_BASE_URL || 'http://127.0.0.1:3210';
const DB_PATH = process.env.MVP0_DB_PATH || DEFAULT_DB_PATH;
let failures = 0;
async function check(name, fn) {
  try { await fn(); console.log(`PASS ${name}`); }
  catch (error) { failures += 1; console.log(`FAIL ${name}: ${error.message}`); }
}
async function page(urlPath) {
  const r = await fetch(BASE + urlPath);
  return { status: r.status, type: r.headers.get('content-type') || '', text: await r.text() };
}
const countFrom = (text) => { const m = text.match(/显示 <strong>(\d+)<\/strong>/); return m ? Number(m[1]) : null; };
function liveCounts() { const db = new DatabaseSync(DB_PATH, { readOnly: true }); const out = { tools: Number(db.prepare('SELECT COUNT(*) n FROM tools').get().n), opportunities: Number(db.prepare('SELECT COUNT(*) n FROM opportunities').get().n), relations: Number(db.prepare('SELECT COUNT(*) n FROM tool_opportunities').get().n) }; db.close(); return out; }
function liveFilteredTools(filters) { const db = new DatabaseSync(DB_PATH, { readOnly: true }); try { return listTools(db, { ...filters, limit: 500 }); } finally { db.close(); } }

await check('project-startup', async () => {
  const r = await fetch(BASE + '/health'); assert.equal(r.status, 200);
  const j = await r.json(); const expected = liveCounts(); assert.equal(j.status, 'ok'); assert.ok(expected.tools >= 14, 'baseline tool library'); assert.equal(j.counts.tools, expected.tools); assert.equal(j.counts.opportunities, expected.opportunities); assert.equal(j.counts.relations, expected.relations);
  const t = await page('/tools'); assert.equal(t.status, 200); assert.match(t.type, /text\/html/);
});
await check('data-structure', async () => {
  const db = new DatabaseSync(DB_PATH, { readOnly: true });
  const cols = (t) => new Set(db.prepare(`PRAGMA table_info(${t})`).all().map((x) => x.name));
  const tc = cols('tools'), oc = cols('opportunities');
  for (const k of ['id','name','summary','tool_type','use_cases_json','category','tags_json','official_url','source_type','source_url','created_at','updated_at']) assert.ok(tc.has(k), `tools.${k}`);
  for (const k of ['id','name','pain_description','audience','scenario','category','tags_json','source_url','created_at','updated_at']) assert.ok(oc.has(k), `opportunities.${k}`);
  assert.ok(Number(db.prepare('SELECT COUNT(*) n FROM tools').get().n) >= 14, 'baseline tool library');
  assert.equal(Number(db.prepare('SELECT COUNT(*) n FROM opportunities').get().n), 5);
  db.close();
});
await check('seed-data', async () => { const t = await page('/tools'); assert.equal(countFrom(t.text), liveCounts().tools); assert.ok(countFrom(t.text) >= 14, 'baseline tool library'); assert.match(t.text, /每个工具都有可追溯的来源链接/); });
await check('tool-list', async () => { const t = await page('/tools'); assert.match(t.text, /Visual Studio Code/); assert.match(t.text, /Obsidian/); assert.match(t.text, /Excalidraw/); });
await check('search', async () => {
  let t = await page('/tools?q=Obsidian'); assert.equal(countFrom(t.text), 1); assert.match(t.text, /Obsidian/); assert.doesNotMatch(t.text, /Visual Studio Code/);
  t = await page('/tools?q=' + encodeURIComponent('Notebook')); assert.ok(countFrom(t.text) >= 1); assert.match(t.text, /JupyterLab/);
});
await check('filter', async () => {
  const media = liveFilteredTools({ category: '媒体工具' });
  assert.ok(media.length > 0, '媒体工具 filter should return current tools');
  let t = await page('/tools?category=' + encodeURIComponent('媒体工具')); assert.equal(countFrom(t.text), media.length, '媒体工具 count should match the live tools table using listTools filters'); assert.match(t.text, /OBS Studio/); assert.match(t.text, /Audacity/);
  const openSource = liveFilteredTools({ tag: '开源' });
  assert.ok(openSource.length > 0, '开源 filter should return current tools');
  t = await page('/tools?tag=' + encodeURIComponent('开源')); assert.equal(countFrom(t.text), openSource.length, '开源 tag count should match the live tools table using listTools filters');
  const devOpenSource = liveFilteredTools({ category: '开发工具', tag: '开源' });
  assert.ok(devOpenSource.length > 0, '开发工具 + 开源 filter should return current tools');
  t = await page('/tools?category=' + encodeURIComponent('开发工具') + '&tag=' + encodeURIComponent('开源')); assert.equal(countFrom(t.text), devOpenSource.length, 'combined category+tag count should match the live tools table using listTools filters');
});
await check('detail', async () => { const t = await page('/tools/excalidraw'); assert.equal(t.status, 200); assert.match(t.text, /Excalidraw/); assert.match(t.text, /https:\/\/excalidraw\.com\//); assert.match(t.text, /已访问核验/); assert.match(t.text, /来源链接/); });
await check('related-opportunity', async () => { const t = await page('/tools/excalidraw'); assert.match(t.text, /关联需求机会/); assert.match(t.text, /在内网或自有环境部署 Excalidraw/); const o = await page('/opportunities/opp-excalidraw-selfhost'); assert.match(o.text, /github\.com\/excalidraw\/excalidraw\/issues\/1772/); assert.match(o.text, /Excalidraw/); });
await check('data-import', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'maisland-acceptance-'));
  const dbfile = path.join(dir, 'accept.sqlite'); const file = path.join(dir, 'valid.json');
  const seed = JSON.parse(fs.readFileSync(path.join(ROOT, 'mvp0/data/seed.json'), 'utf8'));
  const record = { ...seed.tools[0], id: 'acceptance-import', name: 'Acceptance Import Tool', official_url: 'https://example.org/acceptance-import', source_url: 'https://example.org/acceptance-import' };
  fs.writeFileSync(file, JSON.stringify({ tools: [record] }));
  const env = { ...process.env, MVP0_DB_PATH: dbfile };
  let r = spawnSync(process.execPath, [path.join(ROOT, 'mvp0/import.mjs'), file], { cwd: ROOT, env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /导入成功/);
  const db = new DatabaseSync(dbfile, { readOnly: true }); assert.equal(Number(db.prepare('SELECT COUNT(*) n FROM tools').get().n), 1); db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
await check('data-validation', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'maisland-acceptance-')); const dbfile = path.join(dir, 'accept.sqlite'); const file = path.join(dir, 'bad.json');
  const seed = JSON.parse(fs.readFileSync(path.join(ROOT, 'mvp0/data/seed.json'), 'utf8'));
  const bad = { ...seed.tools[0], id: 'acceptance-bad', name: 'Bad Record', official_url: 'not-a-url' }; delete bad.source_url;
  fs.writeFileSync(file, JSON.stringify({ tools: [bad] }));
  const env = { ...process.env, MVP0_DB_PATH: dbfile };
  const r = spawnSync(process.execPath, [path.join(ROOT, 'mvp0/import.mjs'), file], { cwd: ROOT, env, encoding: 'utf8' });
  assert.notEqual(r.status, 0); assert.match(r.stderr, /导入失败/); assert.match(r.stderr, /official_url: URL 格式无效/);
  const db = new DatabaseSync(dbfile, { readOnly: true }); assert.equal(Number(db.prepare('SELECT COUNT(*) n FROM tools').get().n), 0); db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
await check('runtime-acceptance', async () => {
  const t = await page('/tools?q=' + encodeURIComponent('Obsidian')); assert.equal(t.status, 200); assert.equal(countFrom(t.text), 1);
  const d = await page('/tools/obsidian'); assert.equal(d.status, 200); assert.match(d.text, /Obsidian - Sharpen your thinking/);
  const o = await page('/opportunities'); assert.match(o.text, /Variable inspector|变量/);
});
if (failures) { console.log(`\nAcceptance: ${failures} failed`); process.exit(1); }
console.log('\nAcceptance: all PASS');
