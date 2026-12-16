// Public-source acquisition: HTML website page or GitHub repository metadata
// plus README. No crawler framework; no browser automation.
import crypto from 'node:crypto';
import { extractPageInfo, decodeHtmlEntities } from './html.mjs';

export class SourceError extends Error {
  constructor(code, message, httpStatus = null) { super(message); this.name = 'SourceError'; this.code = code; this.httpStatus = httpStatus; }
}
const UA = 'MAIsland-MVP2/1.0 (+local tool discovery; contact: local-operator)';
const TIMEOUT_MS = 20000;
const MAX_BYTES = 2000000;
const TEXT_LIMIT = 60000;
async function readLimited(response, maxBytes) {
  if (!response.body || !response.body.getReader) {
    const text = await response.text(); if (text.length > maxBytes) throw new SourceError('TOO_LARGE', '来源内容过大'); return text;
  }
  const reader = response.body.getReader(); const chunks = []; let total = 0;
  while (true) {
    const { value, done } = await reader.read(); if (done) break;
    total += value.byteLength;
    if (total > maxBytes) { try { await reader.cancel(); } catch {} throw new SourceError('TOO_LARGE', '来源内容过大（超过 2 MB）'); }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString('utf8');
}
async function safeFetch(fetchImpl, url, options = {}) {
  try { return await fetchImpl(url, { ...options, signal: AbortSignal.timeout(TIMEOUT_MS) }); }
  catch (error) { if (error && (error.name === 'AbortError' || error.name === 'TimeoutError')) throw new SourceError('TIMEOUT', '来源请求超时（20s）'); throw new SourceError('NETWORK', '无法连接来源站点'); }
}
export function normalizeHttpUrl(value) {
  let s = String(value || '').trim(); if (!s) throw new SourceError('INVALID_URL', '请输入官网或 GitHub 仓库 URL');
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  let u; try { u = new URL(s); } catch { throw new SourceError('INVALID_URL', 'URL 格式无效'); }
  if (!['http:', 'https:'].includes(u.protocol) || !u.hostname) throw new SourceError('INVALID_URL', '仅支持 http(s) URL');
  if (u.username || u.password) throw new SourceError('INVALID_URL', 'URL 不能带用户名/密码');
  return u;
}
export function githubRepoRef(value) {
  let u; try { u = new URL(value); } catch { return null; }
  if (u.hostname.replace(/^www\./, '') !== 'github.com') return null;
  const parts = u.pathname.split('/').filter(Boolean).slice(0, 2);
  if (parts.length < 2) return null;
  const owner = parts[0]; const repo = parts[1].replace(/\.git$/, '');
  if (!/^[A-Za-z0-9_.-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(repo)) return null;
  return { owner, repo, fullName: `${owner}/${repo}`, url: `https://github.com/${owner}/${repo}` };
}
function nowIso() { return new Date().toISOString(); }
/** Fetch and snapshot an official website. */
export async function fetchWebsite(input, { fetchImpl = globalThis.fetch } = {}) {
  const requested = normalizeHttpUrl(input);
  const requestedUrl = requested.href;
  const response = await safeFetch(fetchImpl, requestedUrl, { redirect: 'follow', headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.7' } });
  if (!response.ok) throw new SourceError('HTTP_STATUS', `来源返回 HTTP ${response.status}`, response.status);
  const contentType = String(response.headers?.get?.('content-type') || '');
  if (contentType && !/text\/html|application\/xhtml\+xml|text\/plain/i.test(contentType)) throw new SourceError('UNSUPPORTED_CONTENT', `来源不是可读网页（content-type: ${contentType.split(';')[0]}）`, response.status);
  const html = await readLimited(response, MAX_BYTES);
  const page = extractPageInfo(html, response.url || requestedUrl);
  if (!page.text || page.text.length < 20) throw new SourceError('EMPTY_CONTENT', '来源页面没有可提取的正文', response.status);
  const textTruncated = page.text.length > TEXT_LIMIT;
  const snapshot = { kind: 'official_website', requestedUrl, finalUrl: response.url || requestedUrl, httpStatus: response.status, contentType: contentType.split(';')[0] || 'text/html', fetchedAt: nowIso(), title: page.title, description: page.description, headings: page.headings, text: page.text.slice(0, TEXT_LIMIT), textLength: page.text.length, textTruncated, links: page.links, githubLinks: page.githubLinks };
  const canonicalText = [page.title, page.description, page.headings.join(' '), page.text].join('\n');
  snapshot.contentSha256 = crypto.createHash('sha256').update(canonicalText).digest('hex');
  return { kind: 'official_website', sourceUrl: response.url || requestedUrl, sourceTitle: page.title || requestedUrl, snapshot, verificationText: canonicalText };
}
async function githubJson(fetchImpl, url) {
  const r = await safeFetch(fetchImpl, url, { headers: { 'user-agent': UA, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' } });
  if (!r.ok) {
    if (r.status === 403 || r.status === 429) throw new SourceError('GITHUB_RATE_LIMIT', 'GitHub 公共 API 限流或拒绝访问（可稍后重试）', r.status);
    throw new SourceError('HTTP_STATUS', `GitHub API 返回 HTTP ${r.status}`, r.status);
  }
  try { return await r.json(); } catch { throw new SourceError('INVALID_RESPONSE', 'GitHub API 响应不是合法 JSON', r.status); }
}
/** Fetch public GitHub repository metadata and default README. */
export async function fetchGithubRepo(input, { fetchImpl = globalThis.fetch } = {}) {
  const requested = normalizeHttpUrl(input); const ref = githubRepoRef(requested.href);
  if (!ref) throw new SourceError('INVALID_URL', '仅支持 https://github.com/<owner>/<repo> 仓库 URL');
  const apiBase = `https://api.github.com/repos/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}`;
  const repo = await githubJson(fetchImpl, apiBase);
  if (!repo || !repo.html_url) throw new SourceError('INVALID_RESPONSE', 'GitHub 仓库元数据不完整');
  let readme = null; let readmeName = null; let readmeError = null;
  try {
    const j = await githubJson(fetchImpl, `${apiBase}/readme`);
    if (j && typeof j.content === 'string' && j.encoding === 'base64') { readme = Buffer.from(j.content.replace(/\n/g, ''), 'base64').toString('utf8'); readmeName = j.name || 'README'; }
  } catch (e) { if (e.code !== 'HTTP_STATUS' || e.httpStatus !== 404) readmeError = e.message; }
  if (readme) readme = readme.slice(0, TEXT_LIMIT);
  const license = repo.license && repo.license.spdx_id && repo.license.spdx_id !== 'NOASSERTION' ? repo.license.spdx_id : (repo.license?.name || null);
  const description = repo.description || '';
  const topics = Array.isArray(repo.topics) ? repo.topics : [];
  const githubUrl = repo.html_url;
  let homepage = null; try { const h = new URL(repo.homepage || ''); if (['http:', 'https:'].includes(h.protocol)) homepage = h.href; } catch {}
  const canonicalText = [ref.fullName, description, topics.join(' '), license || '', readme || ''].join('\n');
  const snapshot = { kind: 'github_repo', requestedUrl: requested.href, apiUrl: apiBase, httpStatus: 200, fetchedAt: nowIso(), repo: { full_name: repo.full_name || ref.fullName, html_url: githubUrl, homepage: homepage || repo.homepage || null, description, topics, language: repo.language || null, license, stars: repo.stargazers_count ?? null, forks: repo.forks_count ?? null, archived: repo.archived === true, created_at: repo.created_at || null, updated_at: repo.updated_at || null, pushed_at: repo.pushed_at || null }, readmeName, readmeText: readme || '', readmeLength: readme ? readme.length : 0, readmeError };
  snapshot.contentSha256 = crypto.createHash('sha256').update(canonicalText).digest('hex');
  return { kind: 'github_repo', sourceUrl: githubUrl, sourceTitle: repo.full_name || ref.fullName, snapshot, verificationText: canonicalText, repoMeta: { homepage, license, fullName: repo.full_name || ref.fullName } };
}
/** Public GitHub repository keyword discovery (no persistence, preview only). */
export async function searchGithubRepositories(query, { fetchImpl = globalThis.fetch } = {}) {
  const q = String(query || '').trim(); if (q.length < 2 || q.length > 100) throw new SourceError('INVALID_QUERY', '关键词需为 2–100 个字符');
  const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=5`;
  const data = await githubJson(fetchImpl, url);
  return (data.items || []).map((r) => ({ full_name: r.full_name, html_url: r.html_url, description: r.description || '', language: r.language || null, stars: r.stargazers_count ?? 0, license: r.license?.spdx_id || r.license?.name || null, updated_at: r.updated_at || null, homepage: r.homepage || null }));
}
export function snapshotSearchText(snapshot) {
  if (!snapshot) return '';
  if (snapshot.kind === 'official_website') return [snapshot.title, snapshot.description, ...(snapshot.headings || []), snapshot.text || ''].join('\n');
  if (snapshot.kind === 'github_repo') { const r = snapshot.repo || {}; return [r.full_name, r.description, ...(r.topics || []), r.license || '', snapshot.readmeText || ''].join('\n'); }
  return '';
}
export { nowIso };
