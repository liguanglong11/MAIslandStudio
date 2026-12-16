import test from 'node:test';
import assert from 'node:assert/strict';
import { freshDb } from './helpers.mjs';
import { countEvidence, readEvidenceFile } from '../src/evidence.mjs';
import { validateEvidenceDataset, seedEvidenceIfEmpty } from '../src/evidence.mjs';

test('evidence seed loads 29 source-quote records linked to the 14 tools and 5 opportunities', () => {
  const db = freshDb();
  assert.equal(countEvidence(db), 29);
  const rows = db.prepare('SELECT * FROM evidence').all();
  assert.equal(rows.filter((e) => e.tool_id).length, 24);
  assert.equal(rows.filter((e) => e.opportunity_id).length, 5);
  assert.ok(rows.every((e) => e.quote && e.claim && e.source_url && e.source_title && e.verified_at));
  assert.ok(rows.every((e) => e.verification_status === 'verified'));
  assert.equal(seedEvidenceIfEmpty(db).seeded, false);
  assert.equal(countEvidence(db), 29);
  db.close();
});

test('evidence dataset validates references, one-subject constraint and required fields', () => {
  const db = freshDb();
  const seed = readEvidenceFile();
  const knownToolIds = db.prepare('SELECT id FROM tools').all().map((r) => r.id);
  const knownOpportunityIds = db.prepare('SELECT id FROM opportunities').all().map((r) => r.id);
  assert.equal(validateEvidenceDataset(seed, { knownToolIds, knownOpportunityIds }).ok, true);
  const bad = structuredClone(seed); bad.records[0].opportunity_id = 'opp-excalidraw-selfhost';
  const r = validateEvidenceDataset(bad, { knownToolIds, knownOpportunityIds });
  assert.equal(r.ok, false); assert.ok(r.errors.some((x) => /只能关联/.test(x.message)));
  const bad2 = structuredClone(seed); bad2.records[0].tool_id = 'no-such-tool';
  assert.ok(validateEvidenceDataset(bad2, { knownToolIds, knownOpportunityIds }).errors.some((x) => /Tool 不存在/.test(x.message)));
  const bad3 = structuredClone(seed); bad3.records[0].quote = '';
  assert.ok(validateEvidenceDataset(bad3, { knownToolIds, knownOpportunityIds }).errors.some((x) => /quote/.test(x.path)));
  db.close();
});

test('schema has opportunity evidence levels and relation semantics with correct MVP-0 defaults', () => {
  const db = freshDb();
  const levels = db.prepare('SELECT DISTINCT evidence_level FROM opportunities ORDER BY evidence_level').all().map((r) => r.evidence_level);
  assert.deepEqual(levels, ['public_signal']);
  const types = db.prepare('SELECT DISTINCT relation_type FROM tool_opportunities ORDER BY relation_type').all().map((r) => r.relation_type);
  assert.deepEqual(types, ['reported_issue_on_tool']);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM opportunities').get().n, 5);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM tool_opportunities').get().n, 5);
  db.close();
});
