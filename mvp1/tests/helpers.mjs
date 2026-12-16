import { openDatabase } from '../../mvp0/src/db.mjs';
import { seedIfEmpty } from '../../mvp0/src/seed.mjs';
import { seedEvidenceIfEmpty } from '../src/evidence.mjs';

export function freshDb() {
  const db = openDatabase(':memory:');
  const s = seedIfEmpty(db); if (!s.seeded) throw new Error('seed failed');
  const e = seedEvidenceIfEmpty(db); if (!e.seeded) throw new Error('evidence seed failed');
  return db;
}
export function fakeProvider(payload) {
  const content = JSON.stringify(payload);
  return { mode: 'test', provider: 'fake', model: 'fake-model-v1', async complete() { return { content, model: 'fake-model-v1', usage: null, finishReason: 'stop' }; } };
}
export function validOutput(over = {}) {
  return {
    requirement: { task: '整理个人笔记', desired_outcome: '有条理地管理笔记', scenario: '个人知识管理', hard_constraints: [], soft_preferences: [], missing_information: [], clarity: 'clear', clarifying_question: '' },
    candidates: [{ tool_id: 'obsidian', fit_level: 'strong', evidence_ids: ['ev-obsidian-01'], uncertainty: '未验证跨设备同步。' }],
    insufficient_reason: null,
    ...over,
  };
}

// A test-only helper that builds a valid OperationIntent IR whose required
// scopes are the supplied supported operation scopes. The production path
// never uses this helper; tests use it to stop carrying the old "model can
// omit IR" fixture assumptions after IR-05.
import { IR05_OPERATION_CUES } from '../src/ir05-raw-grammar.mjs';

function cueRegex(cue) {
  const escaped = cue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return /^[a-z0-9-]+$/i.test(cue)
    ? new RegExp(`(?:^|[^a-z0-9])${escaped}(?=$|[^a-z0-9])`, 'gi')
    : new RegExp(escaped, 'gi');
}

export function operationIntentFor(query, requiredScopes = []) {
  const candidates = [];
  for (const scope of requiredScopes) {
    for (const cue of (IR05_OPERATION_CUES[scope] || [])) {
      const re = cueRegex(cue);
      const m = re.exec(query);
      if (m) candidates.push({ scope, start: m.index, end: m.index + m[0].length, quote: m[0] });
    }
  }
  candidates.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
  const required = [];
  for (const c of candidates) {
    if (required.some((r) => c.start < r.end && r.start < c.end)) continue;
    if (required.some((r) => r.scope === c.scope)) continue;
    required.push(c);
  }
  required.sort((a, b) => a.start - b.start);
  const mentions = [];
  let cursor = 0;
  for (const r of required) {
    if (r.start > cursor) {
      const quote = query.slice(cursor, r.start);
      if (/[^\s\p{P}]/u.test(quote)) mentions.push({ start: cursor, end: r.start, quote, role: 'context', scope: null });
    }
    mentions.push({ start: r.start, end: r.end, quote: r.quote, role: 'required', scope: r.scope });
    cursor = r.end;
  }
  if (cursor < query.length) {
    const quote = query.slice(cursor);
    if (/[^\s\p{P}]/u.test(quote)) mentions.push({ start: cursor, end: query.length, quote, role: 'context', scope: null });
  }
  mentions.sort((a, b) => a.start - b.start);
  if (mentions.length > 32) throw new Error('test OperationIntent exceeds 32 mentions');
  const outMentions = mentions.map((m, i) => ({ id: `m${i + 1}`, ...m }));
  const out = { version: 1, mentions: outMentions, relations: [] };
  if (required.length > 1) {
    out.relations.push({ id: 'r1', kind: 'all_of', members: outMentions.filter((m) => m.role === 'required').map((m) => m.id) });
  }
  return out;
}

export function withOperationIntent(payload, query, requiredScopes = []) {
  const copy = structuredClone(payload);
  copy.requirement.operation_intent = operationIntentFor(query, requiredScopes);
  return copy;
}

import { OPERATION_INTENT_SUPPORTED_SCOPES } from '../../mvp2/src/operation-intent.mjs';

/** Test-only transition helper: add a valid required IR when a fixture has the
 * supported scopes needed by the new gate. It never runs in production. */
export function withValidIRForScopes(payload, query) {
  if (!payload || !payload.requirement || Object.hasOwn(payload.requirement, 'operation_intent')) return payload;
  const req = payload.requirement;
  let scopes = req.operation_scopes;
  if (!Array.isArray(scopes) && typeof req.operation_scope === 'string') scopes = [req.operation_scope];
  if (!Array.isArray(scopes) || scopes.length === 0) return payload;
  if (scopes.some((s) => typeof s !== 'string')) return payload;
  const supported = scopes.filter((s) => OPERATION_INTENT_SUPPORTED_SCOPES.includes(s));
  return withOperationIntent(payload, query, supported);
}
