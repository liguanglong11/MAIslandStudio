import EmbeddedPostgres from 'embedded-postgres';
import pg from 'pg';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';

const PORT = 55433, HOST = '127.0.0.1', DB = 'poc1db';
const TOTAL = 600, BATCHES = 12, BATCH_SIZE = 50, WARMUP = 60;
const K = 60, CAND = 50, TRGM_T = 0.45, STMT_TIMEOUT = 2000, WD = 2500, SETTLE = 1000;
const EV = '../../evidence/poc-1';

const stats = { success: 0, sql_error: 0, conn_error: 0, timeout: 0, late_acq: 0, late_rej: 0, leaked: 0, watchdog: 0 };
const lat = [];
let leakedFlag = false;

// ---------- 分词 ----------
function runs(text) {
  const s = text.normalize('NFKC').toLowerCase();
  const out = []; let cur = '', cls = '';
  const kind = ch => {
    const c = ch.codePointAt(0);
    if (c >= 0x4e00 && c <= 0x9fff) return 'cjk';
    if (/[a-z0-9]/.test(ch)) return 'alnum';
    return 'sep';
  };
  for (const ch of s) {
    const k = kind(ch);
    if (k === 'sep') { if (cur) out.push(cur); cur = ''; cls = ''; continue; }
    if (k !== cls && cur) { out.push(cur); cur = ''; }
    cur += ch; cls = k;
  }
  if (cur) out.push(cur);
  return out;
}
function tokenize(text) {
  const toks = [];
  for (const r of runs(text)) {
    if (/^[a-z0-9]+$/.test(r)) { if (r.length <= 32) toks.push(r); }
    else { const cs = [...r]; if (cs.length === 1) toks.push(cs[0]); else for (let i = 0; i < cs.length - 1; i++) toks.push(cs[i] + cs[i + 1]); }
  }
  return [...new Set(toks)];
}
const normText = t => runs(t).join(' ');

// ---------- 语料 ----------
const CATS = [
  { id: 'IMG-BG', label: '图片', gold: [
    ['图片去背景 · 人像抠图', '上传照片后自动去掉背景，只保留人物主体，边缘发丝处理自然。', ['抠图','背景移除','去背','透明背景','image background remover','background removal'], ['图片','抠图','背景','设计','人像']],
    ['图片去背景 · 商品抠图', '电商商品图去背景，输出透明 PNG，可加白底与阴影，保留商品主体。', ['抠图','背景移除','白底图','商品图','image background remover'], ['图片','抠图','背景','电商','商品']],
    ['图片去背景 · 批量接口', '提供批量去背景 API，一次处理多张图片并返回抠图结果，适合在线集成。', ['批量抠图','背景移除 API','去背','image background remover'], ['图片','抠图','背景','API','批量']],
  ]},
  { id: 'OCR', label: '文档', gold: [
    ['图片转文字 OCR · 通用文档', '上传照片或截图，识别中英文文字并导出可编辑文本，支持扫描件。', ['OCR','文字识别','扫描件识别','图片转文字','image to text','pdf to text'], ['图片','文字','识别','OCR','扫描']],
    ['图片转文字 OCR · 表格识别', '识别表格结构与单元格，把图片中的表格转成可编辑 Excel。', ['表格识别','OCR','图片转文字','表格提取'], ['图片','文字','OCR','表格','识别']],
    ['图片转文字 OCR · 手写体', '扫描纸质文件后识别为可编辑文字，支持手写笔记与批量图片。', ['手写识别','OCR','文字识别','手写体'], ['图片','文字','OCR','手写','识别','扫描','纸质文件']],
  ]},
  { id: 'ASR', label: '音频', gold: [
    ['语音转文字 · 会议记录', '上传录音，把录音内容整理成文字稿，支持说话人分离与时间戳。', ['语音识别','录音转文字','转写','ASR','speech to text','transcription'], ['语音','录音','文字','会议','转写']],
    ['语音转文字 · 访谈整理', '访谈录音转写并分段，导出 Word，保留问答结构。', ['访谈转写','录音转文字','语音识别','ASR'], ['语音','录音','文字','访谈','转写']],
    ['语音转文字 · 批量音频', '批量处理音频文件，输出带时间轴的文本，支持多种格式。', ['批量转写','语音识别','录音转文字','ASR'], ['语音','录音','文字','批量','转写']],
  ]},
  { id: 'SUB', label: '视频', gold: [
    ['视频自动生成字幕 · 短视频', '上传视频，自动识别语音并生成字幕文件，支持导出 SRT。', ['字幕生成','自动字幕','视频转字幕','SRT','subtitle generator'], ['视频','字幕','语音','SRT','剪辑']],
    ['视频自动生成字幕 · 长视频', '长视频分段时间轴对齐，自动生成字幕后可手动校对。', ['长视频字幕','自动字幕','SRT','subtitle generator'], ['视频','字幕','长视频','时间轴']],
    ['视频自动生成字幕 · 多语言', '生成中英双语字幕，支持批量导出与样式调整。', ['双语字幕','自动字幕','subtitle generator','video subtitle'], ['视频','字幕','多语言','批量']],
  ]},
  { id: 'PDF', label: '文档', gold: [
    ['PDF 转 Word · 版式还原', '把 PDF 文件转成可编辑文档，保留表格与图片版式，输出 docx。', ['PDF转换','文档转换','pdf to word','可编辑文档'], ['PDF','Word','转换','文档','版式']],
    ['PDF 转 Word · 扫描件', '扫描版 PDF 先识别文字再转成可编辑的 Word 文档，转换后内容可以修改。', ['扫描件转换','pdf to word','PDF转换','OCR'], ['PDF','Word','扫描件','转换','文档','可修改']],
    ['PDF 转 Word · 批量转换', '将 PDF 文件转换为可以修改与编辑的文档，批量处理并支持压缩包导出。', ['批量转换','pdf to word','文档转换'], ['PDF','Word','批量','转换','文档','文件','修改']],
  ]},
  { id: 'PPT', label: '演示', gold: [
    ['AI PPT 生成 · 大纲成稿', '根据文字描述或大纲快速生成演示文稿，自动排版并套用模板。', ['AI做PPT','演示文稿生成','幻灯片生成','PPT生成','ai presentation'], ['PPT','演示文稿','AI','大纲','模板']],
    ['AI PPT 生成 · 文档提炼', '根据文字描述快速生成结构化演示文稿，上传文档提炼要点后继续编辑。', ['文档生成PPT','演示文稿生成','PPT生成','ai presentation'], ['PPT','演示文稿','文档','提炼','文字描述','快速']],
    ['AI PPT 生成 · 模板套用', '根据文字描述快速套用模板，生成可编辑幻灯片。', ['模板生成PPT','幻灯片生成','PPT生成'], ['PPT','模板','幻灯片','生成','文字描述','快速']],
  ]},
  { id: 'SUM', label: '文本', gold: [
    ['长文本摘要 · 文章提炼', '快速提炼一篇文章的核心内容，输出结构化摘要与要点列表。', ['文本摘要','文章总结','要点提取','summarize','summary'], ['摘要','总结','长文本','提炼','要点']],
    ['长文本摘要 · 报告精简', '快速提炼长文章与报告的核心内容，分段摘要并合并，保留关键数据。', ['报告摘要','文本摘要','要点提取','summary'], ['摘要','报告','长文本','精简','文章','核心内容','快速']],
    ['长文本摘要 · 批量文档', '批量快速提炼多篇文章的核心内容，生成摘要列表并可导出。', ['批量摘要','文本摘要','summarize'], ['摘要','批量','文档','总结','文章','核心内容','快速']],
  ]},
  { id: 'SHEET', label: '表格', gold: [
    ['Excel 删除重复数据 · 单表', '在表格中找出重复出现的记录并删除，保留唯一行。', ['表格去重','Excel去重','重复数据','deduplicate','excel duplicate'], ['Excel','表格','去重','重复','数据']],
    ['Excel 删除重复数据 · 多列判重', '按多列组合判断重复记录，支持标记与导出结果。', ['多列去重','Excel去重','重复数据','deduplicate'], ['Excel','表格','去重','多列']],
    ['Excel 删除重复数据 · 批量工作簿', '批量处理多个工作簿，统一去重规则并输出清理结果。', ['批量去重','表格去重','excel duplicate'], ['Excel','表格','批量','去重']],
  ]},
  { id: 'UPSCALE', label: '图片', gold: [
    ['图片高清放大 · 人像修复', '让模糊的小图片变得清楚，放大后保持细节与清晰度。', ['图片放大','AI放大','超分辨率','upscaler','image upscale'], ['图片','放大','高清','修复','超分']],
    ['图片高清放大 · 老照片', '让模糊的老照片变得清楚，修复并放大，增强面部细节。', ['老照片修复','图片放大','超分辨率','upscaler'], ['图片','放大','老照片','修复','模糊','清楚']],
    ['图片高清放大 · 批量处理', '批量让模糊的小图片变得清楚，放大输出高清版本并保持比例。', ['批量放大','图片放大','image upscale'], ['图片','放大','批量','高清','模糊','清楚']],
  ]},
  { id: 'TRANS', label: '翻译', gold: [
    ['中英文翻译 · 文档', '将一段外语内容转换成中文，保留术语与文档格式。', ['翻译','中英互译','文档翻译','translate','translation'], ['翻译','中文','英文','文档','互译']],
    ['中英文翻译 · 网页', '将一段外语内容转换成中文，网页对照翻译并保持术语一致。', ['网页翻译','中英互译','translate'], ['翻译','网页','中英','对照','外语','中文','转换']],
    ['中英文翻译 · 批量文本', '批量将外语内容转换成中文，支持术语表与结果导出。', ['批量翻译','文本翻译','translation'], ['翻译','批量','文本','术语','外语','中文','转换']],
  ]},
];
const DISTRACT = ['图片压缩','图片裁剪','格式转换','文件压缩','批量重命名','水印添加','文件加密','云盘同步','笔记整理','待办管理','截图工具','录屏工具','思维导图','流程图','白板协作','团队日历','邮件模板','表单收集','数据可视化','报表生成','自动化脚本','文档合并','文档拆分','文字校对','表格转换','数据清洗','任务看板'];

const docs = [];
for (const cat of CATS) {
  cat.gold.forEach(([title, summary, aliases, tags], i) => {
    docs.push({ id: `${cat.id}-0${i + 1}`, cat: cat.id, title, summary, aliases, tags });
  });
  for (let i = 0; i < 27; i++) {
    const name = DISTRACT[i];
    docs.push({ id: `D-${cat.id}-${String(i + 1).padStart(2, '0')}`, cat: cat.id,
      title: `${name}（${cat.label}场景）`, summary: `一款用于${name}的工具，支持常见${cat.label}处理与批量操作。`,
      aliases: [name], tags: [cat.label, '工具', name] });
  }
}

// ---------- 查询 ----------
const QUERIES = [
  ['E01','exact','图片去背景',['IMG-BG-01','IMG-BG-02','IMG-BG-03']],
  ['E02','exact','图片转文字 OCR',['OCR-01','OCR-02','OCR-03']],
  ['E03','exact','语音转文字',['ASR-01','ASR-02','ASR-03']],
  ['E04','exact','视频自动生成字幕',['SUB-01','SUB-02','SUB-03']],
  ['E05','exact','PDF 转 Word',['PDF-01','PDF-02','PDF-03']],
  ['E06','exact','AI PPT 生成',['PPT-01','PPT-02','PPT-03']],
  ['E07','exact','长文本摘要',['SUM-01','SUM-02','SUM-03']],
  ['E08','exact','Excel 删除重复数据',['SHEET-01','SHEET-02','SHEET-03']],
  ['E09','exact','图片高清放大',['UPSCALE-01','UPSCALE-02','UPSCALE-03']],
  ['E10','exact','中英文翻译',['TRANS-01','TRANS-02','TRANS-03']],
  ['S01','synonym','把照片背景去掉，只留下主体',['IMG-BG-01','IMG-BG-02','IMG-BG-03']],
  ['S02','synonym','把纸质文件扫描成可以编辑的文字',['OCR-01','OCR-02','OCR-03']],
  ['S03','synonym','把录音内容整理成文字稿',['ASR-01','ASR-02','ASR-03']],
  ['S04','synonym','给视频自动配上文字说明',['SUB-01','SUB-02','SUB-03']],
  ['S05','synonym','把 PDF 文件变成可以修改的文档',['PDF-01','PDF-02','PDF-03']],
  ['S06','synonym','根据文字描述快速做一份演示文稿',['PPT-01','PPT-02','PPT-03']],
  ['S07','synonym','快速提炼一篇文章的核心内容',['SUM-01','SUM-02','SUM-03']],
  ['S08','synonym','找出表格中重复出现的记录',['SHEET-01','SHEET-02','SHEET-03']],
  ['S09','synonym','让模糊的小图片变得清楚',['UPSCALE-01','UPSCALE-02','UPSCALE-03']],
  ['S10','synonym','将一段外语内容转换成中文',['TRANS-01','TRANS-02','TRANS-03']],
  ['T01','typo','图片去背影',['IMG-BG-01','IMG-BG-02','IMG-BG-03']],
  ['T02','typo','PDF 转 Word 文挡',['PDF-01','PDF-02','PDF-03']],
  ['T03','typo','语音转文子',['ASR-01','ASR-02','ASR-03']],
  ['T04','typo','视频自动生成字暮',['SUB-01','SUB-02','SUB-03']],
  ['T05','typo','图片高清放大变清淅',['UPSCALE-01','UPSCALE-02','UPSCALE-03']],
  ['M01','mixed','image background remover 在线抠图',['IMG-BG-01','IMG-BG-02','IMG-BG-03']],
  ['M02','mixed','PDF to Word 文档转换',['PDF-01','PDF-02','PDF-03']],
  ['M03','mixed','AI speech to text 录音转文字',['ASR-01','ASR-02','ASR-03']],
  ['M04','mixed','video subtitle generator 自动字幕',['SUB-01','SUB-02','SUB-03']],
  ['M05','mixed','image upscaler 图片高清修复',['UPSCALE-01','UPSCALE-02','UPSCALE-03']],
].map(([id, cat, text, expected]) => ({ id, cat, text, expected }));

// ---------- 检索 ----------
async function ftsRows(client, qtext, mode) {
  const toks = tokenize(qtext);
  if (!toks.length) return { toks, rows: [] };
  const s = mode === 'or' ? toks.join(' | ') : toks.join(' ');
  const fn = mode === 'or' ? "to_tsquery('simple', $1)" : "plainto_tsquery('simple', $1)";
  const r = await client.query(
    `SELECT id, ts_rank_cd(search_tsv, q, 32) AS s FROM poc_tools, ${fn} AS q WHERE search_tsv @@ q ORDER BY s DESC, id ASC LIMIT ${CAND}`, [s]);
  return { toks, rows: r.rows };
}
async function trgmRows(client, qtext) {
  const q = normText(qtext);
  const r = await client.query(
    `SELECT id, word_similarity($1, raw_text) AS s FROM poc_tools WHERE $1 <% raw_text ORDER BY s DESC, id ASC LIMIT ${CAND}`, [q]);
  return r.rows;
}
function rrf(fts, trgm) {
  const m = new Map();
  fts.forEach((r, i) => m.set(r.id, { id: r.id, fts_rank: i + 1, fts: +r.s, trgm: 0, trgm_rank: null, rrf: 1 / (K + i + 1) }));
  trgm.forEach((r, i) => {
    const e = m.get(r.id) || { id: r.id, fts_rank: null, fts: 0, trgm: 0, trgm_rank: null, rrf: 0 };
    e.trgm = +r.s; e.trgm_rank = i + 1; e.rrf += 1 / (K + i + 1); m.set(r.id, e);
  });
  return [...m.values()].sort((a, b) => b.rrf - a.rrf || b.fts - a.fts || b.trgm - a.trgm || (a.id < b.id ? -1 : 1));
}
async function search(client, qtext, mode = 'or') {
  await client.query('BEGIN');
  try {
    await client.query(`SET LOCAL pg_trgm.word_similarity_threshold = ${TRGM_T}`);
    const f = await ftsRows(client, qtext, mode);
    const t = await trgmRows(client, qtext);
    await client.query('COMMIT');
    const merged = rrf(f.rows, t);
    return { tokens: f.toks, orTs: f.toks.join(' | '), andTs: f.toks.join(' '), top: merged.slice(0, 5) };
  } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; }
}

// ---------- 主流程 ----------
const pgdb = new EmbeddedPostgres({ databaseDir: './data', port: PORT, user: 'postgres', password: 'poc1localpw', authMethod: 'scram-sha-256', persistent: true, autoRehydrateSymlinks: true, postgresFlags: ['-c','listen_addresses=127.0.0.1','-c','max_connections=100','-c','shared_buffers=128MB'], onLog: () => {}, onError: () => {} });
const t0 = Date.now();
const out = { steps: [], params: {}, metrics: {}, concurrency: {}, env: {}, files: {}, timings: {} };
const log = m => { console.log(m); out.steps.push({ t: Date.now() - t0, m }); };
let pool;

try {
  await pgdb.initialise(); log('initdb ok');
  await pgdb.start(); log('pg started');
  const admin = pgdb.getPgClient('postgres'); await admin.connect();
  await admin.query(`CREATE DATABASE ${DB}`); await admin.end(); log('db created');

  pool = new pg.Pool({ host: HOST, port: PORT, user: 'postgres', password: 'poc1localpw', database: DB, max: 50, connectionTimeoutMillis: 2000, statement_timeout: STMT_TIMEOUT, idleTimeoutMillis: 10000 });
  pool.on('error', () => {});
  const c0 = await pool.connect();
  await c0.query('CREATE EXTENSION pg_trgm');
  await c0.query('CREATE TABLE poc_tools (id text PRIMARY KEY, category text NOT NULL, title text NOT NULL, aliases text[] NOT NULL, tags text[] NOT NULL, summary text NOT NULL, raw_text text NOT NULL, search_tsv tsvector NOT NULL)');
  for (const d of docs) {
    const st = [d.title, ...d.aliases, ...d.tags, d.summary].join(' ');
    const tsv = tokenize(st).join(' ');
    await c0.query('INSERT INTO poc_tools VALUES ($1,$2,$3,$4,$5,$6,$7,to_tsvector($8,$9))',
      [d.id, d.cat, d.title, d.aliases, d.tags, d.summary, normText(st), 'simple', tsv]);
  }
  await c0.query('CREATE INDEX ix_tsv ON poc_tools USING GIN (search_tsv)');
  await c0.query('CREATE INDEX ix_trgm ON poc_tools USING GIN (raw_text gin_trgm_ops)');
  c0.release(); log('corpus + indexes ok');

  // 评测：OR / AND
  const evaluate = async (mode) => {
    const rows = [];
    for (const q of QUERIES) {
      const c = await pool.connect();
      if (!c.__errHooked) { c.on('error', () => {}); c.__errHooked = true; }
      const res = await search(c, q.text, mode);
      c.release();
      const top5 = res.top.map(x => x.id);
      const hits = top5.filter(id => q.expected.includes(id)).length;
      rows.push({ ...q, top5, hits, p5: hits / 5, r5: hits / q.expected.length, tokens: res.tokens, orTs: res.orTs, andTs: res.andTs });
    }
    return rows;
  };
  const orRows = await evaluate('or');
  const andRows = await evaluate('and');
  log('evaluation done');

  // 预热 60
  for (let i = 0; i < WARMUP; i++) {
    const c = await pool.connect(); await search(c, QUERIES[i % 30].text, 'or'); c.release();
  }
  log('warmup done');

  // 并发 600
  const perRequest = [];
  const runOne = async (n) => {
    const q = QUERIES[n % 30];
    const batch = Math.floor(n / BATCH_SIZE) + 1;
    const slot = n % BATCH_SIZE;
    const rid = `B${String(batch).padStart(2, '0')}-S${String(slot).padStart(2, '0')}`;
    const start = performance.now();
    let client = null, acquired = false, timedOut = false;
    const acq = pool.connect();
    const acqTimer = setTimeout(() => { timedOut = true; }, 5000);
    acq.then(c => { if (timedOut) { c.release(true); stats.late_acq++; } else { client = c; acquired = true; } }).catch(() => { stats.late_rej++; });
    try {
      client = await Promise.race([acq, new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error('acquire timeout'), { kind: 'conn' })), 5000))]);
      clearTimeout(acqTimer);
      if (timedOut) { client.release(true); stats.late_acq++; throw Object.assign(new Error('late acquire'), { kind: 'conn' }); }
      acquired = true;
      if (!client.__errHooked) { client.on('error', () => {}); client.__errHooked = true; }
      let wdFired = false;
      const wd = setTimeout(() => { wdFired = true; stats.watchdog++; try { client.connection.stream.destroy(new Error('watchdog')); } catch {} }, WD);
      const p = search(client, q.text, 'or');
      const raced = await Promise.race([
        p.then(() => 'ok').catch(() => 'err'),
        new Promise(r => setTimeout(() => r('leak'), SETTLE)),
      ]);
      clearTimeout(wd);
      if (raced === 'leak') { leakedFlag = true; stats.leaked++; try { client.release(true); } catch {} throw Object.assign(new Error('leaked'), { kind: 'leak' }); }
      if (wdFired) { stats.timeout++; client.release(true); return { rid, q: q.id, batch, slot, status: 'timeout', ms: performance.now() - start, watchdog: true }; }
      await p; // ensure settled / surface error
      client.release(); stats.success++;
      const ms = performance.now() - start; lat.push(ms);
      const res = await p;
      return { rid, q: q.id, batch, slot, status: 'success', ms, top5: res.top.map(x => x.id) };
    } catch (e) {
      const kind = e && e.kind;
      if (kind === 'leak') throw e;
      if (kind === 'conn' || e.code === 'ECONNREFUSED' || e.code === 'ECONNRESET' || /Connection terminated|timeout expired/.test(String(e.message))) { stats.conn_error++; }
      else if (String(e.code) === '57014') { stats.timeout++; }
      else { stats.sql_error++; }
      try { client?.release(true); } catch {}
      return { rid, q: q.id, batch, slot, status: kind || 'error', ms: performance.now() - start, err: String(e.code || e.message).slice(0, 80) };
    }
  };

  for (let b = 1; b <= BATCHES; b++) {
    const ps = [];
    for (let k = 0; k < BATCH_SIZE; k++) ps.push(runOne((b - 1) * BATCH_SIZE + k));
    const settled = await Promise.allSettled(ps);
    for (const s of settled) { if (s.status === 'fulfilled') perRequest.push(s.value); }
    if (leakedFlag) { log(`leaked at batch ${b}; aborting`); break; }
  }
  log('concurrency done');

  // 指标
  const macro = rows => rows.reduce((a, r) => a + r.p5, 0) / rows.length;
  const macroR = rows => rows.reduce((a, r) => a + r.r5, 0) / rows.length;
  const byCat = (rows, c) => { const x = rows.filter(r => r.cat === c); return x.length ? macro(x) : null; };
  const byCatR = (rows, c) => { const x = rows.filter(r => r.cat === c); return x.length ? macroR(x) : null; };
  lat.sort((a, b) => a - b);
  const pct = p => lat.length ? lat[Math.min(lat.length - 1, Math.ceil(p * lat.length) - 1)] : null;
  const total = stats.success + stats.sql_error + stats.conn_error + stats.timeout;
  out.metrics = {
    P5_or: +macro(orRows).toFixed(4), R5_or: +macroR(orRows).toFixed(4),
    P5_and: +macro(andRows).toFixed(4), R5_and: +macroR(andRows).toFixed(4),
    P5_or_by_cat: Object.fromEntries(['exact','synonym','typo','mixed'].map(c => [c, byCat(orRows, c) && +byCat(orRows, c).toFixed(4)])),
    R5_or_by_cat: Object.fromEntries(['exact','synonym','typo','mixed'].map(c => [c, byCatR(orRows, c) && +byCatR(orRows, c).toFixed(4)])),
  };
  out.concurrency = { total, ...stats, error_rate: +((stats.sql_error + stats.conn_error + stats.timeout) / Math.max(total, 1)).toFixed(4),
    p50: pct(0.5) && +pct(0.5).toFixed(1), p95: pct(0.95) && +pct(0.95).toFixed(1), p99: pct(0.99) && +pct(0.99).toFixed(1) };
  out.timings = { total_ms: Date.now() - t0 };
  out.params = { PORT, TOTAL, BATCHES, BATCH_SIZE, WARMUP, K, CAND, TRGM_T, STMT_TIMEOUT, WD, SETTLE, seed: 20261213 };
  out.env = { node: process.version, pg: '8.23.1', 'pg-protocol': '1.16.1', ep: '18.7.0-beta.19', os: execSync('sw_vers -productVersion').toString().trim(), arch: process.arch };

  // 证据
  fs.mkdirSync(EV, { recursive: true });
  const sha = s => crypto.createHash('sha256').update(s).digest('hex');
  fs.writeFileSync(`${EV}/corpus.json`, JSON.stringify(docs, null, 1));
  fs.writeFileSync(`${EV}/queries.json`, JSON.stringify(QUERIES, null, 1));
  fs.writeFileSync(`${EV}/per-query.csv`, ['query_id,category,query,top5,hits,p5,r5,tokens,or_tsquery,and_tsquery', ...orRows.map(r => [r.id, r.cat, `"${r.text}"`, r.top5.join(' '), r.hits, r.p5.toFixed(2), r.r5.toFixed(2), `"${r.tokens.join(' ')}"`, `"${r.orTs}"`, `"${r.andTs}"`].join(','))].join('\n'));
  fs.writeFileSync(`${EV}/per-request.csv`, ['request_id,query_id,batch,slot,status,ms', ...perRequest.map(r => [r.rid, r.q, r.batch, r.slot, r.status, r.ms?.toFixed?.(1) || ''].join(','))].join('\n'));
  fs.writeFileSync(`${EV}/params.json`, JSON.stringify(out.params, null, 1));
  fs.writeFileSync(`${EV}/env.txt`, Object.entries(out.env).map(([k, v]) => `${k}=${v}`).join('\n'));
  fs.writeFileSync(`${EV}/result.json`, JSON.stringify({ metrics: out.metrics, concurrency: out.concurrency, timings: out.timings, steps: out.steps }, null, 1));
  fs.writeFileSync(`${EV}/hashes.txt`, [`corpus ${sha(JSON.stringify(docs, null, 1))}`, `queries ${sha(JSON.stringify(QUERIES, null, 1))}`, `script ${sha(fs.readFileSync('./run.mjs', 'utf8'))}`].join('\n'));
  fs.copyFileSync('./run.mjs', `${EV}/run.mjs`);
  log('evidence written');
} catch (e) {
  leakedFlag = true;
  out.error = String(e && e.stack || e);
  console.error('FATAL', out.error);
  try { fs.mkdirSync(EV, { recursive: true }); fs.writeFileSync(`${EV}/result.json`, JSON.stringify({ ...out, failed: true }, null, 1)); fs.writeFileSync(`${EV}/run.log`, String(e && e.stack || e)); } catch {}
} finally {
  try { if (pool) await pool.end(); log('pool ended'); } catch (e) { log('pool end failed ' + e); }
  try { await pgdb.stop(); log('pg stopped'); } catch (e) { log('pg stop failed ' + e); }
  try { fs.writeFileSync(`${EV}/run.log`, out.steps.map(s => `[${s.t}ms] ${s.m}`).join('\n') + (out.error ? '\n' + out.error : '')); } catch {}
  console.log('FINAL ' + JSON.stringify({ metrics: out.metrics, concurrency: out.concurrency, leaked: leakedFlag, error: out.error ? out.error.slice(0, 300) : null }));
  process.exitCode = leakedFlag ? 2 : 0;
}
