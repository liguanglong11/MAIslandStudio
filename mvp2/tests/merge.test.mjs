import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { openDatabase } from '../../mvp0/src/db.mjs';
import { createRequestHandler } from '../../mvp0/src/app.mjs';
import { mergeCandidateIntoExistingTool, getCandidateDetail, candidateStatusCounts } from '../src/candidate-store.mjs';
import { matchNeed } from '../../mvp1/src/matcher.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PRE_MERGE_BACKUP = path.join(ROOT, '.data/backups/mvp0.pre-mvp2-merge.20261215.sqlite');
const skip = !fs.existsSync(PRE_MERGE_BACKUP);
const CAND = 'cand-18df3a0b'; const TOOL = 'mermaid';
function copyDb() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'maisland-merge-test-')); const file = path.join(dir, 'pre.sqlite');
  fs.copyFileSync(PRE_MERGE_BACKUP, file); const db = openDatabase(file);
  return { db, done() { db.close(); fs.rmSync(dir, { recursive: true, force: true }); } };
}
function evCount(db) { return db.prepare('SELECT COUNT(*) n FROM evidence').get().n; }
function merge(db) { return mergeCandidateIntoExistingTool(db, CAND, TOOL, { confirmMerge: true, note: '官网来源合并到既有 Mermaid' }); }

test('migration converts old CHECK to allow merged without losing candidates/evidence/events/FK integrity', { skip }, () => {
  const raw = new DatabaseSync(PRE_MERGE_BACKUP, { readOnly: true });
  const before = { tools: raw.prepare('SELECT COUNT(*) n FROM tools').get().n, evidence: raw.prepare('SELECT COUNT(*) n FROM evidence').get().n, candidates: raw.prepare('SELECT COUNT(*) n FROM tool_candidates').get().n, events: raw.prepare('SELECT COUNT(*) n FROM candidate_events').get().n };
  const oldSql = raw.prepare("SELECT sql FROM sqlite_master WHERE name='tool_candidates'").get().sql; raw.close();
  assert.ok(before.tools === 15 && before.evidence === 34 && before.candidates === 2);
  assert.equal(oldSql.includes("'merged'"), false);
  const { db, done } = copyDb();
  try {
    assert.equal(db.prepare("SELECT sql FROM sqlite_master WHERE name='tool_candidates'").get().sql.includes("'merged'"), true);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM tools').get().n, before.tools); assert.equal(evCount(db), before.evidence); assert.equal(db.prepare('SELECT COUNT(*) n FROM tool_candidates').get().n, before.candidates); assert.equal(db.prepare('SELECT COUNT(*) n FROM candidate_events').get().n, before.events);
    assert.ok(db.prepare('PRAGMA table_info(tool_candidates)').all().some((r) => r.name === 'merged_at')); assert.ok(db.prepare('PRAGMA table_info(tool_candidates)').all().some((r) => r.name === 'merged_into_tool_id'));
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok'); assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM candidate_evidence WHERE candidate_id = ?').get(CAND).n, 5);
  } finally { done(); }
});
test('merge moves exactly five verified official-website evidence to existing Mermaid, updates official URL, and preserves GitHub evidence', { skip }, () => {
  const { db, done } = copyDb();
  try {
    const beforeTool = db.prepare('SELECT * FROM tools WHERE id = ?').get(TOOL); const beforeGithub = db.prepare("SELECT * FROM evidence WHERE tool_id = 'mermaid' ORDER BY evidence_id").all();
    const beforeEvents = db.prepare('SELECT event_id,event,created_at FROM candidate_events WHERE candidate_id = ? ORDER BY event_id').all(CAND);
    assert.equal(beforeTool.official_url, 'https://mermaid.ai/open-source/'); assert.equal(beforeTool.repo_url, 'https://github.com/mermaid-js/mermaid');
    assert.equal(beforeGithub.length, 5); assert.equal(evCount(db), 34);
    const result = merge(db);
    assert.deepEqual({ inserted: result.evidence_inserted, skipped: result.evidence_skipped, tool: result.tool_id }, { inserted: 5, skipped: 0, tool: 'mermaid' });
    assert.equal(evCount(db), 39); assert.equal(db.prepare('SELECT COUNT(*) n FROM tools').get().n, 15);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM tools WHERE lower(name) = 'mermaid'").get().n, 1);
    const afterTool = db.prepare('SELECT * FROM tools WHERE id = ?').get(TOOL);
    assert.equal(afterTool.official_url, 'https://mermaid.js.org/'); assert.equal(afterTool.url_key, 'mermaid.js.org'); assert.equal(afterTool.repo_url, 'https://github.com/mermaid-js/mermaid'); assert.ok(afterTool.updated_at >= beforeTool.updated_at);
    const { official_url, url_key, updated_at, ...beforeRest } = beforeTool; const { official_url: _o, url_key: _k, updated_at: _u, ...afterRest } = afterTool; assert.deepEqual(afterRest, beforeRest);
    const mermaidEv = db.prepare("SELECT * FROM evidence WHERE tool_id = 'mermaid' ORDER BY evidence_id").all(); assert.equal(mermaidEv.length, 10);
    assert.deepEqual(mermaidEv.filter((e) => e.source_type === 'github_repo').map((e) => e.evidence_id), beforeGithub.map((e) => e.evidence_id));
    const officialEv = mermaidEv.filter((e) => e.source_type === 'official_website'); assert.equal(officialEv.length, 5); assert.ok(officialEv.every((e) => e.verification_status === 'verified' && e.source_url === 'https://mermaid.js.org/'));
    const cev = db.prepare('SELECT * FROM candidate_evidence WHERE candidate_id = ? ORDER BY evidence_id').all(CAND);
    for (const c of cev) { const e = db.prepare('SELECT * FROM evidence WHERE evidence_id = ?').get(c.evidence_id); assert.ok(e); assert.equal(e.tool_id, 'mermaid'); assert.equal(e.quote, c.quote); assert.equal(e.claim, c.claim); assert.equal(e.source_url, c.source_url); assert.equal(e.source_title, c.source_title); assert.equal(e.verified_at, c.verified_at); assert.equal(e.verification_status, 'verified'); }
    const c = getCandidateDetail(db, CAND); assert.equal(c.status, 'merged'); assert.equal(c.merged_into_tool_id, 'mermaid'); assert.ok(c.merged_at); assert.ok(c.reviewed_at); assert.match(c.review_note, /官网来源合并/); assert.equal(c.approved_tool_id, null); assert.equal(c.merged_tool.name, 'Mermaid');
    assert.equal(c.evidence.every((e) => e.verification_status === 'verified'), true);
    const afterEvents = db.prepare('SELECT event_id,event,created_at FROM candidate_events WHERE candidate_id = ? ORDER BY event_id').all(CAND); assert.deepEqual(afterEvents.slice(0, beforeEvents.length), beforeEvents); const mergedEvent = afterEvents.at(-1); assert.equal(mergedEvent.event, 'merged'); const mergedDetail = db.prepare('SELECT detail FROM candidate_events WHERE event_id = ?').get(mergedEvent.event_id).detail; assert.match(mergedDetail, /inserted 5 verified evidence/);
    assert.equal(candidateStatusCounts(db).merged, 1);
  } finally { done(); }
});
test('second merge is rejected; no extra evidence or event is written', { skip }, () => {
  const { db, done } = copyDb();
  try {
    merge(db); const ev = evCount(db); const events = db.prepare('SELECT COUNT(*) n FROM candidate_events').get().n;
    assert.throws(() => mergeCandidateIntoExistingTool(db, CAND, TOOL, { confirmMerge: true }), (e) => e.code === 'ALREADY_MERGED');
    assert.equal(evCount(db), ev); assert.equal(db.prepare('SELECT COUNT(*) n FROM candidate_events').get().n, events);
  } finally { done(); }
});
test('only verified candidate evidence transfers; failed evidence is not copied', { skip }, () => {
  const { db, done } = copyDb();
  try {
    db.prepare("UPDATE candidate_evidence SET verification_status='failed', verification_note='test fail' WHERE evidence_id='cev-18df3a0b-3' AND candidate_id=?").run(CAND);
    const r = merge(db); assert.equal(r.evidence_inserted, 4); assert.equal(r.evidence_skipped, 0); assert.equal(evCount(db), 38);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM evidence WHERE evidence_id=?').get('cev-18df3a0b-3').n, 0);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM evidence WHERE tool_id='mermaid' AND source_type='official_website'").get().n, 4);
  } finally { done(); }
});
test('content-duplicate evidence is skipped; evidence ID from another tool causes full transactional rollback', { skip }, () => {
  let { db, done } = copyDb();
  try {
    const first = db.prepare('SELECT * FROM candidate_evidence WHERE candidate_id=? ORDER BY evidence_id LIMIT 1').get(CAND);
    db.prepare('INSERT INTO evidence(evidence_id,tool_id,opportunity_id,source_url,source_title,quote,claim,source_type,verification_status,verified_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)').run('ev-pre-existing-duplicate','mermaid',null,first.source_url,first.source_title,first.quote,first.claim,first.source_type,'verified',first.verified_at,first.created_at);
    const before = evCount(db); const r = merge(db); assert.equal(r.evidence_inserted, 4); assert.equal(r.evidence_skipped, 1); assert.equal(evCount(db), before + 4);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM evidence WHERE tool_id=? AND source_url=? AND quote=?').get('mermaid', first.source_url, first.quote).n, 1);
  } finally { done(); }
  ({ db, done } = copyDb());
  try {
    const e2 = db.prepare('SELECT * FROM candidate_evidence WHERE candidate_id=? ORDER BY evidence_id LIMIT 1 OFFSET 1').get(CAND);
    db.prepare('INSERT INTO evidence(evidence_id,tool_id,opportunity_id,source_url,source_title,quote,claim,source_type,verification_status,verified_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(e2.evidence_id,'obsidian',null,e2.source_url,e2.source_title,e2.quote,e2.claim,e2.source_type,'verified',e2.verified_at,e2.created_at);
    const beforeEv = evCount(db); const beforeTool = db.prepare("SELECT official_url,url_key FROM tools WHERE id='mermaid'").get(); const beforeCand = getCandidateDetail(db, CAND).status;
    assert.throws(() => merge(db), (e) => e.code === 'EVIDENCE_ID_CONFLICT');
    assert.equal(evCount(db), beforeEv); assert.deepEqual(db.prepare("SELECT official_url,url_key FROM tools WHERE id='mermaid'").get(), beforeTool); assert.equal(getCandidateDetail(db, CAND).status, beforeCand);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM candidate_events WHERE candidate_id=? AND event='merged'").get(CAND).n, 0);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM evidence WHERE evidence_id=?').get('cev-18df3a0b-1').n, 0);
  } finally { done(); }
});
test('merge requires a valid target and explicit human confirmation, and does not mutate otherwise', { skip }, () => {
  const { db, done } = copyDb();
  try {
    const before = evCount(db); const beforeUrl = db.prepare("SELECT official_url FROM tools WHERE id='mermaid'").get().official_url;
    assert.throws(() => mergeCandidateIntoExistingTool(db, CAND, '', { confirmMerge: true }), (e) => e.code === 'TARGET_REQUIRED');
    assert.throws(() => mergeCandidateIntoExistingTool(db, CAND, 'does-not-exist', { confirmMerge: true }), (e) => e.code === 'TARGET_NOT_FOUND');
    assert.throws(() => mergeCandidateIntoExistingTool(db, CAND, 'mermaid', { confirmMerge: false }), (e) => e.code === 'MERGE_CONFIRM_REQUIRED');
    assert.equal(evCount(db), before); assert.equal(db.prepare("SELECT official_url FROM tools WHERE id='mermaid'").get().official_url, beforeUrl); assert.equal(getCandidateDetail(db, CAND).status, 'pending_review');
  } finally { done(); }
});
test('candidate detail HTML exposes merge form and target preview; real HTTP merge marks merged and /match can use transferred evidence', { skip }, async () => {
  const { db, done } = copyDb(); let server;
  try {
    const handler = createRequestHandler({ db, matchService: null, growthService: null });
    server = createServer(handler); await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve)); const base = `http://127.0.0.1:${server.address().port}`;
    let r = await fetch(base + '/candidates/' + CAND); let t = await r.text(); assert.equal(r.status, 200);
    assert.match(t, /合并到已有工具/); assert.match(t, /name="target_tool_id"/); assert.match(t, /<option value="mermaid"[^>]*selected>/); assert.match(t, /目标已有正式工具/); assert.match(t, /即将合并的 verified evidence/); assert.match(t, /https:\/\/mermaid\.js\.org\//); assert.match(t, /https:\/\/github\.com\/mermaid-js\/mermaid/); assert.match(t, /name="confirm_merge"/);
    const post = (body) => fetch(base + '/candidates/' + CAND + '/merge', { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body).toString() });
    r = await post({ target_tool_id: 'mermaid' }); t = await r.text(); assert.equal(r.status, 400); assert.match(t, /必须勾选人工确认/); assert.equal(getCandidateDetail(db, CAND).status, 'pending_review'); assert.equal(evCount(db), 34);
    r = await post({ target_tool_id: 'mermaid', confirm_merge: '1', note: 'HTTP 合并验收' }); assert.equal(r.status, 303); assert.equal(r.headers.get('location'), '/candidates/' + CAND);
    t = await (await fetch(base + '/candidates/' + CAND)).text(); assert.match(t, /已合并到已有工具/); assert.match(t, /合并时间/); assert.match(t, /\/tools\/mermaid/); assert.match(t, /HTTP 合并验收/);
    t = await (await fetch(base + '/review?status=merged')).text(); assert.match(t, /已合并 \(1\)/); assert.match(t, /Mermaid/);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM tools WHERE lower(name)='mermaid'").get().n, 1); assert.equal(evCount(db), 39);
    const out = { requirement: { task: '用文本生成流程图', desired_outcome: '', scenario: '', hard_constraints: [], soft_preferences: [], missing_information: [], clarity: 'clear', clarifying_question: '' }, candidates: [{ tool_id: 'mermaid', fit_level: 'strong', evidence_ids: ['cev-18df3a0b-1'], uncertainty: 'test' }], insufficient_reason: null };
    const p = { async complete() { return { content: JSON.stringify(out), model: 'fake' }; } }; const m = await matchNeed({ db, provider: p, query: '用文本生成流程图' });
    assert.equal(m.candidates[0].tool_id, 'mermaid'); assert.equal(m.candidates[0].evidence[0].evidence_id, 'cev-18df3a0b-1');
  } finally { if (server) await new Promise((resolve) => server.close(resolve)); done(); }
});
