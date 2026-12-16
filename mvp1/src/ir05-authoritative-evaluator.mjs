// IR-05 protected adapter: the ONLY production caller of the frozen Phase 1
// evaluator. It accepts a branded Hybrid Gate decision and a structurally
// valid Phase 2 contract result, then returns a branded authoritative envelope.
import { evaluateOperationIntent } from '../../mvp2/src/operation-intent.mjs';
import { isHybridGateDecision } from './ir05-gate.mjs';

const authoritativeEnvelopes = new WeakSet();

export class Ir05AuthorityError extends Error {
  constructor(message) { super(message); this.name = 'Ir05AuthorityError'; this.code = 'IR05_AUTHORITY_REJECTED'; }
}

function assertGatePrecondition(gateDecision) {
  if (!isHybridGateDecision(gateDecision)) throw new Ir05AuthorityError('gateDecision 不是由 decideHybridGate 产生的受保护对象。');
  if (gateDecision.gate_required !== true || gateDecision.raw_signal !== 'positive') {
    throw new Ir05AuthorityError('只有 raw positive 的 gate-required 分支才允许调用 Phase1 evaluator。');
  }
  if (gateDecision.operation_intent_validation_allowed !== true) throw new Ir05AuthorityError('冻结 gate 行不允许 OperationIntent 校验。');
}

function assertContract(contractResult, query) {
  if (!contractResult || contractResult.ok !== true) throw new Ir05AuthorityError('OperationIntent 结构合同未通过。');
  const input = contractResult.evaluator_input;
  if (!input || input.gate_applicable !== true) throw new Ir05AuthorityError('缺少由 server gate decision 提供的 gate_applicable=true。');
  if (typeof query !== 'string' || input.query !== query) throw new Ir05AuthorityError('evaluator input 缺少同一个原始 query。');
  return input;
}

export function evaluateAuthorizedOperationIntent({ gateDecision, contractResult, query }) {
  assertGatePrecondition(gateDecision);
  const input = assertContract(contractResult, query);
  const evaluation = evaluateOperationIntent(input);
  const resolution = Object.freeze({ ...evaluation });
  const envelope = Object.freeze({
    kind: 'IR05_AUTHORITATIVE_RESOLUTION',
    gate_decision_ref: gateDecision.id,
    gate_decision: gateDecision.decision,
    query,
    resolution,
  });
  authoritativeEnvelopes.add(envelope);
  return envelope;
}

export function isAuthoritativeOperationResolution(value) {
  return Boolean(value && authoritativeEnvelopes.has(value) && value.kind === 'IR05_AUTHORITATIVE_RESOLUTION'
    && value.resolution && typeof value.resolution.status === 'string');
}
