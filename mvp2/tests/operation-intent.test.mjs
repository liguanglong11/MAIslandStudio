import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluateOperationIntent } from '../src/operation-intent.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MATRIX_PATH = path.resolve(HERE, '../acceptance/mvp2_2-r2-c01a-phase0-r3-operation-intent-v1-golden-matrix.json');
const matrix = JSON.parse(fs.readFileSync(MATRIX_PATH, 'utf8'));
const CASES = matrix.deterministic_evaluator_cases;
const byId = new Map(CASES.map((entry) => [entry.case_id, entry]));
const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const clone = (value) => JSON.parse(JSON.stringify(value));

const SPEC_SUPPORTED_SCOPES = ['cut_trim', 'remux', 'merge'];
const RESULT_KEYS = [
  'authoritative',
  'excluded_scopes',
  'reason_code',
  'required_scopes',
  'status',
  'version',
];

// R3 deterministic runner data has no wrapper field saying "operation_intent is
// absent": D38 and D39 both carry mentions:[] and relations:[].  The only
// frozen semantic discriminator is the explicit case category "IR missing"
// (D38) versus "empty mentions" (D39), plus L09's explicit
// operation_intent_present:false.  We therefore map human-labelled input
// metadata to the evaluator API; we never inspect expected_* fields to build an
// input and never branch on case_id.
function toInput(c) {
  const gateApplicable = c.gate_applicability?.unit_route !== 'not_applicable';
  const input = { query: c.query, gate_applicable: gateApplicable };
  if (gateApplicable && c.category !== 'IR missing' && c.operation_intent_present !== false) {
    input.operation_intent = {
      version: 1,
      mentions: clone(c.mentions),
      relations: clone(c.relations),
    };
  }
  if (hasOwn(c, 'legacy_operation_scope')) input.legacy_operation_scope = c.legacy_operation_scope;
  if (hasOwn(c, 'legacy_operation_scopes')) input.legacy_operation_scopes = clone(c.legacy_operation_scopes);
  return input;
}

function expectedExcludedScopes(c) {
  if (c.expected_resolution_status !== 'resolved') return [];
  if (Array.isArray(c.expected_excluded_scopes)) return [...c.expected_excluded_scopes];
  // The R3 Matrix explicitly names expected_operation_scopes for all 91 but
  // only lists expected_excluded_scopes on the 18 L fixtures.  For the other
  // resolved cases the frozen role labels in mentions are the other expected
  // source; apply the frozen canonical supported order.
  return SPEC_SUPPORTED_SCOPES.filter((scope) =>
    c.mentions.some((mention) => mention.role === 'excluded' && mention.scope === scope));
}

function expectedFromCase(c) {
  const status = c.expected_resolution_status;
  const required = status === 'resolved' ? [...c.expected_operation_scopes] : [];
  return {
    version: 1,
    status,
    reason_code: c.expected_reason_code,
    authoritative: status === 'resolved',
    required_scopes: required,
    excluded_scopes: expectedExcludedScopes(c),
  };
}

function expectInvalidReason(result, reasonCode) {
  assert.equal(result.status, 'invalid');
  assert.equal(result.reason_code, reasonCode);
  assert.equal(result.authoritative, false);
  assert.deepEqual(result.required_scopes, []);
  assert.deepEqual(result.excluded_scopes, []);
}

function deepFreeze(value) {
  if (value !== null && typeof value === 'object') {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

test('Phase1 Golden Matrix: all 91 deterministic cases match the complete frozen contract', () => {
  assert.equal(CASES.length, 91);
  assert.equal(new Set(CASES.map((entry) => entry.case_id)).size, 91);
  const counts = {};
  const seen = new Set();

  for (const c of CASES) {
    seen.add(c.case_id);
    counts[c.expected_resolution_status] = (counts[c.expected_resolution_status] ?? 0) + 1;
    const actual = evaluateOperationIntent(toInput(c));
    const expected = expectedFromCase(c);
    assert.deepEqual(actual, expected, c.case_id);
    assert.deepEqual(Object.keys(actual).sort(), RESULT_KEYS, `${c.case_id} result keys`);
    assert.equal(actual.authoritative, c.expected_resolution_status === 'resolved', `${c.case_id} authority`);
    // allow_groundModelOutput is golden test metadata, not an output field.
    // Resolved lets the gate proceed; NOT_APPLICABLE leaves the existing path untouched.
    assert.equal(c.allow_groundModelOutput, actual.status === 'resolved' || actual.status === 'not_applicable', `${c.case_id} allowed-path`);
    if (actual.status !== 'resolved') {
      assert.deepEqual(actual.required_scopes, [], `${c.case_id} required cleared`);
      assert.deepEqual(actual.excluded_scopes, [], `${c.case_id} excluded cleared`);
      assert.equal(actual.authoritative, false, `${c.case_id} authority cleared`);
    }
    if (hasOwn(c, 'expected_required_scopes')) {
      assert.deepEqual(actual.required_scopes, c.expected_required_scopes, `${c.case_id} required scopes`);
    }
    if (hasOwn(c, 'expected_authoritative')) {
      assert.equal(actual.authoritative, c.expected_authoritative, `${c.case_id} expected authority`);
    }
    if (actual.status !== 'not_applicable') {
      assert.deepEqual(actual.required_scopes, c.expected_operation_scopes ?? [], `${c.case_id} operation scopes projection`);
    } else {
      // NOT_APPLICABLE is the only case whose golden expected_operation_scopes
      // is null: the new gate does not rewrite requirement.operation_scopes.
      assert.equal(c.expected_operation_scopes, null, `${c.case_id} NOT_APPLICABLE metadata`);
      assert.deepEqual(actual.required_scopes, []);
    }
  }

  assert.equal(seen.size, 91);
  assert.deepEqual(counts, {
    resolved: 29,
    needs_clarification: 25,
    unsupported: 16,
    invalid: 20,
    not_applicable: 1,
  });
});

test('property: quote comparison is exact raw q.slice; no trim, case folding or Unicode normalization', () => {
  const upper = toInput(byId.get('D50'));
  assert.equal(upper.query.slice(0, 4), 'Trim');
  upper.operation_intent.mentions[0].quote = 'trim';
  expectInvalidReason(evaluateOperationIntent(upper), 'QUOTE_MISMATCH');

  const trailing = toInput(byId.get('D01'));
  trailing.operation_intent.mentions[0].quote = '裁切 ';
  expectInvalidReason(evaluateOperationIntent(trailing), 'QUOTE_MISMATCH');

  const composed = toInput(byId.get('D49'));
  assert.equal(composed.query.slice(0, 2), 'e\u0301');
  composed.operation_intent.mentions[0].quote = '\u00e9';
  expectInvalidReason(evaluateOperationIntent(composed), 'QUOTE_MISMATCH');
});

test('property: UTF-16 offsets and extended grapheme boundaries use the raw string', () => {
  const emoji = byId.get('D29');
  assert.equal(emoji.query.slice(2, 4), '🎬');
  assert.equal(emoji.query.length, 7);
  expectInvalidReason(evaluateOperationIntent(toInput(emoji)), 'OFFSET_BOUNDARY_INVALID');

  const combining = toInput(byId.get('D49'));
  assert.equal(combining.query.slice(0, 2), 'e\u0301');
  assert.equal(evaluateOperationIntent(combining).status, 'resolved');
  combining.operation_intent.mentions[0].end = 1;
  combining.operation_intent.mentions[0].quote = 'e';
  expectInvalidReason(evaluateOperationIntent(combining), 'OFFSET_BOUNDARY_INVALID');
});

test('property: coverage allows whitespace/P* gaps only; letters, symbols and emoji are not gaps', () => {
  for (const id of ['D47', 'D48', 'D56']) {
    assert.equal(evaluateOperationIntent(toInput(byId.get(id))).reason_code, 'COVERAGE_GAP', id);
  }
  // D01 covers comma punctuation as an allowed gap and still resolves.
  const d01 = byId.get('D01');
  assert.ok(d01.query.includes('，'));
  assert.equal(evaluateOperationIntent(toInput(d01)).status, 'resolved');
  // D48 is alternative + gap: coverage is selected before alternative.
  assert.equal(byId.get('D48').expected_resolution_status, 'needs_clarification');
  assert.equal(evaluateOperationIntent(toInput(byId.get('D48'))).reason_code, 'COVERAGE_GAP');
});

test('property: repeated quote occurrences and duplicate spans use offsets, not quote identity', () => {
  const repeated = byId.get('D30');
  assert.equal(repeated.query.match(/裁切/g).length, 2);
  const result = evaluateOperationIntent(toInput(repeated));
  assert.equal(result.status, 'resolved');
  assert.deepEqual(result.required_scopes, ['cut_trim']);

  expectInvalidReason(evaluateOperationIntent(toInput(byId.get('D32'))), 'MENTION_OVERLAP');
  expectInvalidReason(evaluateOperationIntent(toInput(byId.get('D31'))), 'MENTION_OVERLAP');
});

test('property: mention/relation IDs, counts and duplicate-member rules are structural errors', () => {
  const duplicateMention = toInput(byId.get('D01'));
  duplicateMention.operation_intent.mentions[1].id = 'm1';
  expectInvalidReason(evaluateOperationIntent(duplicateMention), 'INTENT_SHAPE_INVALID');

  const zeroMention = toInput(byId.get('D01'));
  zeroMention.operation_intent.mentions[0].id = 'm0';
  expectInvalidReason(evaluateOperationIntent(zeroMention), 'INTENT_SHAPE_INVALID');

  const relationId = toInput(byId.get('D03'));
  relationId.operation_intent.relations[0].id = 'r0';
  expectInvalidReason(evaluateOperationIntent(relationId), 'INTENT_SHAPE_INVALID');

  const repeatedMember = toInput(byId.get('D03'));
  repeatedMember.operation_intent.relations[0].members = ['m2', 'm2'];
  const result = evaluateOperationIntent(repeatedMember);
  assert.equal(result.status, 'invalid');
  assert.equal(result.reason_code, 'RELATION_MEMBER_INVALID');
});

test('property: multiple required mentions need an explicit all_of or sequence group', () => {
  const missing = toInput(byId.get('D42'));
  const missingResult = evaluateOperationIntent(missing);
  assert.equal(missingResult.reason_code, 'RELATION_REQUIRED_FOR_MULTI_REQUIRED');

  const explicit = toInput(byId.get('D42'));
  explicit.operation_intent.relations = [
    { id: 'r1', kind: 'all_of', members: ['m2', 'm4'] },
  ];
  const resolved = evaluateOperationIntent(explicit);
  assert.equal(resolved.status, 'resolved');
  assert.equal(resolved.reason_code, 'RESOLVED');
  assert.deepEqual(resolved.required_scopes, ['cut_trim', 'merge']);

  const sequence = toInput(byId.get('D04'));
  assert.equal(evaluateOperationIntent(sequence).status, 'resolved');
});

test('property: alternative, conditional, unresolved and uncertain inputs never become required/all_of', () => {
  const expected = {
    D07: 'ALTERNATIVE_UNRESOLVED',
    D09: 'CONDITIONAL_UNRESOLVED',
    D53: 'UNRESOLVED_RELATION',
    D70: 'UNCERTAIN_OPERATION',
  };
  for (const [id, reason] of Object.entries(expected)) {
    const result = evaluateOperationIntent(toInput(byId.get(id)));
    assert.equal(result.reason_code, reason, id);
    assert.equal(result.status, 'needs_clarification', id);
    assert.equal(result.authoritative, false, id);
    assert.deepEqual(result.required_scopes, [], id);
  }
});

test('property: the full role x scope truth table is enforced', () => {
  const supported = [...SPEC_SUPPORTED_SCOPES];
  const allowed = {
    required: supported,
    excluded: [null, ...supported],
    alternative: [null, ...supported],
    unsupported: [null],
    context: [null],
    uncertain: [null, ...supported],
  };
  const scopes = [null, ...supported, 'other'];
  for (const role of Object.keys(allowed)) {
    for (const scope of scopes) {
      const input = toInput(byId.get('D01'));
      input.operation_intent.mentions[0].role = role;
      input.operation_intent.mentions[0].scope = scope;
      const result = evaluateOperationIntent(input);
      if (allowed[role].includes(scope)) {
        assert.notEqual(result.reason_code, 'ROLE_SCOPE_INVALID', `${role}/${String(scope)} should be legal`);
      } else {
        expectInvalidReason(result, 'ROLE_SCOPE_INVALID');
      }
    }
  }
});

test('property: legacy assertions are optional assertions, never authority, and projection is set equality', () => {
  const base = () => toInput(byId.get('D01'));
  const check = (legacy, expectedStatus, expectedReason) => {
    const input = base();
    Object.assign(input, legacy);
    const result = evaluateOperationIntent(input);
    assert.equal(result.status, expectedStatus, JSON.stringify(legacy));
    assert.equal(result.reason_code, expectedReason, JSON.stringify(legacy));
    return result;
  };

  check({ legacy_operation_scopes: ['unknown'] }, 'needs_clarification', 'SCOPE_PROJECTION_MISMATCH');
  check({ legacy_operation_scope: 'other' }, 'needs_clarification', 'SCOPE_PROJECTION_MISMATCH');
  check({ legacy_operation_scope: 'unknown' }, 'needs_clarification', 'SCOPE_PROJECTION_MISMATCH');
  check({ legacy_operation_scopes: ['other', 'cut_trim'] }, 'needs_clarification', 'SCOPE_PROJECTION_MISMATCH');
  check({ legacy_operation_scopes: ['cut_trim', 'remux'] }, 'needs_clarification', 'SCOPE_PROJECTION_MISMATCH');
  check({ legacy_operation_scopes: ['cut_trim'] }, 'resolved', 'RESOLVED');
  check({ legacy_operation_scope: 'cut_trim', legacy_operation_scopes: ['cut_trim'] }, 'resolved', 'RESOLVED');
  check({ legacy_operation_scope: 'cut_trim', legacy_operation_scopes: ['remux'] }, 'needs_clarification', 'SCOPE_PROJECTION_MISMATCH');
  check({ legacy_operation_scopes: ['cut_trim', 'cut_trim'] }, 'invalid', 'DUPLICATE_SCOPE_PROJECTION');
  check({ legacy_operation_scopes: [] }, 'invalid', 'LEGACY_FIELD_SHAPE_INVALID');
  check({ legacy_operation_scope: '' }, 'invalid', 'LEGACY_FIELD_ENUM_INVALID');
  check({ legacy_operation_scopes: 'cut_trim' }, 'invalid', 'LEGACY_FIELD_TYPE_INVALID');
  check({ legacy_operation_scope: null }, 'invalid', 'LEGACY_FIELD_TYPE_INVALID');
  check({ legacy_operation_scopes: null }, 'invalid', 'LEGACY_FIELD_TYPE_INVALID');
  check({ legacy_operation_scopes: ['unknown', 'cut_trim'] }, 'invalid', 'LEGACY_FIELD_SHAPE_INVALID');

  const missingIr = base();
  delete missingIr.operation_intent;
  missingIr.legacy_operation_scopes = ['cut_trim'];
  expectInvalidReason(evaluateOperationIntent(missingIr), 'OPERATION_INTENT_MISSING');

  const resolved = evaluateOperationIntent((() => {
    const input = base();
    input.legacy_operation_scopes = ['cut_trim'];
    return input;
  })());
  assert.equal(resolved.status, 'resolved');
  assert.equal(Object.prototype.hasOwnProperty.call(resolved, 'legacy_operation_scope'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(resolved, 'legacy_operation_scopes'), false);
});

test('property: non-resolved states clear authority/scopes; only resolved can authorize', () => {
  for (const c of CASES) {
    const result = evaluateOperationIntent(toInput(c));
    if (result.status === 'resolved') {
      assert.equal(result.authoritative, true, c.case_id);
    } else {
      assert.equal(result.authoritative, false, c.case_id);
      assert.deepEqual(result.required_scopes, [], c.case_id);
      assert.deepEqual(result.excluded_scopes, [], c.case_id);
    }
  }
});

test('property: evaluator is deterministic, side-effect-free, and never mutates its input', () => {
  const input = deepFreeze(toInput(byId.get('D03')));
  const snapshot = JSON.stringify(input);
  const a = evaluateOperationIntent(input);
  const b = evaluateOperationIntent(input);
  assert.deepEqual(a, b);
  assert.equal(JSON.stringify(input), snapshot);
  assert.equal(a.status, 'resolved');
  assert.equal(Object.keys(input.operation_intent).includes('status'), false);
});

test('property: model self-reported status and authority are ignored; server outcome is derived', () => {
  const resolved = toInput(byId.get('D01'));
  resolved.operation_intent.status = 'invalid';
  resolved.operation_intent.reason_code = 'MODEL_SAYS_INVALID';
  resolved.operation_intent.authoritative = true;
  resolved.operation_intent.required_scopes = ['remux'];
  const resolvedResult = evaluateOperationIntent(resolved);
  assert.equal(resolvedResult.status, 'resolved');
  assert.equal(resolvedResult.reason_code, 'RESOLVED');
  assert.deepEqual(resolvedResult.required_scopes, ['cut_trim']);
  assert.equal(resolvedResult.authoritative, true);

  const ambiguous = toInput(byId.get('D07'));
  ambiguous.operation_intent.status = 'resolved';
  ambiguous.operation_intent.authoritative = true;
  const ambiguousResult = evaluateOperationIntent(ambiguous);
  assert.equal(ambiguousResult.status, 'needs_clarification');
  assert.equal(ambiguousResult.authoritative, false);
});

test('property: gate_applicable=false returns only the frozen not_applicable object without reading IR', () => {
  const result = evaluateOperationIntent({
    gate_applicable: false,
    query: '任何 query 都不需要 IR',
    operation_intent: { version: 999, mentions: 'not-an-array', relations: null },
  });
  assert.deepEqual(result, {
    version: 1,
    status: 'not_applicable',
    reason_code: 'GATE_NOT_APPLICABLE',
    authoritative: false,
    required_scopes: [],
    excluded_scopes: [],
  });
  assert.deepEqual(evaluateOperationIntent(toInput(byId.get('D52'))), result);
});

test('property: missing/version/shape/over-limit structural violations fail closed', () => {
  const missing = toInput(byId.get('D01'));
  missing.operation_intent.mentions = [];
  expectInvalidReason(evaluateOperationIntent(missing), 'EMPTY_MENTIONS');

  const wrongVersion = toInput(byId.get('D01'));
  wrongVersion.operation_intent.version = 2;
  expectInvalidReason(evaluateOperationIntent(wrongVersion), 'INTENT_SHAPE_INVALID');

  const missingRelationArray = toInput(byId.get('D01'));
  delete missingRelationArray.operation_intent.relations;
  expectInvalidReason(evaluateOperationIntent(missingRelationArray), 'INTENT_SHAPE_INVALID');

  const tooManyMentions = toInput(byId.get('D01'));
  tooManyMentions.operation_intent.mentions = Array.from(
    { length: 33 },
    (_, index) => ({ id: `m${index + 1}`, start: 0, end: 1, quote: tooManyMentions.query[0], role: 'context', scope: null }),
  );
  expectInvalidReason(evaluateOperationIntent(tooManyMentions), 'INTENT_SHAPE_INVALID');

  const invalidRelation = toInput(byId.get('D03'));
  invalidRelation.operation_intent.relations[0].kind = 'unknown_kind';
  expectInvalidReason(evaluateOperationIntent(invalidRelation), 'INTENT_SHAPE_INVALID');
});
