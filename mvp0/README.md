# MAIsland MVP-0 — Tool + Opportunity Discovery

**状态：可运行，本地验收 PASS（2026-12-15）。** 本目录是 MAIsland 首个真实产品切片：在 Mac 本地浏览/搜索工具、查看工具详情与来源、查看关联的真实用户需求，并通过最小 JSON 导入增加数据。

## 本地启动

在现有项目根目录执行：

```bash
cd "/Users/wang/Downloads/万事岛MAIslandStudio"
source scripts/env.sh
pnpm start
```

打开 **http://127.0.0.1:3210/tools**。Ctrl-C 停止。

- 首次启动会自动创建本地数据库 `.data/mvp0.sqlite`，从 `mvp0/data/seed.json` 导入 14 个工具、5 条 Opportunity、5 条关联；已有数据时不会重复导入或覆盖。
- 端口可改：`PORT=3211 pnpm start`。数据路径可改：`MVP0_DB_PATH=.data/another.sqlite pnpm start`（新路径会在空库时自动种子）。
- 无需 `pnpm install`、无需新增 npm 依赖；运行时不需要访问外网。
- 当前环境说明：`source scripts/env.sh` 后 Node 为 **v24.22.3**、pnpm 为 11.28.5；`pnpm env:verify` 仍会报告与旧锁定值 v24.21.0 的版本差异。这是实施前已有的环境漂移，本次未改 `scripts/env.sh`。本切片在该运行时上已实际启动和验收。

## 已实现功能

- `/tools`：工具列表；显示名称、简介、分类、类型、标签；搜索框；分类与标签下拉筛选。搜索匹配名称、简介、类型、分类、标签、适用场景。结果可通过链接与筛选参数刷新，不依赖前端 JS。
- `/tools/:id`：工具详情——简介、类型/分类、适用场景、标签、官方来源链接、来源类型、来源页标题、来源链接状态/检查时间、创建/更新时间，以及关联 Opportunity。
- `/opportunities` / `/opportunities/:id`：真实需求机会列表（可搜索）、详情、来源链接和关联工具。
- `/import`：最小导入说明（CLI，无复杂后台）。
- `mvp0/import.mjs file.json [--dry-run]`：JSON 导入；校验失败整体不写入并输出可定位的错误。
- `/health`：只读运行状态与计数；`/static/style.css`：本地样式。

## 最小技术基线（本切片决策）

| 项 | 本切片选择 | 理由 |
|---|---|---|
| 运行时 | 现有环境 Node.js **24.22.3** | 已安装、可复用；`source scripts/env.sh` 可定位 |
| HTTP | Node 内置 `node:http` | 一个本地发现切片不需要框架、构建链或多服务 |
| 持久化 | Node 内置 `node:sqlite`（`DatabaseSync`）+ 本地 SQLite 文件 | 真正落盘；参数化查询；foreign key/事务；无外部依赖、无需安装 |
| 页面 | 服务端渲染 HTML + 一份本地 CSS | 无 JS 也能搜索/筛选/打开详情；易测、可重复 |
| 测试 | Node 内置 `node:test` + `fetch` | 跟运行时一起复用；对真实 HTTP 响应和真实 SQLite 做测试 |
| 数据导入 | 独立 JSON 文件 + CLI | 符合“简单、最小、可重复”的导入路径 |
| 新 npm 依赖 | **0** | 避免为当前范围引入安装/构建链；不预建微服务、权限、云架构 |

这是一次**切片级最小选择**，不是对整个 MAIsland 架构的重新决策。仓库现有文档中的 Next.js、Drizzle、PostgreSQL 等仍是未冻结的候选/提案，本切片没有把它们宣布为正式栈。

## 数据结构

数据库由 `mvp0/src/db.mjs` 在打开时迁移（`CREATE TABLE IF NOT EXISTS`）。

**`tools`**（主键 `id`；`name_key`、`url_key` 分别唯一，用于明显重复检测）

`id`, `name`, `summary`, `tool_type`, `use_cases_json`, `category`, `tags_json`, `official_url`, `source_type`, `source_url`, `source_title`, `source_link_status`, `source_checked_at`, `created_at`, `updated_at`。

`tags_json`/`use_cases_json` 是 JSON 字符串数组；`source_link_status` 为 `reachable` / `unverified` / `unreachable`。`official_url` 是工具官方站/项目地址；`source_url` 是这次事实摘要实际采用的一手来源；两者均来自 `mvp0/data/seed.json`。`source_checked_at` 表示我们的 HTTP 来源检查时间，不表示对工具全部功能做过验证。

**`opportunities`**

`id`, `name`, `pain_description`, `audience`, `scenario`, `category`, `tags_json`, `source_type`, `source_url`, `source_title`, `source_state`, `source_link_status`, `source_checked_at`, `created_at`, `updated_at`。

**`tool_opportunities`**

`tool_id`（→tools.id）、`opportunity_id`（→opportunities.id）、`relationship_note`；复合主键；`ON DELETE CASCADE`。

种子数据与程序分离在 `mvp0/data/seed.json`；每条工具都有 `official_url` 与 `source_url`，每条 Opportunity 都是公开 GitHub Issue 的摘要及其可追溯 URL。`paid`、下载量、用户评价等未确认数据没有写入。分类、适用场景、标签是本地策展标注，不是厂商声明。

## 数据导入

准备 JSON（顶层对象，`tools` 数组必填；可附加 `opportunities` 和 `relations`），例如最小工具记录：

```json
{"tools":[{"id":"my-tool","name":"My Tool","summary":"用一句话说明这个工具解决什么问题。","tool_type":"示例类型","use_cases":["示例场景"],"category":"示例分类","tags":["标签1"],"official_url":"https://example.com/","source_type":"official_website","source_url":"https://example.com/","created_at":"2026-12-15T00:35:00+08:00","updated_at":"2026-12-15T00:35:00+08:00"}]}
```

```bash
source scripts/env.sh
node mvp0/import.mjs path/to/data.json --dry-run   # 只校验，不写入
node mvp0/import.mjs path/to/data.json             # 校验通过后原子写入
```

校验包括必填字段、字符串/数组/日期时间类型、http(s) URL 格式、缺失来源、输入内与数据库内的重复 id、标准化名称重复、标准化官方 URL 重复、Opportunity/关系引用不存在、同一关系重复；标记 `reachable` 必须带 `source_checked_at`。错误输出形式为 `path: 可理解说明 [CODE]`；有任何错误时整个导入不写入（SQLite 事务）。Opportunity 至少需要 `id, name, pain_description, audience, scenario, category, tags, source_type, source_url, created_at, updated_at`；关系需 `tool_id, opportunity_id`（`relationship_note` 可选）。

## 自动化测试与验收

```bash
source scripts/env.sh
pnpm test                              # 23 个 node:test 测试
# 先 pnpm start，再另开终端（同样 source env）：
node mvp0/tests/acceptance.mjs          # 对运行中的 http://127.0.0.1:3210 做实际 HTTP 验收
```

- 单元/集成测试覆盖校验器、SQLite 持久化（关闭重开）、搜索/筛选/关联查询、导入成功与失败场景、CLI、真实 HTTP 页面与 XSS 转义。
- 运行验收脚本覆盖启动、数据结构、种子数量、列表、搜索、筛选、详情、关联需求、导入、数据校验和运行流程；完整 PASS 记录与 12 项验收矩阵见 [`ACCEPTANCE_REPORT.md`](ACCEPTANCE_REPORT.md)。
- 本次实际运行：`pnpm test` **23 pass / 0 fail**；`acceptance.mjs` **11 个检查全 PASS**；Safari 也实际打开并操作了 `/tools`（搜索 Obsidian、打开详情）和 `/tools/excalidraw`（查看关联需求卡片）。

## 范围边界与已知限制

本切片按授权**未做**：AI 推荐/语义检索/自动匹配、竞价排名、支付与商业化、完整九领域、多用户权限、完整运营后台、生产部署、完整云/合规体系。没有修改 PoC-1 的历史结果，也没有运行新 PoC / PoC-1B。

已知限制：导入是 CLI 而不是网页表单；没有编辑/删除界面（重新导入拒绝重复）；没有分页（当前 14 条）；来源链接的可访问性是 2026-12-15 的检查快照，未来可能失效；`source_link_status` 不是持续在线的健康检查；没有账号/收藏；`source_state` 是记录时的公开 Issue 状态。这些不属于本轮 MVP-0 验收要求。

文件变更清单见 [`CHANGE_MANIFEST.md`](CHANGE_MANIFEST.md)。
