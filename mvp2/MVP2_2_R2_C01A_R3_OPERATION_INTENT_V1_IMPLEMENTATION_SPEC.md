# MAIsland Studio — MVP-2.2 R2-C-01A-R3 OperationIntent IR V1 Implementation Specification

日期：2026-12-15（Asia/Shanghai）  
**Spec version: V1.0**  
**assessment_status: `READY_FOR_IMPLEMENTATION_PREPARATION`**

这是一个只读调查产物；**不是实施授权**。R2 的“同一模型调用产出 quote-grounded OperationIntent IR + 服务端确定性验证”方向已被接受，本文件将它修成可实施规范。本文没有生产源码/Prompt/Schema/Validator/Matcher/Checker/DB 改动，也没有真实模型调用。

配套机器可读规格：[mvp2_2-r2-c01a-r3-operation-intent-v1-implementation-spec.json](acceptance/mvp2_2-r2-c01a-r3-operation-intent-v1-implementation-spec.json)。

## 0. 基线、输入与只读边界

- 直接检查的必读材料：R2 design report 与 acceptance JSON（`MVP2_2_R2_C01A_R2_OPERATION_INTENT_DESIGN_REASSESSMENT_REPORT.md`、`acceptance/mvp2_2-r2-c01a-r2-operation-intent-design-reassessment.json`）、R1 independent review 与 JSON、R1 fix report 与 JSON（实际路径见 JSON `reviewed_files`）。
- 直接检查源码：`mvp1/src/operation-intent.mjs`、`matcher.mjs`、`constraint-check.mjs`、`constraint-definitions.mjs`、`output-validator.mjs`、`match-output-schema.mjs`、`prompt.mjs`、`eval/run.mjs`；测试 `r2c01a-operation-semantics`、`r2c01a-r1-operation-intent`、`i03-hard-constraints`、`r2c01-operation-scope`、`match-output-schema`。
- 只读重跑：全量 `pnpm test` **168/168 PASS**；R1 专项 **13/13 PASS**。这是当前基线保留证据，**不是** IR V1 已实施或已验收的证据。
- 当前本地：HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`、branch `main`、status entries 166、staged 0。远程历史与本地不同（见 §9），发布必须走新 review branch，不能动 main。
- DB（检查前后）：digest `9b78cf46a552df1fb3d79e81571afc13175fbdbe48912cc59e56681359874b56`；file SHA `b23b8c3c1210c87a17cba53cb5432845b94092207da11df3a40666fbe080beef`；tools21/evidence89/linked84/verified89/candidate_events41/pending24/catalog84；integrity ok、FK0。
- 未调用真实模型 API；未读取/修改 `.env.local`；未修改生产源码、Prompt、Schema、测试、DB、Evidence 或 Provider。仅新增这两份 R3 规格文件。

## 1. 当前代码调用链与本轮要修订的根因

当前链路（读自实际代码，与 R2 一致）：

1. `validateNeed` trim 出 `q`；原始 q 是唯一用户意图权威。
2. 模型 JSON → `parseModelJson` → `validateModelShape`（严格对象；`REQ_KEYS` 目前无 operation_intent）；`output-validator` 验证 `operation_scopes` array、条件必填、legacy scalar 归一/冲突。
3. `matchNeed` 只在 `clarity==='clear'` 且 hard 解析出 no_reencode 时调用 `evaluateOperationIntentGate(q, requirement.operation_scopes)`。没有 no_reencode hard 时不调用，普通推荐路径不应被本次IR改造改变。
4. `evaluateOperationIntentGate` 调 `deriveOperationIntent(q)`（regex cue、未覆盖/歧义 regex、clause 否定），再 `compareOperationScopes` 精确比较；失败设 needs_clarification 且 `candidateList` 为 []，该分支不调用 groundModelOutput。
5. gate通过后 `groundModelOutput` 核 evidence tool、verified、归属，`checkHardConstraints` 要求 each scope 的 `appliesTo` verified anchor（∀ scope），再用 `filterEvidenceForOperationScopes` 过滤不适用 no_reencode anchor，然后才生成最终 evidence/reason。

**根因不是某几条词的覆盖。** R1 独立审查的四类 P1 均来自表达式/作用域模型：未覆盖动作（regex词表）、否定作用域（全 clause scan）、备选关系（无结构）、历史状态（无时间/状态语义），以及把不定长语义压成单个 `operation_scopes`。R2 已据证据拒绝了继续 R1 式补词；R3 延续采用方案三，只是把合同补严谨。

最新 R1 审查问题的逐项根因（对应当前源码行号）：

| 最新问题 | 直接机制 | 根因类别 |
|---|---|---|
| R1-REV-01：`裁切并把声音调大` / `改变播放速度` / `处理音频` 仍 known cut | `operation-intent.mjs:41-44` `UNCOVERED_ACTION_RE` / `UNCOVERED_VERB_OBJECT_RE` 词/语序未覆盖；`126-128` hasUncoveredOperation | 规则覆盖不足：有限词表无法证明覆盖完整 |
| R1-REV-02：`不要只裁切，还要合并` → 只 merge | `NEGATION_BEFORE_RE` 51-52 与 `hasNegationBefore` 108-110 在整个 clause 前缀匹配“不要”，未判断 negate 的是“只”而非动作 | 否定作用域设计错误 |
| R1-REV-03：`可以裁切，也可以合并` → 两项必须 | `AMBIGUOUS_EXPRESSION_RE` 45-46 没有“可以…也可以…”选择框式，退化为全部正向 | 缺少 relation 表达 |
| R1-REV-04：`不要降低画质地裁切` / `没有字幕的视频裁切` → no_positive | `hasNegationBefore` 对整个 clause 前缀做否定扫描，质量/属性限定语被误套到 cue | 否定作用域设计错误（R1新增回归） |
| P2：`已经添加字幕的视频` → uncovered；`不是不需要裁切…` → conflict | 43-44 无时间/状态语义；138-168 只保留正/负集合没有双层否定/对比语义 | 缺 temporal_state/否定组合表达 |
| 旧“或”误触（IR-06） | 46 regex 裸 `或` 覆盖“不可或缺” | 规则优先级/词法覆盖，已知保留问题 |

本轮不改变本调用链的职责划分：**模型只提出语义结构，服务端验证并唯一决定是否可推荐，checker/D仍做既有证据校验。** 真正的实施顺序在 §10，本任务不实施。

## 2. V1 模型输出合同：OperationIntent IR

放在模型输出的 `requirement.operation_intent`（仅在 clarity=clear 且 no_reencode hard 已成立时必需；其他普通请求不触发）。模型输出字段只有：

```json
{
  "version": 1,
  "mentions": [
    {"id":"m1","start":0,"end":2,"quote":"裁切","role":"required","scope":"cut_trim"}
  ],
  "relations": []
}
```

**模型不提交 `resolution_status`、置信度或任何根据它放行的许可。** 这些可由模型输入的自评被服务端忽略/视为不符合 schema；唯一权威状态由服务端计算（§6）。服务端另外产生 `operation_intent_resolution`（status、reason_code、required/excluded scopes、authoritative），并写回 canonical `operation_scopes`。

### 2.1 字段定义

| 字段 | 必需 | 类型/约束 |
|---|---|---|
| `version` | 是 | integer literal `1` |
| `mentions` | 是 | 1..32 个 mention；单一事实源；不可同时另交 required/excluded 等并列数组 |
| `mentions[].id` | 是 | 唯一短字符串（建议 `m1`…）；供 relation 引用；重复/空/非法 → INVALID |
| `mentions[].start` | 是 | 整数，UTF-16 code unit index，含头 |
| `mentions[].end` | 是 | 整数，UTF-16 code unit index，不包含 |
| `mentions[].quote` | 是 | string，必须 **精确等于** `q.slice(start,end)`，不 trim/lowercase/NFKC |
| `mentions[].role` | 是 | `required|excluded|alternative|unsupported|context|uncertain`（见 §3） |
| `mentions[].scope` | 是（可为 null） | `cut_trim|remux|merge|null`；按 §3 role×scope 真值表；`other`/`unknown` 不是 IR scope，必须用 unsupported/context/uncertain 表达 |
| `relations` | 是 | 0..16 个局部 relation group；可为空（此时所有 root required 默认 AND）。结构见 §4 |
| `relations[].id` | 是 | 唯一，组内/全组唯一 |
| `relations[].kind` | 是 | `all_of|sequence|alternative|conditional|unresolved` |
| `relations[].members` | 是 | mention id 数组；引用必须存在；规则见 §4 |

`resolution_status` 属于服务端结果而非模型字段：`resolved|needs_clarification|unsupported`（另设结构性 reject：`INVALID`，不是正常 resolution_status）。模型提交 `resolution_status` 或自评不应被用作通过条件；建议 strict shape 直接拒绝未知字段。

## 3. R3-02：Role × scope 真值表

所有 mention 必须 pairwise disjoint（§5）；完整覆盖后可按下表和 §6 优先级计算。`null scope` 只对允许的role成立。

| role | 允许 scope | 是否加入 required | 对 resolution_status 的作用 | 说明 |
|---|---|---|---|---|
| required | cut_trim/remux/merge 之一 | 是 | 若与其他阻塞条件都不存在 → resolved 候选；与 excluded 同 scope → needs_clarification | `scope=null` 或 other/unknown = INVALID，必须用 unsupported；缺 anchor 时后续候选人被 reject |
| excluded | supported enum 或 null | 否 | 不单独阻止；not in required；与 required 同 scope → needs_clarification | `scope=null` 表示被排除的是不支持/无法映射到枚举的动作；此时概念上也是“unsupported且excluded”，但 role 仍 only `excluded`，不是 `unsupported` role |
| alternative | supported enum 或 null | 否 | **总是 needs_clarification**；绝不转 all_of/required | null 可表示“一个不受支持的备选项”；still needs |
| unsupported | 必须 null | 否 | **总是 unsupported 状态，无候选**；即使还有 supported required 也如此 | 只用于**明确要求执行**的、当前无法支持的操作；只是提及/描述→context，明确排除→excluded/null |
| context | 必须 null | 否 | 不单独阻止；例如素材属性、历史状态、质量/风格限制、hard 约束文本、连接词 | quote 可以含看起来像动作的词（“已经添加了字幕”“不重新编码”）——这在语义上是背景；**服务端只作结构校验，文字是否被错标是模型语义风险（R3-04）** |
| uncertain | supported enum 或 null | 否 | **总是 needs_clarification**；绝不加入 required | 条件、可能、不确定、无法归类的语气；不得用 quiet 缺口省略 |
| （invalid combination） | 其他/unknown/不符 | — | INVALID/拒绝，无候选 | required 无 scope、context/unsupported 带 scope、关系成员 role 不兼容等 |

补充规则：
- `excluded` 的 null 是允许并要求的行为，不得误当 INVALID；它允许“明确排除一个不受支持的动作”不阻塞其它 required。
- `unsupported` 与 `excluded` 不是同一 mention 的两个 role。逻辑上同时成立的(excluded+unsupported)统一写 `role:excluded, scope:null`；`role:unsupported` 专指用户要求执行、当前不能支持。若同一动作既有明确排除又有明确要求，则按 §6 的冲突/阻塞优先处理（通常 required/unsupported 其一，无候选）。
- 同一个 supported scope 同时出现 required 与 excluded **必须** needs_clarification，不猜。任何 alternative/uncertain 都不可作为 required；不得把“备选”当“全部必需”。

## 4. R3-03：关系语义（不再用单一全局 relation）

R2 的单个顶层 `relation`（single/all_of/sequence/alternative/conditional/unresolved）**被修订为局部 group**；否则同一句里并列+备选、根级+嵌套无法表达，强行一个值会丢失语义。

- 没在 relation group 里的 root `required` mention 按**隐式 AND（all_of）**处理；缺省不代表歧义。
- `relations` 是可选的局部 group；每个 mention **最多属于一个 group**；group members 只能是 mention id，**不允许嵌套 group**；重复 group 引用/未知 id → INVALID。
- `all_of`: members 必须全为 role=required；显式写和隐式 AND 相同。
- `sequence`: members 必须全为 role=required；members 顺序记录用户说的先后。**scope gate 仍只要求各 scope 的 anchor；不证明工具能按顺序执行、不用于 checker 的容量证明**；不得把 sequence 作为“已证明顺序”展示。
- `alternative`: members role=alternative（>=2 个不同选项/可含 null 选项），**总是 needs_clarification**；绝不把其 scope 加入 required，绝不转 all_of。
- `conditional`: 至少一个 uncertain member，**总是 needs_clarification**；V1 不做条件自动解析。
- `unresolved`: 表达不了的关系/嵌套/不确定结构，**总是 needs_clarification**；不得压平成 all_of 或删掉。
- 同句可同时有多个互不相交的 group。例：`先裁切，然后在合并和换封装中选一个` 可以保留 required cut 与 alternative(merge,remux)，但外层先后+备选不可用 V1 的扁平组完整表达 → 必有 unresolved/uncertain → needs_clarification。
- 若模型发现关系不能准确表达，**必须**用 `unresolved`（或 role=uncertain），而不是改写成 all_of 或省略；因此状态确定地非 resolved。这就是 V1 的 fail-closed relation 边界。

## 5. R3-01：Quote、Offset 与 coverage 的精确算法

### 5.1 Offsets

- **单位：UTF-16 code unit**（JavaScript `String.length`/`slice` 使用的索引）。`start` 含、`end` 不含，整数，`0 <= start < end <= q.length`。
- q 的定义是 `validateNeed(input)` **trim 之后的原始字符串**；后续任何 normalization 不得改写用于偏移的 q。
- 端点必须是 **扩展 grapheme cluster 边界**：对 q 用 `Intl.Segmenter(undefined,{granularity:'grapheme'})` 预先计算边界集合。禁止切在 surrogate pair 中间、组合字符 base+combining mark 中间、ZWJ emoji cluster 中间。
- 每一 mention 必须满足 `q.slice(start,end) === quote`（精确比较；不 trim quote、不 lowercase、不 NFKC、不折叠空白）。
- **禁止使用 `q.indexOf(quote)` 定位。** 同一文本可能在多个位置；offsets 决定身份。不同 offsets 的相同 quote 允许（如 `裁切裁切` → (0,2),(2,4)）；同 offset 的重复 mention（同/异 role）一律 INVALID_MENTION_OVERLAP。
- 区间必须 pairwise disjoint（允许相邻）；部分重叠、包含、相等都 invalid（`MENTION_OVERLAP`）。不允许用重叠 quote 同时当 context/required；用拆分原子 span 和 relations 表示，不能猜。

### 5.2 Coverage（覆盖检查）——确定性可复算

1. 对每个 mention 验证 offset 边界/quote equality，然后按 `start` 排序并拒绝任何区间重叠。
2. 在 `q` 的 UTF-16 位置数组上，把每个 mention 的 `[start,end)` 全部标记 covered。
3. 按 code point 遍历未 covered 的每个 gap（用 code point iteration，避免 surrogate 单独判断）；**只有** Unicode White_Space 或 General_Category `P*` 的标点可以当成可忽略分隔符。
4. **以下永远不可忽略**：letters、digits、combining marks、Unicode 符号类 `S*`（包括 emoji）、连接词（或/和/并/再/也等）、组合的文字标点串、任何 hard constraint 词（如“不重新编码”）。只要非标点/空白 code point 未被某个 mention 覆盖 → `COVERAGE_GAP` → needs_clarification，无候选。
5. **不在 coverage/offset 之前做正则删除、NFKC、lowercase、去空白 normalization。** 旧的 `removeNoReencodePhrases` 不得用于算出授权 coverage；规范化副本只能用于非权威诊断。hard constraint 文本也必须被 mention 覆盖，通常 `role=context, scope=null`。
6. 合并 coverage 可以存一组区间/bitmap供 QA；不要求新增模型字段。

**覆盖不是语义正确证明。** 它只证明“每个非分隔器字符被归到某个 mention 区间或允许的隔离字符”；不证明该 mention 的 role/scope/relation 正确，也不证明所有实际意图都被识别。错误 role、错误 scope、宽 quote 覆盖错误文本都可通过 coverage。此点贯穿 R3-04。

**边界示例（固定、可复现）：**

- `q = "裁切并把声音调大，不重新编码。"`：正确 offsets（UTF-16）为 `裁切`(0,2)、`并`(2,3)、`把声音调大`(3,8)、`，`8（sep）、`不重新编码`(9,14)、`。`14（sep）。一个合法 IR 应覆盖前面的非标点 content；`不重新编码` 作为 context。`"把声音调大"` role=unsupported → unsupported。如果只识别 `裁切`，3..8 是未覆盖 letters → COVERAGE_GAP；若把整句 quote 成 required cut（覆盖了文本但语义错）→ 结构可过，需语义评审（不可掩盖）。
- `q = "裁切🎬并合并"`：`🎬` 占 **2 个 UTF-16 单元**（不是1个 code point 单位），必须整个 cluster 覆盖；若 emoji 未覆盖，它是 S* 符号，不是可忽略标点 → COVERAGE_GAP。`并` 是连接词，不是 `P*` 标点，必须被 mention/相关 context 覆盖。
- `q = "e\u0301X"`：grapheme boundaries 是 0,2,3；end=1 切开 e 与其 combining mark → INVALID_OFFSET_BOUNDARY；整段 `e\u0301` (0,2) 允许。
- `q = "裁切裁切，不重新编码。"`：两个 `裁切` 用 (0,2)、(2,4) 表示；不得用 indexOf 只取第一次。
- `q = "裁切，合并，不重新编码。"`：逗号可作 gap，但若“合并”没有被 role mention 覆盖，其 letters 不可忽略 → COVERAGE_GAP。
- `q = "不要降低画质地裁切，不重新编码。"`：`不要降低画质`、“的”等必须由覆盖的 context/required quote 解释；不能自动说这是否定裁切（这是 role/语义问题，不是 coverage）。服务端只看 quotes/roles 合法性；语义错属 R3-04。

## 6. R3-05：唯一状态计算（服务端）

**真实模型没有 `resolution_status` 可信字段**；`INVALID` 是结构拒绝（不属于对外照常返回的三态）。按 first-match 优先级计算，不靠模型自报、不靠证据是否看起来够好。

| 优先级 | 条件 | 结果 | 候选 |
|---|---|---|---|
| 0 | 无 no_reencode hard，或 clarity 非 clear | 不适用/既有行为（非clear本就不显示候选） | 原有路径 |
| 1 | operation_intent 缺字段/版本错/类型错/缺 id/非法 role×scope/非法关系引用 | **INVALID**（结构拒绝；走现有错误路径） | 0 |
| 2 | offset/边界非法；grapheme切半；`q.slice!=quote`；mention重复/重叠 | **INVALID** | 0 |
| 3 | coverage gap（有非分隔器字符未覆盖） | **needs_clarification**（COVERAGE_GAP） | 0 |
| 4 | 任一 `role=unsupported`（明确要求的不支持操作） | **unsupported** | 0 |
| 5 | 任一 alternative / uncertain / conditional / unresolved relation | **needs_clarification** | 0 |
| 6 | required与excluded同scope交集非空 | **needs_clarification**（POLARITY_CONFLICT） | 0 |
| 7 | required 集合为空（after role=required only） | **needs_clarification**（NO_REQUIRED_OPERATION） | 0 |
| 8 | 模型 legacy `operation_scope`/`operation_scopes` 出现且不等于服务端派生集合 | **needs_clarification**（SCOPE_PROJECTION_MISMATCH）；不可信旧值 | 0 |
| 9 | 以上全过，required非空 | **resolved**：server写 canonical `operation_scopes = ORDER(unique required)`；调用 checker | 只有每个 required scope 各自的 verified anchor 都通过才候选 |
| 10 | resolved后：某 required scope无verified anchor/证据未verified/工具归属错/缺证 | 对应 candidate 被 reject；不得用部分 Evidence 放行 | 失败候选不出现；全部失败则无候选 |
| 11 | 任何 gate 失败（非resolved） | `candidateList=[]`；`requirement.operation_scopes=[]`；移除 `operation_scope`；`operation_scopes_authoritative=false`；不调用 groundModelOutput | 0 |

**派生 operation_scopes：** 仅来自 role=required 的 supported scope，按 `OPERATION_SCOPES` 枚举顺序去重；不包含 excluded/alternative/uncertain/context/unsupported。**服务端设置** canonical；模型若提交旧单值/数组只是断言，必须与之相等，否则 priority 8/no candidate；没有旧字段也可以由IR派生。模型无法通过旧字段绕开IR（不提供IR就结构拒绝）。
**失败后清理：** 非resolved或未通过gate的响应不得遗留模型的 `operation_scopes` 像权威数组。写 `operation_intent_resolution.status/reason_code`、清空 scopes、`operation_scopes_authoritative=false`；下游只有 status=resolved且authoritative=true才能把scopes当权威（IR-07的规格要求，尚未在现有代码实施）。
**没有第二条候选路径：** 生产代码只有 `matcher.mjs:98` 的 gate 调用；只有成功到 priority 9 才调用 groundModelOutput。未 resolved 时 candidateList 强制 []。任何一条 required scope证据缺失都 reject该候选，不能因为另一条scope有anchor就部分接受。无no_reencode时旧路径保持。

## 7. R3-04：模型语义错误残余——确定性的边界

| 层级 | 确定性可验证？ | 能证明 | 不能证明 |
|---|---:|---|---|
| quote 正确（q.slice == quote） | 是 | 指向的精确字符 | 含义 |
| coverage 完整 | 是 | 每个非分隔器字符被某mention/允许gap覆盖 | 所有真实操作被识别、role/scope正确 |
| role/scope 合法 | 是 | 枚举/类型/组合/覆盖规则 | 语义标签正确 |
| 语义理解正确 | **否** | 该层本身不证明 | 需模型评测、独立语义审查、用户澄清 |

指定对抗案例的确定性分析：

1. **“把声音调大”误标 context**（原应为 unsupported）：quote/offset/coverage/role legal；服务端会把它当 context，required只剩cut → 可resolved。**无法确定性地判错**，只能靠语义评测/人工review/prompt改善。
2. **“不要只裁切”误标 excluded**：句法结构可能合法；会漏cut。无法确定性发现。 
3. **“可以裁切，也可以合并”误标 all_of**：两个required、无alternative → passes。无法确定性发现。
4. **“已经添加字幕的视频”误标 required**：若是 unsupported scope会被结构/unsupported拦住；若用支持scope掩盖，或误标context vs required等语义错误无法确定性发现。 
5. **“裁切并添加背景音乐”只识别为裁切**：若 `添加背景音乐` 文字未覆盖→coverage gap可发现；若模型用个大quote或context掩盖→结构通过，无法判错。 
6. **未支持操作误标普通描述**：结构合法→通过，无法确定性发现。

因此：
- 可确定发现的是 **结构、offset/quote不匹配、重叠、未覆盖非分隔器字符、role/scope枚举冲突、properly标注的 unsupported、alternative/conditional/uncertain、required/excluded冲突、缺scope、缺独立anchor**。
- **不能**用 quote coverage或deterministic validator证明语义正确。
- 模型语义误分类风险的缓解：强约束的role定义+Prompt examples；固定human-authored adversarial semantic goldens；**Phase6另授权的真实模型评测**；独立语义审查/抽样；必要时追问；若模型误标率高，可考虑二次独立解析/强制用户确认（不是默认，需另授权、另评估成本）。
- 必须如实标记上述 misclassification 是 **P1 residual**，不能宣称 IR 已消除。`coverage` 只能减少漏字，不是语义 oracle。

## 8. R3-06：旧接口兼容与迁移路径

- **保留 `operation_scopes` 公共字段**：经IR验证后由服务端派生，用它传给 checker/现有返回。resolved时权威array；非resolved时清空，并填 `operation_intent_resolution.status` 与 `operation_scopes_authoritative=false`。
- **旧 `operation_scope` 单值兼容**：仍然可读并归一成一个scope作为 legacy assertion；必须等于服务端派生结果，不能绕IR；两者同时冲突或不等于派生集合 → SCOPE_PROJECTION_MISMATCH，no candidate。缺少IR的no_reencode请求不再接受旧 scopes（无 fallback）。
- **旧 E2E artifact**：没有IR的旧DeepSeek输出**不能**作为新语义验收。保留归档为历史证据；新golden必须由人工程序化IR fixture构成，不能自动将旧operation_scopes包装成IR来宣称验收。旧A20语义要替换/退休，不可为兼容而降低新标准。
- **旧 regex**：Phase4停止作为权威路径（也不作为“否决”第二意见，因为R1-REV-04的假阳性会重新挡住合法请求）。可保留在测试/诊断中，不参与决定；IR-06等旧逻辑随旧authority退休后再验证。
- **必须改（实施时，本次不动）**：`operation-intent.mjs`或新 pure evaluator、`match-output-schema.mjs`、`output-validator.mjs`、`prompt.mjs`、`matcher.mjs`、相应测试/fixture。
- **不改**：`constraint-check.mjs`逐scope anchor；`constraint-definitions.mjs` appliesTo；D filter；`eval/run.mjs`（仍用 server 设置后的 operation_scopes）；其他16 canonical；Excalidraw/VSCode；DB/Evidence/Provider/依赖；无DB迁移。
- **无 no_reencode hard**：完全不调用新IR gate，普通推荐原样；不得由新语义旁路影响其它硬约束。

### 迁移成本、回归风险与回滚

- **数据迁移成本：0。** 无 DB/Evidence 迁移、无历史数据回填、无需 change provider。
- **代码迁移成本：中。** 5个生产文件+1个纯evaluator模块+Prompt/schema/validator+测试fixture；仍是同一模型调用，不新增依赖/服务/模型。主要工作量在纯evaluator、22类golden/matrix与旧fixture的IR适配，而不是数据结构。
- **回归风险：中高。** 风险集中在模型对IR合同的遵从（错误role/关系）、Schema/Prompt改变导致旧输出INVALID、coverage/offset边界过度拒绝、旧测试fixture迁移未保持断言强度、以及`operation_scopes`非resolved清空影响下游。必须Phase0-3 shadow与Phase5独立审查后，Phase4才能切；不得以168全绿替代矩阵验收。
- **回滚方案：** 纯代码回滚或feature switch回旧gate；无数据迁移/回填；旧Evidence/DB不受影响。若Phase4切后发现语义误拒，先切回旧路径并保留失败IR供评估，绝不修改DB。

## 9. R3-07：遗留问题追踪（不宣称IR已自动解决）

|问题|根因|当前风险|R3是否解决|独立任务/优先级|
|---|---|---|---|---|
|IR-03|D filter只滤不适用 no_reencode anchor；非anchor通用evidence仍进最终reason/evidence|P2：可能保留通用/限制性Evidence而非最小集合；不提供错误anchor proof|**否**（R3不动D）|独立Evidence最小化任务，P2|
|IR-05|gate仅当模型 hard 含 no_reencode 才启动；模型完全漏这个词→不运行|P1：用户明确“不重新编码”仍可能绕过整个gate|**否**（R3保留此适用条件）|独立P1任务（raw触发/hard抽取可靠性）|
|IR-06|旧regex裸“或”会把“不可或缺”当ambiguous|P2：过度澄清|**否，需等Phase4退役旧regex并验证**|无独立bug任务；Phase4跟踪/测试，P2|
|IR-07|旧gate失败后 requirement.operation_scopes 仍残留模型值|P2：下游可能误把残留当权威|**否，R3只在规范里规定清理**（非resolved→scopes=[]、authority=false）；未实施|随Phase4实现并验收；否则独立修复，P1/P2|

这些的规格边界：R3只读，不会修复它们；不借IR改写它们；真实模型/最终end-to-end保证仍受IR-05等限制。

## 10. 系统性验收矩阵（22 类，固定人工oracle）

下面每行是**固定 expected**（不是从live model或当前regex输出取的oracle）。同义/语序变体必须做permutation；不仅逐句。

|#|类别|应通过的正例 / 预期|反例 / 边界 / 预期|
|---|---|---|---|
|1|单操作|裁切视频，不重新编码。→resolved [cut_trim]|这个视频不重新编码。→needs（required空）|
|2|明确复合|需要裁切并合并，不重新编码。→resolved [cut,merge]|裁切并合并，如果还可以就再换封装，不重新编码。→needs（conditional）|
|3|否定|不要裁切，只需要合并，不重新编码。→[merge], excluded cut|不要裁切，不重新编码。→needs（无required）|
|4|不要只|不要只裁切，还要合并，不重新编码。→[cut,merge]|不要只裁切，不重新编码。→needs|
|5|双重否定|不是不需要裁切，而是需要裁切和合并，不重新编码。→[cut,merge]|是不是要裁切还没有确定，不重新编码。→needs(uncertain)|
|6|OR备选|可以裁切，也可以合并，不重新编码。→needs/alternative|需要裁切并合并，不重新编码。→resolved both，不误判歧义|
|7|条件|如果可以就裁切，不重新编码。→needs conditional|必须裁切，不重新编码。→resolved cut|
|8|顺序|先裁切再合并，不重新编码。→resolved[cut,merge], sequence|先裁切再改变播放速度，不重新编码。→unsupported|
|9|未支持操作|裁切并改变播放速度，不重新编码。→unsupported|裁切视频，不重新编码。→resolved cut|
|10|已有素材属性|裁切一个带背景音乐的视频，不重新编码。→cut，背景音乐context|裁切并添加背景音乐，不重新编码。→unsupported|
|11|历史状态|裁切已经添加字幕的视频，不重新编码。→cut，已添加字幕context|添加字幕并裁切，不重新编码。→unsupported|
|12|操作属性混合|裁掉带水印的开头，不重新编码。→cut，带水印context|裁切并加水印，不重新编码。→unsupported|
|13|部分不确定|裁切并也许再合并，不重新编码。→needs uncertain|裁切并合并，不重新编码。→resolved both|
|14|口语省略标点|头尾剪掉，再合并吧，别重新编码。→both|裁切、合并，不重新编码。→needs（关系未表达）|
|15|模型声明vs query|派生cut; legacy声明cut→resolved；无legacy按IR|派生cut; legacy声明cut+remux→needs（projection mismatch）|
|16|每scope独立Evidence|required两scope各有cev6/cev7→候选|缺一scope anchor/unverified/wrong tool→candidate reject，无部分推荐|
|17|无no_reencode|无此hard→gate不适用，旧路径展示候选|仅因其他hard存在不要求operation_intent|
|18|模型错误分类|正确：把声音调大=unsupported→unsupported|错误但结构合法：把声音调大=context→可resolved；**只由语义评测抓，不可当pass oracle**|
|19|quote重复/重叠/偏移错|裁切裁切: (0,2),(2,4)两处合法|错offset/q.slice不等/grapheme切半/重叠/重复→INVALID|
|20|coverage边界|全部非标点覆盖；空白/标点可gap；不重新编码context|任一未覆盖字母/数字/符号/emoji/或和并连接词→needs;不得NFKC/strip吃文字|
|21|unsupported+excluded|不要改变播放速度，只裁切，不重新编码。→excluded(null)+required cut→resolved|[裁切并改变播放速度，不重新编码。→unsupported; 不可只推荐cut]|
|22|多层relation|先裁切，再合并，然后换封装，不重新编码。→resolved三scope, sequence|先裁切，然后在合并和换封装中选一个，不重新编码。→needs（嵌套/不可表达，不压平为all_of）|

**系统不变量（必须直接断言，不依赖抽样）：**

- 新增一个明确 demanded unsupported 操作后，任何原本 resolved 的query不得仍 resolved；
- excluded永不进入required；alternative永不能转all_of；context永不自动变required；
- 任意非分隔器未覆盖文本→不resolved；offset/quote不匹配不通过；
- 模型自报status/置信度不能决定通过；服务端状态唯一由mentions+关系计算；
- task/summary/desired_outcome/scenario改写不影响raw q gate；
- 每个required scope各自verified anchor；缺任何一条不通过，不得用部分Evidence放行；
- gate失败无候选且不得残留可当权威的模型scope；
- 无no_reencode普通推荐流程保持原行为。

**组合测试：** 对 `{不要只,不要,不需要,不是不需要} × {裁切,合并,换封装} × {并且,或,然后} × {必须,可以,可能,如果}`、`{已经添加了,带,包含,做过} × {字幕,背景音乐,水印} × {裁切前,裁切后}`、`{把声音调大,改变播放速度,处理音频} × {并,后,再} × {裁切,合并}` 生成交叉组合；同义/语序/标点变体用permutation；再加resolved baselines的“添加unsupported”mutant和任意quote偏移串。**不把模型输出当oracle。**

## 11. 实施阶段（每阶段带修改/不改/依赖/测试/通过/失败/回滚）

### Phase 0 — 冻结 IR 语义规范与 golden matrix
- **修改：** 在获得实施授权后新增冻结的规格/矩阵fixture（如 `mvp1/tests/fixtures/...`）；本R3报告/JSON是冻结输入。**不改**：任何生产源码、Prompt、Schema、Validator、Matcher、Checker、DB。
- **依赖：** 产品负责人接受R3 spec；**另行授权**Phase0。
- **测试：** 22类每类有正/反/边界固定预期；组合/permutation 计划；或不变量可断言；IR-03/05/06/07独立追踪。 
- **通过：** 人工固定 oracle、每项都有出处；不得从live/current model输出取期望。
- **失败：** 停；只改spec，不进Phase1。**回滚：** 无生产改动。

### Phase 1 — 纯函数 evaluator
- **修改：** 新增 `mvp1/src/operation-intent-ir.mjs`（纯 shape/quote/offset/coverage/state）及新 unit tests。**不改：** live `operation-intent.mjs` 路径、matcher、prompt、schema、validator、checker、DB。
- **依赖：** Phase0 sign-off。
- **测试：** offset/grapheme/coverage/overlap/quote equality；role×scope 真值表；状态优先级；22类固定输入IR；旧168仍通过。
- **通过：** 全 unit/invariants 精确过；状态输出与表一致；生产路径行为不变。
- **失败：** 停在Phase1；不进Phase2。**回滚：** 删/弃新模块，无生产影响。

### Phase 2 — Schema、Validator、Prompt 和模型输出契约
- **修改：** `match-output-schema.mjs`、`output-validator.mjs`、`prompt.mjs` 及测试/fixtures。**不改：** matcher行为/旧regex权威/checker/D/DB。
- **依赖：** Phase1 evaluator稳定；**单独授权**。
- **测试：** schema接受IR版本形状、严格拒未知字段/self status/other scope/out-of-range offset；validator交叉检查；prompt role examples；旧测试为fixture适配预演，不降断言。
- **通过：** 22类均可用合法IR表达；固定fixture；不调真实模型；旧行为在Phase4前不变。
- **失败：** 回退contract；不开启shadow。**回滚：** prompt/schema代码回退，无数据。

### Phase 3 — Shadow，不影响生产候选
- **修改：** `matcher.mjs` 仅加 shadow 诊断（result meta/log）、可选shadow adapter；**不改**候选选择/groundModelOutput/checker/DB。
- **依赖：** Phase2 + **单独授权**。
- **测试：** 在fake/saved IR上跑shadow并记录；所有168旧测试候选计数不变；shadow报告包含coverage gap/role uncertainty。
- **通过：** 无候选差异；能比较shadow与旧gate/人工oracle；有开关。
- **失败：** 关闭shadow；不进Phase4。**回滚：** 删shadow调用/flag。

### Phase 4 — Matcher cutover、服务端派生scopes/candidate gate
- **修改：** `operation-intent.mjs`（停止regex权威）、`matcher.mjs`（use verified IR、scope removal/cleanup）、如有需 `output-validator`；测试/fixture迁到IR；E2E更新。**不改：** `constraint-check` per-scope、D filter、definitions、eval runner context、其它16 canonical、DB/Evidence/provider。
- **依赖：** Phase1–3全过；**单独实施授权**。
- **测试：** 旧行为回归（迁移IR fixture），22类通过 matchNeed/HTTP；gate fail candidates=[]/authority=false；无no_reencode不变；legacy mismatch无候选；每scope缺证reject。
- **通过：** 全部矩阵+不变量；旧语义不降；无旁路；无DB修改。
- **失败：** 保持旧gate/feature switch；不发布。**回滚：** 回到旧gate（纯代码），无迁移。

### Phase 5 — Independent review / cutover accept
- **修改：** 无生产文件；independent reviewer 报告/JSON。**不改：** 所有代码。
- **依赖：** Phase4实现与测试产物。
- **测试：** reviewer对抗矩阵、offset/coverage/route probes、diff审阅、无无关文件变更。
- **通过：** independently accept，记录残余；任何blocker退回修复重审。
- **失败：** 不release/不关闭。**回滚：** 保持旧路径/开关，无数据。

### Phase 6 — 另行授权的真实模型回归
- **修改：** 仅evaluation harness/results；**本轮不在授权内**。**不改** production semantics/provider/config。
- **依赖：** Phase5 pass + explicit new authorization。
- **测试：** 固定golden集 + adversarial model corpus；真实provider只在新授权下；测角色/关系/coverage正确率和弃答率。
- **通过：** 预先人设的门槛达成，无P0/P1语义回归。
- **失败：** 不启用；修正Prompt后重审。**回滚：** 此phase无生产改变。

**当前建议：仅进入 Phase 0；Phase 0 sign-off 后进入 Phase 1。** Phase2–4 必须另获实施授权；Phase5独立审查在切生产前；Phase6必须另授权真实模型调用。本R3不运行任一阶段生产实现。

## 12. 最终回答（逐项）

1. **R2原方案保留：** 同一模型调用、quote-grounded IR、六role、server确定性状态/候选门禁、operation_scopes作为canonical projection、每scope verified anchor、D filter、无DB迁移。
2. **需修订：** q.indexOf→UTF-16 offsets+grapheme boundaries；coverage精确算法/不归一化/不删hard text；完整role×scope表；local relation groups替代global relation；模型自报status移除由server计算；状态priority/INVALID/cleanup；22类矩阵与不变量；兼容/旧regex/E2E规则。
3. **Quote coverage能证明什么/不能：** 只证明每个非分隔器字符由mention区间覆盖，quote指针精确；不能证明role/scope/relation/语义正确。
4. **降低模型误分类：** role定义与Prompt examples、固定adversarial semantic goldens、Phase6真实模型评测、独立语义review、用户澄清、shadow；这是残余风险，不得说是deterministic proof。 
5. **unsupported/excluded/context：** 见真值表：unsupported= demanded 不支持操作→硬阻塞；excluded=明确不执行（scope null可覆盖不支持操作）→不入required；context=历史/属性/质量等non-action→可包含动作词但绝不入required。semantic mislabel无法确定性抓。
6. **relation：** local disjoint groups（all_of/sequence/alternative/conditional/unresolved）引用mention ids；默认required implicit AND；sequence仅为排序metadata/不证明执行能力；alternative与conditional总需澄清；嵌套/不能表达→unresolved→needs。
7. **server唯一状态：** §6优先级：INVALID（structure）→coverage gap→unsupported→alternative/uncertain/conditional/unresolved→冲突→无required→legacy mismatch→resolved；模型自报status不做权威。
8. **失败绝无部分推荐：** 非resolved不调用groundModelOutput、candidateList=[]、operation_scopes=[]、authority=false；只有resolved且每个required scope各自有verified anchor才候选；缺any scope拒该候选，无partial fallback。
9. **IR-03/05/06/07：** 都未在R3实施/关闭；IR-03另P2；IR-05另P1；IR-06随Phase4旧regex退役验证；IR-07新状态contract要求清空但待Phase4实现。
10. **独立审查/额外授权：** Phase5必须独立审查；Phase6真实模型回归另授权；Phase2–4实施另授权；本次仅spec。
11. **建议进入Phase0/1？** **是：** 立即进入Phase0；Phase0签收后进入Phase1。当前不得进入Phase2+或Phase6。
12. **未解决的P0/P1风险：** **没有未解决的“规格级”P0**；但当前生产仍有旧 P1 parser缺陷（待Phase4），IR-05是待独立解决的P1残余，模型语义误分类是无法由quote coverage/结构验证消除的 P1 残余风险。**这是`READY_FOR_IMPLEMENTATION_PREPARATION`，不是产品实现通过。**

## 13. 结论

**`READY_FOR_IMPLEMENTATION_PREPARATION`。** V1 spec已解决R2遗留的可实施性缺口：原文区间、coverage、role真值表、局部关系、服务端状态优先级、失败清理、旧接口兼容、22类验收矩阵及阶段/回滚。下一步只建议 Phase0（冻结/签收），随后Phase1（纯evaluator）；**不把规格完成说成产品实现通过**。停止本任务，等待更高层决定。
