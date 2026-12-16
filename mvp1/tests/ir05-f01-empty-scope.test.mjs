// F-01/F-02: raw-positive empty expected scope must clarify before evaluator,
// evidence or candidate; non-empty expected scopes must match exactly.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { createRequestHandler } from '../../mvp0/src/app.mjs';
import { matchNeed } from '../src/matcher.mjs';
import { deriveRawNoReencodeSignal } from '../src/ir05-raw-signal.mjs';
import { deriveOperationIntent } from '../src/operation-intent.mjs';
import { fakeProvider, validOutput, operationIntentFor } from './helpers.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const db = new DatabaseSync(process.env.MVP0_DB_PATH || path.join(ROOT, '.data/mvp0.sqlite'), { readOnly: true });
after(() => db.close());

const EVIDENCE = { cut_trim: 'cev-cb072760-6', remux: 'cev-cb072760-2', merge: 'cev-cb072760-7' };

function expectedRawScopes(q) {
  const old = deriveOperationIntent(q);
  return old.kind === 'known' ? old.scopes : deriveRawNoReencodeSignal(q).recognized_operation_scopes;
}

/** A model-authored IR that invents `scope` from the whole original query. */
function forgedPayload(query, scope, hardConstraints = []) {
  const out = validOutput();
  out.requirement.task = '不重新编码';
  out.requirement.hard_constraints = hardConstraints;
  if (hardConstraints.length) out.requirement.operation_scopes = [scope];
  out.requirement.operation_intent = {
    version: 1,
    mentions: [{ id: 'm1', start: 0, end: query.length, quote: query, role: 'required', scope }],
    relations: [],
  };
  out.candidates = [{ tool_id: 'losslesscut', fit_level: 'strong', evidence_ids: [EVIDENCE[scope]], uncertainty: 'F-01 forged scope fixture' }];
  out.insufficient_reason = null;
  return out;
}

function assertEmptyScopeClarification(result, { hardPositive = false } = {}) {
  assert.equal(result.ir05.raw_signal, 'positive');
  assert.equal(result.ir05.gate_decision, hardPositive ? 'GATE_REQUIRED' : 'GATE_REQUIRED_MODEL_OMISSION');
  assert.equal(result.ir05.gate_invoked, true);
  assert.equal(result.ir05.phase1_evaluator_called, 0);
  assert.equal(result.ir05.operation_intent_validation_called, 0);
  assert.equal(result.ir05.operation_intent_status, null);
  assert.equal(result.ir05.evidence_checked, false);
  assert.equal(result.ir05.candidate_count, 0);
  assert.equal(result.ir05.final_state, 'NEEDS_CLARIFICATION');
  assert.equal(result.ir05.feedback_mode, 'USER_CLARIFICATION');
  assert.equal(result.requirement.clarity, 'needs_clarification');
  assert.equal(result.candidates.length, 0);
  assert.equal(result.rejected_count, 1);
  assert.match(result.requirement.clarifying_question, /裁切\/修剪/);
  assert.equal(Object.hasOwn(result.requirement, 'operation_intent_resolution'), false);
}

test('F-01 empty raw scopes: bare no-reencode with forged cut_trim clarifies before evaluator/evidence/candidate', async () => {
  const q = '不重新编码。';
  assert.equal(deriveRawNoReencodeSignal(q).signal, 'positive');
  assert.deepEqual(expectedRawScopes(q), []);
  const r = await matchNeed({ db, provider: fakeProvider(forgedPayload(q, 'cut_trim')), query: q });
  assertEmptyScopeClarification(r);
});

test('F-01 empty raw scopes: A14 phrase with forged cut_trim clarifies before evaluator/evidence/candidate', async () => {
  const q = '帮我处理一下，不重新编码。';
  assert.equal(deriveRawNoReencodeSignal(q).signal, 'positive');
  assert.deepEqual(expectedRawScopes(q), []);
  const r = await matchNeed({ db, provider: fakeProvider(forgedPayload(q, 'cut_trim')), query: q });
  assertEmptyScopeClarification(r);
});

test('F-01 empty raw scopes: quality-only A02 phrase with forged cut_trim clarifies before evaluator/evidence/candidate', async () => {
  const q = '保留原始画质，不要重新编码。';
  assert.equal(deriveRawNoReencodeSignal(q).signal, 'positive');
  assert.deepEqual(expectedRawScopes(q), []);
  const r = await matchNeed({ db, provider: fakeProvider(forgedPayload(q, 'cut_trim')), query: q });
  assertEmptyScopeClarification(r);
});

test('F-01 empty raw scopes: HG-01 hard no-reencode cannot use a forged IR to generate a candidate', async () => {
  const q = '不重新编码。';
  const payload = forgedPayload(q, 'cut_trim', ['不重新编码']);
  const r = await matchNeed({ db, provider: fakeProvider(payload), query: q });
  assertEmptyScopeClarification(r, { hardPositive: true });
  assert.equal(r.ir05.model_hard_state, 'positive');
});

test('F-01 empty raw scopes: forged remux and merge required scopes are rejected too', async () => {
  for (const scope of ['remux', 'merge']) {
    const q = '不重新编码。';
    assert.deepEqual(expectedRawScopes(q), []);
    const r = await matchNeed({ db, provider: fakeProvider(forgedPayload(q, scope)), query: q });
    assertEmptyScopeClarification(r);
  }
});

test('F-02 nonempty raw scopes: legal cut/remux/merge and multi-scope requests still produce candidates', async () => {
  const cases = [
    ['裁切视频，不重新编码。', ['cut_trim'], ['cev-cb072760-6']],
    ['只更换封装，不重新编码。', ['remux'], ['cev-cb072760-2']],
    ['合并视频，不重新编码。', ['merge'], ['cev-cb072760-7']],
    ['裁切并合并，不重新编码。', ['cut_trim', 'merge'], ['cev-cb072760-6', 'cev-cb072760-7']],
  ];
  for (const [q, scopes, evidenceIds] of cases) {
    assert.deepEqual(expectedRawScopes(q), scopes, q);
    const out = validOutput();
    out.requirement.task = '合法范围回归';
    out.requirement.hard_constraints = ['不重新编码'];
    out.requirement.operation_scopes = scopes;
    out.requirement.operation_intent = operationIntentFor(q, scopes);
    out.candidates = [{ tool_id: 'losslesscut', fit_level: 'strong', evidence_ids: evidenceIds, uncertainty: 'legal scope fixture' }];
    out.insufficient_reason = null;
    const r = await matchNeed({ db, provider: fakeProvider(out), query: q });
    assert.equal(r.requirement.clarity, 'clear', q);
    assert.equal(r.ir05.phase1_evaluator_called, 1, q);
    assert.equal(r.ir05.operation_intent_status, 'resolved', q);
    assert.deepEqual(r.requirement.operation_intent_resolution.required_scopes, scopes, q);
    assert.equal(r.candidates.length, 1, q);
    assert.deepEqual(r.candidates[0].evidence.map((e) => e.evidence_id), evidenceIds, q);
    assert.equal(r.rejected_count, 0, q);
  }
});

test('F-02 nonempty raw scopes: model add, remove and replace scope attempts are clarified', async () => {
  const addQ = '裁切视频，不重新编码。';
  const addIR = operationIntentFor(addQ, ['cut_trim']);
  const addReq = addIR.mentions.find((m) => m.role === 'required');
  const addContext = addIR.mentions.find((m) => m.role === 'context');
  addContext.role = 'required'; addContext.scope = 'remux';
  addIR.relations = [{ id: 'r1', kind: 'all_of', members: [addReq.id, addContext.id] }];

  const replaceQ = '裁切视频，不重新编码。';
  const replaceIR = operationIntentFor(replaceQ, ['cut_trim']);
  replaceIR.mentions.find((m) => m.role === 'required').scope = 'remux';

  const removeQ = '裁切并合并，不重新编码。';
  const removeIR = operationIntentFor(removeQ, ['cut_trim']);

  const attacks = [
    ['add', addQ, ['cut_trim', 'remux'], addIR],
    ['replace', replaceQ, ['remux'], replaceIR],
    ['remove', removeQ, ['cut_trim'], removeIR],
  ];
  for (const [name, q, modelScopes, ir] of attacks) {
    const out = validOutput();
    out.requirement.task = 'scope mismatch attack';
    out.requirement.hard_constraints = ['不重新编码'];
    out.requirement.operation_scopes = modelScopes;
    out.requirement.operation_intent = ir;
    out.candidates = [{ tool_id: 'losslesscut', fit_level: 'strong', evidence_ids: [EVIDENCE[modelScopes[0]]], uncertainty: 'scope mismatch fixture' }];
    out.insufficient_reason = null;
    const r = await matchNeed({ db, provider: fakeProvider(out), query: q });
    assert.equal(r.requirement.clarity, 'needs_clarification', name);
    assert.equal(r.candidates.length, 0, name);
    assert.equal(r.ir05.phase1_evaluator_called, 1, name);
    assert.equal(r.ir05.operation_intent_status, 'resolved', name);
    assert.equal(r.ir05.final_state, 'SEMANTIC_CONFLICT_CLARIFY', name);
    assert.equal(r.ir05.evidence_checked, false, name);
    assert.equal(r.ir05.candidate_count, 0, name);
  }
});

test('F-01/F-02 ordinary negative HG-05 request remains the unchanged ordinary candidate path', async () => {
  const out = validOutput();
  out.requirement.task = '裁切视频';
  out.requirement.hard_constraints = [];
  out.requirement.operation_scopes = ['cut_trim'];
  out.candidates = [{ tool_id: 'losslesscut', fit_level: 'strong', evidence_ids: ['cev-cb072760-6'], uncertainty: 'ordinary HG-05 fixture' }];
  out.insufficient_reason = null;
  const r = await matchNeed({ db, provider: fakeProvider(out), query: '裁切视频' });
  assert.equal(r.ir05.raw_signal, 'negative');
  assert.equal(r.ir05.gate_decision, 'GATE_NOT_REQUIRED');
  assert.equal(r.ir05.gate_invoked, false);
  assert.equal(r.ir05.phase1_evaluator_called, 0);
  assert.equal(r.ir05.evidence_checked, true);
  assert.equal(r.candidates.length, 1);
});

test('F-01 HTTP POST /match: forged empty-scope attack returns clarification HTML with zero candidates', async () => {
  const q = '不重新编码。';
  const payload = forgedPayload(q, 'cut_trim');
  const provider = fakeProvider(payload);
  const matchService = { meta: { mode: 'test', provider: 'fake', model: 'fake', configured: true }, match: (query) => matchNeed({ db, provider, query }) };
  const server = createServer(createRequestHandler({ db, matchService }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/match`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ need: q }).toString(),
    });
    const text = await response.text();
    assert.equal(response.status, 200);
    assert.match(text, /需要补充信息/);
    assert.match(text, /返回 <strong>0<\/strong> 个候选工具/);
    assert.match(text, /请确认你实际需要的全部操作/);
    assert.equal(text.includes('losslesscut'), false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
