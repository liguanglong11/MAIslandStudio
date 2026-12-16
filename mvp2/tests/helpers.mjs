import { openDatabase } from '../../mvp0/src/db.mjs';
import { seedIfEmpty } from '../../mvp0/src/seed.mjs';

export const WEBSITE_HTML = `<!doctype html><html><head><title>Acme Notes — Connected notes</title><meta name="description" content="Acme Notes is a free, open-source note-taking app for connected thinking."></head><body><h1>Acme Notes</h1><p>Acme Notes is a free, open-source note-taking app that connects your notes with wikilinks.</p><p>Organize research and daily journals. Available for Windows, macOS and Linux.</p><p>License: MIT. Version 2.1 <a href="https://github.com/acme/acme-notes">GitHub repository</a>.</p></body></html>`;
export const WIDGET_README = '# Widgets\n\nWidgets is an open-source TypeScript library for building text dashboards from JSON data.\n\n## Features\n- Build terminal dashboards from JSON configuration\n- Theme support\n- Works on Windows, macOS, and Linux\n';
export const WIDGET_REPO = {
  full_name: 'acme/widgets', html_url: 'https://github.com/acme/widgets', homepage: 'https://widgets.example', description: 'Widgets is an open-source TypeScript library for building text dashboards from JSON data.', topics: ['cli', 'dashboard'], language: 'TypeScript', license: { spdx_id: 'MIT', name: 'MIT License' }, stargazers_count: 1234, forks_count: 42, archived: false, created_at: '2024-01-01T00:00:00Z', updated_at: '2026-11-01T00:00:00Z', pushed_at: '2026-11-01T00:00:00Z', default_branch: 'main',
};
export const acmeExtraction = () => ({
  name: 'Acme Notes', summary: 'Acme Notes 是免费开源的笔记应用，可用 wikilink 连接笔记并整理研究资料。', tool_type: '笔记应用', category: '知识管理', tags: ['笔记', '知识管理', '开源'], core_features: ['使用 wikilink 连接笔记', '整理研究与日常记录'], use_cases: ['整理个人知识笔记', '记录每日研究笔记'], platforms: ['Windows', 'macOS', 'Linux'], license: 'MIT', pricing_note: '免费（来源说明 free、open-source）', repo_url: 'https://github.com/acme/acme-notes', evidence: [
    { claim: 'Acme Notes 是免费开源笔记应用，并可用 wikilink 连接笔记', quote: 'Acme Notes is a free, open-source note-taking app that connects your notes with wikilinks.' },
    { claim: 'Acme Notes 可在 Windows、macOS、Linux 使用', quote: 'Available for Windows, macOS and Linux.' },
  ],
});
export const widgetsExtraction = () => ({
  name: 'Widgets', summary: 'Widgets 是开源的 TypeScript 库，用于从 JSON 数据构建文本仪表盘。', tool_type: '命令行库', category: '开发工具', tags: ['TypeScript', 'CLI', '仪表盘'], core_features: ['从 JSON 配置构建终端仪表盘', '主题支持'], use_cases: ['在终端展示 JSON 仪表盘'], platforms: ['Windows', 'macOS', 'Linux'], license: 'MIT', pricing_note: null, repo_url: 'https://github.com/acme/widgets', evidence: [
    { claim: 'Widgets 是开源的 TypeScript 库，用于构建终端文本仪表盘', quote: 'Widgets is an open-source TypeScript library for building text dashboards from JSON data.' },
    { claim: 'Widgets 支持主题', quote: 'Theme support' },
  ],
});
export function jsonResponse(obj, status = 200) { return new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json' } }); }
export function htmlResponse(text, status = 200, contentType = 'text/html; charset=utf-8') { return new Response(text, { status, headers: { 'content-type': contentType } }); }
/** Deterministic fetch fixture for website + GitHub repo API + readme + search. */
export function fakeSourceFetch({ website = WEBSITE_HTML, repo = WIDGET_REPO, readme = WIDGET_README, repoStatus = 200, websiteStatus = 200 } = {}) {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push(String(url));
    if (String(url).startsWith('https://api.github.com/search/repositories?')) return jsonResponse({ total_count: 1, items: [repo] });
    if (String(url) === 'https://api.github.com/repos/acme/widgets/readme') return jsonResponse({ name: 'README.md', encoding: 'base64', content: Buffer.from(readme).toString('base64') });
    if (String(url) === 'https://api.github.com/repos/acme/widgets') return repoStatus === 200 ? jsonResponse(repo) : jsonResponse({ message: 'error' }, repoStatus);
    if (String(url).includes('acme.example')) return websiteStatus === 200 ? htmlResponse(website) : htmlResponse('error', websiteStatus);
    if (String(url).includes('slow.example')) throw Object.assign(new Error('slow'), { name: 'AbortError' });
    return new Response('not found', { status: 404, headers: { 'content-type': 'text/html' } });
  };
  fetchImpl.calls = calls; return fetchImpl;
}
export function fakeExtractionProvider(value) { const content = typeof value === 'string' ? value : JSON.stringify(value); return { mode: 'test', provider: 'fake', model: 'fake-extractor', async complete() { return { content, model: 'fake-extractor', usage: null }; } }; }
export function freshDb() { const db = openDatabase(':memory:'); seedIfEmpty(db); return db; }
