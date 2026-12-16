// IR-05 deterministic, server-only Raw Detector (IR05_RAW_NO_REENCODE_SIGNAL_V1).
// It reads only q and a detector version. It never reads model output, DB,
// evidence, history or environment. The grammar is a closed-world, high-
// precision helper; OR-01 (semantic false negative) remains OPEN P1.
import {
  IR05_RAW_CONTRACT_VERSION,
  IR05_DETECTOR_VERSION,
  IR05_UNDETERMINED_REASON_CODES,
  IR05_REASON_PRIORITY,
  IR05_OPERATION_CUES,
  IR05_NO_REENCODE_ZH,
  IR05_NO_REENCODE_EN,
  IR05_NO_REENCODE_SPECIAL,
  IR05_AFFIRMATIVE_REENCODE,
  IR05_DOUBLE_NEGATION,
  IR05_CONDITIONAL,
  IR05_QUALITY_AMBIGUITY,
  IR05_INSUFFICIENT_CONTEXT,
  IR05_COVERAGE_GAP,
  IR05_UNSUPPORTED_OPERATION,
  IR05_UNSUPPORTED_VERB_OBJECT,
  IR05_UNCERTAIN_MODALITY,
  IR05_ALTERNATIVE_AMBIGUITY,
} from './ir05-raw-grammar.mjs';

export const RAW_SIGNAL_CONTRACT_ID = 'IR05_RAW_NO_REENCODE_SIGNAL_V1';

function fresh(re) {
  return new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
}

function scan(re, text) {
  const rx = fresh(re);
  const out = [];
  let m;
  while ((m = rx.exec(text)) !== null) {
    if (m[0].length === 0) { rx.lastIndex += 1; continue; }
    out.push({ start: m.index, end: m.index + m[0].length, quote: m[0] });
  }
  return out;
}

function scanMany(regs, text) {
  return regs.flatMap((re) => scan(re, text));
}

// Merge overlapping/duplicate lexical hits while preserving UTF-16 offsets.
function mergeHits(hits) {
  const sorted = [...hits].sort((a, b) => a.start - b.start || b.end - a.end);
  const out = [];
  for (const h of sorted) {
    const last = out[out.length - 1];
    if (last && h.start < last.end) {
      if (h.end > last.end) last.end = h.end;
    } else out.push({ start: h.start, end: h.end });
  }
  return out.map((h) => ({ ...h, quote: undefined }));
}

function overlap(a, b) { return a.start < b.end && b.start < a.end; }
function maskSpans(text, spans) {
  const chars = text.split('');
  for (const s of spans) for (let i = s.start; i < s.end; i += 1) chars[i] = ' ';
  return chars.join('');
}
function boundarySet(q) {
  const b = new Set([0]);
  const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  for (const p of seg.segment(q)) b.add(p.index + p.segment.length);
  return b;
}
function hitObject(q, h, polarity, rule_id) {
  return { start: h.start, end: h.end, quote: q.slice(h.start, h.end), polarity, rule_id };
}

function failure(q, detectorVersion, detail = 'detector_failure') {
  return {
    contract_id: RAW_SIGNAL_CONTRACT_ID,
    contract_version: IR05_RAW_CONTRACT_VERSION,
    query: typeof q === 'string' ? q : '',
    signal: 'undetermined',
    reason_code: 'DETECTOR_FAILURE',
    undetermined_reason_codes: ['DETECTOR_FAILURE'],
    matched_spans: [],
    uncovered_action_spans: [],
    scope_coverage: 'not_applicable',
    detector_version: String(detectorVersion || IR05_DETECTOR_VERSION),
    server_only: true,
    recognized_operation_scopes: [],
    internal_failure_detail: detail,
  };
}

function assertValidSpans(q, matched, uncovered) {
  const b = boundarySet(q);
  for (const s of [...matched, ...uncovered]) {
    if (!Number.isInteger(s.start) || !Number.isInteger(s.end) || s.start < 0 || s.end > q.length || s.start >= s.end) throw new Error('IR05 span bounds invalid');
    if (q.slice(s.start, s.end) !== s.quote) throw new Error('IR05 span quote mismatch');
    if (!b.has(s.start) || !b.has(s.end)) throw new Error('IR05 span grapheme boundary invalid');
  }
}

export function isDetectorFailureSignal(signal) {
  return Boolean(signal && signal.signal === 'undetermined'
    && Array.isArray(signal.undetermined_reason_codes)
    && signal.undetermined_reason_codes.includes('DETECTOR_FAILURE'));
}

export function makeDetectorFailureSignal(q, detectorVersion = IR05_DETECTOR_VERSION, detail = 'detector_failure') {
  return failure(q, detectorVersion, detail);
}

export function deriveRawNoReencodeSignal(q, detectorVersion = IR05_DETECTOR_VERSION) {
  try {
    if (typeof q !== 'string') return failure(q, detectorVersion, 'query_not_string');
    if (typeof detectorVersion !== 'string' || !detectorVersion) return failure(q, IR05_DETECTOR_VERSION, 'invalid_detector_version');

    // First protect the ambiguous double-negation forms. They must not be fed
    // to the ordinary positive phrase scanner ("不是不能重新编码" means can).
    const doubleNeg = mergeHits(scanMany(IR05_DOUBLE_NEGATION, q));
    const rawNoRe = mergeHits([...scan(IR05_NO_REENCODE_ZH, q), ...scanMany(IR05_NO_REENCODE_EN, q), ...scan(IR05_NO_REENCODE_SPECIAL, q)]);
    const noRe = rawNoRe.filter((h) => !doubleNeg.some((d) => overlap(h, d)));

    const masked = maskSpans(q, [...doubleNeg, ...noRe]);
    const affirmative = mergeHits(scan(IR05_AFFIRMATIVE_REENCODE, masked));
    const unsupported = mergeHits([
      ...scan(IR05_UNSUPPORTED_OPERATION, masked),
      ...scan(IR05_UNSUPPORTED_VERB_OBJECT, masked),
    ]);
    const gapHits = mergeHits(scan(IR05_COVERAGE_GAP, masked));
    const conditional = mergeHits(scan(IR05_CONDITIONAL, q));
    const insufficient = mergeHits(scan(IR05_INSUFFICIENT_CONTEXT, q));
    const quality = mergeHits(scan(IR05_QUALITY_AMBIGUITY, masked));
    const uncertain = mergeHits(scan(IR05_UNCERTAIN_MODALITY, q));
    const alternative = mergeHits(scan(IR05_ALTERNATIVE_AMBIGUITY, q));

    const reasons = new Set();
    if (conditional.length) reasons.add('CONDITIONAL_SCOPE_UNRESOLVED');
    if (alternative.length) reasons.add('SEMANTIC_AMBIGUITY');
    if (conditional.length) reasons.add('CONDITIONAL_SCOPE_UNRESOLVED'); // intentional idempotent guard
    if (noRe.length && affirmative.length) reasons.add('CONTRADICTION');
    if (noRe.length && doubleNeg.length) reasons.add('CONTRADICTION');
    if (unsupported.length) reasons.add('UNSUPPORTED_OPERATION');
    if (gapHits.length) reasons.add('COVERAGE_GAP');
    if (insufficient.length) reasons.add('INSUFFICIENT_CONTEXT');

    // An explicit affirmative prohibition is stronger than soft-quality
    // language, but modal/uncertain wording is an unresolved semantic claim.
    if (!noRe.length && !doubleNeg.length && !affirmative.length && quality.length) {
      reasons.add('SEMANTIC_AMBIGUITY');
    }
    if (noRe.length && uncertain.length) reasons.add('SEMANTIC_AMBIGUITY');
    if (doubleNeg.length && uncertain.length) reasons.add('NEGATION_SCOPE_UNRESOLVED');

    // “不是 … 不/不能/禁止 … 编码/转码” that does not resolve to the exact
    // double-negation truth value above is an unresolved negation scope.
    const negAmbiguous = /(?:不是|并非|并不|不代表|不等于|说不清|不确定|搞不清)[^，,。;；!?！？\n]{0,15}(?:不|未|没|禁止|别)[^，,。;；!?！？\n]{0,10}(?:编码|转码)/gi;
    const negAmbHits = mergeHits(scan(negAmbiguous, q)).filter((h) => !doubleNeg.some((d) => overlap(h, d)));
    if (negAmbHits.length) reasons.add('NEGATION_SCOPE_UNRESOLVED');

    const reasonList = IR05_REASON_PRIORITY.filter((r) => reasons.has(r));
    const primary = reasonList[0] || null;

    // Stable, valid span objects. No span is allowed to leave the original q.
    const matchedHits = [...noRe, ...doubleNeg, ...affirmative];
    const matchedSpans = matchedHits.map((h) => hitObject(q, h,
      noRe.includes(h) ? 'positive' : (doubleNeg.includes(h) || affirmative.includes(h) ? 'negative' : 'context'),
      noRe.includes(h) ? 'no_reencode_phrase' : (doubleNeg.includes(h) ? 'double_negation' : 'reencode_permission_or_requirement')));
    const coveredHits = [];
    const scannedScopes = [];
    for (const [scope, cues] of Object.entries(IR05_OPERATION_CUES)) {
      let sawScope = false;
      for (const cue of cues) {
        const cueRe = /^[a-z0-9-]+$/i.test(cue)
          ? new RegExp(`(?:^|[^a-z0-9])${cue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[^a-z0-9])`, 'gi')
          : new RegExp(cue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
        const hits = scan(cueRe, masked);
        if (hits.length) sawScope = true;
        coveredHits.push(...hits);
      }
      if (sawScope) scannedScopes.push(scope);
    }
    const mergedCovered = mergeHits(coveredHits);
    // Operation cues are context-grade matches; do not let them masquerade as
    // a no-reencode affirmative span.
    for (const h of mergedCovered) matchedSpans.push(hitObject(q, h, 'context', 'supported_operation_cue'));

    const uncoveredSpans = [
      ...unsupported.map((h) => ({ ...hitObject(q, h, 'uncovered', 'unsupported_operation'), reason_code: 'UNSUPPORTED_OPERATION' })),
      ...gapHits.map((h) => ({ ...hitObject(q, h, 'uncovered', 'coverage_gap'), reason_code: 'COVERAGE_GAP' })),
    ].map(({ polarity, ...rest }) => rest);

    assertValidSpans(q, matchedSpans, uncoveredSpans);

    // If ANY unresolved reason exists, the entire q is undetermined. No model
    // or later evaluator output can lift it.
    if (reasonList.length) {
      return {
        contract_id: RAW_SIGNAL_CONTRACT_ID,
        contract_version: IR05_RAW_CONTRACT_VERSION,
        query: q,
        signal: 'undetermined',
        reason_code: primary,
        undetermined_reason_codes: reasonList,
        matched_spans: matchedSpans,
        uncovered_action_spans: uncoveredSpans,
        scope_coverage: (uncoveredSpans.length || reasonList.includes('COVERAGE_GAP') || reasonList.includes('UNSUPPORTED_OPERATION')) ? 'partial' : 'not_applicable',
        detector_version: detectorVersion,
        server_only: true,
        recognized_operation_scopes: scannedScopes,
      };
    }

    if (doubleNeg.length || affirmative.length) {
      const reason = doubleNeg.length
        ? 'DOUBLE_NEGATION_RESOLVED_TO_NO_NO_REQUIREMENT'
        : 'EXPLICIT_REENCODE_PERMISSION_OR_REQUIREMENT';
      return {
        contract_id: RAW_SIGNAL_CONTRACT_ID,
        contract_version: IR05_RAW_CONTRACT_VERSION,
        query: q,
        signal: 'negative',
        reason_code: reason,
        undetermined_reason_codes: [],
        matched_spans: matchedSpans,
        uncovered_action_spans: [],
        scope_coverage: scannedScopes.length ? 'complete' : 'not_applicable',
        detector_version: detectorVersion,
        server_only: true,
        recognized_operation_scopes: scannedScopes,
      };
    }

    if (noRe.length) {
      return {
        contract_id: RAW_SIGNAL_CONTRACT_ID,
        contract_version: IR05_RAW_CONTRACT_VERSION,
        query: q,
        signal: 'positive',
        reason_code: noRe.length > 1 ? 'EXPLICIT_NO_REENCODE_MULTI_CLAUSE' : 'EXPLICIT_NO_REENCODE_UNCONDITIONAL',
        undetermined_reason_codes: [],
        matched_spans: matchedSpans,
        uncovered_action_spans: [],
        scope_coverage: scannedScopes.length ? 'complete' : 'not_applicable',
        detector_version: detectorVersion,
        server_only: true,
        recognized_operation_scopes: scannedScopes,
      };
    }

    return {
      contract_id: RAW_SIGNAL_CONTRACT_ID,
      contract_version: IR05_RAW_CONTRACT_VERSION,
      query: q,
      signal: 'negative',
      reason_code: 'CLEAR_ORDINARY_REQUEST_NO_NO_REENCODE_REQUIREMENT',
      undetermined_reason_codes: [],
      matched_spans: matchedSpans,
      uncovered_action_spans: [],
      scope_coverage: scannedScopes.length ? 'complete' : 'not_applicable',
      detector_version: detectorVersion,
      server_only: true,
      recognized_operation_scopes: scannedScopes,
    };
  } catch (error) {
    return failure(q, detectorVersion, 'internal_exception');
  }
}
