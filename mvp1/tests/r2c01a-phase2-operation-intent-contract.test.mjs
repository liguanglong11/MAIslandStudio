import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  MATCH_OUTPUT_SCHEMA_NAME,
  MATCH_OUTPUT_JSON_SCHEMA,
  OPERATION_INTENT_IR_JSON_SCHEMA,
  buildMatchResponseFormat,
} from '../src/match-output-schema.mjs';
import { parseModelJson, validateModelShape } from '../src/output-validator.mjs';
import {
  OPERATION_INTENT_CONTRACT_ERROR_CODES,
  OPERATION_INTENT_SERVER_OWNED_FIELDS,
  validateOperationIntentContract,
} from '../src/operation-intent-contract.mjs';
import { evaluateOperationIntent } from '../../mvp2/src/operation-intent.mjs';
import { buildMatchMessages } from '../src/prompt.mjs';
import { OPERATION_SCOPES } from '../src/constraint-definitions.mjs';
import { matchNeed } from '../src/matcher.mjs';
import { freshDb, fakeProvider, validOutput } from './helpers.mjs';

const MATRIX_PATH = new URL('../../mvp2/acceptance/mvp2_2-r2-c01a-phase0-r3-operation-intent-v1-golden-matrix.json', import.meta.url);
const MATRIX = JSON.parse(fs.readFileSync(MATRIX_PATH, 'utf8'));
const GOLDEN = MATRIX.deterministic_evaluator_cases;
const byId = new Map(GOLDEN.map((entry) => [entry.case_id, entry]));
const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const clone = (value) => structuredClone(value);
const SPEC_SCOPES = ['cut_trim', 'remux', 'merge'];

// A tiny evaluator for the subset of JSON Schema keywords used by the project's
// schemas. This mirrors the helper in match-output-schema.test.mjs. It is a
// phase-2 unit-test tool, never the server-side validator.
function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function matchesType(type, value) {
  if (type === 'object') return isObject(value);
  if (type === 'array') return Array.isArray(value);
  if (type === 'string') return typeof value === 'string';
  if (type === 'null') return value === null;
  if (type === 'integer') return Number.isInteger(value);
  if (type === 'number') return typeof value === 'number' && Number.isFinite(value);
  if (type === 'boolean') return typeof value === 'boolean';
  return false;
}

function acceptsSchema(schema, value) {
  if (schema === true || schema === undefined) return true;
  if ('const' in schema && value !== schema.const) return false;
  if (schema.enum && !schema.enum.includes(value)) return false;
  if (schema.type !== undefined && ![].concat(schema.type).some((type) => matchesType(type, value))) return false;
  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) return false;
    if (schema.maxLength !== undefined && value.length > schema.maxLength) return false;
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) return false;
    if (schema.maxItems !== undefined && value.length > schema.maxItems) return false;
    if (schema.items && !value.every((item) => acceptsSchema(schema.items, item))) return false;
  }
  if (isObject(value)) {
    for (const key of schema.required || []) if (!Object.hasOwn(value, key)) return false;
    for (const key of Object.keys(value)) {
      if (schema.properties && Object.hasOwn(schema.properties, key)) {
        if (!acceptsSchema(schema.properties[key], value[key])) return false;
      } else if (schema.additionalProperties === false) {
        return false;
      }
    }
  }
  if (schema.allOf && !schema.allOf.every((part) => acceptsSchema(part, value))) return false;
  if (schema.if) {
    const condition = acceptsSchema(schema.if, value);
    if (condition && schema.then && !acceptsSchema(schema.then, value)) return false;
    if (!condition && schema.else && !acceptsSchema(schema.else, value)) return false;
  }
  return true;
}

function irFromCase(entry) {
  return { version: 1, mentions: clone(entry.mentions), relations: clone(entry.relations) };
}

function outputWithIR(ir) {
  const value = validOutput();
  value.requirement.operation_intent = clone(ir);
  return value;
}

// D38 and D39 have identical frozen mentions:[]/relations:[]. As in the Phase1
// test, the explicit human-labelled category is the only fixture metadata that
// selects whether the optional operation_intent wrapper is absent. L09 has the
// explicit operation_intent_present:false flag. No expected_* field or case_id
// branch is used to construct evaluator input.
function goldenRequirement(entry) {
  const gateApplicable = entry.gate_applicability?.unit_route !== 'not_applicable';
  const requirement = {};
  if (gateApplicable && entry.category !== 'IR missing' && entry.operation_intent_present !== false) {
    requirement.operation_intent = irFromCase(entry);
  }
  if (has(entry, 'legacy_operation_scope')) requirement.operation_scope = entry.legacy_operation_scope;
  if (has(entry, 'legacy_operation_scopes')) requirement.operation_scopes = clone(entry.legacy_operation_scopes);
  return { requirement, query: entry.query, gate_applicable: gateApplicable };
}

function expectedExcluded(entry) {
  if (entry.expected_resolution_status !== 'resolved') return [];
  if (Array.isArray(entry.expected_excluded_scopes)) return [...entry.expected_excluded_scopes];
  return SPEC_SCOPES.filter((scope) =>
    entry.mentions.some((mention) => mention.role === 'excluded' && mention.scope === scope));
}

function expectedResolution(entry) {
  const status = entry.expected_resolution_status;
  return {
    version: 1,
    status,
    reason_code: entry.expected_reason_code,
    authoritative: status === 'resolved',
    required_scopes: status === 'resolved' ? [...entry.expected_operation_scopes] : [],
    excluded_scopes: expectedExcluded(entry),
  };
}

function contractFromGolden(entry) {
  const input = goldenRequirement(entry);
  const validation = validateOperationIntentContract(input.requirement, {
    query: input.query,
    gate_applicable: input.gate_applicable,
  });
  const evaluation = evaluateOperationIntent(validation.evaluator_input);
  return { validation, evaluation };
}

test('Phase2 contract adapter: all 91 frozen deterministic cases preserve the exact Phase1 resolution', () => {
  assert.equal(GOLDEN.length, 91);
  const counts = {};
  for (const entry of GOLDEN) {
    counts[entry.expected_resolution_status] = (counts[entry.expected_resolution_status] ?? 0) + 1;
    const { validation, evaluation } = contractFromGolden(entry);
    const expected = expectedResolution(entry);

    assert.equal(validation.ok, expected.status !== 'invalid', `${entry.case_id} contract admissibility`);
    if (!validation.ok) {
      assert.equal(validation.errors[0].code, expected.reason_code, `${entry.case_id} validator code`);
    } else {
      assert.deepEqual(validation.errors, [], entry.case_id);
      assert.equal(Object.hasOwn(validation, 'authoritative'), false, `${entry.case_id} has no validator authority field`);
    }
    assert.ok(validation.evaluator_input, `${entry.case_id} evaluator input`);
    assert.deepEqual(evaluation, expected, `${entry.case_id} frozen evaluation`);
    assert.equal(Object.hasOwn(evaluation, 'authority'), false, `${entry.case_id} no second authority`);

    const legacyInfo = entry.legacy_validation_result;
    if (legacyInfo) {
      if (legacyInfo.projection_consistency === 'match') {
        assert.equal(validation.legacy_projection?.matches, true, `${entry.case_id} projection match`);
      } else if (legacyInfo.projection_consistency === 'mismatch') {
        assert.equal(validation.legacy_projection?.matches, false, `${entry.case_id} projection mismatch`);
      } else {
        assert.equal(validation.legacy_projection, null, `${entry.case_id} projection not evaluated`);
      }
      if (expected.status === 'invalid') {
        assert.equal(validation.failure_layer, legacyInfo.failure_layer, `${entry.case_id} legacy failure layer`);
      } else if (legacyInfo.projection_consistency === 'mismatch') {
        assert.equal(validation.failure_layer, null, `${entry.case_id} projection is semantic, not structural rejection`);
      }
    }
  }
  assert.deepEqual(counts, {
    resolved: 29,
    needs_clarification: 25,
    unsupported: 16,
    invalid: 20,
    not_applicable: 1,
  });
});

test('Phase2 Provider schema: OperationIntent IR v1 has closed fields, enums, limits and no authority properties', () => {
  const schema = OPERATION_INTENT_IR_JSON_SCHEMA;
  assert.equal(schema, MATCH_OUTPUT_JSON_SCHEMA.properties.requirement.properties.operation_intent);
  assert.equal(schema.type, 'object');
  assert.equal(schema.additionalProperties, false);
  assert.deepEqual(schema.required, ['version', 'mentions', 'relations']);
  assert.deepEqual(Object.keys(schema.properties).sort(), ['mentions', 'relations', 'version']);
  assert.deepEqual(schema.properties.version, { type: 'integer', const: 1 });
  assert.equal(schema.properties.mentions.minItems, 1);
  assert.equal(schema.properties.mentions.maxItems, 32);
  assert.equal(schema.properties.mentions.items.additionalProperties, false);
  assert.deepEqual(Object.keys(schema.properties.mentions.items.properties).sort(), ['end', 'id', 'quote', 'role', 'scope', 'start']);
  assert.equal(schema.properties.mentions.items.required.length, 6);
  assert.deepEqual([...schema.properties.mentions.items.properties.role.enum].sort(), ['alternative', 'context', 'excluded', 'required', 'uncertain', 'unsupported']);
  assert.deepEqual(new Set(schema.properties.mentions.items.properties.scope.enum), new Set([...SPEC_SCOPES, null]));
  assert.equal(schema.properties.mentions.items.properties.id.enum.length, 32);
  assert.equal(schema.properties.relations.maxItems, 16);
  assert.equal(schema.properties.relations.items.additionalProperties, false);
  assert.deepEqual(schema.properties.relations.items.required, ['id', 'kind', 'members']);
  assert.deepEqual([...schema.properties.relations.items.properties.kind.enum].sort(), ['all_of', 'alternative', 'conditional', 'sequence', 'unresolved']);
  assert.equal(schema.properties.relations.items.properties.members.minItems, 1);
  assert.equal(schema.properties.relations.items.properties.id.enum.length, 16);
  for (const field of OPERATION_INTENT_SERVER_OWNED_FIELDS) {
    assert.equal(Object.hasOwn(schema.properties, field), false, `no authority field ${field}`);
  }
  assert.equal(Object.hasOwn(schema.properties, 'operation_intent_resolution'), false);
  assert.equal(acceptsSchema(MATCH_OUTPUT_JSON_SCHEMA, outputWithIR(irFromCase(byId.get('D01')))), true);
  assert.equal(acceptsSchema(MATCH_OUTPUT_JSON_SCHEMA, validOutput()), true, 'legacy output remains valid');
  assert.equal(MATCH_OUTPUT_JSON_SCHEMA.properties.requirement.required.includes('operation_intent'), false, 'IR is conditional on server gate');
  assert.equal(MATCH_OUTPUT_JSON_SCHEMA.properties.requirement.properties.operation_scopes.items.enum.includes('other'), true);
  assert.deepEqual(new Set(MATCH_OUTPUT_JSON_SCHEMA.properties.requirement.properties.operation_scopes.items.enum), new Set(OPERATION_SCOPES));
  for (const legacyScopes of [['cut_trim'], ['unknown'], ['other']]) {
    const legacy = validOutput();
    legacy.requirement.operation_scopes = legacyScopes;
    assert.equal(acceptsSchema(MATCH_OUTPUT_JSON_SCHEMA, legacy), true, `legacy array ${legacyScopes}`);
  }
  for (const badLegacy of [[], ['bogus']]) {
    const legacy = validOutput();
    legacy.requirement.operation_scopes = badLegacy;
    assert.equal(acceptsSchema(MATCH_OUTPUT_JSON_SCHEMA, legacy), false, `bad legacy array ${JSON.stringify(badLegacy)}`);
  }
  for (const badLegacy of [null, '', 'bogus']) {
    const legacy = validOutput();
    legacy.requirement.operation_scope = badLegacy;
    assert.equal(acceptsSchema(MATCH_OUTPUT_JSON_SCHEMA, legacy), false, `bad legacy scalar ${JSON.stringify(badLegacy)}`);
  }
  assert.equal(buildMatchResponseFormat().json_schema.strict, true);
  assert.equal(buildMatchResponseFormat().json_schema.name, MATCH_OUTPUT_SCHEMA_NAME);
});

test('Phase2 Provider schema: malformed IR, boundary fields, group size and self-reported authority are rejected', () => {
  const bad = [];
  const add = (label, mutate, base = 'D01') => {
    const ir = irFromCase(byId.get(base));
    mutate(ir);
    bad.push({ label, value: outputWithIR(ir) });
  };
  add('missing version', (ir) => { delete ir.version; });
  add('wrong version', (ir) => { ir.version = 2; });
  add('missing mentions', (ir) => { delete ir.mentions; });
  add('missing relations', (ir) => { delete ir.relations; });
  add('mentions is a string', (ir) => { ir.mentions = 'm1'; });
  add('relations is null', (ir) => { ir.relations = null; });
  add('empty mentions', (ir) => { ir.mentions = []; });
  add('missing mention id', (ir) => { delete ir.mentions[0].id; });
  add('missing mention quote', (ir) => { delete ir.mentions[0].quote; });
  add('missing mention role', (ir) => { delete ir.mentions[0].role; });
  add('missing mention scope', (ir) => { delete ir.mentions[0].scope; });
  add('missing mention start', (ir) => { delete ir.mentions[0].start; });
  add('quote wrong type', (ir) => { ir.mentions[0].quote = 1; });
  add('start wrong type', (ir) => { ir.mentions[0].start = '0'; });
  add('invalid role', (ir) => { ir.mentions[0].role = 'maybe'; });
  add('IR scope other', (ir) => { ir.mentions[0].scope = 'other'; });
  add('IR scope unknown', (ir) => { ir.mentions[0].scope = 'unknown'; });
  add('invalid mention id m0', (ir) => { ir.mentions[0].id = 'm0'; });
  add('invalid mention id m33', (ir) => { ir.mentions[0].id = 'm33'; });
  add('extra IR field', (ir) => { ir.note = 'unexpected'; });
  add('self status field', (ir) => { ir.status = 'resolved'; });
  add('self authoritative field', (ir) => { ir.authoritative = true; });
  add('self required_scopes field', (ir) => { ir.required_scopes = ['cut_trim']; });
  add('extra mention field', (ir) => { ir.mentions[0].confidence = 1; });
  add('all_of with one member', (ir) => { ir.relations = [{ id: 'r1', kind: 'all_of', members: ['m2'] }]; }, 'D03');
  add('sequence with one member', (ir) => { ir.relations = [{ id: 'r1', kind: 'sequence', members: ['m2'] }]; }, 'D03');
  add('empty relation members', (ir) => { ir.relations = [{ id: 'r1', kind: 'unresolved', members: [] }]; }, 'D03');
  add('invalid relation id', (ir) => { ir.relations[0].id = 'r0'; }, 'D03');
  add('duplicate relation id', (ir) => { ir.relations.push(clone(ir.relations[0])); ir.relations[1].members = ['m1']; }, 'D03');
  add('invalid relation kind', (ir) => { ir.relations[0].kind = 'all_ofish'; }, 'D03');
  add('invalid relation member id', (ir) => { ir.relations[0].members = ['m2', 'm0']; }, 'D03');
  add('extra relation field', (ir) => { ir.relations[0].confidence = 1; }, 'D03');

  for (const { label, value } of bad) {
    assert.equal(acceptsSchema(MATCH_OUTPUT_JSON_SCHEMA, value), false, label);
  }
  const serverResult = outputWithIR(irFromCase(byId.get('D01')));
  serverResult.requirement.operation_intent_resolution = { status: 'resolved' };
  assert.equal(acceptsSchema(MATCH_OUTPUT_JSON_SCHEMA, serverResult), false, 'model cannot submit the server result');
  const requirementServerField = outputWithIR(irFromCase(byId.get('D01')));
  requirementServerField.requirement.status = 'resolved';
  assert.equal(acceptsSchema(MATCH_OUTPUT_JSON_SCHEMA, requirementServerField), false, 'model cannot submit requirement.status');

  const tooManyMentions = irFromCase(byId.get('D01'));
  tooManyMentions.mentions = Array.from({ length: 33 }, () => clone(tooManyMentions.mentions[0]));
  assert.equal(acceptsSchema(MATCH_OUTPUT_JSON_SCHEMA, outputWithIR(tooManyMentions)), false, '33 mentions exceeds maxItems');
  const tooManyRelations = irFromCase(byId.get('D01'));
  tooManyRelations.relations = Array.from({ length: 17 }, () => ({ id: 'r1', kind: 'unresolved', members: ['m1'] }));
  assert.equal(acceptsSchema(MATCH_OUTPUT_JSON_SCHEMA, outputWithIR(tooManyRelations)), false, '17 relations exceeds maxItems');
});

test('Phase2 Validator: exact quote/slice, UTF-16, grapheme, overlap and coverage checks use the original q', () => {
  const base = () => goldenRequirement(byId.get('D01')).requirement;
  const checkInvalid = (requirement, query, code) => {
    const result = validateOperationIntentContract(requirement, { query, gate_applicable: true });
    assert.equal(result.ok, false);
    assert.equal(result.errors[0].code, code);
    return result;
  };

  {
    let requirement = base();
    requirement.operation_intent.mentions[0].quote = '裁切 ';
    checkInvalid(requirement, byId.get('D01').query, 'QUOTE_MISMATCH');

    requirement = base();
    requirement.operation_intent.mentions[0].end = 999;
    checkInvalid(requirement, byId.get('D01').query, 'OFFSET_BOUNDARY_INVALID');

    requirement = base();
    requirement.operation_intent.mentions[1].start = 1;
    requirement.operation_intent.mentions[1].end = 3;
    requirement.operation_intent.mentions[1].quote = byId.get('D01').query.slice(1, 3);
    checkInvalid(requirement, byId.get('D01').query, 'MENTION_OVERLAP');

    // Removing the middle mention leaves a real letter uncovered -> coverage gap
    // is a valid structural candidate whose evaluation is needs_clarification.
    requirement = base();
    requirement.operation_intent.mentions = [requirement.operation_intent.mentions[0], requirement.operation_intent.mentions[2]];
    const gapValidation = validateOperationIntentContract(requirement, { query: byId.get('D01').query, gate_applicable: true });
    assert.equal(gapValidation.ok, true);
    const gapEvaluation = evaluateOperationIntent(gapValidation.evaluator_input);
    assert.equal(gapEvaluation.status, 'needs_clarification');
    assert.equal(gapEvaluation.reason_code, 'COVERAGE_GAP');
  }

  const d29 = contractFromGolden(byId.get('D29'));
  assert.equal(d29.validation.ok, false);
  assert.equal(d29.validation.errors[0].code, 'OFFSET_BOUNDARY_INVALID');
  assert.equal(byId.get('D29').query.slice(2, 4), '🎬');

  const d49 = contractFromGolden(byId.get('D49'));
  assert.equal(d49.validation.ok, true);
  assert.equal(byId.get('D49').query.slice(0, 2), 'e\u0301');
  const split = goldenRequirement(byId.get('D49')).requirement;
  split.operation_intent.mentions[0].end = 1;
  split.operation_intent.mentions[0].quote = 'e';
  checkInvalid(split, byId.get('D49').query, 'OFFSET_BOUNDARY_INVALID');
});

test('Phase2 Validator: explicit relations, role/scope truth table, required/excluded and alternatives stay evaluator outcomes', () => {
  const expected = [
    ['D03', 'resolved', 'RESOLVED'],
    ['D04', 'resolved', 'RESOLVED'],
    ['D05', 'resolved', 'RESOLVED'],
    ['D07', 'needs_clarification', 'ALTERNATIVE_UNRESOLVED'],
    ['D09', 'needs_clarification', 'CONDITIONAL_UNRESOLVED'],
    ['D42', 'needs_clarification', 'RELATION_REQUIRED_FOR_MULTI_REQUIRED'],
    ['D43', 'needs_clarification', 'POLARITY_CONFLICT'],
    ['D53', 'needs_clarification', 'UNRESOLVED_RELATION'],
    ['D54', 'invalid', 'RELATION_MEMBER_INVALID'],
    ['D55', 'invalid', 'RELATION_MEMBERSHIP_INVALID'],
    ['D40', 'invalid', 'ROLE_SCOPE_INVALID'],
    ['D51', 'invalid', 'ROLE_SCOPE_INVALID'],
  ];
  for (const [id, status, reasonCode] of expected) {
    const { validation, evaluation } = contractFromGolden(byId.get(id));
    assert.equal(evaluation.status, status, id);
    assert.equal(evaluation.reason_code, reasonCode, id);
    assert.equal(validation.ok, status !== 'invalid', id);
  }
  const d03 = contractFromGolden(byId.get('D03'));
  assert.deepEqual(d03.evaluation.required_scopes, ['cut_trim', 'merge']);
  const d05 = contractFromGolden(byId.get('D05'));
  assert.equal(d05.evaluation.status, 'resolved');
  assert.ok(d05.evaluation.excluded_scopes.length > 0);
});

test('Phase2 Validator: legacy type/enum/shape/projection are classified per R3 without becoming authority', () => {
  for (const entry of GOLDEN.filter((candidate) => candidate.case_id.startsWith('L'))) {
    const { validation, evaluation } = contractFromGolden(entry);
    const info = entry.legacy_validation_result;
    if (info.failure_layer === 'TYPE' || info.failure_layer === 'ENUM' || info.failure_layer === 'SHAPE' || info.failure_layer === 'IR_MISSING') {
      assert.equal(validation.ok, false, entry.case_id);
      assert.equal(validation.failure_layer, info.failure_layer, entry.case_id);
    }
    if (info.projection_consistency === 'match') assert.equal(validation.legacy_projection?.matches, true, entry.case_id);
    if (info.projection_consistency === 'mismatch') {
      assert.equal(validation.ok, true, entry.case_id);
      assert.equal(validation.legacy_projection?.matches, false, entry.case_id);
      assert.equal(evaluation.reason_code, 'SCOPE_PROJECTION_MISMATCH', entry.case_id);
      assert.equal(evaluation.authoritative, false, entry.case_id);
    }
    if (info.projection_consistency === 'not_evaluated' || info.projection_consistency === 'not_applicable') {
      assert.equal(validation.legacy_projection, null, entry.case_id);
    }
    assert.equal(Object.hasOwn(validation, 'authoritative'), false, entry.case_id);
  }
  for (const id of ['L01', 'L02', 'L03', 'L11', 'L12', 'L15']) {
    assert.equal(contractFromGolden(byId.get(id)).evaluation.reason_code, 'SCOPE_PROJECTION_MISMATCH', id);
  }
  for (const id of ['L04', 'L05a', 'L05b', 'L05c', 'L06', 'L14', 'L16']) {
    assert.equal(contractFromGolden(byId.get(id)).validation.ok, false, id);
  }
});

test('Phase2 Validator: model self-report and unknown IR fields are rejected before evaluation', () => {
  const baseInput = () => goldenRequirement(byId.get('D01'));
  for (const field of OPERATION_INTENT_SERVER_OWNED_FIELDS) {
    const { requirement, query } = baseInput();
    requirement.operation_intent[field] = field === 'authoritative' ? true : (field === 'status' || field === 'reason_code' ? 'resolved' : ['cut_trim']);
    const result = validateOperationIntentContract(requirement, { query, gate_applicable: true });
    assert.equal(result.ok, false, field);
    assert.equal(result.errors[0].code, OPERATION_INTENT_CONTRACT_ERROR_CODES.SELF_REPORTED_SERVER_FIELD, field);
    assert.equal(result.evaluator_input, null, field);

    const requirementLevel = baseInput();
    requirementLevel.requirement[field] = requirement.operation_intent[field];
    const levelResult = validateOperationIntentContract(requirementLevel.requirement, { query: requirementLevel.query, gate_applicable: true });
    assert.equal(levelResult.ok, false, `requirement.${field}`);
    assert.equal(levelResult.errors[0].code, OPERATION_INTENT_CONTRACT_ERROR_CODES.SELF_REPORTED_SERVER_FIELD, `requirement.${field}`);
  }
  const resolution = baseInput();
  resolution.requirement.operation_intent_resolution = { status: 'resolved' };
  const resolutionResult = validateOperationIntentContract(resolution.requirement, { query: resolution.query, gate_applicable: true });
  assert.equal(resolutionResult.ok, false);
  assert.equal(resolutionResult.errors[0].code, OPERATION_INTENT_CONTRACT_ERROR_CODES.SELF_REPORTED_SERVER_FIELD);

  const unknownTop = baseInput();
  unknownTop.requirement.operation_intent.confidence = 0.99;
  assert.equal(validateOperationIntentContract(unknownTop.requirement, { query: unknownTop.query, gate_applicable: true }).errors[0].code, OPERATION_INTENT_CONTRACT_ERROR_CODES.UNKNOWN_FIELD);
  const unknownMention = baseInput();
  unknownMention.requirement.operation_intent.mentions[0].status = 'resolved';
  assert.equal(validateOperationIntentContract(unknownMention.requirement, { query: unknownMention.query, gate_applicable: true }).errors[0].code, OPERATION_INTENT_CONTRACT_ERROR_CODES.SELF_REPORTED_SERVER_FIELD);
  const unknownRelation = goldenRequirement(byId.get('D03'));
  unknownRelation.requirement.operation_intent.relations[0].confidence = 1;
  assert.equal(validateOperationIntentContract(unknownRelation.requirement, { query: unknownRelation.query, gate_applicable: true }).errors[0].code, OPERATION_INTENT_CONTRACT_ERROR_CODES.UNKNOWN_FIELD);

  const shapeWithAuthority = outputWithIR(irFromCase(byId.get('D01')));
  shapeWithAuthority.requirement.status = 'resolved';
  assert.equal(validateModelShape(shapeWithAuthority, { query: byId.get('D01').query, gate_applicable: true }).ok, false);
});

test('Phase2 Validator: schema-valid is not semantic success; malformed JSON maps to the existing error code', () => {
  const roleBoundary = outputWithIR(irFromCase(byId.get('D01')));
  roleBoundary.requirement.operation_intent.mentions[0].scope = null;
  assert.equal(acceptsSchema(MATCH_OUTPUT_JSON_SCHEMA, roleBoundary), true, 'schema enumerates null');
  assert.equal(validateOperationIntentContract(roleBoundary.requirement, { query: byId.get('D01').query, gate_applicable: true }).errors[0].code, 'ROLE_SCOPE_INVALID');

  const quoteBoundary = outputWithIR(irFromCase(byId.get('D01')));
  quoteBoundary.requirement.operation_intent.mentions[0].quote = 'wrong quote';
  assert.equal(acceptsSchema(MATCH_OUTPUT_JSON_SCHEMA, quoteBoundary), true, 'schema cannot know original query');
  assert.equal(validateOperationIntentContract(quoteBoundary.requirement, { query: byId.get('D01').query, gate_applicable: true }).errors[0].code, 'QUOTE_MISMATCH');

  const duplicateIds = irFromCase(byId.get('D01'));
  duplicateIds.mentions[1].id = duplicateIds.mentions[0].id;
  const duplicateOutput = outputWithIR(duplicateIds);
  assert.equal(acceptsSchema(MATCH_OUTPUT_JSON_SCHEMA, duplicateOutput), true, 'schema cannot express unique mention ids');
  assert.equal(validateOperationIntentContract(duplicateOutput.requirement, { query: byId.get('D01').query, gate_applicable: true }).errors[0].code, 'INTENT_SHAPE_INVALID');

  const coverageBoundary = outputWithIR(irFromCase(byId.get('D01')));
  coverageBoundary.requirement.operation_intent.mentions.splice(1, 1);
  const coverageValidation = validateOperationIntentContract(coverageBoundary.requirement, { query: byId.get('D01').query, gate_applicable: true });
  assert.equal(coverageValidation.ok, true, 'coverage gap is a valid candidate state, not malformed JSON');
  assert.equal(evaluateOperationIntent(coverageValidation.evaluator_input).reason_code, 'COVERAGE_GAP');

  assert.throws(() => parseModelJson('{not valid json'), (error) => error.name === 'ModelOutputError' && error.code === 'INVALID_JSON');
  assert.equal(parseModelJson('{}').constructor, Object);
});

test('Phase2 Validator: original query and operation_intent are required inputs; a missing IR cannot authorize', () => {
  const noQuery = goldenRequirement(byId.get('D01'));
  const noQueryResult = validateOperationIntentContract(noQuery.requirement, { gate_applicable: true });
  assert.equal(noQueryResult.ok, false);
  assert.equal(noQueryResult.errors[0].code, OPERATION_INTENT_CONTRACT_ERROR_CODES.QUERY_REQUIRED);
  assert.equal(noQueryResult.failure_layer, 'MISSING_INPUT');

  const missing = validateOperationIntentContract({}, { query: byId.get('D01').query, gate_applicable: true });
  assert.equal(missing.ok, false);
  assert.equal(missing.errors[0].code, 'OPERATION_INTENT_MISSING');
  assert.equal(missing.failure_layer, 'IR_MISSING');
  const missingEvaluation = evaluateOperationIntent(missing.evaluator_input);
  assert.equal(missingEvaluation.status, 'invalid');
  assert.equal(missingEvaluation.reason_code, 'OPERATION_INTENT_MISSING');
  assert.equal(missingEvaluation.authoritative, false);
});

test('Phase2 Validator interface: validateModelShape opts into IR validation only with caller query; old no-IR validation is unchanged', () => {
  assert.equal(validateModelShape(validOutput()).ok, true);
  assert.equal(validateModelShape(validOutput(), { query: byId.get('D01').query, gate_applicable: true }).ok, true);
  const noQuery = validateModelShape(outputWithIR(irFromCase(byId.get('D01'))), { gate_applicable: true });
  assert.equal(noQuery.ok, false);
  assert.equal(noQuery.errors[0].code, OPERATION_INTENT_CONTRACT_ERROR_CODES.QUERY_REQUIRED);

  const withQuery = validateModelShape(outputWithIR(irFromCase(byId.get('D01'))), { query: byId.get('D01').query, gate_applicable: true });
  assert.equal(withQuery.ok, true, JSON.stringify(withQuery.errors));
  assert.ok(withQuery.operation_intent_validation);
  assert.equal(withQuery.operation_intent_validation.ok, true);
  assert.deepEqual(withQuery.value.requirement.operation_intent, irFromCase(byId.get('D01')));
  assert.equal(withQuery.value.requirement.operation_intent.status, undefined);
  assert.equal(Object.hasOwn(withQuery.operation_intent_validation, 'authoritative'), false);

  const requiredMissing = validateModelShape(validOutput(), {
    query: byId.get('D01').query,
    gate_applicable: true,
    requireOperationIntent: true,
  });
  assert.equal(requiredMissing.ok, false);
  assert.equal(requiredMissing.errors[0].code, 'OPERATION_INTENT_MISSING');

  const compatible = outputWithIR(irFromCase(byId.get('D01')));
  compatible.requirement.hard_constraints = ['不重新编码'];
  compatible.requirement.operation_scopes = ['cut_trim'];
  const compatibleResult = validateModelShape(compatible, { query: byId.get('D01').query, gate_applicable: true });
  assert.equal(compatibleResult.ok, true, JSON.stringify(compatibleResult.errors));
  assert.equal(compatibleResult.operation_intent_validation.legacy_projection.matches, true);

  // Known Phase2 integration discrepancy: the old no-reencode shape check still
  // demands the legacy operation_scopes assertion when the legacy hard constraint
  // is present. The new contract path alone accepts this input (projection has
  // no assertion); replacing the old gate belongs to a separately authorized
  // Phase4 migration, not this phase.
  const oldGateGap = outputWithIR(irFromCase(byId.get('D01')));
  oldGateGap.requirement.hard_constraints = ['不重新编码'];
  const oldGateGapResult = validateModelShape(oldGateGap, { query: byId.get('D01').query, gate_applicable: true });
  assert.equal(oldGateGapResult.ok, false);
  assert.equal(oldGateGapResult.errors.some((error) => error.path === '$.requirement.operation_scopes'), true);
  assert.equal(validateOperationIntentContract(oldGateGap.requirement, { query: byId.get('D01').query, gate_applicable: true }).ok, true);
});

test('Phase2 interface adapter: matchNeed passes raw q plus explicit gate applicability to validateModelShape, without calling the Phase1 evaluator', async () => {
  const db = freshDb();
  try {
    const payload = outputWithIR(irFromCase(byId.get('D01')));
    payload.requirement.hard_constraints = ['不重新编码'];
    payload.requirement.operation_scopes = ['cut_trim'];
    payload.requirement.operation_intent.mentions[0].quote = 'wrong quote';
    await assert.rejects(
      matchNeed({ db, provider: fakeProvider(payload), query: byId.get('D01').query }),
      (error) => error.name === 'ModelOutputError' && error.code === 'INVALID_SHAPE' && /QUOTE_MISMATCH/.test(error.message),
    );
  } finally { db.close(); }

  const source = fs.readFileSync(new URL('../src/operation-intent-contract.mjs', import.meta.url), 'utf8');
  assert.equal(source.includes('evaluateOperationIntent'), false);
  const matcherSource = fs.readFileSync(new URL('../src/matcher.mjs', import.meta.url), 'utf8');
  assert.equal(matcherSource.includes('../../mvp2/src/operation-intent.mjs'), false);
});

test('Phase2 Prompt contract: contains the frozen IR requirements, scope/role/relation/offset rules and uncertainty guardrails', () => {
  const system = buildMatchMessages('裁切视频，不重新编码。', [])[0].content;
  for (const token of [
    'operation_intent', 'operation_intent_resolution', 'version', 'mentions', 'relations',
    'UTF-16 code units', 'start is inclusive', 'end is exclusive', 'query.slice(start,end)',
    'extended grapheme boundaries', 'Mentions must not overlap', 'White_Space', 'General_Category P*',
    'required', 'excluded', 'alternative', 'unsupported', 'context', 'uncertain',
    'all_of', 'sequence', 'conditional', 'unresolved', 'SCOPE_PROJECTION_MISMATCH',
  ]) {
    assert.ok(system.includes(token), `prompt includes ${token}`);
  }
  assert.ok(system.includes(JSON.stringify(SPEC_SCOPES)));
  assert.ok(system.includes('The legacy scopes other and unknown must NEVER appear in an operation_intent scope.'));
  assert.ok(system.includes('If more than one required mention exists, explicitly cover ALL required mentions with all_of'));
  assert.ok(system.includes('never infer all_of merely because several scopes appear'));
  assert.ok(system.includes('never convert them to all_of'));
  assert.ok(system.includes('If uncertain, express uncertainty'));
  assert.ok(system.includes('do not invent a mention just to fill the schema'));
  assert.ok(system.includes('Do not treat confidence, a self-score, or your own conclusion as authority.'));
  assert.ok(system.includes('do NOT include status, reason_code, authoritative, required_scopes, excluded_scopes or operation_intent_resolution'));
  assert.ok(system.includes('Do not add a mention, invent certainty, or upgrade an operation to required'));
  assert.equal(system.includes('operation_intent_resolution:'), false);
});
