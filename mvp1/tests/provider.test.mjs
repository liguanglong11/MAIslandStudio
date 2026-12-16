import test from 'node:test';
import assert from 'node:assert/strict';
import { getLlmConfig } from '../src/config.mjs';
import { callLlmChat, createProvider, createMockProvider, LlmError } from '../src/provider.mjs';
import { parseModelJson } from '../src/output-validator.mjs';
import { MATCH_OUTPUT_SCHEMA_NAME, MATCH_OUTPUT_JSON_SCHEMA } from '../src/match-output-schema.mjs';

const baseConfig = () => ({ ...getLlmConfig({ ...process.env, MVP1_LLM_MODE: 'real', MVP1_LLM_PROVIDER: 'aliyun-bailian', MVP1_LLM_MODEL: 'test-model', MVP1_LLM_BASE_URL: 'https://example.invalid/v1', MVP1_LLM_API_KEY: 'unit-test-secret', MVP1_LLM_TIMEOUT_MS: '1000', MVP1_LLM_MAX_ATTEMPTS: '1' }) });

test('config is adjustable and missing real credentials are reported without exposing a key', () => {
  const missing = getLlmConfig({ MVP1_LLM_MODE: 'real' });
  assert.equal(missing.configured, false); assert.ok(missing.problems.some((p) => /API_KEY/.test(p)));
  const mock = getLlmConfig({ MVP1_LLM_MODE: 'mock' }); assert.equal(mock.mode, 'mock'); assert.equal(mock.configured, true);
  const real = baseConfig(); assert.equal(real.configured, true); assert.equal(real.model, 'test-model');
});
test('OpenAI-compatible request sends configured model/params and parses content', async () => {
  let captured; const cfg = { ...baseConfig(), timeoutMs: 1000 };
  const fetchImpl = async (url, opts) => { captured = { url, opts, body: JSON.parse(opts.body) }; return new Response(JSON.stringify({ model: 'test-model', choices: [{ message: { content: '{"ok":true}' }, finish_reason: 'stop' }], usage: { total_tokens: 3 } }), { status: 200, headers: { 'content-type': 'application/json' } }); };
  const r = await callLlmChat(cfg, [{ role: 'user', content: 'hi' }], { fetchImpl });
  assert.equal(captured.url, 'https://example.invalid/v1/chat/completions'); assert.equal(captured.body.model, 'test-model'); assert.equal(captured.body.response_format.type, 'json_object'); assert.equal(captured.body.max_tokens, cfg.maxTokens); assert.equal(captured.opts.headers.authorization, 'Bearer unit-test-secret'); assert.equal(r.content, '{"ok":true}'); assert.equal(r.model, 'test-model');
});
test('qwen4-max strict path sends JSON Schema strict and omits max_tokens; other models/providers keep the old request', async () => {
  const bodies = [];
  const fetchImpl = async (url, opts) => {
    bodies.push(JSON.parse(opts.body));
    return new Response(JSON.stringify({ model: opts.body ? JSON.parse(opts.body).model : 'test-model', choices: [{ message: { content: '{"ok":true}' }, finish_reason: 'stop' }], usage: { total_tokens: 3 } }), { status: 200 });
  };
  const qwen = { ...baseConfig(), model: 'qwen4-max' };
  await callLlmChat(qwen, [{ role: 'user', content: 'hi' }], { fetchImpl });
  assert.equal(bodies[0].response_format.type, 'json_schema');
  assert.equal(bodies[0].response_format.json_schema.name, MATCH_OUTPUT_SCHEMA_NAME);
  assert.equal(bodies[0].response_format.json_schema.strict, true);
  assert.deepEqual(bodies[0].response_format.json_schema.schema, MATCH_OUTPUT_JSON_SCHEMA);
  assert.equal(Object.hasOwn(bodies[0], 'max_tokens'), false);
  assert.equal(bodies[0].model, 'qwen4-max'); assert.equal(bodies[0].temperature, 0);
  const otherModel = { ...baseConfig(), model: 'qwen4-max-mini' };
  await callLlmChat(otherModel, [], { fetchImpl });
  assert.equal(bodies[1].response_format.type, 'json_object'); assert.equal(bodies[1].max_tokens, otherModel.maxTokens);
  const otherProvider = { ...baseConfig(), provider: 'other-provider', model: 'qwen4-max' };
  await callLlmChat(otherProvider, [], { fetchImpl });
  assert.equal(bodies[2].response_format.type, 'json_object'); assert.equal(bodies[2].max_tokens, otherProvider.maxTokens);
});
test('HTTP 429, HTTP 500, invalid response JSON and missing content become typed errors', async () => {
  const make = (status, text) => async () => new Response(text, { status });
  const cfg = baseConfig();
  await assert.rejects(callLlmChat(cfg, [], { fetchImpl: make(429, '{}') }), (e) => e instanceof LlmError && e.code === 'RATE_LIMIT');
  await assert.rejects(callLlmChat(cfg, [], { fetchImpl: make(500, '{}') }), (e) => e.code === 'UPSTREAM');
  await assert.rejects(callLlmChat(cfg, [], { fetchImpl: make(200, 'not-json') }), (e) => e.code === 'INVALID_RESPONSE');
  await assert.rejects(callLlmChat(cfg, [], { fetchImpl: make(200, '{"choices":[]}') }), (e) => e.code === 'INVALID_RESPONSE');
});
test('API timeout is caught as TIMEOUT and network failures as NETWORK', async () => {
  const cfg = { ...baseConfig(), timeoutMs: 20 };
  const hanging = async (url, opts) => new Promise((resolve, reject) => { opts.signal.addEventListener('abort', () => { const e = new Error('aborted'); e.name = 'AbortError'; reject(e); }); });
  await assert.rejects(callLlmChat(cfg, [], { fetchImpl: hanging }), (e) => e.code === 'TIMEOUT');
  await assert.rejects(callLlmChat(cfg, [], { fetchImpl: async () => { throw new Error('network down'); } }), (e) => e.code === 'NETWORK');
});
test('transient 429 can be retried once and then succeeds', async () => {
  let calls = 0; const cfg = { ...baseConfig(), maxAttempts: 2, retryDelayMs: 10 };
  const f = async () => { calls += 1; if (calls === 1) return new Response('{}', { status: 429 }); return new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }), { status: 200 }); };
  const r = await callLlmChat(cfg, [], { fetchImpl: f }); assert.equal(r.content, '{"ok":true}'); assert.equal(calls, 2);
});
test('non-429 4xx are REQUEST_REJECTED and are not retried; 5xx and network still retry', async () => {
  const cfg = { ...baseConfig(), maxAttempts: 2, retryDelayMs: 10 };
  for (const status of [400, 401, 403, 404]) {
    let calls = 0;
    await assert.rejects(callLlmChat(cfg, [], { fetchImpl: async () => { calls += 1; return new Response('{}', { status }); } }), (e) => e instanceof LlmError && e.code === 'REQUEST_REJECTED' && e.status === status);
    assert.equal(calls, 1, `HTTP ${status} must not be retried`);
  }
  let calls = 0;
  const serverErrorThenOk = async () => { calls += 1; if (calls === 1) return new Response('{}', { status: 500 }); return new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }), { status: 200 }); };
  const ok = await callLlmChat(cfg, [], { fetchImpl: serverErrorThenOk });
  assert.equal(ok.content, '{"ok":true}'); assert.equal(calls, 2);
  calls = 0;
  const networkThenOk = async () => { calls += 1; if (calls === 1) throw new Error('network down'); return new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }), { status: 200 }); };
  const ok2 = await callLlmChat(cfg, [], { fetchImpl: networkThenOk });
  assert.equal(ok2.content, '{"ok":true}'); assert.equal(calls, 2);
});
test('Mock mode is deterministic, explicitly labeled, and its response is structurally valid JSON', async () => {
  const p = createMockProvider(); assert.equal(p.mode, 'mock'); assert.equal(p.provider, 'mock');
  const a = await p.complete({ messages: [{ role: 'user', content: 'USER_QUERY_JSON: {"query":"我想整理笔记"}' }] });
  const b = await p.complete({ messages: [{ role: 'user', content: 'USER_QUERY_JSON: {"query":"我想整理笔记"}' }] });
  assert.equal(a.content, b.content); const parsed = parseModelJson(a.content); assert.equal(parsed.candidates[0].tool_id, 'obsidian'); assert.ok(parsed.candidates[0].evidence_ids.length);
  const provider = createProvider(getLlmConfig({ MVP1_LLM_MODE: 'mock' })); assert.equal(provider.mode, 'mock'); assert.equal(provider.configured, true);
});
