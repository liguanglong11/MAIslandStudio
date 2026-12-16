#!/usr/bin/env node
// Ensure the local MVP-0 database is migrated and seeded from data/seed.json.
import { openDatabase, DEFAULT_DB_PATH } from './src/db.mjs';
import { seedIfEmpty } from './src/seed.mjs';
const db = openDatabase(process.env.MVP0_DB_PATH || DEFAULT_DB_PATH);
try {
  const result = seedIfEmpty(db);
  if (result.seeded) console.log(`✔ seeded ${JSON.stringify(result.inserted)}`);
  else console.log(`✔ seed skipped; database already has ${JSON.stringify(result.existing)}`);
  const t = Number(db.prepare('SELECT COUNT(*) AS n FROM tools').get().n);
  const o = Number(db.prepare('SELECT COUNT(*) AS n FROM opportunities').get().n);
  const r = Number(db.prepare('SELECT COUNT(*) AS n FROM tool_opportunities').get().n);
  console.log(`  counts: tools=${t}, opportunities=${o}, relations=${r}`);
  console.log(`  DB: ${process.env.MVP0_DB_PATH || DEFAULT_DB_PATH}`);
} finally { db.close(); }
