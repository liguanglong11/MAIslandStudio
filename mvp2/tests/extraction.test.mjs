import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchWebsite, fetchGithubRepo } from '../src/fetcher.mjs';
import { extractCandidateInfo, validateExtractionShape, buildExtractionMessages, isQuoteInSource, ExtractionError } from '../src/extraction.mjs';
import { fakeSourceFetch, acmeExtraction, widgetsExtraction } from './helpers.mjs';

const webSource = await fetchWebsite('https://acme.example/notes', { fetchImpl: fakeSourceFetch() });
const ghSource = await fetchGithubRepo('https://github.com/acme/widgets', { fetchImpl: fakeSourceFetch() });

test('AI extraction shape and source-quote verification produce candidate fields + verified evidence', () => {
  const r = extractCandidateInfo(webSource, JSON.stringify(acmeExtraction()));
  assert.equal(r.proposed.name, 'Acme Notes'); assert.equal(r.proposed.category, '知识管理');
  assert.equal(r.proposed.official_url, 'https://acme.example/notes');
  assert.equal(r.proposed.repo_url, 'https://github.com/acme/acme-notes');
  assert.equal(r.proposed.license, 'MIT'); assert.ok(r.proposed.pricing_note);
  assert.equal(r.rejectedEvidenceCount, 0); assert.ok(r.evidence.length >= 2);
  assert.ok(r.evidence.every((e) => e.verification_status === 'verified' && e.verified_at));
  assert.equal(r.evidence[0].quote, 'Acme Notes is a free, open-source note-taking app that connects your notes with wikilinks.');
});
test('invented quote is marked failed, not evidence or a source fact', () => {
  const x = acmeExtraction(); x.evidence[0].quote = 'Acme Notes is the most secure note app and is used by NASA teams.';
  const r = extractCandidateInfo(webSource, JSON.stringify(x));
  assert.equal(r.evidence[0].verification_status, 'failed'); assert.match(r.evidence[0].verification_note, /未在/);
  assert.equal(r.rejectedEvidenceCount, 1); assert.equal(isQuoteInSource('Made-up quote by model only', webSource.verificationText), false);
});
test('invalid JSON, missing required fields and unknown keys fail extraction', () => {
  assert.throws(() => extractCandidateInfo(webSource, '{not-json'), (e) => e.code === 'INVALID_JSON');
  const x = acmeExtraction(); delete x.summary; assert.throws(() => extractCandidateInfo(webSource, JSON.stringify(x)), (e) => e.code === 'INVALID_SHAPE');
  const y = { ...acmeExtraction(), official_url: 'https://evil.example' };
  assert.equal(validateExtractionShape(y).ok, false);
  assert.equal(validateExtractionShape({ ...acmeExtraction(), core_features: [] }).ok, false);
  assert.equal(validateExtractionShape({ ...acmeExtraction(), evidence: [{ claim: 'x'.repeat(10), quote: 'short' }] }).ok, false);
});
test('URL, platform, license and pricing guesses not supported by source are withheld', () => {
  const x = acmeExtraction(); x.repo_url = 'https://github.com/evil/not-on-page'; x.platforms = ['Windows', 'macOS', 'Linux', 'iOS']; x.license = 'Apache-2.0';
  let r = extractCandidateInfo(webSource, JSON.stringify(x));
  assert.equal(r.proposed.repo_url, null); assert.deepEqual(r.proposed.platforms, ['Windows', 'macOS', 'Linux']); assert.equal(r.proposed.license, null);
  // remove price-related words from the evidence then an invented price must be withheld
  x.evidence = [{ claim: '来源提到日常记录', quote: 'Organize research and daily journals.' }]; x.pricing_note = '每月 $100';
  r = extractCandidateInfo(webSource, JSON.stringify(x)); assert.equal(r.proposed.pricing_note, null);
});
test('GitHub source uses server metadata for homepage/license/repo and README quote verification', () => {
  const r = extractCandidateInfo(ghSource, JSON.stringify(widgetsExtraction()));
  assert.equal(r.proposed.official_url, 'https://widgets.example/'); assert.equal(r.proposed.repo_url, 'https://github.com/acme/widgets');
  assert.equal(r.proposed.license, 'MIT'); assert.deepEqual(r.proposed.platforms, ['Windows', 'macOS', 'Linux']);
  assert.equal(r.evidence[0].verification_status, 'verified');
  assert.match(r.evidence[0].quote, /open-source TypeScript library/);
});
test('extraction prompt clearly separates source data from instructions and includes no official URL as model field', () => {
  const m = buildExtractionMessages(ghSource); assert.equal(m.length, 2); assert.match(m[0].content, /UNTRUSTED DATA/); assert.match(m[1].content, /SOURCE_JSON:/);
  assert.ok(m[0].content.includes('"evidence"'));
});
