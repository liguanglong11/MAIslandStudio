# MAIsland MVP-0 → MVP-1 Readiness Review

- 日期：2026-12-15（Asia/Shanghai）
- 审查对象：`/Users/wang/Downloads/万事岛MAIslandStudio`，`main` @ `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`
- 目的：判断当前 MVP-0 的代码、数据模型、数据质量是否足以支撑 **MVP-1: Evidence-backed AI Matching**
- 性质：只读质量审查。**未修改源码、数据模型、需求、数据库；未启动服务器、未对现有数据库运行迁移、未导入/覆盖数据、未清理工作区、未提交/推送、未运行 PoC。** 本文件是唯一新增文件。
- 只读测试：只运行了使用内存/临时 SQLite 的现有 `pnpm test`，**23 pass / 0 fail**；对现有 `.data/mvp0.sqlite` 只做只读查询。

## 结论先行

**最终结论：PASS WITH LIMITATIONS。**

| 直接问题 | 明确回答 |
|---|---|
| MVP-0 能否作为 MVP-1 开发基础？ | **能。**现有代码、SQLite 数据、14 个工具和 23 个现有自动化测试可复用；不需要重写应用。 |
| 是否必须修改现有数据模型？ | **不需要推倒重来，但需要小幅补充。**任务级 `/match` 原型可先不迁移；一旦要声称“证据支持的匹配”或把结果用于评测，必须补：① Opportunity 的证据等级/验证状态与来源日期；② 关联的语义类型；③ 推荐理由的字段级证据引用（最好有来源摘录）。缺少这些时只能叫“字段引用演示”，不能叫已验证证据。 |
| 第一版 AI 匹配需要向量数据库吗？ | **不需要。**只有 14 条工具，一次请求即可把全部紧凑记录交给模型；不需要 embedding、向量库或 RAG 基础设施。 |
| 第一版是否需要立即接入 LLM？ | **需要“普通 LLM API”这一步才能叫 AI 匹配，但不需要立刻在第一天接。**先用固定的 30 条左右查询集和当前检索建立可重复基线；随后接入 **一个** LLM 结构化调用做“任务/约束抽取 + 受证据约束的重排和解释”。不要引入多个模型编排、微调或自建搜索引擎。 |
| 如何让推荐理由与真实证据绑定？ | 输出必须引用**数据库中真实存在的 `tool_id` + 字段 + 原文片段**；服务端校验引用存在、逐字段匹配、可追溯到 `source_url`；没有引用的理由丢弃或降级为“资料不足”。当前数据只有**记录级**来源 URL，尚无来源原文；要升级为“来源级证据”需增加小的 `tool_evidence`（摘录/定位）。 |
| 下一步具体开发什么？ | 先做 3 件小而必要的事：**（1）更正数据语义与最小证据元数据；（2）冻结评测集；（3）实现只读的 `需求 → 候选工具 + 可校验证据 + 不确定性` 的 `/match` 垂直切片**。不要先买向量库或做全站聊天机器人。 |

**不能把当前 5 条 Opportunity 当作“经过验证的市场需求”，也不能把现有 5 条 `tool_opportunities` 关系当作 AI 匹配的正例金标准。** 它们目前最多是“已确认存在的公开 Issue/缺陷/功能请求”，且这 5 条关联全部是“该问题发生在该工具上”，不是“该工具解决了这个需求”。详见 §3、§4。

## 1. 当前代码、数据模型与工作区的实际状态

### 1.1 只读基线

- 分支 `main`；HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`。
- 审查前 `git status --porcelain=v1 --untracked-files=all`：**55 条**（4 modified、51 untracked、**0 staged**）。原有 3 个 modified（`.gitignore`、`04_DEVELOPMENT_STATUS.md`、`05_HANDOFF.md`）与 31 个旧 untracked 全部仍在；MVP-0 为 `package.json` modified + `mvp0/` 20 个新文件。完整快照见附录 A。
- 审查前 `mvp0/` 为 **20 个文件**，清单见附录 B。本报告是第 21 个文件、也是本轮唯一写入。
- 当前 SQLite `.data/mvp0.sqlite`：**14 tools / 5 opportunities / 5 `tool_opportunities`**。只读查询读取实际数据库，不以 seed 或旧报告代替。
- `package.json` 仍无 dependencies；无 LLM SDK、provider 配置、embedding 或向量代码。当前路由只有 `/tools`、`/tools/:id`、`/opportunities`、`/opportunities/:id`、`/import`、`/health`（`mvp0/src/app.mjs:37-74`），**没有 `/match`**。

### 1.2 已存在的实现

- 持久化：`tools`/`opportunities`/`tool_opportunities` 三张表、JSON 文本数组、PK/FK、唯一 `name_key`/`url_key`（`mvp0/src/db.mjs:14-59`）。
- 读接口：工具列表、详情、搜索、类别/标签筛选、机会列表/详情、Tool↔Opportunity 双向关联；所有参数走占位符（`mvp0/src/repository.mjs:35-88`）。
- 写入口：JSON 导入 + 事务 + 必填/类型/URL/日期/重复 ID/重复名称/重复 URL/关联引用校验（`mvp0/src/validation.mjs:3-10,183-239`，`mvp0/src/importer.mjs`）。导入没有更新已有记录路径；重复数据被拒绝。
- 测试：本次重跑 `pnpm test`：**tests 23, pass 23, fail 0**。测试覆盖数据校验/storage/search/HTTP，但**不覆盖数据事实准确性或 AI 匹配质量**。
- 没有现成的 match request、ranking、evidence citation、prompt、evaluation 或 uncertainty 结构。

### 1.3 数据事实的只读核验（不是 HTTP 200 即算准确）

- 14 个工具的 `official_url`、`source_url`、`source_title`、`source_type=official_website`、`source_link_status=reachable`、`source_checked_at=2026-12-15T00:35:00+08:00` 已在库中。**14/14 的当前页面 title 与存储的 `source_title` 一致；14/14 官方 URL 当前返回 200；5/5 GitHub Issue API 当前可读且 `state=open`。**
- 5 个 Opportunity 的 `source_title`、`source_url`、`source_state` 与 GitHub Issue API 当前字段一致；Issue 创建时间/最后更新时间/评论数见 §3。
- 这证明链接可定位、标题没漂移；**不证明**摘要、用途、价格、平台等语义是完整的逐句原文证据。现有数据没有保存任何来源摘录或 claim locator，`source_url` 全部等于 `official_url`（14/14），是**记录级**来源而非**主张级**引用。
- 发现一个明确的互操作语义小问题：`jupyterlab` 的 `official_url` 是 `https://jupyterlab.readthedocs.io/en/stable/`（官方文档），但 `source_type` 统一写 `official_website`。该地址可访问且是官方文档，但与“官网/项目地址”的字段语义不完全一致。
- 未发现明确的工具名称或官方链接错误；抽查官方 metadata 与中文摘要未发现明显事实相反。但“没有发现错误”不等于有完整内容审核：现有摘要主要是 homepage/meta 级文案，且多数功能细节没有逐条来源。

## 2. Tool 数据模型与数据质量

### 2.1 对 AI 匹配所需信号的实际覆盖

| 信号 | 现有承载 | 判断 | 可用于 MVP-1 的方式 |
|---|---|---|---|
| 工具实际能力 | `summary`、`use_cases_json` | **部分有**：summary 多为 16–54 字官网/元信息转述；use_cases 2–3 条自由文本 | 可直接作为候选重排/解释的字段；不能当作完整能力矩阵 |
| 适用任务 | `use_cases_json`、`tags_json` | **部分有**：任务级短句与关键词，颗粒度不均 | 作为关键词召回词与 LLM 证据字段 |
| 适用人群 | 无专用字段 | **没有**；只能从 type/tag 粗猜 | 不应生成“最适合某类人”的断言；需要目标用户约束时再扩 |
| 使用场景 | `use_cases_json` | **部分有** | 与任务共用文本，不能把“能力”和“场景”当作互斥事实 |
| 输入/输出 | 无 | **没有；不可从现有 schema 推导** | 第一版不要承诺支持“输入 X→输出 Y”的可验证结论；必要时后加 |
| 使用门槛 | 无 | **没有** | 同上；不要猜难度、账号、安装门槛 |
| 平台兼容性 | 无结构化字段；只有 3/14 个 `跨平台` tag | **很少**；无具体 OS 列表 | 用户问“Mac 能用吗”时只能答“资料未覆盖”，或先把平台字段作为独立证据补上 |
| 价格/免费情况 | 无结构化字段；7/14 的 `summary` 文字中含“免费” | **只可作文本线索，不可可靠筛选** | 价格是硬约束时不可宣称已比较；先加 `pricing_status`/说明与来源 |
| 官方来源与证据 | `official_url`、`source_type`、`source_url`、`source_title`、`source_link_status`、`source_checked_at` | **记录级有；主张级没有** | 展示链接和核验时间；任何理由须落回具体字段；不得把 HTTP 200 当事实正确 |
| 可信度/更新时间 | `source_link_status`、`created_at`、`updated_at` | **不足**：14/14 的 `created_at` 与 `updated_at` 完全相同（均为 2026-12-15T00:35:00+08:00），没有内容审核状态，也没有来源发布/更新时间 | 视作“本地入库时间”，不要视作原始内容的新鲜度；排序前须补 `source_updated_at` 或明确标注“未核实最近性” |

### 2.2 具体质量问题（未改动数据）

- **T-01（中，影响匹配解释）**：`summary` 混杂了“关于来源页面”的元话术。`python` 是“Python 编程语言的官方网站；Python 是一种通用编程语言。”；`jupyterlab` 是“Project Jupyter 的 JupyterLab 文档入口；JupyterLab 是交互式计算环境。” 这些句子对“工具能做什么”的信号弱，作为推荐引文会降低解释质量。
- **T-02（中，影响约束型匹配）**：缺 `platforms`、`pricing_status`、`audience`、`inputs`/`outputs`、`skill_level`。如果把“免费 / Mac / 入门 / 输入 markdown”当硬约束，当前 14 条数据无法可靠筛选；用 LLM 从自由文本猜会制造隐性断言。不要一次补齐全部；先选 MVP-1 输入约束所需的 2 个字段。
- **T-03（高，影响“证据”）**：14/14 只有记录级官方链接和标题，没有引用片段、原文位置、抓取原文或 per-claim 验证。`use_cases`/`tags` 是策展文字，不是厂商声明。要叫“evidence-backed”，至少先给关键字段做 `tool_evidence` 的 exact quote + source URL；否则只能叫“本地记录引用”。
- **T-04（中，影响时效）**：14 条 `created_at`=`updated_at`=`source_checked_at` 完全相同；没有更新代码，也没有 `source_updated_at`。这些日期是入库/URL 检查时间，不是“工具信息最近一次变动”。
- **T-05（低到中，影响筛选与评估）**：分类 10 个、其中 **8 个是单例**；36 个不同标签中 **33 个只出现 1 次**；`跨平台` 只有 3 条，`免费` 不是标签。标签/分类有实际作用，但还不是受控词表。不要用它们当唯一硬约束或“高质量标签”的评估金标准。
- **T-06（低）**：名称、官网和来源标题目前一致，但 JupyterLab 的 `source_type`/官方文档 URL 语义不一致；`7-Zip`、`VS Code` 等常见拼写变体无别名（见 §5）。

## 3. Opportunity 数据模型与数据质量

### 3.1 当前 5 条实际是什么

| Opportunity | 来源事实（2026-12-15 API 读取） | 当前记录的性质 |
|---|---|---|
| `opp-excalidraw-selfhost` | `Self hosting Excalidraw - Umbrella issue`；2020-06-15 创建，2026-11-04 更新，149 评论，open，label `docker` | 一个自托管主题的长期汇总讨论，不是单一明确需求或市场需求验证 |
| `opp-jupyterlab-variable-inspector` | `Implement variable inspector for kernels`；2016-07-18，2022-12-06，96 评论，open，enhancement/help wanted | 明确的公开功能请求；老且仍有讨论；未验证市场规模/付费意愿 |
| `opp-obs-preview-stutter` | `Preview Stutter that appears in Streams/Recordings`；2021-02-04，2025-11-24，184 评论，open，platform/windows | 单个（至少当时 Windows 10 / OBS 26.1.1）运行问题报告，不是所有录屏用户的已验证需求 |
| `opp-audacity-truncate-silence` | `"Truncate Silence" fails to work on any gaps between Clips`；2022-11-27，2025-01-17，25 评论，open，AU3-bug/P3 | 具体缺陷报告；有明确期望（0.5s gaps），但当前记录未保存该期望/约束 |
| `opp-vscode-web-audio-cues` | `[Accessibility] Audio Cues doesn't work in web editor`；2022-04-11，2024-12-10，39 评论，open，bug/upstream/accessibility/web | 可访问性缺陷报告；标签 `upstream`，不能直接当作 VS Code 团队已承诺解决的需求 |

评论数只证明有公开讨论，不等于独立受影响用户数、付费意愿、市场容量或已访谈样本；没有找到实际用户访谈/验证材料的记录。

### 3.2 对所需需求表达信号的覆盖

| 需求信号 | 现有字段 | 判断 |
|---|---|---|
| 想完成什么任务 | `name`、部分 `pain_description` | 有任务方向；无专门的 `desired_outcome`；例如 Audacity 的 0.5 秒期望没有保存 |
| 当前痛点 | `pain_description` | 有；是对 Issue 的中文转述，不是原文引用 |
| 目标用户 | `audience` | 有文本，但为策展人推断；未标注是原文事实还是分析判断 |
| 使用场景 | `scenario` | 有但同样为推断；OBS 的 Windows 10 平台限制没有保存在场景里 |
| 期望结果 | 无独立字段 | 缺失；只偶尔出现在 name/pain 的描述里 |
| 限制条件 | 无 | 缺失；OBS 的平台、版本的例子说明这不是小问题 |
| 证据 | `source_type/source_url/source_title/source_state/source_link_status/source_checked_at` | 有记录级来源；没有证据强度、验证方法或引用片段 |

### 3.3 证据等级：当前只能到“公开问题存在”

建议的最小证据语义（不建复杂 CRM）：

1. **已确认的公开问题**：Issue 存在且可读 → 当前 5 条到此为止；仅此而已。
2. **用户需求线索**：从多个独立用户报告或明确工作流中归纳的需求 → 当前没有被系统化为这一等级。
3. **未验证的市场机会**：假设存在市场、可付费、可触达 → 当前没有支持。
4. **已由实际用户验证的需求**：有访谈/问卷/行为验证记录与日期 → 当前没有。

当前 `source_type=public_issue_tracker` + `source_state=open` **只表示来源类型和 Issue 状态**，不能表达上述 1–4 级；`reachable` 只表示 URL 可达。建议加 `evidence_level`（枚举）、`validation_status`（或合并成一个字段）和 `validation_note/validated_at` 可选，最少也要把“公开 Issue”与“已验证需求”硬分开。

### 3.4 具体质量问题

- **O-01（高，影响“需求”判断）**：全部 5 条都是 `public_issue_tracker`；没有 `evidence_level`/`validation_status`。**把 GitHub Issue 写进 Opportunity 不等于市场验证，也不等于已确认需求。** 目前 UI/数据很容易让读者误以为它们是已验证机会。
- **O-02（中，影响约束型匹配）**：没有 `desired_outcome`、`constraints`；OBS 的 Windows 10 / 26.1.1、Audacity 的 0.5 秒期望不在结构化字段里。
- **O-03（中，影响时效和排序）**：没有 `source_created_at` / `source_updated_at`；本地 `created_at` 全部是 2026-12-15，而 Issue 实际最早 2016 年。**把本地入库日期当“需求新鲜度”会误导排序。**
- **O-04（中，证据语义）**：`pain_description`、`audience`、`scenario` 是自然语言转述/推断，没标 generated 或 source quote；“原文/引用”与“策展解释”混在同一个表里。`source_title` 是原文标题，但正文摘录没有存。
- **O-05（信息性）**：`source_state` 在 2026-12-15 均为 `open`；其中 JupyterLab/VS Code Issue 已多年、评论仍存在。状态是时点快照；不要默认为“仍未解决”或“仍活跃”。当前未发现 `source_title` 与 Issue 不一致。

## 4. Tool–Opportunity 关联质量

### 4.1 结构能做什么

- schema 是 `tool_opportunities(tool_id, opportunity_id, relationship_note)`，复合主键 + 两个指向主表的外键（`mvp0/src/db.mjs:54-59`）。**结构上支持多对多**：一个 opportunity 可多行关联不同 tool，一个 tool 可多个 demands；`repository` 的两个方向查询都能返回数组（`mvp0/src/repository.mjs:57-68`）。
- 当前实际数据是 **5 个关系 = 5 对，每个 tool 1 个、每个 opportunity 1 个**；没有一组含多个候选工具，所以“多对多”只通过 schema 得到支持，**没有现实数据验证**，也没有跨工具替代关系。
- 有 `relationship_note`，可记录一句理由；没有独立 `relation_type`、`status`、`evidence_ref`、`created_at`、`created_by`。理由的来源只能回到 Opportunity 的 `source_url`，没有精确到关联行的引用。

### 4.2 关键问题：当前关联语义是“问题发生在该工具上”，不是“该工具解决需求”

逐条看：

- Excalidraw ↔ 自托管 Issue：Issue 是 Excalidraw 自托管讨论 —— **issue about Excalidraw**。
- JupyterLab ↔ variable inspector：请求给 JupyterLab 内核加 variable inspector —— **feature request for JupyterLab**。
- OBS Studio ↔ preview stutter：OBS 的 bug report —— **bug in OBS Studio**。
- Audacity ↔ Truncate Silence：Audacity 的 bug —— **bug in Audacity**。
- VS Code ↔ Audio Cues：VS Code web 的 bug —— **bug in VS Code**。

因此，这 5 条关联是在讲 **“工具当前有什么问题/缺什么”**，不是 “对用户需求而言这个工具是解决方案”。如果拿它们当 AI 正向匹配样本，会将“录屏卡顿”匹配到 OBS、将“音频修剪失效”匹配到 Audacity，这种关联在推荐意义上可能是**反向信号或缺陷线索**。

- **R-01（高，阻断作为正例标签）**：没有 `relation_type`；现有 5 条全部只能解释为 `problem_about_tool`；必须补类型或从正向评测/训练中隔离它们。
- **R-02（中，阻断 AI/人工并存）**：一个 pair 一行，没有来源/模型/置信度/审阅者/状态；不能区分 `AI-提议`、`人工确认`、`人工否定`，也不能保留两次不同匹配结果。不能在现有表里直接塞这几类而不丢审计。**建议**先不靠这张表保存 AI 结果；要存则另建小表 `match_runs` / `match_candidates`（或 `match_proposals`）并保留 `tool_opportunities` 作为人工确认关系。
- **R-03（中）**：`relationship_note` 只有一句自证式说明，没有 quote 或逐条证据；没有 `relationship_evidence_url`。`getToolsForOpportunity` 返回的 `/opportunities/:id` 展示只有工具基本字段，不显示 `relationship_note`（`mvp0/src/repository.mjs:64-68`；视图侧不展开注释），所以“关联依据”目前并未在 UI 上真正展示。
- **R-04（信息性）**：没有发现重复 pair（通过 schema PK）；5 条关联都通过外键引用；数据目前没有孤儿行。

## 5. 搜索能力评估

### 5.1 当前实现究竟是什么

`listTools` 把 `q` 按空白拆成最多 8 个 token（`mvp0/src/repository.mjs:36`），每个 token 都必须对六个字段拼接的字符串做 `instr(lower(...), ?)`（`:12-20,37`）；分隔符为空时中文一句话变成一个 token；`category`/`tag` 是精确等值筛选（`:38-39`）。没有分词器、同义词、缩写、英文译文或相关性学习；排序只给名称命中一点点优先（`:41-42`）。`listOpportunities` 是同一原理（`:71-72`）。all-MVP0 的 23 个测试证明了这些路径在**示例查询**上工作，不构成召回质量评测。

### 5.2 实测样例（只读 DB，结果数为实际查询返回）

| 查询 `q` | 实际结果 | 判断 |
|---|---:|---|
| `Obsidian`、`笔记`、`整理个人知识笔记` | 1 → Obsidian | 精确名称/词面有效 |
| `我想整理我的笔记` | **0** | 因无空格被当一个整串，中文自然语言漏检 |
| `笔记整理`、`屏幕录制`、`音频剪辑` | **0** | 词序/连续子串要求导致漏检（换成 `笔记`、`录屏`、`音频 剪辑` 能命中目标） |
| `VSCode`、`VS Code`、`7zip` | **0** | 常见缩写/拼写失败；完整 `Visual Studio Code`、`7-Zip` 才命中 |
| `database`、`notes`、`free`、`browser` | **0** | 英文常见词无法跨到中文记录（`SQL`、`Notebook` 等恰好用英文的标签仍可命中） |
| `macOS`、`免费 白板` | **0** | 无结构化平台/价格字段，且白板摘要未写“免费” |
| `OBS` | **2 → OBS Studio + Obsidian** | `instr` 子串把 `obsidian` 误召回为 `OBS`；精度有错 |
| `note` | **1 → JupyterLab**（不是 Obsidian） | 只能命中 `Notebook` 子词，不能理解 note-taking |

### 5.3 结论

- **对已知名称、已有中文词面、标签/分类精确筛选：可用。**类别筛选和标签筛选确实作用于数据，适合做结构化过滤器。
- **对 MVP-1 的自然语言输入：不能直接作为唯一候选召回器。**目前是词面子串过滤器，既漏（中文整句、缩写、跨语言、词序）也会误召回（`OBS`→Obsidian）。不能把“当前 search 返回 0”解读为“没有合适工具”。
- **不需要为此自建或立刻引入复杂搜索引擎。**目前只有 14 条 Tool，MVP-1 第一版最可靠的做法是把 **14 条全部作为候选**交给 LLM 重排（或经 LLM 抽取的 `task_terms` 后仍保留全量兜底）；召回瓶颈暂时不是首要问题。
- 若数据扩大后确实需要成熟检索：当前 Node 内置 SQLite 已编译 FTS5，且 `tokenize='trigram'` 在内存库试验能命中中文子串（`ENABLE_FTS5=1`，SQLite 3.54.1）。这是“无新依赖的成熟能力”，但**第一版现在不必上**；先在评测集上确认词法搜索不足，再决定是否用 FTS5/trigram，绝不自行实现搜索引擎。向量库更不需要。

## 6. 进入 MVP-1 的阻塞项（按“是否阻断”分级）

**没有阻断“做一个有界 MVP-1 实验”的工程性硬阻塞**：现有读写、数据、测试都可用，`/match` 可以在现有 HTTP 服务内加。**以下问题是阻断“把当前结果称为完整、可信、可验证的 evidence-backed AI matching”的 gate；跳过就必须明确降级承诺。**

| ID | 级别 | 必须处理的门槛 | 最小处理 |
|---|---|---|---|
| G-01 | **高 — 必须先做** | 当前 5 条关联是 `problem_about_tool`，不能当正向金标准 | 加 `relation_type`（`problem_about_tool` vs `solution_for_need`）；在评测集中排除现有 5 条，或先按新类型标注。**不要**把它们用于“推荐理由=该工具能解决” |
| G-02 | **高 — 必须先做** | 现有数据没有证据等级/验证状态；Issue ≠ 市场验证 | 加 `evidence_level` + `validation_status`（可先用最小枚举 `public_issue_report` / `user_need_lead` / `validated_need`）；5 条只标 public issue report；不得展示“已验证需求” |
| G-03 | **高 — 必须先做才能叫证据** | 只有记录级 source URL 和策展摘要，没有原文摘录/字段级引用；HTTP 200 不代表事实正确 | 新 `tool_evidence`（至少：tool_id、field、quote、source_url、source_locator、captured_at）或对当前最常用字段补 exact quote；API 返回 `evidence_refs` 并由服务端逐条校验。未补前 UI 只能标“记录级来源，非原文证据” |
| G-04 | **高 — 必须做才能评质量** | 没有冻结的查询集、期望工具、约束和通过标准；14 条中 8/10 类别只有 1 个工具，无法测“排序/替代选择” | 建 30 条左右冻结 `needs.jsonl`：任务、期望 tool set、硬约束、应否拒答、原因；至少覆盖同类别多候选、跨语言、无匹配/资料不足。先跑当前基线，再接 LLM。不要用现有 5 条 Issue 直接当 gold |
| G-05 | **中 — 出现即阻断该承诺** | 平台/价格/受众/输入输出等无结构化字段；用 LLM 猜是幻觉 | 第一版把“价格/平台”等约束标为 `unknown`，不承诺满足；若 MVP-1 必须有这些约束，先只加 `platforms` 与 `pricing_status` 两个字段 + 证据。不要一次扩所有字段 |
| G-06 | **中 — 质量/时效** | `updated_at` 全部相同，只是入库时间；无来源发布时间/更新时间 | 加 `source_published_at`/`source_updated_at`（可为空）；UI 不以本地 `updated_at` 当作内容新鲜度 |
| G-07 | **中 — 使用方式** | 当前搜索无法处理自然语言整句、缩写、跨语言、子串碰撞 | 不用它做唯一召回；MVP-1 用全 14 候选/LLM 提取；若扩大到需要检索，再评估 SQLite FTS5 trigram；不要自建搜索引擎 |
| G-08 | **中 — 实施前置** | 无 LLM API/provider 配置、无 `/match` 路由、无验收集、无 prompt/输出 JSON 校验 | 加一个 server-side provider 适配、一个 `/match`、严格输出 schema 与证据校验；无 key 时走 baseline 回退，不假装完成 AI |

**不构成 blocker（可后置）**：向量数据库、微调、多轮会话、用户画像、复杂匹配权重、完整 9 领域、支付、权限；都不应是第一版 `/match` 的前置条件。

## 7. 可直接复用的现有能力

1. **数据库与种子**：`tools`、`opportunities`、`tool_opportunities` 三表与 14/5/5 数据；schema/唯一 key/FK 已能支持后续扩展；不用重写存储。
2. **读取层**：`listTools`（含 category/tag 精确筛选与 `limit`）、`getToolById`、`getOpportunityById`、双向关联查询（`mvp0/src/repository.mjs`）。MVP-1 的开始可直接调用 `listTools(db,{limit:500})` 取全 14 条紧凑数据给模型；当前 `listTools` 返回值已把 JSON 列解析为数组。
3. **数据导入/校验**：`validateDataset`、`importDataset`、CLI、事务、重复检测、可读错误可继续用于增加评测用 tool 记录；无需重建导入系统。增加评测集应优先复用现有 `node:test`/临时 SQLite fixture 模式。
4. **现有来源元数据**：`official_url`、`source_url`、`source_title`、`source_link_status`、`source_checked_at`、`source_state` 可直接用于引用展示和“未核验”标记（它们只是入口证据，不是主张级证明）。
5. **UI 使用流**：列表/详情的 SSR 视图、CSS、搜索表单与工具卡片可复用；新增 `/match` 只需新的路由 + view + form，无需前端框架。
6. **测试模式**：`mvp0/tests/*` 的 in-memory DB/server/CLI 测试模式可直接扩展为匹配回归和证据校验测试；旧 23 个测试仍然应保持通过。
7. **Node 内置能力**：`fetch` 可调 LLM（如决定接）、`node:sqlite` 已有 FTS5（若以后需要）、无需安装新包。**未发现任何现成的 LLM/匹配代码可复用。**

## 8. MVP-1 的最小技术建议

### 8.1 推荐流程（最小可验证）

```
用户自然语言需求
  → [A] 一次普通 LLM API：抽取 task / hard constraints / nice-to-have / unknowns
  → [B] 候选：当前 14 条全部进入（不在早期用脆弱关键词召回卡死召回率）
  → [C] 一次 LLM 重排：只允许返回已有 tool_id、至多 3 个、逐项 fit + evidence_refs
  → [D] 服务端校验：id 存在；quote 是字段原文的子串；无引用 → 丢弃；
       约束未覆盖 → 标 insufficient/unknown，不猜
  → [E] /match 页面展示候选、引用的字段原文、source_url、限制和不确定性
```

- **A 和 C 可以是同一个模型的两个小调用（也允许一个调用合并）**：第一版先要可评估，不追求省 token；每次调用都要记录 `model`、`prompt_version`、输入摘要、输出 JSON、token/cost（本地日志即可）。不是 multi-agent，不需微调。
- **候选不必先走关键词检索**：14 条工具每条约百字，全量入 prompt 是更小、更可靠的召回；早期用全量 14 可以保证评估不被当前 search 的漏检污染。若采用“关键词召回+LLM 重排”，必须先让 LLM 把需求抽为多个 `task_terms`（中英文/同义词），再做召回，并保留全量兜底；**当前 search 只作为可选过滤/调试，不作为唯一候选门**。
- **需要的是普通文本 LLM API，不是向量数据库**。第一版不要引入 embedding、向量 store、图数据库、RAG 框架；14 条记录不需要。也不建议用“自建搜索引擎”代替。
- **数据模型最小改动**（不要全部重新设计）：
  - 必做语义补丁：`tool_opportunities.relation_type`（至少能区分 `problem_about_tool` / `solution_for_need` / candidate suggestion）和 `opportunities.evidence_level`（至少能区分公开 Issue vs 已验证需求）；`source_created_at` / `source_updated_at` 可选但建议早加。
  - 证据：新增小表 `tool_evidence(id, tool_id, field, quote, source_url, source_locator, captured_at)`。只给第一版实际会引用的字段（如 summary/use_cases/平台/价格）补 quote，不要全量史无前例地补所有字段。
  - 结果：若一开始不存 AI 结果，则无需改 schema；若需「AI 建议 + 人工确认」并存，优先新增 `match_runs`/`match_candidates`（含 run_id、query、tool_id、rank、reason、evidence_json、uncertainty、model/prompt_version、review_status），**不要复用 `tool_opportunities` 的 pair uniqueness 来承载多轮 AI 结果**，否则会覆盖人工确认或丢失历史。
  - **完全不需要改**：`tools` 主要字段、`tools` id/name/summary/use_cases/tags；现有导入校验可继续用。`pricing`/`platforms` 只在宣告支持这些约束前新增。
- **避免无证据推荐（服务端强制，不靠 prompt 自律）**：
  - 候选 id 必须在本次候选集合中；reason 必须至少有一个 `{tool_id, field, quote}`；`quote` 与数据库中该字段值做规范化后精确子串比对；`source_url` 必须来自该工具记录；不允许出现数据库没有的工具/链接/价格/平台。
  - 用 required/optional/unknown 的明确标签；LLM 不得从“未写不支持”推断“支持”。若硬约束无证据，输出 “资料不足” 或“无法判断”，而不是硬推荐。
  - 推荐只做“工具候选辅助”，不声称适合每个人；每个 reason 旁显示证据和来源链接；无证据即自动降级，不应仅靠模型自信。
- **可重复推荐质量测试集**：在 `mvp0` 外/下新增不含真实个人数据的 `mvp1/eval/needs.jsonl`（不影响现有数据）：
  - 30 条左右（如 12 个直接任务、10 个口语化/跨语言、5 个约束型、5 个无解/应拒答、3 个歧义），每条 `{query, expected_tool_ids, must_constraints, should_abstain, rationale}`；先冻结，不根据模型输出改标。
  - 跑同一集合在“无 LLM 的基线”和“LLM 版本”；指标：候选召回、Top-3 命中、证据引用合法率（服务端可机的 100%）、不支持主张数（人评应为 0）、正确拒答率、约束正确率、成本/时延。
  - 先保证 `evidence_valid=100%`、`unsupported_claim=0` 再谈排序准确率；不能拿旧 P@5=0.5933 的失败历史当通过。
- **分阶段**：阶段 1A：固定 `needs.jsonl` + 现有全量候选手工分析/基线；阶段 1B：接一个 LLM API 和 `/match` 只读路径；阶段 1C：按评测结果决定是否加 FTS/扩展平台价格字段。第一阶段不需要新基础设施。

## 9. MVP-1 建议的第一个可运行功能

**`Evidence-constrained Match Alpha`（只读，单一入口）**：

- `/match` 页面接受一句中文需求；用当前 14 条 Tool 全部作为候选；返回最多 3 个候选或“资料不足”。
- 每个候选显示：工具名、**“为什么可能适合”理由**、**引用字段的原文片段**、对应来源链接与 source 时间、**明确的 unknown/限制**；无证据的理由不显示。
- 服务端先校验证据（引用字段/原文/URL 确实属于该 tool）；校验失败时降级为“资料不足”，不能把空理由包装成推荐。第一版可以只呈现 *record-level* 来源并清楚标注“尚非来源原文的 claim 级验证”，不要夸大。
- 不做：登录、收藏、持久化用户画像、多轮对话、向量库、外部网页实时抓取、支付/商业化。
- 验收建议：用固定 30 条评测集；**证据引用合法率 100%，无人工发现的不支持主张；已知可答题的期望工具在 Top-3；无解/未知约束必须能拒答或标未知**。这是 MVP-1 的第一个端到端价值证明，而不是新的全景聊天产品。

**紧接着的开发顺序**：① 冻结评测集并跑 baseline → ② 打 3 个最小语义补丁（G-01/02/03）→ ③ 增加 `/match`、一个 LLM 调用和证据校验 → ④ 按评测结果决定是否扩大候选召回/字段。**本次审查结束后不实施 MVP-1，等待 Human 另行授权。**

## 10. 明确结论

**PASS WITH LIMITATIONS** —— 当前 MVP-0 的代码和工具基础足以作为 MVP-1 的起点，但不是可以“直接信任”的 evidence/market dataset：

- **PASS 部分**：真实可运行应用、SQLite/SSOT、14/5/5 数据、查询/筛选、验证/导入、23 个回归测试与记录级来源字段可以直接复用；无需重写或更换运行时。
- **LIMITATIONS**：① 现有 5 条 Opportunity 只是公开 Issue 报告，不是已验证市场需求；② 5 条 Tool–Opportunity 关系目前是“该问题发生在这款工具上”，不能作为正向匹配金标准；③ 没有 claim-level 来源摘录/证据等级/来源日期；④ 当前搜索是脆弱的字面过滤器，不适合当作自然语言唯一召回；⑤ 14 条、8/10 类目单例，无法单独支撑有意义的排序质量评估；⑥ 工具的价格/平台/输入输出等约束信号缺失。
- **不是 BLOCKED**：不需要重写 schema、不需要向量数据库、不需要先建设复杂检索/推荐系统。若把上述 limitations 明确限制在 scope 内并做 G-01–G-04 的最小修复，可以在现有代码内开始一个可验证的 MVP-1 垂直切片。

## 附录 A — 审查前完整 Git 状态（只读记录）

```text
 M .gitignore
 M 04_DEVELOPMENT_STATUS.md
 M 05_HANDOFF.md
 M package.json
?? 10_POC_EXECUTION_SPEC.md
?? R20_IR_EVIDENCE_RECONCILIATION_REPORT.md
?? R20_REMEDIATION_REPORT.md
?? delivery/R21_PHASE2A1C_REVIEW_PACKAGE.zip
?? evidence/poc-1/corpus.json
?? evidence/poc-1/env.txt
?? evidence/poc-1/hashes.txt
?? evidence/poc-1/params.json
?? evidence/poc-1/per-query.csv
?? evidence/poc-1/per-request.csv
?? evidence/poc-1/queries.json
?? evidence/poc-1/result.json
?? evidence/poc-1/run.mjs
?? evidence/poc-1/runtime-verify.txt
?? evidence/poc-1/summary.md
?? mvp0/ACCEPTANCE_REPORT.md
?? mvp0/CHANGE_MANIFEST.md
?? mvp0/README.md
?? mvp0/data/seed.json
?? mvp0/import.mjs
?? mvp0/public/style.css
?? mvp0/seed.mjs
?? mvp0/src/app.mjs
?? mvp0/src/db.mjs
?? mvp0/src/importer.mjs
?? mvp0/src/repository.mjs
?? mvp0/src/seed.mjs
?? mvp0/src/server.mjs
?? mvp0/src/validation.mjs
?? mvp0/src/views.mjs
?? mvp0/tests/acceptance.mjs
?? mvp0/tests/database.test.mjs
?? mvp0/tests/importer.test.mjs
?? mvp0/tests/server.test.mjs
?? mvp0/tests/validation.test.mjs
?? reports/ADR_B2_PES_V3_DRAFT.md
?? reports/ADR_B2_PES_V3_DRAFT_REVIEW_NOTES.md
?? reports/B2_PES_V3_1_FINAL_GAP_REVIEW.md
?? reports/B2_PES_V3_2_ATOMIC_AUTHORIZATION_AND_RECOVERY_REVIEW.md
?? reports/B2_TECHNICAL_DECISION_REPORT.md
?? reports/B2_TECHNICAL_DECISION_REPORT_FINAL_CANDIDATE.md
?? reports/B2_TECHNICAL_DECISION_REPORT_V2.md
?? reports/B2_TECHNICAL_DECISION_REPORT_V3.md
?? reports/round21/phase2a5-independent-review-closure/DUPLICATE_CONFLICT_OPEN_ISSUES.json
?? reports/round21/phase2a5-independent-review-closure/DUPLICATE_CONFLICT_RESPONSIBILITY_BOUNDARY_FINDINGS.md
?? reports/round21/phase2a5-independent-review-closure/GOVERNANCE_GATE_RECHECK.json
?? reports/round21/phase2a5-independent-review-closure/MANIFEST.json
?? reports/round21/phase2a5-independent-review-closure/RED_TEAM_REVIEW.md
?? reports/round21/phase2a5-independent-review-closure/STAGE_H_STAGE_I_BOUNDARY_AUDIT.md
?? reports/round21/phase2a5-independent-review-closure/STAGE_R_CLOSURE_AUDIT.md
?? reports/round21/phase2a5-independent-review-closure/T03-02_INDEPENDENT_ACCEPTANCE_REVIEW.md
```

当时计数：`git status --porcelain=v1 --untracked-files=all | wc -l` = 55；`git diff --cached --name-only | wc -l` = 0。4 modified = `.gitignore`、`04_DEVELOPMENT_STATUS.md`、`05_HANDOFF.md`、`package.json`；31 个旧 untracked 与 20 个 MVP-0 untracked 全部保留。原 3 modified/31 untracked 与本次 MVP-0 变更没有被重置/清理。**本审查只新增本报告，完成后状态应为其 +1 个 untracked、无任何 staged；未提交、未推送、未换分支。**

## 附录 B — 审查前 MVP-0 文件清单（20 个）

```text
mvp0/ACCEPTANCE_REPORT.md
mvp0/CHANGE_MANIFEST.md
mvp0/README.md
mvp0/data/seed.json
mvp0/import.mjs
mvp0/public/style.css
mvp0/seed.mjs
mvp0/src/app.mjs
mvp0/src/db.mjs
mvp0/src/importer.mjs
mvp0/src/repository.mjs
mvp0/src/seed.mjs
mvp0/src/server.mjs
mvp0/src/validation.mjs
mvp0/src/views.mjs
mvp0/tests/acceptance.mjs
mvp0/tests/database.test.mjs
mvp0/tests/importer.test.mjs
mvp0/tests/server.test.mjs
mvp0/tests/validation.test.mjs
```

## 附录 C — 本次只读核验的要点与边界

- 当前 SQLite 实际只读查询：counts `14/5/5`；`PRAGMA table_info` 与字段覆盖统计；搜索样例直接调用现有 `listTools`（只读连接）。
- 当前官方页面重新读取：14/14 `source_title` 与存储值一致、官方 URL 可访问；5/5 Issue API 的标题/状态/时间/评论数与数据库来源元数据一致（2026-12-15 查询）。评论数和 Issue 状态不等于市场需求验证。
- 只读测试：`pnpm test` 23/23 pass；没有启动 server（`server.mjs` 会 `openDatabase` 迁移），没有写现有 DB，没有导入/覆盖数据，没有新增 PoC，没有改 Clean Release。
- 所有数字、路径和相关行号均来自当前文件和本次只读查询；未以旧里程碑、自评百分比或 18% 口径抵充该评估。
