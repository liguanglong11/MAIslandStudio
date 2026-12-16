// HTTP routing for MVP-0. No framework: Node's built-in http + server-rendered HTML.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as repo from './repository.mjs';
import {
  renderToolsPage, renderToolDetail, renderOpportunitiesPage,
  renderOpportunityDetail, renderImportPage, renderNotFound,
} from './views.mjs';
import { renderMatchPage } from '../../mvp1/src/views.mjs';
import { countEvidence } from '../../mvp1/src/evidence.mjs';
import { renderCollectPage, renderCandidateListPage, renderCandidateDetailPage } from '../../mvp2/src/views.mjs';
import { listCandidates, candidateStatusCounts, recentAttempts, getCandidateDetail, approveCandidate, rejectCandidate, mergeCandidateIntoExistingTool } from '../../mvp2/src/candidate-store.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const STYLE_PATH = path.resolve(HERE, '../public/style.css');
const STYLE = fs.readFileSync(STYLE_PATH, 'utf8');

function stats(db) {
  return { tools: repo.countTools(db), opportunities: repo.countOpportunities(db), relations: repo.countRelations(db) };
}
function send(res, method, status, type, body) {
  res.writeHead(status, { 'Content-Type': type, 'Content-Length': Buffer.byteLength(body), 'Cache-Control': 'no-store' });
  res.end(method === 'HEAD' ? undefined : body);
}
function html(res, method, status, body) { send(res, method, status, 'text/html; charset=utf-8', body); }
function redirect(res, location) { res.writeHead(302, { Location: location, 'Cache-Control': 'no-store' }); res.end(); }
function safeParam(url, name, max = 200) { return (url.searchParams.get(name) || '').slice(0, max); }

async function readBody(req, limit = 20000) {
  const chunks = []; let total = 0;
  for await (const chunk of req) { total += chunk.length; if (total > limit) throw new Error('请求体过大'); chunks.push(chunk); }
  return Buffer.concat(chunks).toString('utf8');
}
function parseNeed(body, contentType) {
  if (String(contentType || '').toLowerCase().includes('application/json')) {
    let data; try { data = JSON.parse(body); } catch { throw new Error('JSON 格式无效'); }
    if (!data || typeof data.need !== 'string') throw new Error('JSON 必须包含字符串字段 need');
    return data.need;
  }
  const need = new URLSearchParams(body).get('need');
  if (typeof need !== 'string') throw new Error('表单必须包含 need');
  return need;
}
function isLlmFailure(name) {
  return ['LlmError', 'ModelOutputError', 'MatchInputError', 'Ir05SafetyBlockError'].includes(name);
}
const ERROR_STATUS = { INVALID_URL: 400, INVALID_QUERY: 400, INVALID_JSON: 502, INVALID_SHAPE: 422, EXTRACTION_FAILED: 422, LLM_FAILED: 502, NOT_CONFIGURED: 503, RATE_LIMIT: 503, GITHUB_RATE_LIMIT: 429, TIMEOUT: 504, HTTP_STATUS: 502, NETWORK: 502, INVALID_RESPONSE: 502, UNSUPPORTED_CONTENT: 422, EMPTY_CONTENT: 422, TOO_LARGE: 413, NOT_FOUND: 404, NOT_PENDING: 409, DUPLICATE_CONFIRM_REQUIRED: 409, NO_VERIFIED_EVIDENCE: 422, STORE_CONFLICT: 409, SEARCH_FAILED: 502, ALREADY_MERGED: 409, TARGET_REQUIRED: 400, MERGE_CONFIRM_REQUIRED: 400, TARGET_NOT_FOUND: 404, OFFICIAL_URL_CONFLICT: 409, EVIDENCE_ID_CONFLICT: 409, MERGE_FAILED: 500, IR05_SAFE_BLOCK: 503 };
function statusForError(error) { return (error && ERROR_STATUS[error.code]) || 500; }
function collectMeta(growthService) { return (growthService && growthService.llmInfo) || null; }
function parseForm(req, body) { const params = new URLSearchParams(body); return params; }
function candidatePath(id) { return '/candidates/' + encodeURIComponent(id); }
function isReviewAction(path) { return /^\/candidates\/[^/]+\/(approve|reject|recheck|merge)$/.test(path); }
function candidateToolOptions(db) { return repo.listTools(db, { limit: 500 }).map((t) => ({ id: t.id, name: t.name, official_url: t.official_url, repo_url: t.repo_url })); }

/** @param {{db: import('node:sqlite').DatabaseSync, matchService?: {meta: object, match: function(string): Promise<object>}, growthService?: object}} ctx */
export function createRequestHandler({ db, matchService = null, growthService = null }) {
  return async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const p = url.pathname;
      if (p === '/match' && req.method === 'POST') {
        const meta = (matchService && matchService.meta) || { mode: 'unavailable', provider: 'none', model: 'none', configured: false };
        let need = '';
        try { const body = await readBody(req); need = parseNeed(body, req.headers['content-type']); }
        catch (error) { html(res, req.method, 400, renderMatchPage({ meta, error: error.message })); return; }
        if (!matchService || !matchService.match) { html(res, req.method, 503, renderMatchPage({ meta, query: need, error: '匹配服务未配置（matchService 缺失）。' })); return; }
        const started = Date.now();
        try {
          const result = await matchService.match(need);
          html(res, req.method, 200, renderMatchPage({ meta: matchService.meta, query: need, result, elapsedMs: Date.now() - started }));
        } catch (error) {
          const code = error && error.code ? error.code : 'UNKNOWN';
          console.error(`[mvp1] match failed: ${error && error.name} ${code}: ${error && error.message}`);
          let status = 502; let message = error && error.message ? error.message : '未知错误';
          if (error && error.name === 'MatchInputError') status = 400;
          else if (error && ['NOT_CONFIGURED', 'RATE_LIMIT'].includes(error.code)) status = 503;
          else if (error && error.code === 'TIMEOUT') status = 504;
          else if (error && error.code === 'IR05_SAFE_BLOCK') status = 503;
          else if (error && error.name === 'ModelOutputError' && ERROR_STATUS[error.code]) status = ERROR_STATUS[error.code];
          else if (!isLlmFailure(error && error.name)) message = '内部错误，请查看服务端日志。';
          html(res, req.method, status, renderMatchPage({ meta: matchService.meta, query: need, error: message }));
        }
        return;
      }
      if (req.method === 'POST' && p === '/collect') {
        const meta = collectMeta(growthService);
        let body; try { body = parseForm(req, await readBody(req)); } catch (e) { html(res, req.method, 400, renderCollectPage({ meta, error: e.message, attempts: recentAttempts(db) })); return; }
        const input = String(body.get('url') || '').trim();
        if (!growthService || !growthService.collect) { html(res, req.method, 503, renderCollectPage({ meta, url: input, error: '采集服务未配置。', attempts: recentAttempts(db) })); return; }
        try {
          const r = await growthService.collect(input);
          res.writeHead(303, { Location: candidatePath(r.candidate_id), 'Cache-Control': 'no-store' }); res.end(); return;
        } catch (error) {
          const status = statusForError(error);
          console.error(`[mvp2] collect failed: ${error.name} ${error.code}: ${error.message}`);
          html(res, req.method, status, renderCollectPage({ meta, url: input, error: error.message || '采集失败', attempts: recentAttempts(db) })); return;
        }
      }
      if (req.method === 'POST' && p === '/collect/discover') {
        const meta = collectMeta(growthService);
        let body; try { body = parseForm(req, await readBody(req)); } catch (e) { html(res, req.method, 400, renderCollectPage({ meta, error: e.message, attempts: recentAttempts(db) })); return; }
        const q = String(body.get('q') || '').trim();
        if (!growthService || !growthService.discover) { html(res, req.method, 503, renderCollectPage({ meta, q, error: '发现服务未配置。', attempts: recentAttempts(db) })); return; }
        try { const results = await growthService.discover(q); html(res, req.method, 200, renderCollectPage({ meta, q, results, attempts: recentAttempts(db) })); }
        catch (error) { console.error(`[mvp2] discover failed: ${error.name} ${error.code}: ${error.message}`); html(res, req.method, statusForError(error), renderCollectPage({ meta, q, error: error.message || '关键词发现失败', attempts: recentAttempts(db) })); }
        return;
      }
      let reviewMatch = p.match(/^\/candidates\/([^/]+)\/(approve|reject|recheck|merge)$/);
      if (req.method === 'POST' && reviewMatch) {
        let id; try { id = decodeURIComponent(reviewMatch[1]); } catch { html(res, req.method, 400, 'Bad candidate id'); return; }
        let body; try { body = parseForm(req, await readBody(req)); } catch (e) { html(res, req.method, 400, renderCandidateDetailPage({ candidate: getCandidateDetail(db, id), error: e.message, toolOptions: candidateToolOptions(db) })); return; }
        const action = reviewMatch[2]; const note = String(body.get('note') || '').slice(0, 500);
        try {
          if (action === 'approve') approveCandidate(db, id, { confirmDuplicate: body.get('confirm_duplicate') === '1', note });
          else if (action === 'reject') rejectCandidate(db, id, { note });
          else if (action === 'merge') mergeCandidateIntoExistingTool(db, id, String(body.get('target_tool_id') || ''), { confirmMerge: body.get('confirm_merge') === '1', note });
          else {
            if (!growthService || !growthService.recheck) throw Object.assign(new Error('重新核验服务未配置。'), { code: 'NOT_CONFIGURED' });
            await growthService.recheck(id);
          }
          res.writeHead(303, { Location: candidatePath(id), 'Cache-Control': 'no-store' }); res.end(); return;
        } catch (error) {
          const status = statusForError(error); console.error(`[mvp2] review ${action} failed: ${error.name} ${error.code}: ${error.message}`);
          const c = getCandidateDetail(db, id);
          if (!c) { html(res, req.method, 404, renderNotFound(p)); return; }
          html(res, req.method, status, renderCandidateDetailPage({ candidate: c, error: error.message || '审核失败', toolOptions: candidateToolOptions(db) })); return;
        }
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.setHeader('Allow', 'GET, HEAD' + (p === '/match' || p === '/collect' || p === '/collect/discover' || isReviewAction(p) ? ', POST' : ''));
        send(res, req.method, 405, 'text/plain; charset=utf-8', 'Method Not Allowed');
        return;
      }
      if (req.method === 'GET' && p === '/match') {
        html(res, req.method, 200, renderMatchPage({ meta: matchService && matchService.meta }));
        return;
      }
      if (req.method === 'GET' && p === '/collect') {
        html(res, req.method, 200, renderCollectPage({ meta: collectMeta(growthService), url: safeParam(url, 'url', 500), q: safeParam(url, 'q'), attempts: recentAttempts(db) })); return;
      }
      if (req.method === 'GET' && p === '/review') {
        const requested = safeParam(url, 'status', 40) || 'pending_review';
        const status = ['pending_review', 'approved', 'merged', 'rejected', 'all'].includes(requested) ? requested : 'pending_review';
        html(res, req.method, 200, renderCandidateListPage({ candidates: listCandidates(db, { status: status === 'all' ? null : status }), counts: candidateStatusCounts(db), status, meta: collectMeta(growthService) })); return;
      }
      let candidateGet = p.match(/^\/candidates\/([^/]+)\/?$/);
      if (req.method === 'GET' && candidateGet) {
        let id; try { id = decodeURIComponent(candidateGet[1]); } catch { html(res, req.method, 400, 'Bad candidate id'); return; }
        const c = getCandidateDetail(db, id); if (!c) { html(res, req.method, 404, renderNotFound(p)); return; }
        html(res, req.method, 200, renderCandidateDetailPage({ candidate: c, toolOptions: candidateToolOptions(db) })); return;
      }
      if (p === '/') { redirect(res, '/tools'); return; }
      if (p === '/favicon.ico') { res.writeHead(204); res.end(); return; }
      if (p === '/health') {
        const payload = JSON.stringify({ status: 'ok', name: 'MAIsland MVP-0', counts: stats(db), evidence: countEvidence(db) });
        send(res, req.method, 200, 'application/json; charset=utf-8', payload); return;
      }
      if (p === '/static/style.css') {
        send(res, req.method, 200, 'text/css; charset=utf-8', STYLE); return;
      }
      const st = stats(db);
      if (p === '/tools') {
        const filters = { q: safeParam(url, 'q'), category: safeParam(url, 'category', 120), tag: safeParam(url, 'tag', 120) };
        const tools = repo.listTools(db, filters);
        const options = repo.getFilterOptions(db);
        html(res, req.method, 200, renderToolsPage({ tools, total: st.tools, filters, categories: options.categories, tags: options.tags, stats: st })); return;
      }
      let match = p.match(/^\/tools\/([^/]+)\/?$/);
      if (match) {
        let id; try { id = decodeURIComponent(match[1]); } catch { html(res, req.method, 400, '<h1>400 Bad Request</h1>'); return; }
        const tool = repo.getToolById(db, id);
        if (!tool) { html(res, req.method, 404, renderNotFound(p)); return; }
        html(res, req.method, 200, renderToolDetail({ tool, opportunities: repo.getOpportunitiesForTool(db, id) })); return;
      }
      if (p === '/opportunities') {
        const q = safeParam(url, 'q');
        const opportunities = repo.listOpportunities(db, { q });
        html(res, req.method, 200, renderOpportunitiesPage({ opportunities, q, stats: st })); return;
      }
      match = p.match(/^\/opportunities\/([^/]+)\/?$/);
      if (match) {
        let id; try { id = decodeURIComponent(match[1]); } catch { html(res, req.method, 400, '<h1>400 Bad Request</h1>'); return; }
        const opportunity = repo.getOpportunityById(db, id);
        if (!opportunity) { html(res, req.method, 404, renderNotFound(p)); return; }
        html(res, req.method, 200, renderOpportunityDetail({ opportunity })); return;
      }
      if (p === '/import') { html(res, req.method, 200, renderImportPage({ stats: st })); return; }
      html(res, req.method, 404, renderNotFound(p));
    } catch (error) {
      console.error('[mvp0] request failed', error);
      if (!res.headersSent) send(res, req.method, 500, 'text/plain; charset=utf-8', 'Internal Server Error');
      else res.end();
    }
  };
}
