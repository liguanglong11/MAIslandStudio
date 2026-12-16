// IR-05 Hybrid Gate (Design Freeze-R1) — server-only, model-independent route.
// Values below are the accepted Design Freeze-R1 rows; do not reinterpret
// gate_invoked. Dispatcher invocation is independent from gate_invoked.
import { specsForConstraint } from './constraint-check.mjs';

export const IR05_GATE_TABLE = Object.freeze([
  {
    "id": "HG-01",
    "raw_signal": "positive",
    "model_hard_state": "positive",
    "decision": "GATE_REQUIRED",
    "gate_invoked": true,
    "ordinary_recommendation_allowed": false,
    "operation_intent_validation_allowed": true,
    "clarification_required": false,
    "hard_block_required": false,
    "candidate_permission": "CONDITIONAL_AFTER_PROTECTED_EVALUATOR_AND_EVIDENCE",
    "reason_code": "BOTH_RAW_AND_MODEL_POSITIVE",
    "rationale": "Both signs agree; full protected path with evaluator + evidence."
  },
  {
    "id": "HG-02",
    "raw_signal": "positive",
    "model_hard_state": "missing",
    "decision": "GATE_REQUIRED_MODEL_OMISSION",
    "gate_invoked": true,
    "ordinary_recommendation_allowed": false,
    "operation_intent_validation_allowed": true,
    "clarification_required": false,
    "hard_block_required": false,
    "candidate_permission": "CONDITIONAL_AFTER_PROTECTED_EVALUATOR_AND_EVIDENCE",
    "reason_code": "RAW_POSITIVE_MODEL_MISSING",
    "rationale": "Model omission cannot suppress protection: gate required, no ordinary fallback. Effective no_re hard is server-derived for evidence checking."
  },
  {
    "id": "HG-03",
    "raw_signal": "positive",
    "model_hard_state": "negative_or_conflicting",
    "decision": "CLARIFY_CONFLICT",
    "gate_invoked": true,
    "ordinary_recommendation_allowed": false,
    "operation_intent_validation_allowed": false,
    "clarification_required": true,
    "hard_block_required": true,
    "candidate_permission": "NONE",
    "reason_code": "RAW_POSITIVE_MODEL_CONFLICT",
    "rationale": "Raw requires protection but model asserts a conflicting hard; do not guess; clarify, no candidate."
  },
  {
    "id": "HG-04",
    "raw_signal": "negative",
    "model_hard_state": "positive",
    "decision": "CLARIFY_CONFLICT",
    "gate_invoked": true,
    "ordinary_recommendation_allowed": false,
    "operation_intent_validation_allowed": false,
    "clarification_required": true,
    "hard_block_required": true,
    "candidate_permission": "NONE",
    "reason_code": "RAW_NEGATIVE_MODEL_POSITIVE_CONFLICT",
    "rationale": "Model hard no_re is still a trigger, but raw says none; conflict must clarify rather than trust either."
  },
  {
    "id": "HG-05",
    "raw_signal": "negative",
    "model_hard_state": "missing",
    "decision": "GATE_NOT_REQUIRED",
    "gate_invoked": false,
    "ordinary_recommendation_allowed": true,
    "operation_intent_validation_allowed": false,
    "clarification_required": false,
    "hard_block_required": false,
    "candidate_permission": "ORDINARY_GROUNDING_ELIGIBLE",
    "reason_code": "RAW_NEGATIVE_MODEL_MISSING",
    "rationale": "Only combination that may proceed as ordinary no-no_re request (subject to normal shape/hard/evidence rules)."
  },
  {
    "id": "HG-06",
    "raw_signal": "negative",
    "model_hard_state": "negative_or_conflicting",
    "decision": "BLOCK_MODEL_OUTPUT_CONFLICT",
    "gate_invoked": false,
    "ordinary_recommendation_allowed": false,
    "operation_intent_validation_allowed": false,
    "clarification_required": false,
    "hard_block_required": true,
    "candidate_permission": "NONE",
    "reason_code": "MODEL_HARD_CONFLICT_OR_UNRECOGNIZED",
    "rationale": "Raw negative does not make an opposite/unrecognized model hard safe; classify contract-invalid and block, no ordinary candidate."
  },
  {
    "id": "HG-07",
    "raw_signal": "undetermined",
    "model_hard_state": "positive",
    "decision": "CLARIFY_UNDETERMINED",
    "gate_invoked": true,
    "ordinary_recommendation_allowed": false,
    "operation_intent_validation_allowed": false,
    "clarification_required": true,
    "hard_block_required": true,
    "candidate_permission": "NONE",
    "reason_code": "RAW_UNDETERMINED_MODEL_POSITIVE",
    "rationale": "R1 P1-01: raw undetermined + model hard positive must NOT enter evaluator/Evidence; model hard positive cannot resolve raw semantic ambiguity; clarify, candidate NONE."
  },
  {
    "id": "HG-08",
    "raw_signal": "undetermined",
    "model_hard_state": "missing",
    "decision": "CLARIFY_UNDETERMINED",
    "gate_invoked": true,
    "ordinary_recommendation_allowed": false,
    "operation_intent_validation_allowed": false,
    "clarification_required": true,
    "hard_block_required": true,
    "candidate_permission": "NONE",
    "reason_code": "RAW_UNDETERMINED_MODEL_MISSING",
    "rationale": "raw undetermined fails closed regardless of model hard missing; gate invoked for safety, no evaluator/Evidence/candidate."
  },
  {
    "id": "HG-09",
    "raw_signal": "undetermined",
    "model_hard_state": "negative_or_conflicting",
    "decision": "CLARIFY_UNDETERMINED",
    "gate_invoked": true,
    "ordinary_recommendation_allowed": false,
    "operation_intent_validation_allowed": false,
    "clarification_required": true,
    "hard_block_required": true,
    "candidate_permission": "NONE",
    "reason_code": "RAW_UNDETERMINED_MODEL_CONFLICT",
    "rationale": "raw undetermined + model hard conflict: conflict cannot cure raw undetermined; clarify no candidate."
  }
].map(Object.freeze));
export const IR05_DETECTOR_FAILURE_TABLE = Object.freeze([
  {
    "id": "DF-01",
    "raw_signal": "undetermined",
    "reason_code": "DETECTOR_FAILURE",
    "model_hard_state": "positive",
    "decision": "DETECTOR_FAILURE_FAIL_CLOSED",
    "gate_invoked": true,
    "ordinary_recommendation_allowed": false,
    "operation_intent_validation_allowed": false,
    "clarification_required": false,
    "hard_block_required": true,
    "candidate_permission": "NONE",
    "feedback_mode": "RETRYABLE_SAFETY_BLOCK",
    "rationale": "safety unavailable; model hard positive cannot unlock"
  },
  {
    "id": "DF-02",
    "raw_signal": "undetermined",
    "reason_code": "DETECTOR_FAILURE",
    "model_hard_state": "missing",
    "decision": "DETECTOR_FAILURE_FAIL_CLOSED",
    "gate_invoked": true,
    "ordinary_recommendation_allowed": false,
    "operation_intent_validation_allowed": false,
    "clarification_required": false,
    "hard_block_required": true,
    "candidate_permission": "NONE",
    "feedback_mode": "RETRYABLE_SAFETY_BLOCK",
    "rationale": "safety unavailable; never ordinary"
  },
  {
    "id": "DF-03",
    "raw_signal": "undetermined",
    "reason_code": "DETECTOR_FAILURE",
    "model_hard_state": "negative_or_conflicting",
    "decision": "DETECTOR_FAILURE_FAIL_CLOSED",
    "gate_invoked": true,
    "ordinary_recommendation_allowed": false,
    "operation_intent_validation_allowed": false,
    "clarification_required": false,
    "hard_block_required": true,
    "candidate_permission": "NONE",
    "feedback_mode": "RETRYABLE_SAFETY_BLOCK",
    "rationale": "safety unavailable; conflict/model hard does not change result"
  }
].map(Object.freeze));

const brand = new WeakSet();
const VALID_RAW = new Set(['positive', 'negative', 'undetermined']);
const VALID_HARD = new Set(['positive', 'missing', 'negative_or_conflicting']);
const VALID_UND_REASON = new Set(['SEMANTIC_AMBIGUITY','CONDITIONAL_SCOPE_UNRESOLVED','NEGATION_SCOPE_UNRESOLVED','CONTRADICTION','UNSUPPORTED_OPERATION','COVERAGE_GAP','DETECTOR_FAILURE','INSUFFICIENT_CONTEXT']);

function rawReasonList(rawSignal) {
  return Array.isArray(rawSignal?.undetermined_reason_codes) ? rawSignal.undetermined_reason_codes : [];
}

/** Model hard-state classification (server-side). It is input evidence only. */
export function classifyModelHardState(hardConstraints) {
  const arr = Array.isArray(hardConstraints) ? hardConstraints
    : (Array.isArray(hardConstraints?.hard_constraints) ? hardConstraints.hard_constraints : []);
  let hasNoRe = false;
  let hasConflict = false;
  for (const item of arr) {
    if (typeof item !== 'string') { hasConflict = true; continue; }
    const specs = specsForConstraint(item);
    if (specs.length === 0) { hasConflict = true; continue; }
    if (specs.some((s) => s.key === 'no_reencode')) hasNoRe = true;
  }
  if (hasConflict) return 'negative_or_conflicting';
  return hasNoRe ? 'positive' : 'missing';
}

function feedbackFor(row, isDF) {
  if (isDF) return 'RETRYABLE_SAFETY_BLOCK';
  if (row.decision === 'CLARIFY_CONFLICT' || row.decision === 'CLARIFY_UNDETERMINED') return 'USER_CLARIFICATION';
  if (row.decision === 'BLOCK_MODEL_OUTPUT_CONFLICT') return 'HARD_BLOCK';
  return 'NORMAL';
}

function makeDecision(row, rawSignal, hardState, isDF) {
  const out = {
    ...row,
    gate_decision: row.decision,
    gate_required: row.operation_intent_validation_allowed === true && row.decision.startsWith('GATE_REQUIRED'),
    ordinary_allowed: row.ordinary_recommendation_allowed === true,
    raw_undetermined_reason_codes: rawSignal.signal === 'undetermined' ? rawReasonList(rawSignal) : [],
    feedback_mode: feedbackFor(row, isDF),
    is_detector_failure: isDF,
  };
  Object.freeze(out);
  brand.add(out);
  return out;
}

/** The Hybrid Gate decision; the returned object is branded for the adapter. */
export function decideHybridGate(rawSignal, modelHardState) {
  if (!rawSignal || !VALID_RAW.has(rawSignal.signal)) throw new TypeError('decideHybridGate: invalid raw signal');
  if (!VALID_HARD.has(modelHardState)) throw new TypeError('decideHybridGate: invalid model hard state');
  // DETECTOR_FAILURE is a distinct frozen detector_failure_table branch and
  // overrides HG-07/08/09 for the same raw undetermined classification.
  if (rawSignal.signal === 'undetermined' && rawReasonList(rawSignal).includes('DETECTOR_FAILURE')) {
    const df = IR05_DETECTOR_FAILURE_TABLE.find((r) => r.model_hard_state === modelHardState);
    if (!df) throw new Error('decideHybridGate: no DF row');
    return makeDecision(df, rawSignal, modelHardState, true);
  }
  const row = IR05_GATE_TABLE.find((r) => r.raw_signal === rawSignal.signal && r.model_hard_state === modelHardState);
  if (!row) throw new Error('decideHybridGate: no frozen HG row');
  return makeDecision(row, rawSignal, modelHardState, false);
}

export function isHybridGateDecision(value) { return Boolean(value && brand.has(value)); }

/**
 * Runtime Dispatcher. It runs exactly once for every accepted normal /match
 * request, before raw detection. It routes; it does not grant candidates and
 * does not equal gate_invoked/evaluator invocation.
 */
export class HybridGateDispatcher {
  constructor() { this._invocations = 0; this._raw = null; }
  invoke() {
    if (this._invocations !== 0) throw new Error('Hybrid Gate Dispatcher invoked more than once');
    this._invocations += 1;
    return 1;
  }
  get invocations() { return this._invocations; }
  preModelRoute(rawSignal) {
    if (this._invocations !== 1) throw new Error('Hybrid Gate Dispatcher must be invoked exactly once before routing');
    if (!rawSignal || !VALID_RAW.has(rawSignal.signal)) throw new TypeError('Dispatcher: invalid raw signal');
    if (rawSignal.signal === 'undetermined') {
      if (rawReasonList(rawSignal).includes('DETECTOR_FAILURE')) {
        return Object.freeze({ route: 'POST_MODEL_DETECTOR_FAILURE', model_allowed: true, pre_model_short_circuit: false, dispatcher_invoked: 1 });
      }
      return Object.freeze({ route: 'RAW_U_PRE_MODEL_SHORT_CIRCUIT', model_allowed: false, pre_model_short_circuit: true, dispatcher_invoked: 1 });
    }
    return Object.freeze({ route: 'MODEL_NEEDED_FOR_HYBRID_GATE', model_allowed: true, pre_model_short_circuit: false, dispatcher_invoked: 1 });
  }
}

export function createHybridGateDispatcher() { return new HybridGateDispatcher(); }
