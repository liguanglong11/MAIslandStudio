import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { openDatabase, readSeedFile } from '../src/db.mjs';
import { seedIfEmpty } from '../src/seed.mjs';
import { importDataset } from '../src/importer.mjs';
import { countTools, getToolById, getOpportunityById } from '../src/repository.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const seed = readSeedFile();
const fresh = () => { const db = openDatabase(':memory:'); seedIfEmpty(db); return db; };
const newTool = (over = {}) => ({
  ...seed.tools[0], id: 'example-import', name: 'Example Imported Tool',
  summary: '用于测试合法 JSON 导入的独立示例记录。', official_url: 'https://example.org/example-import',
  source_url: 'https://example.org/example-import', source_title: 'Example source', ...over,
});

test('valid import adds a tool and relation atomically; omitted link status defaults to unverified', () => {
  const db = fresh();
  const t = newTool(); delete t.source_link_status; delete t.source_checked_at;
  const r = importDataset(db, { tools: [t], relations: [{ tool_id: 'example-import', opportunity_id: 'opp-vscode-web-audio-cues', relationship_note: 'test link' }] });
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.deepEqual(r.counts, { tools: 1, opportunities: 0, relations: 1 });
  assert.equal(countTools(db), 15);
  assert.equal(getToolById(db, 'example-import').source_link_status, 'unverified');
  assert.ok(getOpportunityById(db, 'opp-vscode-web-audio-cues').related_tools.some((x) => x.id === 'example-import'));
  db.close();
});

test('duplicate import against the database reports id, normalized name and URL problems and does not insert', () => {
  const db = fresh();
  const r = importDataset(db, seed);
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.code === 'DUPLICATE_ID'));
  assert.ok(r.errors.some((e) => e.code === 'DUPLICATE_NAME'));
  assert.ok(r.errors.some((e) => e.code === 'DUPLICATE_URL'));
  assert.equal(countTools(db), 14);
  const r2 = importDataset(db, { tools: [newTool({ name: 'Visual Studio Code', official_url: 'https://example.org/unique-name-url', source_url: 'https://example.org/unique-name-url' })] });
  assert.ok(r2.errors.some((e) => e.code === 'DUPLICATE_NAME'));
  const r3 = importDataset(db, { tools: [newTool({ id: 'unique-id', name: 'A New Name', official_url: 'https://code.visualstudio.com/', source_url: 'https://code.visualstudio.com/' })] });
  assert.ok(r3.errors.some((e) => e.code === 'DUPLICATE_URL'));
  assert.equal(countTools(db), 14); db.close();
});

test('missing fields, invalid URL, missing source and duplicate within file prevent all writes', () => {
  const db = fresh();
  for (const [label, raw, code] of [
    ['missing summary', { tools: [newTool({ summary: undefined })] }, 'REQUIRED'],
    ['invalid url', { tools: [newTool({ official_url: 'not-a-url' })] }, 'URL'],
    ['missing source', { tools: [newTool(), { ...newTool({ id: 'second-ok', name: 'Second Okay', official_url: 'https://example.org/second', source_url: 'https://example.org/second' }), source_url: undefined }] }, 'REQUIRED'],
    ['duplicate in input', { tools: [newTool(), newTool()] }, 'DUPLICATE'],
  ]) {
    const r = importDataset(db, raw);
    assert.equal(r.ok, false, label);
    assert.ok(r.errors.some((e) => e.code === code), `${label} -> ${JSON.stringify(r.errors.slice(0, 3))}`);
    assert.equal(countTools(db), 14, `${label} must not write any row`);
  }
  db.close();
});

test('CLI reports readable errors, supports dry-run, and a valid file actually imports', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'maisland-mvp0-import-'));
  const dbfile = path.join(dir, 'cli.sqlite');
  const good = path.join(dir, 'good.json');
  const bad = path.join(dir, 'bad.json');
  fs.writeFileSync(good, JSON.stringify({ tools: [newTool()] }));
  fs.writeFileSync(bad, JSON.stringify({ tools: [{ ...newTool(), official_url: 'not-a-url' }] }));
  const env = { ...process.env, MVP0_DB_PATH: dbfile };
  let r = spawnSync(process.execPath, ['mvp0/import.mjs', good, '--dry-run'], { cwd: ROOT, env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /dry-run 校验通过/);
  r = spawnSync(process.execPath, ['mvp0/import.mjs', bad], { cwd: ROOT, env, encoding: 'utf8' });
  assert.notEqual(r.status, 0); assert.match(r.stderr, /official_url: URL 格式无效/); assert.match(r.stderr, /数据库未写入/);
  r = spawnSync(process.execPath, ['mvp0/import.mjs', good], { cwd: ROOT, env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /导入成功/);
  r = spawnSync(process.execPath, ['mvp0/import.mjs', good], { cwd: ROOT, env, encoding: 'utf8' });
  assert.notEqual(r.status, 0); assert.match(r.stderr, /DUPLICATE_ID/);
  fs.rmSync(dir, { recursive: true, force: true });
});
