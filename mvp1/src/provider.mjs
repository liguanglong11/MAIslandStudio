// One minimal OpenAI-compatible chat-completions adapter + deterministic mock.
import { buildMatchResponseFormat } from './match-output-schema.mjs';

export class LlmError extends Error {
  constructor(code, message, status) { super(message); this.name = 'LlmError'; this.code = code; this.status = status || null; }
}

function wait(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

async function callLlmChatOnce(config, messages, fetchImpl) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  const strictJsonSchema = config.provider === 'aliyun-bailian' && config.model === 'qwen4-max';
  const body = {
    model: config.model, messages, temperature: config.temperature,
    response_format: strictJsonSchema ? buildMatchResponseFormat() : { type: 'json_object' },
  };
  // The structured-output documentation says not to set max_tokens: it can
  // truncate JSON mid-output. Keep the existing setting for other requests.
  if (!strictJsonSchema) body.max_tokens = config.maxTokens;
  let response;
  try {
    response = await fetchImpl(`${config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (error) {
    if (error && (error.name === 'AbortError' || error.name === 'TimeoutError' || controller.signal.aborted)) {
      throw new LlmError('TIMEOUT', `LLM API 请求超时（${config.timeoutMs} ms）`);
    }
    throw new LlmError('NETWORK', 'LLM API 网络错误，未取得响应');
  } finally { clearTimeout(timer); }

  let bodyText;
  try { bodyText = await response.text(); } catch { throw new LlmError('NETWORK', '无法读取 LLM API 响应'); }
  if (!response.ok) {
    if (response.status === 429) throw new LlmError('RATE_LIMIT', 'LLM API 限流，请稍后重试', response.status);
    if (response.status >= 500) throw new LlmError('UPSTREAM', `LLM API 服务端错误（HTTP ${response.status}）`, response.status);
    if (response.status >= 400) throw new LlmError('REQUEST_REJECTED', `LLM API 返回错误（HTTP ${response.status}）`, response.status);
    throw new LlmError('UPSTREAM', `LLM API 返回错误（HTTP ${response.status}）`, response.status);
  }
  let data;
  try { data = JSON.parse(bodyText); } catch { throw new LlmError('INVALID_RESPONSE', 'LLM API 返回的不是合法 JSON'); }
  const content = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
  if (typeof content !== 'string' || !content.trim()) throw new LlmError('INVALID_RESPONSE', 'LLM API 响应缺少 message.content');
  return { content, model: data.model || config.model, usage: data.usage || null, finishReason: data.choices[0].finish_reason || null };
}

export async function callLlmChat(config, messages, { fetchImpl = globalThis.fetch } = {}) {
  if (!config || config.mode !== 'real') throw new LlmError('NOT_REAL_MODE', 'callLlmChat requires a real LLM configuration');
  if (!config.configured) throw new LlmError('NOT_CONFIGURED', `LLM 未配置：${(config.problems || []).join('; ')}`);
  const attempts = Math.max(1, Number(config.maxAttempts) || 1);
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try { return await callLlmChatOnce(config, messages, fetchImpl); }
    catch (error) {
      lastError = error;
      const retryable = error instanceof LlmError && ['TIMEOUT', 'RATE_LIMIT', 'UPSTREAM', 'NETWORK'].includes(error.code);
      if (!retryable || attempt === attempts - 1) throw error;
      await wait(Math.max(100, Number(config.retryDelayMs) || 1500));
    }
  }
  throw lastError;
}

/** Deterministic mock that is explicitly labeled and never used for real-LLM acceptance. */
export function createMockProvider() {
  return {
    mode: 'mock', provider: 'mock', model: 'mock-qwen4-max', configured: true,
    async complete({ messages }) {
      const joined = messages.map((m) => m.content).join('\n');
      let query = '';
      try {
        const line = joined.split('\n').find((l) => l.startsWith('USER_QUERY_JSON: '));
        if (line) query = JSON.parse(line.slice('USER_QUERY_JSON: '.length)).query || '';
      } catch { /* malformed mock input -> empty query */ }
      let out;
      if (/会议|转写|待办事项/.test(query) || /视频剪辑|自动剪辑|字幕/.test(query)) {
        out = { requirement: { task: query.includes('会议') ? '会议录音转写与待办生成' : '自动视频剪辑与字幕', desired_outcome: '', scenario: '', hard_constraints: [], soft_preferences: [], missing_information: ['当前工具库没有相应工具或证据'], clarity: 'insufficient_info', clarifying_question: '' }, candidates: [], insufficient_reason: '当前工具库的证据不支持这个能力。' };
      } else if (/好用的工具|随便推荐|整理我的资料/.test(query)) {
        out = { requirement: { task: '', desired_outcome: '', scenario: '', hard_constraints: [], soft_preferences: [], missing_information: ['请说明具体任务、场景与硬性约束'], clarity: 'needs_clarification', clarifying_question: '你希望完成什么具体任务？有没有必须满足的预算、平台或功能约束？' }, candidates: [], insufficient_reason: null };
      } else if (/笔记|Obsidian/.test(query)) {
        out = { requirement: { task: '整理个人笔记', desired_outcome: '有条理地管理个人笔记', scenario: '个人知识管理', hard_constraints: /必须免费|免费/.test(query) ? ['免费'] : [], soft_preferences: [], missing_information: [], clarity: 'clear', clarifying_question: '' }, candidates: [{ tool_id: 'obsidian', fit_level: 'strong', evidence_ids: ['ev-obsidian-01','ev-obsidian-02'], uncertainty: '这是 Mock 返回；证据没有覆盖跨设备同步是否免费。' }], insufficient_reason: null };
      } else {
        out = { requirement: { task: '未识别的示例需求', desired_outcome: '', scenario: '', hard_constraints: [], soft_preferences: [], missing_information: [], clarity: 'clear', clarifying_question: '' }, candidates: [], insufficient_reason: 'Mock 模式只演示固定样例；当前没有人工作为真实 LLM 结果。' };
      }
      return { content: JSON.stringify(out), model: 'mock-qwen4-max', usage: null, finishReason: 'stop' };
    },
  };
}

/** Build the single configured provider (or the explicitly labeled mock). */
export function createProvider(config) {
  if (config.mode === 'mock') return createMockProvider();
  return {
    mode: 'real', provider: config.provider, model: config.model, configured: config.configured === true,
    async complete({ messages }) { return callLlmChat(config, messages); },
  };
}
