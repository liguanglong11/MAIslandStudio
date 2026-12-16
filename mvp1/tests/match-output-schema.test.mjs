import test from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, fakeProvider, validOutput } from './helpers.mjs';
import { matchNeed } from '../src/matcher.mjs';
import { validateModelShape } from '../src/output-validator.mjs';
import {
  MATCH_OUTPUT_SCHEMA_NAME,
  MATCH_OUTPUT_JSON_SCHEMA,
  buildMatchResponseFormat,
} from '../src/match-output-schema.mjs';

// Small validator for the JSON Schema keywords used by MATCH_OUTPUT_JSON_SCHEMA.
// Node has no built-in JSON Schema validator and this project intentionally has
// no runtime dependencies. The real provider-side enforcement is covered by the
// live qwen4-max acceptance; this helper lets unit tests exercise the same schema.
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

test('strict response format has the documented JSON Schema shape and accepts valid output', () => {
  const format = buildMatchResponseFormat();
  assert.equal(format.type, 'json_schema');
  assert.equal(format.json_schema.name, MATCH_OUTPUT_SCHEMA_NAME);
  assert.equal(format.json_schema.strict, true);
  assert.equal(format.json_schema.schema, MATCH_OUTPUT_JSON_SCHEMA);
  assert.equal(acceptsSchema(format.json_schema.schema, validOutput()), true);
  assert.equal(validateModelShape(validOutput()).ok, true);
});

test('strict JSON Schema rejects extra fields at top level, requirement and candidate level', () => {
  const top = structuredClone(validOutput());
  top.extra = true;
  assert.equal(acceptsSchema(MATCH_OUTPUT_JSON_SCHEMA, top), false);
  const requirement = structuredClone(validOutput());
  requirement.requirement.extra = true;
  assert.equal(acceptsSchema(MATCH_OUTPUT_JSON_SCHEMA, requirement), false);
  const candidate = structuredClone(validOutput());
  candidate.candidates[0].fit_note = 'model invented field';
  assert.equal(acceptsSchema(MATCH_OUTPUT_JSON_SCHEMA, candidate), false);
});

test('strict JSON Schema rejects missing required fields', () => {
  for (const mutate of [
    (value) => { delete value.requirement.clarity; },
    (value) => { delete value.requirement.task; },
    (value) => { delete value.candidates[0].evidence_ids; },
    (value) => { delete value.candidates[0].uncertainty; },
    (value) => { delete value.insufficient_reason; },
  ]) {
    const value = structuredClone(validOutput());
    mutate(value);
    assert.equal(acceptsSchema(MATCH_OUTPUT_JSON_SCHEMA, value), false);
  }
});

test('strict JSON Schema rejects wrong types, enums, limits and conditional violations', () => {
  for (const mutate of [
    (value) => { value.candidates[0].tool_id = 42; },
    (value) => { value.candidates[0].fit_level = 'excellent'; },
    (value) => { value.candidates[0].evidence_ids = [1]; },
    (value) => { value.requirement.clarity = 'maybe'; },
    (value) => { value.requirement.hard_constraints = '免费'; },
    (value) => { value.requirement.operation_scope = 'transcode'; },
    (value) => { value.requirement.operation_scope = 42; },
    (value) => { value.requirement.operation_scopes = []; },
    (value) => { value.requirement.operation_scopes = ['transcode']; },
    (value) => { value.requirement.operation_scopes = 42; },
    (value) => { value.requirement.task = ''; },
    (value) => { value.requirement.clarity = 'needs_clarification'; value.requirement.clarifying_question = ''; value.candidates = []; },
    (value) => { value.requirement.clarity = 'needs_clarification'; },
    (value) => { value.candidates = Array.from({ length: 4 }, (_, i) => ({ ...value.candidates[0], tool_id: 't' + i })); },
    (value) => { value.candidates[0].evidence_ids = []; },
  ]) {
    const value = structuredClone(validOutput());
    mutate(value);
    assert.equal(acceptsSchema(MATCH_OUTPUT_JSON_SCHEMA, value), false);
  }
});

test('strict JSON Schema accepts operation_scopes arrays and the legacy scalar spelling', () => {
  for (const operation_scope of ['cut_trim', 'remux', 'merge', 'other', 'unknown']) {
    const value = validOutput();
    value.requirement.operation_scopes = [operation_scope];
    assert.equal(acceptsSchema(MATCH_OUTPUT_JSON_SCHEMA, value), true, operation_scope);
    assert.equal(validateModelShape(value).ok, true, operation_scope);

    const legacy = validOutput();
    legacy.requirement.operation_scope = operation_scope;
    assert.equal(acceptsSchema(MATCH_OUTPUT_JSON_SCHEMA, legacy), true, `legacy ${operation_scope}`);
    const legacyShape = validateModelShape(legacy);
    assert.equal(legacyShape.ok, true, `legacy ${operation_scope}`);
    assert.deepEqual(legacyShape.value.requirement.operation_scopes, [operation_scope]);
  }
});

test('R2C01A validation rejects duplicates, unknown mixes, conflicts and missing required scopes', () => {
  const dup = validOutput();
  dup.requirement.operation_scopes = ['cut_trim', 'cut_trim'];
  assert.equal(validateModelShape(dup).ok, false);

  const mixedUnknown = validOutput();
  mixedUnknown.requirement.operation_scopes = ['cut_trim', 'unknown'];
  assert.equal(validateModelShape(mixedUnknown).ok, false);

  const conflict = validOutput();
  conflict.requirement.operation_scope = 'remux';
  conflict.requirement.operation_scopes = ['cut_trim'];
  assert.equal(validateModelShape(conflict).ok, false);

  const missing = validOutput();
  missing.requirement.hard_constraints = ['不重新编码'];
  assert.equal(validateModelShape(missing).ok, false);

  const omittedNormal = validOutput();
  assert.equal(validateModelShape(omittedNormal).ok, true);
  assert.equal(omittedNormal.requirement.operation_scopes, undefined);
});

test('strict JSON Schema uses only keywords supported by the documented qwen4-max schema mode', () => {
  const unsupported = new Set([
    'uniqueItems', 'contains', 'minContains', 'maxContains', 'additionalItems',
    'patternProperties', 'propertyNames', 'multipleOf',
  ]);
  const walk = (node) => {
    if (!isObject(node)) return;
    for (const [key, value] of Object.entries(node)) {
      assert.equal(unsupported.has(key), false, `unsupported schema keyword: ${key}`);
      if (key === 'properties') {
        for (const child of Object.values(value)) walk(child);
      } else if (Array.isArray(value)) {
        value.forEach(walk);
      } else {
        walk(value);
      }
    }
  };
  walk(MATCH_OUTPUT_JSON_SCHEMA);
});

test('validateModelShape remains a second check in matchNeed after the strict request path is configured', async () => {
  const db = freshDb();
  const payload = validOutput();
  payload.candidates[0].fit_note = 'not in the allowed candidate keys';
  await assert.rejects(
    matchNeed({ db, provider: fakeProvider(payload), query: '我想整理个人笔记' }),
    (error) => error.name === 'ModelOutputError' && error.code === 'INVALID_SHAPE' && /fit_note/.test(error.message),
  );
  db.close();
});
