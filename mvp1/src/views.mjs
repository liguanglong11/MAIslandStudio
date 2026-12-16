// UI for /match. It displays ONLY values the server derived from its own
// database after validating the model's referenced evidence IDs.
import { layout, escapeHtml as e } from '../../mvp0/src/views.mjs';

const clarityText = { clear: '需求清楚，可直接匹配', needs_clarification: '需要补充信息', insufficient_info: '资料不足' };
const fitText = { strong: '强匹配', possible: '可能匹配', weak: '弱匹配' };

function chips(items) {
  if (!items || !items.length) return '<span class="note">未指定</span>';
  return `<ul class="tag-list">${items.map((x) => `<li><span class="tag">${e(x)}</span></li>`).join('')}</ul>`;
}
function matchForm(query, meta) {
  return `<div class="search-panel">
    <form class="match-form" method="post" action="/match" id="match-form" aria-busy="false">
      <div class="field"><label for="need">用自然语言描述你的需求</label>
        <textarea id="need" name="need" required minlength="3" maxlength="1500" placeholder="例如：我想找一个能整理笔记、支持跨设备同步，而且最好免费的工具。">${e(query)}</textarea>
      </div>
      <div><button type="submit" id="match-submit">开始证据匹配</button>
        <span id="match-loading" class="match-status" role="status" hidden>正在理解需求并检索已存证据，请稍候…</span>
      </div>
    </form>
  </div>
  <script>
    (() => {
      const form = document.getElementById('match-form');
      if (!form) return;
      form.addEventListener('submit', () => {
        const need = document.getElementById('need');
        if (!need.value.trim()) return;
        const button = document.getElementById('match-submit');
        const loading = document.getElementById('match-loading');
        button.disabled = true; button.textContent = '正在匹配…'; loading.hidden = false; form.setAttribute('aria-busy', 'true');
      });
    })();
  </script>`;
}
function requirementBlock(req) {
  return `<section class="panel requirement-panel">
    <h2>需求理解结果 <span class="pill">${e(clarityText[req.clarity] || req.clarity)}</span></h2>
    <dl class="facts">
      <div><dt>核心任务</dt><dd>${e(req.task || '—')}</dd></div>
      <div><dt>目标结果</dt><dd>${e(req.desired_outcome || '—')}</dd></div>
      <div><dt>使用场景</dt><dd>${e(req.scenario || '—')}</dd></div>
      <div><dt>硬性约束</dt><dd>${chips(req.hard_constraints)}</dd></div>
      <div><dt>软性偏好</dt><dd>${chips(req.soft_preferences)}</dd></div>
      <div><dt>缺失信息</dt><dd>${req.missing_information && req.missing_information.length ? `<ul class="list-reset">${req.missing_information.map((x) => `<li>${e(x)}</li>`).join('')}</ul>` : '<span class="note">未发现明显缺失</span>'}</dd></div>
    </dl>
  </section>`;
}
function evidenceBlock(ev) {
  return `<div class="evidence-block">
    <div class="evidence-id">evidence_id: <code>${e(ev.evidence_id)}</code> · ${e(ev.source_type)} · ${e(ev.verification_status)} · ${e(ev.verified_at || '')}</div>
    <p><strong>支持的事实：</strong>${e(ev.claim)}</p>
    <blockquote>${e(ev.quote)}</blockquote>
    <p class="note">来源：<a href="${e(ev.source_url)}" target="_blank" rel="noopener noreferrer">${e(ev.source_title)}</a></p>
  </div>`;
}
function candidateBlock(c) {
  return `<article class="tool-card candidate-card">
    <div class="card-kicker"><span class="pill">${e(fitText[c.fit_level] || c.fit_level)}</span><span>候选工具</span></div>
    <h2><a href="/tools/${encodeURIComponent(c.tool_id)}">${e(c.name)}</a></h2>
    <p><strong>对应用户需求：</strong>${e(c.matched_requirement)}</p>
    <p class="candidate-why"><strong>推荐理由（仅由引用的证据支持）：</strong>${e(c.reason)}</p>
    <p><strong>不确定性：</strong>${e(c.uncertainty)}</p>
    <h3>证据</h3>
    ${(c.evidence || []).map(evidenceBlock).join('')}
  </article>`;
}
function resultBlock(result) {
  const req = result.requirement;
  const cards = result.candidates.length
    ? `<div class="card-grid">${result.candidates.map(candidateBlock).join('')}</div>`
    : `<div class="empty"><h2>资料不足</h2><p>${e(req.clarity === 'needs_clarification' ? req.clarifying_question || '请补充更具体的任务、场景或约束。' : result.insufficient_reason || '当前工具库的证据不足以支持推荐。')}</p>${req.clarity === 'needs_clarification' ? '<p class="note">请补充信息后再次提交；此结果没有推荐任何工具。</p>' : ''}</div>`;
  return `<div class="match-result">
    ${requirementBlock(req)}
    <p class="result-line" role="status">返回 <strong>${result.candidates.length}</strong> 个候选工具</p>
    ${cards}
    ${result.rejected_count ? `<p class="note">有 ${result.rejected_count} 条模型候选未通过服务端证据/硬约束校验，未展示。</p>` : ''}
    <p class="note">推荐理由、证据原文、来源链接均由服务端根据校验通过的数据库记录生成；模型不能自行提供链接或 quote。</p>
  </div>`;
}
function modeBanner(meta) {
  if (meta && meta.mode === 'mock') return '<div class="callout" role="note"><strong>Mock 模式：</strong>这是确定性的测试夹具，不是真实 LLM 的匹配结果。真实模型调用没有发生。</div>';
  if (meta && meta.mode === 'real') return `<p class="note">模型：<strong>${e(meta.provider)}</strong> / <code>${e(meta.model)}</code>。仅使用本地证据库，不用向量数据库。</p>`;
  return '';
}

export function renderMatchPage({ meta, query = '', error = '', result = null, elapsedMs = null } = {}) {
  const body = `<div class="container">
    <section class="hero">
      <p class="eyebrow">MVP-1 · EVIDENCE-BACKED AI MATCHING</p>
      <h1>用真实证据，找到合适的工具。</h1>
      <p class="lead">输入你的需求。系统会先提取任务、目标与约束，再在全部正式工具中匹配；只有被数据库证据支持的候选才会展示，证据不足时明确显示“资料不足”。</p>
      ${modeBanner(meta)}
      ${error ? `<div class="callout error-banner" role="alert"><strong>无法完成匹配：</strong>${e(error)}</div>` : ''}
      ${matchForm(query, meta)}
      ${result ? resultBlock(result) : '<p class="note">提交后将在这里显示需求理解结果、最多 3 个候选工具、证据原文与来源链接。</p>'}
      ${result && elapsedMs !== null ? `<p class="note">本次请求耗时 ${e(elapsedMs)} ms。</p>` : ''}
    </section>
  </div>`;
  return layout('AI 匹配', body, 'match');
}
