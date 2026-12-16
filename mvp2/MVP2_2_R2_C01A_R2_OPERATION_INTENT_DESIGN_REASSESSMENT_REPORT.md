# MAIsland Studio — MVP-2.2 R2-C-01A-R2 操作意图解析方案重新评估报告

日期：2026-12-15（Asia/Shanghai）  
任务性质：**只读技术调查 / 方案评估**；不是实施。  
**技术结论：停止继续修补现有规则解析器；采用“同一模型调用产出 quote-grounded 结构化操作意图 IR + 服务端确定性验证”的混合方案（方案三）；本轮不实施。**

验收 JSON：[mvp2_2-r2-c01a-r2-operation-intent-design-reassessment.json](acceptance/mvp2_2-r2-c01a-r2-operation-intent-design-reassessment.json)。  
输入：[R1 独立对抗审查](MVP2_2_R2_C01A_R1_INDEPENDENT_REVIEW_REPORT.md)、[R1 独立审查 JSON](acceptance/mvp2_2-r2-c01a-r1-independent-review.json)、R1 实施报告/验收。

## 0. 实际检查范围与只读状态

检查过（实际读到源码/测试）：`mvp1/src/operation-intent.mjs`、`matcher.mjs`、`constraint-check.mjs`、`constraint-definitions.mjs`、`output-validator.mjs`、`match-output-schema.mjs`、`prompt.mjs`、`eval/run.mjs`；`mvp1/tests/r2c01a-operation-semantics.test.mjs`、`r2c01a-r1-operation-intent.test.mjs`、`i03-hard-constraints.test.mjs`、`r2c01-operation-scope.test.mjs`、`match-output-schema.test.mjs`；以及两轮独立审查/R1报告及其JSON。
只读重跑：全量 `pnpm test` **168/168 PASS**，R1专项 **13/13 PASS**；没有真实模型调用；没有读取或修改 `.env.local`。仅新增本报告和R2 JSON：Git HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`、branch `main`、staged 0；工作区 164→166。DB digest `9b78cf46…`、tools21/evidence89/linked84/verified89/candidate_events41/pending24/catalog84、integrity ok、FK0 均未变（完整基线在JSON）。

**重要：** 168 绿仅证明原回归没有破，不是本次设计已被接受，也不证明语义需求已满足；四类P1在当前代码上可直接复现。

## 1. 当前代码调用链（真实生产路径）

1. `validateNeed(query)` 取得 trim 后的 **原始 q**；`buildMatchMessages(q, catalog)`。
2. 模型 JSON → `parseModelJson` → `validateModelShape`（`match-output-schema.mjs` 为 strict object `additionalProperties:false`，`REQ_KEYS` 不含 `operation_intent`）。
3. `output-validator.mjs:64-98`：`operation_scopes` 数组校验（enum、非空、unique、unknown 只可单独），`hard_constraints` 含 no_reencode 时条件必填；旧 `operation_scope` 单值归一为单元素，和数组冲突则拒绝。`operation_scopes` 是现在的 source of truth。
4. `matchNeed`（`matcher.mjs:78-126`）：仅当 `clarity==='clear'` 且 `specsForConstraint(hard_constraints)` 命中 no_reencode 时，调用 `evaluateOperationIntentGate(q, value.requirement.operation_scopes)`。**gate 读原始 q，不读 model task/desired_outcome/scenario**；没有 no_reencode hard 的普通请求不调用gate（独立 probe 仍是 clear/1候选）。
5. `evaluateOperationIntentGate`（`operation-intent.mjs:232`）→ `deriveOperationIntent(q)`（regex cue、uncovered regex、ambiguous regex、clause 否定）→ `compareOperationScopes(required, declared)` 精确集合相等。
6. gate失败：`clarity='needs_clarification'`，`candidates` 后续统一为 `[]`（`matcher.mjs:114`），且该分支不调用 `groundModelOutput`（`matcher.mjs:99-110`）。生产代码只有这一处 gate 调用。
7. gate通过：`groundModelOutput`（`matcher.mjs:24-69`）查 tool存在/归属/verified → `checkHardConstraints(constraints, evidenceRows,{operation_scopes})` → 对每个 required scope 要一个同tool、verified且 `appliesTo` 包含该 scope 的 anchor（`constraint-check.mjs:75-90`）→ `filterEvidenceForOperationScopes` 过滤不适用 anchor → 以过滤后的 `finalEvidenceRows` 生成 reason 和 evidence。
8. `eval/run.mjs:54` 把 `r.requirement.operation_scopes` 传给 checker；`constraint-definitions.mjs:47-49` 的 appliesTo anchor 不变。

## 2. 根因定位：不是再缺几个词，而是表达能力和作用域设计

### 2.1 逐项失败与代码位置

| 现象（当前实际） | 直接产生处 | 根因类别 |
|---|---|---|
| `裁切并把声音调大`、`裁切并改变播放速度` → known cut_trim；`裁切并处理音频，最后合并` → known cut+merge | `UNCOVERED_ACTION_RE` / `UNCOVERED_VERB_OBJECT_RE`，`operation-intent.mjs:41-44,126-128` | **规则覆盖不足**：动作regex是有限词表/方向；无法完备枚举动词、同义词、语序、口语。R1已补“添加/调整…音量”等，马上出现“声音调大/改变/处理”的漏项。 |
| `不要只裁切，还要合并` → known merge（正确应为 cut+merge） | `NEGATION_BEFORE_RE` 51-52 + `hasNegationBefore` 108-110；派生循环138-168 | **否定作用域设计错误**：只看 substring“不要”是否出现在 cue 前，不区分否定对象是“只”还是动作。 |
| `不要降低画质地裁切`、`没有字幕的视频裁切掉开头` → no_positive_operation | 同上，clause 整个前缀做否定扫描；没有句法附着 | **否定作用域设计错误**：质量约束/属性否定被错套给裁切。R1新引入。 |
| `可以裁切，也可以合并` → known cut+merge → clear接受 | `AMBIGUOUS_EXPRESSION_RE` 45-46 只有 `都可以` 等，没有“可以…也可以…”结构 | **缺少关系表达**：OR 无位置/角色，只能落到“全部正向”。 |
| `裁切一个已经添加了字幕的视频` → ambiguous/uncovered | `UNCOVERED_VERB_OBJECT_RE` 43-44 | **缺少时间/状态语义**：过去式属性描述被当作待执行动作。 |
| `不是不需要裁切，而是需要裁切和合并` → conflicting_polarity | `deriveOperationIntent` 166 | **缺少否定/转折组合语义**：同一 scope 同时进 positive 与 negative，直接 conflict。 |
| `不要旋转画面，只裁切` → ambiguous/uncovered | 该否定检查无 polarity 归属，且 `hasUncoveredOperation(text)` 在165先于 polarity/ambiguity 返回 | **规则优先级冲突**：即使旋转被否定，全局 uncovered 先触发；否定支持的“只裁切”无法解析。 |
| 任意普通源文本组合 | `operation_scopes`最终只是一个 string[] | **整体表达不适配**：单集合不能表达 required / excluded / alternative / unsupported / context / uncertain，也不能记录“哪些原文已覆盖/哪些操作被明确排除”。 |

### 2.2 哪一种可以局部修，哪一种必须改表示

**可以局部修（但不够）**：给具体 regex 补“改变/处理/声音调大/也可以/不要只”等词型，可以逐条让本轮样例通过；但这类修补已连续两轮证明会以新的近义/语序/否定结构再次破洞。局部修复只能作为**确定的高精度 alarm/测试回归**，不能再当完整语义权威。规则之间还存在真实的优先级冲突（如 `uncovered` 先于 polarity），也不应靠加更多分支叠补。

**必须改变数据表示的事**：
- 一个最终 `operation_scopes: string[]` 无法同时表达“必需/排除/备选/不支持/属性/不确定”。这些不是同一扁平集合，必须成为按 mention 的**角色**和**原文 quote**。
- 否定作用域不能由“cue 前是否出现否定词”推断，至少要和具体 mention 的 quote 绑定（mention-level role=`excluded`），而不是全局扫描。
- 备选/条件不能被压平：有 alternative/conditional 就不能被判 resolved。
- 历史/属性状态需要 mention 的 `context` 角色；不能因为动词过去式就当作要求。
- “所有原文都被分类”必须是可验证的覆盖条件；只返回已知 scope 的集合无法发现被模型或规则漏掉的片段。

## 3. 三种方案的对比与选择

| 方案 | 可行性判断 | 成本/可控性/可重复性 | 主要错误风险 |
|---|---|---|---|
| 1. 继续受控语法/规则（当前路线） | **不作为主方案**。对于自由中文，有限规则无法既覆盖所有同义/语序/否定归属又保持完整；可作为高置信快速路径或证据 alarm。要真正 fail-closed，必须拒绝微小未解析片段，这会让自然请求大量澄清。 | 最低，现有测试可留；确定性高；但维护性是“补一句坏一句”。 | 漏词→假放行；过度/误否定→假追问；规则先后冲突；两轮P1已证明。 |
| 2. 结构化操作意图 IR（只加字段/规则不变） | **必要的数据模型，但本身不充分**。如果仍由 regex 填充 IR，只是给失败换字段名；如果由 LLM 自由填充而无 quote/coverage 校验，仍可静默漏掉“改变播放速度”。 | 中等 schema/validator/test 改动；语义能力无自动提升。 | 字段多但互不一致；模型自述地位不明；无法证明完整性。 |
| **3. 受控语义解析 + 确定性验证（推荐）** | 现有单次模型调用返回 **quote-grounded operation_intent**；服务端只依赖可验证的 quote/role/覆盖和固定判定规则；原有 scope anchor/checker/D过滤原封保留。 | **推荐**：无需新增模型调用/服务/依赖/DB迁移；可重复的证据检查，语义多样由模型承担；引入内容可审计。 | 仍依赖模型标注语义（无法证明普遍正确）；coverage/role 规范要测试；schema/prompt改动面需回归。 |

**选择方案三。** 理由：当前问题不是“单句词表漏洞”，而是自由语言语义分类（否定对象、关系、时间、未支持内容）和结构化覆盖没有被显式表达，也没有服务端可验证的闭包。方案二是必要的承载，但没有语义解析来源就不解决原问题；方案一只可作为高精度保守逻辑，不能继续承担主判定。方案三使用**已有的这一次模型调用**（不增加第二模型、不引入新 NLP 服务、不改 provider），把“模型识别语言”和“确定性代码决定能否推荐”分开。

## 4. 推荐的最小设计：OperationIntent IR v1

### 4.1 字段（最小必需，非机械照搬建议列表）

放在 `requirement.operation_intent`，只在含 no_reencode hard 的模型输出中必需（其它普通请求不改）。不要做五个并列数组，因为它们的组合会互相矛盾；**一个 mentions 列表是单一事实源**。

| 字段 | 类型 | 必需 | 语义/约束 |
|---|---|---|---|
| `version` | literal `1` | 是 | 兼容/演化标识 |
| `resolution_status` | `resolved` / `needs_clarification` / `unsupported` | 是 | 模型提供，但仅作自报；**服务端必须从 mentions 重新计算**，不可直接信任 |
| `mentions` | 1..N 个对象 | 是 | 原文中的语义单元；每个必须有 `quote`,`role`,`scope`（见下） |
| `relation` | `single` / `all_of` / `sequence` / `alternative` / `conditional` / `unresolved` | 是 | 仅用于已确定的关系；`alternative/conditional/unresolved` 不能 resolved。默认 all_of 表示 >=2个 required 全部需要。 |
| `clarifying_question` | string | 非 resolved 时 | 可直接复用现有 `requirement.clarifying_question`；schema 可只在这里定义 |

**mentions 每项：**

- `quote`（string）：**原始 q 的精确子串**，保留完整操作/否定短语（如“把声音调大”“不要只裁切”“已经添加了字幕”）。以 `q.indexOf(quote)` 定位；原文中找不到的 quote 立即失效；不允许用摘要转写。
- `role`：六值之一，不足以再拆单独字段：
  - `required` — 用户明确要求执行；
  - `excluded` — 用户明确排除（不等于“不确定”）；
  - `alternative` — 备选/任选之一；
  - `unsupported` — 明确说的操作当前系统无 scope/anchor，不能支持；
  - `context` — 素材属性、历史状态、质量/风格描述等 non-action；
  - `uncertain` — 可能、如果、无明确选择、无法确定。
- `scope`：`required/excluded/alternative` 时必须是 `cut_trim | remux | merge` 中一个；对 `unsupported/context/uncertain` 必须是 null 或省略。`other`/`unknown` 永远不能作为 proof 被接受。 
- （不新增独立 `temporal_state` 和 `negation_scope`：前者由 role `context` + quote，后者由 quote 绑定的 role=`excluded` 表达；不新增独立 `required_operations/excluded_operations/...` 数组：它们只是 `mentions.filter(role=...)` 的投影。）
- （`operation_relations` v1 不做任意关系图。最小只需要识别 all_of/sequence 与 optional/or/conditional；后两者不能 resolved。`sequence` 可记录先后但不被现有证据模型证明，不建议用它改变 scope 集合。）

**示例：**
```
{"version":1,"resolution_status":"needs_clarification","relation":"all_of",
 "mentions":[
  {"quote":"裁切","role":"required","scope":"cut_trim"},
  {"quote":"把声音调大","role":"unsupported","scope":null}
 ]}
```
工具可依 `unsupported` 直接不推荐并说明缺支持；不能把 unsupported 丢掉后只按 cut 推荐。

### 4.2 服务端确定性判定（可执行 fail-closed）

1. 若没有 no_reencode hard 或 clarity不是clear：按现有路径；本 gate 不改变普通推荐逻辑。
2. 缺/畸形 `operation_intent`、quote 不在 q、role/scope 非法、mentions 为空或重复冲突：**不进入候选**（shape错误或 clarification）；不得 fallback 到孤立的 `operation_scopes` 自报。
3. **覆盖闭包**：按原文偏移取所有 mentions.quote 的并集；去空白/标点后必须覆盖 q（去掉已知 hard-constraint 字面后）的剩余内容。**任何未归类的非空片段 → needs_clarification**（不能静静忽略，先于任何“known scope”判断）。这是防止“模型漏说了一个操作”的机制。
4. 由 mentions 重新计算：
   - `required` 取 role=required 的 scope 集合；`excluded` 取 role=excluded；若交集非空或在同一 scope 同时 required/uncertain → `needs_clarification`。
   - 出现 `alternative` → 不得当 required；`needs_clarification`（可把备选列给用户选）。
   - `conditional`/`uncertain` → `needs_clarification`。
   - 明确 `unsupported` 的 required 操作 → `resolution_status='unsupported'`，无候选并可说明“目前只支持…”；不得将其从集合静默删掉。 
   - 无 required → `needs_clarification`。
5. 只有当上述全部满足：`required` 非空，无备选/未支持/不确定/矛盾，coverage完整 → `resolved`。服务端算出的 status 覆盖模型字段；模型自报 resolved 但任一失败仍不通过。
6. **服务端生成的 canonical `operation_scopes`** = required scope 的有序去重集合。它仍用作现有 output接口/checker参数。模型另写的 `operation_scopes` 只能是这个集合的投影（不一致就拒绝/澄清）；旧`operation_scope` 单值兼容仍先归一再做同样相等检查，不能绕过。
7. 仅在此后调用 `groundModelOutput`：原 `checkHardConstraints` 逐scope anchor 保持；缺任一个 anchor→reject，不能以另一个scope的已匹配证据放行；D过滤（最终anchor/evidence/reason）保持。
8. 任何 gate失败：`needs_clarification`/`unsupported`、`candidates=[]`；无另一条候选路径。`UNKNOWN` 不是通配，不得用 unknown/other 过 gate。

### 4.3 哪些可以继续/直接拒绝/必须澄清

- **可确定继续推荐** 只有同时满足：覆盖完整、无任何 alternative/conditional/uncertain、无 unsupported required、无 polarity 冲突、required非空、exact canonical set 与前面对应、所有 required scope 各自有 verified same-tool anchor。其他均不进入正常推荐。
- **必须 needs_clarification**：备选、条件、可能/不确定、多重否定或转折无法判定、required/excluded 冲突、无明确操作、文本有未覆盖片段、scope set 不完整/多 scope（相对推导集合）、模型在 question 未定等。
- **必须直接拒绝推荐**：明确要求当前 unsupported 操作（不能只推荐已知子集）；畸形/不可信 IR；缺证据/错误 tool/未verified anchor；任何试图忽略失败 scope 的 partial evidence；无候选时不能伪造正常结果。 
- **未支持操作不得静默忽略**：必须在 mentions 中有 quote+role=unsupported，服务端据此 block；如果模型漏记，coverage 闭包应使未分类文本曝光。没有已接受 IR 的全覆盖，不能 clear。
- **必需 + 备选**：required 与 alternative 分离；有 alternative 就 clarify，绝不把所有备选加入 required。问的是“选哪个/是否全要”而不是硬选。
- **模型 task/summary 不能覆盖原意**：gate 只读 q；IR 的 quote 必须回指 q（不接受摘要改述），task/desired_outcome/scenario 不进入 intent/evaluator；`summary` 当前不是模型输出 schema 字段，未知字段本就会被 strict schema 拒绝。 
- **解析不完整时 checker 不 partial 放行**：旧 checker 是只需每个 scope各自anchor（不对 unknown通配）；新gate在任何 unresolved时根本不调用groundModelOutput；以后也不能“有一个 anchor 就通过”。

## 5. 系统性对抗测试矩阵

**不要只添加已知失败句**。按语义轴建表，每条含≥2种同义/改写形式；回归句只是锚点。建议 18 类（下表为可执行样例和预期；测试必须固定期望，不许拿模型输出作 oracle）。

| # | 类别 | 正例→预期 | 反例/边界→预期 |
|---|---|---|---|
| 1 | 明确单操作 | 裁切视频，不重新编码。→resolved cut | 这个视频不重新编码。→needs(无操作) |
| 2 | 明确复合 | 需要裁切并合并，不重新编码。→resolved[cut,merge] | 裁切并…（残缺）→needs |
| 3 | 否定操作 | 不要裁切，只需要合并。→merge，excluded cut | 不要裁切，不重新编码。→needs(required空) |
| 4 | “不要只”部分否定 | 不要只裁切，还要合并。→both | 不要只裁切。→needs |
| 5 | 双重否定 | 不是不需要裁切，而是需要裁切和合并。→both | 不是要裁切。→needs/澄清 |
| 6 | 备选 OR | 可以裁切，也可以合并。→needs/alternative(cut,merge) | 需要裁切并合并。→resolved both（不误当歧义） |
| 7 | 条件 | 如果可以就裁切。→needs/conditional | 必须裁切。→resolved cut |
| 8 | 操作先后顺序 | 先裁切再合并。→resolved both, relation=sequence | 先裁切再改变播放速度。→needs/unsupported |
| 9 | 未支持操作 | 裁切并改变播放速度。→needs/unsupported quote | 裁切视频。→resolved cut |
| 10 | 已有素材属性 | 裁切一个带背景音乐的视频。→cut only; context | 裁切并添加背景音乐。→needs/unsupported |
| 11 | 历史状态 | 裁切已经添加了字幕的视频。→cut only; context | 添加字幕并裁切。→needs/unsupported |
| 12 | 操作与属性混合 | 裁掉带水印的开头。→cut; context watermark | 裁切并加水印。→needs/unsupported |
| 13 | 多操作部分不确定 | 裁切并也许再合并。→needs/uncertain | 裁切并合并。→both |
| 14 | 标点/省略/口语 | 头尾剪掉，再合并吧，别重新编码。→both | 裁切、合并。→needs(关系不明) |
| 15 | 模型与原始query不一致 | 原始query要求 cut，模型声明 cut+remux→无候选 | 原始query要求 cut，模型声明 cut+相应anchor→可推荐 |
| 16 | 逐scope Evidence | 每 required各自 verified anchor→候选 | 缺一 anchor→reject，不得用另一个替代 |
| 17 | 无no_reencode | 任意普通需求→原路径不变 | 不应触发 gate |
| 18 | 模型字面改写 | task/summary/desired_outcome 改任意值→gate仍只用q | 原始query ambiguous→仍clarify |

**组合冲突（必须）：** 对 `不要只 × {裁切,合并} × {并且,或,然后} × {必须,可以,可能}`、`已经添加了 × {字幕,水印,背景音乐} × {裁切前,裁切后}`、`{声音调大,播放速度改变,音频处理} × {并,后,再} × {裁切,合并}` 做交叉生成，不只逐句测试。**不变量**：
- 任一 alternative/conditional/uncertain/unsupported → 结果不得是 resolved；
- excluded 永不进入 required；不要只/不仅不等于“不要”；
- 给 resolved query 增加一个 unsupported 明确操作，结果必须非 resolved；
- 同一语义的语序/同义/标点改写必须同一结果；
- 覆盖 quote 并集不完整→needs；
- task/summary 改写不影响；每 required scope缺verified anchor必须reject；
- required 范围必须由服务端派生并向调用方呈现；模型不能提供候选路径绕过。

**分层：** 单元（IR evaluator）→ `matchNeed` 用 fakeProvider→真正 HTTP fixture→全量回归→另外授权的真实模型评测（本轮不调用）。测试要有**人类固定 expected**，不得把模型自身当 oracle。

## 6. 兼容性与影响范围

- **`operation_scopes` 对外接口保留**：仍然是 canonical array 字段/checker参数，但内容由 server 从验证后的IR派生，模型不再能自己定义权威集合。不改 caller、不改返回结构。
- **旧 `operation_scope` 单值**：继续兼容归一到单元素，再做同一 derived-set 精确检查；不能成为绕过路径。以后可另行 deprecate；本轮只设计。
- **必须改**：`operation-intent.mjs`（IR evaluator/去regex权威）、`match-output-schema.mjs`（新字段）、`output-validator.mjs`（shape/quote/role/consistency）、`prompt.mjs`（IR指令）、`matcher.mjs`（用server派生 scopes gate）；测试重写/扩充。
- **不用改**：JSON中 OPERATION_SCOPES enum、constraint-definitions的 anchor; `constraint-check.mjs` 逐scope；D filter；`eval/run.mjs` 的 `result.operation_scopes`传参；其他16 canonical；Excalidraw/VSCode；现有Evidence/DB。无 DB migration、无 Evidence data migration。
- **普通 recommending flow**：no no_reencode hard 时操作意图 gate 不触发，保持不变；本轮不会重构整体推荐或其它硬约束。 
- **回归风险**：Prompt/schema改动打乱模型输出→ModelOutputError/误clarify；quote/coverage 规范化若严格会过度追问；旧regex单测依赖 `deriveOperationIntent` 要迁移；需要 phased/shadow。**不得删除旧168回归或降低断言**。

## 7. 实施步骤、依赖、成本、回滚

**阶段0（必需前置）**：冻结本报告的IR role表、判定表、矩阵预期；定义 quote 规范化（原文 exact; 去空白/标点）和 coverage 算法。无生产行为改变。
**阶段1**：实现 pure `validateOperationIntent(q, intent)` / server resolution：schema/枚举/quote/coverage/conflict/status 规则；用 fake fixtures 单测。依赖0；未切gate。
**阶段2**：扩展 prompt 与 strict JSON schema/validator，让模型在同一次现有调用返回 `operation_intent`。先shadow：只记录/对比，不让它改变候选。依赖1。
**阶段3**：matcher接入 deterministic evaluator，从 IR派生 canonical operation_scopes；保留operation_scopes字段；删除/停用 regex 作为语义权威；旧scalar同gate；所有矩阵+168回归通过后上线。依赖2。
**阶段4（另授权）**：真实模型质量回归：检查对否定/备选/unsupported/quoting的服从率；本轮未调用，不得声称验证。依赖3和另行授权。
**成本/风险**：5个生产js + prompt + 测试修改；一次现有模型调用，无新provider/依赖；模型输出token略增；无数据库/证据迁移。主要风险是模型标注错误（设计仍以 coverage+quote缓解但不能证明），以及 prompt/schema切换错误。 
**回滚**：纯代码回滚（回到该提交前的gate/解析路径）；无数据迁移/回滚；若通过feature switch，先关闭IR新路径回旧regex，但旧regex只是临时；保留旧快照和测试；不修改Evidence。建议先shadow再切，避免一上线就拒大量请求。
**实施顺序不可反**：必须先有纯evaluator/shape+validator，再有prompt/模型输出，再切matcher；不能先prompt后没有validator，否则再次出现“模型自报即通过”。

## 8. 可保留的现有部分 / 暂不处理

**可保留**：`OPERATION_SCOPES` 枚举和 labels、`appliesTo` anchor mapping、`checkHardConstraints` ∀scope要求、D的最终 evidence filter、`matchNeed`中gate在groundModelOutput前的位置、clarity非clear时candidateList=[]、operation_scopes公共输出、legacy单值归一、eval context传递、A16/Excalidraw/I03旧回归与168套件。**不能保留为权威的**是当前 `deriveOperationIntent` 的整套 regex 语义判定（可保留测试当作负面回归，不是决策来源）。

**本轮/本设计暂不处理**：
- IR-03（非anchor通用Evidence的最终保留策略）；
- IR-05（模型完全漏hard no_reencode时gate完全不运行）；
- IR-06（裸“或”误触动如“不可或缺”）；
- IR-07（gate失败后requirement.operation_scopes仍残留模型值）；
- 统一更广的Evidence/DB schema、扩operation_scope枚举、顺序执行的真实证明、其他16 canonical或整个推荐系统重构；
- 新模型/新NLP服务/新依赖。
这些已经在上一轮标注，不能在无授权情况下借本次设计扩大。

## 9. 明确回答六个问题

1. **是否继续修补现有解析器？** **否**。继续补词或加特例不能提供完整语义；本案已有会漏未支持操作、否定作用域误置和 OR→AND 的直接证据。旧regex只能作为短期高精度alarm/回归，不应是权威。
2. **是否引入结构化操作意图IR？** **是**。但不是单独加字段就完事；须结合方案三的 quote-grounded 解析 + 服务端确定性验证。
3. **最小必要字段？** version、resolution_status、mentions（每项 quote/role/scope）、relation。role固定：required/excluded/alternative/unsupported/context/uncertain。**不**引入并列五数组、独立 temporal_state/negation_scope 或全关系图。
4. **如何保证未支持/备选/否定/历史不被误解释？** 每个语义 mention 必须有 quote + role；服务端验证 quote 与全量覆盖；`unsupported` 必须block；`alternative` 不得进required；`excluded` 不进required；`context`（历史/属性）不当作操作；不确定/冲突=>clarification。模型自报 status 被 server 从 mentions 重算，不能用 unknown/other通配；没有覆盖完整就 fail closed。
5. **谁负责逻辑？** 模型：从原文提出 question、quote + role/scope、关系提示和澄清问题，固定同一调用；确定性代码：quote provenance、coverage、shape/enum、polarity/conflict、status重算、required scope投影、exact gate、candidate suppression、per-scope anchor/checker。**推荐与否的决定权永远不在模型**。
6. **最小实施方案？** 阶段0仅冻结规范/矩阵 → 1 加pure evaluator和schema → 2 prompt/validator shadow → 3 用IR派生scope切matcher且保留旧checker/D/168回归 → 4 另行授权真实模型回归。无新模型调用/服务/依赖/DB迁移；`operation_scopes`公共接口和旧单值兼容保留。

## 10. 最终技术建议

**停止 R1 式局部修补；进入方案三（本报告第4节）的实施准备。** 本轮只读，无代码修改、无真调用；下一步由项目负责人决定是否授权实施。若实施，先以 IR evaluator+validator+adversarial matrix 为验收门槛，再shadow，再切换；不可再次以“全量旧测试全绿”替代语义验收。
