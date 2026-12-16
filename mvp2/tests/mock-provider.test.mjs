import test from 'node:test';
import assert from 'node:assert/strict';
import { createMvp2MockProvider } from '../src/mock-provider.mjs';
import { fetchWebsite } from '../src/fetcher.mjs';
import { buildExtractionMessages, extractCandidateInfo } from '../src/extraction.mjs';
import { fakeSourceFetch } from './helpers.mjs';

test('MVP-2 mock provider is deterministic, keeps match mock, and extraction mock survives normal validation', async () => {
  const source = await fetchWebsite('https://acme.example/notes', { fetchImpl: fakeSourceFetch() });
  const p = createMvp2MockProvider(); assert.equal(p.mode, 'mock');
  const a = await p.complete({ messages: buildExtractionMessages(source) }); const b = await p.complete({ messages: buildExtractionMessages(source) });
  assert.equal(a.content, b.content);
  const x = extractCandidateInfo(source, a.content); assert.ok(x.evidence.length >= 1); assert.equal(x.evidence[0].verification_status, 'verified');
  const match = await p.complete({ messages: [{ role: 'user', content: 'USER_QUERY_JSON: {"query":"整理笔记"}' }] });
  assert.match(match.content, /obsidian/);
});
