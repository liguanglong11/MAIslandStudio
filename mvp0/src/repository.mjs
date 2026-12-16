// Read-side queries for MVP-0. All SQL uses positional parameters.
function hydrateTool(row) {
  if (!row) return undefined;
  const { use_cases_json, tags_json, ...rest } = row;
  return { ...rest, use_cases: JSON.parse(use_cases_json), tags: JSON.parse(tags_json) };
}
function hydrateOpportunity(row) {
  if (!row) return undefined;
  const { tags_json, ...rest } = row;
  return { ...rest, tags: JSON.parse(tags_json) };
}
function searchPredicate(alias, fields, tokens) {
  const clauses = [];
  const params = [];
  const expr = fields.map((f) => `${alias}.${f}`).join(" || ' ' || ");
  for (const token of tokens) {
    clauses.push(`instr(lower(${expr}), ?) > 0`);
    params.push(token);
  }
  return { clauses, params };
}

export function countTools(db) { return Number(db.prepare('SELECT COUNT(*) AS n FROM tools').get().n); }
export function countOpportunities(db) { return Number(db.prepare('SELECT COUNT(*) AS n FROM opportunities').get().n); }
export function countRelations(db) { return Number(db.prepare('SELECT COUNT(*) AS n FROM tool_opportunities').get().n); }

export function getFilterOptions(db) {
  const categories = db.prepare('SELECT category AS name, COUNT(*) AS count FROM tools GROUP BY category ORDER BY count DESC, name').all();
  const tags = db.prepare(`SELECT jt.value AS name, COUNT(*) AS count
    FROM tools t, json_each(t.tags_json) AS jt
    GROUP BY jt.value ORDER BY count DESC, name`).all();
  return { categories, tags };
}

export function listTools(db, { q = '', category = '', tag = '', limit = 100 } = {}) {
  const tokens = q.trim().toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8);
  const { clauses, params } = searchPredicate('t', ['name', 'summary', 'tool_type', 'category', 'tags_json', 'use_cases_json'], tokens);
  if (category) { clauses.push('t.category = ?'); params.push(category); }
  if (tag) { clauses.push('EXISTS (SELECT 1 FROM json_each(t.tags_json) AS jt WHERE jt.value = ?)'); params.push(tag); }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  let order = 't.name COLLATE NOCASE, t.id';
  if (q.trim()) { order = `CASE WHEN instr(lower(t.name), ?) > 0 THEN 0 ELSE 1 END, ${order}`; params.push(q.trim().toLowerCase()); }
  params.push(Math.max(1, Math.min(500, Number(limit) || 100)));
  const rows = db.prepare(`SELECT t.*,
      (SELECT COUNT(*) FROM tool_opportunities r WHERE r.tool_id = t.id) AS opportunity_count
    FROM tools t ${where} ORDER BY ${order} LIMIT ?`).all(...params);
  return rows.map(hydrateTool);
}

export function getToolById(db, id) {
  const row = db.prepare(`SELECT t.*,
      (SELECT COUNT(*) FROM tool_opportunities r WHERE r.tool_id = t.id) AS opportunity_count
    FROM tools t WHERE t.id = ?`).get(id);
  return hydrateTool(row);
}

export function getOpportunitiesForTool(db, toolId) {
  const rows = db.prepare(`SELECT o.* FROM opportunities o
      JOIN tool_opportunities r ON r.opportunity_id = o.id
      WHERE r.tool_id = ? ORDER BY o.name COLLATE NOCASE, o.id`).all(toolId);
  return rows.map(hydrateOpportunity);
}

export function getToolsForOpportunity(db, opportunityId) {
  return db.prepare(`SELECT t.id, t.name, t.summary, t.category, t.tool_type
      FROM tools t JOIN tool_opportunities r ON r.tool_id = t.id
      WHERE r.opportunity_id = ? ORDER BY t.name COLLATE NOCASE, t.id`).all(opportunityId);
}

export function listOpportunities(db, { q = '' } = {}) {
  const tokens = q.trim().toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8);
  const { clauses, params } = searchPredicate('o', ['name', 'pain_description', 'audience', 'scenario', 'category', 'tags_json'], tokens);
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db.prepare(`SELECT o.* FROM opportunities o ${where} ORDER BY o.name COLLATE NOCASE, o.id`).all(...params);
  return rows.map((r) => {
    const o = hydrateOpportunity(r);
    o.related_tools = getToolsForOpportunity(db, o.id);
    return o;
  });
}

export function getOpportunityById(db, id) {
  const row = db.prepare('SELECT * FROM opportunities WHERE id = ?').get(id);
  if (!row) return undefined;
  const o = hydrateOpportunity(row);
  o.related_tools = getToolsForOpportunity(db, id);
  return o;
}
