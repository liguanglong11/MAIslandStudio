// A deliberately small, server-side hard-constraint checker.
// It only accepts claims that can be pointed to in stored evidence; unknown
// constraints are UNVERIFIED and cannot support a recommendation.
import { CONSTRAINT_DEFINITIONS } from './constraint-definitions.mjs';
import { validateOperationScopesValue } from './operation-intent.mjs';

// Legacy 13 constraints use evidence-term matching. The four I-03 additions use
// curated evidence-ID anchors (see constraint-definitions.mjs); no raw keyword
// on a candidate's evidence can satisfy those anchors by itself.
const SPECS = CONSTRAINT_DEFINITIONS;
const ESC = /[.*+?^${}()|[\]\\]/g;
function phraseIn(text, phrase) {
  const q = String(phrase).normalize('NFKC').toLowerCase();
  if (!/[a-z0-9]/i.test(q)) return text.includes(q);
  const re = new RegExp(`(?:^|[^a-z0-9])${q.replace(ESC, '\\$&')}(?=$|[^a-z0-9])`, 'i');
  return re.test(text);
}
export function specsForConstraint(text) {
  const t = String(text).normalize('NFKC').toLowerCase();
  return SPECS.filter((s) => s.aliases.some((a) => phraseIn(t, a)));
}

/**
 * Normalize a declared hard-constraint expression without discarding the raw
 * text. Callers can log `original` (audit/debug) while canonical is the only
 * value emitted in the model's hard_constraints vocabulary. A composite phrase
 * can hit more than one spec; in that case canonical is null and matches lists
 * every candidate (checkHardConstraints still checks every hit, as before).
 */
export function normalizeConstraint(text) {
  const original = String(text ?? '').trim();
  const matches = specsForConstraint(original);
  return {
    original,
    canonical: matches.length === 1 ? matches[0].canonical : null,
    matches: matches.map((s) => ({ key: s.key, canonical: s.canonical })),
  };
}
/**
 * Every hard constraint must be recognizable AND covered by at least one of
 * the candidate's verified evidence rows. Otherwise the candidate is rejected.
 *
 * R2-C-01A: when an anchored spec has an anchor with `appliesTo`, the context
 * must name a non-empty set of known operation_scopes and every scope needs a
 * verified anchor for the same tool whose appliesTo includes it. Missing,
 * invalid, unknown, or any missing per-scope evidence fails closed. Specs
 * without `appliesTo` retain their existing behavior.
 */
export function checkHardConstraints(constraints, evidenceRows = [], context = {}) {
  const unique = [...new Set((constraints || []).map((s) => String(s).trim()).filter(Boolean))];
  const corpus = evidenceRows.map((e) => `${e.claim || ''} ${e.quote || ''}`).join(' ').normalize('NFKC').toLowerCase();
  // R2-C-01A: the primary request is a set of operation scopes.  The old
  // singular context.operation_scope is accepted only for in-process
  // compatibility; the validator always produces operation_scopes before
  // matchNeed reaches this checker.  An absent set remains fail-closed.
  const rawOperationScopes = context && context.operation_scopes !== undefined
    ? context.operation_scopes
    : context && typeof context.operation_scope === 'string' ? [context.operation_scope] : undefined;
  const scopeValidation = rawOperationScopes === undefined ? null : validateOperationScopesValue(rawOperationScopes);
  for (const constraint of unique) {
    const specs = specsForConstraint(constraint);
    if (!specs.length) return { ok: false, constraint, reason: 'unrecognized_constraint', message: `无法用已存证据机检该硬约束：${constraint}` };
    for (const spec of specs) {
      const verifiedRows = evidenceRows.filter((e) => e && e.verification_status === 'verified');
      const anchoredSpec = Array.isArray(spec.evidenceIds);
      const operationScoped = anchoredSpec && spec.evidenceIds.some((anchor) => Array.isArray(anchor.appliesTo));
      let supported;
      if (operationScoped) {
        if (rawOperationScopes === undefined) {
          return { ok: false, constraint, reason: 'operation_scope_missing', message: `硬约束需要明确的 operation_scopes：${constraint}` };
        }
        if (!scopeValidation.ok) {
          return { ok: false, constraint, reason: 'invalid_operation_scope', message: `无法识别 operation_scopes：${scopeValidation.message}` };
        }
        // Operation-scoped specs must not fall back to an unscoped anchor.
        // R2-C-01A: every declared operation scope must have its own applicable
        // verified anchor.  An existential any-anchor check is not sufficient.
        const verifiedAnchor = (anchor) => verifiedRows.some((e) =>
          e.evidence_id === anchor.evidenceId && e.tool_id === anchor.toolId);
        const scopes = scopeValidation.value;
        const missingScopes = scopes.filter((scope) => !spec.evidenceIds.some((anchor) =>
          Array.isArray(anchor.appliesTo) && anchor.appliesTo.includes(scope) && verifiedAnchor(anchor)));
        if (missingScopes.length) {
          const hasSomeAnchor = spec.evidenceIds.some(verifiedAnchor);
          return hasSomeAnchor
            ? { ok: false, constraint, reason: 'operation_scope_mismatch', missingScopes,
                message: `硬约束缺少该操作对应的证据支持：${constraint} (${missingScopes.join(', ')})` }
            : { ok: false, constraint, reason: 'no_evidence', message: `硬约束缺少证据支持：${constraint}` };
        }
        supported = true;
      } else {
        const hasAnchor = anchoredSpec
          ? spec.evidenceIds.some((anchor) => verifiedRows.some((e) =>
            e.evidence_id === anchor.evidenceId && e.tool_id === anchor.toolId))
          : false;
        supported = anchoredSpec
          ? hasAnchor
          : spec.evidence.some((term) => phraseIn(corpus, term));
      }
      if (!supported) {
        return { ok: false, constraint, reason: 'no_evidence', message: `硬约束缺少证据支持：${constraint}` };
      }
    }
  }
  return { ok: true };
}


/**
 * R2-C-01A D: in the final candidate, discard no_reencode anchor evidence that
 * does not apply to any required operation scope.  Non-anchor evidence (e.g.
 * general task context or limitations) and other constraints' evidence remain.
 * Call only after checkHardConstraints accepted all required scopes.
 */
export function filterEvidenceForOperationScopes(evidenceRows, requiredScopes = []) {
  const spec = SPECS.find((s) => s.key === 'no_reencode');
  if (!spec || !Array.isArray(requiredScopes) || requiredScopes.length === 0) return evidenceRows;
  return evidenceRows.filter((e) => {
    const anchor = spec.evidenceIds.find((a) => a.evidenceId === e.evidence_id && a.toolId === e.tool_id);
    if (!anchor || !Array.isArray(anchor.appliesTo)) return true;
    return anchor.appliesTo.some((scope) => requiredScopes.includes(scope));
  });
}
