import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { freshDb } from './helpers.mjs';
import { createRequestHandler } from '../../mvp0/src/app.mjs';
import { matchNeed } from '../src/matcher.mjs';
import { createMockProvider } from '../src/provider.mjs';
import { ModelOutputError } from '../src/output-validator.mjs';

let db, server, base;
before(async () => {
  db = freshDb(); const provider = createMockProvider();
  const matchService = { meta: { mode: 'mock', provider: 'mock', model: 'mock-qwen4-max', configured: true }, match: (q) => matchNeed({ db, provider, query: q }) };
  server = createServer(createRequestHandler({ db, matchService }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { await new Promise((resolve) => server.close(resolve)); db.close(); });
const postForm = (need) => fetch(base + '/match', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ need }).toString() });

test('GET /match is a real form and labels Mock mode explicitly', async () => {
  const r = await fetch(base + '/match'); const t = await r.text(); assert.equal(r.status, 200);
  assert.match(t, /用自然语言描述你的需求/); assert.match(t, /name="need"/); assert.match(t, /Mock 模式/); assert.match(t, /不是真实 LLM/); assert.match(t, /正在理解需求/);
});
test('POST /match renders requirement, candidate and server-owned evidence quotes/source URL', async () => {
  const r = await postForm('我想整理笔记'); const t = await r.text(); assert.equal(r.status, 200);
  assert.match(t, /需求理解结果/); assert.match(t, /整理个人笔记/); assert.match(t, /Obsidian/); assert.match(t, /ev-obsidian-01/); assert.match(t, /The free and flexible app for your private thoughts/); assert.match(t, /https:\/\/obsidian\.md\//); assert.match(t, /推荐理由/); assert.match(t, /不确定性/);
});
test('POST /match returns a 400 error state for an invalid input', async () => {
  let r = await postForm('x'); let t = await r.text(); assert.equal(r.status, 400); assert.match(t, /无法完成匹配/); assert.match(t, /至少输入 3 个字符/);
  r = await fetch(base + '/match', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad' }); t = await r.text(); assert.equal(r.status, 400); assert.match(t, /JSON 格式无效/);
});
test('health keeps original counts and reports evidence count; old pages still respond', async () => {
  const j = await (await fetch(base + '/health')).json(); assert.deepEqual(j.counts, { tools: 14, opportunities: 5, relations: 5 }); assert.equal(j.evidence, 29);
  assert.equal((await fetch(base + '/tools')).status, 200); assert.equal((await fetch(base + '/opportunities')).status, 200);
});
test('a simulated timed-out LLM yields an error page (not a fake recommendation)', async () => {
  const service = { meta: { mode: 'real', provider: 'aliyun-bailian', model: 'test', configured: true }, async match() { const e = new Error('LLM API 请求超时（90000 ms）'); e.name = 'LlmError'; e.code = 'TIMEOUT'; throw e; } };
  const s = createServer(createRequestHandler({ db, matchService: service })); await new Promise((resolve) => s.listen(0, '127.0.0.1', resolve));
  try { const b = `http://127.0.0.1:${s.address().port}`; const r = await fetch(b + '/match', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ need: '测试需求文本' }).toString() }); assert.equal(r.status, 504); const t = await r.text(); assert.match(t, /无法完成匹配/); assert.match(t, /超时/); assert.doesNotMatch(t, /推荐理由（仅由引用/); }
  finally { await new Promise((resolve) => s.close(resolve)); }
});
test('a ModelOutputError INVALID_SHAPE uses the existing 422 mapping and renders no fake recommendation', async () => {
  const service = { meta: { mode: 'real', provider: 'aliyun-bailian', model: 'test', configured: true }, async match() { throw new ModelOutputError('INVALID_SHAPE', '模型输出不符合 JSON 结构：$.candidates[0].fit_note: 不允许的字段'); } };
  const s = createServer(createRequestHandler({ db, matchService: service })); await new Promise((resolve) => s.listen(0, '127.0.0.1', resolve));
  try {
    const b = `http://127.0.0.1:${s.address().port}`;
    const r = await fetch(b + '/match', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ need: '测试需求文本' }).toString() });
    assert.equal(r.status, 422); const t = await r.text();
    assert.match(t, /无法完成匹配/); assert.match(t, /模型输出不符合 JSON 结构/);
    assert.doesNotMatch(t, /推荐理由（仅由引用的证据支持）/);
  } finally { await new Promise((resolve) => s.close(resolve)); }
});
test('a ModelOutputError INVALID_JSON keeps the existing 502 mapping', async () => {
  const service = { meta: { mode: 'real', provider: 'aliyun-bailian', model: 'test', configured: true }, async match() { throw new ModelOutputError('INVALID_JSON', '模型输出的 JSON 无法解析'); } };
  const s = createServer(createRequestHandler({ db, matchService: service })); await new Promise((resolve) => s.listen(0, '127.0.0.1', resolve));
  try {
    const b = `http://127.0.0.1:${s.address().port}`;
    const r = await fetch(b + '/match', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ need: '测试需求文本' }).toString() });
    assert.equal(r.status, 502);
  } finally { await new Promise((resolve) => s.close(resolve)); }
});
