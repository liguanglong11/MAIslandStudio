// Server-side validation of untrusted model output. The model may select
// existing tool/evidence IDs only; it may not introduce URLs, quotes or facts.
import { OPERATION_SCOPES } from './constraint-definitions.mjs';
import { validateOperationScopesValue } from './operation-intent.mjs';
import { specsForConstraint } from './constraint-check.mjs';
import {
  OPERATION_INTENT_CONTRACT_ERROR_CODES,
  validateOperationIntentContract,
  validateOperationIntentFieldOwnership,
} from './operation-intent-contract.mjs';

export class ModelOutputError extends Error {
  constructor(code, message) { super(message); this.name = 'ModelOutputError'; this.code = code; }
}

/** Extract and parse a JSON object from text (optionally JSON-fenced). */
export function parseModelJson(text) {
  let s = String(text || '').trim();
  if (s.startsWith('```')) s = s.replace(/^```[a-zA-Z]*\s*/, '').replace(/\s*```$/, '');
  const first = s.indexOf('{'); const last = s.lastIndexOf('}');
  if (first < 0 || last < first) throw new ModelOutputError('INVALID_JSON', '模型输出中没有 JSON 对象');
  try { return JSON.parse(s.slice(first, last + 1)); }
  catch (e) { throw new ModelOutputError('INVALID_JSON', '模型输出的 JSON 无法解析'); }
}

const CLARITY = new Set(['clear', 'needs_clarification', 'insufficient_info']);
const FIT = new Set(['strong', 'possible', 'weak']);
const REQ_KEYS = new Set(['task', 'desired_outcome', 'scenario', 'hard_constraints', 'operation_scope', 'operation_scopes', 'operation_intent', 'soft_preferences', 'missing_information', 'clarity', 'clarifying_question']);
const CAND_KEYS = new Set(['tool_id', 'fit_level', 'evidence_ids', 'uncertainty']);
const STRING_ARRAY_KEYS = ['hard_constraints', 'soft_preferences', 'missing_information'];

function isPlainObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }

/**
 * The server-side OperationIntent gate applicability predicate. It mirrors the
 * existing production gate's condition: clarity is clear AND the decoded hard
 * constraint includes no_reencode. It never reads a model-supplied
 * gate_applicable field. The matcher uses this before calling validateModelShape
 * so the validator receives an explicit boolean from the caller.
 */
export function isOperationIntentGateApplicable(requirement) {
  if (!isPlainObject(requirement) || requirement.clarity !== 'clear') return false;
  if (!Array.isArray(requirement.hard_constraints)) return false;
  return requirement.hard_constraints.some((constraint) =>
    typeof constraint === 'string'
    && specsForConstraint(constraint).some((spec) => spec.key === 'no_reencode'));
}

function stringArray(v, path, errors, { maxItems = 10, maxLength = 160 } = {}) {
  if (!Array.isArray(v)) { errors.push({ path, message: '应为字符串数组' }); return []; }
  if (v.length > maxItems) { errors.push({ path, message: `最多 ${maxItems} 项` }); }
  const out = [];
  for (let i = 0; i < v.length; i++) {
    if (typeof v[i] !== 'string' || !v[i].trim() || v[i].length > maxLength) errors.push({ path: `${path}[${i}]`, message: `应为 1–${maxLength} 字非空字符串` });
    else out.push(v[i].trim());
  }
  return out;
}

/**
 * Validate and normalize the observable JSON shape; returns {ok, errors, value}.
 *
 * Phase 2 adds an opt-in OperationIntent path. Existing callers stay on the
 * old shape semantics. If they pass `query`, a model-authored operation_intent
 * is checked by the Phase 2 structural validator and
 * returns `operation_intent_validation` for the caller. This does not invoke
 * the Phase 1 evaluator and does not decide a resolution/status.
 * The caller, never the model, must explicitly pass a boolean gate_applicable
 * when operation_intent or requireOperationIntent is present. There is no
 * default. When gate_applicable is false, optional IR is ignored and the old
 * path is untouched. `requireOperationIntent:true` additionally turns a missing
 * IR into an error. Passing no query does not certify quote/offset/coverage.
 */
export function validateModelShape(raw, options = {}) {
  const errors = [];
  if (!isPlainObject(raw)) return { ok: false, errors: [{ path: '$', message: '顶层应为 JSON 对象' }] };
  for (const k of Object.keys(raw)) if (!['requirement', 'candidates', 'insufficient_reason'].includes(k)) errors.push({ path: `$.${k}`, message: '不允许的字段' });
  if (!isPlainObject(raw.requirement)) { errors.push({ path: '$.requirement', message: 'requirement 应为对象' }); }
  const req = isPlainObject(raw.requirement) ? raw.requirement : {};
  // A non-clear answer is expected to have no candidates. Some models omit an empty
  // top-level candidates array in that case; normalise it to [] rather than accepting
  // any nested candidate list as a recommendation.
  if (raw.candidates === undefined && CLARITY.has(req.clarity) && req.clarity !== 'clear') { /* normalised to [] below */ }
  else if (!Array.isArray(raw.candidates)) errors.push({ path: '$.candidates', message: 'candidates 应为数组' });
  // Requirement-level extra prose fields are ignored (not rendered or trusted).
  // Candidate and top-level extra fields remain errors: they could smuggle URLs/quotes.
  // The required fields and all used values are validated below.
  const requirement = {
    task: typeof req.task === 'string' ? req.task.trim() : '',
    desired_outcome: typeof req.desired_outcome === 'string' ? req.desired_outcome.trim() : '',
    scenario: typeof req.scenario === 'string' ? req.scenario.trim() : '',
    hard_constraints: stringArray(req.hard_constraints ?? [], '$.requirement.hard_constraints', errors).map((s) => s.trim()),
    soft_preferences: stringArray(req.soft_preferences ?? [], '$.requirement.soft_preferences', errors),
    missing_information: stringArray(req.missing_information ?? [], '$.requirement.missing_information', errors),
    clarity: typeof req.clarity === 'string' ? req.clarity : '',
    clarifying_question: typeof req.clarifying_question === 'string' ? req.clarifying_question.trim() : '',
  };
  // R2-C-01A: operation_scopes is the source of truth.  A legacy scalar is
  // accepted only as a one-element compatibility spelling, and must agree with
  // the new array if both are present.  A scope is never synthesized from a
  // missing value.  Conditional presence is checked after all shape parsing.
  let normalizedScopes;
  let legacyScope;
  if (req.operation_scope !== undefined) {
    if (typeof req.operation_scope !== 'string' || !OPERATION_SCOPES.includes(req.operation_scope.trim())) {
      errors.push({ path: '$.requirement.operation_scope', message: `operation_scope 必须为 ${OPERATION_SCOPES.join(' / ')} 之一` });
    } else {
      legacyScope = req.operation_scope.trim();
    }
  }
  if (req.operation_scopes !== undefined) {
    const checked = validateOperationScopesValue(req.operation_scopes);
    if (!checked.ok) errors.push({ path: '$.requirement.operation_scopes', message: checked.message });
    else normalizedScopes = checked.value;
  }
  if (legacyScope !== undefined) {
    if (req.operation_scopes === undefined) normalizedScopes = [legacyScope];
    else if (!normalizedScopes || normalizedScopes.length !== 1 || normalizedScopes[0] !== legacyScope) {
      errors.push({ path: '$.requirement.operation_scope', message: 'operation_scope 与 operation_scopes 冲突' });
    }
  }
  if (normalizedScopes) requirement.operation_scopes = normalizedScopes;
  const requiresNoReencode = (requirement.hard_constraints || []).some((constraint) =>
    specsForConstraint(constraint).some((spec) => spec.key === 'no_reencode'));
  if (requiresNoReencode && req.operation_scopes === undefined && req.operation_scope === undefined) {
    errors.push({ path: '$.requirement.operation_scopes', message: 'hard_constraints 含 不重新编码 时必须提供非空 operation_scopes' });
  }
  if (!CLARITY.has(requirement.clarity)) errors.push({ path: '$.requirement.clarity', message: 'clarity 必须为 clear / needs_clarification / insufficient_info' });
  if (req.task !== undefined && typeof req.task !== 'string') errors.push({ path: '$.requirement.task', message: 'task 应为字符串' });
  for (const k of ['desired_outcome', 'scenario', 'clarifying_question']) if (req[k] !== undefined && typeof req[k] !== 'string') errors.push({ path: `$.requirement.${k}`, message: '应为字符串' });
  if (requirement.clarity === 'clear' && !requirement.task) errors.push({ path: '$.requirement.task', message: 'clarity=clear 时 task 必填' });
  if (requirement.clarity === 'needs_clarification' && !requirement.clarifying_question) errors.push({ path: '$.requirement.clarifying_question', message: '需要澄清时应有问题' });
  if (typeof raw.insufficient_reason !== 'undefined' && raw.insufficient_reason !== null && typeof raw.insufficient_reason !== 'string') errors.push({ path: '$.insufficient_reason', message: '应为字符串或 null' });
  const candidates = [];
  if (Array.isArray(raw.candidates)) {
    if (raw.candidates.length > 3) errors.push({ path: '$.candidates', message: '最多返回 3 个候选' });
    const seen = new Set();
    for (let i = 0; i < Math.min(raw.candidates.length, 3); i++) {
      const c = raw.candidates[i]; const p = `$.candidates[${i}]`;
      if (!isPlainObject(c)) { errors.push({ path: p, message: '应为对象' }); continue; }
      for (const k of Object.keys(c)) if (!CAND_KEYS.has(k)) errors.push({ path: `${p}.${k}`, message: '不允许的字段（模型只能选择已有 ID，不能自造 URL/quote）' });
      if (typeof c.tool_id !== 'string' || !c.tool_id.trim()) errors.push({ path: `${p}.tool_id`, message: 'tool_id 必填字符串' });
      else if (seen.has(c.tool_id.trim())) errors.push({ path: `${p}.tool_id`, message: '同一 tool_id 不能重复' }); else seen.add(c.tool_id.trim());
      if (!FIT.has(c.fit_level)) errors.push({ path: `${p}.fit_level`, message: 'fit_level 必须为 strong / possible / weak' });
      if (!Array.isArray(c.evidence_ids)) errors.push({ path: `${p}.evidence_ids`, message: 'evidence_ids 应为数组' });
      let ids = [];
      if (Array.isArray(c.evidence_ids)) {
        if (c.evidence_ids.length > 4) errors.push({ path: `${p}.evidence_ids`, message: '最多 4 个证据' });
        ids = [...new Set(c.evidence_ids.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim()))];
        if (ids.length !== c.evidence_ids.length) errors.push({ path: `${p}.evidence_ids`, message: 'evidence_ids 不应有重复或空值' });
      }
      if (c.uncertainty !== undefined && typeof c.uncertainty !== 'string') errors.push({ path: `${p}.uncertainty`, message: '若提供则应为字符串' });
      candidates.push({ tool_id: c.tool_id?.trim?.() || c.tool_id || '', fit_level: c.fit_level, evidence_ids: ids, uncertainty: typeof c.uncertainty === 'string' ? c.uncertainty.trim() : '' });
    }
    if (requirement.clarity !== 'clear' && raw.candidates.length) errors.push({ path: '$.candidates', message: 'clarity 非 clear 时不应返回候选' });
  }
  // Phase 2-R1: applicability is an explicit server-caller input, not a model
  // field and not a validator default. The matcher computes it from the raw q
  // path's existing no_reencode hard-constraint predicate. When false, optional
  // model IR is irrelevant to the old path: ignore it without validating or
  // surfacing it. When true, validate with the original raw q. This validator
  // never calls the Phase 1 evaluator, changes gate/grounding, or grants
  // authority.
  let operationIntentValidation = null;
  const hasOperationIntent = isPlainObject(req)
    && Object.prototype.hasOwnProperty.call(req, 'operation_intent');
  const requireOperationIntent = options.requireOperationIntent === true;
  if (typeof options.gate_applicable !== 'boolean') {
    if (hasOperationIntent || requireOperationIntent) {
      errors.push({
        path: '$.gate_applicable',
        code: OPERATION_INTENT_CONTRACT_ERROR_CODES.GATE_APPLICABLE_REQUIRED,
        message: '校验 operation_intent 必须由调用方显式提供布尔 gate_applicable。',
      });
    }
  } else if (options.gate_applicable === true) {
    const ownershipErrors = validateOperationIntentFieldOwnership(req);
    for (const error of ownershipErrors) errors.push(error);
    if (hasOperationIntent || requireOperationIntent) {
      const query = typeof options.query === 'string' ? options.query : null;
      if (query === null) {
        errors.push({
          path: '$.requirement.operation_intent',
          code: OPERATION_INTENT_CONTRACT_ERROR_CODES.QUERY_REQUIRED,
          message: '校验 operation_intent 必须同时提供原始用户 query。',
        });
      } else if (!ownershipErrors.length) {
        operationIntentValidation = validateOperationIntentContract(req, {
          query,
          gate_applicable: true,
        });
        if (!operationIntentValidation.ok) {
          for (const error of operationIntentValidation.errors) errors.push(error);
        } else if (Object.prototype.hasOwnProperty.call(operationIntentValidation.evaluator_input, 'operation_intent')) {
          requirement.operation_intent = operationIntentValidation.evaluator_input.operation_intent;
        }
      }
    }
  }
  if (errors.length) return { ok: false, errors };
  const result = {
    ok: true,
    errors: [],
    value: {
      requirement,
      candidates,
      insufficient_reason: typeof raw.insufficient_reason === 'string' ? raw.insufficient_reason.trim() : '',
    },
  };
  // Null means that no opt-in Phase 2 validation was requested. Present object
  // is structural validation plus the evaluator_input adapter, not a resolution
  // or an authorization shortcut.
  if (operationIntentValidation) result.operation_intent_validation = operationIntentValidation;
  return result;
}

/** Pure shape check for a single candidate evidence reference. */
export function validateEvidenceReference(candidate, toolId) {
  if (!Array.isArray(candidate.evidence_ids) || candidate.evidence_ids.length === 0) return { ok: false, reason: 'missing_evidence' };
  if (candidate.tool_id !== toolId) return { ok: false, reason: 'wrong_tool' };
  return { ok: true };
}
