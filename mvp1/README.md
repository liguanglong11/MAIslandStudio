# MAIsland MVP-1 — Evidence-backed AI Matching

**状态：已完成实现并通过实际 qwen4-max 运行验收（2026-12-15）。** 在 MVP-0 的 Node.js + SQLite 应用上增加：来源级 evidence、Opportunity 证据等级、关联语义、固定评测集、一个真实 LLM Provider、结构化需求理解、14 个 Tool 的候选匹配、服务端证据校验和 `/match` 页面。

## 本地启动

```bash
cd "/Users/wang/Downloads/万事岛MAIslandStudio"
source scripts/env.sh
pnpm start
```

打开 **http://127.0.0.1:3210/match**（原 `/tools`、`/opportunities`、`/import` 仍可用）。Ctrl-C 停止。

- `pnpm start` 打开 `.data/mvp0.sqlite`；迁移是追加式的（原 14/5/5 保留）。空 evidence 表会从 `mvp1/data/evidence.json` 自动导入 29 条证据。本机已执行迁移，迁移前备份在 `.data/backups/mvp0.pre-mvp1.20261215.sqlite`（SHA-256 `ca0d6857e431952980e7049b57d63c4152e6789fa01458b492f7d810b8acc3d1`；integrity ok，原 14/5/5）。
- **真实模型配置**已放在 `.env.local`（现有 DSH 阿里云百炼 provider 配置；chmod 600、被 gitignore 忽略）。**不要把 Key 写进源码、测试、日志或 Git。** 模板是 `.env.example`。模型/URL/参数可调：`MVP1_LLM_PROVIDER=aliyun-bailian`、`MVP1_LLM_MODEL=qwen4-max`、`MVP1_LLM_BASE_URL`、`MVP1_LLM_API_KEY`、`MVP1_LLM_TIMEOUT_MS`、`MVP1_LLM_MAX_TOKENS`、`MVP1_LLM_TEMPERATURE`、`MVP1_LLM_MAX_ATTEMPTS`、`MVP1_LLM_RETRY_DELAY_MS`。
- 不配置真实 Key 时，用显式 Mock 模式验证接口/测试（页面顶部会写 **Mock 模式，不是真实 LLM 结果**）：

```bash
MVP1_LLM_MODE=mock pnpm start   # 端口可加 PORT=3211
```

- 不需要 `pnpm install`；仍为 **0 个新 npm 依赖**、无向量数据库。运行时不依赖外部 npm 服务；真实模型调用才会访问 `.env.local` 中配置的 HTTPS 端点。

## 实现流程

1. `mvp1/src/prompt.mjs` 读取全部 **14 条 Tool** 及其 **24 条 Tool 证据**，组织完整 catalog；**不使用当前关键词搜索召回，不使用向量数据库**。
2. 一次 `aliyun-bailian` OpenAI-compatible `chat/completions` 调用（`mvp1/src/provider.mjs`，`fetch`，model=`qwen4-max`，`temperature=0`，JSON object 输出）。模型只得到工具库和证据，不被允许使用外部知识。
3. `mvp1/src/output-validator.mjs` 严格校验需求 JSON 结构（task/outcome/scenario/hard_constraints/soft_preferences/missing_information/clarity/clarifying_question + 最多 3 个 candidate）。模型不能添加 `source_url`/`quote`/`reason` 等字段；需求对象中无害多余文字字段会被忽略，不作为事实。
4. `mvp1/src/matcher.mjs` 独立于模型做证据校验：tool_id 存在、evidence_id 存在、证据属于该 tool、状态为 verified、无重复；硬约束必须被该候选的 evidence 直接支持；不满足的候选丢弃。最终 `reason` 是数据库 evidence.claim 拼成的受支持陈述；`quote`、`source_url`、`source_title` 均由服务端从数据库取，不使用模型生成的值。
5. `/match`（`mvp0/src/app.mjs` + `mvp1/src/views.mjs`）显示需求理解、最多 3 个候选、匹配等级、理由、evidence_id、数据库原文、来源链接、不确定性和资料不足状态。页面有加载态和错误态；`POST /match` 接收表单（或 JSON `{need}`）。
6. 不能/不应推荐时：vague 输入 → needs_clarification + 澄清问题；工具库没有覆盖 → insufficient_info / 资料不足，候选为空；模型返回的候选若全部被校验拒绝 → 页面显示“资料不足”，不展示这些候选。

## 数据模型扩展（只新增，不改坏 MVP-0）

- `opportunities.evidence_level TEXT NOT NULL DEFAULT 'public_signal' CHECK (public_signal|repeated_signal|user_validated|market_validated)`。**现有 5 条全部仍是 `public_signal`（公开问题/需求线索）**，没有升级；`user_validated`、`market_validated` 目前 0 条。没有虚构访谈/购买。
- `tool_opportunities.relation_type TEXT NOT NULL DEFAULT 'reported_issue_on_tool' CHECK (reported_issue_on_tool|potential_solution_for|verified_solution_for)`。**现有 5 条全部仍为 `reported_issue_on_tool`**（问题发生在该工具上），不是已验证解决方案；`potential_solution_for`、`verified_solution_for` 目前 0 条。MVP-1 匹配不读取旧关联。 
- 新表 `evidence`：`evidence_id`、`tool_id`/`opportunity_id`（CHECK 只能有一个、外键）、`source_url`、`source_title`、`quote`、`claim`、`source_type`、`verification_status`（verified/unverified/needs_review）、`verified_at`、`created_at`。另建索引。`quote` 是来源原文；`claim` 是人工中文能力归纳，两者分列，不把生成描述冒充原文。
- **29 条 evidence**：22 条初始工具证据 + 后来评测驱动的 JupyterLab web-based 与 PostgreSQL SQL **2 条补充** = **24 条 Tool 证据**，加上 **5 条 Opportunity Issue 正文证据**。所有 29 条 `verification_status=verified`，`pnpm mvp1:verify-evidence` 于 2026-12-15 重新 fetch 来源并验证 **29/29 title + 29/29 quote 精确子串**；结果在 `mvp1/acceptance/evidence-verification.json`。工具页面/来源标题的抓取与 `quote` 均真实存在；网页后续变化仍可能使快照过时。
- 迁移执行前备份；实际迁移后 SQLite `integrity_check=ok`、`foreign_key_check=0`，旧 `tools`/`opportunities`/`tool_opportunities` 的 14/5/5 数据值未变（由 `mvp1/tests/migration.test.mjs` 对备份副本验证）。

## 固定评测集

- `mvp1/eval/needs.json`：**22 条**自然语言需求，在第一次真实模型评测前冻结；6 类覆盖：`task`、`constraint`、`ambiguous`、`out_of_library`、`out_of_library_constraint`、`needs_human_review`。结果类别：15 recommend / 2 clarify / 3 abstain / **2 human_review_pending**（不自动评分）。
- 每条含用户输入、预期任务类型、hard/soft constraints、should_recommend、acceptable_tool_ids、required_evidence_conditions、expected_insufficient_handling、label_status；两个不确定样本明确标 `human_review_pending`，不制造金标准。标签对 **当前 14 工具证据库** 而言是参考标签，不是外部市场真值。
- `mvp1/eval/run.mjs` 调用与 `/match` 相同的 `matchNeed`。最终一次运行（2026-12-15 01:57 Asia/Shanghai；provider `aliyun-bailian`，model `qwen4-max`）：**20/20 scored outcomes correct；明确非推荐问题 5/5 正确不推荐；29/29 引用通过证据校验；0 无证据推荐；0 硬约束违规；17/17 候选解释结构完整；平均 7.05s，70,781 input / 11,198 output tokens**。详见 `mvp1/eval/latest-results.json`。
- 结果解释：这个 20/20 只表示“冻结的参考标签在这一轮输出上对齐”，不表示商业级推荐质量。口径是：应推荐样本中出现至少一个 acceptable_tool_id；应澄清样本为 needs_clarification 且无候选；应拒答样本无候选；它不惩罚额外候选，因此不是 precision@3 指标。模型输出/网络不稳定：开发中保留了 `history/` 的多次运行（18/20、19/20、19/20、17/20 含 API 超时、19/20、最终 20/20）；评测集 SHA-256 始终是 `2ac4748ebccbde58517fbaf38f7e02f1ac84dd887da0be0b94a897637081276e`，**没有因模型结果改过标签**。API 超时/429/5xx 已加最多 2 次、1.5s 间隔重试；输出结构新增容忍 non-clear 时可省略空 candidates；这些是实现修复，不是评分调整。
- 可重跑：`source scripts/env.sh && pnpm mvp1:eval`（写 `latest-results.json`，如失败可能 exit 1）需要真实 `.env.local`。`pnpm mvp1:verify-evidence` 需网络，写 `acceptance/evidence-verification.json`。

## 自动化测试与实际验收

```bash
source scripts/env.sh
pnpm test                                      # 55 tests: MVP-0 23 + MVP-1 32
pnpm start                                     # 终端 A, 实际配置 .env.local
node mvp1/tests/acceptance.mjs                 # 终端 B: 真实 LLM HTTP 7 项验收
node mvp0/tests/acceptance.mjs                 # 原 MVP-0 的 11 项运行验收（仍全 PASS）
```

- `pnpm test` 最终 **55 pass / 0 fail**；覆盖模型输出 shape、invalid JSON、unknown tool/evidence、wrong-tool evidence、unverified evidence、缺失证据、伪造 URL/quote、硬约束不被支持、资料不足、API timeout/429/500/network、重试、Mock、/match HTTP、迁移、证据数据、评测集完整性，以及原 23 个 MVP-0 回归测试。
- 真实 HTTP 验收（2026-12-15 02:00 Asia/Shanghai；provider=aliyun-bailian，model=qwen4-max）：**7/7 PASS**；`mvp1/acceptance/http-acceptance.json`。包括真实自然语言 → 候选 Obsidian 且有证据原文/来源、来源 URL HTTP 200、evidence_id 在 DB 已验证、无能力需求显示资料不足、旧页面回归。
- 凭据从既有 DSH provider 配置读取并放入本地 `.env.local`；没有写入 Git，没有打印到日志或报告；`.env.example` 无密钥。真实 LLM 验收与 Mock 运行是分开记录、分开结论：**最终真实模式**使用 qwen4-max；Mock 页面明显标注 Mock，绝不当作真实结果。Mock 模式也已通过测试并在 3211 独立启动验证。
- 浏览器 GUI / 截图：本次启动后 macOS 会话为 locked（CUA SESSION_LOCKED），未进行 Safari 点击验收；真实 HTTP 页面/DOM 证据由 `acceptance.mjs` 给出。这是记录方式的限制，不是功能失败。
- 主要已知限制：只接一个 provider、单轮（没有多轮澄清状态机）；`fit_level` 是模型分级、不是校准概率；`uncertainty` 来自模型但引用/约束校验由服务端；硬约束的机械校验仅支持已定义词表；不存储匹配历史/评测以外用户数据；来源是 2026-12-15 快照，未来变化会影响准确性；不声称推荐达到商业可用度。可延长：多轮、匹配结果含 run_id 持久化、更多证据字段/源文本全文、候选字段的 claim-level 验证。

更完整的验收矩阵、逐项证据、A–I 结论、全部文件变更和 Git 状态见 [`MVP1_ACCEPTANCE_REPORT.md`](MVP1_ACCEPTANCE_REPORT.md)。
