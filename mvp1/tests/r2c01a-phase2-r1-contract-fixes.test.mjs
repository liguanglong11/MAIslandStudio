import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { buildMatchMessages } from '../src/prompt.mjs';
import { MATCH_OUTPUT_JSON_SCHEMA } from '../src/match-output-schema.mjs';
import {
  isOperationIntentGateApplicable,
  validateModelShape,
} from '../src/output-validator.mjs';
import {
  OPERATION_INTENT_CONTRACT_ERROR_CODES,
  validateOperationIntentContract,
} from '../src/operation-intent-contract.mjs';
import { evaluateOperationIntent } from '../../mvp2/src/operation-intent.mjs';
import { matchNeed, validateNeed } from '../src/matcher.mjs';
import { freshDb, validOutput, fakeProvider } from './helpers.mjs';

const MATRIX = JSON.parse(fs.readFileSync(
  new URL('../../mvp2/acceptance/mvp2_2-r2-c01a-phase0-r3-operation-intent-v1-golden-matrix.json', import.meta.url),
  'utf8',
));
const GOLDEN = MATRIX.deterministic_evaluator_cases;
const byId = new Map(GOLDEN.map((entry) => [entry.case_id, entry]));
const D01 = byId.get('D01');
const D03 = byId.get('D03');
const clone = (value) => structuredClone(value);
const irOf = (entry) => ({ version: 1, mentions: clone(entry.mentions), relations: clone(entry.relations) });
const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const NORMAL_QUERY = '我想整理个人笔记';

function applicablePayload(ir = irOf(D01)) {
  const value = validOutput();
  value.requirement.task = '裁切视频';
  value.requirement.hard_constraints = ['不重新编码'];
  value.requirement.operation_scopes = ['cut_trim'];
  value.requirement.operation_intent = clone(ir);
  value.candidates = [{
    tool_id: 'losslesscut',
    fit_level: 'strong',
    evidence_ids: ['cev-cb072760-6'],
    uncertainty: '测试夹具：仅检查契约/旧 gate 路径。',
  }];
  return value;
}

test('Phase2-R1 P1-01 Prompt: base shape omits conditional IR; qualifying example is complete and matches the submission rule', () => {
  const system = buildMatchMessages('测试', [])[0].content;
  const baseStart = system.indexOf('Required output is one JSON object exactly in this shape:');
  const baseEnd = system.indexOf('The base shape above deliberately omits', baseStart);
  assert.ok(baseStart >= 0 && baseEnd > baseStart);
  const baseShape = system.slice(baseStart, baseEnd);
  assert.equal(baseShape.includes('operation_intent'), false, 'ordinary base shape must not show conditional IR as required');
  assert.ok(system.includes('The base shape above deliberately omits the conditional requirement.operation_intent field.'));
  assert.ok(system.includes('The server-side operationIntentRequired flag for this request is false.'));
  assert.ok(system.includes('If operationIntentRequired is true, add requirement.operation_intent IF AND ONLY IF clarity is "clear".'));
  assert.ok(system.includes('Do NOT use your own hard_constraints to decide whether the IR is required.'));
  assert.ok(system.includes('When it is true and clarity is "clear", you MUST include requirement.operation_intent; otherwise OMIT requirement.operation_intent entirely — never emit null, {}, or a placeholder.'));
  assert.ok(system.includes('Never decide applicability from your own hard_constraints.'));
  assert.ok(system.includes('Conditional OperationIntent IR v1'));
  assert.equal(system.includes('add requirement.operation_intent IF AND ONLY IF clarity is "clear" AND hard_constraints contains "不重新编码".'), false, 'old model-hard conditional must be gone');
  const requiredSystem = buildMatchMessages('测试', [], { operationIntentRequired: true })[0].content;
  assert.ok(requiredSystem.includes('The server-side operationIntentRequired flag for this request is true.'));

  const marker = 'requirement.operation_intent has this exact value:';
  const markerAt = system.indexOf(marker);
  assert.ok(markerAt >= 0);
  const line = system.slice(markerAt + marker.length).trimStart().split('\n')[0].trim();
  const example = JSON.parse(line);
  assert.deepEqual(example, irOf(D03), 'the conditional example must be the complete valid D03 IR');
  assert.equal(example.relations[0].kind, 'all_of');
  assert.equal(example.mentions.every((mention) => Object.keys(mention).sort().join(',') === 'end,id,quote,role,scope,start'), true);
  assert.equal(evaluateOperationIntent({ query: D03.query, gate_applicable: true, operation_intent: example }).status, 'resolved');

  assert.ok(system.includes('gate_applicable is a server-side caller input, not a model field: never output gate_applicable'));
  assert.ok(system.includes('do NOT include status, reason_code, authoritative, required_scopes, excluded_scopes or operation_intent_resolution'));
  assert.ok(system.includes('do not invent a mention just to fill the schema'));
  assert.ok(system.includes('If uncertain, express uncertainty'));
  assert.ok(system.includes('never convert them to all_of'));
  assert.ok(system.includes('never infer all_of merely because several scopes appear'));
});

test('Phase2-R1 P1-02 gate applicability is an explicit boolean with the existing server no_reencode predicate, never a model field', () => {
  const yes = [
    { clarity: 'clear', hard_constraints: ['不重新编码'] },
    { clarity: 'clear', hard_constraints: ['不能转码'] },
    { clarity: 'clear', hard_constraints: ['other', '不重新编码'] },
    { clarity: 'clear', hard_constraints: ['不重新编码'], gate_applicable: false },
    { clarity: 'clear', hard_constraints: ['不重新编码'], gate_applicable: true },
  ];
  for (const requirement of yes) assert.equal(isOperationIntentGateApplicable(requirement), true, JSON.stringify(requirement));
  const no = [
    { clarity: 'clear', hard_constraints: [] },
    { clarity: 'clear', hard_constraints: ['免费'] },
    { clarity: 'needs_clarification', hard_constraints: ['不重新编码'] },
    { clarity: 'clear', hard_constraints: '不重新编码' },
    { clarity: 'clear', hard_constraints: [], gate_applicable: true },
  ];
  for (const requirement of no) assert.equal(isOperationIntentGateApplicable(requirement), false, JSON.stringify(requirement));

  const payload = applicablePayload();
  const missingGateShape = validateModelShape(payload, { query: D01.query });
  assert.equal(missingGateShape.ok, false);
  assert.equal(missingGateShape.errors[0].code, OPERATION_INTENT_CONTRACT_ERROR_CODES.GATE_APPLICABLE_REQUIRED);
  const missingGateContract = validateOperationIntentContract(payload.requirement, { query: D01.query });
  assert.equal(missingGateContract.ok, false);
  assert.equal(missingGateContract.errors[0].code, OPERATION_INTENT_CONTRACT_ERROR_CODES.GATE_APPLICABLE_REQUIRED);

  const ignored = applicablePayload();
  ignored.requirement.operation_intent.mentions[0].quote = 'deliberately-wrong quote';
  const falseGate = validateOperationIntentContract(ignored.requirement, {
    query: D01.query,
    gate_applicable: false,
  });
  assert.equal(falseGate.ok, true, 'gate false must not structurally validate optional IR');
  assert.equal(falseGate.legacy_projection, null);
});

test('Phase2-R1 P1-02 ordinary requests: omitted, unexpected valid, and malformed IR all preserve the old result', async () => {
  const db = freshDb();
  try {
    const baseline = await matchNeed({ db, provider: fakeProvider(validOutput()), query: NORMAL_QUERY });
    assert.deepEqual(baseline.candidates.map((candidate) => candidate.tool_id), ['obsidian']);

    const unexpectedValid = validOutput();
    unexpectedValid.requirement.operation_intent = irOf(D01);
    assert.deepEqual(
      await matchNeed({ db, provider: fakeProvider(unexpectedValid), query: NORMAL_QUERY }),
      baseline,
      'gate=false unexpected valid IR must be ignored',
    );

    const unexpectedBroken = validOutput();
    unexpectedBroken.requirement.operation_intent = {
      version: 999,
      mentions: 'not-an-array',
      relations: null,
    };
    assert.deepEqual(
      await matchNeed({ db, provider: fakeProvider(unexpectedBroken), query: NORMAL_QUERY }),
      baseline,
      'gate=false malformed IR must not change the old behavior',
    );

    const modelAdvertisesGate = validOutput();
    modelAdvertisesGate.requirement.gate_applicable = true;
    modelAdvertisesGate.requirement.operation_intent = irOf(D01);
    assert.deepEqual(
      await matchNeed({ db, provider: fakeProvider(modelAdvertisesGate), query: NORMAL_QUERY }),
      baseline,
      'a model gate_applicable field cannot turn the gate on',
    );

    const falseGateShape = validateModelShape(unexpectedValid, { query: NORMAL_QUERY, gate_applicable: false });
    assert.equal(falseGateShape.ok, true);
    assert.equal(has(falseGateShape.value.requirement, 'operation_intent'), false);
    assert.equal(has(falseGateShape, 'operation_intent_validation'), false);
  } finally { db.close(); }
});

test('Phase2-R1 P1-02 applicable requests: valid IR passes, missing IR keeps old gate behavior, invalid IR is rejected; query stays original trimmed q', async () => {
  const db = freshDb();
  try {
    const payload = applicablePayload();
    assert.equal(isOperationIntentGateApplicable(payload.requirement), true);
    assert.equal(validateModelShape(payload, { query: D01.query, gate_applicable: true }).ok, true);
    const applicable = await matchNeed({ db, provider: fakeProvider(payload), query: D01.query });
    assert.deepEqual(applicable.requirement.operation_intent, irOf(D01));

    const padded = await matchNeed({ db, provider: fakeProvider(payload), query: `   ${D01.query}   ` });
    assert.deepEqual(padded.requirement.operation_intent, irOf(D01), 'validator/evaluator input must use the trimmed original q');

    const rewrittenTask = clone(payload);
    rewrittenTask.requirement.task = '模型改写后的 query，完全不是原文';
    assert.equal(validateModelShape(rewrittenTask, { query: D01.query, gate_applicable: true }).ok, true, 'model task rewrite must not become the quote source');

    const invalid = clone(payload);
    invalid.requirement.operation_intent.mentions[0].quote = 'wrong quote';
    assert.equal(validateModelShape(invalid, { query: D01.query, gate_applicable: true }).errors[0].code, 'QUOTE_MISMATCH');
    await assert.rejects(
      matchNeed({ db, provider: fakeProvider(invalid), query: D01.query }),
      (error) => error.code === 'INVALID_SHAPE' && /QUOTE_MISMATCH/.test(error.message),
    );

    const missing = clone(payload);
    delete missing.requirement.operation_intent;
    const missingContract = validateOperationIntentContract(missing.requirement, {
      query: D01.query,
      gate_applicable: true,
    });
    assert.equal(missingContract.ok, false);
    assert.equal(missingContract.errors[0].code, 'OPERATION_INTENT_MISSING');
    const requiredShape = validateModelShape(missing, { query: D01.query, gate_applicable: true, requireOperationIntent: true });
    assert.equal(requiredShape.ok, false, 'IR-05 gate-required missing IR must fail closed');
    assert.equal(requiredShape.errors[0].code, 'OPERATION_INTENT_MISSING');
    await assert.rejects(matchNeed({ db, provider: fakeProvider(missing), query: D01.query }), (error) =>
      error.code === 'INVALID_SHAPE' && /OPERATION_INTENT_MISSING/.test(error.message)
      && error.ir05?.gate_decision === 'GATE_REQUIRED' && error.ir05?.phase1_evaluator_called === 0);

    const modelSaysNoGate = clone(payload);
    modelSaysNoGate.requirement.gate_applicable = false;
    const rejected = validateModelShape(modelSaysNoGate, { query: D01.query, gate_applicable: true });
    assert.equal(rejected.ok, false);
    assert.equal(rejected.errors[0].code, OPERATION_INTENT_CONTRACT_ERROR_CODES.SELF_REPORTED_SERVER_FIELD, 'model cannot switch off applicability');

    const modelSaysNoGateInIR = clone(payload);
    modelSaysNoGateInIR.requirement.operation_intent.gate_applicable = false;
    assert.equal(validateModelShape(modelSaysNoGateInIR, { query: D01.query, gate_applicable: true }).ok, false, 'model IR cannot carry gate_applicable');
  } finally { db.close(); }
});

test('Phase2-R1 P1-02 production isolation: no Phase1 evaluator call in matcher/validator path; explicit q+gate args are wired', () => {
  for (const file of ['../src/matcher.mjs', '../src/output-validator.mjs', '../src/operation-intent-contract.mjs']) {
    const source = fs.readFileSync(new URL(file, import.meta.url), 'utf8');
    assert.equal(/\bevaluateOperationIntent\s*\(/.test(source), false, `${file} must not call Phase1 evaluateOperationIntent`);
  }
  const matcher = fs.readFileSync(new URL('../src/matcher.mjs', import.meta.url), 'utf8');
  assert.equal(matcher.includes('../../mvp2/src/operation-intent.mjs'), false);
  assert.equal(matcher.includes('isOperationIntentGateApplicable'), false, 'old model-derived predicate must no longer gate production');
  assert.ok(matcher.includes('decideHybridGate(rawSignal, hardState)'));
  assert.ok(matcher.includes('validateModelShape(parsed, { query: q, gate_applicable: false })'));
  assert.ok(matcher.includes('validateModelShape(parsed, { query: q, gate_applicable: true, requireOperationIntent: true })'));
  assert.ok(matcher.includes('evaluateAuthorizedOperationIntent'));
  const adapter = fs.readFileSync(new URL('../src/ir05-authoritative-evaluator.mjs', import.meta.url), 'utf8');
  assert.equal((adapter.match(/evaluateOperationIntent\s*\(/g) || []).length, 1, 'only adapter may call Phase1 evaluator');
});

test('Phase2-R1 P2-01 quote maxLength 1500 is grounded in the accepted query length ceiling, not an invented limit', () => {
  const quote = MATCH_OUTPUT_JSON_SCHEMA.properties.requirement.properties.operation_intent
    .properties.mentions.items.properties.quote;
  assert.equal(quote.type, 'string');
  assert.equal(quote.minLength, 1);
  assert.equal(quote.maxLength, 1500, 'only the accepted request ceiling is retained; no new numeric limit is added');
  assert.equal(validateNeed('字'.repeat(1500)).length, 1500);
  assert.throws(
    () => validateNeed('字'.repeat(1501)),
    (error) => error.name === 'MatchInputError' && error.code === 'BAD_INPUT' && /1500/.test(error.message),
  );
  assert.equal(validateNeed('  你好吗  '), '你好吗');
});

test('Phase2-R1 P2-02 baseline evidence: historical anchors + explicit Phase4A-1 superseded hashes', () => {
  const evidenceUrl = new URL('../../mvp2/acceptance/mvp2_2-r2-c01a-phase2-r1-baseline-evidence.json', import.meta.url);
  const evidence = JSON.parse(fs.readFileSync(evidenceUrl, 'utf8'));
  assert.equal(evidence.phase2_commit, '7d80074b59c42273d02a4204a1b4a78fa30a1395');
  assert.equal(evidence.files.length, 5);
  const sha256 = (buffer) => createHash('sha256').update(buffer).digest('hex');
  // IR-05 Phase4A-1 (and its minimal FIX-01 follow-up) intentionally replaces
  // exactly these three Phase2-R1 file contents. The two untouched files still
  // assert their historical hashes.
  const phase4a1Final = {
    'mvp1/src/output-validator.mjs': '715c01e405aaca231e5e71d764962a7b8ebae926364b92fd2461e498210bf7e6',
    'mvp1/src/prompt.mjs': '02ba6cc67b33b95cced4b633ac3cd8781eca93f01a496c532e7158272542b55c',
    'mvp1/src/matcher.mjs': '53bd3df50c4dfe0969cba62957c43330f9baf08d5f5e27a20d00f4c2a789d886',
  };
  for (const file of evidence.files) {
    const current = sha256(fs.readFileSync(new URL(`../../${file.path}`, import.meta.url)));
    if (Object.hasOwn(phase4a1Final, file.path)) {
      assert.equal(current, phase4a1Final[file.path], `${file.path} Phase4A-1 hash`);
      assert.notEqual(current, file.phase2_r1_final.sha256, `${file.path} must change for IR-05`);
    } else {
      assert.equal(current, file.phase2_r1_final.sha256, `${file.path} Phase2-R1 hash`);
    }
    if (file.phase2_before.sha256 === null) {
      assert.equal(file.phase2_before.state, 'ABSENT_BEFORE_PHASE2_NEW_FILE');
    } else {
      assert.equal(file.phase2_before.hash_matches_pre_phase2_record, true, file.path);
      const anchor = file.phase2_before.anchor;
      const anchorLines = fs.readFileSync(new URL(`../../${anchor.file}`, import.meta.url), 'utf8').split('\n');
      assert.ok(anchorLines[anchor.line - 1].includes(file.phase2_before.sha256), `${file.path} baseline hash anchor`);
    }
  }
  for (const anchorFile of evidence.baseline_recovery.anchor_files) {
    assert.equal(
      sha256(fs.readFileSync(new URL(`../../${anchorFile.path}`, import.meta.url))),
      anchorFile.sha256,
      anchorFile.path,
    );
  }
  assert.match(evidence.baseline_recovery.trust_boundary, /BASELINE_NOT_INDEPENDENTLY_REPRODUCIBLE/);
});
