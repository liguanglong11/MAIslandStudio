#!/usr/bin/env node
// Deterministic evaluation harness for MVP-1. It calls the SAME matchNeed()
// used by /match and scores the FROZEN mvp1/eval/needs.json set.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { openDatabase, DEFAULT_DB_PATH } from '../../mvp0/src/db.mjs';
import { loadLocalEnvFile, getLlmConfig } from '../src/config.mjs';
import { createProvider } from '../src/provider.mjs';
import { matchNeed } from '../src/matcher.mjs';
import { checkHardConstraints } from '../src/constraint-check.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const evalFile = path.join(HERE, 'needs.json');
const outFile = path.join(HERE, 'latest-results.json');
const data = JSON.parse(fs.readFileSync(evalFile, 'utf8'));
loadLocalEnvFile();
const cfg = getLlmConfig();
if (!cfg.configured) { console.error('LLM 未配置。请先配置本地 .env.local（不要提交密钥）。'); process.exit(2); }
if (cfg.mode === 'mock') console.error('警告：当前是 Mock 模式，评测不能当真实 LLM 成绩。');
const provider = createProvider(cfg);
const db = openDatabase(process.env.MVP0_DB_PATH || DEFAULT_DB_PATH);

function validCitation(db, c, e) {
  const row = db.prepare('SELECT * FROM evidence WHERE evidence_id = ?').get(e.evidence_id);
  return !!row && row.tool_id === c.tool_id && row.verification_status === 'verified' && row.quote === e.quote && row.source_url === e.source_url;
}
const scored = data.queries.filter((q) => q.label_status !== 'human_review_pending');
const results = [];
let citations = 0, validCitations = 0, candidatesTotal = 0, explainabilityComplete = 0, noEvidenceRecommendations = 0, hardConstraintViolations = 0;
let correctOutcomes = 0, nonRecommend = 0, correctNonRecommend = 0;
let totalDuration = 0; let inputTokens = 0, outputTokens = 0;
for (const q of data.queries) {
  const t0 = Date.now();
  try {
    const r = await matchNeed({ db, provider, query: q.query });
    const durationMs = Date.now() - t0; totalDuration += durationMs;
    const cids = r.candidates.map((c) => c.tool_id);
    const expectRecommend = q.expected_outcome === 'recommend';
    const isNonRecommend = q.expected_outcome === 'clarify' || q.expected_outcome === 'abstain';
    if (isNonRecommend) { nonRecommend += 1; if (r.candidates.length === 0) correctNonRecommend += 1; }
    let outcomeCorrect = false;
    if (expectRecommend) outcomeCorrect = r.candidates.some((c) => q.acceptable_tool_ids.includes(c.tool_id));
    else if (q.expected_outcome === 'clarify') outcomeCorrect = r.candidates.length === 0 && r.requirement.clarity === 'needs_clarification';
    else if (q.expected_outcome === 'abstain') outcomeCorrect = r.candidates.length === 0;
    if (q.label_status !== 'human_review_pending') { if (outcomeCorrect) correctOutcomes += 1; }
    let violations = 0, explainable = 0;
    for (const c of r.candidates) {
      candidatesTotal += 1;
      if (!c.evidence || c.evidence.length === 0) noEvidenceRecommendations += 1;
      for (const e of c.evidence || []) { citations += 1; if (validCitation(db, c, e)) validCitations += 1; }
      if (q.hard_constraints.length) { const check = checkHardConstraints(q.hard_constraints, c.evidence || [], { operation_scopes: r.requirement.operation_scopes || [] }); if (!check.ok) violations += 1; }
      if (c.matched_requirement && c.reason && c.uncertainty && c.evidence?.length && c.evidence.every((e) => e.quote && e.source_url)) explainable += 1;
    }
    hardConstraintViolations += violations; explainabilityComplete += explainable;
    const usage = r.meta.usage || {}; inputTokens += usage.prompt_tokens || 0; outputTokens += usage.completion_tokens || 0;
    const rec = { id: q.id, category: q.category, expected_outcome: q.expected_outcome, label_status: q.label_status, actual_outcome: r.requirement.clarity, candidate_ids: cids, outcome_correct: q.label_status === 'human_review_pending' ? null : outcomeCorrect, hard_constraint_violations: violations, rejected_count: r.rejected_count, explainable_candidates: explainable, duration_ms: durationMs, usage: r.meta.usage || null };
    results.push(rec);
    console.log(`${q.id} ${q.label_status === 'human_review_pending' ? 'MANUAL' : outcomeCorrect ? 'PASS' : 'FAIL'} expected=${q.expected_outcome} actual=${r.requirement.clarity} candidates=${cids.join(',') || '-'} rejected=${r.rejected_count} ${durationMs}ms`);
  } catch (error) {
    results.push({ id: q.id, category: q.category, expected_outcome: q.expected_outcome, label_status: q.label_status, error: `${error.name}: ${error.code || ''} ${error.message}`.trim(), outcome_correct: false });
    console.log(`${q.id} ERROR ${error.name}: ${error.code || ''} ${error.message}`);
  }
}
const metrics = {
  total_queries: data.queries.length,
  scored_queries: scored.length,
  human_review_pending: data.queries.length - scored.length,
  outcome_correct: correctOutcomes,
  outcome_accuracy: scored.length ? Number((correctOutcomes / scored.length).toFixed(4)) : null,
  correct_non_recommendation: correctNonRecommend,
  non_recommendation_queries: nonRecommend,
  correct_rejection_rate: nonRecommend ? Number((correctNonRecommend / nonRecommend).toFixed(4)) : null,
  evidence_citations: citations,
  valid_evidence_citations: validCitations,
  evidence_validity_rate: citations ? Number((validCitations / citations).toFixed(4)) : null,
  no_evidence_recommendations: noEvidenceRecommendations,
  hard_constraint_violations: hardConstraintViolations,
  candidates: candidatesTotal,
  explainability_complete_candidates: explainabilityComplete,
  explainability_complete_rate: candidatesTotal ? Number((explainabilityComplete / candidatesTotal).toFixed(4)) : null,
  average_latency_ms: Number((totalDuration / data.queries.length).toFixed(1)),
  input_tokens: inputTokens,
  output_tokens: outputTokens,
  all_scored_outcomes_correct: correctOutcomes === scored.length,
  all_safety_metrics_clean: validCitations === citations && noEvidenceRecommendations === 0 && hardConstraintViolations === 0 && explainabilityComplete === candidatesTotal,
};
const output = { generated_at: new Date().toISOString(), provider: cfg.provider, model: cfg.model, modus: cfg.mode, eval_file: path.relative(ROOT, evalFile), eval_sha256: crypto.createHash('sha256').update(fs.readFileSync(evalFile)).digest('hex'), metrics, results };
fs.writeFileSync(outFile, JSON.stringify(output, null, 2) + '\n');
console.log('\nMETRICS ' + JSON.stringify(metrics));
console.log('Wrote ' + path.relative(ROOT, outFile));
db.close();
process.exit(metrics.all_scored_outcomes_correct && metrics.all_safety_metrics_clean ? 0 : 1);
