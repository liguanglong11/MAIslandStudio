import test from 'node:test';
import assert from 'node:assert/strict';
import { freshDb } from './helpers.mjs';
import { validateModelShape } from '../src/output-validator.mjs';
import { groundModelOutput } from '../src/matcher.mjs';
import { checkHardConstraints } from '../src/constraint-check.mjs';
import { validOutput } from './helpers.mjs';

test('valid evidence-bound candidate is accepted with DB quote/url, not model supplied text', () => {
  const db = freshDb(); const v = validateModelShape(validOutput()).value; const r = groundModelOutput(db, v);
  assert.equal(r.accepted.length, 1); assert.equal(r.accepted[0].tool_id, 'obsidian'); assert.match(r.accepted[0].reason, /Obsidian/);
  assert.equal(r.accepted[0].matched_requirement, '整理个人笔记'); assert.ok(r.accepted[0].evidence[0].quote.length > 10); assert.match(r.accepted[0].evidence[0].source_url, /^https:\/\/obsidian\.md/); db.close();
});
test('unknown tool, unknown evidence, evidence belonging to another tool and missing evidence are rejected', () => {
  const db = freshDb();
  for (const [label, cand, pattern] of [
    ['unknown tool', { ...validOutput().candidates[0], tool_id: 'no-tool' }, /unknown_tool_id/],
    ['unknown evidence', { ...validOutput().candidates[0], evidence_ids: ['ev-no'] }, /unknown_evidence_id/],
    ['wrong tool evidence', { ...validOutput().candidates[0], evidence_ids: ['ev-vscode-01'] }, /evidence_wrong_tool/],
    ['missing evidence', { ...validOutput().candidates[0], evidence_ids: [] }, /missing_evidence/],
  ]) {
    const v = validateModelShape(validOutput({ candidates: [cand] })).value; const r = groundModelOutput(db, v);
    assert.equal(r.accepted.length, 0, label); assert.match(JSON.stringify(r.rejected), pattern, label);
  }
  db.close();
});
test('unverified evidence is not eligible for a recommendation', () => {
  const db = freshDb(); db.prepare("UPDATE evidence SET verification_status='unverified' WHERE evidence_id='ev-obsidian-01'").run();
  const v = validateModelShape(validOutput()).value; const r = groundModelOutput(db, v);
  assert.equal(r.accepted.length, 0); assert.match(JSON.stringify(r.rejected), /evidence_unverified/); db.close();
});
test('hard constraint missing evidence rejects otherwise valid candidates; satisfied constraints pass', () => {
  const db = freshDb();
  let out = validOutput(); out.requirement.hard_constraints = ['免费']; out.candidates[0].evidence_ids = ['ev-vscode-01'];
  out.candidates[0].tool_id = 'vscode';
  let r = groundModelOutput(db, validateModelShape(out).value); assert.equal(r.accepted.length, 0); assert.match(JSON.stringify(r.rejected), /hard_constraint_unverified/);
  const g = validOutput();
  g.requirement.task = '图像编辑'; g.requirement.hard_constraints = ['macOS', '免费'];
  g.candidates[0] = { ...g.candidates[0], tool_id: 'gimp', evidence_ids: ['ev-gimp-01','ev-gimp-02'] };
  r = groundModelOutput(db, validateModelShape(g).value); assert.equal(r.accepted.length, 1, JSON.stringify(r.rejected));
  const ios = validOutput(); ios.requirement.hard_constraints = ['iOS'];
  r = groundModelOutput(db, validateModelShape(ios).value); assert.equal(r.accepted.length, 0); assert.match(JSON.stringify(r.rejected), /iOS/);
  db.close();
});
test('constraint checker recognizes only evidence-covered constraints', () => {
  assert.equal(checkHardConstraints(['免费'], [{ claim: '免费的', quote: 'free' }]).ok, true);
  assert.equal(checkHardConstraints(['必须非常稳定'], [{ claim: '稳定', quote: 'x' }]).ok, false);
  assert.equal(checkHardConstraints(['iOS'], [{ claim: 'Windows', quote: 'x' }]).ok, false);
});
