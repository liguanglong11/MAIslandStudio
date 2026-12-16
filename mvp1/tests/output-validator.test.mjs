import test from 'node:test';
import assert from 'node:assert/strict';
import { parseModelJson, validateModelShape, ModelOutputError } from '../src/output-validator.mjs';
import { validOutput } from './helpers.mjs';

test('invalid model JSON and fenced JSON handling', () => {
  assert.throws(() => parseModelJson('not json'), (e) => e instanceof ModelOutputError && e.code === 'INVALID_JSON');
  assert.equal(parseModelJson('```json\n{"ok":true}\n```').ok, true);
  assert.throws(() => parseModelJson('{"broken":'), (e) => e.code === 'INVALID_JSON');
});
test('valid structured requirement/candidates pass shape validation', () => {
  const r = validateModelShape(validOutput()); assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.value.candidates.length, 1);
});
test('invalid requirement structure, clarity or candidate count is rejected', () => {
  let bad = validOutput(); delete bad.requirement.task; assert.equal(validateModelShape(bad).ok, false);
  bad = validOutput(); bad.requirement.hard_constraints = 'free'; assert.equal(validateModelShape(bad).ok, false);
  bad = validOutput(); bad.requirement.clarity = 'maybe'; assert.equal(validateModelShape(bad).ok, false);
  bad = validOutput(); bad.candidates = [1,2,3,4].map((i) => ({ ...validOutput().candidates[0], tool_id: 'tool-'+i })); assert.equal(validateModelShape(bad).ok, false);
  bad = validOutput(); bad.requirement.clarity = 'needs_clarification'; bad.requirement.clarifying_question = '请说明任务'; bad.candidates = validOutput().candidates; assert.equal(validateModelShape(bad).ok, false);
});
test('non-clear answers may omit top-level candidates; clear answers may not', () => {
  let x = validOutput(); x.requirement.clarity = 'needs_clarification'; x.requirement.clarifying_question = '请说明任务'; x.requirement.task = ''; delete x.candidates;
  let r = validateModelShape(x); assert.equal(r.ok, true, JSON.stringify(r.errors)); assert.deepEqual(r.value.candidates, []);
  x = validOutput(); delete x.candidates; r = validateModelShape(x); assert.equal(r.ok, false);
  x = validOutput(); x.requirement.clarity = 'needs_clarification'; x.requirement.clarifying_question = '请说明任务'; x.requirement.task = ''; x.candidates = [];
  assert.equal(validateModelShape(x).ok, true);
});
test('model cannot inject source_url or quote fields', () => {
  let bad = validOutput(); bad.candidates[0].source_url = 'https://fake.example/x';
  let r = validateModelShape(bad); assert.equal(r.ok, false); assert.ok(r.errors.some((e) => /source_url/.test(e.path)));
  bad = validOutput(); bad.candidates[0].quote = 'fabricated quote';
  r = validateModelShape(bad); assert.equal(r.ok, false); assert.ok(r.errors.some((e) => /quote/.test(e.path)));
});
