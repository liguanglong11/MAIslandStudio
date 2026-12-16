// Minimal configuration for the single MVP-1 LLM provider.
// No secret is ever printed. Values come from process.env or the gitignored .env.local.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const MVP1_ROOT = path.resolve(HERE, '..');
export const PROJECT_ROOT = path.resolve(HERE, '../..');
export const LOCAL_ENV_FILE = path.join(PROJECT_ROOT, '.env.local');

/** Load KEY=value lines without overriding already-exported variables. */
export function loadLocalEnvFile(file = LOCAL_ENV_FILE) {
  if (!fs.existsSync(file)) return { loaded: false, path: file };
  let loaded = 0;
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim(); if (!line || line.startsWith('#')) continue;
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/i); if (!m) continue;
    let value = m[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (process.env[m[1]] === undefined) { process.env[m[1]] = value; loaded += 1; }
  }
  return { loaded: loaded > 0, count: loaded, path: file };
}

const DEFAULT_PROVIDER = 'aliyun-bailian';
const SUPPORTED_PROVIDERS = new Set([DEFAULT_PROVIDER]);

export function getLlmConfig(env = process.env) {
  const mode = String(env.MVP1_LLM_MODE || 'real').toLowerCase();
  if (mode === 'mock') return { mode: 'mock', provider: 'mock', model: 'mock-qwen4-max', configured: true };
  const provider = String(env.MVP1_LLM_PROVIDER || DEFAULT_PROVIDER);
  const apiKey = env.MVP1_LLM_API_KEY || '';
  const baseUrl = String(env.MVP1_LLM_BASE_URL || '').replace(/\/+$/, '');
  const model = String(env.MVP1_LLM_MODEL || '');
  const timeoutMs = Math.min(300000, Math.max(1000, Number(env.MVP1_LLM_TIMEOUT_MS) || 90000));
  const maxTokens = Math.min(12000, Math.max(100, Number(env.MVP1_LLM_MAX_TOKENS) || 3000));
  const temperature = Math.min(1, Math.max(0, Number(env.MVP1_LLM_TEMPERATURE ?? 0)));
  const maxAttempts = Math.min(3, Math.max(1, Number(env.MVP1_LLM_MAX_ATTEMPTS) || 2));
  const retryDelayMs = Math.min(10000, Math.max(100, Number(env.MVP1_LLM_RETRY_DELAY_MS) || 1500));
  const problems = [];
  if (!SUPPORTED_PROVIDERS.has(provider)) problems.push(`unsupported provider: ${provider}`);
  if (!apiKey) problems.push('missing MVP1_LLM_API_KEY');
  if (!baseUrl) problems.push('missing MVP1_LLM_BASE_URL');
  if (!model) problems.push('missing MVP1_LLM_MODEL');
  return { mode: 'real', provider, model, baseUrl, apiKey, timeoutMs, maxTokens, temperature, maxAttempts, retryDelayMs, configured: problems.length === 0, problems };
}

export function publicLlmInfo(config = getLlmConfig()) {
  return { mode: config.mode, provider: config.provider, model: config.model, configured: config.configured === true };
}
