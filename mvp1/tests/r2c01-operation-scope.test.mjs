// R2-C-01 acceptance: evidence anchors are operation-scoped for 不重新编码.
// The fixture DB is read only; this file never updates production evidence.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { createServer } from 'node:http';
import { fakeProvider, withValidIRForScopes } from './helpers.mjs';
import { matchNeed } from '../src/matcher.mjs';
import { checkHardConstraints } from '../src/constraint-check.mjs';
import { CONSTRAINT_DEFINITIONS, CONSTRAINT_VOCABULARY, OPERATION_SCOPES } from '../src/constraint-definitions.mjs';
import { validateModelShape } from '../src/output-validator.mjs';
import { MATCH_OUTPUT_JSON_SCHEMA } from '../src/match-output-schema.mjs';
import { buildCatalog, buildMatchMessages } from '../src/prompt.mjs';
import { createRequestHandler } from '../../mvp0/src/app.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const db = new DatabaseSync(process.env.MVP0_DB_PATH || path.join(ROOT, '.data/mvp0.sqlite'), { readOnly: true });
after(() => db.close());
const evidence = (id) => db.prepare('SELECT * FROM evidence WHERE evidence_id = ?').get(id);
const requirement = (operation_scopes) => ({
  task: '不重新编码地剪辑录屏',
  desired_outcome: '保留原码流完成录屏编辑',
  scenario: '录屏剪辑',
  hard_constraints: ['不重新编码'],
  ...(operation_scopes === undefined ? {} : { operation_scopes }),
  soft_preferences: [],
  missing_information: [],
  clarity: 'clear',
  clarifying_question: '',
});
const payload = (operation_scopes, tool_id, evidence_ids) => ({
  requirement: requirement(operation_scopes),
  candidates: [{ tool_id, fit_level: 'strong', evidence_ids, uncertainty: '测试夹具：operation-scoped evidence。' }],
  insufficient_reason: null,
});
async function run(query, p) {
  const fixture = withValidIRForScopes(p, query);
  return matchNeed({ db, provider: fakeProvider(fixture), query });
}
async function withHttp(payloadValue) {
  const provider = fakeProvider(payloadValue);
  const matchService = {
    meta: { mode: 'test', provider: 'fake', model: 'fake-r2c01', configured: true },
    match: (query) => matchNeed({ db, provider: fakeProvider(withValidIRForScopes(payloadValue, query)), query }),
  };
  const server = createServer(createRequestHandler({ db, matchService }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    post: (need) => fetch(base + '/match', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ need }).toString(),
    }),
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

test('R2C01 definitions: canonical unchanged, appliesTo present on all no_reencode anchors', () => {
  assert.deepEqual(CONSTRAINT_VOCABULARY, ['免费', '开源', '跨平台', 'macOS', 'Windows', 'Linux', 'Android', 'iOS', 'Notebook', 'Python', 'SQL', '浏览器', '本地', '无需账号', '不重新编码', '开放格式', '多人协作']);
  assert.deepEqual(OPERATION_SCOPES, ['cut_trim', 'remux', 'merge', 'other', 'unknown']);
  const spec = CONSTRAINT_DEFINITIONS.find((s) => s.key === 'no_reencode');
  assert.equal(spec.canonical, '不重新编码');
  assert.deepEqual(spec.evidenceIds.map(({ evidenceId, toolId, appliesTo }) => ({ evidenceId, toolId, appliesTo })), [
    { evidenceId: 'cev-cb072760-2', toolId: 'losslesscut', appliesTo: ['remux'] },
    { evidenceId: 'cev-cb072760-6', toolId: 'losslesscut', appliesTo: ['cut_trim'] },
    { evidenceId: 'cev-cb072760-7', toolId: 'losslesscut', appliesTo: ['merge'] },
  ]);
  for (const anchor of spec.evidenceIds) {
    assert.equal(evidence(anchor.evidenceId).verification_status, 'verified');
    assert.equal(evidence(anchor.evidenceId).tool_id, anchor.toolId);
  }
  for (const s of CONSTRAINT_DEFINITIONS.filter((s) => s.evidenceIds && s.key !== 'no_reencode')) {
    assert.equal(s.evidenceIds.every((a) => a.appliesTo === undefined), true, s.key);
  }
});

test('R2C01 remux positive: cev-cb072760-2 passes only for remux', () => {
  assert.equal(checkHardConstraints(['不重新编码'], [evidence('cev-cb072760-2')], { operation_scopes: ['remux'] }).ok, true);
  assert.equal(checkHardConstraints(['只换封装'], [evidence('cev-cb072760-2')], { operation_scopes: ['remux'] }).ok, true);
  const rejected = checkHardConstraints(['不重新编码'], [evidence('cev-cb072760-2')], { operation_scopes: ['cut_trim'] });
  assert.equal(rejected.ok, false);
  assert.equal(rejected.reason, 'operation_scope_mismatch');
});

test('R2C01 cut_trim positive: direct official evidence passes only for cut_trim', () => {
  assert.equal(checkHardConstraints(['不重新编码'], [evidence('cev-cb072760-6')], { operation_scopes: ['cut_trim'] }).ok, true);
  assert.equal(checkHardConstraints(['不能转码'], [evidence('cev-cb072760-6')], { operation_scopes: ['cut_trim'] }).ok, true);
  const rejected = checkHardConstraints(['不重新编码'], [evidence('cev-cb072760-6')], { operation_scopes: ['remux'] });
  assert.equal(rejected.ok, false);
  assert.equal(rejected.reason, 'operation_scope_mismatch');
});

test('R2C01 merge positive and cross-operation negative: only merge evidence passes merge', () => {
  assert.equal(checkHardConstraints(['不重新编码'], [evidence('cev-cb072760-7')], { operation_scopes: ['merge'] }).ok, true);
  assert.equal(checkHardConstraints(['不重新编码'], [evidence('cev-cb072760-7')], { operation_scopes: ['cut_trim'] }).ok, false);
  assert.equal(checkHardConstraints(['不重新编码'], [evidence('cev-cb072760-6')], { operation_scopes: ['merge'] }).ok, false);
});

test('R2C01 missing/invalid/unknown operation_scope fails closed', () => {
  const ev = [evidence('cev-cb072760-2')];
  assert.equal(checkHardConstraints(['不重新编码'], ev).reason, 'operation_scope_missing');
  assert.equal(checkHardConstraints(['不重新编码'], ev, { operation_scopes: ['transcode'] }).reason, 'invalid_operation_scope');
  assert.equal(checkHardConstraints(['不重新编码'], ev, { operation_scopes: ['unknown'] }).reason, 'operation_scope_mismatch');
  assert.equal(checkHardConstraints(['不重新编码'], ev, { operation_scopes: ['other'] }).reason, 'operation_scope_mismatch');
  assert.equal(checkHardConstraints(['不重新编码'], [evidence('cev-cb072760-6')], { operation_scopes: ['other'] }).reason, 'operation_scope_mismatch');
});

test('R2C01 unverified or wrong-tool evidence remains rejected after scope match', () => {
  const ev = evidence('cev-cb072760-2');
  assert.equal(checkHardConstraints(['不重新编码'], [{ ...ev, verification_status: 'unverified' }], { operation_scopes: ['remux'] }).reason, 'no_evidence');
  assert.equal(checkHardConstraints(['不重新编码'], [{ ...ev, tool_id: 'handbrake' }], { operation_scopes: ['remux'] }).reason, 'no_evidence');
});

test('R2C01 keyword-only evidence is not an anchor (lossless / textual claims cannot substitute)', () => {
  assert.equal(checkHardConstraints(['不重新编码'], [evidence('cev-cb072760-1')], { operation_scopes: ['cut_trim'] }).reason, 'no_evidence');
  const fake = { ...evidence('cev-cb072760-1'), evidence_id: 'not-an-approved-anchor', claim: '免重新编码裁切', quote: 'cuts without re-encoding' };
  assert.equal(checkHardConstraints(['不重新编码'], [fake], { operation_scopes: ['cut_trim'] }).reason, 'no_evidence');
});

test('R2C01 operation_scopes do not affect other canonical constraints', () => {
  assert.equal(checkHardConstraints(['免费'], [evidence('cev-cb072760-4')]).ok, true);
  assert.equal(checkHardConstraints(['免费'], [evidence('cev-cb072760-4')], { operation_scopes: ['cut_trim'] }).ok, true);
  assert.equal(checkHardConstraints(['多人协作'], [evidence('ev-excalidraw-01')]).ok, true);
  assert.equal(checkHardConstraints(['多人协作'], [evidence('ev-excalidraw-01')], { operation_scopes: ['remux'] }).ok, true);
  assert.equal(checkHardConstraints(['免费'], [evidence('cev-cb072760-4')], { operation_scopes: ['transcode'] }).ok, true);
});

test('R2C01A shape validates operation_scopes; missing fails for no_reencode, non-no_reencode may omit', () => {
  assert.equal(validateModelShape(payload(undefined, 'losslesscut', ['cev-cb072760-2'])).ok, false);
  const valid = validateModelShape(payload(['remux'], 'losslesscut', ['cev-cb072760-2']));
  assert.equal(valid.ok, true);
  assert.deepEqual(valid.value.requirement.operation_scopes, ['remux']);
  assert.equal(validateModelShape(payload(['bogus'], 'losslesscut', ['cev-cb072760-2'])).ok, false);
  assert.equal(validateModelShape(payload(42, 'losslesscut', ['cev-cb072760-2'])).ok, false);
  assert.deepEqual(MATCH_OUTPUT_JSON_SCHEMA.properties.requirement.properties.operation_scopes.items.enum, [...OPERATION_SCOPES]);
  const nonNoReencode = payload(['remux'], 'losslesscut', ['cev-cb072760-2']);
  nonNoReencode.requirement.hard_constraints = [];
  delete nonNoReencode.requirement.operation_scopes;
  assert.equal(validateModelShape(nonNoReencode).ok, true);
});

test('R2C01 prompt carries controlled scope enum and operation-specific evidence requirement', () => {
  const sys = buildMatchMessages('测试', buildCatalog(db))[0].content;
  for (const scope of OPERATION_SCOPES) assert.ok(sys.includes(scope), scope);
  assert.ok(sys.includes('operation_scopes'));
  assert.ok(sys.includes('remux evidence does not prove cut_trim'));
  assert.ok(sys.includes('cut_trim'));
  assert.ok(sys.includes('Omit operation_scopes when 不重新编码 is not a hard constraint'));
});

test('R2C01 HTTP-equivalent matchNeed: cut_trim passes with direct anchor only', async () => {
  const r = await run('不重新编码地剪掉录屏头尾。', payload(['cut_trim'], 'losslesscut', ['cev-cb072760-6']));
  assert.deepEqual(r.candidates.map((c) => c.tool_id), ['losslesscut']);
  assert.deepEqual(r.requirement.operation_scopes, ['cut_trim']);
  assert.equal(r.rejected_count, 0);
});

test('R2C01 HTTP-equivalent matchNeed: remux passes and wrong evidence is rejected', async () => {
  const remux = await run('把 MKV 换封装成 MP4，不重新编码。', payload(['remux'], 'losslesscut', ['cev-cb072760-2']));
  assert.deepEqual(remux.candidates.map((c) => c.tool_id), ['losslesscut']);
  const wrong = await run('剪掉录屏头尾，不要重新编码。', payload(['cut_trim'], 'losslesscut', ['cev-cb072760-2']));
  assert.deepEqual(wrong.candidates, []);
  assert.equal(wrong.rejected_count, 1);
});

test('R2C01A missing operation_scopes is INVALID_SHAPE before matchNeed candidates', async () => {
  await assert.rejects(
    run('不重新编码地剪掉录屏头尾。', payload(undefined, 'losslesscut', ['cev-cb072760-2'])),
    (error) => error.name === 'ModelOutputError' && error.code === 'INVALID_SHAPE' && /operation_scopes/.test(error.message),
  );
  const direct = checkHardConstraints(['不重新编码'], [evidence('cev-cb072760-2')]);
  assert.equal(direct.ok, false);
  assert.equal(direct.reason, 'operation_scope_missing');
});

test('R2C01 new evidence is in the actual catalog; old evidence remains', () => {
  const cat = buildCatalog(db);
  const ids = cat.find((t) => t.tool_id === 'losslesscut').evidence.map((e) => e.evidence_id);
  for (const id of ['cev-cb072760-1', 'cev-cb072760-2', 'cev-cb072760-6', 'cev-cb072760-7', 'cev-cb072760-8']) assert.ok(ids.includes(id), id);
});

test('R2C01 real /match HTTP: cut_trim with direct anchor is recommended over HTTP', async () => {
  const h = await withHttp(payload(['cut_trim'], 'losslesscut', ['cev-cb072760-6']));
  try {
    const r = await h.post('不重新编码地剪掉录屏头尾。');
    const t = await r.text();
    assert.equal(r.status, 200);
    assert.match(t, /LosslessCut/);
    assert.match(t, /cev-cb072760-6/);
    assert.match(t, /推荐理由（仅由引用的证据支持）/);
  } finally { await h.close(); }
});

test('R2C01 real /match HTTP: cut_trim + remux anchor is rejected and renders no candidate', async () => {
  const h = await withHttp(payload(['cut_trim'], 'losslesscut', ['cev-cb072760-2']));
  try {
    const r = await h.post('不重新编码地剪掉录屏头尾。');
    const t = await r.text();
    assert.equal(r.status, 200);
    assert.match(t, /资料不足/);
    assert.doesNotMatch(t, /推荐理由（仅由引用的证据支持）/);
    assert.doesNotMatch(t, /Change the format \(remux\)/);
  } finally { await h.close(); }
});

test('R2C01 real /match HTTP: invalid operation_scopes fails shape validation with 422', async () => {
  const h = await withHttp(payload(['bogus'], 'losslesscut', ['cev-cb072760-6']));
  try {
    const r = await h.post('不重新编码地剪掉录屏头尾。');
    const t = await r.text();
    assert.equal(r.status, 422);
    assert.match(t, /无法完成匹配/);
    assert.doesNotMatch(t, /推荐理由（仅由引用的证据支持）/);
  } finally { await h.close(); }
});
