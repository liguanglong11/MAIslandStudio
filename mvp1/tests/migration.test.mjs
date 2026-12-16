import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { openDatabase } from '../../mvp0/src/db.mjs';
import { seedEvidenceIfEmpty, countEvidence } from '../src/evidence.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BACKUP = path.join(ROOT, '.data/backups/mvp0.pre-mvp1.20261215.sqlite');
const SNAP_T = 'SELECT id,name,summary,tool_type,use_cases_json,category,tags_json,official_url,source_type,source_url,source_title,source_link_status,source_checked_at,created_at,updated_at FROM tools ORDER BY id';
const SNAP_O = 'SELECT id,name,pain_description,audience,scenario,category,tags_json,source_type,source_url,source_title,source_state,source_link_status,source_checked_at,created_at,updated_at FROM opportunities ORDER BY id';
const SNAP_R = 'SELECT tool_id,opportunity_id,relationship_note FROM tool_opportunities ORDER BY tool_id,opportunity_id';

test('pre-MVP-1 backup migrates additively; 14/5/5 rows are byte-value preserved and evidence defaults added', { skip: !fs.existsSync(BACKUP) }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'maisland-migrate-'));
  const copy = path.join(dir, 'legacy.sqlite'); fs.copyFileSync(BACKUP, copy);
  const raw = new DatabaseSync(copy);
  const beforeT = raw.prepare(SNAP_T).all(), beforeO = raw.prepare(SNAP_O).all(), beforeR = raw.prepare(SNAP_R).all();
  assert.equal(beforeT.length, 14); assert.equal(beforeO.length, 5); assert.equal(beforeR.length, 5);
  assert.ok(!raw.prepare('PRAGMA table_info(opportunities)').all().some((r) => r.name === 'evidence_level'));
  assert.ok(!raw.prepare('PRAGMA table_info(tool_opportunities)').all().some((r) => r.name === 'relation_type'));
  raw.close();

  const db = openDatabase(copy);
  assert.equal(JSON.stringify(db.prepare(SNAP_T).all()), JSON.stringify(beforeT));
  assert.equal(JSON.stringify(db.prepare(SNAP_O).all()), JSON.stringify(beforeO));
  assert.equal(JSON.stringify(db.prepare(SNAP_R).all()), JSON.stringify(beforeR));
  assert.deepEqual(db.prepare('SELECT DISTINCT evidence_level v FROM opportunities').all().map((r) => r.v), ['public_signal']);
  assert.deepEqual(db.prepare('SELECT DISTINCT relation_type v FROM tool_opportunities').all().map((r) => r.v), ['reported_issue_on_tool']);
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0);
  assert.equal(countEvidence(db), 0);
  assert.equal(seedEvidenceIfEmpty(db).seeded, true);
  assert.equal(countEvidence(db), 29); assert.equal(db.prepare('SELECT COUNT(*) n FROM tools').get().n, 14);
  db.close(); fs.rmSync(dir, { recursive: true, force: true });
});
