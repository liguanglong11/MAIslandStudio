// AP-15: offline diagnostic only; no production import, no authority fields,
// no Phase1 evaluator call. The production request path contains no diagnostic.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { diagnoseOperationIntent } from '../src/ir05-diagnostic.mjs';

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
const path = new URL('../../mvp2/acceptance/mvp2_2-r2-c01a-phase0-r3-operation-intent-v1-golden-matrix.json', import.meta.url);
const D01 = JSON.parse(fs.readFileSync(path, 'utf8')).deterministic_evaluator_cases.find((c) => c.case_id === 'D01');
const IR = { version: 1, mentions: D01.mentions, relations: D01.relations };

test('diagnoseOperationIntent returns an offline report with no authority / forbidden fields', () => {
  const report = diagnoseOperationIntent({ query: D01.query, operationIntent: IR });
  assert.equal(report.kind, 'IR05_DIAGNOSTIC_REPORT');
  assert.equal(report.diagnostic_only, true);
  assert.equal(report.offline_only, true);
  assert.equal(report.candidate_permission, 'NONE');
  assert.equal(report.evidence_eligible, false);
  assert.equal(report.authority, 'none');
  for (const forbidden of ['status', 'authoritative', 'required_scopes', 'excluded_scopes', 'operation_intent_resolution']) {
    assert.equal(Object.hasOwn(report, forbidden), false, forbidden);
  }
  const text = JSON.stringify(report);
  for (const forbidden of ['"authoritative"', '"required_scopes"', '"excluded_scopes"', '"operation_intent_resolution"']) {
    assert.equal(text.includes(forbidden), false, forbidden);
  }
  assert.equal(report.structural_validation.ok, true);
});

test('diagnostic is not imported by any production request-path module and contains no evaluator call', () => {
  for (const rel of ['../src/matcher.mjs', '../src/ir05-gate.mjs', '../src/ir05-authoritative-evaluator.mjs', '../src/ir05-raw-signal.mjs']) {
    assert.equal(read(rel).includes('ir05-diagnostic'), false, rel);
  }
  const src = read('../src/ir05-diagnostic.mjs');
  assert.equal(/\bevaluateOperationIntent\s*\(/.test(src), false);
  assert.equal(src.includes("from '../../mvp2/src/operation-intent.mjs'"), false);
});

test('only the protected adapter imports/calls the frozen Phase1 evaluator', () => {
  const adapter = read('../src/ir05-authoritative-evaluator.mjs');
  assert.equal((adapter.match(/evaluateOperationIntent\s*\(/g) || []).length, 1);
  for (const rel of ['../src/matcher.mjs', '../src/ir05-gate.mjs', '../src/ir05-raw-signal.mjs']) {
    assert.equal(/\bevaluateOperationIntent\s*\(/.test(read(rel)), false, rel);
  }
});
