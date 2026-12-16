# MAIsland MVP-1 — Evidence-backed AI Matching 验收报告

- 日期：2026-12-15（Asia/Shanghai）；模型调用与 HTTP 验收时段约 01:57–02:00。
- 项目：`/Users/wang/Downloads/万事岛MAIslandStudio`，分支 `main`，HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`。
- 范围：在 MVP-0 上增加来源级 evidence、Opportunity 证据等级、关联语义、固定评测集、单个 LLM Provider、自然语言需求解析、14 个 Tool 的候选匹配、服务端证据/约束校验、`/match` 页面、自动化测试和实际运行验收。
- 最终判定：**PASS WITH LIMITATIONS** —— 本轮授权的必需能力已实现并通过真实 `qwen4-max` 调用与证据校验；不代表商业级推荐质量，也不代表生产/合规完成。

## A. 数据模型和证据能力：PASS

- 迁移前用 SQLite backup API 备份 `.data/backups/mvp0.pre-mvp1.20261215.sqlite`（`ca0d6857e431952980e7049b57d63c4152e6789fa01458b492f7d810b8acc3d1`，integrity ok，14/5/5）。随后执行追加式迁移：旧 14 tools / 5 opportunities / 5 relations 的字段值保持不变（`mvp1/tests/migration.test.mjs` 用备份副本验证），`integrity_check=ok`、`foreign_key_check=0`。
- `opportunities.evidence_level`：`public_signal | repeated_signal | user_validated | market_validated`，**现有 5 条全部保持 `public_signal`**，没有把 GitHub Issue 升级成用户验证/市场验证。
- `tool_opportunities.relation_type`：`reported_issue_on_tool | potential_solution_for | verified_solution_for`，**现有 5 条全部保持 `reported_issue_on_tool`**，没有自动转成解决方案关系。MVP-1 匹配不读取旧关联。
- 新表 `evidence`：`evidence_id, tool_id, opportunity_id, source_url, source_title, quote, claim, source_type, verification_status, verified_at, created_at`；CHECK 保证恰好关联 tool 或 opportunity 之一，外键与索引已建。`quote` 是真实来源摘录，`claim` 是人工中文归纳，两者分列。
- **29 条 evidence**：24 条 Tool（各工具 1–2 条）+ 5 条 Opportunity。`verification_status` 全部 `verified`。Quotes 含 JupyterLab `web-based`、PostgreSQL `SQL`、各工具的免费/开源/平台等可检能力。
- `pnpm mvp1:verify-evidence` 实际重新抓取来源：**29/29 source_title 匹配、29/29 quote 是来源正文/meta/Issue body 的精确子串**（2026-12-15 01:28 Asia/Shanghai）。结果：`mvp1/acceptance/evidence-verification.json`。**HTTP 200 本身未被当作准确性证明**：核验的是标题与引文匹配；这是来源级证据，不宣称为对所有功能事实的穷尽审核。
- A 结论：来源级证据模型、Opportunity 证据等级、关联语义均完成；原有数据未被破坏。

## B. Mock 测试：PASS（仅 Mock）

- `pnpm test` 最终 **55 tests / 55 pass / 0 fail**，其中 MVP-1 新增 32 个（MVP-0 原 23 个全部保持通过）。
- Mock provider 是确定性夹具，走同一 `matchNeed` 与服务端校验流程；页面顶部明确显示「**Mock 模式：这是确定性的测试夹具，不是真实 LLM 的匹配结果。真实模型调用没有发生。**」
- 实际在 `MVP1_LLM_MODE=mock PORT=3211 pnpm start` 启动验证：`GET /match` 200，含 Mock 横幅；POST「我想整理笔记」200，得到 `obsidian` + `ev-obsidian-01`；服务器日志明确 `LLM mode=mock provider=mock model=mock-qwen4-max`。已停止该进程。
- **B 只说明 Mock 模式/测试通过；不把 Mock 结果当真实 LLM 验收。**

## C. 真实 LLM API：PASS

- 检查到当前 DSH 已有阿里云百炼 provider 配置与凭据引用；未新建其他 provider。只接入 **`aliyun-bailian`** 一个 OpenAI-compatible provider，模型 **`qwen4-max`**，经 `fetch` 调用 (`/chat/completions`，`response_format: json_object`，`temperature=0`)；无需 SDK。
- 运行时 `.env.local`（根目录、chmod 600、被 `.gitignore` 忽略）含 `MVP1_LLM_*` 字段，值来自既有本地 DSH provider 配置。没有把 Key 写入源码/测试/日志/报告/Git；没有让 Human 在聊天粘贴 Key；未使用未授权账号。`.env.example` 仅有无密钥模板。
- 真实 Server 启动日志（只读元信息）：
  `[mvp1] LLM mode=real provider=aliyun-bailian model=qwen4-max configured=true`
- 最终 HTTP 验收时间 `2026-12-15 02:00:09 Asia/Shanghai`（JSON 内 UTC 为 2026-12-14T18:00:09Z），provider=`aliyun-bailian`, model=`qwen4-max`。真实自然语言请求成功返回并展示候选/证据。`mvp1/acceptance/http-acceptance.json` 为 7/7。固定评测集另实际执行 22 条真实调用（详见 E）。
- 失败处理实现并测试：timeout（60s）、429、5xx、network、非法 JSON/缺 content；HTTP 错误/解析错误映射为页面错误态，不静默改作 Mock。timeout/429/5xx/network 可有 1 次重试（默认最多 2 次尝试；本次本地 timeout 60s），无效 JSON 不重试；`/health` 不泄露 key。
- C 结论：真实模型调用成功；只接入一个 Provider；密钥只存在忽略的本地配置。

## D. 推荐结果与证据校验：PASS

- 服务端独立校验（不靠 prompt 自律）：
  - Tool ID 必须存在；evidence_id 必须存在；
  - evidence 必须属于该 Tool；仅 `verification_status=verified` 可进入推荐；
  - 每个候选必须有 ≥1 条有效证据；硬约束须被该候选的引用证据支持；不满足的候选整个丢弃；
  - 模型不能添加 `source_url` / `quote` 字段；最终 quote、source_url、source_title 一律由服务端从数据库取；
  - 未知/模板外硬约束不承认，无证据则 `资料不足`；`needs_clarification`/`insufficient_info` 必须零候选。
- 最终真实评测指标（20 条 scored 参考集，`mvp1/eval/latest-results.json`）：
  - 证据引用 **29/29 有效**（evidence_validity_rate=1.0）；
  - **无证据推荐 0**；
  - 预期硬约束违规 **0**；
  - 17/17 候选解释了「对应用户需求 + 理由 + 证据原文 + 来源链接 + 不确定性」；
  - 2 条 `human_review_pending` 不自动计分。
- 实际 HTTP 验收中「免费整理笔记」页面的 `ev-obsidian-01` 原文 `The free and flexible app for your private thoughts.` 与 DB 一致，`https://obsidian.md/` 返回 200；抽查页面上的所有 evidence_id 在 DB 中均为 verified。所有 55 项自动化测试中通过注入未知 tool、缺失/错属/未核验 evidence、伪造 URL/quote 字段、缺证据、硬约束冲突、错误 JSON、超时等反例。
- D 结论：没有未受支持或无效引用进入最终推荐。局限：服务端是结构性/引用性/关键词级约束校验；`fit_level` 与 `uncertainty` 是模型生成的判断，不是统计校准或完整语义蕴含证明。

## E. 固定评测集表现：PASS（限于当前 14 工具的内部参考标签）

- 文件 `mvp1/eval/needs.json`：**22 条**，在第一次真实模型评测前冻结；`eval_sha256=2ac4748ebccbde58517fbaf38f7e02f1ac84dd887da0be0b94a897637081276e`。所有历史运行（run1–run5 + final）的该 SHA 完全一致；**看到模型结果后没有改评测标签**。包括：任务型 15 条推荐参考、约束型 4 条、模糊 2 条（应澄清）、资料不足/库外 3 条（应拒绝）、另 2 条 `human_review_pending` 不自动评分。覆盖 categories: task/constraint/ambiguous/out_of_library/out_of_library_constraint/needs_human_review。
- 最终一次真实 qwen4-max 评测（`latest-results.json`，2026-12-15 01:57 Asia/Shanghai）：
  - scored 20；outcome 正确 20/20（定义：应推荐集至少一个 acceptable_tool_id 出现；应澄清必须 `needs_clarification`+无候选；应拒答必须无候选）；
  - 应不推荐的问题正确不推荐 5/5（correct_rejection_rate=1.0）；
  - 证据有效 29/29；无证据推荐 0；硬约束违规 0；可解释性结构完整 17/17；
  - 平均时延 7.05s；共 70,781 input + 11,198 output tokens（`qwen4-max`，本次 usage 只是计费参考）。
  - 其中 2 个推荐还返回了额外的候选（need-09: python+vscode；need-12: vscode+jupyterlab）；当前「outcome 正确」**不惩罚额外候选，也不是 precision 指标**。本报告不声称 Top-3 精确率或商业质量。
- 模型/网络非完全确定，历史均保留在 `mvp1/eval/history/`：run1 18/20（证据补充前）→ run2 19/20（多一个 requirement 字段导致 strict shape 失败）→ run3 19/20（非 clear 时模型省略空 candidates）→ run4 17/20（4 个 API timeout）→ run5 19/20（本地 validator TDZ bug）→ 最终 20/20。期间做的修复：补充 JupyterLab web-based、PostgreSQL SQL 证据，允许 non-clear 空 candidates 省略并正规化，强化 prompt，修复 validator 顺序错误，加入临时错误重试。**没有改评测标签；未把早期失败隐藏。**
- E 结论：在冻结参考集上最终一轮 20/20；这是内部参考标签合规性检查，不是外部用户验证或商业推荐质量。

## F. MVP-0 回归测试：PASS

- 最终 `pnpm test`：**55 pass / 0 fail**；其中原 MVP-0 的 23 个测试全部保持通过。
- 最终在迁移后真实 server 上运行 `node mvp0/tests/acceptance.mjs`：**11/11 PASS**（启动、数据结构、种子、列表、搜索、筛选、详情、关联、导入、校验、运行）。
- `/tools`、`/tools/excalidraw`、`/opportunities`、`/opportunities/opp-excalidraw-selfhost` 均 200，仍有原名与内容；`/health` 的原 `counts` 保持 `{tools:14, opportunities:5, relations:5}`（另增顶层 `evidence=29`）。
- F 结论：MVP-0 原功能未被 MVP-1 破坏。

## G. 实际运行验收：PASS

- 本地 `source scripts/env.sh && pnpm start` 成功启动 `http://127.0.0.1:3210`；日志显示已有 14/5 数据、29 条 evidence、`mode=real provider=aliyun-bailian model=qwen4-max configured=true`。
- `node mvp1/tests/acceptance.mjs` 对真实运行 server：**7/7 PASS**（`mvp1/acceptance/http-acceptance.json`，2026-12-15 02:00 Asia/Shanghai）：
  1. `/tools`、`/tools/excalidraw`、`/opportunities`、`/opportunities/opp-excalidraw-selfhost` 旧页 200；
  2. `/health` 14/5/5 + 29 evidence；
  3. `GET /match` 真 UI，无 Mock 横幅，元信息 provider/model；
  4. 真实自然语言「我想找一个能整理笔记、免费、而且可以自己掌控笔记文件的工具。」→ 200，显示需求理解、Obsidian、`ev-obsidian-01` 原文、来源、推荐理由、不确定性；
  5. 推荐来源 `https://obsidian.md/` 返回 200；
  6. 页面 evidence_id 在 DB 中均存在且 verified；
  7. 「有能自动剪辑视频、加字幕并生成视频的免费软件吗？」→ 200，显示资料不足，无候选推理。
- 另在 3211 的显式 Mock server 上验证 Mock 横幅与固定结果，已与真实验收分开记录。真实模型失败/超时等错误态由单元/HTTP 测试验证（状态码 400/502/503/504、错误横幅、不显示候选）。
- 浏览器 GUI 备注：实际启动后 macOS CUA 报告 `SESSION_LOCKED`，本轮未做 Safari 点击/截图验收；这里是 HTTP 实际服务/真实 LLM 证据。没有用截图替代功能测试。
- G 结论：真实 server 已启动，并用真实 `qwen4-max` 完成自然语言 → 候选 → 证据 → 来源链路。

## H. 未完成项目和阻塞原因

- 本轮授权范围内的必需交付：**无未完成项**（A–G 全 PASS）。真实凭据存在且真实调用成功，所以不存在“仅 Mock 通过”的阻塞。
- 明确不在本轮/不声称：生产部署、支付商业化、多用户权限、多模型调度、向量数据库、完整 Agent、全站架构重构、GitHub 推送、Clean Release。
- 已知限制（不阻断本轮）：单 Provider/单轮澄清（没有多轮会话状态机）；无匹配历史持久化（仅评测结果文件）；`fit_level`/`uncertainty` 为模型输出；硬约束机检仅限已定义词表（免费/开源/跨平台/平台/SQL/Notebook 等）；未对任意语义蕴含做形式证明；源证据为 2026-12-15 快照；15 个推荐型参考样本的 acceptable 集合非穷尽，额外候选不纳入 precision；无法声称商业可用。
- 下一步可选：为匹配结果加 run_id/历史持久化、更多 claim-level 证据/全文源、更多候选与真实用户反馈、对推荐质量做更大规模盲评。无需引入向量库；无紧急 Human 决策阻塞。

## I. Git 状态、变更与恢复点

- 本轮开始前：`main`，HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`，`git status --porcelain=v1 --untracked-files=all` = **56**，0 staged。此前 55 条（4 modified +51 untracked，含 MVP-0 20 文件）加 `mvp0/MVP1_READINESS_REVIEW.md` 为 56。
- 本轮结束（仅本报告和 MVP-1 文档/代码；在写入本报告后最终复核）：`git status --porcelain=v1 --untracked-files=all` = **89**；**0 staged**；没有 commit、push、branch 切换、reset/clean。原有 56 条 dirty 路径全部仍在，无删除；原 3 个既有 modified（`.gitignore`、`04_DEVELOPMENT_STATUS.md`、`05_HANDOFF.md`）未被我改。
- 本轮修改既有文件：`package.json`（仅 scripts）、以及原 MVP-0 untracked 的 `mvp0/src/app.mjs`、`mvp0/src/db.mjs`、`mvp0/src/views.mjs`、`mvp0/src/server.mjs`、`mvp0/public/style.css`。其余改动为新 `mvp1/` 文件与 `.env.example`。
- 新增/变更（本轮）：`mvp1/src/*`（config、provider、prompt、output-validator、constraint-check、evidence、matcher、views）、`mvp1/tests/*`（10 个测试文件 + helpers）、`mvp1/data/evidence.json`、`mvp1/eval/needs.json`、`mvp1/eval/run.mjs`、`latest-results.json`、`history/`、`mvp1/scripts/verify-evidence.mjs`、`mvp1/acceptance/` JSON、`mvp1/README.md`、`mvp1/MVP1_ACCEPTANCE_REPORT.md`、`.env.example`。**共 32 个 mvp1 新文件 + 1 `.env.example`**（`mvp0` 原 20 个及历史 34 条 dirty 均保留）。详见附表。
- 被 gitignore 的运行时文件：`.env.local`（密钥、0600、无 Git 记录）；`.data/mvp0.sqlite`（迁移后 86,016 bytes）；`.data/backups/mvp0.pre-mvp1.20261215.sqlite`（迁移前恢复备份）；`.tmp/` 日志。`.env.local` 不在 `git status` 隐藏敏感；不要提交。
- 原状态/原产品文档/旧 PoC 结果未改；本次未改 Clean Release，未执行新 PoC/PoC-1B。当前 Git 工作区仍有历史 dirty 文件，属保留意图，不是意外改动，亦未清理。


## 附录 — 本轮精确文件清单

本轮新增的 32 个 mvp1 文件（含本报告）与 `.env.example`：

```text
mvp1/MVP1_ACCEPTANCE_REPORT.md
mvp1/README.md
mvp1/acceptance/evidence-verification.json
mvp1/acceptance/http-acceptance.json
mvp1/data/evidence.json
mvp1/eval/history/20261215-run1-pre-evidence-additions.json
mvp1/eval/history/20261215-run2-after-evidence-additions.json
mvp1/eval/history/20261215-run3-robust-requirement.json
mvp1/eval/history/20261215-run4-raw-with-timeouts.json
mvp1/eval/history/20261215-run5-validator-tdz-bug.json
mvp1/eval/latest-results.json
mvp1/eval/needs.json
mvp1/eval/run.mjs
mvp1/scripts/verify-evidence.mjs
mvp1/src/config.mjs
mvp1/src/constraint-check.mjs
mvp1/src/evidence.mjs
mvp1/src/matcher.mjs
mvp1/src/output-validator.mjs
mvp1/src/prompt.mjs
mvp1/src/provider.mjs
mvp1/src/views.mjs
mvp1/tests/acceptance.mjs
mvp1/tests/eval-data.test.mjs
mvp1/tests/evidence-model.test.mjs
mvp1/tests/grounding.test.mjs
mvp1/tests/helpers.mjs
mvp1/tests/matching.test.mjs
mvp1/tests/migration.test.mjs
mvp1/tests/output-validator.test.mjs
mvp1/tests/provider.test.mjs
mvp1/tests/server-match.test.mjs
.env.example
```

本轮修改已存在的 MVP-0 文件：`package.json`、`mvp0/src/app.mjs`、`mvp0/src/db.mjs`、`mvp0/src/views.mjs`、`mvp0/src/server.mjs`、`mvp0/public/style.css`。`.data/` 与 `.env.local` 下的备份/密钥是 gitignored 运行文件，不计入 Git 清单。
