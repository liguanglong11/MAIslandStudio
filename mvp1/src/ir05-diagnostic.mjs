// IR-05 Phase4A first phase: OFFLINE diagnostic only.
// This module is not imported by /match, matchNeed, groundModelOutput, the
// gate, the adapter, or any production request path. It never calls the frozen
// Phase 1 evaluator and cannot issue an authoritative result, required scopes,
// Evidence eligibility, or candidate permission.
import { validateOperationIntentContract } from './operation-intent-contract.mjs';

function diagnosticErrors(errors) {
  return (Array.isArray(errors) ? errors : []).slice(0, 12).map((error) => ({
    path: typeof error.path === 'string' ? error.path : '$',
    code: typeof error.code === 'string' ? error.code : (typeof error.message === 'string' ? error.message.slice(0, 120) : 'ERROR'),
  }));
}

export function diagnoseOperationIntent({ query, operationIntent, legacy_operation_scope, legacy_operation_scopes, gate_applicable = true } = {}) {
  let validation = null;
  let internalError = null;
  try {
    const requirement = {};
    if (operationIntent !== undefined) requirement.operation_intent = operationIntent;
    if (legacy_operation_scope !== undefined) requirement.operation_scope = legacy_operation_scope;
    if (legacy_operation_scopes !== undefined) requirement.operation_scopes = legacy_operation_scopes;
    validation = validateOperationIntentContract(requirement, { query, gate_applicable: gate_applicable === true });
  } catch (error) {
    internalError = error && typeof error.message === 'string' ? error.message.slice(0, 200) : 'DIAGNOSTIC_ERROR';
  }
  const structuralValidation = validation ? {
    ok: validation.ok === true,
    failure_layer: validation.failure_layer ?? null,
    error_codes: diagnosticErrors(validation.errors).map((error) => error.code),
  } : { ok: false, failure_layer: 'INPUT_INVALID', error_codes: ['DIAGNOSTIC_INPUT_INVALID'] };

  return Object.freeze({
    kind: 'IR05_DIAGNOSTIC_REPORT',
    report_version: 1,
    diagnostic_only: true,
    candidate_permission: 'NONE',
    evidence_eligible: false,
    authority: 'none',
    offline_only: true,
    query: typeof query === 'string' ? query : '',
    structural_validation: structuralValidation,
    internal_error: internalError,
    notes: 'Offline observation only; not consumed by Matcher; cannot authorize or display a candidate.',
  });
}
