import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchWebsite, fetchGithubRepo, searchGithubRepositories, SourceError, normalizeHttpUrl, githubRepoRef, snapshotSearchText } from '../src/fetcher.mjs';
import { fakeSourceFetch, WIDGET_README } from './helpers.mjs';

test('official website fetch extracts title/meta/visible text/links and a raw snapshot', async () => {
  const source = await fetchWebsite('https://acme.example/notes', { fetchImpl: fakeSourceFetch() });
  assert.equal(source.kind, 'official_website');
  assert.equal(source.sourceTitle, 'Acme Notes — Connected notes');
  assert.match(source.snapshot.description, /free, open-source note-taking app/);
  assert.match(source.snapshot.text, /connects your notes with wikilinks/);
  assert.ok(source.snapshot.githubLinks.includes('https://github.com/acme/acme-notes'));
  assert.ok(source.snapshot.contentSha256.length === 64);
  assert.equal(source.snapshot.httpStatus, 200);
  assert.match(snapshotSearchText(source.snapshot), /Available for Windows, macOS and Linux/);
});
test('website 404, timeout/network failure, bad URL and bad content type produce clear SourceErrors', async () => {
  await assert.rejects(fetchWebsite('https://acme.example/x', { fetchImpl: fakeSourceFetch({ websiteStatus: 404 }) }), (e) => e instanceof SourceError && e.code === 'HTTP_STATUS' && e.httpStatus === 404);
  await assert.rejects(fetchWebsite('https://slow.example/x', { fetchImpl: fakeSourceFetch() }), (e) => e.code === 'TIMEOUT');
  await assert.rejects(fetchWebsite('not a url', { fetchImpl: fakeSourceFetch() }), (e) => e.code === 'INVALID_URL');
  const f = async () => new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
  await assert.rejects(fetchWebsite('https://acme.example/json', { fetchImpl: f }), (e) => e.code === 'UNSUPPORTED_CONTENT');
});
test('GitHub repository fetch uses public API metadata + README and keeps source provenance', async () => {
  const source = await fetchGithubRepo('https://github.com/acme/widgets', { fetchImpl: fakeSourceFetch() });
  assert.equal(source.kind, 'github_repo');
  assert.equal(source.sourceUrl, 'https://github.com/acme/widgets');
  assert.equal(source.snapshot.repo.full_name, 'acme/widgets');
  assert.equal(source.snapshot.repo.license, 'MIT');
  assert.equal(source.snapshot.readmeName, 'README.md');
  assert.match(source.snapshot.readmeText, /terminal dashboards/);
  assert.equal(source.repoMeta.homepage, 'https://widgets.example/');
  assert.match(snapshotSearchText(source.snapshot), /Widgets is an open-source TypeScript library/);
  assert.ok(WIDGET_README.length > 20);
});
test('GitHub API error/rate-limit surfaces clearly and GitHub URL/repo ref parsing works', async () => {
  await assert.rejects(fetchGithubRepo('https://github.com/acme/widgets', { fetchImpl: fakeSourceFetch({ repoStatus: 403 }) }), (e) => e.code === 'GITHUB_RATE_LIMIT');
  await assert.rejects(fetchGithubRepo('https://example.com/owner/repo', { fetchImpl: fakeSourceFetch() }), (e) => e.code === 'INVALID_URL');
  assert.equal(githubRepoRef('https://github.com/acme/widgets').fullName, 'acme/widgets');
  assert.equal(githubRepoRef('https://example.com/acme/widgets'), null);
  assert.equal(normalizeHttpUrl('acme.example/x').href, 'https://acme.example/x');
});
test('GitHub keyword discovery returns metadata-only preview records', async () => {
  const results = await searchGithubRepositories('widgets dashboard', { fetchImpl: fakeSourceFetch() });
  assert.equal(results.length, 1); assert.equal(results[0].full_name, 'acme/widgets'); assert.equal(results[0].license, 'MIT');
  await assert.rejects(searchGithubRepositories('x', { fetchImpl: fakeSourceFetch() }), (e) => e.code === 'INVALID_QUERY');
});
