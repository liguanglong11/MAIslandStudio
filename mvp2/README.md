# MAIsland MVP-2 — 工具库增长与智能数据采集

在现有 MVP-0 / MVP-1 上增量实现：**发现 → 抓取原始来源 → AI 整理 → 去重 → 原文核验 → 待审核 → 人工批准入库或合并到已有工具 → /match 推荐**。

完整实测记录见 [MVP2_ACCEPTANCE_REPORT.md](MVP2_ACCEPTANCE_REPORT.md)，机器可读摘要见 [acceptance/real-run.json](acceptance/real-run.json)。未新增 npm 依赖。

## 本地启动

```bash
cd /Users/wang/Downloads/万事岛MAIslandStudio
source scripts/env.sh
pnpm start
```

默认地址 `http://127.0.0.1:3210`：

- `/collect` — 官网/GitHub URL 采集入口与 GitHub 关键词发现
- `/review` — 待审核 / 已入库 / 已合并 / 已拒绝候选队列
- `/candidates/:id` — 来源原文与 AI 整理对照、evidence、疑似重复提示、审核操作及“合并到已有工具”
- `/match` — 原有 MVP-1 AI 匹配；只有正式 `tools` 才参与
- `/tools`、`/opportunities` 等原页面不变

启用真实 LLM 使用现有 `.env.local` 中 `MVP1_LLM_*` 配置；`MVP1_LLM_MODE=real` 为默认。`MVP1_LLM_MODE=mock` 时 `/match` 和采集都使用**明确标注的 Mock**（采集 Mock 仍会真实抓取来源并经过正常 shape/quote 校验，但结果不是真实 LLM）。真实模型验收记录中使用 `aliyun-bailian` / `qwen4-max`。

可用环境变量：`PORT`、`MVP0_DB_PATH`（只在隔离 DB 上做验收时用，不覆盖主库）、`MVP1_LLM_MODE`、`MVP1_LLM_PROVIDER`、`MVP1_LLM_MODEL`、`MVP1_LLM_BASE_URL`、`MVP1_LLM_API_KEY`、超时/重试配置。密钥只在 gitignored 的 `.env.local` 或进程环境里；不要打印、复制到源码、测试或日志。安全模板见 [`.env.example`](../.env.example)。

## 支持的数据来源

1. **官方网站 URL**：`fetch` 真实访问；解析 `<title>`、meta description、标题结构、可读正文和链接；保留 server-observed final URL、HTTP 状态、抓取时间、内容 SHA-256 与可见正文快照（最多 60,000 字符）。
2. **GitHub 仓库 URL**：公开 GitHub API 获取仓库描述、topics、语言、license、stars、homepage 等；再取默认 README（base64 解码）。不依赖浏览器渲染。
3. **关键词发现**：`POST /collect/discover` 调用 GitHub 公共 Search API，最多展示 5 条仓库线索；它**不直接创建候选、入库或推荐**，需点击“采集这个仓库”。

匿名 GitHub API 配额有限（本次机器读数为 core 60 次/小时、search 10 次/分钟），HTTP 错误/限流会显示并记录。当前不接应用商店、付费第三方平台，也不做 JS 渲染爬虫。

## 采集与核验流程

- 服务端只接受 `http(s)` URL；官网和 GitHub 仓库由 URL 形态识别。
- 抓取失败（404、超时、网络、非 HTML 等）不创建候选；`ingest_attempts` 记录输入、状态、HTTP 状态和错误，采集页显示最近尝试。
- 将抓取来源作为**不可信数据**交给现有 LLM provider。模型返回严格 JSON；未知字段留空/未知，不提供 `official_url` 字段给模型，官网以 server 观察到 URL 为准；GitHub 的 repo URL 与 license 以 API 值为准。
- 服务端 shape 校验要求：必须有 name/summary/tool_type/category/tags/core_features/use_cases；额外顶层字段拒绝。非法 JSON/缺字段/未知字段不创建候选。
- `evidence` 是模型提议的候选 claim + quote；服务端对每条 quote 做空白归一化后的**精确子串**核验，必须出现在本次抓取的 `title/description/headings/正文`（GitHub 则为 description/topics/license/README）中。未命中标 `failed`，不能批准；命中标 `verified`。
- **verified 只表示 quote 确实来自本次抓取快照，不代表它是市场事实或产品承诺。HTTP 200 也不等于内容真实。**
- 无来源支持的 platform、website license、pricing_note 会被服务端置空；repo_url 必须是页面真实 GitHub 链接之一（页面仅有一个 repo 链接时可自动关联）。仍需要人工核对 AI summary/core_features。
- 待审核候选可 `POST /candidates/:id/recheck` 重新访问来源并再次核验 quote/hash；批准后不再允许改动证据。

## 去重

- 规范化 official_url、repo_url、source_url 后精确比较现有 tools 和 pending/approved candidates。
- 名称相似度（归一化后相等、包含、词集合 Jaccard、Levenshtein 比率）达到 0.86 时标记疑似。
- 候选保存 `duplicate_of_tool_id` / `duplicate_of_candidate_id` / `duplicate_reason`；**绝不自动覆盖已有工具**。
- 批准疑似重复候选时，必须显式提交 `confirm_duplicate=1`（界面有“已人工确认不是重复”勾选）。若与已有 name/url 唯一键真正冲突，事务回滚并返回明确错误；原记录不变。

## 人工审核

状态：`pending_review` → `approved` / `rejected` / `merged`。只有 pending 可操作；`reviewed_at`、`review_note`、`merged_at`、`merged_into_tool_id` 和 `candidate_events` 保存时间、目标与状态变化。

- `/review` 默认显示待审核队列，也能切换已入库/已拒绝/全部。
- `/candidates/:id` 左右对照“原始来源（抓取快照）”与“AI 整理结果（待人工确认）”，并显示 evidence 的 verified/failed、来源 URL、时间、hash、重复警告、来源页实际 GitHub 链接和事件记录。
- 批准：事务中插入 `tools` 和 **仅 verified** 的 `evidence`，复制 core_features/platforms/license/repo_url/pricing_note，然后更新 candidate。没有 verified evidence 时直接拒绝批准。
- **合并到已有工具**：候选详情页提供 pending 合并表单，选择已有 `tools` 中目标工具；页面展示目标名称/ID、候选来源、即将合并的 verified 数量、合并后官网与 GitHub 地址，并由人工勾选确认。服务端只复制候选 current `verified` evidence，事务内更新该工具 `official_url/url_key/updated_at` 并把候选标为 `merged`；不新建 tool，不改其它工具字段；重复合并、evidence ID 冲突、官网 URL 冲突或事务错误整体回滚。重复内容 evidence（同 target/source_url/quote）按跳过计数，不重复写入。
- 拒绝：只改 candidate 与事件，不写 tools/evidence。
- 通过 GET 看不到表单；所有会改状态的入口均为 POST。

## 主要数据模型

迁移是幂等、追加式；原 `tools/evidence` 字段不被重写。

- `tools` 新列：`repo_url`、`license`、`platforms_json`、`core_features_json`、`pricing_note`。
- `tool_candidates`：来源 kind/url/title/httpStatus、`raw_snapshot_json`（抓取原文文本/元数据）、`proposed_json`（AI 整理）、状态/审核时间/审核备注、approved tool、合并时间与 `merged_into_tool_id`、重复引用、最近复核。
- `candidate_evidence`：候选级别的 quote/claim/source/verification_status/verified_at（不是正式 evidence）；批准时复制到 `evidence`，tool_id 指向新工具。
- `ingest_attempts`：每次抓取/发现的输入、时间、结果、HTTP 状态和错误。
- `candidate_events`：created、recheck_ok、recheck_failed、approved、rejected 审计事件。

## 关键模块

- `src/fetcher.mjs`：官网 HTML 抓取、GitHub API/README、搜索、超时/大小/错误处理。
- `src/html.mjs`：无依赖的 title/meta/标题/正文/链接提取。
- `src/extraction.mjs`：LLM 提示、shape 校验、quote 精确匹配、防猜测约束。
- `src/candidate-store.mjs`：SQLite 候选、证据、去重、审计、批准/拒绝事务、合并到已有工具（事务）、重新核验。
- `src/growth-service.mjs`：采集/发现/复核编排。
- `src/views.mjs`：采集页、审核队列、候选详情（复用 mvp0 layout/CSS）。
- `src/mock-provider.mjs`：只用于显式 Mock 的确定性采集返回；真实验收不使用。

## 测试

```bash
pnpm test                                        # 90/90
node mvp0/tests/acceptance.mjs                   # 11/11 (needs server)
node mvp1/tests/acceptance.mjs                   # 7/7 real HTTP (needs server + real config)
```

MVP-2 的 35 个测试（含 7 个 merge 测试）使用 fake fetch/provider（不触网、不调用真实 LLM）或本地 DB 副本、真实 SQLite 和本地 HTTP；覆盖官网/GitHub 抓取、AI shape、quote 真假、失败、重复、pending 隔离、批准/拒绝、合并到已有工具、事务回滚、evidence 归属、无证据阻断、重新核验、/match 集成与迁移。它们只证明程序行为，不是真实来源/真实 LLM 验收。真实验收见报告。

## 已知限制

- 只做单 URL / 单仓库同步采集，没有后台队列、定时爬虫、重试队列。
- 官方网站只保存可读文本/元数据快照（不保存整份原始 HTML/响应头）；JS 动态渲染站点可能失败；不接 PDF/应用商店。
- GitHub 匿名 API 限流；未使用 token。
- 自动平台/价格/license 识别只是启发式约束；候选仍必须人工审核。名称相似度只是提示，不是概率级等价判断。
- 本地单操作员，无登录/权限/审批人身份；`reviewed_by` 不存。
- 已批准或已合并的正式 evidence 不在本阶段重新核验或编辑；重新访问核验仅用于 pending 候选。合并只允许 pending 候选发起，不会因为合并再次创建工具。
- 不是生产部署、自动运营或商业推荐质量评估。

合并功能的实测与数据前后状态见 [MVP2_MERGE_REPORT.md](MVP2_MERGE_REPORT.md) 与 [acceptance/merge-run.json](acceptance/merge-run.json)。
