// I-03 minimal-fix acceptance tests.
// These read the current full database read-only: the expanded 21-tool catalog
// and the approved LocalSend evidence are part of this implementation scope.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { fakeProvider, withValidIRForScopes } from './helpers.mjs';
import { matchNeed } from '../src/matcher.mjs';
import { buildCatalog, CONSTRAINT_VOCABULARY } from '../src/prompt.mjs';
import { CONSTRAINT_DEFINITIONS, HARD_CONSTRAINT_GUIDANCE } from '../src/constraint-definitions.mjs';
import { checkHardConstraints, normalizeConstraint, specsForConstraint } from '../src/constraint-check.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const db = new DatabaseSync(process.env.MVP0_DB_PATH || path.join(ROOT, '.data/mvp0.sqlite'), { readOnly: true });
after(() => db.close());

const evidence = (id) => db.prepare('SELECT * FROM evidence WHERE evidence_id = ?').get(id);
const candidate = (tool_id, evidence_ids) => ({ tool_id, fit_level: 'strong', evidence_ids, uncertainty: '测试夹具：仅验证本工具当前证据。' });
const requirement = (hard, over = {}) => ({
  task: 'I-03 测试', desired_outcome: '满足硬约束的工具', scenario: '测试夹具',
  hard_constraints: hard, soft_preferences: [], missing_information: [], clarity: 'clear', clarifying_question: '', ...over,
});
const payload = (hard, candidates, over = {}, insufficient_reason = null) => ({
  requirement: requirement(hard, over), candidates, insufficient_reason,
});
async function run(query, p) {
  const fixture = withValidIRForScopes(p, query);
  return matchNeed({ db, provider: fakeProvider(fixture), query });
}

test('CT-01 明确表达硬约束：无需账号，过滤保留有官方证据的 LocalSend', async () => {
  assert.equal(normalizeConstraint('无需账号').canonical, '无需账号');
  const p = payload(['无需账号'], [candidate('localsend', ['cev-682daae8-6'])]);
  const r = await run('一定要无需账号登录，在同一 WiFi 下就能把手机照片传到电脑。', p);
  assert.deepEqual(r.requirement.hard_constraints, ['无需账号']);
  assert.deepEqual(r.candidates.map((c) => c.tool_id), ['localsend']);
  assert.equal(r.rejected_count, 0);
  assert.equal(checkHardConstraints(['无需账号'], [evidence('cev-682daae8-6')]).ok, true);
});

test('CT-02 同义表达归一化：免登录/不用注册 → 无需账号，候选筛选不是只测解析', async () => {
  assert.equal(normalizeConstraint('免登录').canonical, '无需账号');
  assert.equal(normalizeConstraint('不用注册').canonical, '无需账号');
  const p = payload(['无需账号'], [candidate('localsend', ['cev-682daae8-6'])]);
  const r = await run('要一个免登录、不用注册的局域网传文件工具。', p);
  assert.deepEqual(r.requirement.hard_constraints, ['无需账号']);
  assert.deepEqual(r.candidates.map((c) => c.tool_id), ['localsend']);
});

test('CT-03 否定句不等于硬约束：账号登录不是重点；软偏好不阻断 GIMP', async () => {
  assert.deepEqual(specsForConstraint('免费开源').map((s) => s.canonical), ['免费', '开源']);
  const p = payload(['免费', '开源'], [candidate('gimp', ['ev-gimp-02'])]);
  const r = await run('账号登录不是重点，我的需求是免费开源的图片编辑器。', p);
  assert.deepEqual(r.requirement.hard_constraints, ['免费', '开源']);
  assert.ok(!r.requirement.hard_constraints.includes('无需账号'));
  assert.deepEqual(r.candidates.map((c) => c.tool_id), ['gimp']);
});

test('CT-04 硬约束与软偏好并存：必须多人协作，最好免费开源；仅硬约束阻断', async () => {
  const p = payload(['多人协作'], [candidate('excalidraw', ['ev-excalidraw-01'])], { soft_preferences: ['免费', '开源'] });
  const r = await run('开会时要画手绘流程图，必须支持多人协作，最好也免费开源。', p);
  assert.deepEqual(r.requirement.hard_constraints, ['多人协作']);
  assert.ok(!r.requirement.hard_constraints.includes('免费'));
  assert.ok(!r.requirement.hard_constraints.includes('开源'));
  assert.deepEqual(r.candidates.map((c) => c.tool_id), ['excalidraw']);
});

test('CT-05 语义模糊需要追问：不把“能协作”静默当多人协作硬约束，候选为空', async () => {
  const p = payload([], [], { clarity: 'needs_clarification', clarifying_question: '你说的协作，是指多人同时编辑，还是只需要共享/评论？' });
  const r = await run('我想找一款能协作的工具，具体怎么协作我说不好。', p);
  assert.equal(r.requirement.clarity, 'needs_clarification');
  assert.deepEqual(r.requirement.hard_constraints, []);
  assert.deepEqual(r.candidates, []);
  assert.ok(!r.requirement.hard_constraints.includes('多人协作'));
});

test('CT-06 缺少对应证据：只引用 unrelated 证据的 LocalSend 不能通过无需账号', async () => {
  const p = payload(['无需账号'], [candidate('localsend', ['cev-682daae8-1'])]);
  const r = await run('必须无需账号登录，在手机和电脑间传照片。', p);
  assert.deepEqual(r.candidates, []);
  assert.equal(r.rejected_count, 1);
  assert.equal(r.candidates.some((c) => c.tool_id === 'localsend'), false);
  assert.equal(checkHardConstraints(['无需账号'], [evidence('cev-682daae8-1')]).reason, 'no_evidence');
});

test('CT-07 工具明确不满足硬约束：HandBrake 转码器不能通过不重新编码，LosslessCut 可通过', async () => {
  const p = payload(['不重新编码'], [
    candidate('handbrake', ['cev-97754551-1']),
    candidate('losslesscut', ['cev-cb072760-6']),
  ], { operation_scopes: ['cut_trim'] });
  const r = await run('只想不重新编码地剪掉录屏头尾。', p);
  assert.deepEqual(r.candidates.map((c) => c.tool_id), ['losslesscut']);
  assert.equal(r.rejected_count, 1);
  assert.equal(checkHardConstraints(['不重新编码'], [evidence('cev-97754551-1')], { operation_scopes: ['cut_trim'] }).reason, 'no_evidence');
});

test('CT-08 工具满足全部硬约束：免费 + 不重新编码均满足的 LosslessCut 通过', async () => {
  const p = payload(['免费', '不重新编码'], [candidate('losslesscut', ['cev-cb072760-6', 'cev-cb072760-4'])], { operation_scopes: ['cut_trim'] });
  const r = await run('必须免费，并且不重新编码地剪掉录屏头尾。', p);
  assert.deepEqual(r.candidates.map((c) => c.tool_id), ['losslesscut']);
  assert.equal(r.rejected_count, 0);
  assert.equal(checkHardConstraints(['免费', '不重新编码'], [evidence('cev-cb072760-6'), evidence('cev-cb072760-4')], { operation_scopes: ['cut_trim'] }).ok, true);
});

test('CT-09 开放格式同义表达：非专有格式 → 开放格式；Obsidian 的对应锚点通过', async () => {
  assert.equal(normalizeConstraint('非专有格式').canonical, '开放格式');
  const p = payload(['开放格式'], [candidate('obsidian', ['ev-obsidian-02'])]);
  const r = await run('笔记要保存为非专有格式，不想被软件锁定。', p);
  assert.deepEqual(r.candidates.map((c) => c.tool_id), ['obsidian']);
  assert.equal(checkHardConstraints(['开放格式'], [evidence('ev-obsidian-02')]).ok, true);
});

test('CT-10 多个硬约束组合：全部 required 都通过才保留，缺一不可', async () => {
  const p = payload(['开源', '多人协作'], [candidate('excalidraw', ['ev-excalidraw-02'])]);
  const r = await run('必须开源，并且必须支持多人协作的白板。', p);
  assert.deepEqual(r.candidates.map((c) => c.tool_id), ['excalidraw']);
  const missing = payload(['开源', '多人协作'], [candidate('excalidraw', ['ev-excalidraw-01'])]);
  const none = await run('必须开源，并且必须支持多人协作的白板。', missing);
  // ev-excalidraw-01 has collaboration but no all open-source terms; our corpus has no "open source" there -> reject.
  assert.deepEqual(none.candidates, []);
  assert.equal(none.rejected_count, 1);
});

test('CT-11 无法识别/无法验证的约束：硬约束未知 token 被安全拒绝', async () => {
  const p = payload(['必须非常稳定'], [candidate('obsidian', ['ev-obsidian-01'])]);
  const r = await run('（单元夹具）必须非常稳定。', p);
  assert.deepEqual(r.candidates, []);
  assert.equal(r.rejected_count, 1);
  assert.equal(checkHardConstraints(['必须非常稳定'], [evidence('ev-obsidian-01')]).reason, 'unrecognized_constraint');
});

test('CT-12 关键词假阳性：VSCode 的 collaborate with agents 不算人类多人协作', async () => {
  const p = payload(['多人协作'], [candidate('vscode', ['ev-vscode-01'])]);
  const r = await run('（单元夹具）必须支持多人协作。', p);
  assert.deepEqual(r.candidates, []);
  assert.equal(r.rejected_count, 1);
  assert.ok(specsForConstraint('多人协作').some((s) => s.key === 'multi_user_collaboration'));
  assert.equal(checkHardConstraints(['多人协作'], [evidence('ev-vscode-01')]).reason, 'no_evidence');
});

test('I03 definitions: 17 unique stable keys, one canonical per concept, legacy 13 preserved', () => {
  assert.equal(CONSTRAINT_VOCABULARY.length, 17);
  assert.equal(CONSTRAINT_DEFINITIONS.length, 17);
  assert.equal(new Set(CONSTRAINT_DEFINITIONS.map((s) => s.key)).size, 17);
  assert.equal(new Set(CONSTRAINT_VOCABULARY).size, 17);
  assert.deepEqual(CONSTRAINT_VOCABULARY, CONSTRAINT_DEFINITIONS.map((s) => s.canonical));
  for (const s of CONSTRAINT_DEFINITIONS) assert.ok(specsForConstraint(s.canonical).some((x) => x.key === s.key), s.key + ' canonical must resolve to its own spec');
  const newOnes = CONSTRAINT_DEFINITIONS.filter((s) => s.evidenceIds).map((s) => s.key).sort();
  assert.deepEqual(newOnes, ['multi_user_collaboration', 'no_account', 'no_reencode', 'open_format']);
  assert.equal(new Set(CONSTRAINT_VOCABULARY.slice(13)).size, 4);
  assert.equal(new Set(CONSTRAINT_VOCABULARY).size, CONSTRAINT_VOCABULARY.length);
  // "无损" must not be treated as no_reencode. "账号"/"协作" alone must not be canonical tokens.
  assert.equal(normalizeConstraint('无损').canonical, null);
  assert.equal(CONSTRAINT_VOCABULARY.includes('无损'), false);
  assert.equal(CONSTRAINT_VOCABULARY.includes('协作'), false);
});

test('I03 Prompt uses the same vocabulary and carries the four boundary examples', async () => {
  const r = await run('测试 Prompt 文案。', payload([], []));
  // buildMatchMessages is called inside matchNeed with the catalog; inspect the exported prompt builder directly.
  const { buildMatchMessages } = await import('../src/prompt.mjs');
  const messages = buildMatchMessages('x', buildCatalog(db));
  const sys = messages[0].content;
  assert.ok(sys.includes(JSON.stringify(CONSTRAINT_VOCABULARY)));
  for (const token of ['无需账号', '不重新编码', '开放格式', '多人协作']) assert.ok(sys.includes(token));
  for (const phrase of ['最好支持开放格式', '希望多人协作', '必须支持多人协作', '不能重新编码']) assert.ok(sys.includes(phrase));
  assert.ok(sys.includes('needs_clarification'));
  assert.ok(sys.includes('Do not map 无损/lossless to this token'));
  assert.ok(sys.includes('Do not count AI-agent collaboration'));
  assert.ok(sys.includes('Hard-constraint scope: hard_constraints are global and apply to every recommended candidate'));
  assert.ok(sys.includes('do not include a weak or possible candidate merely as a consolation'));
  assert.ok(sys.includes('do not infer an extra hard constraint from typical usage'));
  assert.ok(sys.includes('The original 13 tokens remain in force exactly as before'));
  for (const g of HARD_CONSTRAINT_GUIDANCE) assert.ok(sys.includes(g));
  assert.deepEqual(r.requirement.hard_constraints, []);
});

test('I03 evidence anchors are verified, tool-owned, and no_account is in the current catalog', () => {
  const anchored = CONSTRAINT_DEFINITIONS.filter((s) => s.evidenceIds);
  for (const s of anchored) {
    assert.ok(s.evidenceIds.length > 0, s.key);
    for (const a of s.evidenceIds) {
      const row = evidence(a.evidenceId);
      assert.ok(row, `${s.key}: missing ${a.evidenceId}`);
      assert.equal(row.verification_status, 'verified', `${s.key}: unverified ${a.evidenceId}`);
      assert.equal(row.tool_id, a.toolId, `${s.key}: wrong tool for ${a.evidenceId}`);
    }
  }
  const catalog = buildCatalog(db);
  const ls = catalog.find((t) => t.tool_id === 'localsend');
  assert.ok(ls.evidence.some((e) => e.evidence_id === 'cev-682daae8-6'));
  assert.ok(ls.evidence.some((e) => /does not require any account or login/i.test(e.quote)));
  // curated exclusions stay excluded
  assert.equal(checkHardConstraints(['多人协作'], [evidence('ev-vscode-01')]).reason, 'no_evidence');
  assert.equal(checkHardConstraints(['不重新编码'], [evidence('cev-cb072760-1')], { operation_scopes: ['cut_trim'] }).reason, 'no_evidence');
});

test('I03 anchors reject unverified/wrong-tool evidence and still fail closed without evidence', () => {
  const good = evidence('ev-excalidraw-01');
  assert.equal(checkHardConstraints(['多人协作'], [{ ...good, verification_status: 'unverified' }]).reason, 'no_evidence');
  assert.equal(checkHardConstraints(['多人协作'], [{ ...good, tool_id: 'vscode' }]).reason, 'no_evidence');
  assert.equal(checkHardConstraints(['无需账号'], []).reason, 'no_evidence');
  assert.equal(checkHardConstraints(['需要不存在的约束'], [good]).reason, 'unrecognized_constraint');
  // aliases produce the same canonical but do not become extra vocabulary tokens
  assert.equal(normalizeConstraint('不必登录').canonical, '无需账号');
  assert.equal(normalizeConstraint('不能转码').canonical, '不重新编码');
  assert.equal(normalizeConstraint('团队协作').canonical, '多人协作');
  assert.equal(normalizeConstraint('无需注册').original, '无需注册');
  assert.deepEqual(CONSTRAINT_VOCABULARY.filter((x) => /无需注册|不能转码|团队协作/.test(x)), []);
});
