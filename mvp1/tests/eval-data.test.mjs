import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { freshDb } from './helpers.mjs';
import { CONSTRAINT_VOCABULARY } from '../src/prompt.mjs';
const datasetPath = new URL('../eval/needs.json', import.meta.url);
const data = JSON.parse(fs.readFileSync(datasetPath, 'utf8'));
test('fixed evaluation set has >=10 natural-language needs across required categories', () => {
  const qs = data.queries; assert.ok(qs.length >= 10);
  const cats = new Set(qs.map((q) => q.category));
  for (const required of ['task', 'constraint', 'ambiguous', 'out_of_library', 'out_of_library_constraint', 'needs_human_review']) assert.ok(cats.has(required), required);
  assert.ok(new Set(qs.map((q) => q.id)).size === qs.length);
  for (const q of qs) {
    assert.ok(q.query.length >= 3); assert.ok(q.expected_task_type);
    assert.ok(['recommend', 'clarify', 'abstain', 'human_review'].includes(q.expected_outcome));
    assert.equal(q.should_recommend, q.expected_outcome === 'recommend' ? true : q.expected_outcome === 'human_review' ? null : false);
  }
  assert.equal(qs.filter((q) => q.expected_outcome === 'human_review').length >= 2, true);
  assert.ok(qs.filter((q) => q.expected_outcome === 'clarify').length >= 1);
  assert.ok(qs.filter((q) => q.expected_outcome === 'abstain').length >= 2);
});
test('all label hard constraints are in the server vocabulary and expected tools exist', () => {
  const db = freshDb(); const ids = new Set(db.prepare('SELECT id FROM tools').all().map((r) => r.id));
  for (const q of data.queries) {
    for (const c of q.hard_constraints) assert.ok(CONSTRAINT_VOCABULARY.includes(c), `${q.id}: ${c}`);
    for (const id of q.acceptable_tool_ids) assert.ok(ids.has(id), `${q.id}: ${id}`);
    if (q.expected_outcome === 'human_review') assert.equal(q.label_status, 'human_review_pending');
  }
  db.close();
});
