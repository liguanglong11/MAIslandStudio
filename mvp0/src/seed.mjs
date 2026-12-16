// Seed the local database only when it is completely empty.
import { readSeedFile } from './db.mjs';
import { importDataset } from './importer.mjs';

export function seedIfEmpty(db, seedPath) {
  const nTools = Number(db.prepare('SELECT COUNT(*) AS n FROM tools').get().n);
  const nOpps = Number(db.prepare('SELECT COUNT(*) AS n FROM opportunities').get().n);
  if (nTools !== 0 || nOpps !== 0) return { seeded: false, existing: { tools: nTools, opportunities: nOpps } };
  const seed = readSeedFile(seedPath);
  const result = importDataset(db, seed);
  if (!result.ok) {
    const detail = result.errors.slice(0, 5).map((e) => `${e.path}: ${e.message}`).join('; ');
    throw new Error(`MVP-0 seed import failed: ${detail}`);
  }
  return { seeded: true, inserted: result.counts };
}
