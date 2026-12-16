// Orchestrates source acquisition -> AI normalization -> evidence verification ->
// candidate inbox. Approval/rejection/recheck remain explicit user actions.
import { normalizeHttpUrl, githubRepoRef, fetchWebsite, fetchGithubRepo, searchGithubRepositories, snapshotSearchText } from './fetcher.mjs';
import { buildExtractionMessages, extractCandidateInfo, isQuoteInSource, normalizeForQuote } from './extraction.mjs';
import { insertCandidate, recordAttempt, addCandidateEvent, getCandidateDetail, setCandidateCheck, updateCandidateEvidenceVerification, nowIso } from './candidate-store.mjs';

export class CollectionError extends Error {
  constructor(code, message, details = {}) { super(message); this.name = 'CollectionError'; this.code = code; Object.assign(this, details); }
}
function operationFor(kind) { return kind === 'github_repo' ? 'collect_github_repo' : 'collect_website'; }

export function createGrowthService({ db, provider, fetchImpl = globalThis.fetch, llmInfo = null }) {
  return {
    db, provider, fetchImpl, llmInfo,
    async collect(input) {
      let urlObj;
      try { urlObj = normalizeHttpUrl(input); } catch (e) { recordAttempt(db, { operation: 'collect', input, status: 'failed', message: e.message }); throw new CollectionError('INVALID_URL', e.message); }
      const gh = githubRepoRef(urlObj.href);
      let source;
      try { source = gh ? await fetchGithubRepo(urlObj.href, { fetchImpl }) : await fetchWebsite(urlObj.href, { fetchImpl }); }
      catch (e) {
        recordAttempt(db, { operation: gh ? 'collect_github_repo' : 'collect_website', input: urlObj.href, status: 'failed', httpStatus: e.httpStatus ?? null, message: e.message });
        throw new CollectionError(e.code || 'FETCH_FAILED', e.message, { httpStatus: e.httpStatus ?? null });
      }
      let response;
      try { response = await provider.complete({ messages: buildExtractionMessages(source) }); }
      catch (e) { recordAttempt(db, { operation: operationFor(source.kind), input: source.sourceUrl, status: 'failed', httpStatus: source.snapshot.httpStatus, message: 'AI 整理失败：' + e.message }); throw new CollectionError(e.code || 'LLM_FAILED', 'AI 整理失败：' + e.message, { httpStatus: e.httpStatus ?? null }); }
      let extraction;
      try { extraction = extractCandidateInfo(source, response.content); }
      catch (e) { recordAttempt(db, { operation: operationFor(source.kind), input: source.sourceUrl, status: 'failed', httpStatus: source.snapshot.httpStatus, message: e.message }); throw new CollectionError(e.code || 'EXTRACTION_FAILED', e.message); }
      let inserted;
      try { inserted = insertCandidate(db, { source, proposed: extraction.proposed, evidence: extraction.evidence }); }
      catch (e) { recordAttempt(db, { operation: operationFor(source.kind), input: source.sourceUrl, status: 'failed', httpStatus: source.snapshot.httpStatus, message: '保存候选失败：' + e.message }); throw e; }
      recordAttempt(db, { operation: operationFor(source.kind), input: source.sourceUrl, status: 'success', httpStatus: source.snapshot.httpStatus, message: `候选 ${inserted.candidate_id}；evidence ${inserted.verified_evidence_count}/${inserted.evidence_count} verified`, candidateId: inserted.candidate_id });
      return { ...inserted, sourceKind: source.kind, sourceUrl: source.sourceUrl };
    },
    async discover(query) {
      try { const items = await searchGithubRepositories(query, { fetchImpl }); recordAttempt(db, { operation: 'github_search', input: String(query), status: 'success', httpStatus: 200, message: `${items.length} results` }); return items; }
      catch (e) { recordAttempt(db, { operation: 'github_search', input: String(query), status: 'failed', httpStatus: e.httpStatus ?? null, message: e.message }); throw new CollectionError(e.code || 'SEARCH_FAILED', e.message, { httpStatus: e.httpStatus ?? null }); }
    },
    async recheck(id) {
      const c = getCandidateDetail(db, id); if (!c) throw new CollectionError('NOT_FOUND', '候选工具不存在');
      if (c.status !== 'pending_review') throw new CollectionError('NOT_PENDING', `只能重新核验待审核候选工具（当前：${c.status}）`);
      const op = c.source_kind === 'github_repo' ? 'recheck_github_repo' : 'recheck_website';
      let fresh;
      try { fresh = c.source_kind === 'github_repo' ? await fetchGithubRepo(c.source_url, { fetchImpl }) : await fetchWebsite(c.source_url, { fetchImpl }); }
      catch (e) {
        const at = nowIso(); setCandidateCheck(db, id, { status: 'failed', message: e.message, at }); recordAttempt(db, { operation: op, input: c.source_url, status: 'failed', httpStatus: e.httpStatus ?? null, message: e.message, candidateId: id, at }); addCandidateEvent(db, id, 'recheck_failed', e.message, at);
        return { ok: false, message: e.message };
      }
      const hay = snapshotSearchText(fresh.snapshot); const at = nowIso();
      const updates = []; let verified = 0;
      for (const e of c.evidence) { const ok = isQuoteInSource(e.quote, hay); if (ok) verified += 1; updates.push({ evidence_id: e.evidence_id, verification_status: ok ? 'verified' : 'failed', verification_note: ok ? null : '重新核验时 quote 未在当前来源中找到', verified_at: ok ? at : null }); }
      updateCandidateEvidenceVerification(db, id, updates, at);
      const same = fresh.snapshot.contentSha256 === c.source_content_sha256;
      const message = `重新访问成功（HTTP ${fresh.snapshot.httpStatus}）；${verified}/${c.evidence.length} 条引文仍匹配；内容 hash ${same ? '未变' : '已变化'}。`;
      setCandidateCheck(db, id, { status: 'ok', message, at }); recordAttempt(db, { operation: op, input: c.source_url, status: 'success', httpStatus: fresh.snapshot.httpStatus, message, candidateId: id, at }); addCandidateEvent(db, id, 'recheck_ok', message, at);
      return { ok: true, message, verified, total: c.evidence.length, unchanged: same };
    },
  };
}
