import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase, readSeedFile } from '../src/db.mjs';
import { seedIfEmpty } from '../src/seed.mjs';
import * as repo from '../src/repository.mjs';

function fresh() { const db = openDatabase(':memory:'); const r = seedIfEmpty(db); assert.equal(r.seeded, true); return db; }

test('seed loads 14 tools, 5 opportunities and 5 links; a second seed is a no-op', () => {
  const db = fresh();
  assert.deepEqual({ t: repo.countTools(db), o: repo.countOpportunities(db), r: repo.countRelations(db) }, { t: 14, o: 5, r: 5 });
  const again = seedIfEmpty(db); assert.equal(again.seeded, false);
  assert.equal(repo.countTools(db), 14);
  db.close();
});

test('SQLite file persists across close/reopen', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'maisland-mvp0-db-'));
  const file = path.join(dir, 'test.sqlite');
  let db = openDatabase(file); assert.equal(seedIfEmpty(db).seeded, true); db.close();
  db = openDatabase(file); assert.equal(repo.countTools(db), 14); assert.equal(repo.getToolById(db, 'vscode').name, 'Visual Studio Code'); db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('tool search matches name and keywords, and filters by category and tag', () => {
  const db = fresh();
  assert.deepEqual(repo.listTools(db, { q: 'Obsidian' }).map((t) => t.id), ['obsidian']);
  assert.ok(repo.listTools(db, { q: 'Notebook' }).some((t) => t.id === 'jupyterlab'));
  assert.ok(repo.listTools(db, { q: '压缩' }).some((t) => t.id === '7zip'));
  assert.deepEqual(repo.listTools(db, { category: '媒体工具' }).map((t) => t.id).sort(), ['audacity', 'obs-studio', 'vlc']);
  const openSource = repo.listTools(db, { tag: '开源' }).map((t) => t.id);
  assert.ok(openSource.includes('git')); assert.ok(!openSource.includes('vscode'));
  const combined = repo.listTools(db, { category: '开发工具', tag: '开源' }).map((t) => t.id).sort();
  assert.deepEqual(combined, ['git', 'python']);
  assert.equal(repo.listTools(db, { q: '不存在的关键词xyz' }).length, 0);
  db.close();
});

test('tool detail exposes source fields and linked opportunities; opportunity exposes linked tools', () => {
  const db = fresh();
  const t = repo.getToolById(db, 'excalidraw');
  assert.equal(t.name, 'Excalidraw'); assert.equal(t.opportunity_count, 1);
  assert.ok(t.official_url.startsWith('https://excalidraw.com'));
  const opps = repo.getOpportunitiesForTool(db, 'excalidraw');
  assert.deepEqual(opps.map((o) => o.id), ['opp-excalidraw-selfhost']);
  assert.match(opps[0].source_url, /github\.com\/excalidraw\/excalidraw\/issues\/1772$/);
  const o = repo.getOpportunityById(db, 'opp-jupyterlab-variable-inspector');
  assert.deepEqual(o.related_tools.map((x) => x.id), ['jupyterlab']);
  assert.ok(o.source_title.includes('variable inspector'));
  assert.equal(repo.getToolById(db, 'no-such'), undefined);
  db.close();
});

test('opportunity search and category/tag options use actual data', () => {
  const db = fresh();
  assert.deepEqual(repo.listOpportunities(db, { q: '变量' }).map((o) => o.id), ['opp-jupyterlab-variable-inspector']);
  assert.ok(repo.listOpportunities(db, { q: '自托管' }).some((o) => o.id === 'opp-excalidraw-selfhost'));
  const options = repo.getFilterOptions(db);
  assert.ok(options.categories.some((c) => c.name === '媒体工具' && c.count === 3));
  assert.ok(options.tags.some((t) => t.name === '开源' && t.count >= 8));
  db.close();
});

test('seed includes all required fields and every source URL is marked reachable with a checked timestamp', () => {
  const db = fresh(); const seed = readSeedFile();
  for (const t of repo.listTools(db)) {
    for (const k of ['id','name','summary','tool_type','use_cases','category','tags','official_url','source_type','source_url','created_at','updated_at']) assert.ok(t[k] !== undefined && t[k] !== null, `${t.id}.${k}`);
    assert.equal(t.source_link_status, 'reachable'); assert.ok(t.source_checked_at);
    assert.ok(t.official_url.startsWith('https://'));
  }
  for (const o of repo.listOpportunities(db)) {
    for (const k of ['id','name','pain_description','audience','scenario','category','tags','source_type','source_url','created_at','updated_at']) assert.ok(o[k] !== undefined && o[k] !== null, `${o.id}.${k}`);
    assert.equal(o.source_link_status, 'reachable'); assert.ok(o.source_url.includes('/issues/'));
  }
  assert.equal(seed.tools.length, 14); assert.equal(seed.opportunities.length, 5);
  db.close();
});
