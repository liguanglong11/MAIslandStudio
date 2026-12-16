// AP-09/AP-27 (plus server default-gate and existing error mapping) via the real
// createRequestHandler + a local 127.0.0.1 HTTP listener with a fake provider.
// No external HTTP, no real model, no production deployment.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { createRequestHandler } from '../../mvp0/src/app.mjs';
import { matchNeed } from '../src/matcher.mjs';
import { fakeProvider, validOutput } from './helpers.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const db = new DatabaseSync(process.env.MVP0_DB_PATH || path.join(ROOT, '.data/mvp0.sqlite'), { readOnly: true });
after(() => db.close());

async function withServer({ providerValue, query, rawDetector = undefined, ir05Policy = undefined, payload = null }) {
  const provider = fakeProvider(payload || providerValue);
  const matchService = {
    meta: { mode: 'test', provider: 'fake', model: 'fake-ir05', configured: true },
    match: (q) => matchNeed({ db, provider, query: q, rawDetector, ir05Policy }),
  };
  const server = createServer(createRequestHandler({ db, matchService }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const response = await fetch(`${base}/match`, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ need: query }).toString(),
  });
  const text = await response.text();
  await new Promise((resolve) => server.close(resolve));
  return { status: response.status, text };
}

const D01_IR = {
  version: 1,
  mentions: [
    { id: 'm1', start: 0, end: 2, quote: '裁切', role: 'required', scope: 'cut_trim' },
    { id: 'm2', start: 2, end: 4, quote: '视频', role: 'context', scope: null },
    { id: 'm3', start: 5, end: 10, quote: '不重新编码', role: 'context', scope: null },
  ],
  relations: [],
};

test('POST /match: default gate enforced; raw-positive without IR is 422 and no candidate', async () => {
  const out = validOutput(); out.requirement.task = '裁切视频'; out.requirement.hard_constraints = []; out.requirement.operation_scopes = ['cut_trim'];
  const r = await withServer({ payload: out, query: '裁切视频，不重新编码。' });
  assert.equal(r.status, 422);
  assert.match(r.text, /OPERATION_INTENT_MISSING/);
  assert.match(r.text, /无法完成匹配|模型输出不符合 JSON 结构/);
});

test('POST /match: valid D01 IR + matching per-scope evidence shows a candidate; default path still works', async () => {
  const out = validOutput(); out.requirement.task = '裁切视频'; out.requirement.hard_constraints = []; out.requirement.operation_scopes = ['cut_trim']; out.requirement.operation_intent = D01_IR;
  out.candidates = [{ tool_id: 'losslesscut', fit_level: 'strong', evidence_ids: ['cev-cb072760-6'], uncertainty: 'fixture' }]; out.insufficient_reason = null;
  const r = await withServer({ payload: out, query: '裁切视频，不重新编码。' });
  assert.equal(r.status, 200);
  assert.match(r.text, /返回 <strong>1<\/strong> 个候选工具/);
  assert.match(r.text, /losslesscut/);
});

test('POST /match: SAFE_BLOCK uses existing error structure with HTTP 503 and IR05_SAFE_BLOCK', async () => {
  const out = validOutput(); out.requirement.task = '整理笔记'; out.requirement.hard_constraints = [];
  const r = await withServer({ payload: out, query: '我想整理个人笔记', ir05Policy: { mode: 'SAFE_BLOCK' } });
  assert.equal(r.status, 503);
  assert.match(r.text, /安全匹配保护|无法完成匹配/);
  assert.equal(r.text.includes('candidate-card'), false);
  assert.equal(r.text.includes('返回 <strong>'), false);
});

test('POST /match: injected DETECTOR_FAILURE maps to HTTP 503 retryable safe block, no candidate', async () => {
  const out = validOutput(); out.requirement.task = '裁切视频'; out.requirement.hard_constraints = []; out.requirement.operation_scopes = ['cut_trim'];
  const r = await withServer({ payload: out, query: '裁切视频，不重新编码。', rawDetector: () => { throw new Error('injected'); } });
  assert.equal(r.status, 503);
  assert.match(r.text, /检测器内部故障|安全匹配暂不可用/);
  assert.equal(r.text.includes('candidate-card'), false);
  assert.equal(r.text.includes('返回 <strong>'), false);
});
