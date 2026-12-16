// AP-05/AP-18/AP-20/AP-23/AP-26: frozen HG/DF decision table and Dispatcher.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  IR05_GATE_TABLE, IR05_DETECTOR_FAILURE_TABLE, classifyModelHardState,
  decideHybridGate, createHybridGateDispatcher, isHybridGateDecision,
} from '../src/ir05-gate.mjs';
import { deriveRawNoReencodeSignal } from '../src/ir05-raw-signal.mjs';

const D = JSON.parse(fs.readFileSync(new URL('../../mvp2/acceptance/mvp2_2-r2-c01a-ir05-design-freeze-matrix.json', import.meta.url), 'utf8'));
const U = (reasons) => ({ signal: 'undetermined', undetermined_reason_codes: reasons, query: '' });

test('IR05 gate table equals Design Freeze-R1 rows exactly (9 HG + 3 DF)', () => {
  assert.deepEqual(IR05_GATE_TABLE, D.hybrid_gate_decision_table);
  assert.deepEqual(IR05_DETECTOR_FAILURE_TABLE, D.detector_failure_table);
  assert.equal(IR05_GATE_TABLE.length, 9);
  assert.equal(IR05_DETECTOR_FAILURE_TABLE.length, 3);
});

test('every HG row is reachable with exactly frozen gate_invoked and candidate permission', () => {
  for (const row of D.hybrid_gate_decision_table) {
    const rawSignal = row.raw_signal === 'undetermined' ? U([]) : { signal: row.raw_signal, undetermined_reason_codes: [], query: '' };
    const decision = decideHybridGate(rawSignal, row.model_hard_state);
    assert.equal(decision.id, row.id);
    assert.equal(decision.decision, row.decision);
    assert.equal(decision.gate_invoked, row.gate_invoked, row.id);
    assert.equal(decision.candidate_permission, row.candidate_permission, row.id);
    assert.equal(decision.operation_intent_validation_allowed, row.operation_intent_validation_allowed, row.id);
    assert.equal(decision.clarification_required, row.clarification_required, row.id);
    assert.equal(decision.hard_block_required, row.hard_block_required, row.id);
    assert.equal(decision.ordinary_recommendation_allowed, row.ordinary_recommendation_allowed, row.id);
    assert.equal(isHybridGateDecision(decision), true);
  }
});

test('every non-DF undetermined reason and every model hard state fail closed (24 combinations)', () => {
  const reasons = ['SEMANTIC_AMBIGUITY','CONDITIONAL_SCOPE_UNRESOLVED','NEGATION_SCOPE_UNRESOLVED','CONTRADICTION','UNSUPPORTED_OPERATION','COVERAGE_GAP','INSUFFICIENT_CONTEXT'];
  for (const reason of reasons) for (const hard of ['positive','missing','negative_or_conflicting']) {
    const d = decideHybridGate(U([reason]), hard);
    assert.equal(d.decision, 'CLARIFY_UNDETERMINED', `${reason}/${hard}`);
    assert.equal(d.gate_invoked, true);
    assert.equal(d.gate_required, false);
    assert.equal(d.operation_intent_validation_allowed, false);
    assert.equal(d.candidate_permission, 'NONE');
  }
});

test('DF-01..03 override raw undetermined and assert frozen failure fields', () => {
  for (const row of D.detector_failure_table) {
    const d = decideHybridGate(U(['DETECTOR_FAILURE']), row.model_hard_state);
    assert.equal(d.id, row.id);
    assert.equal(d.decision, 'DETECTOR_FAILURE_FAIL_CLOSED');
    assert.equal(d.gate_invoked, true);
    assert.equal(d.operation_intent_validation_allowed, false);
    assert.equal(d.clarification_required, false);
    assert.equal(d.hard_block_required, true);
    assert.equal(d.candidate_permission, 'NONE');
    assert.equal(d.feedback_mode, 'RETRYABLE_SAFETY_BLOCK');
    assert.equal(d.model_hard_state, row.model_hard_state);
  }
});

test('Sample4 adversarial 1-12: raw signal + gate route match the frozen expected disposition', () => {
  for (const c of D.sample4_adversarial_cases.filter((x) => x.id !== 'S4-R1-13')) {
    const raw = deriveRawNoReencodeSignal(c.query);
    const gate = decideHybridGate(raw, 'missing');
    if (c.expected_gate_decision === 'GATE_REQUIRED') assert.ok(['GATE_REQUIRED', 'GATE_REQUIRED_MODEL_OMISSION'].includes(gate.decision), c.id);
    else assert.equal(gate.decision, c.expected_gate_decision, c.id);
    assert.equal(gate.candidate_permission, c.candidate_permission, c.id);
  }
});

test('classifyModelHardState: positive/missing/conflict/unrecognized fail-closed', () => {
  assert.equal(classifyModelHardState(['不重新编码']), 'positive');
  assert.equal(classifyModelHardState(['不能转码']), 'positive');
  assert.equal(classifyModelHardState([]), 'missing');
  assert.equal(classifyModelHardState(['免费']), 'missing');
  assert.equal(classifyModelHardState(['必须重新编码']), 'negative_or_conflicting');
  assert.equal(classifyModelHardState(['不重新编码', '无法识别的胡说']), 'negative_or_conflicting');
  assert.equal(classifyModelHardState({ hard_constraints: ['不重新编码'] }), 'positive');
});

test('Dispatcher invoked exactly once and pre-model routing is independent of gate_invoked', () => {
  const d = createHybridGateDispatcher();
  assert.throws(() => d.preModelRoute({ signal: 'negative', undetermined_reason_codes: [] }), /exactly once/);
  d.invoke();
  assert.equal(d.invocations, 1);
  assert.throws(() => d.invoke(), /more than once/);
  assert.equal(d.preModelRoute({ signal: 'positive', undetermined_reason_codes: [] }).route, 'MODEL_NEEDED_FOR_HYBRID_GATE');
  const u = d.preModelRoute(U(['SEMANTIC_AMBIGUITY']));
  assert.equal(u.route, 'RAW_U_PRE_MODEL_SHORT_CIRCUIT');
  assert.equal(u.model_allowed, false);
  assert.equal(d.preModelRoute(U(['DETECTOR_FAILURE'])).route, 'POST_MODEL_DETECTOR_FAILURE');
});

test('forged/plain decision objects are rejected by brand check; immutable table not mutated', () => {
  const d = decideHybridGate({ signal: 'positive', undetermined_reason_codes: [] }, 'positive');
  assert.equal(isHybridGateDecision({ ...d }), false);
  assert.equal(isHybridGateDecision(null), false);
  assert.throws(() => { d.gate_invoked = false; }, TypeError);
  assert.equal(d.gate_invoked, true);
});
