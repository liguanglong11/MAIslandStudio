// Phase 2: model-output contract boundary for OperationIntent IR v1.
//
// This module validates the model-authored contract WITHOUT calling the accepted
// Phase 1 evaluator. The evaluator remains the sole resolution/authority step
// and is invoked only by the test-only adapter in the Phase 2 tests (and by
// future separately-authorized phases). Keeping the structural check here lets
// validateModelShape enforce malformed IR while production still has no new
// gate, resolution or candidate behavior.
import {
  OPERATION_INTENT_LEGACY_SCOPES,
  OPERATION_INTENT_SUPPORTED_SCOPES,
} from '../../mvp2/src/operation-intent.mjs';

export const OPERATION_INTENT_SERVER_OWNED_FIELDS = Object.freeze([
  'status',
  'reason_code',
  'authoritative',
  'required_scopes',
  'excluded_scopes',
]);

const SERVER_OWNED = new Set([
  ...OPERATION_INTENT_SERVER_OWNED_FIELDS,
  'operation_intent_resolution',
  // Phase 2-R1: applicability belongs to the server caller, never the model.
  'gate_applicable',
]);
const IR_KEYS = new Set(['version', 'mentions', 'relations']);
const MENTION_KEYS = new Set(['id', 'start', 'end', 'quote', 'role', 'scope']);
const RELATION_KEYS = new Set(['id', 'kind', 'members']);
const MENTION_FIELDS = Object.freeze(['id', 'start', 'end', 'quote', 'role', 'scope']);
const RELATION_FIELDS = Object.freeze(['id', 'kind', 'members']);
const ROLES = new Set(['required', 'excluded', 'alternative', 'unsupported', 'context', 'uncertain']);
const RELATION_KINDS = new Set(['all_of', 'sequence', 'alternative', 'conditional', 'unresolved']);
const MENTION_ID_RE = /^m([1-9][0-9]*)$/;
const RELATION_ID_RE = /^r([1-9][0-9]*)$/;

// The same frozen structural first-match precedence as R3/Phase 1. The Phase 2
// validator only decides whether a candidate is structurally admissible; state
// selection, coverage and resolution remain Phase 1 evaluator responsibilities.
const STRUCTURAL_PRIORITY = Object.freeze([
  'OPERATION_INTENT_MISSING',
  'EMPTY_MENTIONS',
  'INTENT_SHAPE_INVALID',
  'OFFSET_BOUNDARY_INVALID',
  'QUOTE_MISMATCH',
  'MENTION_OVERLAP',
  'ROLE_SCOPE_INVALID',
  'RELATION_MEMBER_INVALID',
  'RELATION_MEMBERSHIP_INVALID',
  'DUPLICATE_SCOPE_PROJECTION',
  'LEGACY_FIELD_TYPE_INVALID',
  'LEGACY_FIELD_ENUM_INVALID',
  'LEGACY_FIELD_SHAPE_INVALID',
]);

export const OPERATION_INTENT_CONTRACT_ERROR_CODES = Object.freeze({
  QUERY_REQUIRED: 'OPERATION_INTENT_QUERY_REQUIRED',
  INPUT_INVALID: 'OPERATION_INTENT_INPUT_INVALID',
  SELF_REPORTED_SERVER_FIELD: 'OPERATION_INTENT_SELF_REPORTED_SERVER_FIELD',
  UNKNOWN_FIELD: 'OPERATION_INTENT_UNKNOWN_FIELD',
  GATE_APPLICABLE_REQUIRED: 'OPERATION_INTENT_GATE_APPLICABLE_REQUIRED',
});

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function fieldError(path, code, message) {
  return { path, code, message };
}

function isMentionId(value) {
  if (typeof value !== 'string') return false;
  const match = MENTION_ID_RE.exec(value);
  return Boolean(match) && Number(match[1]) >= 1 && Number(match[1]) <= 32;
}

function isRelationId(value) {
  if (typeof value !== 'string') return false;
  const match = RELATION_ID_RE.exec(value);
  return Boolean(match) && Number(match[1]) >= 1 && Number(match[1]) <= 16;
}

function roleAllowsScope(role, scope) {
  if (role === 'required') return OPERATION_INTENT_SUPPORTED_SCOPES.includes(scope);
  if (role === 'context' || role === 'unsupported') return scope === null;
  return scope === null || OPERATION_INTENT_SUPPORTED_SCOPES.includes(scope);
}

function graphemeBoundarySet(q) {
  const boundaries = new Set([0]);
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  for (const part of segmenter.segment(q)) boundaries.add(part.index + part.segment.length);
  return boundaries;
}

function canonicalScopes(scopes) {
  return OPERATION_INTENT_SUPPORTED_SCOPES.filter((scope) => scopes.has(scope));
}

function sameScopeSet(a, b) {
  if (a.size !== b.size) return false;
  for (const value of a) if (!b.has(value)) return false;
  return true;
}

function checkObjectFields(object, allowed, path, errors) {
  if (!isPlainObject(object)) return;
  for (const key of Object.keys(object)) {
    if (SERVER_OWNED.has(key)) {
      errors.push(fieldError(
        `${path}.${key}`,
        OPERATION_INTENT_CONTRACT_ERROR_CODES.SELF_REPORTED_SERVER_FIELD,
        '模型不得提交服务端状态或授权字段。',
      ));
    } else if (!allowed.has(key)) {
      errors.push(fieldError(
        `${path}.${key}`,
        OPERATION_INTENT_CONTRACT_ERROR_CODES.UNKNOWN_FIELD,
        'operation_intent 不允许该字段。',
      ));
    }
  }
}

/** Check strict field ownership without requiring (or replacing) the raw query. */
export function validateOperationIntentFieldOwnership(requirement) {
  const errors = [];
  if (!isPlainObject(requirement)) return errors;
  for (const key of Object.keys(requirement)) {
    if (SERVER_OWNED.has(key)) {
      errors.push(fieldError(
        `$.requirement.${key}`,
        OPERATION_INTENT_CONTRACT_ERROR_CODES.SELF_REPORTED_SERVER_FIELD,
        '模型不得通过 requirement 提交服务端状态或授权字段。',
      ));
    }
  }
  const intent = requirement.operation_intent;
  if (!isPlainObject(intent)) return errors;
  checkObjectFields(intent, IR_KEYS, '$.requirement.operation_intent', errors);
  if (Array.isArray(intent.mentions)) {
    intent.mentions.forEach((mention, index) => {
      checkObjectFields(mention, MENTION_KEYS, `$.requirement.operation_intent.mentions[${index}]`, errors);
    });
  }
  if (Array.isArray(intent.relations)) {
    intent.relations.forEach((relation, index) => {
      checkObjectFields(relation, RELATION_KEYS, `$.requirement.operation_intent.relations[${index}]`, errors);
    });
  }
  return errors;
}

/**
 * Return the frozen structural invalid reason for an evaluator-shaped input,
 * or null when the IR passes every structural rule. This deliberately contains
 * no coverage/state/resolution decisions.
 */
function structuralInvalidReason(input) {
  if (!hasOwn(input, 'operation_intent') || input.operation_intent === undefined || input.operation_intent === null) {
    return 'OPERATION_INTENT_MISSING';
  }
  if (typeof input.query !== 'string') return 'INTENT_SHAPE_INVALID';
  const q = input.query;
  const ir = input.operation_intent;
  if (!isPlainObject(ir)) return 'INTENT_SHAPE_INVALID';

  const errors = new Set();
  const add = (code) => errors.add(code);
  const mentionsRaw = ir.mentions;
  const relationsRaw = ir.relations;
  const mentions = Array.isArray(mentionsRaw) ? mentionsRaw : [];
  const relations = Array.isArray(relationsRaw) ? relationsRaw : [];

  if (Array.isArray(mentionsRaw) && mentionsRaw.length === 0) add('EMPTY_MENTIONS');
  if (ir.version !== 1) add('INTENT_SHAPE_INVALID');
  if (!Array.isArray(mentionsRaw)) add('INTENT_SHAPE_INVALID');
  else if (mentionsRaw.length > 32) add('INTENT_SHAPE_INVALID');
  if (!Array.isArray(relationsRaw)) add('INTENT_SHAPE_INVALID');
  else if (relationsRaw.length > 16) add('INTENT_SHAPE_INVALID');

  const mentionIds = new Set();
  const roleById = new Map();
  const spans = [];
  let boundaries = null;

  if (Array.isArray(mentionsRaw)) {
    for (const mention of mentionsRaw) {
      if (!isPlainObject(mention)) { add('INTENT_SHAPE_INVALID'); continue; }
      if (MENTION_FIELDS.some((key) => !hasOwn(mention, key))) add('INTENT_SHAPE_INVALID');

      if (!isMentionId(mention.id)) add('INTENT_SHAPE_INVALID');
      if (typeof mention.id === 'string') {
        if (mentionIds.has(mention.id)) add('INTENT_SHAPE_INVALID');
        mentionIds.add(mention.id);
        if (typeof mention.role === 'string') roleById.set(mention.id, mention.role);
      }

      if (typeof mention.quote !== 'string') add('INTENT_SHAPE_INVALID');
      const roleValid = typeof mention.role === 'string' && ROLES.has(mention.role);
      if (!roleValid) add('INTENT_SHAPE_INVALID');

      if (!hasOwn(mention, 'scope')) {
        add('INTENT_SHAPE_INVALID');
      } else if (mention.scope !== null && !OPERATION_INTENT_SUPPORTED_SCOPES.includes(mention.scope)) {
        add('ROLE_SCOPE_INVALID');
      } else if (roleValid && !roleAllowsScope(mention.role, mention.scope)) {
        add('ROLE_SCOPE_INVALID');
      }

      if (!hasOwn(mention, 'start') || !hasOwn(mention, 'end')) {
        add('INTENT_SHAPE_INVALID');
      } else {
        const { start, end } = mention;
        if (!Number.isInteger(start) || !Number.isInteger(end)) add('OFFSET_BOUNDARY_INVALID');
        else if (start < 0 || end > q.length || start >= end) add('OFFSET_BOUNDARY_INVALID');
        else {
          spans.push({ start, end });
          if (boundaries === null) boundaries = graphemeBoundarySet(q);
          if (!boundaries.has(start) || !boundaries.has(end)) add('OFFSET_BOUNDARY_INVALID');
          if (typeof mention.quote === 'string' && q.slice(start, end) !== mention.quote) add('QUOTE_MISMATCH');
        }
      }
    }
  }

  for (let i = 0; i < spans.length; i += 1) {
    for (let j = i + 1; j < spans.length; j += 1) {
      if (Math.max(spans[i].start, spans[j].start) < Math.min(spans[i].end, spans[j].end)) add('MENTION_OVERLAP');
    }
  }

  const relationIds = new Set();
  const membershipCounts = new Map();
  if (Array.isArray(relationsRaw)) {
    for (const relation of relationsRaw) {
      if (!isPlainObject(relation)) { add('INTENT_SHAPE_INVALID'); continue; }
      if (RELATION_FIELDS.some((key) => !hasOwn(relation, key))) add('INTENT_SHAPE_INVALID');

      if (!isRelationId(relation.id)) add('INTENT_SHAPE_INVALID');
      if (typeof relation.id === 'string') {
        if (relationIds.has(relation.id)) add('INTENT_SHAPE_INVALID');
        relationIds.add(relation.id);
      }

      const kindValid = typeof relation.kind === 'string' && RELATION_KINDS.has(relation.kind);
      if (!kindValid) add('INTENT_SHAPE_INVALID');
      if (!Array.isArray(relation.members)) { add('INTENT_SHAPE_INVALID'); continue; }
      if (relation.members.length === 0) add('RELATION_MEMBERSHIP_INVALID');

      const localMembers = new Set();
      for (const memberId of relation.members) {
        if (typeof memberId !== 'string' || !mentionIds.has(memberId) || localMembers.has(memberId)) {
          add('RELATION_MEMBER_INVALID');
        }
        if (typeof memberId === 'string') {
          localMembers.add(memberId);
          membershipCounts.set(memberId, (membershipCounts.get(memberId) || 0) + 1);
        }
      }

      if (kindValid && relation.members.length > 0) {
        const membersAre = (role) => relation.members.every((id) => roleById.get(id) === role);
        if (relation.kind === 'all_of' || relation.kind === 'sequence') {
          if (relation.members.length < 2 || !membersAre('required')) add('RELATION_MEMBERSHIP_INVALID');
        } else if (relation.kind === 'alternative') {
          if (!membersAre('alternative')) add('RELATION_MEMBERSHIP_INVALID');
        } else if (relation.kind === 'conditional') {
          if (!relation.members.some((id) => roleById.get(id) === 'uncertain')) add('RELATION_MEMBERSHIP_INVALID');
        }
      }
    }
  }
  for (const count of membershipCounts.values()) if (count > 1) add('RELATION_MEMBERSHIP_INVALID');

  if (hasOwn(input, 'legacy_operation_scope')) {
    const value = input.legacy_operation_scope;
    if (typeof value !== 'string') add('LEGACY_FIELD_TYPE_INVALID');
    else if (!OPERATION_INTENT_LEGACY_SCOPES.includes(value)) add('LEGACY_FIELD_ENUM_INVALID');
  }
  if (hasOwn(input, 'legacy_operation_scopes')) {
    const value = input.legacy_operation_scopes;
    if (!Array.isArray(value)) add('LEGACY_FIELD_TYPE_INVALID');
    else if (value.some((scope) => typeof scope !== 'string')) add('LEGACY_FIELD_TYPE_INVALID');
    else {
      if (value.length === 0 || value.length > OPERATION_INTENT_LEGACY_SCOPES.length) add('LEGACY_FIELD_SHAPE_INVALID');
      if (value.some((scope) => !OPERATION_INTENT_LEGACY_SCOPES.includes(scope))) add('LEGACY_FIELD_ENUM_INVALID');
      if (new Set(value).size !== value.length) add('DUPLICATE_SCOPE_PROJECTION');
      if (value.includes('unknown') && value.length > 1) add('LEGACY_FIELD_SHAPE_INVALID');
    }
  }

  return STRUCTURAL_PRIORITY.find((code) => errors.has(code)) || null;
}

function legacyProjection(input) {
  const hasScalar = hasOwn(input, 'legacy_operation_scope');
  const hasArray = hasOwn(input, 'legacy_operation_scopes');
  if (!hasScalar && !hasArray) return null;
  const required = input.operation_intent.mentions.filter((mention) => mention.role === 'required');
  const requiredSet = new Set(required.map((mention) => mention.scope));
  const assertions = [];
  if (hasScalar) assertions.push(new Set([input.legacy_operation_scope]));
  if (hasArray) assertions.push(new Set(input.legacy_operation_scopes));
  return {
    matches: assertions.every((set) => sameScopeSet(set, requiredSet)),
    required_scopes: canonicalScopes(requiredSet),
    assertions: assertions.length,
  };
}

function invalidFailureLayer(reasonCode) {
  if (reasonCode === 'OPERATION_INTENT_MISSING') return 'IR_MISSING';
  if (reasonCode === 'LEGACY_FIELD_TYPE_INVALID') return 'TYPE';
  if (reasonCode === 'LEGACY_FIELD_ENUM_INVALID') return 'ENUM';
  if (reasonCode === 'LEGACY_FIELD_SHAPE_INVALID' || reasonCode === 'DUPLICATE_SCOPE_PROJECTION') return 'SHAPE';
  return 'IR_STRUCTURE';
}

function failureLayerForOwnership(code) {
  return code === OPERATION_INTENT_CONTRACT_ERROR_CODES.SELF_REPORTED_SERVER_FIELD
    ? 'SELF_REPORTED_SERVER_FIELD'
    : 'UNKNOWN_FIELD';
}

function evaluatorInput(requirement, query, gateApplicable) {
  const input = { query, gate_applicable: gateApplicable };
  if (hasOwn(requirement, 'operation_intent')) input.operation_intent = requirement.operation_intent;
  // The raw model fields use production names operation_scope(s). The Phase 1
  // evaluator deliberately calls these assertion inputs legacy_operation_*(s).
  // Presence stays presence: explicit null is not absence.
  if (hasOwn(requirement, 'operation_scope')) input.legacy_operation_scope = requirement.operation_scope;
  if (hasOwn(requirement, 'operation_scopes')) input.legacy_operation_scopes = requirement.operation_scopes;
  return input;
}

/**
 * Validate the Phase 2 OperationIntent portion of a raw model requirement and
 * return the exact input the accepted Phase 1 evaluator would receive.
 *
 * `ok:true` means only that the candidate is structurally admissible to the
 * evaluator. It does NOT mean resolved/authorized and is NOT a second authority
 * field. Coverage, unresolved alternatives, projection mismatch and all other
 * state selection are deliberately left to Phase 1 evaluation. The
 * `legacy_projection` result is a diagnostic (matches true/false/null) and must
 * not be used as an authority result.
 *
 * @param {object} requirement Raw model `requirement` object.
 * @param {{query: string, gate_applicable: boolean}} options The caller (never
 *   the model) supplies the already-trimmed raw query and MUST explicitly
 *   supply the boolean applicability flag. This function does not decide
 *   production gate applicability and deliberately has no default.
 */
export function validateOperationIntentContract(requirement, { query, gate_applicable } = {}) {
  if (!isPlainObject(requirement)) {
    return {
      ok: false,
      errors: [fieldError('$.requirement', OPERATION_INTENT_CONTRACT_ERROR_CODES.INPUT_INVALID, 'requirement 应为对象。')],
      failure_layer: 'INPUT_INVALID',
      evaluator_input: null,
      legacy_projection: null,
    };
  }
  if (typeof query !== 'string') {
    return {
      ok: false,
      errors: [fieldError('$.query', OPERATION_INTENT_CONTRACT_ERROR_CODES.QUERY_REQUIRED, '必须向 Validator 提供原始用户 query。')],
      failure_layer: 'MISSING_INPUT',
      evaluator_input: null,
      legacy_projection: null,
    };
  }
  if (typeof gate_applicable !== 'boolean') {
    return {
      ok: false,
      errors: [fieldError(
        '$.gate_applicable',
        OPERATION_INTENT_CONTRACT_ERROR_CODES.GATE_APPLICABLE_REQUIRED,
        '调用方必须显式提供布尔 gate_applicable；不得从模型输入推断。',
      )],
      failure_layer: 'MISSING_INPUT',
      evaluator_input: null,
      legacy_projection: null,
    };
  }

  const input = evaluatorInput(requirement, query, gate_applicable);
  // The frozen evaluator short-circuits a non-applicable gate without reading
  // IR. Do the same here instead of claiming structural validation happened.
  if (!gate_applicable) {
    return { ok: true, errors: [], failure_layer: null, evaluator_input: input, legacy_projection: null };
  }

  const ownershipErrors = validateOperationIntentFieldOwnership(requirement);
  if (ownershipErrors.length) {
    return {
      ok: false,
      errors: ownershipErrors,
      failure_layer: failureLayerForOwnership(ownershipErrors[0].code),
      evaluator_input: null,
      legacy_projection: null,
    };
  }

  const reasonCode = structuralInvalidReason(input);
  if (reasonCode) {
    return {
      ok: false,
      errors: [fieldError(
        '$.requirement.operation_intent',
        reasonCode,
        `OperationIntent IR v1 未通过冻结结构验证：${reasonCode}`,
      )],
      failure_layer: invalidFailureLayer(reasonCode),
      evaluator_input: input,
      legacy_projection: null,
    };
  }

  return {
    ok: true,
    errors: [],
    failure_layer: null,
    evaluator_input: input,
    legacy_projection: legacyProjection(input),
  };
}
