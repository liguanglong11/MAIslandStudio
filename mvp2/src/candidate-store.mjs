// SQLite persistence and review actions for MVP-2 candidate intake.
import crypto from 'node:crypto';
import { normalizeNameKey, normalizeUrlKey } from '../../mvp0/src/validation.mjs';

export class ReviewError extends Error {
  constructor(code, message) { super(message); this.name = 'ReviewError'; this.code = code; }
}
export function nowIso() { return new Date().toISOString(); }
export function parseJson(s, fallback) { try { return JSON.parse(s); } catch { return fallback; } }
export function hydrateCandidate(row) {
  if (!row) return null;
  const { raw_snapshot_json, proposed_json, ...rest } = row;
  return { ...rest, snapshot: parseJson(raw_snapshot_json, null), proposed: parseJson(proposed_json, null) };
}
export function getCandidate(db, id) {
  return hydrateCandidate(db.prepare('SELECT * FROM tool_candidates WHERE candidate_id = ?').get(id));
}
export function listCandidateEvidence(db, id) { return db.prepare('SELECT * FROM candidate_evidence WHERE candidate_id = ? ORDER BY evidence_id').all(id); }
export function listCandidateEvents(db, id) { return db.prepare('SELECT * FROM candidate_events WHERE candidate_id = ? ORDER BY event_id').all(id); }
export function getCandidateDetail(db, id) {
  const c = getCandidate(db, id); if (!c) return null;
  const evidence = listCandidateEvidence(db, id);
  c.evidence = evidence;
  c.evidence_summary = { total: evidence.length, verified: evidence.filter((e) => e.verification_status === 'verified').length, failed: evidence.filter((e) => e.verification_status === 'failed').length };
  c.evidence_count = c.evidence_summary.total; c.verified_evidence_count = c.evidence_summary.verified;
  c.events = listCandidateEvents(db, id);
  if (c.approved_tool_id) c.approved_tool = db.prepare('SELECT id,name FROM tools WHERE id = ?').get(c.approved_tool_id) || null;
  if (c.merged_into_tool_id) c.merged_tool = db.prepare('SELECT id,name,official_url,repo_url FROM tools WHERE id = ?').get(c.merged_into_tool_id) || null;
  if (c.duplicate_of_tool_id) c.duplicate_tool = db.prepare('SELECT id,name FROM tools WHERE id = ?').get(c.duplicate_of_tool_id) || null;
  if (c.duplicate_of_candidate_id) c.duplicate_candidate = getCandidate(db, c.duplicate_of_candidate_id);
  return c;
}
export function listCandidates(db, { status = null } = {}) {
  const rows = status ? db.prepare('SELECT * FROM tool_candidates WHERE status = ? ORDER BY created_at DESC').all(status) : db.prepare('SELECT * FROM tool_candidates ORDER BY created_at DESC').all();
  return rows.map((r) => {
    const c = hydrateCandidate(r);
    const st = db.prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN verification_status='verified' THEN 1 ELSE 0 END) AS verified FROM candidate_evidence WHERE candidate_id = ?").get(r.candidate_id);
    c.evidence_count = Number(st.total || 0); c.verified_evidence_count = Number(st.verified || 0);
    return c;
  });
}
export function candidateStatusCounts(db) {
  const out = { pending_review: 0, approved: 0, rejected: 0, merged: 0 };
  for (const r of db.prepare('SELECT status, COUNT(*) AS n FROM tool_candidates GROUP BY status').all()) out[r.status] = Number(r.n);
  return out;
}
export function recentAttempts(db, limit = 12) { return db.prepare('SELECT * FROM ingest_attempts ORDER BY attempt_id DESC LIMIT ?').all(limit); }
export function recordAttempt(db, { operation, input, status, httpStatus = null, message = null, candidateId = null, at = nowIso() }) {
  db.prepare('INSERT INTO ingest_attempts(operation,input,status,http_status,message,candidate_id,created_at) VALUES (?,?,?,?,?,?,?)').run(operation, String(input).slice(0, 2000), status, httpStatus, message, candidateId, at);
}
export function addCandidateEvent(db, candidateId, event, detail = null, at = nowIso()) {
  db.prepare('INSERT INTO candidate_events(candidate_id,event,detail,created_at) VALUES (?,?,?,?)').run(candidateId, event, detail, at);
}

// Name similarity is deliberately simple and tunable for a small local library.
function levenshtein(a, b) {
  const m = a.length, n = b.length; if (!m) return n; if (!n) return m; const prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) { let diag = prev[0]; prev[0] = i; for (let j = 1; j <= n; j++) { const old = prev[j]; prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1)); diag = old; } }
  return prev[n];
}
export function nameSimilarity(a, b) {
  const na = normalizeNameKey(a), nb = normalizeNameKey(b); if (!na || !nb) return 0;
  if (na === nb) return 1;
  const ta = new Set(String(a).normalize('NFKC').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean));
  const tb = new Set(String(b).normalize('NFKC').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean));
  let inter = 0; for (const x of ta) if (tb.has(x)) inter += 1; const jac = inter / Math.max(1, new Set([...ta, ...tb]).size);
  const lev = 1 - levenshtein(na, nb) / Math.max(na.length, nb.length);
  const short = Math.min(na.length, nb.length), long = Math.max(na.length, nb.length);
  const contains = short >= 5 && long > short * 1.25 && (na.includes(nb) || nb.includes(na)) ? 0.95 : 0;
  return Math.max(jac, lev, contains);
}
const URL_FIELDS = ['official_url', 'repo_url', 'source_url'];
/** Return the best duplicate against existing tools and other pending/approved candidates. */
export function findDuplicate(db, probe, { excludeCandidateId = null } = {}) {
  const pUrls = new Set(URL_FIELDS.map((k) => probe[k] ? normalizeUrlKey(probe[k]) : '').filter(Boolean));
  let best = null;
  for (const t of db.prepare('SELECT id,name,official_url,repo_url,source_url FROM tools').all()) {
    const tUrls = new Set(URL_FIELDS.map((k) => t[k] ? normalizeUrlKey(t[k]) : '').filter(Boolean));
    const url = [...pUrls].find((u) => tUrls.has(u));
    const sim = nameSimilarity(probe.name, t.name);
    const reason = [url ? `URL 相同（${url}）` : null, sim >= 0.86 ? `名称相似（${Math.round(sim * 100)}%）` : null].filter(Boolean).join('；');
    if (!reason) continue;
    const score = url ? 1 : sim;
    if (!best || score > best.score) best = { duplicate_of_tool_id: t.id, duplicate_of_candidate_id: null, duplicate_reason: reason + `；现有工具：${t.id}`, score };
  }
  const rows = db.prepare("SELECT candidate_id,proposed_json,source_url,status FROM tool_candidates WHERE status IN ('pending_review','approved') AND candidate_id <> ?").all(excludeCandidateId || '');
  for (const r of rows) {
    const p = parseJson(r.proposed_json, {});
    const tUrls = new Set(URL_FIELDS.map((k) => (k === 'source_url' ? r.source_url : p[k]) ? normalizeUrlKey(k === 'source_url' ? r.source_url : p[k]) : '').filter(Boolean));
    const url = [...pUrls].find((u) => tUrls.has(u));
    const sim = nameSimilarity(probe.name, p.name);
    const reason = [url ? `URL 相同（${url}）` : null, sim >= 0.86 ? `名称相似（${Math.round(sim * 100)}%）` : null].filter(Boolean).join('；');
    if (!reason) continue;
    const score = url ? 1 : sim;
    if (!best || score > best.score) best = { duplicate_of_tool_id: null, duplicate_of_candidate_id: r.candidate_id, duplicate_reason: reason + `；待审核候选：${r.candidate_id}`, score };
  }
  return best;
}
function uniqueCandidateId(db) {
  for (let i = 0; i < 20; i++) { const id = 'cand-' + crypto.randomBytes(4).toString('hex'); if (!db.prepare('SELECT 1 FROM tool_candidates WHERE candidate_id = ?').get(id)) return id; }
  throw new Error('unable to allocate candidate id');
}
export function insertCandidate(db, { source, proposed, evidence, verification }) {
  const id = uniqueCandidateId(db); const at = nowIso();
  const dupe = findDuplicate(db, { ...proposed, source_url: source.sourceUrl });
  const row = { source_kind: source.kind, source_url: source.sourceUrl, source_title: source.sourceTitle, source_http_status: source.snapshot.httpStatus, fetched_at: source.snapshot.fetchedAt, source_content_sha256: source.snapshot.contentSha256, raw_snapshot_json: JSON.stringify(source.snapshot), proposed_json: JSON.stringify(proposed), status: 'pending_review', created_at: at, duplicate_of_tool_id: dupe?.duplicate_of_tool_id || null, duplicate_of_candidate_id: dupe?.duplicate_of_candidate_id || null, duplicate_reason: dupe?.duplicate_reason || null };
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`INSERT INTO tool_candidates(candidate_id,source_kind,source_url,source_title,source_http_status,fetched_at,source_content_sha256,raw_snapshot_json,proposed_json,status,created_at,duplicate_of_tool_id,duplicate_of_candidate_id,duplicate_reason) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id,row.source_kind,row.source_url,row.source_title,row.source_http_status,row.fetched_at,row.source_content_sha256,row.raw_snapshot_json,row.proposed_json,row.status,row.created_at,row.duplicate_of_tool_id,row.duplicate_of_candidate_id,row.duplicate_reason);
    for (let i = 0; i < evidence.length; i++) {
      const e = evidence[i]; const eid = `cev-${id.slice(5)}-${i + 1}`;
      db.prepare('INSERT INTO candidate_evidence(evidence_id,candidate_id,source_url,source_title,quote,claim,source_type,verification_status,verification_note,verified_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(eid,id,source.sourceUrl,source.sourceTitle,e.quote,e.claim,source.kind,e.verification_status,e.verification_note,e.verified_at,at);
    }
    addCandidateEvent(db, id, 'created', `采集 ${source.kind}；evidence ${evidence.filter((e) => e.verification_status === 'verified').length}/${evidence.length} verified`, at);
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  return { candidate_id: id, duplicate: !!dupe, verified_evidence_count: evidence.filter((e) => e.verification_status === 'verified').length, evidence_count: evidence.length };
}
function resolveToolId(db, id, name) {
  const base = String(name || '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  let stem = base.length >= 3 && /^[a-z0-9][a-z0-9-]{2,}$/.test(base) ? base : ('tool-' + id.slice(5));
  let c = stem; let n = 2;
  while (db.prepare('SELECT 1 FROM tools WHERE id = ?').get(c)) c = `${stem.slice(0, 44)}-${n++}`;
  return c;
}
export function approveCandidate(db, id, { confirmDuplicate = false, note = '' } = {}) {
  const c = getCandidateDetail(db, id); if (!c) throw new ReviewError('NOT_FOUND', '候选工具不存在');
  if (c.status !== 'pending_review') throw new ReviewError('NOT_PENDING', `只能审核待审核候选工具（当前：${c.status}）`);
  if (c.verified_evidence_count < 1) throw new ReviewError('NO_VERIFIED_EVIDENCE', '没有已核验的原文证据，不能批准入库');
  if ((c.duplicate_of_tool_id || c.duplicate_of_candidate_id) && !confirmDuplicate) throw new ReviewError('DUPLICATE_CONFIRM_REQUIRED', '疑似重复，必须人工确认后才能继续：' + c.duplicate_reason);
  const p = c.proposed; const now = nowIso(); const toolId = resolveToolId(db, id, p.name);
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`INSERT INTO tools(id,name,name_key,summary,tool_type,use_cases_json,category,tags_json,official_url,url_key,source_type,source_url,source_title,source_link_status,source_checked_at,created_at,updated_at,repo_url,license,platforms_json,core_features_json,pricing_note) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(toolId,p.name,normalizeNameKey(p.name),p.summary,p.tool_type,JSON.stringify(p.use_cases),p.category,JSON.stringify(p.tags),p.official_url,normalizeUrlKey(p.official_url),c.source_kind,c.source_url,c.source_title||p.name,'reachable',c.fetched_at,now,now,p.repo_url||null,p.license||null,JSON.stringify(p.platforms||[]),JSON.stringify(p.core_features||[]),p.pricing_note||null);
    for (const e of c.evidence.filter((x) => x.verification_status === 'verified')) {
      db.prepare('INSERT INTO evidence(evidence_id,tool_id,opportunity_id,source_url,source_title,quote,claim,source_type,verification_status,verified_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(e.evidence_id,toolId,null,e.source_url,e.source_title,e.quote,e.claim,e.source_type,'verified',e.verified_at||now,e.created_at||now);
    }
    db.prepare("UPDATE tool_candidates SET status='approved', reviewed_at=?, review_note=?, approved_tool_id=? WHERE candidate_id=?").run(now, (note || 'approved') + (confirmDuplicate ? ' [人工确认重复仍批准]' : ''), toolId, id);
    addCandidateEvent(db,id,'approved',`to tool: ${toolId}${confirmDuplicate ? '; duplicate acknowledged' : ''}`,now);
    db.exec('COMMIT');
  } catch (e) { try { db.exec('ROLLBACK'); } catch {} throw new ReviewError('STORE_CONFLICT', `批准入库失败（可能是名称/URL 唯一约束冲突）：${e.message}`); }
  return { candidate_id: id, tool_id: toolId };
}
export function rejectCandidate(db, id, { note = '' } = {}) {
  const c = getCandidate(db, id); if (!c) throw new ReviewError('NOT_FOUND', '候选工具不存在');
  if (c.status !== 'pending_review') throw new ReviewError('NOT_PENDING', `只能审核待审核候选工具（当前：${c.status}）`);
  const now = nowIso(); db.prepare("UPDATE tool_candidates SET status='rejected', reviewed_at=?, review_note=? WHERE candidate_id=?").run(now, note || 'rejected', id); addCandidateEvent(db,id,'rejected',note || null,now); return { candidate_id: id };
}
/**
 * Merge one pending candidate's verified evidence into an existing formal tool.
 * Only the tool's official_url/url_key/updated_at change. The candidate is
 * marked merged (not approved/rejected), and its source/evidence/event history
 * remains intact. The whole operation is one transaction.
 */
export function mergeCandidateIntoExistingTool(db, candidateId, targetToolId, { note = '', confirmMerge = false } = {}) {
  const targetId = String(targetToolId || '').trim();
  if (!targetId) throw new ReviewError('TARGET_REQUIRED', '请选择已有正式工具作为合并目标');
  if (!confirmMerge) throw new ReviewError('MERGE_CONFIRM_REQUIRED', '必须勾选人工确认后才能合并到已有工具');
  const c = getCandidateDetail(db, candidateId); if (!c) throw new ReviewError('NOT_FOUND', '候选工具不存在');
  if (c.status === 'merged') throw new ReviewError('ALREADY_MERGED', `此候选已合并到正式工具 ${c.merged_into_tool_id}，不能重复合并`);
  if (c.status !== 'pending_review') throw new ReviewError('NOT_PENDING', `只能审核待审核候选工具（当前：${c.status}）`);
  const target = db.prepare('SELECT * FROM tools WHERE id = ?').get(targetId);
  if (!target) throw new ReviewError('TARGET_NOT_FOUND', `目标正式工具不存在：${targetId}`);
  const verified = c.evidence.filter((e) => e.verification_status === 'verified');
  if (!verified.length) throw new ReviewError('NO_VERIFIED_EVIDENCE', '当前候选没有 verified evidence，不能合并到已有工具');
  const officialUrl = c.source_kind === 'official_website' ? (c.proposed?.official_url || c.source_url) : null;
  let urlKey = null;
  if (officialUrl) { try { urlKey = normalizeUrlKey(officialUrl); } catch { throw new ReviewError('INVALID_URL', `候选官网 URL 无效：${officialUrl}`); } }
  const now = nowIso(); let inserted = 0, skipped = 0;
  db.exec('BEGIN IMMEDIATE');
  try {
    const current = db.prepare('SELECT status FROM tool_candidates WHERE candidate_id = ?').get(candidateId);
    if (!current || current.status !== 'pending_review') throw new ReviewError(current?.status === 'merged' ? 'ALREADY_MERGED' : 'NOT_PENDING', '候选状态已变化，不能合并；请刷新后重试');
    if (urlKey) {
      const conflict = db.prepare('SELECT id FROM tools WHERE url_key = ? AND id <> ?').get(urlKey, targetId);
      if (conflict) throw new ReviewError('OFFICIAL_URL_CONFLICT', `官网地址 ${officialUrl} 已被其他工具 ${conflict.id} 使用，合并已回滚`);
    }
    for (const ev of verified) {
      const sameId = db.prepare('SELECT tool_id FROM evidence WHERE evidence_id = ?').get(ev.evidence_id);
      if (sameId) {
        if (sameId.tool_id === targetId) { skipped += 1; continue; }
        throw new ReviewError('EVIDENCE_ID_CONFLICT', `evidence_id ${ev.evidence_id} 已属于其他工具 ${sameId.tool_id}，合并已回滚`);
      }
      const sameContent = db.prepare('SELECT evidence_id FROM evidence WHERE tool_id = ? AND source_url = ? AND quote = ? LIMIT 1').get(targetId, ev.source_url, ev.quote);
      if (sameContent) { skipped += 1; continue; }
      db.prepare('INSERT INTO evidence(evidence_id,tool_id,opportunity_id,source_url,source_title,quote,claim,source_type,verification_status,verified_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(ev.evidence_id, targetId, null, ev.source_url, ev.source_title, ev.quote, ev.claim, ev.source_type, 'verified', ev.verified_at || now, ev.created_at || now);
      inserted += 1;
    }
    if (officialUrl) db.prepare('UPDATE tools SET official_url = ?, url_key = ?, updated_at = ? WHERE id = ?').run(officialUrl, urlKey, now, targetId);
    const result = db.prepare("UPDATE tool_candidates SET status = 'merged', merged_at = ?, merged_into_tool_id = ?, reviewed_at = ?, review_note = ? WHERE candidate_id = ? AND status = 'pending_review'").run(now, targetId, now, note || `merged into existing tool: ${targetId}`, candidateId);
    if (result.changes !== 1) throw new ReviewError('ALREADY_MERGED', '候选状态已变化，不能重复合并');
    addCandidateEvent(db, candidateId, 'merged', `into tool: ${targetId}; inserted ${inserted} verified evidence; skipped ${skipped} duplicate; official_url: ${officialUrl || '(unchanged)'}`, now);
    db.exec('COMMIT');
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch { /* keep original error */ }
    if (error instanceof ReviewError) throw error;
    throw new ReviewError('MERGE_FAILED', `合并失败，事务已回滚：${error.message}`);
  }
  return { candidate_id: candidateId, tool_id: targetId, evidence_inserted: inserted, evidence_skipped: skipped, official_url: officialUrl || target.official_url, merged_at: now };
}

export function updateCandidateEvidenceVerification(db, id, rows, now = nowIso()) {
  for (const r of rows) db.prepare('UPDATE candidate_evidence SET verification_status=?, verification_note=?, verified_at=? WHERE evidence_id=? AND candidate_id=?').run(r.verification_status,r.verification_note,r.verified_at,r.evidence_id,id);
}
export function setCandidateCheck(db, id, { status, message, at = nowIso() }) { db.prepare('UPDATE tool_candidates SET last_check_at=?, last_check_status=?, last_check_message=? WHERE candidate_id=?').run(at,status,message,id); }
