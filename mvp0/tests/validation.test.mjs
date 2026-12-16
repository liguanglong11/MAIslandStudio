import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { validateDataset } from '../src/validation.mjs';

const seed = () => JSON.parse(fs.readFileSync(new URL('../data/seed.json', import.meta.url), 'utf8'));
const codes = (r) => new Set(r.errors.map((e) => e.code));

test('seed dataset passes all validation with 14 tools, 5 opportunities, 5 relations', () => {
  const r = validateDataset(seed());
  assert.equal(r.ok, true, JSON.stringify(r.errors.slice(0, 3)));
  assert.equal(r.tools.length, 14);
  assert.equal(r.opportunities.length, 5);
  assert.equal(r.relations.length, 5);
});

test('reports a missing required field with a readable path', () => {
  const d = seed(); delete d.tools[0].summary;
  const r = validateDataset(d);
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.path === 'tools[0].summary' && e.code === 'REQUIRED' && e.message.includes('缺少必填')));
});

test('rejects invalid URLs and invalid dates', () => {
  const d = seed(); d.tools[0].official_url = 'not-a-url'; d.tools[1].official_url = 'ftp://example.com/a'; d.tools[2].updated_at = 'not-a-date';
  const r = validateDataset(d);
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.path === 'tools[0].official_url' && e.code === 'URL'));
  assert.ok(r.errors.some((e) => e.path === 'tools[1].official_url' && e.code === 'URL'));
  assert.ok(r.errors.some((e) => e.path === 'tools[2].updated_at' && e.code === 'DATE'));
});

test('rejects missing source info and malformed tag arrays', () => {
  const d = seed(); delete d.tools[0].source_url; d.tools[1].tags = 'not-an-array'; delete d.opportunities[0].source_url;
  const r = validateDataset(d);
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.path === 'tools[0].source_url' && e.code === 'REQUIRED'));
  assert.ok(r.errors.some((e) => e.path === 'tools[1].tags' && e.code === 'TYPE'));
  assert.ok(r.errors.some((e) => e.path === 'opportunities[0].source_url' && e.code === 'REQUIRED'));
});

test('rejects in-file duplicate id, obvious duplicate name, and duplicate official URL', () => {
  const d = seed();
  d.tools.push({ ...d.tools[0], name: 'A Distinct Tool', official_url: 'https://example.org/a', source_url: 'https://example.org/a' });
  d.tools.push({ ...d.tools[1], id: 'obsidian-2', official_url: 'https://obsidian.example/', source_url: 'https://obsidian.example/' });
  d.tools.push({ ...d.tools[2], id: 'excalidraw-2', name: 'Another Whiteboard', official_url: 'https://www.excalidraw.com/', source_url: 'https://excalidraw.com/' });
  const r = validateDataset(d);
  assert.equal(r.ok, false);
  assert.ok([...codes(r)].some((c) => ['DUPLICATE', 'DUPLICATE_NAME', 'DUPLICATE_URL'].includes(c)));
  assert.ok(r.errors.some((e) => e.code === 'DUPLICATE' && e.path.includes('.id')));
  assert.ok(r.errors.some((e) => e.code === 'DUPLICATE_NAME'));
  assert.ok(r.errors.some((e) => e.code === 'DUPLICATE_URL'));
});

test('rejects missing and contradictory relation references', () => {
  const d = seed(); d.relations[0].tool_id = 'does-not-exist'; d.relations[1].opportunity_id = 'missing-opp';
  const r = validateDataset(d);
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.code === 'REFERENCE' && e.path.includes('.tool_id')));
  assert.ok(r.errors.some((e) => e.code === 'REFERENCE' && e.path.includes('.opportunity_id')));
});

test('reachable status requires source_checked_at; absent status defaults to unverified', () => {
  const d = seed(); d.tools[0].source_checked_at = null;
  let r = validateDataset(d);
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.code === 'CONSISTENCY'));
  const d2 = seed(); delete d2.tools[0].source_link_status; delete d2.tools[0].source_checked_at;
  r = validateDataset(d2); assert.equal(r.ok, true); assert.equal(r.tools[0].source_link_status, 'unverified');
});
