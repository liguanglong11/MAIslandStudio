# MAIsland Studio — MVP-2.1 / R4 首批 6 个工具正式批准执行报告

生成时间：2026-12-15 14:02（Asia/Shanghai，UTC 06:02）  
报告版本：1.0  
执行性质：**已按 Human 授权，通过现有审核流程正式批准 6 个候选入库**。这不是研究建议，也不是模拟。

**文件路径说明（重要）：** 用户指定的 `mvp2/MVP2_1_FIRST_BATCH_APPROVAL_REPORT.md` 已被此前的 R2「最终核验与批量审批包」占用。本轮要求“不得覆盖既有报告”，因此没有改写原文件；本 R4 执行报告另存为 **`mvp2/MVP2_1_FIRST_BATCH_APPROVAL_EXECUTION_REPORT.md`**。机器可读记录仍按指定路径新增：`mvp2/acceptance/mvp2_1-first-batch-approval.json`（原 `...-proposal.json` 没动）。

## 1. 执行结论（先回答 6 个问题）

| 问题 | 结论 |
|---|---|
| 1. 6 个工具是否全部正式入库？ | **是，6/6 成功。** 各自获得正式 tool 行、R3 补正后的字段和 29 条 verified evidence。 |
| 2. 正式 tools 是否从 15 变成 21？ | **是。** 15 → 21，新增 6 行。 |
| 3. calibre 和 Upscayl 是否仍待审核？ | **是。** `cand-c44d7795` 和 `cand-c7c1f4c4` 仍 `pending_review`，`reviewed_at=null`、`approved_tool_id=null`。 |
| 4. 数据库完整性与外键是否通过？ | **是。** `integrity_check=ok`，`foreign_key_check` 0 行；schema 未变。 |
| 5. `/tools`、`/review`、`/match` 是否符合预期？ | **功能符合预期。** `/tools` 显示 21、6 个新详情 200；待审核队列不含已批准 6 个，已入库队列含 6 个；`/match` 的目录包含 6 个新工具、pending 候选不进入目录或被 grounding 接受。另有一项**旧验收脚本的硬编码计数**失败，见第 6 节。 |
| 6. 是否发生任何超出本次授权范围的修改？ | **否。** 实际写入仅为现有 approve 流程应有的 6 个 tool 行、29 条 evidence、6 个 approved events 和 6 条候选的审核字段；无代码/schema/分支/提交变更。 |

**实际成功批准的 6 个（Candidate ID → 正式 tool_id）：**

| 顺序 | 工具 | Candidate ID | 正式 tool_id | 结果 |
|---:|---|---|---|---|
| 1 | LocalSend | `cand-682daae8` | `localsend` | **approved / 正式入库** |
| 2 | Stirling PDF | `cand-d992d163` | `stirling-pdf` | **approved / 正式入库** |
| 3 | LosslessCut | `cand-cb072760` | `losslesscut` | **approved / 正式入库** |
| 4 | HandBrake | `cand-97754551` | `handbrake` | **approved / 正式入库** |
| 5 | Inkscape | `cand-4c39febc` | `inkscape` | **approved / 正式入库** |
| 6 | Krita | `cand-1697b624` | `krita` | **approved / 正式入库** |

**未批准：** 明确排除的 `calibre (cand-c44d7795)`、`Upscayl (cand-c7c1f4c4)`，以及另外 22 个 pending；均没有非预期变化。**失败：0。** 未调用 reject 或 merge。

## 2. 执行前检查与备份

- 项目路径：`/Users/wang/Downloads/万事岛MAIslandStudio`；分支 `main`；HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`。
- 执行前 Git 状态：**116 条**路径（均为此前任务已有工作区状态），**staged 0**。原状态快照保存在 `/tmp/maisland-r4-status-before.txt`。
- 执行前数据库：**15 tools / 5 opportunities / 5 relations / 39 evidence / 32 candidates / 155 candidate_evidence / 35 candidate_events / 41 ingest_attempts**；状态 **pending_review 30、approved 1、merged 1**。
- 执行前全表内容摘要：`18599ca4b73ff84d656640478e0654a987eebe3c41e74d06ed57995a73685f4f`，与 R3 收尾记录一致。
- 6 个目标均存在且都是 `pending_review`，`reviewed_at`、`review_note`、`approved_tool_id` 为 NULL；6 个的 `duplicate_of_tool_id` / `duplicate_of_candidate_id` 也均为 NULL，无需人工 duplicate override。
- 对照 R3 数据补正记录，6 个候选的 `proposed_json` 7 个允许字段与 R3 `after` 完全一致：LocalSend `license=Apache-2.0`；Stirling PDF 的开放核心许可与当前定价说明；LosslessCut `license=GPL-2.0-only`；HandBrake platforms 含 macOS 且 license 含第三方说明；Inkscape 官方 GitLab 与源码/二进制许可分层；Krita 官方 KDE GitLab、Windows/macOS/Linux、`GPL-3.0-or-later` 与付费商店分发说明。
- 写入前备份（按项目既有 SQLite backup 约定）：`.data/backups/mvp0.pre-mvp2_1-first-batch-approval.20261215.sqlite`；598,016 bytes；SHA-256 `2483306ef0ce5647734aa440d04cf1a65bb1f5587f8fe79acce3ddceba767662`；`integrity_check=ok`，其全表摘要 = 批准前摘要。`.data` 被 Git 忽略。
- 未发现异常，继续执行；没有把 calibre/Upscayl 或其他候选纳入批准。

## 3. 正式审批执行：现有审核流程的 6 次调用

**流程：** 依次向正在运行的 3210 应用调用 **`POST /candidates/<candidate_id>/approve`**（表单 `note=...`，`redirect:manual`）。路由实现位于 `mvp0/src/app.mjs`；实际事务是 `mvp2/src/candidate-store.mjs` 的 `approveCandidate()`。它插入 `tools`、把该候选的 verified `candidate_evidence` 插入 `evidence`、把候选更新为 `approved`、记录 `candidate_events`。**没有直接向 tools 表写入，也没有编写新审批机制。**

共同审核备注：`MVP-2.1 R4：Human 授权正式批准（R3 字段补正后）`。每次返回 HTTP **303**，Location 均为 `/candidates/<id>`，候选详情页立即出现“已批准并入库”和正式工具链接。

| 顺序 | Candidate ID | 工具 | HTTP | 正式 tool_id | reviewed_at (UTC) | evidence 新增 | approved event |
|---:|---|---|---:|---|---|---:|---|
| 1 | `cand-682daae8` | LocalSend | 303 | `localsend` | 2026-12-15T05:56:09.775Z | 5 | event 36 |
| 2 | `cand-d992d163` | Stirling PDF | 303 | `stirling-pdf` | 2026-12-15T05:56:09.798Z | 5 | event 37 |
| 3 | `cand-cb072760` | LosslessCut | 303 | `losslesscut` | 2026-12-15T05:56:09.804Z | 5 | event 38 |
| 4 | `cand-97754551` | HandBrake | 303 | `handbrake` | 2026-12-15T05:56:09.810Z | 4 | event 39 |
| 5 | `cand-4c39febc` | Inkscape | 303 | `inkscape` | 2026-12-15T05:56:09.818Z | 5 | event 40 |
| 6 | `cand-1697b624` | Krita | 303 | `krita` | 2026-12-15T05:56:09.827Z | 5 | event 41 |

6 次响应均为 303，审批后的 tools 计数依次为 16、17、18、19、20、21。**没有失败、没有重试、没有回滚。**

## 4. 数据库审批后核验

### 4.1 数据库变更前后摘要

| 项 | 批准前 | 批准后 | 变化 |
|---|---:|---:|---:|
| tools | 15 | **21** | +6 |
| opportunities | 5 | 5 | 0 |
| tool_opportunities | 5 | 5 | 0 |
| evidence | 39 | **68** | +29 |
| tool_candidates | 32 | 32 | 0（其中 6 行状态更新） |
| candidate_evidence | 155 | 155 | 0 |
| candidate_events | 35 | **41** | +6 |
| ingest_attempts | 41 | 41 | 0 |
| candidate 状态 | pending 30 / approved 1 / merged 1 | **pending 24 / approved 7 / merged 1** | 6 个 pending→approved |

- 全表内容摘要：`18599ca4b73ff84d656640478e0654a987eebe3c41e74d06ed57995a73685f4f` → `69c1356e2387dd1b8619187a8bd06e77c5aa634c28d24653d5c450548775915c`。
- 发生变更的表：`tools`、`evidence`、`tool_candidates`、`candidate_events`；其余 `opportunities`、`tool_opportunities`、`candidate_evidence`、`ingest_attempts` 与前快照逐行完全一致。
- 原 15 个正式工具逐字段不变；原 39 条 evidence 逐字段不变；原 35 条 candidate_events 不变。原 1 个 approved 与 1 个 merged 的历史候选行也不变。
- 24 个仍 pending 的候选行（含 calibre、Upscayl）及其余候选行逐字段与批准前一致（除 6 个目标外，candidate 行无任何差异）。
- **只变更了 6 个目标候选的 4 个列**：`status` `pending_review`→`approved`、`reviewed_at`、`review_note`、`approved_tool_id`。它们的 `proposed_json` 审批后与批准前（即 R3 补正版）相同；其他字段未动。
- `PRAGMA integrity_check = ok`；`PRAGMA foreign_key_check` 0 行；数据库 schema（`sqlite_master` 27 项）与 `user_version=0` 与备份完全一致——**没有 schema 改动**。

### 4.2 6 个正式工具与 R3 proposed_json 对照

以下每个正式工具的 12 个内容字段（name、summary、tool_type、use_cases、category、tags、official_url、repo_url、license、platforms、core_features、pricing_note）都已逐字段与批准前候选 `proposed_json` 比对，完全相等；另外 name_key/url_key 由现有 normalization 正确生成、source_* 与候选快照一致、created_at/updated_at 与 reviewed_at 相同。

| 工具 | Tool ID | 正式 evidence | 已核实内容 |
|---|---|---:|---|
| LocalSend | `localsend` | 5 | 名称、官网、GitHub、5 平台、Apache-2.0、免费本地传输特征、全部 core_features/pricing_note 一致 |
| Stirling PDF | `stirling-pdf` | 5 | 开放核心 MIT + 独立许可说明、平台与 Web、定价说明（Free 1,000 credits/月、Team $1 USD/用户/月等）一致 |
| LosslessCut | `losslesscut` | 5 | GPL-2.0-only、Windows/macOS/Linux、无损剪辑 features、免费/App Store 说明一致 |
| HandBrake | `handbrake` | 4 | 含 macOS 的 3 平台、GPL-2.0/第三方许可说明、转码 feature、免费说明一致 |
| Inkscape | `inkscape` | 5 | GitLab 官方 repo、GPL-2.0-or-later 源码/ GPL-3.0-or-later 二进制说明、3 平台与 features 一致 |
| Krita | `krita` | 5 | KDE GitLab、3 平台、GPL-3.0-or-later、商店付费版本说明与全部 features 一致 |

**证据迁移：** 新增 evidence 共 **29 条**（LocalSend 5、Stirling 5、LosslessCut 5、HandBrake 4、Inkscape 5、Krita 5），全部 `verification_status=verified`，evidence_id 保留原 `cev-<candidate>-N` 而非再造；每条 source_url/source_title/quote/claim/source_type/verified_at/created_at 都与对应 candidate_evidence 逐字段一致，`tool_id` 正确映射。新增后 evidence 共 68 条，全部 verified；其中 63 条为 tool-linked，另外 5 条为**原有的 opportunity 级 evidence**（tool_id NULL），不属于本次改动。`candidate_evidence` 155 条没有被删除或改动，候选证据历史完整保留。
- **审核事件：** 只在 `candidate_events` 新增 6 条 `approved`：event_id 36–41；detail 分别是 `to tool: localsend/stirling-pdf/losslesscut/handbrake/inkscape/krita`；created_at 与对应 reviewed_at 精确相同。没有新增 reject/merge 或其他事件；旧 35 条一字未改。
- **未审批隔离：** calibre `cand-c44d7795`、Upscayl `cand-c7c1f4c4` 仍 pending，reviewed_at/review_note/approved_tool_id 为 NULL；其他 22 个 pending 同样未批准。全部 32 个 candidate ID 保持不变。

## 5. 应用行为核验

均对正在运行的应用 `http://127.0.0.1:3210` 进行真实 HTTP GET/POST；没有用另一套匹配逻辑替代。

- **`/health`**：返回 `{"status":"ok","counts":{"tools":21,"opportunities":5,"relations":5},"evidence":68}`。
- **`/tools`**：200，页面显示 **21** 个工具；LocalSend、Stirling PDF、LosslessCut、HandBrake、Inkscape、Krita 均出现；`/tools/localsend`、`/tools/stirling-pdf`、`/tools/losslesscut`、`/tools/handbrake`、`/tools/inkscape`、`/tools/krita` 六个详情都返回 **200**，页面包含各自名称。
- **`/review?status=pending_review`**：200，待审核计数 **24**；6 个已批准 candidate ID 和名字均不在待审核队列中。
- **`/review?status=approved`**：200，已入库计数 **7**；6 个目标都在已入库队列中（含此前的 1 个历史 approved）。候选详情显示“已批准并入库”和正式工具链接。
- **`/match` 目录**：`buildCatalog(db)` 返回 **21** 个工具，六个新 tool_id 全部在内；calibre、Upscayl 不在目录中。目录共含 63 条 tool-linked verified evidence（其中新增 29 条已进入对应工具）。现有 `matchNeed()` 采用 fake provider（确定性验收，非真实 LLM）逐一为 6 个新工具提交其各自 evidence 的候选：**6/6 被服务端接受（每个 4 条 evidence，rejected_count=0）**；提交未审批 `calibre` 候选时 accepted=0、rejected_count=1（`unknown_tool_id` 隔离）。这证明新工具能进入现有证据校验和硬约束流程，pending 仍不能参与。
- **真实 `/match`（aliyun-bailian / qwen4-max）**：对 6 个新工具分别发送基于其公开能力的自然语言需求（未在需求里写工具名）。结果：LocalSend、LosslessCut、HandBrake、Inkscape、Krita 的初始查询分别返回对应新工具（有时同时返回其他相关工具）；**Stirling PDF 初始较复杂 PDF 查询返回 0 个候选，改写为直接描述“合并、拆分、压缩、OCR 的免费 PDF 工具，浏览器使用”后返回 Stirling PDF**。另有一次更严格的“本地运行”PDF 查询被模型候选未通过证据/硬约束校验而拒绝——这是证据约束按设计工作。详见机器可读文件 `application_behavior.real_llm_match_initial_six` 与 `stirling_retry`。
- **已知旧代码限制（未改）：** `mvp1/src/prompt.mjs` 的 system prompt 仍写 **“Evaluate all 14 tools”**（顶部 comment 也写 14）。实际传给模型的 catalog 是 21 工具；该旧文案不会阻止新工具被发送，但已不准确。按“不得修改业务逻辑”要求没有改，列为后续修复项。

## 6. 回归测试与实际 HTTP 验收

### 6.1 项目原有全量测试

`pnpm test`（Node test，覆盖 mvp0 / mvp1 / mvp2 的 90 个测试）：

- 批准前：**90 tests / 90 pass / 0 fail**。
- 批准后：**90 tests / 90 pass / 0 fail**。无回归。

### 6.2 MVP-0 HTTP 验收

`mvp0/tests/acceptance.mjs`：

- 批准前：**11 PASS / 0 FAIL**。
- 批准后：**10 PASS / 1 FAIL**。失败项是 **`filter`**：`Expected values to be strictly equal: 5 !== 3`。
- **根因与性质：** 该脚本的 `filter` 检查硬编码了旧工具库的计数：`/tools?category=媒体工具` 期望 3（本次加入 LosslessCut、HandBrake 两个媒体工具后实际为 **5**）；同一检查还硬编码 `/tools?tag=开源` 为 11（实际已为 **16**，因为新工具新增 5 个“开源”标签；由于第一断言先失败，此断言未执行）。这是**本次审批带来的数据增长触发旧验收期望过期**，不是过滤功能故障：过滤页面确实按当前数据返回 5 和 16。批准前该脚本是 11/11，所以不是原有失败。
- **处理：** 按本轮"不要为通过核验而修改业务逻辑或放宽规则"和禁止代码改动，没有改脚本/代码；该失败原样记录，留待有授权的后续维护更新期望计数。

### 6.3 MVP-1 真实 HTTP/LLM 验收

同一 `mvp1/tests/acceptance.mjs` 脚本（为不覆盖仓库已有 `mvp1/acceptance/http-acceptance.json`，把脚本副本和输出放到 `/tmp`，使用同一 `.data/mvp0.sqlite`，对 3210 服务实际请求）：

- 批准前：**7/7 PASS**，provider `aliyun-bailian`，model `qwen4-max`。
- 批准后：**7/7 PASS**，provider `aliyun-bailian`，model `qwen4-max`。覆盖：旧页面、当前数据库 health 计数、真实 LLM UI、Obsidian 真实需求返回证据、来源 URL 可达、evidence 在数据库存在且 verified、超库需求被拒绝（资料不足）。
- 加上以上原有套件：批准前 **108/108 PASS**；批准后 **107/108 PASS / 1 FAIL**（仅 MVP-0 的旧硬编码 filter 计数）。90 个单元测试仍使用内存 seed（14 工具）做各自断言，所以它们全通过不代表 live DB 的 21 工具被覆盖；新增工具的目录/审批验证已另做（第 5 节与 `tests`）。

### 6.4 额外定向核验（不混入上述 108 计数）

- `buildCatalog(db)` 21 工具（6/6 新工具在列；calibre/Upscayl 不在列；63 tool-linked evidence）。
- 现有 `matchNeed` + fake provider 6/6 accepted，unapproved attempt rejected 1。 
- 真实 `/match` 查询覆盖 6/6 工具（Stirling 需改写查询后返回，见第 5 节）；初始 6 条查询中 5/6 直接命中，不是“全部一次成功”。

## 7. Git 与文件保护

- HEAD 开始/结束均为 `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`；分支 `main` 未变。 
- 工作区：开始 **116** → 结束 **118** 条未提交/未跟踪路径；**staged 0**。既有 116 条状态全部保留；相对开始的差异仅新增本报告和 `mvp2/acceptance/mvp2_1-first-batch-approval.json`。原指定报告文件没有被改写。
- 未执行 `git commit`、`git push`、`git reset`、`git clean`；未切换分支；未删除、重写或整理既有文件；未改 `.env.local` 或密钥；未改产品代码、依赖、数据库 schema。 
- 备份创建在 `.data/backups/mvp0.pre-mvp2_1-first-batch-approval.20261215.sqlite`（Git 忽略，属写入前安全备份，不是 Git 新文件）。
- 本报告之所以不是指定的 `mvp2/MVP2_1_FIRST_BATCH_APPROVAL_REPORT.md`，唯一原因是该路径已有 R2 报告，且本轮明确禁止覆盖既有报告；不涉及审批范围或数据改动。

## 8. 未解决问题 / 限制（未隐瞒）

1. **MVP-0 HTTP 验收有 1 项旧计数失败**：`filter` 的媒体工具期望 3 而实际 5（`tag=开源` 期望 11 而实际 16）。这是审批导致的数据增长暴露的既有验收脚本硬编码，不是应用逻辑缺陷，也不是本次审批错误；未修改代码/测试，待后续授权维护。
2. **匹配 system prompt 仍写 14 个工具**：`mvp1/src/prompt.mjs` 的 “Evaluate all 14 tools” 已过时（实际 catalog 21）。真实 LLM 分别能返回新工具，但文案不一致是已知限制，未越权修改。
3. **真实 LLM 匹配有波动性**：同样的整体流程下，Stirling PDF 初次复杂查询未返回候选、改写查询后返回；一次加“本地运行”硬约束的查询被证据/硬约束校验拒绝。确定性目录检查与 grounding 接受 6/6，但无法声称任意措辞都必然返回特定工具。
4. **未做新的浏览器人工截图/逐屏实测**：本轮使用真实 HTTP 与真实 `/match` LLM 响应；工具页面可用性和测试结果已核对，但没有额外人工 UI 视觉检查。 
5. **未做安装、性能、中文 OCR/转码质量评测**；本轮是审批和执行回归，沿用 R3 的字段来源核验。未处理其他候选的下一次研究。
6. **报告文件命名偏离**：用户指定的 report 文件名被 R2 占用，按“不覆盖既有报告”安全约束另存；若必须使用原文件名，需要 Human 授权移动/合并旧 R2 报告（本轮未做）。

