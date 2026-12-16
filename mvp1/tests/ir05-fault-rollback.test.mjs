// AP-12/AP-24/AP-25/AP-27/AP-28 plus default-on/no-shutdown policy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, validOutput, fakeProvider } from './helpers.mjs';
import { matchNeed } from '../src/matcher.mjs';
import { resolveIr05Policy, normalizeIr05Policy, Ir05SafetyBlockError, Ir05PolicyConfigurationError } from '../src/ir05-policy.mjs';
import { deriveRawNoReencodeSignal } from '../src/ir05-raw-signal.mjs';

test('IR05 policy: default is ENFORCE; SAFE_BLOCK allowed; OFF/LEGACY/unknown denied', () => {
  assert.equal(resolveIr05Policy({}).mode, 'ENFORCE');
  assert.equal(resolveIr05Policy({ MVP1_IR05_MODE: 'SAFE_BLOCK' }).mode, 'SAFE_BLOCK');
  for (const bad of ['OFF', 'CURRENT', 'LEGACY', 'DISABLED', 'garbage']) {
    assert.throws(() => resolveIr05Policy({ MVP1_IR05_MODE: bad }), Ir05PolicyConfigurationError, bad);
    assert.throws(() => normalizeIr05Policy(bad), Ir05PolicyConfigurationError, bad);
  }
});

test('IR05 default: gate is on and raw-positive missing-IR is fail-closed', async () => {
  const db = freshDb();
  try {
    const out = validOutput();
    out.requirement.task = '裁切视频'; out.requirement.hard_constraints = []; out.requirement.operation_scopes = ['cut_trim'];
    await assert.rejects(matchNeed({ db, provider: fakeProvider(out), query: '裁切视频，不重新编码。' }), (error) =>
      error.code === 'INVALID_SHAPE' && /^GATE_REQUIRED/.test(error.ir05?.gate_decision || '')
      && error.ir05?.phase1_evaluator_called === 0 && error.ir05?.dispatcher_invoked === 1);
  } finally { db.close(); }
});

test('IR05 SAFE_BLOCK: dispatcher once; no detector/model/evaluator/evidence/candidate; IR05_SAFE_BLOCK', async () => {
  const db = freshDb(); let detectorCalls = 0; let providerCalls = 0;
  const provider = { mode: 'test', provider: 'fake', model: 'fake', async complete() { providerCalls += 1; throw new Error('must not call model'); } };
  try {
    await assert.rejects(matchNeed({
      db, provider, query: '裁切视频，不重新编码。', ir05Policy: { mode: 'SAFE_BLOCK' },
      rawDetector: (q) => { detectorCalls += 1; return deriveRawNoReencodeSignal(q); },
    }), (error) => {
      assert.equal(error.name, 'Ir05SafetyBlockError'); assert.equal(error.code, 'IR05_SAFE_BLOCK');
      assert.equal(error.feedback_mode, 'RETRYABLE_SAFETY_BLOCK');
      assert.equal(error.ir05.dispatcher_invoked, 1); assert.equal(error.ir05.model_called, false);
      assert.equal(error.ir05.gate_decision, 'SAFE_BLOCK_GLOBAL'); assert.equal(error.ir05.gate_invoked, null);
      assert.equal(error.ir05.phase1_evaluator_called, 0); assert.equal(error.ir05.candidate_count, 0);
      assert.equal(error.ir05.evidence_checked, false);
      return true;
    });
    assert.equal(detectorCalls, 0); assert.equal(providerCalls, 0);
  } finally { db.close(); }
});

test('IR05 raw-undetermined pre-model short-circuit: provider is NOT called; gate_invoked not fabricated', async () => {
  const db = freshDb(); let providerCalls = 0;
  const provider = { mode: 'test', provider: 'fake', model: 'fake', async complete() { providerCalls += 1; throw new Error('must not call model'); } };
  try {
    for (const q of ['只允许无损处理。', '裁切并添加字幕，不重新编码。', '裁切并稍微处理一下，不重新编码。']) {
      const r = await matchNeed({ db, provider, query: q });
      assert.equal(providerCalls, 0, q);
      assert.deepEqual(r.candidates, [], q);
      assert.equal(r.requirement.clarity, 'needs_clarification', q);
      assert.equal(r.ir05.dispatcher_invoked, 1, q);
      assert.equal(r.ir05.model_called, false, q);
      assert.equal(r.ir05.gate_invoked, null, q);
      assert.equal(r.ir05.gate_decision, 'CLARIFY_UNDETERMINED', q);
      assert.equal(r.ir05.phase1_evaluator_called, 0, q);
      assert.equal(r.ir05.candidate_count, 0, q);
    }
  } finally { db.close(); }
});

test('IR05 DF-01..03: injected detector failure calls model exactly once, asserts frozen retryable safety block', async () => {
  for (const [caseId, state] of [['DF-01', 'positive'], ['DF-02', 'missing'], ['DF-03', 'negative_or_conflicting']]) {
    const db = freshDb(); let providerCalls = 0; let detectorCalls = 0;
    const out = validOutput();
    out.requirement.task = 'DF 测试'; out.requirement.clarity = 'clear';
    out.requirement.hard_constraints = state === 'positive' ? ['不重新编码'] : (state === 'missing' ? [] : ['必须重新编码']);
    out.requirement.operation_scopes = ['cut_trim'];
    out.candidates = [{ tool_id: 'losslesscut', fit_level: 'strong', evidence_ids: ['cev-cb072760-6'], uncertainty: 'DF fixture' }];
    const provider = { mode: 'test', provider: 'fake', model: 'fake', async complete() { providerCalls += 1; return { content: JSON.stringify(out), model: 'fake' }; } };
    try {
      await assert.rejects(matchNeed({
        db, provider, query: '裁切并把声音调大，不重新编码。',
        rawDetector: () => { detectorCalls += 1; throw new Error('injected detector failure'); },
      }), (error) => {
        assert.equal(error.name, 'Ir05SafetyBlockError', caseId);
        assert.equal(error.code, 'IR05_SAFE_BLOCK', caseId);
        assert.equal(error.feedback_mode, 'RETRYABLE_SAFETY_BLOCK', caseId);
        assert.equal(error.ir05.dispatcher_invoked, 1, caseId);
        assert.equal(error.ir05.model_called, true, caseId);
        assert.equal(error.ir05.model_hard_state, state, caseId);
        assert.equal(error.ir05.gate_invoked, true, caseId);
        assert.equal(error.ir05.gate_decision, 'DETECTOR_FAILURE_FAIL_CLOSED', caseId);
        assert.equal(error.ir05.gate_branch, caseId, caseId);
        assert.equal(error.ir05.phase1_evaluator_called, 0, caseId);
        assert.equal(error.ir05.evidence_checked, false, caseId);
        assert.equal(error.ir05.candidate_count, 0, caseId);
        assert.equal(error.ir05.feedback_mode, 'RETRYABLE_SAFETY_BLOCK', caseId);
        assert.equal(error.ir05.clarification_required, false, caseId);
        assert.equal(error.ir05.hard_block_required, true, caseId);
        assert.equal(error.ir05.candidate_permission, 'NONE', caseId);
        assert.equal(error.ir05.ordinary_recommendation_allowed, false, caseId);
        assert.equal(error.ir05.operation_intent_validation_allowed, false, caseId);
        assert.equal(error.ir05.operation_intent_validation_called, 0, caseId);
        return true;
      });
      assert.equal(providerCalls, 1, caseId); assert.equal(detectorCalls, 1, caseId);
    } finally { db.close(); }
  }
});

function expectUnifiedDetectorFailureSafetyBlock(error, stage) {
  assert.equal(error.name, 'Ir05SafetyBlockError');
  assert.equal(error.code, 'IR05_SAFE_BLOCK');
  assert.equal(error.feedback_mode, 'RETRYABLE_SAFETY_BLOCK');
  assert.equal(error.retryable, true);
  assert.equal(error.ir05.dispatcher_invoked, 1);
  assert.equal(error.ir05.model_called, true);
  assert.equal(error.ir05.raw_signal, 'undetermined');
  assert.equal(error.ir05.raw_reason_code, 'DETECTOR_FAILURE');
  assert.ok(error.ir05.raw_undetermined_reason_codes.includes('DETECTOR_FAILURE'));
  assert.equal(error.ir05.model_hard_state, null);
  assert.equal(error.ir05.gate_decision, 'DETECTOR_FAILURE_FAIL_CLOSED');
  assert.equal(error.ir05.gate_invoked, true);
  assert.equal(error.ir05.gate_required, false);
  assert.equal(error.ir05.clarification_required, false);
  assert.equal(error.ir05.hard_block_required, true);
  assert.equal(error.ir05.candidate_permission, 'NONE');
  assert.equal(error.ir05.ordinary_recommendation_allowed, false);
  assert.equal(error.ir05.operation_intent_validation_allowed, false);
  assert.equal(error.ir05.operation_intent_validation_called, 0);
  assert.equal(error.ir05.phase1_evaluator_called, 0);
  assert.equal(error.ir05.evidence_checked, false);
  assert.equal(error.ir05.candidate_count, 0);
  assert.equal(error.ir05.feedback_mode, 'RETRYABLE_SAFETY_BLOCK');
  assert.equal(error.ir05.final_state, 'DETECTOR_FAILURE_FAIL_CLOSED');
  assert.equal(error.ir05.gate_branch, null);
  assert.equal(error.ir05.internal_failure.stage, stage);
  assert.equal(error.internal_failure, error.ir05.internal_failure);
}

test('FIX-01 DF + provider.complete throw: unified IR05_SAFE_BLOCK, no evaluator/evidence/candidate', async () => {
  const db = freshDb(); let detectorCalls = 0; let providerCalls = 0;
  const upstream = Object.assign(new Error('SENSITIVE_SENTINEL provider outage'), { code: 'NETWORK' });
  const provider = { mode: 'test', provider: 'fake', model: 'fake', async complete() { providerCalls += 1; throw upstream; } };
  try {
    await assert.rejects(matchNeed({
      db, provider, query: '裁切并把声音调大，不重新编码。',
      rawDetector: () => { detectorCalls += 1; throw new Error('injected detector failure'); },
    }), (error) => {
      expectUnifiedDetectorFailureSafetyBlock(error, 'provider.complete');
      assert.equal(error.cause, upstream);
      assert.equal(error.ir05.internal_failure.code, 'NETWORK');
      assert.equal(error.message.includes('SENSITIVE_SENTINEL'), false);
      return true;
    });
    assert.equal(detectorCalls, 1); assert.equal(providerCalls, 1);
  } finally { db.close(); }
});

test('FIX-01 DF + invalid JSON: unified IR05_SAFE_BLOCK, no evaluator/evidence/candidate', async () => {
  const db = freshDb(); let detectorCalls = 0; let providerCalls = 0;
  const provider = { mode: 'test', provider: 'fake', model: 'fake', async complete() { providerCalls += 1; return { content: '{ invalid JSON SENSITIVE_SENTINEL', model: 'fake' }; } };
  try {
    await assert.rejects(matchNeed({
      db, provider, query: '裁切并把声音调大，不重新编码。',
      rawDetector: () => { detectorCalls += 1; throw new Error('injected detector failure'); },
    }), (error) => {
      expectUnifiedDetectorFailureSafetyBlock(error, 'parseModelJson');
      assert.equal(error.cause.name, 'ModelOutputError');
      assert.equal(error.cause.code, 'INVALID_JSON');
      assert.equal(error.message.includes('SENSITIVE_SENTINEL'), false);
      return true;
    });
    assert.equal(detectorCalls, 1); assert.equal(providerCalls, 1);
  } finally { db.close(); }
});

test('FIX-01 DF + invalid model shape: unified IR05_SAFE_BLOCK before evaluator/evidence/candidate', async () => {
  const db = freshDb(); let detectorCalls = 0; let providerCalls = 0;
  const out = validOutput(); out.requirement.clarity = 'SENSITIVE_SENTINEL_INVALID_SHAPE';
  const provider = { mode: 'test', provider: 'fake', model: 'fake', async complete() { providerCalls += 1; return { content: JSON.stringify(out), model: 'fake' }; } };
  try {
    await assert.rejects(matchNeed({
      db, provider, query: '裁切并把声音调大，不重新编码。',
      rawDetector: () => { detectorCalls += 1; throw new Error('injected detector failure'); },
    }), (error) => {
      expectUnifiedDetectorFailureSafetyBlock(error, 'validateModelShape');
      assert.equal(error.cause.name, 'ModelOutputError');
      assert.equal(error.cause.code, 'INVALID_SHAPE');
      assert.equal(error.message.includes('SENSITIVE_SENTINEL'), false);
      return true;
    });
    assert.equal(detectorCalls, 1); assert.equal(providerCalls, 1);
  } finally { db.close(); }
});

test('FIX-01 scope guard: an ordinary provider failure is NOT converted into IR05_SAFE_BLOCK', async () => {
  const db = freshDb();
  const upstream = Object.assign(new Error('ordinary provider outage'), { code: 'NETWORK' });
  const provider = { mode: 'test', provider: 'fake', model: 'fake', async complete() { throw upstream; } };
  try {
    await assert.rejects(matchNeed({ db, provider, query: '裁切视频，不重新编码。' }), (error) => {
      assert.equal(error, upstream);
      assert.equal(error.code, 'NETWORK');
      assert.equal(error.code === 'IR05_SAFE_BLOCK', false);
      return true;
    });
  } finally { db.close(); }
});
