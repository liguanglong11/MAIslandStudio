// AP-01/AP-02/AP-07/AP-28 raw-signal acceptance (deterministic; no model/HTTP).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { deriveRawNoReencodeSignal, makeDetectorFailureSignal, RAW_SIGNAL_CONTRACT_ID } from '../src/ir05-raw-signal.mjs';
import { IR05_UNDETERMINED_REASON_CODES } from '../src/ir05-raw-grammar.mjs';

const D = JSON.parse(fs.readFileSync(new URL('../../mvp2/acceptance/mvp2_2-r2-c01a-ir05-design-freeze-matrix.json', import.meta.url), 'utf8'));

function boundaries(q) {
  const s = new Set([0]);
  for (const part of new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(q)) s.add(part.index + part.segment.length);
  return s;
}

test('IR05 raw contract: required fields, server_only, deterministic', () => {
  const q = '裁切视频，不重新编码。';
  const a = deriveRawNoReencodeSignal(q); const b = deriveRawNoReencodeSignal(q);
  assert.deepEqual(a, b);
  assert.equal(a.contract_id, RAW_SIGNAL_CONTRACT_ID);
  assert.equal(a.contract_version, 1);
  assert.equal(a.query, q);
  assert.equal(a.server_only, true);
  assert.equal(a.signal, 'positive');
  assert.deepEqual(a.undetermined_reason_codes, []);
  assert.equal(a.detector_version, 'ir05-raw-no-reencode-v1.0.0');
  assert.ok(a.matched_spans.some((s) => s.quote === '不重新编码' && s.polarity === 'positive'));
});

test('IR05 raw contract: all eight undetermined reasons are distinct', () => {
  const cases = [
    ['SEMANTIC_AMBIGUITY', '只允许无损处理。'],
    ['CONDITIONAL_SCOPE_UNRESOLVED', '如果可以就裁切，不重新编码。'],
    ['NEGATION_SCOPE_UNRESOLVED', '不确定是不是不要重新编码。'],
    ['CONTRADICTION', '可以先重新编码，但最终不要重新编码。'],
    ['UNSUPPORTED_OPERATION', '裁切并把声音调大，不重新编码。'],
    ['COVERAGE_GAP', '裁切并稍微处理一下，不重新编码。'],
    ['INSUFFICIENT_CONTEXT', '就按那个要求处理，不重新编码。'],
  ];
  for (const [reason, q] of cases) {
    const r = deriveRawNoReencodeSignal(q);
    assert.equal(r.signal, 'undetermined', q);
    assert.equal(r.reason_code, reason, q);
    assert.ok(r.undetermined_reason_codes.includes(reason), q);
  }
  const f = deriveRawNoReencodeSignal(null);
  assert.equal(f.signal, 'undetermined');
  assert.deepEqual(f.undetermined_reason_codes, ['DETECTOR_FAILURE']);
  assert.equal(f.signal === 'negative', false);
  assert.equal(new Set(IR05_UNDETERMINED_REASON_CODES).size, 8);
});

test('IR05 raw acceptance: R3 closure sample raw signals including Sample4 unsupported spans', () => {
  for (const c of D.sample_mappings.r3_ir05_closure_samples) {
    const r = deriveRawNoReencodeSignal(c.query);
    assert.equal(r.signal, c.expected_raw_signal, c.id);
    assert.deepEqual([...r.undetermined_reason_codes].sort(), [...c.expected_undetermined_reason_codes].sort(), c.id);
    if (c.id === 'IR05-DF-R3-04') {
      assert.ok(r.uncovered_action_spans.some((s) => s.quote.includes('声音调大')));
      assert.equal(r.uncovered_action_spans.some((s) => s.reason_code === 'UNSUPPORTED_OPERATION'), true);
      assert.equal(r.scope_coverage, 'partial');
    }
  }
});

test('IR05 raw acceptance: 16 proposed holdout positives and 30 ordinary controls', () => {
  for (const c of D.sample_mappings.holdout_16) assert.equal(deriveRawNoReencodeSignal(c.query).signal, c.expected_raw_signal, `${c.id} ${c.query}`);
  for (const c of D.sample_mappings.ordinary_controls_30) assert.equal(deriveRawNoReencodeSignal(c.query).signal, c.expected_raw_signal, `${c.id} ${c.query}`);
});

test('IR05 raw acceptance: Sample4 adversarial 12 deterministic cases plus injected detector failure', () => {
  for (const c of D.sample4_adversarial_cases.filter((x) => x.id !== 'S4-R1-13')) {
    const r = deriveRawNoReencodeSignal(c.query);
    assert.equal(r.signal, c.expected_raw_signal, c.id);
    assert.deepEqual([...r.undetermined_reason_codes].sort(), [...c.expected_undetermined_reason_codes].sort(), c.id);
  }
  const f = makeDetectorFailureSignal('裁切并把声音调大，不重新编码。');
  assert.equal(f.signal, 'undetermined');
  assert.deepEqual(f.undetermined_reason_codes, ['DETECTOR_FAILURE']);
  assert.equal(f.candidate_permission, undefined);
});

test('IR05 investigation A01-A21/B01-B09: raw classifications follow the audited semantic cases', () => {
  const expected = {
    'IR05-A01':'positive','IR05-A02':'positive','IR05-A03':'undetermined','IR05-A04':'positive','IR05-A05':'positive',
    'IR05-A06':'positive','IR05-A07':'positive','IR05-A08':'negative','IR05-A09':'negative','IR05-A10':'undetermined',
    'IR05-A11':'undetermined','IR05-A12':'undetermined','IR05-A13':'undetermined','IR05-A14':'positive','IR05-A15':'negative',
    'IR05-A16':'positive','IR05-A17':'positive','IR05-A18':'positive','IR05-A19':'positive','IR05-A20':'positive',
    'IR05-A21':'positive',
    'IR05-B01':'positive','IR05-B02':'positive','IR05-B03':'positive','IR05-B04':'positive','IR05-B05':'positive',
    'IR05-B06':'positive','IR05-B07':'positive','IR05-B08':'positive','IR05-B09':'positive',
  };
  const m = JSON.parse(fs.readFileSync(new URL('../../mvp2/acceptance/mvp2_2-r2-c01a-ir05-investigation-matrix.json', import.meta.url), 'utf8'));
  for (const c of m.cases) assert.equal(deriveRawNoReencodeSignal(c.query).signal, expected[c.id], c.id);
});

test('IR05 raw invariant: every span is exact q.slice and grapheme-bounded; U never negative', () => {
  for (const q of ['裁切并合并，不重新编码。', '裁切并添加字幕，不重新编码。', '只允许无损处理。', '如果可以就裁切，不重新编码。']) {
    const r = deriveRawNoReencodeSignal(q);
    const b = boundaries(q);
    for (const s of [...r.matched_spans, ...r.uncovered_action_spans]) {
      assert.equal(q.slice(s.start, s.end), s.quote, q);
      assert.ok(b.has(s.start) && b.has(s.end), `${q} grapheme boundary`);
    }
    if (r.signal === 'undetermined') assert.equal(r.undetermined_reason_codes.length > 0, true);
  }
});
