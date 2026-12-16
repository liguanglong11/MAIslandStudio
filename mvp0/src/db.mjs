// MVP-0 persistence: Node's built-in SQLite, no external dependencies.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = path.resolve(THIS_DIR, '../..');
export const DEFAULT_DB_PATH = path.join(PROJECT_ROOT, '.data', 'mvp0.sqlite');
export const SEED_FILE = path.join(PROJECT_ROOT, 'mvp0', 'data', 'seed.json');

const OPPORTUNITY_EVIDENCE_LEVELS = "'public_signal','repeated_signal','user_validated','market_validated'";
const RELATION_TYPES = "'reported_issue_on_tool','potential_solution_for','verified_solution_for'";

function hasColumn(db, table, column) {
  return db.prepare(`PRAGMA table_info(${table})`).all().some((row) => row.name === column);
}

export function migrate(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS tools (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      name_key TEXT NOT NULL UNIQUE,
      summary TEXT NOT NULL,
      tool_type TEXT NOT NULL,
      use_cases_json TEXT NOT NULL CHECK (json_valid(use_cases_json)),
      category TEXT NOT NULL,
      tags_json TEXT NOT NULL CHECK (json_valid(tags_json)),
      official_url TEXT NOT NULL,
      url_key TEXT NOT NULL UNIQUE,
      source_type TEXT NOT NULL,
      source_url TEXT NOT NULL,
      source_title TEXT,
      source_link_status TEXT NOT NULL DEFAULT 'unverified'
        CHECK (source_link_status IN ('reachable', 'unverified', 'unreachable')),
      source_checked_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS opportunities (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      pain_description TEXT NOT NULL,
      audience TEXT NOT NULL,
      scenario TEXT NOT NULL,
      category TEXT NOT NULL,
      tags_json TEXT NOT NULL CHECK (json_valid(tags_json)),
      source_type TEXT NOT NULL,
      source_url TEXT NOT NULL,
      source_title TEXT,
      source_state TEXT,
      source_link_status TEXT NOT NULL DEFAULT 'unverified'
        CHECK (source_link_status IN ('reachable', 'unverified', 'unreachable')),
      source_checked_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tool_opportunities (
      tool_id TEXT NOT NULL REFERENCES tools(id) ON DELETE CASCADE,
      opportunity_id TEXT NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
      relationship_note TEXT,
      PRIMARY KEY (tool_id, opportunity_id)
    );

    CREATE INDEX IF NOT EXISTS idx_tools_category ON tools(category);
    CREATE INDEX IF NOT EXISTS idx_opportunities_category ON opportunities(category);
    CREATE INDEX IF NOT EXISTS idx_tool_opportunities_opp ON tool_opportunities(opportunity_id);
  `);

  // MVP-1 additive migration. Existing MVP-0 rows keep meaningful defaults:
  // a GitHub Issue is a public signal only; a "related tool" was the subject
  // of a reported issue, not a confirmed solution.
  if (!hasColumn(db, 'opportunities', 'evidence_level')) {
    db.exec(`ALTER TABLE opportunities ADD COLUMN evidence_level TEXT NOT NULL
      DEFAULT 'public_signal' CHECK (evidence_level IN (${OPPORTUNITY_EVIDENCE_LEVELS}))`);
  }
  if (!hasColumn(db, 'tool_opportunities', 'relation_type')) {
    db.exec(`ALTER TABLE tool_opportunities ADD COLUMN relation_type TEXT NOT NULL
      DEFAULT 'reported_issue_on_tool' CHECK (relation_type IN (${RELATION_TYPES}))`);
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS evidence (
      evidence_id TEXT PRIMARY KEY,
      tool_id TEXT REFERENCES tools(id) ON DELETE CASCADE,
      opportunity_id TEXT REFERENCES opportunities(id) ON DELETE CASCADE,
      source_url TEXT NOT NULL,
      source_title TEXT NOT NULL,
      quote TEXT NOT NULL,
      claim TEXT NOT NULL,
      source_type TEXT NOT NULL,
      verification_status TEXT NOT NULL DEFAULT 'unverified'
        CHECK (verification_status IN ('verified', 'unverified', 'needs_review')),
      verified_at TEXT,
      created_at TEXT NOT NULL,
      CHECK ((tool_id IS NOT NULL) + (opportunity_id IS NOT NULL) = 1)
    );
    CREATE INDEX IF NOT EXISTS idx_evidence_tool ON evidence(tool_id);
    CREATE INDEX IF NOT EXISTS idx_evidence_opportunity ON evidence(opportunity_id);
  `);

  // MVP-2 additive migration: extra collected metadata on official tools,
  // a reviewable candidate inbox, and candidate-level evidence drafts.
  if (!hasColumn(db, 'tools', 'repo_url')) db.exec('ALTER TABLE tools ADD COLUMN repo_url TEXT');
  if (!hasColumn(db, 'tools', 'license')) db.exec('ALTER TABLE tools ADD COLUMN license TEXT');
  if (!hasColumn(db, 'tools', 'platforms_json')) db.exec("ALTER TABLE tools ADD COLUMN platforms_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(platforms_json))");
  if (!hasColumn(db, 'tools', 'core_features_json')) db.exec("ALTER TABLE tools ADD COLUMN core_features_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(core_features_json))");
  if (!hasColumn(db, 'tools', 'pricing_note')) db.exec('ALTER TABLE tools ADD COLUMN pricing_note TEXT');
  db.exec(`
    CREATE TABLE IF NOT EXISTS tool_candidates (
      candidate_id TEXT PRIMARY KEY,
      source_kind TEXT NOT NULL CHECK (source_kind IN ('official_website', 'github_repo')),
      source_url TEXT NOT NULL,
      source_title TEXT,
      source_http_status INTEGER,
      fetched_at TEXT NOT NULL,
      source_content_sha256 TEXT,
      raw_snapshot_json TEXT NOT NULL CHECK (json_valid(raw_snapshot_json)),
      proposed_json TEXT NOT NULL CHECK (json_valid(proposed_json)),
      status TEXT NOT NULL DEFAULT 'pending_review'
        CHECK (status IN ('pending_review', 'approved', 'rejected', 'merged')),
      created_at TEXT NOT NULL,
      reviewed_at TEXT,
      review_note TEXT,
      approved_tool_id TEXT REFERENCES tools(id),
      duplicate_of_tool_id TEXT REFERENCES tools(id),
      duplicate_of_candidate_id TEXT REFERENCES tool_candidates(candidate_id),
      duplicate_reason TEXT,
      last_check_at TEXT,
      last_check_status TEXT,
      last_check_message TEXT,
      merged_at TEXT,
      merged_into_tool_id TEXT REFERENCES tools(id)
    );
    CREATE INDEX IF NOT EXISTS idx_tool_candidates_status ON tool_candidates(status);
    CREATE INDEX IF NOT EXISTS idx_tool_candidates_source_url ON tool_candidates(source_url);

    CREATE TABLE IF NOT EXISTS candidate_evidence (
      evidence_id TEXT PRIMARY KEY,
      candidate_id TEXT NOT NULL REFERENCES tool_candidates(candidate_id) ON DELETE CASCADE,
      source_url TEXT NOT NULL,
      source_title TEXT NOT NULL,
      quote TEXT NOT NULL,
      claim TEXT NOT NULL,
      source_type TEXT NOT NULL,
      verification_status TEXT NOT NULL DEFAULT 'unverified'
        CHECK (verification_status IN ('verified', 'unverified', 'failed')),
      verification_note TEXT,
      verified_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_candidate_evidence_candidate ON candidate_evidence(candidate_id);

    CREATE TABLE IF NOT EXISTS ingest_attempts (
      attempt_id INTEGER PRIMARY KEY AUTOINCREMENT,
      operation TEXT NOT NULL,
      input TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('success', 'failed')),
      http_status INTEGER,
      message TEXT,
      candidate_id TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_ingest_attempts_created ON ingest_attempts(created_at);

    CREATE TABLE IF NOT EXISTS candidate_events (
      event_id INTEGER PRIMARY KEY AUTOINCREMENT,
      candidate_id TEXT NOT NULL REFERENCES tool_candidates(candidate_id) ON DELETE CASCADE,
      event TEXT NOT NULL,
      detail TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_candidate_events_candidate ON candidate_events(candidate_id);
  `);

  // Minimal "merge into an existing tool" support. SQLite cannot alter a
  // CHECK constraint in place, so an older candidate table is rebuilt with a
  // superset of the same columns. Foreign-key checks are restored in finally.
  let candidateSql = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='tool_candidates'").get()?.sql || '';
  if (candidateSql && !candidateSql.includes("'merged'")) {
    const oldColumns = db.prepare('PRAGMA table_info(tool_candidates)').all().map((row) => row.name);
    const copyColumns = oldColumns.map((name) => `"${name}"`).join(', ');
    const previousForeignKeys = db.prepare('PRAGMA foreign_keys').get().foreign_keys;
    db.exec('PRAGMA foreign_keys = OFF');
    try {
      db.exec('BEGIN IMMEDIATE');
      db.exec(`
        DROP TABLE IF EXISTS tool_candidates_mvp2_merge;
        CREATE TABLE tool_candidates_mvp2_merge (
          candidate_id TEXT PRIMARY KEY,
          source_kind TEXT NOT NULL CHECK (source_kind IN ('official_website', 'github_repo')),
          source_url TEXT NOT NULL,
          source_title TEXT,
          source_http_status INTEGER,
          fetched_at TEXT NOT NULL,
          source_content_sha256 TEXT,
          raw_snapshot_json TEXT NOT NULL CHECK (json_valid(raw_snapshot_json)),
          proposed_json TEXT NOT NULL CHECK (json_valid(proposed_json)),
          status TEXT NOT NULL DEFAULT 'pending_review'
            CHECK (status IN ('pending_review', 'approved', 'rejected', 'merged')),
          created_at TEXT NOT NULL,
          reviewed_at TEXT,
          review_note TEXT,
          approved_tool_id TEXT REFERENCES tools(id),
          duplicate_of_tool_id TEXT REFERENCES tools(id),
          duplicate_of_candidate_id TEXT REFERENCES tool_candidates(candidate_id),
          duplicate_reason TEXT,
          last_check_at TEXT,
          last_check_status TEXT,
          last_check_message TEXT,
          merged_at TEXT,
          merged_into_tool_id TEXT REFERENCES tools(id)
        );
        INSERT INTO tool_candidates_mvp2_merge (${copyColumns})
          SELECT ${copyColumns} FROM tool_candidates;
        DROP TABLE tool_candidates;
        ALTER TABLE tool_candidates_mvp2_merge RENAME TO tool_candidates;
        CREATE INDEX IF NOT EXISTS idx_tool_candidates_status ON tool_candidates(status);
        CREATE INDEX IF NOT EXISTS idx_tool_candidates_source_url ON tool_candidates(source_url);
      `);
      db.exec('COMMIT');
    } catch (error) {
      try { db.exec('ROLLBACK'); } catch { /* keep the original error */ }
      throw error;
    } finally {
      db.exec(`PRAGMA foreign_keys = ${previousForeignKeys ? 'ON' : 'OFF'}`);
    }
    candidateSql = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='tool_candidates'").get()?.sql || '';
  }
  if (!hasColumn(db, 'tool_candidates', 'merged_at')) db.exec('ALTER TABLE tool_candidates ADD COLUMN merged_at TEXT');
  if (!hasColumn(db, 'tool_candidates', 'merged_into_tool_id')) db.exec('ALTER TABLE tool_candidates ADD COLUMN merged_into_tool_id TEXT REFERENCES tools(id)');
}

/** Open (and migrate) a local SQLite database. ':memory:' is supported for tests. */
export function openDatabase(dbPath = DEFAULT_DB_PATH) {
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  if (dbPath !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
  migrate(db);
  return db;
}

export function readSeedFile(seedPath = SEED_FILE) {
  return JSON.parse(fs.readFileSync(seedPath, 'utf8'));
}
