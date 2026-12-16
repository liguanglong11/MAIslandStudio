// Deterministic, explicitly-labelled collection mock for UI/tests. It never
// stands in for real-LLM acceptance, and it only quotes the actual fetched
// source included in the prompt so the normal evidence verifier still applies.
import { createMockProvider } from '../../mvp1/src/provider.mjs';

function norm(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
function firstQuote(source) {
  const description = source.kind === 'github_repo' ? source.repo?.description : (source.description || source.repo?.description);
  if (norm(description).length >= 12) return norm(description).slice(0, 500);
  const bodies = source.kind === 'github_repo' ? [source.readmeText || ''] : [source.text || ''];
  for (const body of bodies) for (const line of String(body).split('\n')) { const q = norm(line).replace(/^#+\s*/, ''); if (q.length >= 12) return q.slice(0, 500); }
  return 'Mock source excerpt unavailable';
}
function mockExtraction(source) {
  const repo = source.repo || {};
  const name = source.kind === 'github_repo' ? (repo.full_name || source.url || 'Mock Repository').split('/').pop() : ((source.title || '').split(/\s*[|—–]\s*/)[0] || source.title || 'Mock Tool');
  const summary = norm(source.kind === 'github_repo' ? repo.description : (source.description || source.title)) || 'Mock 模式只根据抓取到的来源字段生成的示例摘要，不代表真实 LLM 结果。';
  return {
    name: name.slice(0, 120), summary: summary.slice(0, 800), tool_type: 'Mock 示例类型', category: '开发工具', tags: ['mock'], core_features: ['Mock 模式：仅根据来源描述生成示例功能'], use_cases: ['Mock 模式：仅用于验证采集/审核界面'], platforms: [], license: source.kind === 'github_repo' ? (repo.license || null) : null, pricing_note: null, repo_url: source.kind === 'github_repo' ? source.url : null,
    evidence: [{ claim: 'Mock 模式抽取的来源描述（不是真实 LLM 结论）', quote: firstQuote(source) }],
  };
}
export function createMvp2MockProvider() {
  const base = createMockProvider();
  return {
    ...base,
    async complete({ messages }) {
      const joined = messages.map((m) => m.content).join('\n'); const line = joined.split('\n').find((l) => l.startsWith('SOURCE_JSON: '));
      if (line) {
        let source; try { source = JSON.parse(line.slice('SOURCE_JSON: '.length)); } catch { source = {}; }
        return { content: JSON.stringify(mockExtraction(source)), model: 'mock-qwen4-max', usage: null, finishReason: 'stop' };
      }
      return base.complete({ messages });
    },
  };
}
