# MAIsland MVP-0 — Change Manifest

- 日期：2026-12-15（Asia/Shanghai）
- 项目目录：`/Users/wang/Downloads/万事岛MAIslandStudio`
- 本次分支：`main`（未新建分支）；HEAD：`98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`
- 本次没有 commit、没有 staged、没有 push、没有 reset/clean/checkout，也没有改 GitHub。

## 实施前基线（只读记录）

任务开始时的实际状态：3 modified、31 untracked、0 staged；`git status --porcelain=v1 --untracked-files=all | wc -l` 为 34。这些既有工作全部保留，未清理或覆盖。

**已有 modified（本次没有修改它们）**：`.gitignore`、`04_DEVELOPMENT_STATUS.md`、`05_HANDOFF.md`。

**已有 31 个 untracked（本次没有修改它们）**：

```text
10_POC_EXECUTION_SPEC.md
R20_IR_EVIDENCE_RECONCILIATION_REPORT.md
R20_REMEDIATION_REPORT.md
delivery/R21_PHASE2A1C_REVIEW_PACKAGE.zip
evidence/poc-1/corpus.json
evidence/poc-1/env.txt
evidence/poc-1/hashes.txt
evidence/poc-1/params.json
evidence/poc-1/per-query.csv
evidence/poc-1/per-request.csv
evidence/poc-1/queries.json
evidence/poc-1/result.json
evidence/poc-1/run.mjs
evidence/poc-1/runtime-verify.txt
evidence/poc-1/summary.md
reports/ADR_B2_PES_V3_DRAFT.md
reports/ADR_B2_PES_V3_DRAFT_REVIEW_NOTES.md
reports/B2_PES_V3_1_FINAL_GAP_REVIEW.md
reports/B2_PES_V3_2_ATOMIC_AUTHORIZATION_AND_RECOVERY_REVIEW.md
reports/B2_TECHNICAL_DECISION_REPORT.md
reports/B2_TECHNICAL_DECISION_REPORT_FINAL_CANDIDATE.md
reports/B2_TECHNICAL_DECISION_REPORT_V2.md
reports/B2_TECHNICAL_DECISION_REPORT_V3.md
reports/round21/phase2a5-independent-review-closure/DUPLICATE_CONFLICT_OPEN_ISSUES.json
reports/round21/phase2a5-independent-review-closure/DUPLICATE_CONFLICT_RESPONSIBILITY_BOUNDARY_FINDINGS.md
reports/round21/phase2a5-independent-review-closure/GOVERNANCE_GATE_RECHECK.json
reports/round21/phase2a5-independent-review-closure/MANIFEST.json
reports/round21/phase2a5-independent-review-closure/RED_TEAM_REVIEW.md
reports/round21/phase2a5-independent-review-closure/STAGE_H_STAGE_I_BOUNDARY_AUDIT.md
reports/round21/phase2a5-independent-review-closure/STAGE_R_CLOSURE_AUDIT.md
reports/round21/phase2a5-independent-review-closure/T03-02_INDEPENDENT_ACCEPTANCE_REVIEW.md
```

实际 `git status --porcelain=v1 --untracked-files=all | wc -l` = **55**；`git diff --cached --name-only | wc -l` = **0**。其中原 34 条仍在，本次新增 package.json 1 条 modified + `mvp0/` 20 条 untracked。

## 本次新增/修改

### 修改的既有跟踪文件（1 个）

| 文件 | 本次改动 |
|---|---|
| `package.json` | 仅在 `scripts` 增加 `start`、`test`、`mvp0:seed`、`mvp0:import` 四条命令；未改 dependencies、packageManager、engines 或其他字段。 |

### 新增的 MVP-0 文件

| 文件 | 用途 |
|---|---|
| `mvp0/data/seed.json` | 与代码分离的种子：14 tools、5 opportunities、5 relations；每条来源可追溯。 |
| `mvp0/src/validation.mjs` | 纯校验：必填、类型、URL、日期、数组、输入内重复、关系引用。 |
| `mvp0/src/db.mjs` | Node 内置 SQLite schema、迁移、打开本地库。 |
| `mvp0/src/importer.mjs` | 事务化导入；数据库/输入重复检测；失败回滚；种子与 CLI 共用。 |
| `mvp0/src/seed.mjs` | 空库自动种子 `seedIfEmpty`。 |
| `mvp0/src/repository.mjs` | 参数化查询：列表、搜索、分类/标签筛选、详情、关联、选项、计数。 |
| `mvp0/src/app.mjs` | `node:http` 路由、HTML/JSON 响应、安全转义后的服务端页面。 |
| `mvp0/src/server.mjs` | 本地服务入口；自动建库并空库种子；SIGINT/SIGTERM 关闭。 |
| `mvp0/src/views.mjs` | 工具列表/详情、机会列表/详情、导入说明、404 视图。 |
| `mvp0/public/style.css` | 本地样式；无外部字体/CDN/JS 依赖。 |
| `mvp0/import.mjs` | 最小 JSON 导入 CLI（含 `--dry-run`，可理解错误）。 |
| `mvp0/seed.mjs` | 手动建库/导入 seed 的 CLI。 |
| `mvp0/tests/validation.test.mjs` | 校验器 7 个测试。 |
| `mvp0/tests/database.test.mjs` | SQLite 持久化/搜索/筛选/关联 6 个测试。 |
| `mvp0/tests/importer.test.mjs` | 导入/重复/回滚/CLI 4 个测试。 |
| `mvp0/tests/server.test.mjs` | 真实 HTTP 页面、搜索、筛选、详情、404、XSS 6 个测试。 |
| `mvp0/tests/acceptance.mjs` | 对运行中 127.0.0.1:3210 的 11 项运行验收。 |
| `mvp0/README.md` | 本地启动、技术选择及理由、数据结构、导入契约、测试、限制。 |
| `mvp0/ACCEPTANCE_REPORT.md` | 12 项 PASS 验收矩阵、实际命令输出、种子来源清单、未完成范围。 |
| `mvp0/CHANGE_MANIFEST.md` | 本文件：变更边界与完整文件清单。 |

## 本次未修改

- 未改 `00_MASTER_CONTEXT.md`、`01_PRODUCT_SPEC.md`、`02_ARCHITECTURE.md`、`03_DECISION_LOG.md`、`04_DEVELOPMENT_STATUS.md`、`05_HANDOFF.md`、`06`–`10`、PoC 证据/报告、`.gitignore`；原有的 34 个 dirty 条目仍全部存在。
- 未改历史 PoC-1 结果，未运行新 PoC 或 PoC-1B，未设 AI/语义检索/商业化/多用户/生产部署。
- 未新增 npm 依赖（`pnpm-lock.yaml` 未改）；`node_modules` 未安装。运行时仅用 Node 24.22.3 内置模块。

## 运行时生成物（ignored，不是提交交付内容）

- `.data/mvp0.sqlite`：实际运行后创建的本地种子数据库（自动从 `data/seed.json` 导入）；被现有 `.gitignore` 的 `.data/` 规则忽略。
- `.data/mvp0.sqlite-wal` / `-shm`：SQLite WAL 运行文件，关闭连接后由 SQLite 管理。
- `.tmp/mvp0-test-output.txt`、`.tmp/mvp0-acceptance-output.txt`：本次实际命令的临时日志，被 `.tmp/` 忽略；不属于代码交付。

## 实施后状态（只读检查，2026-12-15）

```text
branch: main
HEAD:   98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd
staged: 0
```

- 新增：`mvp0/**`（20 个文件，含本说明）；修改：`package.json`（仅 scripts）。
- `git status --porcelain=v1 --untracked-files=all` 的条目为 55 条（原 34 + 本次 21 个新/改：1 modified + 20 untracked）。原始 3 个 modified 仍在，原始 31 个 untracked 仍在。
- 没有 delete/rename；没有 staged；没有 commit；没有 push；没有新建/切换分支。全部新文件都可对应到 MVP-0 的代码、种子、测试或说明。
