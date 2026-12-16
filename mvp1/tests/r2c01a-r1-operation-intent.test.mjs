// R2-C-01A-R1 regression: operation-intent coverage, post-cue negation and
// disjunction handling.  DB is read-only; all model replies are local fake
// provider fixtures and every key flow goes through matchNeed.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { fakeProvider, withValidIRForScopes } from './helpers.mjs';
import { matchNeed } from '../src/matcher.mjs';
import { deriveOperationIntent } from '../src/operation-intent.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const db = new DatabaseSync(process.env.MVP0_DB_PATH || path.join(ROOT, '.data/mvp0.sqlite'), { readOnly: true });
after(() => db.close());

const requirement = (scopes, hard = ['不重新编码']) => ({
  task: 'R2-C-01A-R1 semantic probe',
  desired_outcome: '',
  scenario: '',
  hard_constraints: hard,
  operation_scopes: scopes,
  soft_preferences: [],
  missing_information: [],
  clarity: 'clear',
  clarifying_question: '',
});
const payload = (scopes, evidence_ids) => ({
  requirement: requirement(scopes),
  candidates: [{ tool_id: 'losslesscut', fit_level: 'strong', evidence_ids, uncertainty: 'R1 probe' }],
  insufficient_reason: null,
});
async function run(query, scopes, evidence_ids) {
  const fixture = withValidIRForScopes(payload(scopes, evidence_ids), query);
  return matchNeed({ db, provider: fakeProvider(fixture), query });
}
const expectClarification = (r, label) => {
  assert.equal(r.requirement.clarity, 'needs_clarification', label);
  assert.deepEqual(r.candidates, [], label);
  assert.ok(r.requirement.clarifying_question, label);
};

const Q_CUT = '不重新编码地剪掉录屏头尾。';
const Q_MUSIC = '裁切并添加背景音乐，不重新编码。';
const Q_SUBTITLE = '裁切并添加字幕，不重新编码。';
const Q_VOLUME = '裁切并调整音量，不重新编码。';
const Q_NEG_CUT = '裁切不需要，只更换封装，不重新编码。';
const Q_NEG_PREFIX = '不要裁切，只需要合并，不重新编码。';
const Q_NEG_BOTH = '我既不需要裁切，也不需要合并，只更换封装。';
const Q_DISJ_1 = '裁切、合并都行，不重新编码。';
const Q_DISJ_2 = '裁切和合并任选其一，不重新编码。';
const Q_DISJ_3 = '裁切或者合并都可以，不重新编码。';
const Q_NEED_BOTH = '需要裁切并合并，不重新编码。';

test('R2C01A-R1-01 known operation plus uncovered explicit operation is ambiguous and never recommended', async () => {
  for (const q of [Q_MUSIC, Q_SUBTITLE, Q_VOLUME]) {
    assert.equal(deriveOperationIntent(q).kind, 'ambiguous', q);
    const r = await run(q, ['cut_trim'], ['cev-cb072760-6']);
    expectClarification(r, q);
  }
});

test('R2C01A-R1-02 plain supported requests remain clear (no over-rejection of ordinary descriptions)', async () => {
  assert.deepEqual(deriveOperationIntent('裁切视频，不重新编码。'), { kind: 'known', scopes: ['cut_trim'] });
  assert.deepEqual(deriveOperationIntent('只更换封装，不重新编码。'), { kind: 'known', scopes: ['remux'] });
  assert.deepEqual(deriveOperationIntent('裁切并合并，不重新编码。'), { kind: 'known', scopes: ['cut_trim', 'merge'] });

  const cut = await run('裁切视频，不重新编码。', ['cut_trim'], ['cev-cb072760-6']);
  assert.deepEqual(cut.candidates.map((c) => c.tool_id), ['losslesscut']);
  const remux = await run('只更换封装，不重新编码。', ['remux'], ['cev-cb072760-2']);
  assert.deepEqual(remux.candidates.map((c) => c.tool_id), ['losslesscut']);
  const both = await run('裁切并合并，不重新编码。', ['cut_trim', 'merge'], ['cev-cb072760-6', 'cev-cb072760-7']);
  assert.deepEqual(both.candidates.map((c) => c.tool_id), ['losslesscut']);
});

test('R2C01A-R1-03 ordinary descriptive words that are not operations do not over-trigger ambiguity', async () => {
  const descriptive = [
    '带字幕的录屏视频，把开头裁掉，不重新编码。',
    '有背景音乐的录屏视频，请剪掉头尾，不重新编码。',
    '我只想把录屏视频开头和结尾剪掉，不重新编码，画质保持不变。',
  ];
  for (const q of descriptive) {
    assert.deepEqual(deriveOperationIntent(q), { kind: 'known', scopes: ['cut_trim'] }, q);
    const r = await run(q, ['cut_trim'], ['cev-cb072760-6']);
    assert.deepEqual(r.candidates.map((c) => c.tool_id), ['losslesscut'], q);
  }
});

test('R2C01A-R1-04 post-cue negation excludes the declined scope, and only the remaining scope is required', async () => {
  assert.deepEqual(deriveOperationIntent(Q_NEG_CUT), { kind: 'known', scopes: ['remux'] });
  assert.equal(deriveOperationIntent(Q_NEG_CUT).scopes.includes('cut_trim'), false);
  const ok = await run(Q_NEG_CUT, ['remux'], ['cev-cb072760-2']);
  assert.deepEqual(ok.candidates.map((c) => c.tool_id), ['losslesscut']);
  assert.deepEqual(ok.requirement.operation_scopes, ['remux']);
  // The old (wrong) declaration cut_trim+remux must no longer pass.
  const oldWrong = await run(Q_NEG_CUT, ['cut_trim', 'remux'], ['cev-cb072760-6', 'cev-cb072760-2']);
  expectClarification(oldWrong, 'declared declined cut + required remux');

  // Punctuation between the cue and its postfix negation must not turn the
  // negative phrase into a fresh clause with no effect.
  const separated = '裁切，不需要，只更换封装，不重新编码。';
  assert.deepEqual(deriveOperationIntent(separated), { kind: 'known', scopes: ['remux'] });
  assert.deepEqual((await run(separated, ['remux'], ['cev-cb072760-2'])).candidates.map((c) => c.tool_id), ['losslesscut']);
});

test('R2C01A-R1-05 prefix and repeated negation remove only the negatively named scopes', async () => {
  assert.deepEqual(deriveOperationIntent(Q_NEG_PREFIX), { kind: 'known', scopes: ['merge'] });
  assert.deepEqual(deriveOperationIntent(Q_NEG_BOTH), { kind: 'known', scopes: ['remux'] });
  assert.deepEqual(deriveOperationIntent('裁切就算了，只换封装，不重新编码。'), { kind: 'known', scopes: ['remux'] });
  assert.deepEqual(deriveOperationIntent('别裁切，只需要合并，不重新编码。'), { kind: 'known', scopes: ['merge'] });

  const merge = await run(Q_NEG_PREFIX, ['merge'], ['cev-cb072760-7']);
  assert.deepEqual(merge.candidates.map((c) => c.tool_id), ['losslesscut']);
  const onlyRemux = await run(Q_NEG_BOTH, ['remux'], ['cev-cb072760-2']);
  assert.deepEqual(onlyRemux.candidates.map((c) => c.tool_id), ['losslesscut']);
});

test('R2C01A-R1-06 all three disjunction phrasings are ambiguous and do not become required scopes', async () => {
  for (const q of [Q_DISJ_1, Q_DISJ_2, Q_DISJ_3]) {
    assert.equal(deriveOperationIntent(q).kind, 'ambiguous', q);
    const r = await run(q, ['cut_trim', 'merge'], ['cev-cb072760-6', 'cev-cb072760-7']);
    expectClarification(r, q);
  }
});

test('R2C01A-R1-07 negation plus disjunction remains ambiguous', async () => {
  const q = '不要裁切，合并或者换封装都可以，不重新编码。';
  assert.equal(deriveOperationIntent(q).kind, 'ambiguous');
  const r = await run(q, ['merge', 'remux'], ['cev-cb072760-7', 'cev-cb072760-2']);
  expectClarification(r, q);
});

test('R2C01A-R1-08 explicit compound requirement still requires the complete set', async () => {
  assert.deepEqual(deriveOperationIntent(Q_NEED_BOTH), { kind: 'known', scopes: ['cut_trim', 'merge'] });
  const ok = await run(Q_NEED_BOTH, ['cut_trim', 'merge'], ['cev-cb072760-6', 'cev-cb072760-7']);
  assert.deepEqual(ok.candidates.map((c) => c.tool_id), ['losslesscut']);
  const missing = await run(Q_NEED_BOTH, ['cut_trim'], ['cev-cb072760-6']);
  expectClarification(missing, 'compound missing merge');
});

test('R2C01A-R1-09 all four compound combinations remain supported and complete', async () => {
  const cases = [
    ['cut_trim+merge', '裁切并合并，不重新编码。', ['cut_trim', 'merge'], ['cev-cb072760-6', 'cev-cb072760-7']],
    ['cut_trim+remux', '先裁切头尾再更换封装，整个过程不能重新编码。', ['cut_trim', 'remux'], ['cev-cb072760-6', 'cev-cb072760-2']],
    ['remux+merge', '先更换封装再和另一段合并，不重新编码。', ['remux', 'merge'], ['cev-cb072760-2', 'cev-cb072760-7']],
    ['cut_trim+remux+merge', '裁切、换封装再合并，每一段都不能重新编码。', ['cut_trim', 'remux', 'merge'], ['cev-cb072760-6', 'cev-cb072760-2', 'cev-cb072760-7']],
  ];
  for (const [name, q, scopes, ids] of cases) {
    assert.deepEqual(deriveOperationIntent(q).scopes, scopes, name);
    const r = await run(q, scopes, ids);
    assert.deepEqual(r.candidates.map((c) => c.tool_id), ['losslesscut'], name);
  }
});

test('R2C01A-R1-10 missing any member of a compound or missing its evidence is rejected', async () => {
  const combos = [
    ['cut_trim+remux', '先裁切头尾再更换封装，整个过程不能重新编码。', ['cut_trim', 'remux'], ['cev-cb072760-6', 'cev-cb072760-2']],
    ['remux+merge', '先更换封装再和另一段合并，不重新编码。', ['remux', 'merge'], ['cev-cb072760-2', 'cev-cb072760-7']],
    ['cut_trim+remux+merge', '裁切、换封装再合并，每一段都不能重新编码。', ['cut_trim', 'remux', 'merge'], ['cev-cb072760-6', 'cev-cb072760-2', 'cev-cb072760-7']],
  ];
  for (const [name, q, scopes, ids] of combos) {
    for (let i = 0; i < scopes.length; i++) {
      const missingScope = await run(q, scopes.filter((_, j) => j !== i), ids.filter((_, j) => j !== i));
      expectClarification(missingScope, `${name} missing ${scopes[i]}`);
      const missingEvidence = await run(q, scopes, ids.filter((_, j) => j !== i));
      assert.deepEqual(missingEvidence.candidates, [], `${name} missing ${scopes[i]} evidence`);
      assert.equal(missingEvidence.rejected_count >= 1, true, `${name} missing ${scopes[i]} evidence`);
    }
  }
});

test('R2C01A-R1-11 a correctly detected set plus an extra model-declared scope is rejected', async () => {
  const r = await run('不重新编码地剪掉录屏头尾。', ['cut_trim', 'remux'], ['cev-cb072760-6', 'cev-cb072760-2']);
  expectClarification(r, 'extra scope above correct cut_trim');
});

test('R2C01A-R1-12 a model task/summary rewrite cannot change the raw-query decision', async () => {
  const p = payload(['cut_trim'], ['cev-cb072760-6']);
  p.requirement.task = '裁切并合并';
  p.requirement.desired_outcome = '裁切并合并';
  const r = await matchNeed({ db, provider: fakeProvider(p), query: Q_DISJ_2 });
  expectClarification(r, 'disjunction raw query cannot be overridden by task');
});

test('R2C01A-R1-13 unknown/other remain non-proof and needs_clarification never returns candidates', async () => {
  for (const scopes of [['unknown'], ['other']]) {
    const r = await run(Q_CUT, scopes, ['cev-cb072760-6']);
    expectClarification(r, scopes.join('+'));
  }
  const bad = await run(Q_NEG_CUT, ['remux'], ['cev-cb072760-6']); // wrong evidence for required remux
  assert.deepEqual(bad.candidates, []);
  assert.equal(bad.rejected_count, 1);
});
