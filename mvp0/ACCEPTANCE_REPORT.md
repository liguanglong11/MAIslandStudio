# MAIsland MVP-0 — Test & Acceptance Report

- 日期：2026-12-15（Asia/Shanghai）
- 范围：Tool + Opportunity Discovery 本地切片
- 运行环境：macOS，项目环境脚本定位的 Node v24.22.3 / pnpm 11.28.5；数据库 SQLite 文件 `.data/mvp0.sqlite`（被 `.gitignore` 忽略）
- 结论：**12 项 MVP-0 验收要求全部 PASS；`pnpm test` 23 pass / 0 fail；运行验收 11 项全 PASS**。证据来自实际启动的 HTTP server、真实 SQLite 文件与 Safari 实际交互，不是静态检查或截图代替测试。

## 1. MVP-0 验收矩阵

| 验收项 | 结果 | 实际证据 |
|---|---|---|
| 项目启动 | **PASS** | 在项目根目录 `source scripts/env.sh && pnpm start` 实际启动；stdout 显示 `[mvp0] MAIsland MVP-0 listening at http://127.0.0.1:3210`。`/health` 返回 200；`/tools` 200（`content-type: text/html`）。 |
| 数据结构 | **PASS** | `mvp0/tests/acceptance.mjs` 以只读 SQLite 连接执行 `PRAGMA table_info`：`tools`、`opportunities` 均含任务要求的全部数据字段（`tags`/`use_cases` 以 JSON 文本列存储）；`tool_opportunities` 存关联；SQLite 有主键、外键和唯一 key。 |
| 种子数据 | **PASS** | `/health` 和只读 DB 计数：**14 tools / 5 opportunities / 5 relations**。全部 14 条工具的 `official_url`/`source_url` 是官方站或官方项目地址；5 条 Opportunity 均有 GitHub Issue URL；逐条 HTTP 访问 19 条来源 URL，全部 HTTP 200（2026-12-15）。 |
| 工具列表 | **PASS** | GET `/tools` 200；HTML 含 `Visual Studio Code`、`Obsidian`、`Excalidraw` 等真实记录；DOM 文本含“显示 14 个工具”。Safari 实际加载同一页面，可访问性树含 14 个工具的标题与详情链接。 |
| 搜索 | **PASS** | `GET /tools?q=Obsidian` 实时命中 1 条且只剩 Obsidian；`q=Notebook` 返回 JupyterLab；`q=压缩` 返回 7-Zip。Safari 中实际点击搜索框、输入 `Obsidian`、回车，得到 URL `?q=Obsidian&category=&tag=` 与 Obsidian 结果卡片。 |
| 筛选 | **PASS** | `category=媒体工具` 3 条（OBS Studio / Audacity / VLC）；`tag=开源` 11 条；`category=开发工具&tag=开源` 2 条（Git / Python）；筛选参数真实作用于 SQLite 查询。 |
| 详情 | **PASS** | GET `/tools/excalidraw` 200；显示适用场景、标签、`https://excalidraw.com/`、来源类型、来源页标题 `Excalidraw Whiteboard`、`已访问核验`（检查时间 2026-12-15）。Safari 从搜索结果点击 Obsidian，看到详情和 `Obsidian - Sharpen your thinking` 来源标题。 |
| 关联需求 | **PASS** | `/tools/excalidraw` 显示“关联需求机会”及“在内网或自有环境部署 Excalidraw”；点击/访问 `/opportunities/opp-excalidraw-selfhost` 200，含 GitHub Issue URL `https://github.com/excalidraw/excalidraw/issues/1772` 和 Excalidraw 关联工具。5 条关系均可在详情互相访问。 |
| 数据导入 | **PASS** | CLI 在临时 SQLite 库实际导入一个合法 JSON 工具：exit 0、stdout `导入成功`，DB `COUNT(*) FROM tools = 1`。同一文件重复导入被拒绝并报告 `DUPLICATE_ID`；`--dry-run` 输出校验通过且不写入。 |
| 数据校验 | **PASS** | 缺 summary：`tools[0].summary: 缺少必填字段`；非法 URL：`official_url: URL 格式无效`；缺来源、非法日期、缺关联引用、重复 id、重复标准化名称/URL、文件内重复均有自动化测试。任一错误导致整体不写入：缺 summary 用例运行后数据库仍为 14 条。 |
| 自动化测试 | **PASS** | `pnpm test` 实际输出：`tests 23 / pass 23 / fail 0`，覆盖 validation、SQLite 持久化、repository 搜索/筛选/关联、importer、CLI、HTTP server 与 HTML 转义。 |
| 运行验收 | **PASS** | `node mvp0/tests/acceptance.mjs` 对已启动的 `http://127.0.0.1:3210` 执行并输出 11 个 PASS；并从 Safari 真实搜索/打开详情/查看关联需求卡片。 |

## 2. 实际执行的命令与结果

```text
source scripts/env.sh
pnpm test
$ node --test mvp0/tests/*.test.mjs
ℹ tests 23
ℹ suites 0
ℹ pass 23
ℹ fail 0
```

```text
PORT=3210 pnpm start
[mvp0] empty database seeded: {"tools":14,"opportunities":5,"relations":5}
[mvp0] MAIsland MVP-0 listening at http://127.0.0.1:3210
[mvp0] DB: /Users/wang/Downloads/万事岛MAIslandStudio/.data/mvp0.sqlite
```

```text
source scripts/env.sh && node mvp0/tests/acceptance.mjs
PASS project-startup
PASS data-structure
PASS seed-data
PASS tool-list
PASS search
PASS filter
PASS detail
PASS related-opportunity
PASS data-import
PASS data-validation
PASS runtime-acceptance

Acceptance: all PASS
```

补充真实浏览器操作：Safari 打开 `http://127.0.0.1:3210/tools` 后，搜索框键入 `Obsidian` 并回车——页面 URL 变为 `?q=Obsidian&category=&tag=`，结果为 Obsidian；点击结果进入 `/tools/obsidian`，出现来源标题与已核验链接；地址栏打开 `/tools/excalidraw`，页面出现关联需求卡片“在内网或自有环境部署 Excalidraw”及“查看需求 →”链接。页面样式与布局经 Safari 截图确认；功能通过不是由截图推断。

## 3. 种子数据与来源

所有工具来源均为 2026-12-15 实际 HTTP GET 返回 200 的官方页面（`source_link_status=reachable`，`source_checked_at=2026-12-15T00:35:00+08:00`）。来源标题是官方页面的实际 `<title>`；中文简介是对页面 title/meta 信息的转述。使用场景、分类、标签是本地策展标注，不是官方声明。

| Tool id | 名称 | 官方来源 URL |
|---|---|---|
| vscode | Visual Studio Code | https://code.visualstudio.com/ |
| obsidian | Obsidian | https://obsidian.md/ |
| excalidraw | Excalidraw | https://excalidraw.com/ |
| jupyterlab | JupyterLab | https://jupyterlab.readthedocs.io/en/stable/ |
| postgresql | PostgreSQL | https://www.postgresql.org/ |
| git | Git | https://git-scm.com/ |
| gimp | GIMP | https://www.gimp.org/ |
| vlc | VLC media player | https://www.videolan.org/vlc/ |
| obs-studio | OBS Studio | https://obsproject.com/ |
| audacity | Audacity | https://www.audacityteam.org/ |
| 7zip | 7-Zip | https://www.7-zip.org/ |
| python | Python | https://www.python.org/ |
| libreoffice | LibreOffice | https://www.libreoffice.org/ |
| firefox | Mozilla Firefox | https://www.firefox.com/ |

Opportunity 来源为 2026-12-15 读取的公开 GitHub Issue（`source_type=public_issue_tracker`、`source_state=open`、`source_link_status=reachable`；标题/状态来自 GitHub Issue API，HTTP 页面也返回 200）：

| Opportunity id | 需求名称 | 关联工具 | 来源 Issue |
|---|---|---|---|
| opp-excalidraw-selfhost | 在内网或自有环境部署 Excalidraw | excalidraw | https://github.com/excalidraw/excalidraw/issues/1772 — Self hosting Excalidraw - Umbrella issue |
| opp-jupyterlab-variable-inspector | 交互式分析时查看内核变量 | jupyterlab | https://github.com/jupyterlab/jupyterlab/issues/443 — Implement variable inspector for kernels |
| opp-obs-preview-stutter | OBS 直播或录制时预览卡顿 | obs-studio | https://github.com/obsproject/obs-studio/issues/4191 — Preview Stutter that appears in Streams/Recordings |
| opp-audacity-truncate-silence | 修剪多个音频片段之间的静音 | audacity | https://github.com/audacity/audacity/issues/3988 — "Truncate Silence" fails to work on any gaps between Clips |
| opp-vscode-web-audio-cues | Web 版 VS Code 的音频提示支持 | vscode | https://github.com/microsoft/vscode/issues/147190 — [Accessibility] Audio Cues doesn't work in web editor |

数据说明：5 条 Opportunity 是对真实公共 Issue 标题/正文的转述，不代表产品做了用户访谈；状态是检查时点快照。没有编造下载量、用户评价、价格或使用数据。

## 4. 自动化测试的覆盖点

- `validation.test.mjs`：合法 seed；缺 required 字段；URL/日期/数组类型；缺来源；输入内重复 id、标准化名称、标准化 URL；missing relation；reachable 与检查时间一致性。
- `database.test.mjs`：14/5/5 seed；二次 seed 幂等；SQLite 关闭重开仍可读；名称/关键词搜索；分类/标签/组合筛选；tool ↔ opportunity 关联；过滤选项来自实际数据。
- `importer.test.mjs`：合法工具+关联原子导入；数据库重复（id/name/URL）；缺字段/坏 URL/缺 source；输入文件内重复；所有失败都不写行；CLI dry-run、报错、真实导入与重复导入。
- `server.test.mjs`：真实 HTTP `/health`、`/` 302、列表、搜索、分类/标签筛选、详情、机会详情/搜索、404、`/import`；搜索输入 HTML 转义（阻止 `<script>` 成真标签）。
- `acceptance.mjs`（非 `node --test` 文件，需已启动 server）：上述 11 项运行验收；其中 data-import/data-validation 使用隔离的临时 DB 与真实 CLI，不修改持久化种子库。

## 5. 未完成 / 不在本轮范围内

按授权未实现：AI 智能推荐、语义检索、自动匹配评分、个性化/竞价排序、支付与商业化、完整九领域、多用户权限、完整运营后台、生产部署、完整云架构与生产合规。未执行新 PoC 或 PoC-1B；PoC-1 的历史 FAIL 没有被修改或计为通过。

本轮可接受的后续项：网页表单式导入、编辑/删除、分页、后台管理、登录/收藏、持续链接健康监控、更多真实数据。它们不改变本次 12 项 MVP-0 验收的 PASS 结论。

环境注记：项目可复现脚本的旧锁定值是 Node v24.21.0；本次运行时为 v24.22.3，`pnpm env:verify` 仍报告该版本差异（实施前即存在，未改环境脚本）。应用在该运行时已实际启动和通过全部测试。
