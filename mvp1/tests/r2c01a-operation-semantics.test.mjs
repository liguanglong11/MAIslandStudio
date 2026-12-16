// R2-C-01A: raw-query operation-intent consistency (C1), operation-scopes sets
// (A), and final candidate evidence minimization (D).  All DB access is the
// current database opened read-only; the HTTP fixtures use the real handler
// with a fake model provider and never call a network model.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { createServer } from 'node:http';
import { fakeProvider, withValidIRForScopes } from './helpers.mjs';
import { matchNeed } from '../src/matcher.mjs';
import { checkHardConstraints } from '../src/constraint-check.mjs';
import { CONSTRAINT_DEFINITIONS, CONSTRAINT_VOCABULARY, OPERATION_SCOPES } from '../src/constraint-definitions.mjs';
import { deriveOperationIntent, evaluateOperationIntentGate } from '../src/operation-intent.mjs';
import { validateModelShape } from '../src/output-validator.mjs';
import { createRequestHandler } from '../../mvp0/src/app.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const db = new DatabaseSync(process.env.MVP0_DB_PATH || path.join(ROOT, '.data/mvp0.sqlite'), { readOnly: true });
after(() => db.close());
const evidence = (id) => db.prepare('SELECT * FROM evidence WHERE evidence_id = ?').get(id);

const Q_CUT = '不重新编码地剪掉录屏头尾。';
const Q_REMUX = '把 MKV 换封装成 MP4，不重新编码。';
const Q_COMPOUND = '先裁切头尾，再和另一段合并，整个过程都不能重新编码。';
const Q_AMBIG = '不重新编码处理这个视频，裁切或者合并都行。';
const Q_NO_OPERATION = '这个视频不能重新编码，帮我处理一下。';

const requirement = (scopes, over = {}) => ({
  task: 'R2-C-01A 语义一致性测试',
  desired_outcome: '在指定操作范围内不重新编码',
  scenario: '本地视频处理',
  hard_constraints: ['不重新编码'],
  ...(scopes === undefined ? {} : { operation_scopes: scopes }),
  soft_preferences: [],
  missing_information: [],
  clarity: 'clear',
  clarifying_question: '',
  ...over,
});
const candidate = (tool_id, evidence_ids) => ({
  tool_id, fit_level: 'strong', evidence_ids, uncertainty: '测试夹具：仅验证本级语义门。',
});
const payload = (scopes, evidence_ids, over = {}, candidates = undefined) => ({
  requirement: requirement(scopes, over),
  candidates: candidates ?? [candidate('losslesscut', evidence_ids)],
  insufficient_reason: null,
});
async function run(query, p) {
  const fixture = withValidIRForScopes(p, query);
  return matchNeed({ db, provider: fakeProvider(fixture), query });
}
async function withHttp(p) {
  const provider = fakeProvider(p);
  const matchService = {
    meta: { mode: 'test', provider: 'fake', model: 'fake-r2c01a', configured: true },
    match: (query) => matchNeed({ db, provider: fakeProvider(withValidIRForScopes(p, query)), query }),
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

test('R2C01A A1 raw intent: clear single operations and a compound set are derived', () => {
  assert.deepEqual(deriveOperationIntent(Q_CUT), { kind: 'known', scopes: ['cut_trim'] });
  assert.deepEqual(deriveOperationIntent(Q_REMUX), { kind: 'known', scopes: ['remux'] });
  assert.deepEqual(deriveOperationIntent('两个 MP4 合并成一个，不要重新编码。'), { kind: 'known', scopes: ['merge'] });
  assert.deepEqual(deriveOperationIntent(Q_COMPOUND), { kind: 'known', scopes: ['cut_trim', 'merge'] });
});

test('R2C01A A2 raw intent: disjunction, condition, uncovered operation and no operation are ambiguous; pure negation is resolved separately', async () => {
  const ambiguous = [
    Q_AMBIG,
    '如果可以的话，不重新编码地裁切并合并。',
    '给视频加字幕，不重新编码。',
    Q_NO_OPERATION,
  ];
  for (const q of ambiguous) {
    assert.equal(deriveOperationIntent(q).kind, 'ambiguous', q);
    const r = await run(q, payload(['cut_trim'], ['cev-cb072760-6']));
    assert.equal(r.requirement.clarity, 'needs_clarification', q);
    assert.deepEqual(r.candidates, [], q);
  }
});

test('R2C01A A3 gate uses raw q, not model-generated task/summary', async () => {
  const p = payload(['cut_trim'], ['cev-cb072760-6'], {
    task: '用户要求裁切',
    desired_outcome: '裁切录屏',
  });
  const r = await run(Q_AMBIG, p);
  assert.equal(r.requirement.clarity, 'needs_clarification');
  assert.deepEqual(r.candidates, []);
  assert.match(r.requirement.clarifying_question, /操作范围/);
});

test('R2C01A A4 P1-01 both mismatch directions reject before candidate grounding', async () => {
  const one = await run(Q_CUT, payload(['remux'], ['cev-cb072760-2']));
  assert.equal(one.requirement.clarity, 'needs_clarification');
  assert.deepEqual(one.candidates, []);
  assert.match(one.requirement.clarifying_question, /裁切/);
  assert.match(one.requirement.clarifying_question, /更换封装/);
  assert.equal(one.rejected_count, 1);

  const two = await run(Q_REMUX, payload(['cut_trim'], ['cev-cb072760-6']));
  assert.equal(two.requirement.clarity, 'needs_clarification');
  assert.deepEqual(two.candidates, []);
  assert.match(two.requirement.clarifying_question, /更换封装/);
  assert.equal(two.rejected_count, 1);
});

test('R2C01A A5 P1-02 incomplete compound set rejects for either missing member', async () => {
  for (const scopes of [['cut_trim'], ['merge']]) {
    const r = await run(Q_COMPOUND, payload(scopes, scopes[0] === 'cut_trim' ? ['cev-cb072760-6'] : ['cev-cb072760-7']));
    assert.equal(r.requirement.clarity, 'needs_clarification', scopes.join('+'));
    assert.deepEqual(r.candidates, [], scopes.join('+'));
    assert.match(r.requirement.clarifying_question, /裁切|合并/);
  }
});

test('R2C01A A6 complete compound set passes only when every scope has its anchored evidence', async () => {
  const ok = await run(Q_COMPOUND, payload(['cut_trim', 'merge'], ['cev-cb072760-6', 'cev-cb072760-7']));
  assert.equal(ok.requirement.clarity, 'clear');
  assert.deepEqual(ok.candidates.map((c) => c.tool_id), ['losslesscut']);
  assert.deepEqual(ok.candidates[0].evidence.map((e) => e.evidence_id), ['cev-cb072760-6', 'cev-cb072760-7']);
  assert.equal(ok.rejected_count, 0);

  const unordered = await run(Q_COMPOUND, payload(['merge', 'cut_trim'], ['cev-cb072760-7', 'cev-cb072760-6']));
  assert.deepEqual(unordered.candidates.map((c) => c.tool_id), ['losslesscut']);
  assert.deepEqual(unordered.requirement.operation_scopes, ['cut_trim', 'merge']);

  const missing = await run(Q_COMPOUND, payload(['cut_trim', 'merge'], ['cev-cb072760-6']));
  assert.equal(missing.requirement.clarity, 'clear');
  assert.deepEqual(missing.candidates, []);
  assert.equal(missing.rejected_count, 1);
  assert.equal(missing.requirement.clarifying_question, '');
});

test('R2C01A A7 required-scope evidence is universal, not existential', () => {
  const ev6 = evidence('cev-cb072760-6');
  const ev7 = evidence('cev-cb072760-7');
  assert.equal(checkHardConstraints(['不重新编码'], [ev6, ev7], { operation_scopes: ['cut_trim', 'merge'] }).ok, true);
  const lack = checkHardConstraints(['不重新编码'], [ev6], { operation_scopes: ['cut_trim', 'merge'] });
  assert.equal(lack.ok, false);
  assert.deepEqual(lack.missingScopes, ['merge']);
  assert.equal(checkHardConstraints(['不重新编码'], [ev7], { operation_scopes: ['cut_trim', 'merge'] }).ok, false);
});

test('R2C01A A8 P2-01 final evidence and reason exclude an off-scope anchor', async () => {
  const cut = evidence('cev-cb072760-6');
  const remux = evidence('cev-cb072760-2');
  const r = await run(Q_CUT, payload(['cut_trim'], ['cev-cb072760-2', 'cev-cb072760-6']));
  assert.equal(r.requirement.clarity, 'clear');
  assert.equal(r.candidates.length, 1);
  assert.deepEqual(r.candidates[0].evidence.map((e) => e.evidence_id), ['cev-cb072760-6']);
  assert.ok(r.candidates[0].reason.includes(cut.claim));
  assert.equal(r.candidates[0].reason.includes(remux.claim), false);
  assert.equal(r.candidates[0].reason.includes(remux.quote), false);
  assert.equal(JSON.stringify(r).includes('cev-cb072760-2'), false);

  // If the remaining allowed evidence cannot cover every required operation,
  // the candidate must be rejected rather than accepted from partial proof.
  const afterFilter = await run(Q_COMPOUND, payload(['cut_trim', 'merge'], ['cev-cb072760-2', 'cev-cb072760-6']));
  assert.equal(afterFilter.requirement.clarity, 'clear');
  assert.deepEqual(afterFilter.candidates, []);
  assert.equal(afterFilter.rejected_count, 1);
});

test('R2C01A A9 correct operation evidence alone passes (regression cut path)', async () => {
  const r = await run(Q_CUT, payload(['cut_trim'], ['cev-cb072760-6']));
  assert.equal(r.requirement.clarity, 'clear');
  assert.deepEqual(r.candidates.map((c) => c.tool_id), ['losslesscut']);
  assert.deepEqual(r.candidates[0].evidence.map((e) => e.evidence_id), ['cev-cb072760-6']);
  assert.equal(r.rejected_count, 0);
});

test('R2C01A A10 shape: missing/null/empty/invalid/duplicate/unknown-mixed operation_scopes reject', async () => {
  const make = (scopes) => {
    const p = payload(scopes, ['cev-cb072760-6']);
    return p;
  };
  for (const p of [make(undefined), make(null), make([]), make(['bogus']), make(['cut_trim', 'cut_trim']), make(['cut_trim', 'unknown']), make(42)]) {
    assert.equal(validateModelShape(p).ok, false);
    await assert.rejects(run(Q_CUT, p), (e) => e.code === 'INVALID_SHAPE');
  }
  assert.equal(validateModelShape(payload(['cut_trim'], ['cev-cb072760-6'])).ok, true);
  assert.equal(validateModelShape(payload(['unknown'], ['cev-cb072760-6'])).ok, true);
  const aliasMissing = payload(undefined, ['cev-cb072760-6']);
  aliasMissing.requirement.hard_constraints = ['不能转码'];
  assert.equal(validateModelShape(aliasMissing).ok, false);
  const noReencodeFree = payload(['cut_trim'], ['cev-cb072760-6']);
  noReencodeFree.requirement.hard_constraints = [];
  delete noReencodeFree.requirement.operation_scopes;
  assert.equal(validateModelShape(noReencodeFree).ok, true);
});

test('R2C01A A11 legacy scalar normalizes to singleton and conflicts are rejected', async () => {
  const legacy = payload(undefined, ['cev-cb072760-6']);
  legacy.requirement.operation_scope = 'cut_trim';
  const shape = validateModelShape(legacy);
  assert.equal(shape.ok, true);
  assert.deepEqual(shape.value.requirement.operation_scopes, ['cut_trim']);
  const r = await run(Q_CUT, legacy);
  assert.deepEqual(r.candidates.map((c) => c.tool_id), ['losslesscut']);
  assert.deepEqual(r.requirement.operation_scopes, ['cut_trim']);

  const bothSame = payload(['cut_trim'], ['cev-cb072760-6']);
  bothSame.requirement.operation_scope = 'cut_trim';
  assert.equal(validateModelShape(bothSame).ok, true);
  assert.deepEqual(validateModelShape(bothSame).value.requirement.operation_scopes, ['cut_trim']);

  const conflict = payload(['cut_trim'], ['cev-cb072760-6']);
  conflict.requirement.operation_scope = 'remux';
  assert.equal(validateModelShape(conflict).ok, false);
  await assert.rejects(run(Q_CUT, conflict), (e) => e.code === 'INVALID_SHAPE');
});

test('R2C01A A12 legacy scalar cannot bypass the raw-query gate', async () => {
  const legacy = payload(undefined, ['cev-cb072760-2']);
  legacy.requirement.operation_scope = 'remux';
  const r = await run(Q_CUT, legacy);
  assert.equal(r.requirement.clarity, 'needs_clarification');
  assert.deepEqual(r.candidates, []);
});

test('R2C01A A13 real /match HTTP: wrong valid scope yields no candidate and a clarification', async () => {
  const h = await withHttp(payload(['remux'], ['cev-cb072760-2']));
  try {
    const r = await h.post(Q_CUT);
    const t = await r.text();
    assert.equal(r.status, 200);
    assert.equal(t.includes('推荐理由（仅由引用的证据支持）'), false);
    assert.match(t, /请确认你实际需要的全部操作/);
    assert.match(t, /裁切/);
  } finally { await h.close(); }
});

test('R2C01A A14 real /match HTTP: complete compound scopes show both required evidence', async () => {
  const h = await withHttp(payload(['cut_trim', 'merge'], ['cev-cb072760-6', 'cev-cb072760-7']));
  try {
    const r = await h.post(Q_COMPOUND);
    const t = await r.text();
    assert.equal(r.status, 200);
    assert.match(t, /LosslessCut/);
    assert.match(t, /cev-cb072760-6/);
    assert.match(t, /cev-cb072760-7/);
    assert.match(t, /推荐理由（仅由引用的证据支持）/);
  } finally { await h.close(); }
});

test('R2C01A A15 previous E2E-03/04/09 queries still derive cut_trim and pass with the direct anchor', async () => {
  const oldCases = [
    '我只想把录屏视频开头和结尾的多余部分剪掉，不想重新编码，也不要降低画质。',
    '我只想把录屏开头和结尾剪掉，不能转码，要保留原视频码流。',
    '必须免费，并且不重新编码地剪掉录屏头尾。',
  ];
  for (const q of oldCases) {
    assert.deepEqual(deriveOperationIntent(q), { kind: 'known', scopes: ['cut_trim'] }, q);
    const freeCase = q.includes('必须免费');
    const p = payload(['cut_trim'], freeCase ? ['cev-cb072760-6', 'cev-cb072760-4'] : ['cev-cb072760-6']);
    p.requirement.hard_constraints = freeCase ? ['免费', '不重新编码'] : ['不重新编码'];
    const r = await run(q, p);
    assert.deepEqual(r.candidates.map((c) => c.tool_id), ['losslesscut'], q);
  }
});

test('R2C01A A16 other 16 canonical support sets and Excalidraw anchors are unchanged', () => {
  assert.deepEqual(CONSTRAINT_VOCABULARY, ['免费', '开源', '跨平台', 'macOS', 'Windows', 'Linux', 'Android', 'iOS', 'Notebook', 'Python', 'SQL', '浏览器', '本地', '无需账号', '不重新编码', '开放格式', '多人协作']);
  const expected = {
    '免费': ['7zip', 'audacity', 'firefox', 'gimp', 'git', 'handbrake', 'inkscape', 'krita', 'libreoffice', 'localsend', 'losslesscut', 'mermaid', 'obs-studio', 'obsidian', 'python', 'stirling-pdf', 'vlc'],
    '开源': ['7zip', 'audacity', 'excalidraw', 'gimp', 'git', 'handbrake', 'inkscape', 'krita', 'libreoffice', 'localsend', 'mermaid', 'obs-studio', 'postgresql', 'python', 'stirling-pdf', 'vlc', 'vscode'],
    '跨平台': ['gimp', 'handbrake', 'vlc'],
    'macOS': ['gimp', 'inkscape', 'krita', 'localsend', 'losslesscut', 'stirling-pdf', 'vscode'],
    'Windows': ['gimp', 'handbrake', 'inkscape', 'krita', 'localsend', 'losslesscut', 'stirling-pdf', 'vscode'],
    'Linux': ['gimp', 'handbrake', 'inkscape', 'krita', 'localsend', 'losslesscut', 'stirling-pdf', 'vscode'],
    'Android': ['localsend'], 'iOS': ['localsend'], 'Notebook': ['jupyterlab'], 'Python': ['python'],
    'SQL': ['postgresql'], '浏览器': ['firefox', 'jupyterlab', 'mermaid', 'stirling-pdf'], '本地': ['localsend'],
    '无需账号': ['localsend'], '开放格式': ['obsidian'], '多人协作': ['excalidraw'],
  };
  const all = db.prepare('SELECT * FROM evidence WHERE tool_id IS NOT NULL').all();
  const tools = db.prepare('SELECT id FROM tools ORDER BY id').all().map((r) => r.id);
  for (const [constraint, expectedTools] of Object.entries(expected)) {
    const actual = tools.filter((id) => checkHardConstraints([constraint], all.filter((e) => e.tool_id === id)).ok);
    assert.deepEqual(actual, expectedTools, constraint);
  }
  const collab = CONSTRAINT_DEFINITIONS.find((s) => s.key === 'multi_user_collaboration');
  assert.deepEqual(collab.evidenceIds, [
    { evidenceId: 'ev-excalidraw-01', toolId: 'excalidraw' },
    { evidenceId: 'ev-excalidraw-02', toolId: 'excalidraw' },
  ]);
});

test('R2C01A A17 eval runner passes result operation_scopes into checkHardConstraints', () => {
  const src = fs.readFileSync(path.join(ROOT, 'mvp1/eval/run.mjs'), 'utf8');
  assert.match(src, /checkHardConstraints\(q\.hard_constraints, c\.evidence \|\| \[\], \{ operation_scopes: r\.requirement\.operation_scopes \|\| \[\] \}\)/);
  assert.equal(/checkHardConstraints\(q\.hard_constraints, c\.evidence \|\| \[\]\)/.test(src), false);
});

test('R2C01A A18 unchanged single-operation positives: cut, remux and merge with their own anchors', async () => {
  const cut = await run(Q_CUT, payload(['cut_trim'], ['cev-cb072760-6']));
  const remux = await run(Q_REMUX, payload(['remux'], ['cev-cb072760-2']));
  const merge = await run('两个 MP4 合并成一个，不重新编码。', payload(['merge'], ['cev-cb072760-7']));
  for (const r of [cut, remux, merge]) assert.deepEqual(r.candidates.map((c) => c.tool_id), ['losslesscut']);
});

test('R2C01A A19 unknown/other cannot satisfy no_reencode and missing context fails closed', () => {
  const ev6 = evidence('cev-cb072760-6');
  assert.equal(checkHardConstraints(['不重新编码'], [ev6], { operation_scopes: ['unknown'] }).ok, false);
  assert.equal(checkHardConstraints(['不重新编码'], [ev6], { operation_scopes: ['other'] }).ok, false);
  assert.equal(checkHardConstraints(['不重新编码'], [ev6]).reason, 'operation_scope_missing');
  assert.equal(checkHardConstraints(['不重新编码'], [ev6], { operation_scopes: [] }).reason, 'invalid_operation_scope');
  assert.equal(checkHardConstraints(['不重新编码'], [ev6], { operation_scopes: ['cut_trim', 'cut_trim'] }).reason, 'invalid_operation_scope');
});

test('R2C01A A20 old DeepSeek E2E-03/04/09 artifacts replay through the new array gate', async () => {
  const artifact = JSON.parse(fs.readFileSync(path.join(
    ROOT, 'mvp2/acceptance/mvp2_2-r2-c01-losslesscut-operation-scoped-evidence-implementation.json',
  ), 'utf8'));
  const cases = artifact.test_results.real_http_e2e.all_cases.filter((c) =>
    ['E2E-03', 'E2E-04', 'E2E-09'].includes(c.id));
  assert.equal(cases.length, 3);
  for (const c of cases) {
    const req = { ...c.requirement, operation_scopes: [c.requirement.operation_scope] };
    delete req.operation_scope;
    const p = { requirement: req, candidates: c.candidates, insufficient_reason: null };
    const r = await run(c.query, p);
    assert.deepEqual(r.candidates.map((x) => x.tool_id), c.candidates.map((x) => x.tool_id), c.id);
    assert.deepEqual(r.candidates.flatMap((x) => x.evidence.map((e) => e.evidence_id)),
      c.candidates.flatMap((x) => x.evidence_ids), c.id);
  }
});
