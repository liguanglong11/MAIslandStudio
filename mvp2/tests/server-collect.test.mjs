import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { freshDb, fakeSourceFetch, acmeExtraction, fakeExtractionProvider } from './helpers.mjs';
import { createGrowthService } from '../src/growth-service.mjs';
import { createRequestHandler } from '../../mvp0/src/app.mjs';
import { listCandidates } from '../src/candidate-store.mjs';
import { countTools } from '../../mvp0/src/repository.mjs';

let db, server, base, svc;
before(async () => {
  db = freshDb();
  svc = createGrowthService({ db, provider: fakeExtractionProvider(acmeExtraction()), fetchImpl: fakeSourceFetch(), llmInfo: { mode:'test', provider:'fake', model:'fake-extractor', configured:true } });
  server = createServer(createRequestHandler({ db, matchService: null, growthService: svc }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve)); base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { await new Promise((resolve) => server.close(resolve)); db.close(); });
const form = (url, values) => fetch(base + url, { method:'POST', redirect:'manual', headers:{'content-type':'application/x-www-form-urlencoded'}, body:new URLSearchParams(values).toString() });

test('GET /collect is a real intake page with URL form and GitHub discovery form; /review queue starts empty', async () => {
  let r = await fetch(base + '/collect'); let t = await r.text(); assert.equal(r.status, 200); assert.match(t, /官网 \/ GitHub URL 采集/); assert.match(t, /GitHub 关键词发现/); assert.match(t, /name="url"/); assert.match(t, /最近采集尝试/);
  r = await fetch(base + '/review'); t = await r.text(); assert.equal(r.status, 200); assert.match(t, /待审核/); assert.match(t, /这个队列是空的/);
});
test('POST /collect actually fetches fixture source, calls fixture LLM, creates pending candidate and redirects', async () => {
  const r = await form('/collect', { url:'https://acme.example/notes' });
  assert.equal(r.status, 303); const loc = r.headers.get('location'); assert.match(loc, /^\/candidates\/cand-/);
  const detail = await fetch(base + loc); const t = await detail.text(); assert.equal(detail.status, 200);
  assert.match(t, /Acme Notes/); assert.match(t, /AI 整理结果（待人工确认）/); assert.match(t, /Acme Notes is a free, open-source note-taking app/); assert.match(t, /verified · 原文匹配/); assert.match(t, /批准并入库/); assert.match(t, /拒绝/); assert.match(t, /原始来源（抓取快照）/);
  assert.equal(countTools(db), 14); assert.equal(listCandidates(db, { status:'pending_review' }).length, 1);
});
test('GET /review shows the pending candidate and links to detail; detail contains source-vs-AI comparison and duplicate warning when relevant', async () => {
  let r = await fetch(base + '/review'); let t = await r.text(); assert.match(t, /Acme Notes/); assert.match(t, /证据 2\/2 verified/);
  // second collect same source -> duplicate pending candidate
  const resp = await form('/collect', { url:'https://acme.example/notes' }); assert.equal(resp.status, 303); const loc = resp.headers.get('location');
  const d = await (await fetch(base + loc)).text(); assert.match(d, /疑似重复/); assert.match(d, /URL 相同/); assert.match(d, /confirm_duplicate/);
  r = await fetch(base + '/review?status=pending_review'); assert.equal(r.status, 200); t = await r.text(); assert.match(t, /待审核/);
});
test('POST approve approves one candidate into tools; duplicate candidate needs confirmation; reject does not insert', async () => {
  const [first, second] = listCandidates(db, { status:'pending_review' }).slice().reverse();
  let r = await form(`/candidates/${first.candidate_id}/approve`, { note:'HTTP 验收通过' }); assert.equal(r.status, 303); assert.equal(r.headers.get('location'), `/candidates/${first.candidate_id}`);
  assert.equal(countTools(db), 15); let t = await (await fetch(base + '/candidates/' + first.candidate_id)).text(); assert.match(t, /已批准并入库/); assert.match(t, /查看正式工具/);
  r = await form(`/candidates/${second.candidate_id}/approve`, {}); assert.equal(r.status, 409); t = await r.text(); assert.match(t, /疑似重复，需要人工确认/); assert.equal(countTools(db), 15);
  r = await form(`/candidates/${second.candidate_id}/reject`, { note:'重复，拒绝' }); assert.equal(r.status, 303); assert.equal(countTools(db), 15); t = await (await fetch(base + '/candidates/' + second.candidate_id)).text(); assert.match(t, /已拒绝，未进入工具库/);
});
test('POST /collect returns a clean 400 on missing URL; invalid model output returns an error page without creating candidate', async () => {
  let r = await form('/collect', { url:'' }); let t = await r.text(); assert.equal(r.status, 400); assert.match(t, /采集失败/); assert.match(t, /请输入官网/);
  const db2 = freshDb(); const bad = createGrowthService({ db:db2, provider:fakeExtractionProvider('{bad'), fetchImpl:fakeSourceFetch() });
  const s2 = createServer(createRequestHandler({ db:db2, growthService:bad })); await new Promise((resolve)=>s2.listen(0,'127.0.0.1',resolve));
  try { const b2=`http://127.0.0.1:${s2.address().port}`; const rr=await fetch(b2+'/collect',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:'url=https%3A%2F%2Facme.example%2Fnotes'}); const tt=await rr.text(); assert.equal(rr.status, 502); assert.match(tt, /AI 整理/); assert.equal(db2.prepare('SELECT COUNT(*) n FROM tool_candidates').get().n, 0); }
  finally { await new Promise((resolve)=>s2.close(resolve)); db2.close(); }
});
test('POST /collect/discover returns GitHub search result cards with collect buttons (no automatic candidate)', async () => {
  const r = await form('/collect/discover', { q:'widgets' }); const t = await r.text(); assert.equal(r.status, 200); assert.match(t, /GitHub 关键词发现/); assert.match(t, /acme\/widgets/); assert.match(t, /采集这个仓库/);
  assert.match(t, /name="url" value="https:\/\/github.com\/acme\/widgets"/);
});
