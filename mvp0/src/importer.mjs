// Atomic, validated dataset import for MVP-0. The same function is used for
// initial seeding and for the CLI import path so seed data obeys the same rules.
import { validateDataset, normalizeNameKey, normalizeUrlKey } from './validation.mjs';

const add = (errors, path, message, code) => errors.push({ path, message, code });

/**
 * Validate, check duplicates against the database, and insert atomically.
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {unknown} rawDataset
 * @param {{dryRun?: boolean}} options
 */
export function importDataset(db, rawDataset, { dryRun = false } = {}) {
  const existingTools = db.prepare('SELECT id, name, name_key, url_key FROM tools').all();
  const existingOps = db.prepare('SELECT id FROM opportunities').all();
  const parsed = validateDataset(rawDataset, {
    existingToolIds: existingTools.map((t) => t.id),
    existingOpportunityIds: existingOps.map((o) => o.id),
  });
  if (!parsed.ok) return { ok: false, errors: parsed.errors, dryRun };

  const errors = [];
  const ids = new Set(existingTools.map((t) => t.id));
  const names = new Map(existingTools.map((t) => [t.name_key, t]));
  const urls = new Map(existingTools.map((t) => [t.url_key, t]));
  for (const [i, t] of parsed.tools.entries()) {
    if (ids.has(t.id)) add(errors, `tools[${i}].id`, `工具 id 已存在于数据库：${t.id}`, 'DUPLICATE_ID');
    const nk = normalizeNameKey(t.name); const uk = normalizeUrlKey(t.official_url);
    if (names.has(nk)) add(errors, `tools[${i}].name`, `疑似重复工具：标准化名称已存在于数据库，现有 id=${names.get(nk).id}`, 'DUPLICATE_NAME');
    if (uk && urls.has(uk)) add(errors, `tools[${i}].official_url`, `疑似重复工具：标准化官方地址已存在于数据库，现有 id=${urls.get(uk).id}`, 'DUPLICATE_URL');
  }
  const opIds = new Set(existingOps.map((o) => o.id));
  for (const [i, o] of parsed.opportunities.entries()) {
    if (opIds.has(o.id)) add(errors, `opportunities[${i}].id`, `Opportunity id 已存在于数据库：${o.id}`, 'DUPLICATE_ID');
  }
  const toolIds = new Set([...ids, ...parsed.tools.map((t) => t.id)]);
  const opportunityIds = new Set([...opIds, ...parsed.opportunities.map((o) => o.id)]);
  for (const [i, r] of parsed.relations.entries()) {
    if (!toolIds.has(r.tool_id)) add(errors, `relations[${i}].tool_id`, `找不到工具：${r.tool_id}`, 'REFERENCE');
    if (!opportunityIds.has(r.opportunity_id)) add(errors, `relations[${i}].opportunity_id`, `找不到 Opportunity：${r.opportunity_id}`, 'REFERENCE');
  }
  if (errors.length) return { ok: false, errors, dryRun };

  const before = {
    tools: Number(db.prepare('SELECT COUNT(*) AS n FROM tools').get().n),
    opportunities: Number(db.prepare('SELECT COUNT(*) AS n FROM opportunities').get().n),
    relations: Number(db.prepare('SELECT COUNT(*) AS n FROM tool_opportunities').get().n),
  };
  const counts = { tools: parsed.tools.length, opportunities: parsed.opportunities.length, relations: parsed.relations.length };
  if (dryRun) return { ok: true, dryRun: true, counts, before };

  const insertTool = db.prepare(`INSERT INTO tools
    (id, name, name_key, summary, tool_type, use_cases_json, category, tags_json, official_url, url_key,
     source_type, source_url, source_title, source_link_status, source_checked_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const insertOpportunity = db.prepare(`INSERT INTO opportunities
    (id, name, pain_description, audience, scenario, category, tags_json, source_type, source_url,
     source_title, source_state, source_link_status, source_checked_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const insertRelation = db.prepare('INSERT INTO tool_opportunities (tool_id, opportunity_id, relationship_note) VALUES (?, ?, ?)');

  db.exec('BEGIN IMMEDIATE');
  try {
    for (const t of parsed.tools) {
      insertTool.run(t.id, t.name, normalizeNameKey(t.name), t.summary, t.tool_type, JSON.stringify(t.use_cases), t.category,
        JSON.stringify(t.tags), t.official_url, normalizeUrlKey(t.official_url), t.source_type, t.source_url, t.source_title,
        t.source_link_status, t.source_checked_at, t.created_at, t.updated_at);
    }
    for (const o of parsed.opportunities) {
      insertOpportunity.run(o.id, o.name, o.pain_description, o.audience, o.scenario, o.category, JSON.stringify(o.tags),
        o.source_type, o.source_url, o.source_title, o.source_state, o.source_link_status, o.source_checked_at, o.created_at, o.updated_at);
    }
    for (const r of parsed.relations) insertRelation.run(r.tool_id, r.opportunity_id, r.relationship_note);
    db.exec('COMMIT');
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch { /* keep original error */ }
    return { ok: false, dryRun, errors: [{ path: '$', message: `写入数据库失败，已回滚：${error.message}`, code: 'DB' }] };
  }
  return { ok: true, dryRun: false, counts, before };
}
