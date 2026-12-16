#!/usr/bin/env node
// Minimal CLI data import for MAIsland MVP-0.
// Usage: node mvp0/import.mjs <file.json> [--dry-run]
import fs from 'node:fs';
import path from 'node:path';
import { openDatabase, DEFAULT_DB_PATH } from './src/db.mjs';
import { importDataset } from './src/importer.mjs';
import { countTools, countOpportunities, countRelations } from './src/repository.mjs';

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log('用法: node mvp0/import.mjs <dataset.json> [--dry-run]\n\n必需结构: {"tools":[...]}；可附加 opportunities 与 relations 数组。\n任何校验错误都会导致整次导入不写入。');
  process.exit(0);
}
const dryRun = args.includes('--dry-run');
const fileArgs = args.filter((a) => !a.startsWith('--'));
if (fileArgs.length !== 1) { console.error('✖ 请提供一个 JSON 文件路径。示例: node mvp0/import.mjs data/my-tools.json'); process.exit(2); }
const file = path.resolve(process.cwd(), fileArgs[0]);
let raw;
try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); }
catch (error) { console.error(`✖ 无法读取或解析 JSON 文件 ${file}: ${error.message}`); process.exit(2); }

const db = openDatabase(process.env.MVP0_DB_PATH || DEFAULT_DB_PATH);
try {
  const result = importDataset(db, raw, { dryRun });
  if (!result.ok) {
    console.error(`✖ 导入失败：发现 ${result.errors.length} 个问题，数据库未写入。`);
    for (const e of result.errors) console.error(`  - ${e.path}: ${e.message} [${e.code}]`);
    process.exitCode = 1;
  } else if (result.dryRun) {
    console.log(`✔ dry-run 校验通过（未写入）：将新增 ${result.counts.tools} 个工具、${result.counts.opportunities} 个 Opportunity、${result.counts.relations} 条关联。`);
  } else {
    console.log(`✔ 导入成功：新增 ${result.counts.tools} 个工具、${result.counts.opportunities} 个 Opportunity、${result.counts.relations} 条关联。`);
    console.log(`  当前数据库：${countTools(db)} 个工具、${countOpportunities(db)} 个 Opportunity、${countRelations(db)} 条关联。`);
  }
} finally { db.close(); }
