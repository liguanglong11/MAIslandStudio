import test from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, fakeProvider, validOutput } from './helpers.mjs';
import { matchNeed } from '../src/matcher.mjs';
import { createMockProvider } from '../src/provider.mjs';
import { buildCatalog, buildMatchMessages } from '../src/prompt.mjs';

test('matchNeed sends the complete current catalog with its evidence to the model (no keyword recall/vector filter)', async () => {
  const db = freshDb(); let captured;
  const provider = { mode: 'test', provider: 'fake', model: 'fake', async complete({ messages }) { captured = messages.at(-1).content; return { content: JSON.stringify(validOutput()), model: 'fake' }; } };
  const r = await matchNeed({ db, provider, query: '我想整理个人笔记' });
  const catalog = JSON.parse(captured.split('TOOL_CATALOG_JSON: ')[1]);
  const expected = buildCatalog(db);
  assert.deepEqual(catalog, expected);
  assert.equal(catalog.length, expected.length); assert.equal(catalog.reduce((n, t) => n + t.evidence.length, 0), expected.reduce((n, t) => n + t.evidence.length, 0));
  const extended = [...catalog, { ...catalog[0], tool_id: 'extra-probe', name: 'Extra Probe', evidence: [] }];
  const prompt = buildMatchMessages('探测动态目录', extended)[0].content;
  assert.match(prompt, new RegExp(`Evaluate all ${extended.length} tools`));
  assert.doesNotMatch(prompt, /Evaluate all 14 tools/);
  assert.equal(r.candidates.length, 1); assert.match(r.candidates[0].evidence[0].quote, /free and flexible/); db.close();
});
test('a rejected model candidate never becomes a final recommendation', async () => {
  const db = freshDb(); let out = validOutput(); out.candidates[0].tool_id = 'no-such-tool';
  let r = await matchNeed({ db, provider: fakeProvider(out), query: '我想整理笔记' });
  assert.equal(r.candidates.length, 0); assert.ok(r.rejected_count > 0); assert.match(r.insufficient_reason, /未通过服务端/);
  out = validOutput(); out.candidates[0].evidence_ids = ['ev-no'];
  r = await matchNeed({ db, provider: fakeProvider(out), query: '我想整理笔记' });
  assert.equal(r.candidates.length, 0); assert.ok(r.rejected_count > 0); db.close();
});
test('invalid model JSON or malformed structured output fails closed', async () => {
  const db = freshDb(); const badProvider = { mode: 'test', provider: 'fake', model: 'fake', async complete() { return { content: 'not json' }; } };
  await assert.rejects(matchNeed({ db, provider: badProvider, query: '我想整理笔记' }), (e) => e.name === 'ModelOutputError' && e.code === 'INVALID_JSON');
  const wrong = validOutput(); wrong.requirement = { task: 'x' };
  await assert.rejects(matchNeed({ db, provider: fakeProvider(wrong), query: '我想整理笔记' }), (e) => e.code === 'INVALID_SHAPE');
  db.close();
});
test('clarification and insufficient-info responses keep candidates empty and are shaped explicitly', async () => {
  const db = freshDb(); const out = { requirement: { task: '', desired_outcome: '', scenario: '', hard_constraints: [], soft_preferences: [], missing_information: ['缺少具体任务'], clarity: 'needs_clarification', clarifying_question: '你想完成什么任务？' }, candidates: [], insufficient_reason: null };
  let r = await matchNeed({ db, provider: fakeProvider(out), query: '找个好工具' });
  assert.equal(r.candidates.length, 0); assert.equal(r.requirement.clarity, 'needs_clarification'); assert.match(r.requirement.clarifying_question, /任务/);
  out.requirement.clarity = 'insufficient_info'; out.requirement.clarifying_question = ''; out.insufficient_reason = '当前库证据不覆盖该能力。';
  r = await matchNeed({ db, provider: fakeProvider(out), query: '找会议自动纪要工具' });
  assert.equal(r.candidates.length, 0); assert.match(r.insufficient_reason, /不覆盖/); db.close();
});
test('explicit Mock mode drives the full match flow deterministically', async () => {
  const db = freshDb(); const r = await matchNeed({ db, provider: createMockProvider(), query: '我想整理笔记' });
  assert.equal(r.meta.mode, 'mock'); assert.equal(r.candidates[0].tool_id, 'obsidian'); assert.match(r.candidates[0].uncertainty, /Mock/);
  assert.equal(r.candidates.length, 1); db.close();
});
