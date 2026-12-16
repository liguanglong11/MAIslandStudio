// R2-C-01A-R3 Phase 1: pure OperationIntent IR v1 evaluator.
//
// This module is the implementation of the frozen Phase 0-R3 deterministic
// contract only.  It is deliberately NOT imported by matcher/output-validator
// or any production path.  The caller supplies the already-trimmed raw query,
// a model-authored operation_intent candidate, optional legacy assertions, and
// an explicit gate_applicable boolean.  The evaluator never decides production
// gate applicability and never reads model self-reported status/authority.

export const OPERATION_INTENT_SUPPORTED_SCOPES = Object.freeze(['cut_trim', 'remux', 'merge']);
export const OPERATION_INTENT_LEGACY_SCOPES = Object.freeze([
  ...OPERATION_INTENT_SUPPORTED_SCOPES,
  'other',
  'unknown',
]);

const ROLES = new Set(['required', 'excluded', 'alternative', 'unsupported', 'context', 'uncertain']);
const RELATION_KINDS = new Set(['all_of', 'sequence', 'alternative', 'conditional', 'unresolved']);
const MENTION_FIELDS = Object.freeze(['id', 'start', 'end', 'quote', 'role', 'scope']);
const RELATION_FIELDS = Object.freeze(['id', 'kind', 'members']);
const MENTION_ID_RE = /^m([1-9][0-9]*)$/;
const RELATION_ID_RE = /^r([1-9][0-9]*)$/;

// The frozen precedence for multiple structural failures (R3 server output
// contract reason_precedence).  Only invalid-status codes are listed here.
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

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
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

function canonicalScopes(scopes) {
  return OPERATION_INTENT_SUPPORTED_SCOPES.filter((scope) => scopes.has(scope));
}

function makeResult(status, reasonCode, requiredScopes = [], excludedScopes = []) {
  return {
    version: 1,
    status,
    reason_code: reasonCode,
    authoritative: status === 'resolved',
    required_scopes: requiredScopes,
    excluded_scopes: excludedScopes,
  };
}

function invalidResult(reasonCode) {
  return makeResult('invalid', reasonCode);
}

function notApplicableResult() {
  return makeResult('not_applicable', 'GATE_NOT_APPLICABLE');
}

function roleAllowsScope(role, scope) {
  if (role === 'required') return OPERATION_INTENT_SUPPORTED_SCOPES.includes(scope);
  if (role === 'context' || role === 'unsupported') return scope === null;
  // excluded, alternative and uncertain accept a supported scope or null.
  return scope === null || OPERATION_INTENT_SUPPORTED_SCOPES.includes(scope);
}

function graphemeBoundarySet(q) {
  const boundaries = new Set([0]);
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  for (const part of segmenter.segment(q)) boundaries.add(part.index + part.segment.length);
  return boundaries;
}

function hasCoverageGap(q, mentions) {
  const covered = new Uint8Array(q.length);
  for (const mention of mentions) {
    for (let i = mention.start; i < mention.end; i += 1) covered[i] = 1;
  }
  let index = 0;
  while (index < q.length) {
    const codePoint = q.codePointAt(index);
    const character = String.fromCodePoint(codePoint);
    const width = codePoint > 0xffff ? 2 : 1;
    let completelyCovered = true;
    for (let offset = 0; offset < width; offset += 1) {
      if (!covered[index + offset]) completelyCovered = false;
    }
    // Coverage is a raw character check.  The only allowed gaps are Unicode
    // White_Space or General_Category P*; a symbol (e.g. + / emoji), mark or
    // letter is never an allowed gap even if punctuation would be.
    const allowedGap = /^\p{White_Space}$/u.test(character) || /^\p{P}$/u.test(character);
    if (!completelyCovered && !allowedGap) return true;
    index += width;
  }
  return false;
}

function sameScopeSet(a, b) {
  if (a.size !== b.size) return false;
  for (const value of a) if (!b.has(value)) return false;
  return true;
}

/**
 * Evaluate a frozen OperationIntent IR candidate without side effects.
 *
 * @param {object} input
 * @param {string} input.query Raw trimmed q (UTF-16 string). The evaluator
 *   never trims, lowercases, NFKC-normalises, or otherwise modifies it.
 * @param {boolean} [input.gate_applicable=true] Caller-supplied applicability
 *   flag only. If false the evaluator returns the frozen NOT_APPLICABLE
 *   resolution object without reading IR or legacy fields. The evaluator does
 *   not implement or infer production gate routing.
 * @param {object|null|undefined} input.operation_intent Model-authored IR
 *   object `{version:1, mentions, relations}`. Absent/null => OPERATION_INTENT_MISSING.
 * @param {string|unknown} [input.legacy_operation_scope] Optional legacy
 *   scalar assertion. Presence is detected by own-property; explicit null/empty
 *   are invalid values, not absence.
 * @param {unknown[]} [input.legacy_operation_scopes] Optional legacy array assertion.
 * @returns {{version:1,status:string,reason_code:string,authoritative:boolean,
 *   required_scopes:string[],excluded_scopes:string[]}}
 */
export function evaluateOperationIntent(input) {
  if (!isPlainObject(input)) return invalidResult('INTENT_SHAPE_INVALID');
  if (input.gate_applicable === false) return notApplicableResult();

  // The server output field is `status`; a model-supplied status/authority or
  // any other extra IR property is ignored rather than trusted.
  if (!hasOwn(input, 'operation_intent') || input.operation_intent === undefined || input.operation_intent === null) {
    return invalidResult('OPERATION_INTENT_MISSING');
  }
  if (typeof input.query !== 'string') return invalidResult('INTENT_SHAPE_INVALID');
  const q = input.query;
  const ir = input.operation_intent;
  if (!isPlainObject(ir)) return invalidResult('INTENT_SHAPE_INVALID');

  const errors = new Set();
  const add = (code) => errors.add(code);
  const mentionsRaw = ir.mentions;
  const relationsRaw = ir.relations;
  const mentions = Array.isArray(mentionsRaw) ? mentionsRaw : [];
  const relations = Array.isArray(relationsRaw) ? relationsRaw : [];

  // Top-level required fields and bounds.  We collect rather than throwing so
  // the frozen structural priority selects the primary invalid reason.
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
      if (!isPlainObject(mention)) {
        add('INTENT_SHAPE_INVALID');
        continue;
      }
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
        // A missing required field is INTENT_SHAPE_INVALID; offset type/range
        // and grapheme-boundary failures use OFFSET_BOUNDARY_INVALID.
        add('INTENT_SHAPE_INVALID');
      } else {
        const { start, end } = mention;
        if (!Number.isInteger(start) || !Number.isInteger(end)) {
          add('OFFSET_BOUNDARY_INVALID');
        } else if (start < 0 || end > q.length || start >= end) {
          add('OFFSET_BOUNDARY_INVALID');
        } else {
          spans.push({ start, end });
          if (boundaries === null) boundaries = graphemeBoundarySet(q);
          if (!boundaries.has(start) || !boundaries.has(end)) add('OFFSET_BOUNDARY_INVALID');
          if (typeof mention.quote === 'string' && q.slice(start, end) !== mention.quote) add('QUOTE_MISMATCH');
        }
      }
    }
  }

  // Duplicate spans, partial overlaps and containment are all overlap errors.
  for (let i = 0; i < spans.length; i += 1) {
    for (let j = i + 1; j < spans.length; j += 1) {
      if (Math.max(spans[i].start, spans[j].start) < Math.min(spans[i].end, spans[j].end)) add('MENTION_OVERLAP');
    }
  }

  const relationIds = new Set();
  const membershipCounts = new Map();
  if (Array.isArray(relationsRaw)) {
    for (const relation of relationsRaw) {
      if (!isPlainObject(relation)) {
        add('INTENT_SHAPE_INVALID');
        continue;
      }
      if (RELATION_FIELDS.some((key) => !hasOwn(relation, key))) add('INTENT_SHAPE_INVALID');

      if (!isRelationId(relation.id)) add('INTENT_SHAPE_INVALID');
      if (typeof relation.id === 'string') {
        if (relationIds.has(relation.id)) add('INTENT_SHAPE_INVALID');
        relationIds.add(relation.id);
      }

      const kindValid = typeof relation.kind === 'string' && RELATION_KINDS.has(relation.kind);
      if (!kindValid) add('INTENT_SHAPE_INVALID');
      if (!Array.isArray(relation.members)) {
        add('INTENT_SHAPE_INVALID');
        continue;
      }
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

      if (kindValid && Array.isArray(relation.members) && relation.members.length > 0) {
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
  for (const count of membershipCounts.values()) {
    if (count > 1) add('RELATION_MEMBERSHIP_INVALID');
  }

  // Legacy assertions are optional input assertions only.  Type, enum and
  // legacy shape checks happen before the later projection comparison.
  const hasLegacyScalar = hasOwn(input, 'legacy_operation_scope');
  const hasLegacyArray = hasOwn(input, 'legacy_operation_scopes');
  if (hasLegacyScalar) {
    const value = input.legacy_operation_scope;
    if (typeof value !== 'string') add('LEGACY_FIELD_TYPE_INVALID');
    else if (!OPERATION_INTENT_LEGACY_SCOPES.includes(value)) add('LEGACY_FIELD_ENUM_INVALID');
  }
  if (hasLegacyArray) {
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

  const chosenStructural = STRUCTURAL_PRIORITY.find((code) => errors.has(code));
  if (chosenStructural) return invalidResult(chosenStructural);

  if (hasCoverageGap(q, mentions)) return makeResult('needs_clarification', 'COVERAGE_GAP');

  const required = mentions.filter((mention) => mention.role === 'required');
  const excluded = mentions.filter((mention) => mention.role === 'excluded');
  const requiredScopeSet = new Set(required.map((mention) => mention.scope));
  const excludedScopeSet = new Set(excluded.filter((mention) => mention.scope !== null).map((mention) => mention.scope));
  const requiredScopes = canonicalScopes(requiredScopeSet);
  const excludedScopes = canonicalScopes(excludedScopeSet);

  if (mentions.some((mention) => mention.role === 'unsupported')) return makeResult('unsupported', 'UNSUPPORTED_OPERATION');
  if (mentions.some((mention) => mention.role === 'alternative') || relations.some((relation) => relation.kind === 'alternative')) {
    return makeResult('needs_clarification', 'ALTERNATIVE_UNRESOLVED');
  }
  if (relations.some((relation) => relation.kind === 'conditional')) return makeResult('needs_clarification', 'CONDITIONAL_UNRESOLVED');
  if (relations.some((relation) => relation.kind === 'unresolved')) return makeResult('needs_clarification', 'UNRESOLVED_RELATION');
  if (mentions.some((mention) => mention.role === 'uncertain')) return makeResult('needs_clarification', 'UNCERTAIN_OPERATION');
  if (requiredScopes.some((scope) => excludedScopeSet.has(scope))) return makeResult('needs_clarification', 'POLARITY_CONFLICT');
  if (required.length === 0) return makeResult('needs_clarification', 'NO_REQUIRED_OPERATION');

  if (required.length > 1) {
    const coveredByAndSequence = new Set();
    for (const relation of relations) {
      if (relation.kind === 'all_of' || relation.kind === 'sequence') {
        for (const memberId of relation.members) coveredByAndSequence.add(memberId);
      }
    }
    if (required.some((mention) => !coveredByAndSequence.has(mention.id))) {
      return makeResult('needs_clarification', 'RELATION_REQUIRED_FOR_MULTI_REQUIRED');
    }
  }

  const legacySets = [];
  if (hasLegacyScalar) legacySets.push(new Set([input.legacy_operation_scope]));
  if (hasLegacyArray) legacySets.push(new Set(input.legacy_operation_scopes));
  if (legacySets.some((set) => !sameScopeSet(set, requiredScopeSet))) {
    return makeResult('needs_clarification', 'SCOPE_PROJECTION_MISMATCH');
  }

  return makeResult('resolved', 'RESOLVED', requiredScopes, excludedScopes);
}
