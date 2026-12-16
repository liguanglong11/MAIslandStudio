import test from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, fakeSourceFetch, acmeExtraction, fakeExtractionProvider } from './helpers.mjs';
import { createGrowthService } from '../src/growth-service.mjs';
import { getCandidateDetail, listCandidateEvidence, approveCandidate, rejectCandidate, findDuplicate, nameSimilarity, recordAttempt, listCandidateEvents } from '../src/candidate-store.mjs';
import { buildCatalog } from '../../mvp1/src/prompt.mjs';
import { matchNeed } from '../../mvp1/src/matcher.mjs';
import { getToolById } from '../../mvp0/src/repository.mjs';
import { seedEvidenceIfEmpty } from '../../mvp1/src/evidence.mjs';

function setup(over = {}) {
  const db = freshDb(); seedEvidenceIfEmpty(db);
  const provider = over.provider || fakeExtractionProvider(acmeExtraction());
  const fetchImpl = over.fetchImpl || fakeSourceFetch();
  return { db, provider, svc: createGrowthService({ db, provider, fetchImpl }) };
}
const validMatchOutput = (toolId, eid) => ({ requirement: { task: '整理笔记', desired_outcome: '', scenario: '', hard_constraints: [], soft_preferences: [], missing_information: [], clarity: 'clear', clarifying_question: '' }, candidates: [{ tool_id: toolId, fit_level: 'strong', evidence_ids: [eid], uncertainty: '测试限制' }], insufficient_reason: null });

test('website candidate is stored pending; not in tools or the match catalog until approved', async () => {
  const { db, svc } = setup(); const r = await svc.collect('https://acme.example/notes');
  assert.ok(r.candidate_id); assert.equal(r.verified_evidence_count, 2); assert.equal(buildCatalog(db).length, 14);
  const c = getCandidateDetail(db, r.candidate_id);
  assert.equal(c.status, 'pending_review'); assert.equal(c.snapshot.kind, 'official_website'); assert.equal(c.evidence.length, 2);
  assert.ok(c.evidence.every((e) => e.verification_status === 'verified')); assert.equal(c.proposed.repo_url, 'https://github.com/acme/acme-notes');
  assert.ok(!buildCatalog(db).some((t) => t.name === 'Acme Notes')); assert.equal(getToolById(db, 'acme-notes'), undefined);
  db.close();
});
test('GitHub candidate from repo API + README reaches pending review with verified evidence', async () => {
  const { db, svc } = setup({ provider: fakeExtractionProvider((await import('./helpers.mjs')).widgetsExtraction()) });
  const r = await svc.collect('https://github.com/acme/widgets');
  const c = getCandidateDetail(db, r.candidate_id);
  assert.equal(c.source_kind, 'github_repo'); assert.equal(c.proposed.license, 'MIT'); assert.equal(c.proposed.official_url, 'https://widgets.example/');
  assert.ok(c.verified_evidence_count >= 1); assert.equal(buildCatalog(db).length, 14); db.close();
});
test('exact URL/pending duplicates and name-similar candidates are flagged, never overwritten silently', async () => {
  const { db, svc } = setup();
  const a = await svc.collect('https://acme.example/notes'); const b = await svc.collect('https://acme.example/notes');
  const cb = getCandidateDetail(db, b.candidate_id); assert.equal(cb.duplicate_of_candidate_id, a.candidate_id); assert.match(cb.duplicate_reason, /URL 相同/);
  assert.ok(nameSimilarity('Acme Notes', 'Acme Notes Pro') >= 0.86);
  // existing tool by name
  const probe = { name: 'Visual Studio Code', official_url: 'https://new-code.example/', repo_url: null };
  const dup = findDuplicate(db, probe); assert.equal(dup.duplicate_of_tool_id, 'vscode');
  // exact existing official URL
  assert.equal(findDuplicate(db, { name:'Some Other Name', official_url:'https://obsidian.md/' }).duplicate_of_tool_id, 'obsidian');
  db.close();
});
test('duplicate candidate cannot be approved without manual confirmation; an explicit override of a name-similar candidate succeeds', async () => {
  const { db, svc } = setup();
  const a = await svc.collect('https://acme.example/notes');
  const b = await svc.collect('https://acme.example/notes');
  assert.throws(() => approveCandidate(db, b.candidate_id, {}), (e) => e.code === 'DUPLICATE_CONFIRM_REQUIRED');
  assert.equal(buildCatalog(db).length, 14);
  // distinct URL + similar name: explicit human override succeeds
  const x = acmeExtraction(); x.name = 'Acme Notes Pro'; x.repo_url = null;
  const s2 = createGrowthService({ db, provider: fakeExtractionProvider(x), fetchImpl: fakeSourceFetch() });
  const r = await s2.collect('https://acme.example/pro');
  assert.equal(getCandidateDetail(db, r.candidate_id).duplicate_of_candidate_id, a.candidate_id);
  assert.throws(() => approveCandidate(db, r.candidate_id, {}), (e) => e.code === 'DUPLICATE_CONFIRM_REQUIRED');
  const approved = approveCandidate(db, r.candidate_id, { confirmDuplicate: true, note: '人工确认非同款' });
  assert.ok(approved.tool_id); assert.equal(buildCatalog(db).length, 15);
  db.close();
});
test('approved candidate is inserted atomically into tools + verified evidence and can be matched; reason/quote use DB evidence', async () => {
  const { db, svc } = setup(); const r = await svc.collect('https://acme.example/notes');
  const eids = listCandidateEvidence(db, r.candidate_id).map((e) => e.evidence_id);
  const appr = approveCandidate(db, r.candidate_id, { note: '验收审核' });
  assert.equal(appr.tool_id, 'acme-notes'); assert.equal(buildCatalog(db).length, 15); assert.ok(buildCatalog(db).some((t) => t.tool_id === 'acme-notes'));
  const tool = db.prepare('SELECT * FROM tools WHERE id = ?').get('acme-notes');
  assert.equal(tool.repo_url, 'https://github.com/acme/acme-notes'); assert.equal(tool.license, 'MIT'); assert.match(tool.platforms_json, /Windows/); assert.match(tool.core_features_json, /wikilink/);
  const finalEv = db.prepare('SELECT * FROM evidence WHERE tool_id = ?').all('acme-notes'); assert.equal(finalEv.length, 2); assert.ok(finalEv.every((e) => e.verification_status === 'verified'));
  const c = getCandidateDetail(db, r.candidate_id); assert.equal(c.status, 'approved'); assert.equal(c.approved_tool_id, 'acme-notes'); assert.ok(c.reviewed_at);
  assert.ok(listCandidateEvents(db, r.candidate_id).some((x) => x.event === 'approved'));
  const out = validMatchOutput('acme-notes', eids[0]); const provider = { mode: 'test', provider: 'fake', model: 'fake', async complete() { return { content: JSON.stringify(out), model: 'fake' }; } };
  const match = await matchNeed({ db, provider, query: '我想整理笔记' });
  assert.equal(match.candidates[0].tool_id, 'acme-notes'); assert.match(match.candidates[0].reason, /Acme Notes/); assert.equal(match.candidates[0].evidence[0].evidence_id, eids[0]);
  db.close();
});
test('rejected candidate stays out of tools and evidence; rejection is recorded', async () => {
  const { db, svc } = setup(); const r = await svc.collect('https://acme.example/notes');
  const before = db.prepare('SELECT COUNT(*) n FROM evidence').get().n;
  rejectCandidate(db, r.candidate_id, { note: '来源与现有工具高度相似，拒绝' });
  const c = getCandidateDetail(db, r.candidate_id); assert.equal(c.status, 'rejected'); assert.ok(c.reviewed_at); assert.match(c.review_note, /拒绝/);
  assert.equal(buildCatalog(db).length, 14); assert.equal(db.prepare('SELECT COUNT(*) n FROM evidence').get().n, before); assert.equal(getToolById(db, 'acme-notes'), undefined); db.close();
});
test('no-verified evidence cannot be approved; failed quote stays a candidate draft only', async () => {
  const { db, svc } = setup();
  const x = acmeExtraction(); x.evidence = [{ claim: '模型虚构的能力描述', quote: 'This sentence does not exist in the source at all.' }];
  const r = await svc.collect('https://acme.example/notes');
  // change to invalid evidence via a fresh candidate (above service provider returned valid fixture)
  const r2 = await createGrowthService({ db, provider: fakeExtractionProvider(x), fetchImpl: fakeSourceFetch() }).collect('https://acme.example/other');
  const c = getCandidateDetail(db, r2.candidate_id); assert.equal(c.verified_evidence_count, 0);
  assert.throws(() => approveCandidate(db, r2.candidate_id, {}), (e) => e.code === 'NO_VERIFIED_EVIDENCE');
  assert.equal(buildCatalog(db).length, 14); db.close();
});
test('source unreachable, invalid JSON and bad shape return CollectionError, record failed attempts and create no candidate', async () => {
  const { db } = setup();
  const badFetch = fakeSourceFetch({ websiteStatus: 404 }); const svc404 = createGrowthService({ db, provider: fakeExtractionProvider(acmeExtraction()), fetchImpl: badFetch });
  await assert.rejects(svc404.collect('https://acme.example/missing'), (e) => e.code === 'HTTP_STATUS');
  const badJson = createGrowthService({ db, provider: fakeExtractionProvider('{bad'), fetchImpl: fakeSourceFetch() });
  await assert.rejects(badJson.collect('https://acme.example/notes'), (e) => e.code === 'INVALID_JSON');
  const badShape = createGrowthService({ db, provider: fakeExtractionProvider({ name: '' }), fetchImpl: fakeSourceFetch() });
  await assert.rejects(badShape.collect('https://acme.example/notes'), (e) => e.code === 'INVALID_SHAPE');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM tool_candidates').get().n, 0);
  assert.ok(db.prepare('SELECT COUNT(*) n FROM ingest_attempts').get().n >= 3);
});
test('recheck refreshes evidence status from fresh source and records last_check result', async () => {
  const { db, provider } = setup(); const s0 = createGrowthService({ db, provider, fetchImpl: fakeSourceFetch() }); const r = await s0.collect('https://acme.example/notes');
  const same = await s0.recheck(r.candidate_id); assert.equal(same.ok, true); assert.equal(same.unchanged, true); assert.equal(same.verified, 2);
  const changed = fakeSourceFetch({ website: '<title>Acme Notes — Connected notes</title><p>Acme Notes now has a different page with none of the original sentences.</p>' });
  const s1 = createGrowthService({ db, provider, fetchImpl: changed }); const res = await s1.recheck(r.candidate_id);
  assert.equal(res.ok, true); assert.equal(res.unchanged, false); assert.equal(res.verified, 0);
  assert.throws(() => approveCandidate(db, r.candidate_id, {}), (e) => e.code === 'NO_VERIFIED_EVIDENCE');
  const failed = createGrowthService({ db, provider, fetchImpl: fakeSourceFetch({ websiteStatus: 500 }) }); const out = await failed.recheck(r.candidate_id);
  assert.equal(out.ok, false); const c = getCandidateDetail(db, r.candidate_id); assert.equal(c.last_check_status, 'failed');
  db.close();
});
