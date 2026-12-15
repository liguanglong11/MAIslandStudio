// Orchestration: one LLM call -> strict shape validation -> independent
// database/tool/evidence/hard-constraint checks -> grounded result for the UI.
import { getToolById } from '../../mvp0/src/repository.mjs';
import { isOperationIntentGateApplicable, parseModelJson, validateModelShape, ModelOutputError } from './output-validator.mjs';
import { checkHardConstraints, filterEvidenceForOperationScopes, specsForConstraint } from './constraint-check.mjs';
import { evaluateOperationIntentGate } from './operation-intent.mjs';
import { buildCatalog, buildMatchMessages } from './prompt.mjs';

export class MatchInputError extends Error { constructor(message) { super(message); this.name = 'MatchInputError'; this.code = 'BAD_INPUT'; } }

export function validateNeed(input) {
  if (typeof input !== 'string') throw new MatchInputError('需求必须是文本。');
  const q = input.trim();
  if (q.length < 3) throw new MatchInputError('请至少输入 3 个字符描述你的需求。');
  if (q.length > 1500) throw new MatchInputError('需求文本最多 1500 个字符。');
  return q;
}

/**
 * Validate the model's candidate references and apply hard constraints.
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {{requirement: object, candidates: object[], insufficient_reason: string}} modelValue
 */
export function groundModelOutput(db, modelValue) {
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
      const constraint = checkHardConstraints(modelValue.requirement.hard_constraints || [], evidenceRows, {
        operation_scopes: modelValue.requirement.operation_scopes,
      });
      if (!constraint.ok) reasons.push(`hard_constraint_unverified:${constraint.message}`);
    }
    if (reasons.length) { rejected.push({ tool_id: c.tool_id, reasons }); continue; }
    // R2-C-01A D: only after the per-scope hard-constraint gate succeeded may
    // the accepted candidate be built.  For no_reencode, discard anchor
    // evidence that does not apply to any required operation before producing
    // BOTH reason and evidence (never leak a dropped claim).
    const requiresNoReencode = (modelValue.requirement.hard_constraints || []).some((constraint) =>
      specsForConstraint(constraint).some((spec) => spec.key === 'no_reencode'));
    const finalEvidenceRows = requiresNoReencode
      ? filterEvidenceForOperationScopes(evidenceRows, modelValue.requirement.operation_scopes || [])
      : evidenceRows;
    accepted.push({
      tool_id: c.tool_id,
      name: tool.name,
      fit_level: c.fit_level,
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

/**
 * @param {object} options
 * @param {import('node:sqlite').DatabaseSync} options.db
 * @param {{complete: function, mode: string, provider: string, model: string}} options.provider
 * @param {string} options.query
 */
export async function matchNeed({ db, provider, query }) {
  const q = validateNeed(query);
  const catalog = buildCatalog(db);
  if (!catalog.length) throw new MatchInputError('工具库为空。');
  const messages = buildMatchMessages(q, catalog);
  const response = await provider.complete({ messages: messages, query: q });
  const parsed = parseModelJson(response.content);
  // Phase 2-R1: the caller explicitly supplies gate applicability. It is the
  // same server-side condition as the existing gate below: clarity=clear and
  // the decoded hard constraints include no_reencode. It is never read from a
  // model field. The original trimmed q is still passed for quote/offset checks.
  const gateApplicable = isOperationIntentGateApplicable(parsed?.requirement);
  const shape = validateModelShape(parsed, { query: q, gate_applicable: gateApplicable });
  if (!shape.ok) {
    const first = shape.errors.slice(0, 4).map((e) => `${e.path}: ${e.message}`).join('; ');
    throw new ModelOutputError('INVALID_SHAPE', `模型输出不符合 JSON 结构：${first}`);
  }
  const value = shape.value;
  let grounded = { accepted: [], rejected: [] };
  let scopeGateRejected = 0;
  if (value.requirement.clarity === 'clear') {
    const requiresNoReencode = (value.requirement.hard_constraints || []).some((constraint) =>
      specsForConstraint(constraint).some((spec) => spec.key === 'no_reencode'));
    if (requiresNoReencode) {
      // R2-C-01A C1: use the raw trimmed user query, never model task/summary.
      const gate = evaluateOperationIntentGate(q, value.requirement.operation_scopes);
      if (!gate.ok) {
        // A semantic mismatch or an unparsable compound expression is a
        // clarification outcome, not an evidence-failure verdict.
        scopeGateRejected = value.candidates.length;
        value.requirement.clarity = 'needs_clarification';
        value.requirement.clarifying_question = gate.question;
        value.insufficient_reason = gate.question;
      } else {
        grounded = groundModelOutput(db, value);
      }
    } else {
      grounded = groundModelOutput(db, value);
    }
  }
  // If the model returned candidates but all failed server checks, do not show them.
  const candidateList = value.requirement.clarity === 'clear' ? grounded.accepted : [];
  let insufficientReason = value.insufficient_reason || '';
  if (value.requirement.clarity === 'clear' && candidateList.length === 0) {
    if (!insufficientReason) insufficientReason = grounded.rejected.length
      ? '模型返回的候选未通过服务端证据/硬约束校验，未展示任何推荐。'
      : '当前没有工具能得到现有证据的支持。';
  }
  return {
    requirement: value.requirement,
    candidates: candidateList,
    insufficient_reason: insufficientReason || null,
    rejected_count: grounded.rejected.length + scopeGateRejected,
    meta: { provider: provider.provider, model: response.model || provider.model, mode: provider.mode, usage: response.usage || null },
  };
}
