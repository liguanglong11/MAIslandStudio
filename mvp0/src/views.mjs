// Server-rendered, dependency-free HTML views for MVP-0.
import { normalizeNameKey } from './validation.mjs';

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const e = escapeHtml;
const href = (url) => e(url);
const navItem = (path, label, active) => `<a href="${path}"${active === path ? ' aria-current="page"' : ''}>${e(label)}</a>`;
const statusLabel = (s) => s === 'reachable' ? '已访问核验' : s === 'unreachable' ? '无法访问' : '未核验';
const statusClass = (s) => s === 'reachable' ? 'ok' : s === 'unreachable' ? 'warn' : 'muted';
const sourceTypeLabel = (s) => ({ official_website: '官方网站', official_project: '官方项目页', official_docs: '官方文档', public_issue_tracker: '公开 Issue 跟踪器' }[s] || s);

export function layout(title, body, active = 'tools') {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${e(title)} · MAIsland Studio</title>
  <link rel="stylesheet" href="/static/style.css">
</head>
<body>
  <header class="site-header">
    <div class="container header-inner">
      <a class="brand" href="/tools" aria-label="MAIsland 首页">
        <span class="brand-mark" aria-hidden="true">岛</span>
        <span>MAIsland <small>MVP-1 · EVIDENCE MATCHING</small></span>
      </a>
      <nav aria-label="主导航">
        ${navItem('/tools', '工具发现', active === 'tools')}
        ${navItem('/opportunities', '需求机会', active === 'opportunities')}
        ${navItem('/match', 'AI 匹配', active === 'match')}
        ${navItem('/collect', '采集工具', active === 'collect')}
        ${navItem('/review', '审核队列', active === 'review')}
        ${navItem('/import', '数据导入', active === 'import')}
      </nav>
    </div>
  </header>
  <main>${body}</main>
  <footer class="site-footer">
    <div class="container">
      <span>MAIsland · 工具发现、Evidence Matching 与数据增长</span>
      <span>分类、场景、标签为本地策展标注；工具事实与需求来源见各详情页链接。</span>
    </div>
  </footer>
</body>
</html>`;
}

function toolsUrl(filters, patch = {}) {
  const merged = { ...filters, ...patch };
  const p = new URLSearchParams();
  if (merged.q) p.set('q', merged.q);
  if (merged.category) p.set('category', merged.category);
  if (merged.tag) p.set('tag', merged.tag);
  const q = p.toString();
  return `/tools${q ? '?' + q : ''}`;
}
function oppUrl(q = '') { return q ? `/opportunities?${new URLSearchParams({ q })}` : '/opportunities'; }
function tagLink(tag, filters) { return e(toolsUrl(filters, { tag })); }

function toolCard(tool, filters) {
  return `<article class="tool-card">
    <div class="card-kicker"><span class="pill">${e(tool.category)}</span><span>${e(tool.tool_type)}</span></div>
    <h2><a href="/tools/${encodeURIComponent(tool.id)}">${e(tool.name)}</a></h2>
    <p class="summary">${e(tool.summary)}</p>
    <ul class="tag-list" aria-label="标签">${tool.tags.map((tag) => `<li><a class="tag" href="${tagLink(tag, filters)}">#${e(tag)}</a></li>`).join('')}</ul>
    <div class="card-foot"><span>${tool.opportunity_count ?? 0} 个关联需求</span><a class="text-link" href="/tools/${encodeURIComponent(tool.id)}">查看详情 →</a></div>
  </article>`;
}

function opportunityCard(op) {
  const related = (op.related_tools || []).map((t) => `<a href="/tools/${encodeURIComponent(t.id)}">${e(t.name)}</a>`).join('、');
  return `<article class="opp-card">
    <div class="card-kicker"><span class="pill">${e(op.category)}</span><span>需求机会</span></div>
    <h2><a href="/opportunities/${encodeURIComponent(op.id)}">${e(op.name)}</a></h2>
    <p class="pain">${e(op.pain_description)}</p>
    <p class="note"><strong>适用人群：</strong>${e(op.audience)} · <strong>场景：</strong>${e(op.scenario)}</p>
    <ul class="tag-list" aria-label="标签">${op.tags.map((tag) => `<li><span class="tag">#${e(tag)}</span></li>`).join('')}</ul>
    <div class="card-foot"><span>关联工具：${related || '暂无'}</span><a class="text-link" href="/opportunities/${encodeURIComponent(op.id)}">查看需求 →</a></div>
  </article>`;
}

export function renderToolsPage({ tools, total, filters, categories, tags, stats }) {
  const opts = (items, current) => items.map((i) => `<option value="${e(i.name)}"${i.name === current ? ' selected' : ''}>${e(i.name)}（${i.count}）</option>`).join('');
  const hasFilters = Boolean(filters.q || filters.category || filters.tag);
  const summaryBits = [];
  if (filters.q) summaryBits.push(`关键词：<strong>${e(filters.q)}</strong>`);
  if (filters.category) summaryBits.push(`分类：<strong>${e(filters.category)}</strong>`);
  if (filters.tag) summaryBits.push(`标签：<strong>${e(filters.tag)}</strong>`);
  const body = `<div class="container">
  <section class="hero">
    <p class="eyebrow">MVP-0 · DISCOVERY SLICE</p>
    <h1>找到合适的工具，并知道为什么。</h1>
    <p class="lead">这里是 MAIsland 的本地 Tool + Opportunity 发现切片。按名称或关键词搜索，按分类和标签筛选，再打开详情查看官方来源与关联的用户需求。</p>
    <div class="search-panel">
      <form class="search-form" method="get" action="/tools" role="search">
        <div class="field"><label for="q">搜索工具名称和关键词</label><input id="q" name="q" type="search" value="${e(filters.q)}" placeholder="例如：笔记、数据库、视频、Obsidian"></div>
        <div class="field"><label for="category">分类</label><select id="category" name="category"><option value="">全部分类</option>${opts(categories, filters.category)}</select></div>
        <div class="field"><label for="tag">标签</label><select id="tag" name="tag"><option value="">全部标签</option>${opts(tags, filters.tag)}</select></div>
        <button type="submit">搜索工具</button>
      </form>
      <div class="filter-summary">${hasFilters ? `${summaryBits.join(' · ')} · <a href="/tools">清除筛选</a>` : `共 ${stats.tools} 个工具、${stats.opportunities} 个需求机会。每个工具都有可追溯的来源链接。`}</div>
    </div>
  </section>
  <p class="result-line" role="status">显示 <strong>${tools.length}</strong> 个工具${total !== tools.length ? `（当前筛选命中 ${tools.length} / 共 ${total} 个）` : ''}</p>
  ${tools.length ? `<div class="card-grid">${tools.map((t) => toolCard(t, filters)).join('')}</div>` : `<div class="empty"><h2>没有匹配的工具</h2><p>可以换一个关键词，或清除分类/标签筛选。</p><a class="button" href="/tools">查看全部工具</a></div>`}
  <p class="note" style="margin-top:24px">数据来源与筛选范围：${stats.tools} 条本地种子工具记录。搜索匹配工具名称、摘要、类型、分类、标签和适用场景。</p>
</div>`;
  return layout('工具发现', body, 'tools');
}

export function renderToolDetail({ tool, opportunities }) {
  const tags = tool.tags.map((tag) => `<li><a class="tag" href="${tagLink(tag, { q: '', category: '', tag: '' })}">#${e(tag)}</a></li>`).join('');
  const uses = tool.use_cases.map((u) => `<li>${e(u)}</li>`).join('');
  const rel = opportunities.length ? `<div class="opp-stack">${opportunities.map((o) => `<article class="opp-card"><div class="card-kicker"><span class="pill">${e(o.category)}</span><span>关联需求机会</span></div><h2><a href="/opportunities/${encodeURIComponent(o.id)}">${e(o.name)}</a></h2><p class="pain">${e(o.pain_description)}</p><p class="note"><strong>适用人群：</strong>${e(o.audience)} · <strong>场景：</strong>${e(o.scenario)}</p><div class="card-foot"><span>来源：公开 Issue 记录</span><a class="text-link" href="/opportunities/${encodeURIComponent(o.id)}">查看需求 →</a></div></article>`).join('')}</div>` : `<p class="note">这个工具目前没有已关联的公开需求机会。</p>`;
  const body = `<div class="container">
  <p class="breadcrumb"><a href="/tools">工具发现</a> / <span>${e(tool.name)}</span></p>
  <header class="detail-head">
    <div class="card-kicker"><span class="pill">${e(tool.category)}</span><span>${e(tool.tool_type)}</span></div>
    <h1>${e(tool.name)}</h1>
    <p class="lead">${e(tool.summary)}</p>
  </header>
  <div class="detail-layout">
    <div>
      <section class="panel detail-section"><h2>适用场景</h2><ul class="list-reset">${uses}</ul></section>
      <section class="panel detail-section"><h2>标签</h2><ul class="tag-list">${tags}</ul></section>
      <section class="panel detail-section"><h2>关联需求机会</h2>${rel}</section>
      <p class="note">分类、适用场景与标签为本地策展标注；工具事实摘要来自官方页面，原始来源见右侧链接。</p>
    </div>
    <aside class="panel" aria-label="来源与核验">
      <h2>来源与核验</h2>
      <dl class="facts">
        <div><dt>官方网站 / 项目地址</dt><dd><a href="${href(tool.official_url)}" target="_blank" rel="noopener noreferrer">${e(tool.official_url)}</a></dd></div>
        <div><dt>来源类型</dt><dd>${e(sourceTypeLabel(tool.source_type))}<span class="note">（${e(tool.source_type)}）</span></dd></div>
        ${tool.source_title ? `<div><dt>来源标题</dt><dd>${e(tool.source_title)}</dd></div>` : ''}
        <div><dt>来源链接</dt><dd><a href="${href(tool.source_url)}" target="_blank" rel="noopener noreferrer">${e(tool.source_url)}</a></dd></div>
        <div><dt>来源链接状态</dt><dd><span class="status ${statusClass(tool.source_link_status)}">${statusLabel(tool.source_link_status)}</span>${tool.source_checked_at ? `<br><span class="note">检查于 ${e(tool.source_checked_at)}</span>` : ''}</dd></div>
        <div><dt>创建时间 / 更新时间</dt><dd>${e(tool.created_at)}<br>${e(tool.updated_at)}</dd></div>
        <div><dt>工具 ID</dt><dd><code>${e(tool.id)}</code></dd></div>
      </dl>
    </aside>
  </div>
</div>`;
  return layout(tool.name, body, 'tools');
}

export function renderOpportunitiesPage({ opportunities, q, stats }) {
  const body = `<div class="container">
  <section class="hero">
    <p class="eyebrow">MVP-0 · OPPORTUNITY DISCOVERY</p>
    <h1>从真实用户问题，看到工具需求。</h1>
    <p class="lead">这些 Opportunity 来自公开 GitHub Issue 的实际用户问题；每条都可以打开来源并看到关联的 Tool。</p>
    <div class="search-panel">
      <form class="search-form" method="get" action="/opportunities" role="search">
        <div class="field" style="grid-column:1 / -2"><label for="q">搜索需求名称和关键词</label><input id="q" name="q" type="search" value="${e(q)}" placeholder="例如：自托管、变量、卡顿、音频"></div>
        <button type="submit">搜索需求</button>
      </form>
      <div class="filter-summary">${q ? `关键词：<strong>${e(q)}</strong> · <a href="/opportunities">清除筛选</a>` : `共 ${stats.opportunities} 条可追溯的需求机会，关联 ${stats.tools} 个工具。`}</div>
    </div>
  </section>
  <p class="result-line" role="status">显示 <strong>${opportunities.length}</strong> 条需求机会</p>
  ${opportunities.length ? `<div class="card-grid">${opportunities.map(opportunityCard).join('')}</div>` : `<div class="empty"><h2>没有匹配的需求机会</h2><p>换一个关键词，或返回全部需求。</p><a class="button" href="/opportunities">查看全部需求</a></div>`}
</div>`;
  return layout('需求机会', body, 'opportunities');
}

export function renderOpportunityDetail({ opportunity }) {
  const tags = opportunity.tags.map((t) => `<li><span class="tag">#${e(t)}</span></li>`).join('');
  const tools = opportunity.related_tools.length ? `<div class="opp-stack">${opportunity.related_tools.map((t) => `<article class="opp-card"><div class="card-kicker"><span class="pill">${e(t.category)}</span><span>${e(t.tool_type)}</span></div><h2><a href="/tools/${encodeURIComponent(t.id)}">${e(t.name)}</a></h2><p class="pain">${e(t.summary)}</p><a class="text-link" href="/tools/${encodeURIComponent(t.id)}">查看工具详情 →</a></article>`).join('')}</div>` : `<p class="note">这个需求机会目前没有关联工具。</p>`;
  const body = `<div class="container">
  <p class="breadcrumb"><a href="/opportunities">需求机会</a> / <span>${e(opportunity.name)}</span></p>
  <header class="detail-head">
    <div class="card-kicker"><span class="pill">${e(opportunity.category)}</span><span>用户需求机会</span></div>
    <h1>${e(opportunity.name)}</h1>
    <p class="lead">${e(opportunity.pain_description)}</p>
  </header>
  <div class="detail-layout">
    <div>
      <section class="panel detail-section"><h2>用户痛点描述</h2><p>${e(opportunity.pain_description)}</p></section>
      <section class="panel detail-section"><h2>谁需要 / 什么场景</h2><dl class="facts"><div><dt>适用人群</dt><dd>${e(opportunity.audience)}</dd></div><div><dt>需求场景</dt><dd>${e(opportunity.scenario)}</dd></div></dl></section>
      <section class="panel detail-section"><h2>标签</h2><ul class="tag-list">${tags}</ul></section>
      <section class="panel detail-section"><h2>关联工具</h2>${tools}</section>
    </div>
    <aside class="panel" aria-label="需求来源">
      <h2>来源信息</h2>
      <dl class="facts">
        <div><dt>来源类型</dt><dd>${e(sourceTypeLabel(opportunity.source_type))}<span class="note">（${e(opportunity.source_type)}）</span></dd></div>
        <div><dt>来源标题</dt><dd>${e(opportunity.source_title || '未提供')}</dd></div>
        <div><dt>来源链接</dt><dd><a href="${href(opportunity.source_url)}" target="_blank" rel="noopener noreferrer">${e(opportunity.source_url)}</a></dd></div>
        <div><dt>来源状态</dt><dd>${e(opportunity.source_state || '未提供')} · <span class="status ${statusClass(opportunity.source_link_status)}">${statusLabel(opportunity.source_link_status)}</span>${opportunity.source_checked_at ? `<br><span class="note">检查于 ${e(opportunity.source_checked_at)}</span>` : ''}</dd></div>
        <div><dt>记录创建时间 / 更新时间</dt><dd>${e(opportunity.created_at)}<br>${e(opportunity.updated_at)}</dd></div>
        <div><dt>Opportunity ID</dt><dd><code>${e(opportunity.id)}</code></dd></div>
      </dl>
    </aside>
  </div>
</div>`;
  return layout(opportunity.name, body, 'opportunities');
}

export function renderImportPage({ stats }) {
  const sample = { tools: [{ id: 'my-tool', name: '示例工具', summary: '用一句话说明这个工具解决什么问题。', tool_type: '示例类型', use_cases: ['示例场景'], category: '示例分类', tags: ['标签1'], official_url: 'https://example.com/', source_type: 'official_website', source_url: 'https://example.com/', created_at: '2026-12-15T00:35:00+08:00', updated_at: '2026-12-15T00:35:00+08:00' }] };
  const body = `<div class="container">
  <p class="eyebrow">MVP-0 · IMPORT</p>
  <h1>最小数据导入</h1>
  <p class="lead">这是一个本地 CLI 导入路径，不建设完整后台。启动前/后都可以运行；任何错误都不会写入半条数据。</p>
  <div class="panel">
    <h2>怎样导入</h2>
    <p>准备一个 JSON 文件，然后在项目根目录执行：</p>
    <pre>source scripts/env.sh
node mvp0/import.mjs path/to/import.json
node mvp0/import.mjs path/to/import.json --dry-run</pre>
    <p>只添加工具时，<code>tools</code> 数组是必填的；可以附加 <code>opportunities</code> 与 <code>relations</code>。至少包含以下 Tool 字段：</p>
    <p><code>id, name, summary, tool_type, use_cases, category, tags, official_url, source_type, source_url, created_at, updated_at</code>。</p>
    <p>必填数组：<code>use_cases</code>、<code>tags</code>。可选：<code>source_title</code>、<code>source_link_status</code>（缺省 <code>unverified</code>）、<code>source_checked_at</code>。</p>
    <p>每个 Opportunity 至少包含：<code>id, name, pain_description, audience, scenario, category, tags, source_type, source_url, created_at, updated_at</code>。每个 <code>relation</code> 需要 <code>tool_id</code> 和 <code>opportunity_id</code>。</p>
    <h2>导入时检查什么</h2>
    <ul class="list-reset">
      <li>必填字段缺失（<code>REQUIRED</code>）</li>
      <li>字段类型 / 数组内容 / 日期时间格式错误（<code>TYPE</code>、<code>DATE</code>）</li>
      <li>URL 格式错误：必须为 http(s) 且含主机名（<code>URL</code>）</li>
      <li>重复 ID（输入内或数据库已有）</li>
      <li>疑似重复工具：标准化名称或标准化官方 URL 已存在（<code>DUPLICATE_NAME</code> / <code>DUPLICATE_URL</code>）</li>
      <li>来源信息缺失、source_link_status 与 source_checked_at 不一致、关联不存在（<code>REFERENCE</code>）</li>
    </ul>
    <p class="note">导入是原子事务：有任何错误就整体不写入，并输出“path: 错误说明”列表。现有本地库当前有 ${stats.tools} 个工具、${stats.opportunities} 个需求机会、${stats.relations} 条关联。</p>
    <h2>最小输入示例</h2>
    <pre>${e(JSON.stringify(sample, null, 2))}</pre>
    <p class="note">种子数据在 <code>mvp0/data/seed.json</code> 中与代码分离。可用 <code>node mvp0/src/seed.mjs</code> 查看数据库种子状态；正常 <code>pnpm start</code> 在空库时会自动导入种子。</p>
  </div>
</div>`;
  return layout('数据导入', body, 'import');
}

export function renderNotFound(path) {
  const body = `<div class="container"><div class="empty"><p class="eyebrow">404</p><h1>没有找到这个页面</h1><p>路径 <code>${e(path)}</code> 不存在。</p><a class="button" href="/tools">返回工具发现</a></div></div>`;
  return layout('未找到页面', body);
}
