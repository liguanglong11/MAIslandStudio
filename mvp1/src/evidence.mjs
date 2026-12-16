// Source-level evidence for MVP-1. Evidence quotes are pinned to their real
// source pages; they are deliberately separate from generated Chinese claims.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validHttpUrl, validDateTime } from '../../mvp0/src/validation.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const EVIDENCE_FILE = path.resolve(HERE, '../data/evidence.json');
export const EVIDENCE_STATUSES = new Set(['verified', 'unverified', 'needs_review']);

export function readEvidenceFile(file = EVIDENCE_FILE) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}
export function countEvidence(db) {
  return Number(db.prepare('SELECT COUNT(*) AS n FROM evidence').get().n);
}

export function getEvidenceForTool(db, toolId) {
  return db.prepare('SELECT * FROM evidence WHERE tool_id = ? ORDER BY evidence_id').all(toolId);
}
export function getEvidenceForOpportunity(db, opportunityId) {
  return db.prepare('SELECT * FROM evidence WHERE opportunity_id = ? ORDER BY evidence_id').all(opportunityId);
}
export function getEvidenceByIds(db, ids) {
  if (!ids.length) return [];
  const placeholders = ids.map(() => '?').join(',');
  return db.prepare(`SELECT * FROM evidence WHERE evidence_id IN (${placeholders}) ORDER BY evidence_id`).all(...ids);
}

/** Structural validation independent of database; called by seed and tests. */
export function validateEvidenceDataset(raw, { knownToolIds = [], knownOpportunityIds = [] } = {}) {
  const errors = [];
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.records)) {
    return { ok: false, errors: [{ path: '$', message: 'evidence dataset 必须包含 records 数组' }] };
  }
  const seen = new Set();
  for (const [i, r] of raw.records.entries()) {
    const p = `records[${i}]`;
    if (!r || typeof r !== 'object' || Array.isArray(r)) { errors.push({ path: p, message: '应为对象' }); continue; }
    const hasTool = typeof r.tool_id === 'string' && r.tool_id;
    const hasOpp = typeof r.opportunity_id === 'string' && r.opportunity_id;
    if ((hasTool && hasOpp) || (!hasTool && !hasOpp)) errors.push({ path: p, message: '必须且只能关联 tool_id 或 opportunity_id 之一' });
    if (!r.evidence_id || seen.has(r.evidence_id)) errors.push({ path: `${p}.evidence_id`, message: 'evidence_id 必填且不能重复' });
    seen.add(r.evidence_id);
    for (const k of ['source_url', 'source_title', 'quote', 'claim', 'source_type', 'verification_status', 'created_at']) {
      if (typeof r[k] !== 'string' || !r[k].trim()) errors.push({ path: `${p}.${k}`, message: '必填非空字符串' });
    }
    if (r.source_url && !validHttpUrl(r.source_url)) errors.push({ path: `${p}.source_url`, message: '必须为 http(s) URL' });
    if (r.verification_status && !EVIDENCE_STATUSES.has(r.verification_status)) errors.push({ path: `${p}.verification_status`, message: '未知核验状态' });
    if (r.verification_status === 'verified' && !validDateTime(r.verified_at)) errors.push({ path: `${p}.verified_at`, message: 'verified 必须带可解析核验时间' });
    if (hasTool && !knownToolIds.includes(r.tool_id)) errors.push({ path: `${p}.tool_id`, message: `Tool 不存在: ${r.tool_id}` });
    if (hasOpp && !knownOpportunityIds.includes(r.opportunity_id)) errors.push({ path: `${p}.opportunity_id`, message: `Opportunity 不存在: ${r.opportunity_id}` });
  }
  return { ok: errors.length === 0, errors, records: raw.records };
}

/** Seed evidence only into an empty evidence table. Existing data is never overwritten. */
export function seedEvidenceIfEmpty(db, file = EVIDENCE_FILE) {
  const existing = countEvidence(db);
  if (existing !== 0) return { seeded: false, existing };
  const raw = readEvidenceFile(file);
  const knownToolIds = db.prepare('SELECT id FROM tools').all().map((r) => r.id);
  const knownOpportunityIds = db.prepare('SELECT id FROM opportunities').all().map((r) => r.id);
  const checked = validateEvidenceDataset(raw, { knownToolIds, knownOpportunityIds });
  if (!checked.ok) throw new Error(`Evidence seed rejected: ${checked.errors.slice(0, 5).map((e) => `${e.path}: ${e.message}`).join('; ')}`);
  const insert = db.prepare(`INSERT INTO evidence
    (evidence_id, tool_id, opportunity_id, source_url, source_title, quote, claim, source_type,
     verification_status, verified_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const e of checked.records) {
      insert.run(e.evidence_id, e.tool_id ?? null, e.opportunity_id ?? null, e.source_url, e.source_title, e.quote,
        e.claim, e.source_type, e.verification_status, e.verified_at ?? null, e.created_at);
    }
    db.exec('COMMIT');
  } catch (error) { db.exec('ROLLBACK'); throw error; }
  return { seeded: true, inserted: checked.records.length };
}
