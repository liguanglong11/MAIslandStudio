// AP-08/AP-21/AP-22: evaluator-derived scopes, per-scope verified anchors,
// final evidence filtering, and gate-required envelope enforcement.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { freshDb, validOutput, fakeProvider, operationIntentFor } from './helpers.mjs';
import { matchNeed, groundModelOutput } from '../src/matcher.mjs';
import { decideHybridGate } from '../src/ir05-gate.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const db = new DatabaseSync(process.env.MVP0_DB_PATH || path.join(ROOT, '.data/mvp0.sqlite'), { readOnly: true });
after(() => db.close());

const Q = '裁切并合并，不重新编码。';
function payload(ids = ['cev-cb072760-6', 'cev-cb072760-7']) {
  const out = validOutput();
  out.requirement.task = '裁切并合并'; out.requirement.hard_constraints = []; out.requirement.operation_scopes = ['cut_trim', 'merge'];
  out.requirement.operation_intent = operationIntentFor(Q, ['cut_trim', 'merge']);
  out.candidates = [{ tool_id: 'losslesscut', fit_level: 'strong', evidence_ids: ids, uncertainty: 'scope fixture' }];
  out.insufficient_reason = null;
  return out;
}

test('IR05 evidence: HG-01/02 evaluator scopes require each per-scope anchor; no partial candidate', async () => {
  const ok = await matchNeed({ db, provider: fakeProvider(payload()), query: Q });
  assert.equal(ok.ir05.gate_decision, 'GATE_REQUIRED_MODEL_OMISSION');
  assert.equal(ok.ir05.phase1_evaluator_called, 1);
  assert.equal(ok.ir05.operation_intent_validation_called, 1);
  assert.equal(ok.ir05.evidence_checked, true);
  assert.equal(ok.candidates.length, 1);
  assert.deepEqual(ok.requirement.operation_intent_resolution.required_scopes, ['cut_trim', 'merge']);
  assert.deepEqual(ok.candidates[0].evidence.map((e) => e.evidence_id), ['cev-cb072760-6', 'cev-cb072760-7']);

  const missing = await matchNeed({ db, provider: fakeProvider(payload(['cev-cb072760-6'])), query: Q });
  assert.equal(missing.candidates.length, 0);
  assert.equal(missing.rejected_count, 1);
  assert.equal(missing.ir05.phase1_evaluator_called, 1);
});

test('IR05 HG-05 ordinary path: dispatcher=1, gate_invoked=false, evaluator=0, normal evidence still runs', async () => {
  const out = validOutput(); out.requirement.task = '裁切视频'; out.requirement.hard_constraints = []; out.requirement.operation_scopes = ['cut_trim'];
  out.candidates = [{ tool_id: 'losslesscut', fit_level: 'strong', evidence_ids: ['cev-cb072760-6'], uncertainty: 'ordinary fixture' }];
  out.insufficient_reason = null;
  const r = await matchNeed({ db, provider: fakeProvider(out), query: '裁切视频' });
  assert.equal(r.ir05.dispatcher_invoked, 1);
  assert.equal(r.ir05.raw_signal, 'negative');
  assert.equal(r.ir05.gate_decision, 'GATE_NOT_REQUIRED');
  assert.equal(r.ir05.gate_invoked, false);
  assert.equal(r.ir05.phase1_evaluator_called, 0);
  assert.equal(r.ir05.operation_intent_validation_allowed, false);
  assert.equal(r.ir05.evidence_checked, true);
  assert.equal(r.candidates.length, 1);
});

test('IR05 evidence: wrong-scope anchor cannot satisfy a required scope; final reason does not leak it', async () => {
  const out = payload(['cev-cb072760-2']);
  const r = await matchNeed({ db, provider: fakeProvider(out), query: Q });
  assert.equal(r.candidates.length, 0);
  assert.equal(r.rejected_count, 1);
  assert.equal(JSON.stringify(r).includes('cev-cb072760-2'), false);
});

test('IR05 gate-required groundModelOutput rejects missing branded envelope and refuses model-declared scopes', () => {
  const value = validOutput(); value.requirement.hard_constraints = ['不重新编码']; value.requirement.operation_scopes = ['cut_trim'];
  const gate = decideHybridGate({ signal: 'positive', undetermined_reason_codes: [] }, 'positive');
  assert.throws(() => groundModelOutput(db, value, { gateDecision: gate, requiredScopes: ['cut_trim'] }), /IR05_AUTHORITY_REJECTED/);
  assert.throws(() => groundModelOutput(db, value, { gateDecision: { gate_required: true, ordinary_allowed: false } }), /IR05_AUTHORITY_REJECTED/);
});
