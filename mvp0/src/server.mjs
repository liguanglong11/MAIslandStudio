#!/usr/bin/env node
// MAIsland MVP-0 local server entrypoint. Zero external dependencies.
import { createServer } from 'node:http';
import { openDatabase, DEFAULT_DB_PATH } from './db.mjs';
import { seedIfEmpty } from './seed.mjs';
import { createRequestHandler } from './app.mjs';
import { seedEvidenceIfEmpty } from '../../mvp1/src/evidence.mjs';
import { loadLocalEnvFile, getLlmConfig, publicLlmInfo } from '../../mvp1/src/config.mjs';
import { createProvider } from '../../mvp1/src/provider.mjs';
import { createMvp2MockProvider } from '../../mvp2/src/mock-provider.mjs';
import { matchNeed } from '../../mvp1/src/matcher.mjs';
import { resolveIr05Policy } from '../../mvp1/src/ir05-policy.mjs';
import { createGrowthService } from '../../mvp2/src/growth-service.mjs';

const port = Number(process.env.PORT || 3210);
const host = process.env.HOST || '127.0.0.1';
const dbPath = process.env.MVP0_DB_PATH || DEFAULT_DB_PATH;
const db = openDatabase(dbPath);
const seedResult = seedIfEmpty(db);
if (seedResult.seeded) console.log(`[mvp0] empty database seeded: ${JSON.stringify(seedResult.inserted)}`);
else console.log(`[mvp0] database already has data: ${JSON.stringify(seedResult.existing)}`);
const evidenceSeed = seedEvidenceIfEmpty(db);
if (evidenceSeed.seeded) console.log(`[mvp1] evidence seeded: ${evidenceSeed.inserted}`);
else console.log(`[mvp1] evidence already has data: ${evidenceSeed.existing}`);
loadLocalEnvFile();
let ir05Policy;
try { ir05Policy = resolveIr05Policy(process.env); }
catch (error) { console.error('[mvp1] IR-05 policy configuration invalid:', error.message); process.exit(1); }
const llmConfig = getLlmConfig();
const provider = createProvider(llmConfig);
const llmMeta = publicLlmInfo(llmConfig);
console.log(`[mvp1] LLM mode=${llmMeta.mode} provider=${llmMeta.provider} model=${llmMeta.model} configured=${llmConfig.configured}`);
const matchService = { meta: llmMeta, match: (query) => matchNeed({ db, provider, query, ir05Policy }) };
const growthProvider = llmConfig.mode === 'mock' ? createMvp2MockProvider() : provider;
const growthService = createGrowthService({ db, provider: growthProvider, llmInfo: llmMeta });
const server = createServer(createRequestHandler({ db, matchService, growthService }));
server.on('error', (error) => { console.error('[mvp0] server error:', error.message); try { db.close(); } catch {} process.exit(1); });
server.listen(port, host, () => {
  console.log(`[mvp0] MAIsland MVP-0 listening at http://${host}:${port}`);
  console.log(`[mvp0] DB: ${dbPath}`);
});
let closing = false;
function close() {
  if (closing) return; closing = true;
  server.close(() => { try { db.close(); } catch {} process.exit(0); });
  setTimeout(() => process.exit(0), 2000).unref();
}
process.on('SIGINT', close);
process.on('SIGTERM', close);
