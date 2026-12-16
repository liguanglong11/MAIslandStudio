// Server-rendered MVP-2 intake/review views. The original visual language and
// all labels are reused; this adds no frontend framework.
import { layout, escapeHtml as e } from '../../mvp0/src/views.mjs';

const statusLabel = { pending_review: '待审核', approved: '已入库', rejected: '已拒绝', merged: '已合并' };
const kindLabel = { official_website: '官方网站', github_repo: 'GitHub 仓库' };
const evLabel = { verified: 'verified · 原文匹配', unverified: 'unverified · 待核验', failed: 'failed · 核验失败' };
function lines(items) { return items && items.length ? items.map((x) => `<li>${e(x)}</li>`).join('') : '<li>未知（来源未明确说明）</li>'; }
function chips(items) { return items && items.length ? `<ul class="tag-list">${items.map((x) => `<li><span class="tag">${e(x)}</span></li>`).join('')}</ul>` : '<span class="note">未知 / 来源未说明</span>'; }
function llmBanner(meta) {
  if (!meta) return '';
  if (meta.mode === 'mock') return '<div class="callout" role="note"><strong>Mock 模式：</strong>采集仍会访问真实来源；但这里的“AI 整理”由确定性 Mock 输出，<strong>不是真实 LLM 结果</strong>。</div>';
  if (meta.mode === 'real') return `<p class="note">采集 AI 整理：<strong>${e(meta.provider)}</strong> / <code>${e(meta.model)}</code>（复用 MVP-1 的同一配置/适配器；真实模式）。</p>`;
  return '';
}
function attemptTable(attempts) {
  if (!attempts || !attempts.length) return '<p class="note">还没有采集尝试。当前未采集任何新候选。</p>';
  return `<table class="review-table"><thead><tr><th>时间</th><th>操作</th><th>输入</th><th>结果</th><th>说明</th></tr></thead><tbody>${attempts.map((a) => `<tr><td>${e(a.created_at)}</td><td>${e(a.operation)}</td><td class="evidence-id">${e(String(a.input).slice(0, 220))}</td><td><span class="status ${a.status === 'success' ? 'ok' : 'warn'}">${e(a.status)}</span></td><td>${e(a.message || '')}${a.candidate_id ? ` · <a href="/candidates/${encodeURIComponent(a.candidate_id)}">${e(a.candidate_id)}</a>` : ''}</td></tr>`).join('')}</tbody></table>`;
}
function searchResults(results, q) {
  if (!results) return '';
  if (!results.length) return `<div class="empty"><h2>没有找到 GitHub 仓库</h2><p>关键词：${e(q)}。请换一个更具体的工具关键词。</p></div>`;
  return `<section style="margin-top:24px"><h2>GitHub 关键词发现（${results.length} 条）</h2><p class="note">这些是 GitHub 公共搜索结果，尚未抓取/审核，不是正式工具库条目。</p><div class="card-grid">${results.map((r) => `<article class="tool-card"><div class="card-kicker"><span class="pill">GitHub 搜索结果</span><span>${e(r.language || '未注明语言')}</span></div><h2>${e(r.full_name)}</h2><p>${e(r.description || '暂无描述')}</p><p class="note">Stars ${e(r.stars)} · License ${e(r.license || '未注明')} · 更新 ${e(r.updated_at || '未知')}</p><form method="post" action="/collect"><input type="hidden" name="url" value="${e(r.html_url)}"><button type="submit">采集这个仓库</button></form></article>`).join('')}</div></section>`;
}
export function renderCollectPage({ meta = null, url = '', q = '', results = null, error = '', attempts = [] } = {}) {
  const body = `<div class="container">
    <section class="hero">
      <p class="eyebrow">MVP-2 · TOOL LIBRARY GROWTH</p>
      <h1>让工具库，持续、可靠地增长。</h1>
      <p class="lead">输入官网或 GitHub 仓库 URL：服务端真实抓取公开来源并保存快照，AI 只基于抓取内容整理候选字段与原文证据。候选先进入待审核，不会自动进入工具库，也不会被 /match 推荐。</p>
      ${llmBanner(meta)}
      ${error ? `<div class="callout error-banner" role="alert"><strong>采集失败：</strong>${e(error)}</div>` : ''}
      <div class="detail-layout" style="margin-top:22px">
        <div class="panel">
          <h2>官网 / GitHub URL 采集</h2>
          <form method="post" action="/collect" class="match-form" id="collect-form">
            <div class="field"><label for="url">官网或 GitHub 仓库 URL</label><input id="url" name="url" type="url" required value="${e(url)}" placeholder="https://example.com 或 https://github.com/owner/repo"></div>
            <div><button type="submit" id="collect-submit">抓取来源并生成候选</button> <span id="collect-loading" class="match-status" role="status" hidden>正在真实抓取来源并等待 AI 整理，请稍候…</span></div>
          </form>
          <p class="note">支持两类来源：官方网站 HTML 和 GitHub 公开仓库（API 元数据 + 默认 README）。来源不可访问会显示明确错误，不创建候选。</p>
        </div>
        <div class="panel">
          <h2>GitHub 关键词发现</h2>
          <form method="post" action="/collect/discover" class="match-form">
            <div class="field"><label for="q">工具关键词</label><input id="q" name="q" type="search" required value="${e(q)}" placeholder="例如：markdown notes / diagram editor"></div>
            <div><button type="submit">发现候选工具</button></div>
          </form>
          <p class="note">使用 GitHub 公共 Search API，最多返回 5 个候选；结果只是线索，须点击“采集”再进入 AI 整理与人工审核。</p>
        </div>
      </div>
      <script>
        (() => { const f = document.getElementById('collect-form'); if (!f) return; f.addEventListener('submit', () => { const b = document.getElementById('collect-submit'); const s = document.getElementById('collect-loading'); b.disabled = true; b.textContent = '正在抓取并整理…'; s.hidden = false; }); })();
      </script>
      ${searchResults(results, q)}
      <section style="margin-top:32px"><h2>最近采集尝试</h2>${attemptTable(attempts)}</section>
    </section>
  </div>`;
  return layout('工具采集', body, 'collect');
}
function evidenceSnippet(ev) {
  return `<div class="evidence-block"><div class="evidence-id"><code>${e(ev.evidence_id)}</code> · <span class="status ${ev.verification_status === 'verified' ? 'ok' : ev.verification_status === 'failed' ? 'warn' : 'muted'}">${e(evLabel[ev.verification_status] || ev.verification_status)}</span></div><p><strong>AI 归纳的 claim：</strong>${e(ev.claim)}</p><blockquote>${e(ev.quote)}</blockquote><p class="note">原文来源：<a href="${e(ev.source_url)}" target="_blank" rel="noopener noreferrer">${e(ev.source_title)}</a> · 核验时间 ${e(ev.verified_at || '—')}${ev.verification_note ? ` · ${e(ev.verification_note)}` : ''}</p></div>`;
}
export function renderCandidateListPage({ candidates, counts, status, meta }) {
  const tabs = `<p class="filter-summary"><a href="/review?status=pending_review">待审核 (${counts.pending_review})</a> · <a href="/review?status=approved">已入库 (${counts.approved})</a> · <a href="/review?status=merged">已合并 (${counts.merged || 0})</a> · <a href="/review?status=rejected">已拒绝 (${counts.rejected})</a> · <a href="/review?status=all">全部 (${counts.pending_review + counts.approved + counts.rejected + (counts.merged || 0)})</a></p>`;
  const list = candidates.length ? `<div class="card-grid">${candidates.map((c) => {
    const name = c.proposed?.name || c.source_title || c.candidate_id; const dupe = c.duplicate_of_tool_id || c.duplicate_of_candidate_id;
    return `<article class="tool-card"><div class="card-kicker"><span class="pill">${e(statusLabel[c.status] || c.status)}</span><span>${e(kindLabel[c.source_kind] || c.source_kind)}</span></div><h2><a href="/candidates/${encodeURIComponent(c.candidate_id)}">${e(name)}</a></h2><p>${e(c.proposed?.summary || '未整理出摘要')}</p><p class="note">证据 ${c.verified_evidence_count}/${c.evidence_count} verified${dupe ? ' · <span class="status warn">疑似重复</span>' : ''} · 创建 ${e(c.created_at)}</p><a class="text-link" href="/candidates/${encodeURIComponent(c.candidate_id)}">查看详情与审核 →</a></article>`;
  }).join('')}</div>` : `<div class="empty"><h2>这个队列是空的</h2><p>先到 <a href="/collect">工具采集</a> 提交官网或 GitHub 仓库 URL。</p></div>`;
  const body = `<div class="container"><section class="hero"><p class="eyebrow">MVP-2 · REVIEW QUEUE</p><h1>候选工具审核队列</h1><p class="lead">待审核候选不会参与 <code>/match</code>；已入库或已合并的记录仅作为审核历史保留。请对照来源原文、AI 整理结果和证据，逐条批准、合并到已有工具或拒绝。</p>${llmBanner(meta)}${tabs}${list}</section></div>`;
  return layout('审核队列', body, 'review');
}
export function renderCandidateDetailPage({ candidate, error = '', flash = '', toolOptions = [] }) {
  if (!candidate) return layout('未找到候选', '<div class="container"><div class="empty"><h1>未找到候选工具</h1></div></div>', 'review');
  const p = candidate.proposed || {}; const s = candidate.snapshot || {}; const st = candidate.status;
  const duplicate = candidate.duplicate_of_tool_id || candidate.duplicate_of_candidate_id;
  const evidence = candidate.evidence || [];
  const mergeTargets = (toolOptions || []).filter((t) => t && t.id);
  const sameName = mergeTargets.find((t) => String(t.name || '').trim().toLowerCase() === String(p.name || '').trim().toLowerCase());
  const defaultTarget = candidate.duplicate_of_tool_id || (sameName ? sameName.id : '');
  const defaultTool = mergeTargets.find((t) => t.id === defaultTarget) || null;
  const mergeOfficialUrl = candidate.source_kind === 'official_website' ? (p.official_url || candidate.source_url || '') : '';
  const mergeAfterOfficial = candidate.source_kind === 'official_website' && mergeOfficialUrl ? mergeOfficialUrl : (defaultTool?.official_url || '—');
  const mergeAfterRepo = defaultTool?.repo_url || '—';
  const mergeOptions = mergeTargets.map((t) => `<option value="${e(t.id)}" data-name="${e(t.name || t.id)}" data-official="${e(t.official_url || '')}" data-repo="${e(t.repo_url || '')}"${t.id === defaultTarget ? ' selected' : ''}>${e(t.name || t.id)} — ${e(t.id)}</option>`).join('');
  const mergePreviewJson = JSON.stringify({ kind: candidate.source_kind, official: mergeOfficialUrl }).replace(/</g, '\\u003c');
  const actions = st === 'pending_review' ? `
    <div class="panel" style="margin-top:20px"><h2>人工审核操作</h2>
      ${duplicate ? `<div class="callout"><strong>疑似重复，需要人工确认：</strong>${e(candidate.duplicate_reason || '')}。请对照两侧记录；批准前必须明确勾选“不是重复”。</div>` : ''}
      ${candidate.verified_evidence_count < 1 ? '<div class="callout error-banner"><strong>没有 verified 证据：</strong>不能批准入库或合并。</div>' : ''}
      <form method="post" action="/candidates/${encodeURIComponent(candidate.candidate_id)}/approve" class="match-form">
        <label class="note"><input type="text" name="note" maxlength="500" placeholder="审核备注（可选）" style="min-width:300px"> </label>
        ${duplicate ? '<label><input type="checkbox" name="confirm_duplicate" value="1"> 我已人工核对：这条不是重复，仍然批准入库</label>' : ''}
        <div><button type="submit">批准并入库</button></div>
      </form>
      <form method="post" action="/candidates/${encodeURIComponent(candidate.candidate_id)}/reject" class="match-form">
        <label class="note"><input type="text" name="note" maxlength="500" placeholder="拒绝理由（可选）" style="min-width:300px"></label>
        <div><button type="submit" style="background:#6b3d2d">拒绝</button></div>
      </form>
      <form method="post" action="/candidates/${encodeURIComponent(candidate.candidate_id)}/recheck" class="match-form"><div><button type="submit">重新访问来源并核验引文</button></div></form>
    </div>` : '';
  const mergeSection = st === 'pending_review' ? `
    <div class="panel" style="margin-top:20px"><h2>合并到已有工具</h2>
      <p class="note">将当前候选中 <strong>verified</strong> evidence 关联到已有正式工具；不会创建第二条工具记录，也不会修改目标工具的名称、摘要、分类、标签等字段。官方网站来源的候选会把目标工具官网更新为候选的已核验官网。</p>
      <form method="post" action="/candidates/${encodeURIComponent(candidate.candidate_id)}/merge" class="match-form" id="merge-form">
        <div class="field"><label for="merge-target">目标已有正式工具（名称 — ID）</label>
          <select id="merge-target" name="target_tool_id" required><option value="">请选择已有正式工具…</option>${mergeOptions}</select>
        </div>
        <div class="callout" id="merge-preview">
          <p>目标工具：<strong id="merge-target-name">${e(defaultTool?.name || '请选择目标工具')}</strong>（ID：<code id="merge-target-id">${e(defaultTool?.id || '—')}</code>）</p>
          <p>候选来源：<a href="${e(candidate.source_url)}" target="_blank" rel="noopener noreferrer">${e(candidate.source_url)}</a></p>
          <p>即将合并的 verified evidence：<strong>${candidate.verified_evidence_count}</strong> 条（只转移 verified；failed/unverified 不转移）</p>
          <p>合并后官网：<span id="merge-after-official">${e(mergeAfterOfficial)}</span></p>
          <p>合并后 GitHub：<span id="merge-after-repo">${e(mergeAfterRepo)}</span></p>
        </div>
        <label class="note"><input type="text" name="note" maxlength="500" placeholder="合并备注（可选）" style="min-width:300px"></label>
        <label><input type="checkbox" name="confirm_merge" value="1" required> 我已人工确认：把此候选的全部 verified evidence 合并到所选既有工具，不创建第二条工具记录</label>
        <div><button type="submit">合并到已有工具</button></div>
      </form>
      <script type="application/json" id="merge-preview-data">${mergePreviewJson}</script>
      <script>
        (() => {
          const sel = document.getElementById('merge-target'); if (!sel) return;
          let meta = {}; try { meta = JSON.parse(document.getElementById('merge-preview-data').textContent); } catch {}
          const set = (id, value) => { const n = document.getElementById(id); if (n) n.textContent = value; };
          const update = () => {
            const o = sel.options[sel.selectedIndex]; const id = o && o.value;
            set('merge-target-name', id ? (o.dataset.name || id) : '请选择目标工具'); set('merge-target-id', id || '—');
            set('merge-after-official', meta.kind === 'official_website' && meta.official ? meta.official : ((o && o.dataset.official) || '—'));
            set('merge-after-repo', (o && o.dataset.repo) || '—');
          };
          sel.addEventListener('change', update); update();
        })();
      </script>
    </div>` : '';
  const sourceBlock = s.kind === 'github_repo'
    ? `<dl class="facts"><div><dt>GitHub 仓库</dt><dd><a href="${e(s.repo?.html_url || candidate.source_url)}" target="_blank" rel="noopener noreferrer">${e(s.repo?.full_name || candidate.source_title || candidate.source_url)}</a></dd></div><div><dt>描述（原始）</dt><dd>${e(s.repo?.description || '无')}</dd></div><div><dt>Topics / Language / License</dt><dd>${e((s.repo?.topics || []).join(', ') || '无')} / ${e(s.repo?.language || '未知')} / ${e(s.repo?.license || '未知')}</dd></div><div><dt>Stars / 最后 push</dt><dd>${e(s.repo?.stars ?? '未知')} / ${e(s.repo?.pushed_at || '未知')}</dd></div><div><dt>README</dt><dd class="evidence-id">${e(s.readmeName || '未取得 README')}（${e(s.readmeLength || 0)} chars）</dd><dd><details><summary>查看 README 原文摘录（前 6000 字符）</summary><pre style="max-height:360px;overflow:auto">${e((s.readmeText || '').slice(0, 6000))}</pre></details></dd></div></dl>`
    : `<dl class="facts"><div><dt>页面标题</dt><dd>${e(s.title || '无')}</dd></div><div><dt>Meta description</dt><dd>${e(s.description || '无')}</dd></div><div><dt>标题结构</dt><dd>${e((s.headings || []).slice(0, 8).join(' / ') || '无')}</dd></div>${(s.githubLinks || []).length ? `<div><dt>来源页面的 GitHub 链接</dt><dd>${s.githubLinks.slice(0, 5).map((u) => `<a href="${e(u)}" target="_blank" rel="noopener noreferrer">${e(u)}</a>`).join('<br>')}</dd></div>` : ''}<div><dt>正文原文（前 6000 字符）</dt><dd><details><summary>查看已抓取原文</summary><pre style="max-height:360px;overflow:auto">${e((s.text || '').slice(0, 6000))}</pre></details></dd></div></dl>`;
  const body = `<div class="container">
    <p class="breadcrumb"><a href="/review">审核队列</a> / <span>${e(p.name || candidate.source_title || candidate.candidate_id)}</span></p>
    <header class="detail-head"><div class="card-kicker"><span class="pill">${e(statusLabel[st] || st)}</span><span>${e(kindLabel[candidate.source_kind] || candidate.source_kind)}</span></div><h1>${e(p.name || '未命名候选')}</h1><p class="lead">${e(p.summary || '')}</p></header>
    ${flash ? `<div class="callout">${e(flash)}</div>` : ''}${error ? `<div class="callout error-banner" role="alert"><strong>审核操作未完成：</strong>${e(error)}</div>` : ''}
    ${duplicate ? `<div class="callout"><strong>疑似重复：</strong>${e(candidate.duplicate_reason || '')}${candidate.duplicate_of_tool_id ? ` · <a href="/tools/${encodeURIComponent(candidate.duplicate_of_tool_id)}">查看现有工具</a>` : ''}</div>` : ''}
    ${st === 'approved' ? `<div class="callout">已批准并入库。${candidate.approved_tool_id ? `<a href="/tools/${encodeURIComponent(candidate.approved_tool_id)}">查看正式工具 ${e(candidate.approved_tool_id)}</a>` : ''}</div>` : ''}
    ${st === 'rejected' ? `<div class="callout">已拒绝，未进入工具库。${e(candidate.review_note || '')}</div>` : ''}
    ${st === 'merged' ? `<div class="callout"><strong>已合并到已有工具：</strong>${candidate.merged_into_tool_id ? `<a href="/tools/${encodeURIComponent(candidate.merged_into_tool_id)}">${e(candidate.merged_tool?.name || candidate.merged_into_tool_id)}</a> · ID <code>${e(candidate.merged_into_tool_id)}</code>` : '未知目标'} · 合并时间 ${e(candidate.merged_at || '—')}${candidate.review_note ? ` · ${e(candidate.review_note)}` : ''}</div>` : ''}
    <div class="detail-layout">
      <div>
        <section class="panel"><h2>AI 整理结果（待人工确认）</h2><p class="note">AI 只基于右侧抓取来源整理。整理字段不是原文，人工审核前不作为正式数据。</p><dl class="facts">
          <div><dt>名称</dt><dd>${e(p.name || '未知')}</dd></div><div><dt>摘要（AI 整理）</dt><dd>${e(p.summary || '未知')}</dd></div><div><dt>工具类型 / 分类</dt><dd>${e(p.tool_type || '未知')} / ${e(p.category || '未知')}</dd></div>
          <div><dt>核心功能（AI 提炼）</dt><dd><ul class="list-reset">${lines(p.core_features)}</ul></dd></div><div><dt>适用场景（AI 提炼）</dt><dd><ul class="list-reset">${lines(p.use_cases)}</ul></dd></div><div><dt>标签</dt><dd>${chips(p.tags)}</dd></div><div><dt>平台</dt><dd>${chips(p.platforms)}</dd></div><div><dt>License / 价格</dt><dd>${e(p.license || '未知')} / ${e(p.pricing_note || '未知')}</dd></div><div><dt>官网 / GitHub</dt><dd>${p.official_url ? `<a href="${e(p.official_url)}" target="_blank" rel="noopener noreferrer">${e(p.official_url)}</a>` : '未知'}${p.repo_url ? ` · <a href="${e(p.repo_url)}" target="_blank" rel="noopener noreferrer">${e(p.repo_url)}</a>` : ''}</dd></div>
        </dl></section>
        <section class="panel"><h2>候选证据（AI 必须逐字引用来源原文）</h2><p class="note">当前 verified ${candidate.verified_evidence_count}/${candidate.evidence_count}。只有 verified 证据可在批准或合并后成为正式 evidence。</p>${evidence.length ? evidence.map(evidenceSnippet).join('') : '<div class="callout error-banner">没有提取到证据；不能批准入库。</div>'}</section>
      </div>
      <aside class="panel"><h2>原始来源（抓取快照）</h2><p class="note"><a href="${e(candidate.source_url)}" target="_blank" rel="noopener noreferrer">${e(candidate.source_url)}</a><br>抓取时间 ${e(candidate.fetched_at)} · HTTP ${e(candidate.source_http_status)} · <code>${e(candidate.source_content_sha256 || '')}</code></p>${sourceBlock}
        <h3>来源检查</h3><p class="note">${candidate.last_check_at ? `${e(candidate.last_check_at)} · ${e(candidate.last_check_status || '')}<br>${e(candidate.last_check_message || '')}` : '尚未重新核验（首次抓取时可访问）'}</p><h3>审核记录</h3><p class="note">创建 ${e(candidate.created_at)}${candidate.reviewed_at ? ` · 审核 ${e(candidate.reviewed_at)} · ${e(candidate.review_note || '')}` : ''}</p><p class="note">${candidate.events.map((ev) => `${e(ev.created_at)} ${e(ev.event)}${ev.detail ? ': ' + e(ev.detail) : ''}`).join('<br>')}</p>
      </aside>
    </div>
    ${actions}
    ${mergeSection}
  </div>`;
  return layout(p.name || '候选详情', body, 'review');
}
