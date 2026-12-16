// Pure validation for the MVP-0 seed/import contract. No database access here.

export const TOOL_REQUIRED_FIELDS = [
  'id', 'name', 'summary', 'tool_type', 'use_cases', 'category', 'tags',
  'official_url', 'source_type', 'source_url', 'created_at', 'updated_at',
];
export const OPPORTUNITY_REQUIRED_FIELDS = [
  'id', 'name', 'pain_description', 'audience', 'scenario', 'category', 'tags',
  'source_type', 'source_url', 'created_at', 'updated_at',
];
export const LINK_STATUSES = new Set(['reachable', 'unverified', 'unreachable']);
const ID_RE = /^[a-z0-9][a-z0-9-]{2,49}$/;

export function normalizeNameKey(value) {
  if (typeof value !== 'string') return '';
  return value.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');
}

export function normalizeUrlKey(value) {
  try {
    const u = new URL(value);
    if (!['http:', 'https:'].includes(u.protocol) || !u.hostname) return '';
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    const pathname = u.pathname.replace(/\/+$/, '');
    return `${host}${pathname}`;
  } catch { return ''; }
}

export function validHttpUrl(value) {
  if (typeof value !== 'string' || value.length > 2048) return false;
  try {
    const u = new URL(value);
    return ['http:', 'https:'].includes(u.protocol) && !!u.hostname && !u.username && !u.password;
  } catch { return false; }
}

export function validDateTime(value) {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

function blank(value) {
  return value === undefined || value === null || (typeof value === 'string' && value.trim() === '') ||
    (Array.isArray(value) && value.length === 0);
}

function err(errors, path, message, code = 'VALIDATION') { errors.push({ path, message, code }); }

function validateText(errors, path, value, { min = 1, max = 1000, required = true } = {}) {
  if (blank(value)) {
    if (required) err(errors, path, '缺少必填字段（非空字符串）', 'REQUIRED');
    return false;
  }
  if (typeof value !== 'string') { err(errors, path, '应为字符串', 'TYPE'); return false; }
  if (value.length < min || value.length > max) {
    err(errors, path, `长度应为 ${min}–${max} 个字符`, 'LENGTH'); return false;
  }
  return true;
}

function validateStringArray(errors, path, value, { maxItems = 20, maxLength = 80, required = true } = {}) {
  if (blank(value)) {
    if (required) err(errors, path, '缺少必填字段（至少一个字符串）', 'REQUIRED');
    return false;
  }
  if (!Array.isArray(value)) { err(errors, path, '应为字符串数组', 'TYPE'); return false; }
  if (value.length > maxItems) { err(errors, path, `最多 ${maxItems} 项`, 'LENGTH'); return false; }
  const seen = new Set();
  let ok = true;
  for (let i = 0; i < value.length; i++) {
    const item = value[i];
    if (typeof item !== 'string' || !item.trim() || item.length > maxLength) {
      err(errors, `${path}[${i}]`, `应为 1–${maxLength} 个字符的非空字符串`, 'TYPE'); ok = false; continue;
    }
    const v = item.trim();
    if (seen.has(v)) { err(errors, `${path}[${i}]`, '数组内存在重复项', 'DUPLICATE'); ok = false; }
    seen.add(v);
  }
  return ok;
}

function validateUrl(errors, path, value) {
  if (blank(value)) { err(errors, path, '缺少必填来源 URL', 'REQUIRED'); return false; }
  if (!validHttpUrl(value)) {
    err(errors, path, 'URL 格式无效：必须是带主机名的 http(s) URL，不能包含用户名/密码', 'URL'); return false;
  }
  return true;
}

function validateStatus(errors, path, status, checkedAt) {
  if (status !== undefined && status !== null && !LINK_STATUSES.has(status)) {
    err(errors, path, '状态只能是 reachable、unverified 或 unreachable', 'ENUM'); return false;
  }
  if (status === 'reachable' && blank(checkedAt)) {
    err(errors, path, '标记 reachable 时必须同时提供 source_checked_at', 'CONSISTENCY'); return false;
  }
  if (checkedAt !== undefined && checkedAt !== null && checkedAt !== '' && !validDateTime(checkedAt)) {
    err(errors, `${path}.source_checked_at`, '应为可解析的日期时间字符串', 'DATE'); return false;
  }
  return true;
}

/** Validate one tool; returns a normalized object only when that record has no field errors. */
function normalizeTool(raw, index) {
  const path = `tools[${index}]`;
  const errors = [];
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { errors: [{ path, message: '应为工具对象', code: 'TYPE' }], value: null };
  }
  for (const key of TOOL_REQUIRED_FIELDS) {
    if (!Object.hasOwn(raw, key)) err(errors, `${path}.${key}`, '缺少必填字段', 'REQUIRED');
  }
  validateText(errors, `${path}.id`, raw.id, { min: 3, max: 50 });
  if (typeof raw.id === 'string' && !ID_RE.test(raw.id)) {
    err(errors, `${path}.id`, 'id 需为小写字母/数字/连字符、3–50 位且以字母或数字开头', 'PATTERN');
  }
  validateText(errors, `${path}.name`, raw.name, { min: 1, max: 120 });
  validateText(errors, `${path}.summary`, raw.summary, { min: 10, max: 800 });
  validateText(errors, `${path}.tool_type`, raw.tool_type, { min: 1, max: 80 });
  validateText(errors, `${path}.category`, raw.category, { min: 1, max: 80 });
  validateStringArray(errors, `${path}.use_cases`, raw.use_cases, { maxItems: 12, maxLength: 160 });
  validateStringArray(errors, `${path}.tags`, raw.tags, { maxItems: 20, maxLength: 40 });
  validateText(errors, `${path}.source_type`, raw.source_type, { min: 1, max: 80 });
  validateUrl(errors, `${path}.official_url`, raw.official_url);
  validateUrl(errors, `${path}.source_url`, raw.source_url);
  if (raw.created_at !== undefined && !validDateTime(raw.created_at)) err(errors, `${path}.created_at`, '应为可解析的日期时间字符串', 'DATE');
  if (raw.updated_at !== undefined && !validDateTime(raw.updated_at)) err(errors, `${path}.updated_at`, '应为可解析的日期时间字符串', 'DATE');
  const status = raw.source_link_status ?? 'unverified';
  validateStatus(errors, `${path}.source_link_status`, status, raw.source_checked_at);
  if (raw.source_title !== undefined && raw.source_title !== null && typeof raw.source_title !== 'string') {
    err(errors, `${path}.source_title`, '若提供则为字符串', 'TYPE');
  }
  if (errors.length) return { errors, value: null };
  return { errors, value: {
    ...raw, id: raw.id, name: raw.name.trim(), summary: raw.summary.trim(), tool_type: raw.tool_type.trim(),
    category: raw.category.trim(), use_cases: raw.use_cases.map((s) => s.trim()), tags: raw.tags.map((s) => s.trim()),
    official_url: raw.official_url, source_url: raw.source_url, source_type: raw.source_type.trim(),
    source_title: raw.source_title ?? null, source_link_status: status, source_checked_at: raw.source_checked_at ?? null,
  } };
}

function normalizeOpportunity(raw, index) {
  const path = `opportunities[${index}]`;
  const errors = [];
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { errors: [{ path, message: '应为 Opportunity 对象', code: 'TYPE' }], value: null };
  }
  for (const key of OPPORTUNITY_REQUIRED_FIELDS) {
    if (!Object.hasOwn(raw, key)) err(errors, `${path}.${key}`, '缺少必填字段', 'REQUIRED');
  }
  validateText(errors, `${path}.id`, raw.id, { min: 3, max: 50 });
  if (typeof raw.id === 'string' && !ID_RE.test(raw.id)) {
    err(errors, `${path}.id`, 'id 需为小写字母/数字/连字符、3–50 位且以字母或数字开头', 'PATTERN');
  }
  validateText(errors, `${path}.name`, raw.name, { min: 1, max: 160 });
  validateText(errors, `${path}.pain_description`, raw.pain_description, { min: 10, max: 1200 });
  validateText(errors, `${path}.audience`, raw.audience, { min: 1, max: 200 });
  validateText(errors, `${path}.scenario`, raw.scenario, { min: 1, max: 300 });
  validateText(errors, `${path}.category`, raw.category, { min: 1, max: 80 });
  validateStringArray(errors, `${path}.tags`, raw.tags, { maxItems: 20, maxLength: 40 });
  validateText(errors, `${path}.source_type`, raw.source_type, { min: 1, max: 80 });
  validateUrl(errors, `${path}.source_url`, raw.source_url);
  if (raw.created_at !== undefined && !validDateTime(raw.created_at)) err(errors, `${path}.created_at`, '应为可解析的日期时间字符串', 'DATE');
  if (raw.updated_at !== undefined && !validDateTime(raw.updated_at)) err(errors, `${path}.updated_at`, '应为可解析的日期时间字符串', 'DATE');
  const status = raw.source_link_status ?? 'unverified';
  validateStatus(errors, `${path}.source_link_status`, status, raw.source_checked_at);
  if (raw.source_title !== undefined && raw.source_title !== null && typeof raw.source_title !== 'string') err(errors, `${path}.source_title`, '若提供则为字符串', 'TYPE');
  if (raw.source_state !== undefined && raw.source_state !== null && typeof raw.source_state !== 'string') err(errors, `${path}.source_state`, '若提供则为字符串', 'TYPE');
  if (errors.length) return { errors, value: null };
  return { errors, value: {
    ...raw, id: raw.id, name: raw.name.trim(), pain_description: raw.pain_description.trim(), audience: raw.audience.trim(),
    scenario: raw.scenario.trim(), category: raw.category.trim(), tags: raw.tags.map((s) => s.trim()),
    source_type: raw.source_type.trim(), source_url: raw.source_url, source_title: raw.source_title ?? null,
    source_state: raw.source_state ?? null, source_link_status: status, source_checked_at: raw.source_checked_at ?? null,
  } };
}

/**
 * Validate shape, fields, and in-file duplicate tools/ids/relations.
 * Existing database IDs may optionally be supplied so a relation to an existing record is valid.
 * It does not check duplicate names/URLs/ids against the live database (importDataset does that).
 * @returns {{ok:boolean, errors:Array, tools:Array, opportunities:Array, relations:Array}}
 */
export function validateDataset(raw, { existingToolIds = [], existingOpportunityIds = [] } = {}) {
  const errors = [];
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errors: [{ path: '$', message: '输入必须是 JSON 对象，至少包含 tools 数组', code: 'TYPE' }], tools: [], opportunities: [], relations: [] };
  }
  if (!Array.isArray(raw.tools)) err(errors, '$.tools', '必须是数组', 'TYPE');
  if (raw.opportunities !== undefined && !Array.isArray(raw.opportunities)) err(errors, '$.opportunities', '若提供必须是数组', 'TYPE');
  if (raw.relations !== undefined && !Array.isArray(raw.relations)) err(errors, '$.relations', '若提供必须是数组', 'TYPE');
  const rawTools = Array.isArray(raw.tools) ? raw.tools : [];
  const rawOps = Array.isArray(raw.opportunities) ? raw.opportunities : [];
  const rawRels = Array.isArray(raw.relations) ? raw.relations : [];
  if (rawTools.length === 0 && rawOps.length === 0) err(errors, '$.tools', '至少提供一个工具或 Opportunity', 'EMPTY');

  const tools = []; const opportunities = []; const relations = [];
  for (let i = 0; i < rawTools.length; i++) {
    const r = normalizeTool(rawTools[i], i); errors.push(...r.errors); if (r.value) tools.push(r.value);
  }
  for (let i = 0; i < rawOps.length; i++) {
    const r = normalizeOpportunity(rawOps[i], i); errors.push(...r.errors); if (r.value) opportunities.push(r.value);
  }

  // in-file duplicate ids
  const idSeen = new Map();
  for (const [i, t] of tools.entries()) {
    if (idSeen.has(t.id)) err(errors, `tools[${i}].id`, `id 在输入文件中重复：${t.id}（另见 ${idSeen.get(t.id)}）`, 'DUPLICATE');
    else idSeen.set(t.id, i);
  }
  const oidSeen = new Map();
  for (const [i, o] of opportunities.entries()) {
    if (oidSeen.has(o.id)) err(errors, `opportunities[${i}].id`, `id 在输入文件中重复：${o.id}`, 'DUPLICATE');
    else oidSeen.set(o.id, i);
  }
  // obvious duplicate tools by normalized name or URL
  const nameSeen = new Map(); const urlSeen = new Map();
  for (const [i, t] of tools.entries()) {
    const nk = normalizeNameKey(t.name); const uk = normalizeUrlKey(t.official_url);
    if (nameSeen.has(nk)) err(errors, `tools[${i}].name`, `疑似重复工具名称：与 tools[${nameSeen.get(nk)}] 的标准化名称相同`, 'DUPLICATE_NAME');
    else nameSeen.set(nk, i);
    if (uk && urlSeen.has(uk)) err(errors, `tools[${i}].official_url`, `疑似重复工具地址：与 tools[${urlSeen.get(uk)}] 的标准化地址相同`, 'DUPLICATE_URL');
    else if (uk) urlSeen.set(uk, i);
  }
  const allToolIds = new Set([...tools.map((t) => t.id), ...(rawTools.map((t) => t.id)), ...existingToolIds]);
  const allOpIds = new Set([...opportunities.map((o) => o.id), ...(rawOps.map((o) => o.id)), ...existingOpportunityIds]);
  const relSeen = new Set();
  for (let i = 0; i < rawRels.length; i++) {
    const r = rawRels[i]; const path = `relations[${i}]`;
    if (r === null || typeof r !== 'object' || Array.isArray(r)) { err(errors, path, '应为关联对象', 'TYPE'); continue; }
    if (typeof r.tool_id !== 'string' || !r.tool_id) err(errors, `${path}.tool_id`, '缺少关联的 tool_id', 'REQUIRED');
    if (typeof r.opportunity_id !== 'string' || !r.opportunity_id) err(errors, `${path}.opportunity_id`, '缺少关联的 opportunity_id', 'REQUIRED');
    if (typeof r.relationship_note !== 'undefined' && typeof r.relationship_note !== 'string') err(errors, `${path}.relationship_note`, '若提供则为字符串', 'TYPE');
    if (r.tool_id && !allToolIds.has(r.tool_id)) err(errors, `${path}.tool_id`, `找不到工具：${r.tool_id}`, 'REFERENCE');
    if (r.opportunity_id && !allOpIds.has(r.opportunity_id)) err(errors, `${path}.opportunity_id`, `找不到 Opportunity：${r.opportunity_id}`, 'REFERENCE');
    const key = `${r.tool_id}|${r.opportunity_id}`;
    if (relSeen.has(key)) err(errors, path, '同一 tool/opportunity 关联重复', 'DUPLICATE'); else relSeen.add(key);
    if (typeof r.tool_id === 'string' && typeof r.opportunity_id === 'string') relations.push({ tool_id: r.tool_id, opportunity_id: r.opportunity_id, relationship_note: r.relationship_note ?? null });
  }
  return { ok: errors.length === 0, errors, tools, opportunities, relations };
}
