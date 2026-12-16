# MAIsland Studio — MVP-2.1 / R5 工具库增长兼容性维护报告

生成时间：2026-12-15 14:11（Asia/Shanghai，UTC 06:11）  
报告版本：1.0  
性质：**仅完成兼容性维护与回归测试**；不改正式工具/候选数据、不执行审核操作、不改数据库 schema。

机器可读验收记录：[mvp2_1-r5-compatibility-maintenance.json](acceptance/mvp2_1-r5-compatibility-maintenance.json)

## 0. 结论

**两处过期假设均已修复；本轮没有修改数据库数据。**

1. `mvp0/tests/acceptance.mjs` 的筛选验收不再写死媒体工具 3、开源 11（以及同一检查组原本仍碰巧为 2 的“开发工具+开源”数量），改为用现有 `listTools` 对当前数据库计算期望值。**MVP-0 HTTP 验收已由 10/11 恢复为 11/11。**
2. `mvp1/src/prompt.mjs` 不再写死 “Evaluate all 14 tools”；改为使用调用方已经传入的 `catalog.length`。在当前 21 个工具下生成的是 **“Evaluate all 21 tools in the supplied catalog”**，旧的 14 工具限制不再存在。
3. 回归：全量单元测试 **90/90**、MVP-0 HTTP 验收 **11/11**、MVP-1 真实 HTTP/LLM 验收 **7/7**，合计 **108/108**；无未解决失败。
4. 额外确认：`/tools` 显示 21 个工具；6 个新工具详情 200；`/review` 待审核 24 个且不含 6 个已批准；`buildCatalog` 21 个且不含 calibre/Upscayl；现有 matchNeed/grounding 仍接受 6 个新工具的证据、仍拒绝 pending 候选。
5. 数据库前后摘要完全一致（`69c1356e…`）；21 tools / 68 evidence / 41 candidate_events / 24 pending 未变；integrity ok、foreign key 0 行。

## 1. 只读检查结论与根因

### 1.1 项目状态

- 路径 `/Users/wang/Downloads/万事岛MAIslandStudio`；`main`；HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`；修改前 Git 状态 **118 条路径、staged 0**（均为前几轮已有工作区状态）。
- 修改前数据库：**21 tools / 5 opportunities / 5 relations / 68 evidence / 32 candidates / 155 candidate_evidence / 41 candidate_events / 41 ingest_attempts**；状态 **pending_review 24、approved 7、merged 1**。
- 修改前全表摘要：`69c1356e2387dd1b8619187a8bd06e77c5aa634c28d24653d5c450548775915c`；`integrity_check=ok`，`foreign_key_check` 0 行；schema 未改。
- 读 R4 执行报告：确认 R4 的唯一失败是 `filter` 的硬编码旧计数（实际 5 ≠ 3；同一断言组还写死开源 11，实际 16）；并确认 `mvp1/src/prompt.mjs` 当时仍写死 “Evaluate all 14 tools”。

### 1.2 问题一：MVP-0 HTTP 验收的筛选计数写死了

原 `mvp0/tests/acceptance.mjs` 的 `filter` 检查：

- `category=媒体工具` 期望 `3`；
- `tag=开源` 期望 `11`；
- `category=开发工具&tag=开源` 期望 `2`（这一项在 21 工具时碰巧仍对，但同样是旧硬编码）。

R4 后实际为 5、16、2，第一条断言以 `Expected values to be strictly equal: 5 !== 3` 失败。**根因是验收代码保存了旧工具库快照数字，而不是数据筛选功能坏了。** 当前页面和数据库的筛选结果一致：媒体工具 5、开源标签 16、开发工具+开源 2。

### 1.3 问题二：匹配 Prompt 仍写 “Evaluate all 14 tools”

`mvp1/src/prompt.mjs` 的结构是：

- `buildCatalog(db)` 从 `tools` **当前全部**工具和其 tool-linked verified evidence 组装目录；
- `matchNeed()` 调用 `buildCatalog(db)`，再把目录传入 `buildMatchMessages(query, catalog)`；
- 提示词原来固定写 “Evaluate all 14 tools”，并没有利用传入的 `catalog`。

**根因：** 14 是旧工具库数量说明；R4 后 `buildCatalog` 已返回 21 个，Prompt 文案没有随参数变化。这里没有第二套“工具数量配置”需要同步——唯一权威来源应是传入的 `catalog` 的长度。故最小修复是直接使用 `${catalog.length}`，不新增配置、不改 matcher/grounding/评分/排序规则。

## 2. 修改范围与具体差异

本轮只修改了 **3 个已授权的代码/测试文件**，未改其他产品代码：

| 文件 | 修改前 SHA-256 | 修改后 SHA-256 | 差异摘要 |
|---|---|---|---|
| `mvp0/tests/acceptance.mjs` | `dfe1a6260d8110d2486154b1c64a34d3eda84034766b49843c635e3fd0e4685b` | `d5b40a62477ec4919c44a9fc560052f3718de3f902c4fbed00ad02473054ff32` | 引入现有 `listTools`，新增只读 helper 动态算筛选期望；三组筛选不再写死数量 |
| `mvp1/src/prompt.mjs` | `2a6c454cc2cbb95906a8810de661351f1964f406debbb76b48a563fc3a69945f` | `5e0a4e7d9cfe9cd66060bac7b52a5ed2e00864712e0d19555ab4594b596004f9` | Prompt 用 `catalog.length`；顶部注释去掉 14 |
| `mvp1/tests/matching.test.mjs` | `907b97c431fd8d23b34be66c349691ded37c0307c0c52a61df4f18478effc374` | `5c64a5ccc9bfdfd1b48944944657e21e004368efe22fffd7d217b7c0030be414` | 强化现有匹配测试：对比真实 `buildCatalog(db)`、验证扩展目录（15 项）的 Prompt 不再写 14 |

### 2.1 `mvp0/tests/acceptance.mjs`

**新增（复用现有分类规则，不引入新配置）：**

```js
import { listTools } from '../src/repository.mjs';
function liveFilteredTools(filters) {
  const db = new DatabaseSync(DB_PATH, { readOnly: true });
  try { return listTools(db, { ...filters, limit: 500 }); }
  finally { db.close(); }
}
```

**`filter` 检查：** 用 `liveFilteredTools({category:'媒体工具'})`、`{tag:'开源'}`、`{category:'开发工具',tag:'开源'}` 取当前数据库实际筛选结果，断言页面显示数量等于它们的 `length`；并加了非空断言。原有的 `/OBS Studio/`、`/Audacity/` 文本断言完整保留。删掉的是过时的数字常量，不是断言或测试目的。现在三组实际值为 **5 / 16 / 2**，但都来自数据而不是写死。

### 2.2 `mvp1/src/prompt.mjs`

**修改前：**

```text
The catalog, including all evidence, follows. Evaluate all 14 tools; do not rely on any old Tool–Opportunity association.
```

**修改后：**

```js
The catalog, including all evidence, follows. Evaluate all ${catalog.length} tools in the supplied catalog; do not rely on any old Tool–Opportunity association.
```

顶部注释也从 “complete (14 tools)” 改为 “complete current tool set”。实际生成验证：live catalog 21 → system prompt 为 **21**，不包含字符串 `Evaluate all 14 tools`。**没有改**任何规则：证据唯一可引用、最多 3 个候选、1–4 evidence_ids、硬约束校验、grounding 接受/拒绝、排序/权重都没改。没有新增第二套工具数量配置。

### 2.3 `mvp1/tests/matching.test.mjs`

在不增加测试用例数量的前提下强化了既有第一条测试（所以 `pnpm test` 仍为 90 项）：

- 把 `assert.equal(catalog.length, 14)` / 硬编码 evidence 总数，改为 `assert.deepEqual(catalog, buildCatalog(db))` 及动态的 `expected` 计数；
- 对 `catalog` 再加一个临时 extra probe 项（14-tool 内存 seed → 15 项目录），调用 `buildMatchMessages`，断言出现 `Evaluate all 15 tools` 且不出现旧的 `Evaluate all 14 tools`——用来防止将来有人把动态长度改回常量。

## 3. 回归测试与 HTTP 验收结果

### 3.1 全量单元测试

`pnpm test`（Node test：mvp0/mvp1/mvp2 的 **90 个测试**）。

- R4 基线：**90 tests / 90 pass / 0 fail**。
- R5 修改后：**90 tests / 90 pass / 0 fail**。
- 专项 `node --test mvp1/tests/matching.test.mjs`：**5/5 pass**，包含上面的动态 Prompt 断言。
- 测试数量没有增加（强化既有匹配测试），因此 README 中的 `90/90` 仍然准确。没有跳过/删除断言，没有改动匹配规则。

### 3.2 MVP-0 HTTP 验收

`mvp0/tests/acceptance.mjs` 对运行中的 3210 服务：

- 修改前（R4 结果）：**10 PASS / 1 FAIL**，失败 `filter: 5 !== 3`。
- R5 修改后：**11 PASS / 0 FAIL**，`Acceptance: all PASS`。
- 现在 `filter` 通过；该检查动态读到 媒体工具=5、开源=16、开发工具+开源=2，页面计数与 `listTools(db, filters)` 一致。
- 这是回归验证的修复结果，不是把失败断言删掉：全部原有断言仍在，并新增了非空/动态期望检查。

### 3.3 MVP-1 HTTP/LLM 验收

同一 `mvp1/tests/acceptance.mjs` 脚本（为了让 outFile 不覆盖既有 `mvp1/acceptance/http-acceptance.json`，将副本和输出放在 `/tmp`；使用同一 `MVP0_DB_PATH` 和 3210 服务），修改 Prompt 后运行：

- **7/7 PASS**，provider `aliyun-bailian`，model `qwen4-max`，checked_at `2026-12-15T06:07:31.524Z`。
- 覆盖：MVP-0 页面、health 计数、`/match` 真实 LLM UI、Obsidian 真实需求、来源可达、数据库 evidence 仍 verified、超库需求仍被拒绝。
- 因此修改 Prompt 后匹配/证据校验没有退化。

**三套原有验收合计（修改后）：90 unit + 11 MVP-0 HTTP + 7 MVP-1 HTTP = 108/108 pass，0 fail。**（R4 时是 107/108，唯一失败即上述 filter。）

### 3.4 额外定向验证

- `buildCatalog(db)`：**21** 个工具；六个新工具有证据；**不含** calibre、Upscayl；目录内 63 条 tool-linked verified evidence。
- 用现有 `matchNeed` + fake provider（确定性）提交 6 个新工具各自 4 条真实 evidence：**6/6 accepted，rejected_count=0**。尝试提交 `calibre` 候选：**accepted=0、rejected_count=1**（仍被 `unknown_tool_id` 隔离）。
- live Prompt 直接检查：catalog=21 → “Evaluate all 21 tools in the supplied catalog”；不含旧的 “Evaluate all 14 tools”。
- 严格按当前筛选数据检查：`/tools` 21/6 details 200， `/review?status=pending_review` 24 且不含 6 个 approved，`/review?status=approved` 7 含这 6 个，`/health` tools=21/evidence=68。

### 3.5 真实 LLM `/match` 波动（逐条报告，不修规则）

修改 Prompt 并重载服务后，用与 R4 相同的 6 条需求各发送一次真实 `/match`；下表中的 R4/R5 都是各轮的首次尝试：

| # | 输入（摘要） | R4 首次候选 | R5 首次候选 | 变化 |
|---:|---|---|---|---|
| 1 | “同一 WiFi 下把手机照片直接传到电脑，不用微信/网盘/账号” | LocalSend | **无（资料不足）** | R4 有 → R5 无 |
| 2 | “处理 PDF：合并、拆分、压缩并 OCR，在浏览器或自己的电脑用，敏感文件不上传” | 无 | **Stirling PDF** | R4 无 → R5 有 |
| 3 | “只剪掉录屏视频头尾，不重新编码、不降画质” | LosslessCut | LosslessCut | 不变 |
| 4 | “手机视频太大，免费压成常见 MP4，旧设备可播放” | HandBrake、LosslessCut | HandBrake、LosslessCut | 不变 |
| 5 | “免费做可放大的 Logo 和 SVG 矢量图标” | Inkscape、Krita | Inkscape、Krita | 不变 |
| 6 | “免费数字绘画软件，要笔刷、图层、动画” | Krita、Inkscape、GIMP | Krita、Inkscape、GIMP | 不变 |

两轮通过数均为 5/6，但**未命中的对象不同**：R4 首次缺 Stirling PDF、R5 首次缺 LocalSend。R5 随后**原样重试** #1（同一输入、同一 provider/model），返回 **LocalSend**（HTTP 200）。因此这是真实 LLM 输出的随机波动，不是 Prompt 数量修复导致规则退化；没有为了通过率改动模型、规则或搜索。修改后的系统提示已实际使用 21；任何一次 LLM 回应都不保证特定词句必中。

## 4. 数据库与候选数据保护

| 项 | R5 修改前 | R5 修改后 | 是否变化 |
|---|---:|---:|---|
| tools | 21 | 21 | 否 |
| opportunities | 5 | 5 | 否 |
| tool_opportunities | 5 | 5 | 否 |
| evidence | 68 | 68 | 否 |
| tool_candidates | 32 | 32 | 否 |
| candidate_evidence | 155 | 155 | 否 |
| candidate_events | 41 | 41 | 否 |
| ingest_attempts | 41 | 41 | 否 |
| 状态 | pending 24 / approved 7 / merged 1 | pending 24 / approved 7 / merged 1 | 否 |

- 全表内容摘要前后同为 `69c1356e2387dd1b8619187a8bd06e77c5aa634c28d24653d5c450548775915c`；**R5 没有做任何数据库写入**。
- calibre `cand-c44d7795` 和 Upscayl `cand-c7c1f4c4` 仍 `pending_review`；6 个已批准工具仍在正式库；所有 32 个 candidate ID 不变。
- `integrity_check=ok`；`foreign_key_check` 0 行；schema 未改。
- 写前数据库备份：`.data/backups/mvp0.pre-mvp2_1-r5.20261215.sqlite`，614,400 bytes，SHA-256 `1ca4bacf47d7bd5d8b5b57963319474d22798003874f1f25aeb36b96dda806d5`，备份 integrity ok；`.data` 被 Git 忽略。
- 没有 approve/reject/merge 或候选状态变更；本轮只是改测试和 Prompt，并重载了本地服务。

## 5. Git、文件与运行环境

- 开始/结束 HEAD 均为 `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`；分支 `main` 未变。
- R5 修改前 Git 状态 118 条路径、staged 0；修改完成后 **120 条路径（新增 R5 报告与 JSON，2 条）**、staged 0。既有 118 条的其余内容没有被删除/重命名；其中只允许的 3 个代码/测试文件内容被更新（它们本来就在未跟踪状态中）。
- 修改文件清单：`mvp0/tests/acceptance.mjs`、`mvp1/src/prompt.mjs`、`mvp1/tests/matching.test.mjs`。新增文件：本报告和 `mvp2/acceptance/mvp2_1-r5-compatibility-maintenance.json`。
- 未修改既有报告、正式工具/候选数据、schema、`.env.local`/API key、LLM provider/model，未新增 npm 依赖；未 commit、push、reset、clean、切换分支。
- 修改 Prompt 后，为了让运行中的 `/match` 真正加载新模块，结束了旧的本轮本地服务进程并用**同一 3210 端口、同一数据库、同一 provider/model**重新启动；健康检查与后来的真实 LLM 验收通过。这是一次代码重载，不是改配置或改算法。

## 6. 未解决的问题与限制

1. **真实 LLM 有随机波动**：如第 3.5 节，R4 与 R5 各 5/6 首次命中，但未命中的工具从 Stirling 换成了 LocalSend；原样重试 LocalSend 成功。没有修改匹配规则来追求通过率。
2. **其他历史文档仍可能提及旧 14 工具基线**。本轮严格只改授权代码/测试位置和新增报告，未重写 README/旧报告；`mvp1/src/prompt.mjs` 的实际运行时提示已动态，依据 `buildCatalog(db)` 和传入的 `catalog`。
3. 动态 MVP-0 验收以现有 `listTools` 作为期望来源：它验证 HTTP 筛选结果与数据库过滤规则一致并保留已有名称断言；不对假想的错误分类数据做独立验证。没有新增第二套 count 配置。
4. 未做浏览器人工截图/视觉 UX 检查、安装或性能测试；本轮为兼容性维护和回归，依据实际 HTTP、真实 LLM 与自动化测试。没有执行新功能开发。
