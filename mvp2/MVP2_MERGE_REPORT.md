# MAIsland Studio — MVP-2 Mermaid 来源合并实施报告

日期：2026-12-15（Asia/Shanghai）  
结论：**PASS（本轮授权范围内）**。已将已核验的官网 Mermaid 候选合并到既有正式工具 `mermaid`，没有创建第二条 Mermaid；正式工具现有 **10 条 verified evidence（5 条 GitHub + 5 条官网）**，官网改为 `https://mermaid.js.org/`，GitHub 仓库地址保留。主库实际状态：**15 tools / 39 evidence / 0 pending / 1 merged candidate**。

机器可读实测记录：[acceptance/merge-run.json](acceptance/merge-run.json)。合并前备份：`.data/backups/mvp0.pre-mvp2-merge.20261215.sqlite`。合并前的 MVP-2 最初验收记录见 [MVP2_ACCEPTANCE_REPORT.md](MVP2_ACCEPTANCE_REPORT.md)（顶部已注明为合并前历史）。

## 1. 合并前的真实数据

用户已经在主库批准 GitHub 来源候选并入库；本轮开始时的主库：

- 正式工具 **15** 条，其中 `id='mermaid'` 的 Mermaid **只有 1 条**；`official_url='https://mermaid.ai/open-source/'`、`repo_url='https://github.com/mermaid-js/mermaid'`。
- `evidence` 正式表 **34** 条；`mermaid` 原有 **5 条** `github_repo` verified evidence：`cev-9d247c76-1` … `cev-9d247c76-5`。
- 候选 **2** 条：GitHub 候选 `cand-9d247c76` 为 `approved`、`approved_tool_id='mermaid'`（用户 04:29:04Z 批准）；官网候选 `cand-18df3a0b` 为 `pending_review`。
- 官网候选：来源 `https://mermaid.js.org/`，**5/5 candidate_evidence verified**（`cev-18df3a0b-1` … `cev-18df3a0b-5`），此前复核 HTTP 200、hash 未变。
- 候选级 `candidate_evidence` 共 10 条；候选事件共 4 条；`tools` 15 / opportunities 5 / relations 5 / evidence 34。
- 合并前备份 `.data/backups/mvp0.pre-mvp2-merge.20261215.sqlite`：221,184 bytes，SHA-256 `9781120ef23ae13860c8ddc362adcba05c01f71b157f1781184634cc0a4c2a08`，`integrity_check=ok`，15/5/5/34、candidates 2、candidate_evidence 10、candidate_events 4。
- 本轮开始时 Git：`main`、HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`、status **106** 条路径、staged 0。

## 2. 本轮新增/修改文件

新增 3 个文件：

- `mvp2/tests/merge.test.mjs` — 7 个合并功能测试
- `mvp2/acceptance/merge-run.json` — 本轮实测计数、证据、时间与测试结果
- `mvp2/MVP2_MERGE_REPORT.md` — 本报告

本轮修改的既有文件：

- `mvp0/src/db.mjs` — `tool_candidates.status` 追加 `merged`，新增 `merged_at`、`merged_into_tool_id`；旧 CHECK 的幂等重建迁移
- `mvp2/src/candidate-store.mjs` — `mergeCandidateIntoExistingTool` 事务服务、merged 计数、合并关联查询
- `mvp2/src/views.mjs` — 合并表单/目标下拉/预览、merged 状态、已合并回执、merged 筛选
- `mvp0/src/app.mjs` — `POST /candidates/:id/merge` 路由、确认/错误处理、向详情传入工具列表、允许 `status=merged`
- `mvp2/README.md` — 合并说明与 90 测试计数
- `mvp2/MVP2_ACCEPTANCE_REPORT.md` — 顶部追加“后续合并”状态说明（正文保持此前历史记录）
- `mvp0/tests/acceptance.mjs`、`mvp1/tests/acceptance.mjs` — 把旧验收脚本的硬编码 14 tools/29 evidence 改为和当前 DB 对照（仍检查 ≥14/≥29 基线），使工具库增长后旧验收仍可运行
- `mvp1/acceptance/http-acceptance.json` — 合并后重新运行真实 HTTP 验收的更新时间/结果

未改 `.env.local`、未新增 npm 依赖、未改 seed、未动其他工具/候选。

## 3. 数据模型与迁移

- `tool_candidates.status` 的 CHECK 从 `pending_review / approved / rejected` 扩为 **多一个 `merged`**。
- 新增 `merged_at TEXT` 和 `merged_into_tool_id TEXT REFERENCES tools(id)`。
- SQLite 不能原地修改 CHECK，因此 `migrate()` 对旧 candidate 表做一次事务内重建：`PRAGMA foreign_keys=OFF` → 创建同列超集新表 → 按全部旧列复制 → 删除旧表 → 重命名 → 重建索引 → `COMMIT` → 在 finally 恢复 `foreign_keys`。候选、候选 evidence、事件、自引用重复字段都保留；实测 `integrity_check=ok`、`foreign_key_check` 0 行。
- 迁移是幂等的（新装 DB 的 CREATE TABLE 已包含 merged 与两列）；没有删除候选/evidence/事件。
- 合并数据语义：

| 字段 | 合并后 |
|---|---|
| `mermaid.official_url` | `https://mermaid.js.org/` |
| `mermaid.url_key` | `mermaid.js.org` |
| `mermaid.repo_url`、`source_url` | 保留 `https://github.com/mermaid-js/mermaid` |
| `mermaid.updated_at` | 合并时间 `2026-12-15T04:38:25.524Z` |
| `cand-18df3a0b.status` | `merged` |
| `cand-18df3a0b.merged_into_tool_id` | `mermaid` |
| `cand-18df3a0b.merged_at` / `reviewed_at` | `2026-12-15T04:38:25.524Z` |
| `cand-18df3a0b.approved_tool_id` | 保持 NULL（明确不是新建批准） |
| `cand-18df3a0b.review_note` | 用户确认说明（见实际执行） |

## 4. “合并到已有工具”实现

`mergeCandidateIntoExistingTool(db, candidateId, targetToolId, {confirmMerge, note})`：

1. 必须选有效 target、必须显式 `confirmMerge=true`；候选必须 `pending_review` 且至少 1 条 verified evidence。
2. `BEGIN IMMEDIATE` 事务内再次读取候选状态，避免竞态；同一候选再次合并返回 `ALREADY_MERGED`，不会重复写。
3. 仅遍历 `candidate_evidence.verification_status === 'verified'` 的条目（failed/unverified 不转移）。每条 INSERT 到正式 `evidence` 时保留原 **evidence_id、source_url、source_title、quote、claim、source_type、verified_at、created_at**，设置 `tool_id=target`、`opportunity_id=NULL`、`verification_status='verified'`。
4. 重复保护：同一 `evidence_id` 已属于本工具则计入 skipped；属于别的工具则抛 `EVIDENCE_ID_CONFLICT` 并回滚。相同 target + source_url + quote 的已存在内容也 skipped，不重复插入。
5. 仅当候选 `source_kind='official_website'` 时，把 target 的 `official_url` 更新为候选已核验 `proposed.official_url`（本候选 `https://mermaid.js.org/`），同步 `url_key`、`updated_at`；不更新 target 的 name/summary/type/category/tags/use_cases/platforms/license/core_features/pricing/repo_url/source_url/source_title 等。官网 URL 与其他工具冲突则 `OFFICIAL_URL_CONFLICT` 回滚。
6. 更新候选：`status='merged'`、`merged_at`、`merged_into_tool_id`、`reviewed_at`、`review_note`；设置 `approved_tool_id=NULL`；追加 `candidate_events(event='merged', detail='into tool: mermaid; inserted 5 verified evidence; skipped 0 duplicate; official_url: https://mermaid.js.org/')`。
7. 任一 SQLite 错误 → `ROLLBACK`，异常（`ReviewError` 保留 code，否则 `MERGE_FAILED`）向上返回。不会留下部分 evidence、部分官网更新或 midway 状态。

接口错误码：`TARGET_REQUIRED` (400)、`TARGET_NOT_FOUND` (404/实际映射 404)、`MERGE_CONFIRM_REQUIRED` (400)、`ALREADY_MERGED` (409)、`NOT_PENDING` (409)、`NO_VERIFIED_EVIDENCE` (422)、`OFFICIAL_URL_CONFLICT` (409)、`EVIDENCE_ID_CONFLICT` (409)、`MERGE_FAILED` (500)。

## 5. 界面

候选详情 `/candidates/cand-18df3a0b` 的待审核状态新增 **“合并到已有工具”** 面板：

- 下拉“目标已有正式工具（名称 — ID）”，列出当前 tools；默认同名 Mermaid `mermaid` 被选中，人工仍可改选。
- 明确展示：目标工具名称与 ID、候选来源 `https://mermaid.js.org/`、即将合并的 **verified evidence 5 条**、合并后官网 `https://mermaid.js.org/`、合并后 GitHub `https://github.com/mermaid-js/mermaid`。
- 必填 checkbox：**“我已人工确认：把此候选的全部 verified evidence 合并到所选既有工具，不创建第二条工具记录”** 与备注字段；提交按钮 **“合并到已有工具”**。缺少确认时服务器 400，不改变 DB。
- 审核队列新增 `已合并 (1)` tab，`/review?status=merged` 可见；状态标签显示“已合并”；已合并详情显示目标工具链接、ID、合并时间、备注。
- 表单 inline JS 仅用于切换目标预览；没有新前端框架。初始 HTML 已带默认 Mermaid 预览；HTTP 表单测试不依赖浏览器 JS。

## 6. 实际执行说明

1. 创建上述合并前备份；在 **隔离副本** `.tmp/mvp2-merge-acceptance.sqlite`（从备份复制）用 3214 启动最新代码，真实 HTTP GET 确认合并 UI 和默认 Mermaid，POST `/candidates/cand-18df3a0b/merge`（`confirm_merge=1`）→ 303；计数 15 tools / 39 evidence；真实 `qwen4-max` `/match` 返回 Mermaid；此副本合并时间 `2026-12-15T04:37:49.528Z`。
2. 3210 原有 server 仍是合并前加载的旧代码（无 merge UI）。停止后以最新代码重启，通过 `openDatabase()` 执行主库追加迁移；GET 确认 UI；再以同一 HTTP 表单在主库执行：
   - target_tool_id：`mermaid`
   - confirm_merge：`1`
   - note：`用户已确认官网与 GitHub 为同一产品 Mermaid；官网候选 5/5 verified、复核 HTTP 200 且 hash 未变。合并来源，保留全部有效 evidence，不创建重复工具。`
   - 结果：`303 /candidates/cand-18df3a0b`，主库合并时间 **2026-12-15T04:38:25.524Z**。
3. 主库核验：Mermaid 仅 1 条，`mermaid` 关联 evidence 10 条（5 GitHub + 5 官网，全部 verified），官网 `https://mermaid.js.org/`，GitHub `https://github.com/mermaid-js/mermaid` 保留；候选 merged 且历史保留；其余 14 个工具逐字段与备份相同（只 `mermaid.official_url/url_key/updated_at` 三项变化）。
4. 真实 `qwen4-max` `/match` 查询（`请推荐一个能用文本定义生成流程图和时序图的开源工具。`）HTTP 200，返回 **1 个候选 Mermaid**；页面实际显示 `cev-18df3a0b-1` 与 `cev-9d247c76-1/2/5` 等正式 evidence id（证明官网证据已生效）。
5. `/tools/mermaid` 页面同时显示 `https://mermaid.js.org/` 与 `https://github.com/mermaid-js/mermaid`。

## 7. 数据库前后计数

| 项目 | 合并前（备份） | 合并后（主库） |
|---|---:|---:|
| tools | 15 | **15** |
| opportunities / relations | 5 / 5 | 5 / 5 |
| evidence | 34 | **39（+5）** |
| tool_candidates | 2 | 2 |
| candidate_evidence | 10 | 10 |
| candidate_events | 4 | 5（+1 merged） |
| 候选状态 | pending 1, approved 1 | **merged 1, approved 1, pending 0** |
| Mermaid 工具行数 | 1 | **1** |
| Mermaid evidence | 5（GitHub 5 / 官网 0） | **10（GitHub 5 / 官网 5）** |
| Mermaid official_url | `https://mermaid.ai/open-source/` | **`https://mermaid.js.org/`** |
| Mermaid repo_url | GitHub | 不变 `https://github.com/mermaid-js/mermaid` |
| `cand-18df3a0b.status` | pending_review | **merged** |
| `cand-18df3a0b.merged_into_tool_id` | NULL | **mermaid** |
| `cand-18df3a0b.approved_tool_id` | NULL | NULL（没有批准为新工具） |
| 新的官网 evidence id | — | `cev-18df3a0b-1` … `cev-18df3a0b-5` |

原始 GitHub evidence 5 条全字段与备份完全一致；新增 5 条官网 evidence 保留 `source_url=https://mermaid.js.org/`、quote、claim、source_title、source_type=`official_website`、`verified_at`。Mermaid evidence 没有相同 `(source_url, quote)` 的重复组（查询分组为 0），本次 `inserted 5, skipped 0`。`PRAGMA integrity_check=ok`，`foreign_key_check` 0 行，`foreign_keys=1`。

## 8. 合并时间、目标与历史

- `merged_at = reviewed_at = 2026-12-15T04:38:25.524Z`，`merged_into_tool_id='mermaid'`，`review_note` 保存上述用户确认说明。
- 合并前既有 2 条官网候选事件（created、recheck_ok）完整保留；追加第 3 条：
  - `2026-12-15T04:38:25.524Z` `merged`：`into tool: mermaid; inserted 5 verified evidence; skipped 0 duplicate; official_url: https://mermaid.js.org/`
- 原 GitHub 候选 `cand-9d247c76` 的 `approved` 记录、原 `evidence` 记录和旧事件均未改动；没有删除任何候选或旧 evidence。
- 第二次调用同一候选返回 `ALREADY_MERGED`，不会增加 evidence/event（测试验证）。

## 9. 测试结果

- 本轮前基线：**83/83**（`pnpm test`；MVP-0 23 + MVP-1 32 + MVP-2 28）。
- 新增 `mvp2/tests/merge.test.mjs` **7 项**，最终 **90/90 pass，0 fail**（`pnpm test`；MVP-2 现 35 项）。
- 新增 7 项覆盖：旧 CHECK 迁移允许 merged、5 条官网 verified 转移 + 官网更新 + GitHub 5 条保留 + 原字段不变 + 事件历史、重复合并阻止、只转移 verified、内容重复跳过、evidence ID 冲突时完整 rollback、目标/确认门禁、真实 HTTP 表单 + `/match`。
- 额外实际回归：`node mvp0/tests/acceptance.mjs` **11/11 PASS**；`node mvp1/tests/acceptance.mjs` **7/7 PASS**，`checked_at=2026-12-15T04:39:25.201Z`。
- 旧验收脚本的两处固定总数（14 tools、29 evidence）改为与实际 DB 对照并保留 ≥14/≥29 基线；这是工具库增长后的断言维护，不减少原有功能断言。原 83 项单元测试全部保留并通过。
- 测试结果文件：`mvp2/acceptance/merge-run.json`；测试执行输出保存在 ignored `.tmp/`。

## 10. 数据保护与密钥

- 合并前备份保留：`.data/backups/mvp0.pre-mvp2-merge.20261215.sqlite`（221,184 bytes；hash `9781120e…a08`；integrity ok）。
- 更早 `mvp0.pre-mvp2.20261215.sqlite`、`mvp0.pre-mvp1.20261215.sqlite` 未删除。
- `tools` 的 15 行除 Mermaid 上述三列外逐字段与备份一致；全部旧 evidence 行逐字段一致；10 条 candidate_evidence 完全一致；旧候选事件完整保留；未创建重复 Mermaid。
- `.env.local` 未修改、未跟踪、未写入报告；密钥扫描无异常。无 Git reset/clean/commit/push。

## 11. Git 状态

| 项目 | 本轮开始 | 结束 |
|---|---|---:|
| 分支 / HEAD | main / `98acba8a…` | 相同（无 commit） |
| status 路径数 | 106 | **109**（新增 3 个文件） |
| staged | 0 | **0** |

未提交、未推送、未 reset/clean、未做 Clean Release。原有 106 条路径保留；本轮未删除任何文件。

## 12. 已知限制

- 合并只能从 `pending_review` 候选向现有目标发起；不提供撤销/拆分合并、不保留“合并前官网地址”历史字段（备份中可查）。
- 只更新 target 的官网相关字段与 `updated_at`；不会自动合并候选的 summary/tags 等 AI 字段到目标，也不会新建工具。
- 内容重复跳过以 `(target tool_id, source_url, quote)` 为依据；不会自动清理目标原有历史重复数据。
- 无审核人登录身份；只记录时间、备注、事件。
- 本轮是本地单用户工程验收；仍非生产/商业质量验证，不扩展 MVP-2 范围。

## 13. 实际访问与查看方式

```bash
cd /Users/wang/Downloads/万事岛MAIslandStudio
source scripts/env.sh
pnpm start
```

- 主地址：`http://127.0.0.1:3210`
- 合并记录页：`http://127.0.0.1:3210/candidates/cand-18df3a0b`（状态“已合并”，显示 mermaid 链接、合并时间/备注）
- 合并后的 Mermaid：`http://127.0.0.1:3210/tools/mermaid`
- 审核队列：`http://127.0.0.1:3210/review?status=merged` / `http://127.0.0.1:3210/review?status=pending_review`
- 匹配：`http://127.0.0.1:3210/match`
- 合并前备份可用于恢复：`.data/backups/mvp0.pre-mvp2-merge.20261215.sqlite`
