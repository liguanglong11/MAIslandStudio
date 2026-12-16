// Orchestration: q -> server Raw Detector -> Hybrid Gate/Dispatcher -> model
// (unless raw-undetermined pre-model short-circuit) -> Phase1 evaluator through
// the protected adapter -> server Evidence/hard-constraint grounding -> result.
import { getToolById } from '../../mvp0/src/repository.mjs';
import { parseModelJson, validateModelShape, ModelOutputError } from './output-validator.mjs';
import { checkHardConstraints, filterEvidenceForOperationScopes, specsForConstraint } from './constraint-check.mjs';
import { CONSTRAINT_DEFINITIONS } from './constraint-definitions.mjs';
import { buildCatalog, buildMatchMessages } from './prompt.mjs';
import { deriveRawNoReencodeSignal, makeDetectorFailureSignal, isDetectorFailureSignal } from './ir05-raw-signal.mjs';
import { classifyModelHardState, decideHybridGate, createHybridGateDispatcher } from './ir05-gate.mjs';
import { evaluateAuthorizedOperationIntent, isAuthoritativeOperationResolution } from './ir05-authoritative-evaluator.mjs';
import { normalizeIr05Policy, Ir05SafetyBlockError } from './ir05-policy.mjs';
import { deriveOperationIntent } from './operation-intent.mjs';

export class MatchInputError extends Error { constructor(message) { super(message); this.name = 'MatchInputError'; this.code = 'BAD_INPUT'; } }

const NO_RE_CANONICAL = CONSTRAINT_DEFINITIONS.find((s) => s.key === 'no_reencode').canonical;
const DETECTOR_FAILURE_SAFETY_MESSAGE = '检测器内部故障，安全匹配暂不可用；本次不展示候选，可稍后重试。';

export function validateNeed(input) {
  if (typeof input !== 'string') throw new MatchInputError('需求必须是文本。');
  const q = input.trim();
  if (q.length < 3) throw new MatchInputError('请至少输入 3 个字符描述你的需求。');
  if (q.length > 1500) throw new MatchInputError('需求文本最多 1500 个字符。');
  return q;
}

function emptyRequirement(question) {
  return {
    task: '', desired_outcome: '', scenario: '', hard_constraints: [], soft_preferences: [],
    missing_information: [], clarity: 'needs_clarification', clarifying_question: question,
  };
}

const RAW_CLARIFY_TEXT = {
  SEMANTIC_AMBIGUITY: '“不重新编码”的含义不够明确（例如“无损”不等于不重新编码）。请明确说明是否要求不重新编码，并给出具体操作范围。',
  CONDITIONAL_SCOPE_UNRESOLVED: '操作带有条件（如果/若/的话），条件是否适用尚不明确。请去掉条件或确认条件后重述你要执行的操作范围。',
  NEGATION_SCOPE_UNRESOLVED: '对“重新编码”的否定/双重否定作用域不明确。请直接说明是否允许重新编码，以及要执行的具体操作。',
  CONTRADICTION: '对是否重新编码的要求前后矛盾。请说明最终以哪一项为准，并重述唯一要求。',
  UNSUPPORTED_OPERATION: '请求包含当前不支持的额外操作；当前只支持裁切/修剪、更换封装、合并。请移除或替换该操作，或明确操作范围。',
  COVERAGE_GAP: '请求中有无法可靠分类的有效操作或限定语，尚不能确定完整操作范围。请用明确的裁切/更换封装/合并表达重述。',
  INSUFFICIENT_CONTEXT: '请求缺少判断所需的对象或上下文。请补充你指的是哪个操作/哪段内容，或直接重述操作范围。',
  DETECTOR_FAILURE: '安全匹配暂不可用，请稍后重试。',
};

function clarifyTextForRaw(reasons) {
  const first = Array.isArray(reasons) ? reasons[0] : null;
  return RAW_CLARIFY_TEXT[first] || '原始请求的安全判定尚未确定，请补充更明确的裁切/更换封装/合并操作范围。';
}

function clarifyTextForEvaluator(reasonCode) {
  const map = {
    COVERAGE_GAP: '操作意图结构没有覆盖原始请求的全部有效内容。请明确裁切/更换封装/合并的完整操作范围。',
    ALTERNATIVE_UNRESOLVED: '操作范围中存在尚未确定的备选方案。请确认最终要执行哪一个操作。',
    CONDITIONAL_UNRESOLVED: '操作关系带有未解决的条件。请确认条件是否适用并明确最终操作。',
    UNRESOLVED_RELATION: '多个操作之间的关系无法可靠表达。请明确它们是全部执行、依次执行还是只选一个。',
    UNCERTAIN_OPERATION: '操作意图中仍有不确定项。请确认实际要执行的操作范围。',
    POLARITY_CONFLICT: '同一个操作同时被要求和不做。请确认最终操作范围。',
    NO_REQUIRED_OPERATION: '请确认你实际需要的全部操作；当前没有明确要求执行的操作。请说明裁切/修剪、更换封装、合并中的至少一个。',
    RELATION_REQUIRED_FOR_MULTI_REQUIRED: '多个操作之间缺少明确关系。请说明它们是全部执行还是按顺序执行。',
    SCOPE_PROJECTION_MISMATCH: '操作范围声明与原始需求不一致。请确认真实的操作范围。',
  };
  return map[reasonCode] || `原始请求的操作范围尚不能完整确定（${reasonCode || 'NEEDS_CLARIFICATION'}）。请明确说明操作范围。`;
}

function clarifyTextForConflict(gateDecision, hardState) {
  if (gateDecision.decision === 'CLARIFY_CONFLICT') {
    if (gateDecision.id === 'HG-03') return '服务器从原始请求判定“不重新编码”是必要保护，但模型提交了冲突的硬约束。请确认是否明确要求不重新编码，以及具体操作范围。';
    if (gateDecision.id === 'HG-04') return '模型提交了“不重新编码”硬约束，但服务器原始请求没有同等结论。请明确最终是否要求不重新编码，并重述操作范围。';
  }
  return '原始请求与模型提交的硬约束无法一致。请明确最终是否要求不重新编码，并重述操作范围。';
}

function resultMeta(provider, response = null) {
  return {
    provider: provider.provider, model: response?.model || provider.model, mode: provider.mode, usage: response?.usage || null,
  };
}

function safeErrorSummary(error) {
  return { name: error?.name || 'Error', code: error?.code || null, message: typeof error?.message === 'string' ? error.message.slice(0, 300) : null };
}

function ir05Trace({
  dispatcherInvoked = 1, modelCalled = false, modelHardState = null, rawSignal = null, gateDecision = null,
  phase1EvaluatorCalled = 0, evidenceChecked = false, candidateCount = 0, feedbackMode = null,
  finalState = null, operationIntentStatus = null, gateInvoked = undefined,
  gateDecisionName = null, gateBranch = null, gateRequired = null, policyMode = 'ENFORCE',
  operationIntentValidationCalled = 0,
}) {
  return {
    dispatcher_invoked: dispatcherInvoked,
    model_called: modelCalled === true,
    model_hard_state: modelHardState,
    raw_signal: rawSignal?.signal ?? null,
    raw_reason_code: rawSignal?.reason_code ?? null,
    raw_undetermined_reason_codes: rawSignal?.undetermined_reason_codes ?? [],
    raw_uncovered_action_spans: Array.isArray(rawSignal?.uncovered_action_spans) ? rawSignal.uncovered_action_spans.length : 0,
    gate_decision: gateDecisionName ?? gateDecision?.decision ?? null,
    gate_branch: gateBranch ?? gateDecision?.id ?? null,
    gate_invoked: gateInvoked !== undefined ? gateInvoked : (gateDecision ? gateDecision.gate_invoked : null),
    gate_invoked_state: (gateInvoked !== undefined ? gateInvoked : (gateDecision ? gateDecision.gate_invoked : null)) === null ? 'NOT_APPLICABLE_DO_NOT_FABRICATE' : undefined,
    gate_required: gateRequired ?? (gateDecision ? gateDecision.gate_required : null),
    clarification_required: gateDecision ? gateDecision.clarification_required : null,
    hard_block_required: gateDecision ? gateDecision.hard_block_required : null,
    candidate_permission: gateDecision ? gateDecision.candidate_permission : null,
    ordinary_recommendation_allowed: gateDecision ? gateDecision.ordinary_recommendation_allowed : null,
    operation_intent_validation_allowed: gateDecision ? gateDecision.operation_intent_validation_allowed : null,
    operation_intent_validation_called: operationIntentValidationCalled,
    gate_reason_code: gateDecision ? gateDecision.reason_code : null,
    phase1_evaluator_called: phase1EvaluatorCalled,
    evidence_checked: evidenceChecked === true,
    candidate_count: candidateCount,
    feedback_mode: feedbackMode ?? gateDecision?.feedback_mode ?? null,
    final_state: finalState ?? gateDecision?.decision ?? null,
    operation_intent_status: operationIntentStatus,
    policy_mode: policyMode,
  };
}

function attachIr05(result, trace) {
  result.ir05 = trace;
  result.meta = {
    ...(result.meta || {}),
    ir05: trace,
    dispatcher_invoked: trace.dispatcher_invoked,
    model_called: trace.model_called,
    gate_invoked: trace.gate_invoked,
    phase1_evaluator_called: trace.phase1_evaluator_called,
    gate_decision: trace.gate_decision,
    raw_signal: trace.raw_signal,
  };
  return result;
}

function makeClarificationResult({ provider, response = null, requirement, message, trace, insufficientReason = null, rejectedCount = 0 }) {
  requirement.clarity = 'needs_clarification';
  requirement.clarifying_question = message;
  return attachIr05({
    requirement,
    candidates: [],
    insufficient_reason: insufficientReason,
    rejected_count: rejectedCount,
    meta: resultMeta(provider, response),
  }, trace);
}

function mustHaveOperationIntent(shape) {
  return Boolean(shape && shape.operation_intent_validation && shape.operation_intent_validation.ok === true
    && shape.operation_intent_validation.evaluator_input);
}

function sameScopeSet(a, b) {
  const aa = new Set(a || []); const bb = new Set(b || []);
  if (aa.size !== bb.size) return false;
  for (const value of aa) if (!bb.has(value)) return false;
  return true;
}

function expectedRawOperationScopes(rawSignal, query) {
  // The legacy lexical parser is used ONLY as a cross-check hint for supported
  // operation scopes. It is never the gate authority and cannot call evidence.
  // If its old lexicon is incomplete, the raw detector's own closed cue scan
  // (already positive for this path) supplies the conservative expected set.
  const old = deriveOperationIntent(query);
  if (old.kind === 'known') return old.scopes;
  return Array.isArray(rawSignal.recognized_operation_scopes) ? rawSignal.recognized_operation_scopes : [];
}

function rawPositiveSpansCoveredByIR(rawSignal, operationIntent) {
  const spans = Array.isArray(rawSignal?.matched_spans) ? rawSignal.matched_spans.filter((s) => s.polarity === 'positive') : [];
  const mentions = Array.isArray(operationIntent?.mentions) ? operationIntent.mentions : [];
  return spans.every((s) => mentions.some((m) => m.start <= s.start && m.end >= s.end && typeof m.quote === 'string' && m.quote === rawSignal.query.slice(m.start, m.end)));
}

/**
 * Validate model candidate references and apply server-side hard constraints.
 * The third argument is server-only context. For gate-required requests it
 * requires the branded authoritative resolution and takes scopes/constraints
 * from that server path, never from model-declared scopes.
 */
export function groundModelOutput(db, modelValue, options = {}) {
  const gateRequired = options.gateDecision?.gate_required === true;
  let requiredScopes = options.requiredScopes;
  let resolution = null;
  if (gateRequired) {
    if (!isAuthoritativeOperationResolution(options.authoritativeResolution)) {
      throw new Error('IR05_AUTHORITY_REJECTED: gate-required grounding requires a branded authoritative resolution');
    }
    resolution = options.authoritativeResolution.resolution;
    if (resolution.status !== 'resolved') throw new Error('IR05_AUTHORITY_REJECTED: only resolved may reach evidence');
    requiredScopes = resolution.required_scopes;
    if (!Array.isArray(requiredScopes) || requiredScopes.length === 0) throw new Error('IR05_AUTHORITY_REJECTED: resolved required_scopes missing');
  } else if (options.gateDecision && options.gateDecision.ordinary_allowed !== true) {
    throw new Error('IR05_AUTHORITY_REJECTED: gate decision does not allow this grounding path');
  }

  const effectiveHardConstraints = Array.isArray(options.effectiveHardConstraints)
    ? options.effectiveHardConstraints
    : (modelValue.requirement.hard_constraints || []);
  const scopeContext = gateRequired ? requiredScopes : modelValue.requirement.operation_scopes;
  const accepted = []; const rejected = [];
  for (const c of modelValue.candidates) {
    const reasons = [];
    const tool = getToolById(db, c.tool_id);
    if (!tool) reasons.push('unknown_tool_id');
    const evidenceRows = [];
    if (!Array.isArray(c.evidence_ids) || c.evidence_ids.length === 0) reasons.push('missing_evidence');
    for (const id of c.evidence_ids) {
      const e = db.prepare('SELECT * FROM evidence WHERE evidence_id = ?').get(id);
      if (!e) { reasons.push(`unknown_evidence_id:${id}`); continue; }
      if (e.tool_id !== c.tool_id) { reasons.push(`evidence_wrong_tool:${id}`); continue; }
      if (e.verification_status !== 'verified') { reasons.push(`evidence_unverified:${id}`); continue; }
      evidenceRows.push(e);
    }
    if (reasons.length === 0 && evidenceRows.length === 0) reasons.push('missing_evidence');
    if (reasons.length === 0) {
      const constraint = checkHardConstraints(effectiveHardConstraints, evidenceRows, { operation_scopes: scopeContext });
      if (!constraint.ok) reasons.push(`hard_constraint_unverified:${constraint.message}`);
    }
    if (reasons.length) { rejected.push({ tool_id: c.tool_id, reasons }); continue; }
    const requiresNoReencode = effectiveHardConstraints.some((constraint) =>
      specsForConstraint(constraint).some((spec) => spec.key === 'no_reencode'));
    const finalEvidenceRows = requiresNoReencode
      ? filterEvidenceForOperationScopes(evidenceRows, scopeContext || [])
      : evidenceRows;
    accepted.push({
      tool_id: c.tool_id, name: tool.name, fit_level: c.fit_level,
      matched_requirement: modelValue.requirement.task,
      reason: finalEvidenceRows.map((e) => e.claim).join('；'),
      uncertainty: c.uncertainty || '仅根据当前数据库记录与已核验证据给出候选建议，不代表对所有工具的完整比较。',
      evidence: finalEvidenceRows.map((e) => ({
        evidence_id: e.evidence_id, quote: e.quote, claim: e.claim, source_url: e.source_url,
        source_title: e.source_title, source_type: e.source_type, verification_status: e.verification_status, verified_at: e.verified_at,
      })),
    });
  }
  return { accepted, rejected };
}

function invalidShapeError(errors) {
  const first = errors.slice(0, 4).map((e) => `${e.path}: ${e.message}`).join('; ');
  return new ModelOutputError('INVALID_SHAPE', `模型输出不符合 JSON 结构：${first}`);
}

function plainRequired(result) {
  return {
    requirement: result.requirement, candidates: result.candidates,
    insufficient_reason: result.insufficient_reason, rejected_count: result.rejected_count,
  };
}

function attachTraceToError(error, trace) {
  if (error && typeof error === 'object') {
    error.ir05 = trace;
    error.meta = { ...(error.meta || {}), ir05: trace };
  }
  return error;
}


function detectorFailureAfterModelError(error, { rawSignal, dispatcherInvoked, policyMode, stage, modelCalled = true }) {
  const internalFailure = { stage, ...safeErrorSummary(error) };
  const failureDecision = {
    id: null,
    decision: 'DETECTOR_FAILURE_FAIL_CLOSED',
    gate_invoked: true,
    gate_required: false,
    clarification_required: false,
    hard_block_required: true,
    candidate_permission: 'NONE',
    ordinary_recommendation_allowed: false,
    operation_intent_validation_allowed: false,
    reason_code: 'DETECTOR_FAILURE',
    feedback_mode: 'RETRYABLE_SAFETY_BLOCK',
  };
  const trace = ir05Trace({
    dispatcherInvoked, rawSignal, modelCalled, gateDecision: failureDecision,
    feedbackMode: 'RETRYABLE_SAFETY_BLOCK', finalState: 'DETECTOR_FAILURE_FAIL_CLOSED', policyMode,
  });
  trace.internal_failure = internalFailure;
  const safetyError = new Ir05SafetyBlockError(DETECTOR_FAILURE_SAFETY_MESSAGE, 'RETRYABLE_SAFETY_BLOCK');
  safetyError.cause = error;
  safetyError.internal_failure = internalFailure;
  return attachTraceToError(safetyError, trace);
}

/**
 * Main production matching pipeline. The raw detector is called before Prompt
 * or provider. Only raw-undetermined DETECTOR_FAILURE (the frozen DF defensive
 * branch) still calls the model to obtain its actual model_hard_state; all
 * ordinary raw-undetermined causes short-circuit before the model.
 *
 * @param {{db:object,provider:object,query:string,ir05Policy?:object|string,
 *   rawDetector?:function}} options
 */
export async function matchNeed({ db, provider, query, ir05Policy = null, rawDetector = deriveRawNoReencodeSignal }) {
  const q = validateNeed(query);
  const catalog = buildCatalog(db);
  if (!catalog.length) throw new MatchInputError('工具库为空。');

  const dispatcher = createHybridGateDispatcher();
  dispatcher.invoke(); // exactly once for every accepted normal /match request
  const policy = normalizeIr05Policy(ir05Policy);

  if (policy.mode === 'SAFE_BLOCK') {
    const trace = ir05Trace({
      dispatcherInvoked: dispatcher.invocations, gateInvoked: null, gateDecisionName: 'SAFE_BLOCK_GLOBAL',
      feedbackMode: 'RETRYABLE_SAFETY_BLOCK', finalState: 'SAFE_BLOCK_GLOBAL', policyMode: policy.mode,
    });
    const error = new Ir05SafetyBlockError('IR-05 安全匹配保护已启用，本次请求不展示候选。', 'RETRYABLE_SAFETY_BLOCK');
    throw attachTraceToError(error, trace);
  }

  let rawSignal;
  try { rawSignal = rawDetector(q); }
  catch (error) { rawSignal = makeDetectorFailureSignal(q, undefined, 'detector_threw'); }
  if (!rawSignal || rawSignal.query !== q || !['positive', 'negative', 'undetermined'].includes(rawSignal.signal)) {
    rawSignal = makeDetectorFailureSignal(q, undefined, 'invalid_raw_signal');
  }
  const dispatch = dispatcher.preModelRoute(rawSignal);

  if (dispatch.route === 'RAW_U_PRE_MODEL_SHORT_CIRCUIT') {
    const trace = ir05Trace({
      dispatcherInvoked: dispatcher.invocations, rawSignal, modelCalled: false, gateInvoked: null,
      gateDecisionName: 'CLARIFY_UNDETERMINED', feedbackMode: 'USER_CLARIFICATION',
      finalState: 'RAW_U_PRE_MODEL_SHORT_CIRCUIT', policyMode: policy.mode,
    });
    return makeClarificationResult({
      provider, requirement: emptyRequirement(clarifyTextForRaw(rawSignal.undetermined_reason_codes)),
      message: clarifyTextForRaw(rawSignal.undetermined_reason_codes), trace,
    });
  }

  let response; let parsed; let baseValue; let hardState; let gateDecision;
  let modelStage = 'buildMatchMessages';
  let modelInvoked = false;
  try {
    const requiresIR = rawSignal.signal === 'positive';
    const messages = buildMatchMessages(q, catalog, { operationIntentRequired: requiresIR });
    modelStage = 'provider.complete';
    modelInvoked = true;
    response = await provider.complete({ messages, query: q });
    modelStage = 'parseModelJson';
    parsed = parseModelJson(response.content);
    // Base shape only first: gate/hard state must be computed server-side.
    modelStage = 'validateModelShape';
    const baseShape = validateModelShape(parsed, { query: q, gate_applicable: false });
    if (!baseShape.ok) throw invalidShapeError(baseShape.errors);
    baseValue = baseShape.value;
    modelStage = 'classifyModelHardState';
    hardState = classifyModelHardState(baseValue.requirement.hard_constraints);
    modelStage = 'decideHybridGate';
    gateDecision = decideHybridGate(rawSignal, hardState);
  } catch (error) {
    // Once the Raw Detector is in DETECTOR_FAILURE, a later model-stage error
    // must not escape as an ordinary LLM/model-output failure. Only this
    // already-failed-detector condition activates this conversion.
    if (isDetectorFailureSignal(rawSignal)) {
      throw detectorFailureAfterModelError(error, {
        rawSignal, dispatcherInvoked: dispatcher.invocations, policyMode: policy.mode, stage: modelStage, modelCalled: modelInvoked,
      });
    }
    throw error;
  }

  let trace = ir05Trace({
    dispatcherInvoked: dispatcher.invocations, rawSignal, modelCalled: true, modelHardState: hardState,
    gateDecision, policyMode: policy.mode,
  });

  if (gateDecision.is_detector_failure) {
    trace = ir05Trace({
      dispatcherInvoked: dispatcher.invocations, rawSignal, modelCalled: true, modelHardState: hardState,
      gateDecision, phase1EvaluatorCalled: 0, feedbackMode: 'RETRYABLE_SAFETY_BLOCK',
      finalState: 'DETECTOR_FAILURE_FAIL_CLOSED', policyMode: policy.mode,
    });
    const error = new Ir05SafetyBlockError(DETECTOR_FAILURE_SAFETY_MESSAGE, 'RETRYABLE_SAFETY_BLOCK');
    throw attachTraceToError(error, trace);
  }

  if (gateDecision.decision === 'GATE_REQUIRED' || gateDecision.decision === 'GATE_REQUIRED_MODEL_OMISSION') {
    // A non-clear model response cannot become a candidate. Preserve its
    // clarification / insufficient information; no evaluator is called.
    if (baseValue.requirement.clarity !== 'clear') {
      const req = { ...baseValue.requirement };
      const result = attachIr05({
        requirement: req, candidates: [], insufficient_reason: baseValue.insufficient_reason,
        rejected_count: baseValue.candidates.length, meta: resultMeta(provider, response),
      }, trace);
      return result;
    }

    // F-01: a raw-positive no-reencode signal with no server-determined
    // supported operation must never let the model supply the missing scope.
    // Clarify before contract/evaluator validation or any evidence grounding.
    const expectedRawScopes = expectedRawOperationScopes(rawSignal, q);
    if (rawSignal.signal === 'positive' && expectedRawScopes.length === 0) {
      trace = { ...trace, final_state: 'NEEDS_CLARIFICATION', feedback_mode: 'USER_CLARIFICATION' };
      return makeClarificationResult({
        provider, response, requirement: baseValue.requirement,
        message: clarifyTextForEvaluator('NO_REQUIRED_OPERATION'), trace, rejectedCount: baseValue.candidates.length,
      });
    }

    trace.operation_intent_validation_called = 1;
    let irShape;
    try { irShape = validateModelShape(parsed, { query: q, gate_applicable: true, requireOperationIntent: true }); }
    catch (error) { throw attachTraceToError(error, trace); }
    if (!irShape.ok) throw attachTraceToError(invalidShapeError(irShape.errors), trace);
    const value = irShape.value;
    if (!mustHaveOperationIntent(irShape)) throw attachTraceToError(invalidShapeError([{ path: '$.requirement.operation_intent', message: '缺少可用 OperationIntent 合同' }]), trace);

    let envelope;
    try { envelope = evaluateAuthorizedOperationIntent({ gateDecision, contractResult: irShape.operation_intent_validation, query: q }); }
    catch (error) { throw attachTraceToError(error, trace); }
    trace.phase1_evaluator_called = 1;
    const resolution = envelope.resolution;
    trace.operation_intent_status = resolution.status;
    value.requirement.operation_intent_resolution = resolution;

    if (resolution.status === 'needs_clarification') {
      trace = { ...trace, final_state: 'NEEDS_CLARIFICATION', feedback_mode: 'USER_CLARIFICATION' };
      return makeClarificationResult({
        provider, response, requirement: value.requirement,
        message: clarifyTextForEvaluator(resolution.reason_code), trace, rejectedCount: value.candidates.length,
      });
    }
    if (resolution.status === 'unsupported') {
      trace = { ...trace, final_state: 'UNSUPPORTED_OR_SCOPE_CONFLICT', feedback_mode: 'USER_CLARIFICATION' };
      return makeClarificationResult({
        provider, response, requirement: value.requirement,
        message: '该操作不在服务器支持范围（只支持裁切/修剪、更换封装、合并），本次不展示候选。请调整操作后重试。', trace, rejectedCount: value.candidates.length,
      });
    }
    if (resolution.status === 'invalid') {
      throw attachTraceToError(new ModelOutputError('INVALID_SHAPE', `OperationIntent 结构合同失败：${resolution.reason_code}`), trace);
    }
    if (resolution.status !== 'resolved') {
      throw attachTraceToError(new ModelOutputError('INVALID_SHAPE', `未授权的 OperationIntent 状态：${resolution.status}`), trace);
    }

    if (!rawPositiveSpansCoveredByIR(rawSignal, value.requirement.operation_intent)) {
      trace = { ...trace, final_state: 'SEMANTIC_CONFLICT_CLARIFY', feedback_mode: 'USER_CLARIFICATION' };
      return makeClarificationResult({
        provider, response, requirement: value.requirement,
        message: '原始请求中“不重新编码”的原文片段未被模型 OperationIntent 的 mention 完整覆盖。请确认并重述操作范围。', trace, rejectedCount: value.candidates.length,
      });
    }
    if (!sameScopeSet(expectedRawScopes, resolution.required_scopes)) {
      trace = { ...trace, final_state: 'SEMANTIC_CONFLICT_CLARIFY', feedback_mode: 'USER_CLARIFICATION' };
      return makeClarificationResult({
        provider, response, requirement: value.requirement,
        message: '原始请求中的操作范围与 OperationIntent 的 required scopes 不一致。请确认完整的裁切/更换封装/合并操作范围。', trace, rejectedCount: value.candidates.length,
      });
    }

    const effectiveHardConstraints = [...new Set([...(value.requirement.hard_constraints || []), NO_RE_CANONICAL])];
    let grounded = { accepted: [], rejected: [] };
    try {
      grounded = groundModelOutput(db, value, {
        gateDecision, authoritativeResolution: envelope, requiredScopes: resolution.required_scopes, effectiveHardConstraints,
      });
    } catch (error) { throw attachTraceToError(error, trace); }
    trace.evidence_checked = true;
    const candidateList = grounded.accepted;
    let insufficientReason = value.insufficient_reason || '';
    if (!candidateList.length) insufficientReason = grounded.rejected.length
      ? '模型返回的候选未通过服务端证据/硬约束校验，未展示任何推荐。'
      : '当前没有工具能得到现有证据的支持。';
    trace = { ...trace, final_state: 'CONTINUE_TO_SCOPE_EVIDENCE', feedback_mode: 'NORMAL', candidate_count: candidateList.length };
    return attachIr05({
      requirement: value.requirement, candidates: candidateList,
      insufficient_reason: insufficientReason || null, rejected_count: grounded.rejected.length,
      meta: resultMeta(provider, response),
    }, trace);
  }

  if (gateDecision.decision === 'CLARIFY_CONFLICT' || gateDecision.decision === 'CLARIFY_UNDETERMINED') {
    trace = { ...trace, final_state: gateDecision.decision, feedback_mode: 'USER_CLARIFICATION' };
    return makeClarificationResult({
      provider, response, requirement: baseValue.requirement,
      message: gateDecision.decision === 'CLARIFY_UNDETERMINED'
        ? '原始请求的安全判定尚不能唯一确定。请补充或重述明确的操作范围。'
        : clarifyTextForConflict(gateDecision, hardState),
      trace, rejectedCount: baseValue.candidates.length,
    });
  }

  if (gateDecision.decision === 'BLOCK_MODEL_OUTPUT_CONFLICT') {
    baseValue.requirement.clarity = 'insufficient_info';
    baseValue.requirement.clarifying_question = '';
    baseValue.insufficient_reason = '模型输出包含无法由服务器硬约束词表确认的冲突项；本次不展示候选。请调整明确、受支持的硬约束后重试。';
    trace = { ...trace, final_state: 'BLOCK_MODEL_OUTPUT_CONFLICT', feedback_mode: 'HARD_BLOCK' };
    return attachIr05({
      requirement: baseValue.requirement, candidates: [], insufficient_reason: baseValue.insufficient_reason,
      rejected_count: baseValue.candidates.length, meta: resultMeta(provider, response),
    }, trace);
  }

  if (gateDecision.decision === 'GATE_NOT_REQUIRED' && gateDecision.ordinary_allowed === true) {
    // Only HG-05 may use ordinary grounding. No old regex gate authority now.
    let grounded = { accepted: [], rejected: [] };
    if (baseValue.requirement.clarity === 'clear') {
      try { grounded = groundModelOutput(db, baseValue, { gateDecision }); }
      catch (error) { throw attachTraceToError(error, trace); }
      trace.evidence_checked = true;
    }
    const candidateList = baseValue.requirement.clarity === 'clear' ? grounded.accepted : [];
    let insufficientReason = baseValue.insufficient_reason || '';
    if (baseValue.requirement.clarity === 'clear' && candidateList.length === 0) {
      if (!insufficientReason) insufficientReason = grounded.rejected.length
        ? '模型返回的候选未通过服务端证据/硬约束校验，未展示任何推荐。'
        : '当前没有工具能得到现有证据的支持。';
    }
    trace = { ...trace, final_state: 'NORMAL_ORDINARY', feedback_mode: 'NORMAL', candidate_count: candidateList.length };
    return attachIr05({
      requirement: baseValue.requirement, candidates: candidateList,
      insufficient_reason: insufficientReason || null, rejected_count: grounded.rejected.length,
      meta: resultMeta(provider, response),
    }, trace);
  }

  // Defensive fail-closed for an unexpected gate combination.
  const error = new Ir05SafetyBlockError('IR-05 安全 gate 返回未知/不许可状态，本次不展示候选。', 'RETRYABLE_SAFETY_BLOCK');
  trace = { ...trace, final_state: 'UNKNOWN_GATE_STATE', feedback_mode: 'RETRYABLE_SAFETY_BLOCK' };
  throw attachTraceToError(error, trace);
}
