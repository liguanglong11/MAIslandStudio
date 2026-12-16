# MAIsland Studio — MVP-2.2 R2-C-01A-R1 Independent Adversarial Review Report

生成日期：2026-12-15（Asia/Shanghai）  
**审查结论：`FAIL`** — R1 确实修好了上一轮报告列出的原始失败案例，但本轮指定的对抗性输入仍能复现同根的未覆盖动作放行、否定作用域错误和 OR→AND 误判。当前不应关闭 R2-C-01A，也不应进入真实模型回归。

审查 JSON：[mvp2_2-r2-c01a-r1-independent-review.json](acceptance/mvp2_2-r2-c01a-r1-independent-review.json)。  
R1 实施报告：[MVP2_2_R2_C01A_R1_OPERATION_INTENT_FIX_REPORT.md](MVP2_2_R2_C01A_R1_OPERATION_INTENT_FIX_REPORT.md)。  
上一轮独立审查：[MVP2_2_R2_C01A_INDEPENDENT_REVIEW_REPORT.md](MVP2_2_R2_C01A_INDEPENDENT_REVIEW_REPORT.md)。

**边界：** 独立只读/对抗性审查；没有修改源码、Prompt、Schema、测试、配置、DB/Evidence；没有调用真实模型 API、没有读/输出 .env.local；没有 Git 写操作（未 commit/push/reset/clean/checkout/切分支/暂存）。仅新增本报告和审查 JSON。所有模型输出均来自本地 `fakeProvider` /已有 fixture；不是实际 Qwen/DeepSeek 结果。

## 1. 审查结论

**FAIL。** 已确认 R1 修复了上一轮给定的原始样例：
- `裁切并添加背景音乐 / 添加字幕 / 调整音量，不重新编码`：独立 `matchNeed` 均为 `needs_clarification`、0候选、rejected_count=1。
- `裁切不需要，只更换封装`：派生 remux，正确模型 scope→clear 接受；旧错误声明 cut+remux→clarify。
- `裁切、合并都行`、`裁切和合并任选其一`：needs_clarification，不再按两项必需接受。
- 上一轮独立审查的原始 3+3 个 IR-01/IR-02 失败样例均已恢复正确（另确认“裁切或者合并都可以”也正确澄清）；全量 168/168 通过。

但 R1 修复是有限的 keyword/regex 补丁，**同根缺陷仍存在且在本轮明确给的对抗清单中可见**：
1. **R1-REV-01（P1）** 仍未识别明确未覆盖操作：`裁切并把声音调大`、`裁切并改变播放速度`、`裁切并处理音频，最后合并`。其中模型声明已知 scope（cut / cut+merge）时 `matchNeed` 仍 clear 并推荐 LosslessCut，直接原样复现 IR-01。
2. **R1-REV-02（P1）** `不要只裁切，还要合并。` 被解析成 **只要求 merge**。本意是“不是只裁切，还要合并”，即 cut+merge 都需要；“不要只”不是否定裁切。正确模型 [cut,merge] 反被 gate clarify，而错误模型 [merge] 被 clear 接受。
3. **R1-REV-03（P1）** `可以裁切，也可以合并。` 被当 `cut_trim+merge` 两项必需并 clear 接受。本轮明确把该句列为备选/析取表达；系统未识别“可以…也可以…”的 OR 框式，误当 AND。
4. **R1-REV-04（P1）** R1 新改的“整个 clause 前缀只要出现否定词就否定 cue”导致**新的过度否定**：`不要降低画质地裁切`、`不需要改变分辨率的情况下裁切`、`没有字幕的视频裁切掉开头` 都被判 `no_positive_operation`，需要澄清而非 cut。这是 R1 新引入的否定范围误判。

这些是核心业务语义错误，不是 cosmetic，也不是只看测试数量就放过的问题。**不得把42个“通过”的 probe 或全量168绿灯作为 PASS 前提。** 另发现几个 P2 新边界（见 §5）以及既有 IR-03/05/06/07 需继续记录、非本轮新回归。

## 2. 实际代码调用链

- `validateNeed(query)` → trim 成 `q`；`buildMatchMessages(q, catalog)`。
- `provider.complete` → `parseModelJson` → `validateModelShape`。
  - `validateModelShape` 建 `operation_scopes`：数组、enum、非空、去重；hard 含 no_reencode 必须提供；旧 `operation_scope` 单值可归一成数组；两者冲突/非法会被拒。`output-validator.mjs:64-98`。
  - 模型输出的 requirement 有 `task/desired_outcome/scenario/...`，没有 `summary` 字段；schema 是关闭世界，新增未知字段会被 INVALID_SHAPE。
- `matchNeed`（`mvp1/src/matcher.mjs:78-126`）：仅当 `clarity==='clear'` 且 `specsForConstraint` 命中 no_reencode 时调用 `evaluateOperationIntentGate(q, operation_scopes)`。门读 **原始 q**，不读 task/summary/desired/scenario，也不读工具/证据。
- `evaluateOperationIntentGate`（`operation-intent.mjs:232+`）→ `deriveOperationIntent(q)` → `compareOperationScopes` 精确集合比较。
  - 不通过：`clarity='needs_clarification'`, `candidateList=[]`，`rejected_count += value.candidates.length`；`groundModelOutput` 在此分支不调用（仅 else）。
  - 通过：`groundModelOutput` → tool匹配/verified evidence → `checkHardConstraints` 的逐scope anchor → `filterEvidenceForOperationScopes` → 生成 `reason`、`evidence`（`matcher.mjs:24-69`）。
- `candidateList` 在 `matcher.mjs:114` 直接写成 `clarity === 'clear' ? grounded.accepted : []`，没有另一条候选返回路径。`evaluateOperationIntentGate` 仅此一处被生产代码调用（`grep`）。
- **没有 no_reencode hard**：`requiresNoReencode=false` 时不调用 operation-intent gate，只是原 `groundModelOutput`。因此 R1 parser 不处理无需该 hard 的普通需求；独立 no-hard probe 仍 clear/1候选，这是原路径，不是 R1 退化。

## 3. IR-01 对抗性测试结果

### 3.1 原始失败案例（已修复，通过）

| 原始 query | 独立结果 |
|---|---|
| 裁切并添加背景音乐，不重新编码。 | ambiguous → needs_clarification, 0候选 |
| 裁切并添加字幕，不重新编码。 | ambiguous → needs_clarification, 0候选 |
| 裁切并调整音量，不重新编码。 | ambiguous → needs_clarification, 0候选 |

### 3.2 本轮指定新对抗表达

| Query | 独立派生/结果 | 判定 |
|---|---|---|
| 裁切后加一段背景音乐，不重新编码。 | ambiguous/uncovered | PASS |
| 裁切并给视频配乐，不重新编码。 | ambiguous/uncovered | PASS |
| 裁切视频并增加字幕轨道，不重新编码。 | ambiguous/uncovered | PASS |
| 裁切并把声音调大，不重新编码。 | known cut_trim → clear → LosslessCut cev6 | **FAIL R1-REV-01** |
| 裁切后做降噪，不重新编码。 | ambiguous/uncovered | PASS |
| 裁切并旋转画面，不重新编码。 | ambiguous/uncovered | PASS |
| 裁切并改变播放速度，不重新编码。 | known cut_trim → clear → LosslessCut cev6 | **FAIL R1-REV-01** |
| 裁切并添加水印，不重新编码。 | ambiguous/uncovered | PASS |
| 裁切并调整画面颜色，不重新编码。 | ambiguous/uncovered | PASS |

以上失败均用 `matchNeed`、`hard_constraints=["不重新编码"]`、`operation_scopes=["cut_trim"]`、candidate `losslesscut` + `cev-cb072760-6` 复现：`requirement.clarity='clear'`、candidates=1、rejected_count=0。HTTP（`createRequestHandler`→`matchNeed`）也返回 200 并渲染 LosslessCut 候选/引用 cev6。**这是用户可见的错误推荐，不仅是 parser 标签。**

### 3.3 普通描述（必须不误报）

| Query | 结果 |
|---|---|
| 裁切一个带背景音乐的视频，不重新编码。 | known cut → clear accepted |
| 裁切包含字幕的视频，不重新编码。 | known cut → clear accepted |
| 裁切音量较大的视频，不重新编码。 | known cut → clear accepted |
| 裁切背景复杂的视频，不重新编码。 | known cut → clear accepted |

4/4 通过；R1对简单属性名词的区分有效。但更复杂的过去式描述仍误报（见 §5 R1-REV-05）。

### 3.4 组合表达

| Query | 结果 |
|---|---|
| 裁切、添加字幕，然后合并。 | ambiguous/uncovered PASS |
| 先添加背景音乐，再裁切。 | ambiguous/uncovered PASS |
| 裁切后调整音量并合并。 | ambiguous/uncovered PASS |
| 裁切并处理音频，最后合并。 | known cut_trim+merge → clear accepted, cev6+7 → **FAIL R1-REV-01** |

最后一句：模型 scopes `cut_trim+merge`，只引用 cev6+cev7，matchNeed `clear`，candidate LosslessCut，rejected0；额外“处理音频”被静默忽略。

## 4. IR-02 否定、AND / OR / NOT / UNKNOWN

### 4.1 后置否定与范围/转折

| Query | 实际 | 判定 |
|---|---|---|
| 裁切不需要，只更换封装。 | known remux | PASS |
| 不要裁切，只需要合并。 | known merge | PASS |
| 我不需要裁切，但需要更换封装。 | known remux | PASS |
| 裁切没有必要，只要合并。 | known merge | PASS |
| 裁切可以不做，其他操作照常。 | ambiguous/no_positive_operation | PASS（安全追问） |
| 不需要裁切，但需要合并。 | known merge | PASS |
| 不要合并，只需要裁切。 | known cut_trim | PASS |
| 不是不需要裁切，而是需要裁切和合并。 | ambiguous/conflicting_polarity | 安全但过度澄清（P2） |
| 不仅要裁切，还要合并。 | known cut_trim+merge | PASS |
| 裁切不是必须的，但如果可以也可以做。 | ambiguous | PASS（条件/不确定） |
| 不要只裁切，还要合并。 | **known merge**（应为 cut_trim+merge） | **FAIL R1-REV-02** |

`不要只裁切，还要合并`: 独立 matchNeed model `["merge"]`+cev7 → clear 候选 LosslessCut；model 正确 `["cut_trim","merge"]`+cev6/7 → needs_clarification（因为 gate 派生 merge，认为多声明 cut）。这是“不要只”被误当操作否定；与相邻正例 `不仅要裁切，还要合并`→both 的差异纯属表面同义词。

### 4.2 普通描述性否定

| Query | 实际 | 判定 |
|---|---|---|
| 不要降低画质。 | ambiguous/no_explicit_operation | PASS（无操作） |
| 不需要改变分辨率。 | ambiguous/no_explicit_operation | PASS（无操作） |
| 不要让视频变模糊。 | ambiguous/no_explicit_operation | PASS（无操作） |
| 裁切时不要损失画质。 | known cut_trim | PASS |
| 不要重新编码，只更换封装。 | known remux | PASS |
| 画面不可或缺的部分不要裁掉。 | ambiguous/ambiguous_expression | **既有 IR-06（裸“或”），R1未改；不列为新回归** |

### 4.3 AND / OR / NOT / UNKNOWN 分类

| 类别 | Query / 实际 | 判定 |
|---|---|---|
| AND | 明确要求裁切并合并 / 先裁切再合并 / 必须同时裁切和合并 / 裁切完成后还要合并 → 全部 known `[cut_trim,merge]` | PASS |
| OR | 裁切、合并都行 / 裁切和合并任选其一 / 裁切或者合并都可以 / 裁切或合并均可 / 二选一，裁切或者合并 → ambiguous | PASS |
| OR | **可以裁切，也可以合并** → known `[cut_trim,merge]` → clear | **FAIL R1-REV-03** |
| UNKNOWN | 不确定是裁切还是合并 / 可能裁切，也可能合并 → ambiguous | PASS |
| NOT | 不要合并，只需要裁切 → cut；`不要只裁切，还要合并` → merge | 前者PASS，后者 **FAIL R1-REV-02** |

`可以裁切，也可以合并`: 用户列在“备选表达”组，语义上提供两个可选方案而不是明确说两项都要。R1 的 AMBIGUOUS 正则只有“都可以”、“都行”等，未捕获“可以…也可以…”/“既可以…也可以…”框式；模型声明两项时 gate 以 known both 通过（clear、LosslessCut、cev6+7）。这是 OR→AND 误判。

## 5. 新发现与缺陷分级

**分级口径：** P0=无特定边界、普遍合法路径可直接硬约束错误放行；P1=明确复现、直接违背本轮必须验收的核心语义并可能错误推荐/丢弃明确需求；P2=安全但过度澄清、描述句误报、覆盖测试缺口；P3=一般改进。**P0:0；P1:4；P2:3；P3:0。**

### R1-REV-01 — P1 — 未覆盖操作仍被静默忽略（原 IR-01 未真正关闭）
- **文件/位置：** `mvp1/src/operation-intent.mjs:41-44` 的 `UNCOVERED_ACTION_RE`/`UNCOVERED_VERB_OBJECT_RE`，`hasUncoveredOperation:126-128`。
- **触发：** `裁切并把声音调大，不重新编码。`；`裁切并改变播放速度，不重新编码。`；`裁切并处理音频，最后合并。`
- **实际：** 前两句派生 known `["cut_trim"]`，matchNeed clear、LosslessCut、cev6、rejected0；第三句派生 `["cut_trim","merge"]`，clear、cev6+cev7、rejected0。
- **预期：** 明确未覆盖操作 → ambiguous → needs_clarification、candidates=[]。
- **根因：** 新动宾 regex 的方向/词项有限：“把声音调大”是对象在动词前，且用于这种句式的“声音/调大”没被覆盖；“改变播放速度”的动词“改变”未列；“处理音频”的“处理”/“音频”未列。审查原始列表里的 3 个仅替换了名词，换个同义动词或语序又漏掉。
- **影响：** 用户额外要求的操作仍不被计入任何证据验证，系统照常推荐工具。P1，直接复现原 IR-01 的失败模式。
- **复现：** `matchNeed` + `fakeProvider`，`hard_constraints:["不重新编码"]`，`operation_scopes:["cut_trim"]`（或 cut+merge），`candidates:[{tool_id:"losslesscut",evidence_ids:["cev-cb072760-6"(+cev7)]}]`。

### R1-REV-02 — P1 — “不要只裁切，还要合并”把 cut 错排除
- **文件/位置：** `operation-intent.mjs:51-52,108-110`（`NEGATION_BEFORE_RE`/`hasNegationBefore`）与 derive。
- **触发：** `不要只裁切，还要合并。`，模型 scopes `["merge"]` 或 `["cut_trim","merge"]`。
- **实际：** 派生 known `["merge"]`。模型只声明 merge+cev7 → clear 推荐 LosslessCut；模型正确声明两项+cev6/7 → needs_clarification。预期是 cut+merge（或至少不可将 cut 排除）。
- **根因：** `NEGATION_BEFORE_RE` 只要 cue 前的整个 clause 中出现“不要”即标记否定，未区分“不要只/不要只是”是对“只”的否定（“不仅…还…”）。相邻正例 `不仅要裁切，还要合并` 输出 both，说明同一语义被表面词形分叉。
- **影响：** 丢失用户明确指定的操作，候选仅 merge；同时错误拒绝正确模型声明。这是 IR-02 否定作用域的核心反例。

### R1-REV-03 — P1 — “可以裁切，也可以合并”被当 AND
- **文件/位置：** `operation-intent.mjs:45-46` `AMBIGUOUS_EXPRESSION_RE`。
- **触发：** `可以裁切，也可以合并。`；模型 scopes `["cut_trim","merge"]` + cev6+cev7。
- **实际：** 派生 known both → clear、LosslessCut、rejected0。
- **预期：** ambiguous → needs_clarification（该句是选项/允许两个备选，未明说两者都必须）。
- **根因：** regex 有“都可以”“都行”，但没有“可以…也可以…”“既可以…也可以…”等 OR 框式；未识别两句中的备选关系。
- **影响：** OR 被提升为 AND；形成用户未明确要求的两项必需集合且被接受。这是本轮明确要求测试的备选表达。

### R1-REV-04 — P1 — 新前缀否定扫描把无关的质量否定误套到操作上
- **文件/位置：** `operation-intent.mjs:51-52,108-110`。
- **触发：** `不要降低画质地裁切，不重新编码。`；`不需要改变分辨率的情况下裁切，不重新编码。`；`没有字幕的视频裁切掉开头，不重新编码。`；`不想损失画质地裁切，不重新编码。`
- **实际：** 全部派生 ambiguous/`no_positive_operation`；matchNeed 给 needs_clarification/0候选，即便模型正确给 `["cut_trim"]`+cev6。预期是 known cut_trim。
- **根因：** hasNegationBefore 从旧版“紧邻 cue 的10字符后缀否定”变成“整个 clause 前缀只要含 不需要/不要/不想/没有 等词”；没有句法归属，把“不要降低画质”“没有字幕”等修饰语当成 cue 的否定。R1 之前这些句可识别 cut；这是新引入的 false-negative 回归。
- **影响：** 一致性的普通清晰请求被错误追问（安全但功能失败），且正正命中本轮强调的“判断否定词究竟作用于哪个操作”；不是原文提醒的“安全拒绝”可取路径，因为该句意图明确。

### R1-REV-05 — P2 — 动宾覆盖 pattern 对过去式属性描述过度澄清
- **文件/位置：** `operation-intent.mjs:43-44`。
- **触发：** `裁切一个加了背景音乐的视频，不重新编码。`；`裁切一个已经添加了字幕的视频，不重新编码。`；`裁切一个做过降噪处理的视频，不重新编码。`；`裁切一个加了水印的视频，不重新编码。`；`裁切一个已经旋转过画面的视频，不重新编码。`
- **实际：** 全部 `ambiguous/uncovered_operation` → needs_clarification。它们只是“素材属性”（有一个已加配乐/字幕/降噪的源视频），不是要求执行这些操作。对应简单描述（“带背景音乐”“包含字幕”）却 clear。
- **根因：** regex 只识别动词+媒体对象，无法区分“加了/已经添加了/做过/了”等描述性定语和祈使请求。
- **影响：** 安全方向（clarify）但显著降低可用性，且违反本轮要求“区分用户要求执行 vs 描述素材属性”。P2。

### R1-REV-06 — P2 — 双重否定+转折无法解析，退化为 conflicting_polarity
- **触发：** `不是不需要裁切，而是需要裁切和合并。` → ambiguous/conflicting_polarity → needs_clarification。语义应为“不是不需要裁切；而是裁切和合并都需要”。
- **影响：** 安全过度澄清，无错误候选；显示否定作用域/双重否定仍不完整。列为 P2，不作为本轮唯一阻断。

### R1-REV-07 — P2 — R1 回归测试未覆盖上述主要对抗类
- 当前新文件13组/20个原用例/全168均通过；但针对本审的 5 个错误行为、4个质量前缀否定、5个过去式描述均未覆盖。现有 R1-01 只试原始三项，R1-05只试无歧义的前缀/重复否定；R1-06 未试“也可以”。说明绿灯的语义覆盖不足。
- **建议：** 修复后把本报告所有失败原句加入 matchNeed 级测试，并加“普通描述/质量限定语”负向样例；不能只继续扩词。

## 6. 端到端绕过 / 兼容 / 回归结果

单独使用 fakeProvider + 实际 `matchNeed`：
- 模型改 `task`、`desired_outcome`、`scenario` 以试图绕过：ambiguous query 仍 needs_clarification、0候选、rejected1。`summary` 不是当前模型输出 schema 字段（或未知键会被 shape validator 拒），无法设置。原始 q 仍是唯一依据。**PASS**
- 额外声明 scope（cut请求声明 cut+remux）：needs_clarification、0候选。**PASS**
- legacy `operation_scope` 单值：错误的 remux 仍 needs；正确 cut clear accepted；hard 未提供 scopes 时 validator INVALID_SHAPE。**PASS**
- gate 失败时无继续候选路径：`candidateList = clarity==='clear' ? grounded.accepted : []`；gate失败分支不调用 groundModelOutput；搜索只有一处gate调用。**PASS**
- `needs_clarification` 阻止候选：所有上述 needs 均 candidates=[]；独立及现测试一致。
- 不含 no_reencode hard 的普通需求：无 gate 调用、行为未变（probe no-hard query clear/1候选）。R1 parser只在 no_reencode gate 使用。**PASS**
- 端点 HTTP：用真实 `createRequestHandler` + matchNeed fixture 对 `裁切并把声音调大`、`可以裁切，也可以合并`、`不要只裁切，还要合并`，均 HTTP200 输出候选 LosslessCut（分别指 cev6/cev6+7/cev7），确认这是用户可见推荐而非内部标签。 
- `checkHardConstraints`、逐scope anchor、D filter、correct tool等原逻辑未改；全下 20/16/17/8 测试通过。

## 7. 测试结果

**独立重跑（仓库测试，都是有效本地 fixture；不是真实模型）：**

| 测试 | 结果 |
|---|---:|
| 全量 `pnpm test` | **168/168 PASS**, fail0, exit0, 3771.66ms |
| R1 新专项 | **13/13 PASS**, 234.74ms |
| R2-C-01A 语义 | **20/20 PASS**, 332.58ms |
| I-03 | **16/16 PASS**, 103.71ms |
| 旧 R2-C-01 | **17/17 PASS**, 330.66ms |
| Schema/Validator | **8/8 PASS**, 155.24ms |

- 原有仓库测试：168 全通过（含 HTTP fixture）；不改旧逻辑/其他16 canonical 的 A16、Excalidraw anchor。没有删除测试；R1 只按新规格调整 A2 的纯显式否定预期并新增13组。
- **新增独立内存 probe：** 对上述所有对抗 query 调 `deriveOperationIntent` 及部分 `matchNeed`，结果见 §3-§5、`/tmp/maisland-r2c01a-r1-review-probes.json`；它们独立于仓库测试，发现 5 个误推荐/作用域 case 等。
- **真实 HTTP fixture：** 既有 HTTP测试通过；另用 createRequestHandler+matchNeed 对 3 个 failed query HTTP 复核，确认200候选。
- **真实模型 API：** 0次，未测试新Prompt实际遵从率。旧 E2E artifact 不是新模型回归，不能宣称已做。
- **全量通过不等于通过本次审查**：测试未含上述对抗表达；因此 FAIL。

## 8. 数据库与 Git 基线

- **DB：** tools21、evidence89、linked84、verified89、candidate_events41、pending24、catalog84（审查开始）；digest `9b78cf46a552df1fb3d79e81571afc13175fbdbe48912cc59e56681359874b56`；file SHA `b23b8c3c1210c87a17cba53cb5432845b94092207da11df3a40666fbe080beef`；integrity ok；FK0。测试与 probe 后不变（最终复核见 acceptance）。
- **Git：** HEAD `98acba8a…`、branch `main`；审查前 162条、staged0；只新增两份 review 交付物后应 164条；没有 commit/push/reset/clean/checkout/切分支/暂存；没有覆盖既有工作区修改。未读/未改 .env.local。

## 9. 既有问题是否因R1新建回归（仅核验）

- IR-03 非 anchor 最终 Evidence仍保留：probe `cev1,cev6,cev8` → clear 三段仍全；保持原样。
- IR-05 模型漏 hard `不重新编码`：hard=[] 仍 clear/1候选，gate不运行；保持。
- IR-06 裸“或”误伤：`画面不可或缺…` → ambiguous_expression；保持。
- IR-07 gate失败 requirement.operation_scopes 仍残留模型值：`裁切或者合并都行` + scopes cut → needs_clarification，requirement里仍 `["cut_trim"]`；保持。
- 这些都未在本轮授权修复范围内；本审查不要求修、也不把它们算作新 P1 回归。它们为下一阶段残余风险。

## 10. 剩余风险与建议

**结论：`FAIL`。** 原 3+3 原始样例修复不能覆盖本轮的对抗性要求；至少 4 个P1语义错误仍存在（含 3 个被明确提供的测试句），且 R1 新逻辑引入新的否定范围误判。全168绿只能证明原回归未破，不能证明目标已达成。

- **是否建议关闭 R2-C-01A：否。**
- **是否建议进入真实模型回归：否**（至少先修 P1、补相应测试并重新独立复审；真实模型的 Prompt 遵从率也仍未测）。
- **下一步：** 修复要点包括（只建议，不实施）：
  1. 未覆盖动作解析扩充到“对象在动词前/“…大/…”/同义动词/‘处理音频’”；不要把此作为一般词表扩张的借口，需按本轮测试清单验证。
  2. 处理“不要只/只是/不仅要…还…”等“只/不仅”结构，正确判为 both 或保留歧义，不可把“不要只”删除 cut；同时保留 `不要裁切` 的合法否定。
  3. 把“可以…也可以…/既可以…也可以…”列为 OR/待澄清（不能按两个必需 scope 放行）。
  4. 否定前置只按与 cue 紧邻的作用域判定，不要把“不要降低画质/没有字幕”等限定语误当操作否定；在 `matchNeed` 级补所有失败样例。
  5. 不加修复之外的范围：不要改 IR-03/05/06/07或 DB，不调用真实模型。
- **停止：** 本审查只读，完成上述报告后立即停止；不自行修复。
