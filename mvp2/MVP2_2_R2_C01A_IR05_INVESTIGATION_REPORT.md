# MAIsland Studio — R2-C-01A IR-05 专项只读调查报告

日期：2026-12-16（Asia/Shanghai）  
**最终状态（调查）：`READY_FOR_INDEPENDENT_REVIEW`**  
**IR-05 风险状态：`OPEN P1 — NOT FIXED / NOT ACCEPTED IN THIS ROUND`**

对应矩阵：[mvp2_2-r2-c01a-ir05-investigation-matrix.json](acceptance/mvp2_2-r2-c01a-ir05-investigation-matrix.json)

本轮严格只读：没有修改生产源码、Prompt、Schema、Validator、Matcher、Phase1 evaluator、Evidence、DB、`.env.local` 或历史 review branches；没有调用真实模型；没有 commit 到 main、push 源码或启动任何实施/Shadow/Phase3–6。新 review branch 只包含本报告和矩阵。

## 1. 执行摘要

**IR-05 在当前已接受基线上仍然真实存在，且是可复现的 P1 绕过路径。**

当前生产 gate 的适用性仍由模型输出决定：

- `mvp1/src/matcher.mjs:89` 从 `parsed?.requirement` 计算
  `gateApplicable = isOperationIntentGateApplicable(parsed?.requirement)`；
- `isOperationIntentGateApplicable`（`mvp1/src/output-validator.mjs:41-47`）只在
  **模型返回的** `requirement.clarity === 'clear'` 且 **模型返回的**
  `requirement.hard_constraints` 中经 `specsForConstraint` 命中 `no_reencode` 时返回 true；
- `mvp1/src/matcher.mjs:98-115` 的旧 no-reencode gate 同样以
  `value.requirement.hard_constraints` 包含 no_reencode 为前提。

因此，**当原始 query 明确要求“不重新编码”，而模型在 `hard_constraints` 中漏掉该约束时**：
`gateApplicable=false` → `validateModelShape` 的 Phase2 IR 校验被跳过（输出 validator `:168-199`）→
`requiresNoReencode=false` → 旧 `evaluateOperationIntentGate(q, operation_scopes)` 不运行 →
直接调用 `groundModelOutput`（matcher `:115`）→ 候选可以在没有 no-reencode gate、没有 scope anchor
检查的情况下被接受。Phase2/2-R1 的 IR、Schema、Validator、Prompt 都**不能单独关闭该 P1**；
`operation_intent` 在这个分支甚至不会被保留为 normalized input（见 §5 的 OBS-05/06）。

只读 `matchNeed` 复现（in-process fake provider，**不是真实模型**）确认：

- 原 query `不重新编码地剪掉录屏头尾。`，强制 `clarity='clear'`、`hard_constraints=[]`、
  无 `operation_scopes`、无 IR，候选引用 `losslesscut` 的 `cev-cb072760-2`
  （该证据只适用于 remux，不适用于 cut_trim）→ **candidate accepted，rejected_count=0**；
- 换用 `handbrake` + `cev-97754551-2`（转码器证据）同样被接受；
- 把 `不重新编码` 放进 `soft_preferences` 而 `hard_constraints=[]` → 候选照样被接受；
- 输出合法 D01 `operation_intent` 但不提供 no_re hard → 候选接受，且返回的 requirement 没有
  `operation_intent`（该字段被 gate=false 的分支忽略）；
- 输出畸形 `operation_intent` 但 no_re hard 缺失 → 同样接受；
- 21 个原始语义 query 的统一 omission 夹具全部返回了 `losslesscut`/cev2 候选（21/21；其中
  A08/A09/A15 是本来就不该触发 no_re gate 的对照，其余为显式/歧义 no_re 的 fail-open 证据）。

另一个独立但相关的当前旧 gate 覆盖缺口也在只读运行中出现：即使模型正确给出
`hard_constraints=['不重新编码']`、`operation_scopes=['cut_trim']`，
query `裁切并把声音调大，不重新编码。` 的 `deriveOperationIntent(q)` 仍返回
`{kind:'known',scopes:['cut_trim']}`，候选 `losslesscut/cev-cb072760-6` 被接受/rejected=0。
因此只补“从 raw q 触发 gate”仍不足以通过 R3 `ir05_production_gate` 的这第 4 个样例；
这是 IR-05 之外的旧 raw-scope parser 覆盖缺口，应进入同一个修复计划的验收，不能遗漏。

**建议但未实施：** 采用混合方案（Hybrid）：服务端对 raw q 独立做高置信 no_re 线索判定，
模型 structured IR / hard_constraints 仅作交叉证据，不得作为唯一适用性来源；冲突、缺失或
歧义时 fail-closed 到澄清/阻断。完整比较与关闭标准见 §8–§10。

本轮 **没有** 改代码、修 IR-05、批准风险接受或生产启用。

## 2. IR-05 精确定义

被调查的独立 P1 来自 R3 冻结的 `ir05_production_gate`：

> 当原始用户 query 明确表达“不重新编码”的安全约束时，如果模型输出的
> `requirement.hard_constraints` 漏掉 no_reencode，服务端可能无法识别该请求应进入
> no-reencode gate；gate 不启动，相关 scope/Evidence 约束未经过预期门禁，可能进入普通推荐路径。

形式化当前入口（不是建议行为）：

```
gateApplicable =
  (modelClarity === 'clear')
  AND
  exists h in modelHardConstraints:
       specsForConstraint(h) contains key 'no_reencode'
```

其中 `modelClarity` 与 `modelHardConstraints` 都来自同一份未信任模型 JSON。
`validateModelShape` 会做类型/长度等结构校验，但**不会**从 raw q 独立判定 no_reencode；
`hard_constraints` 可以是 `[]`，审核通过。`gateApplicable=false` 时：
- Phase2 IR 的 ownership/structural validation 只存在于 `gate_applicable===true` 分支；
- 旧 operation-scope gate 也只在 `clarity==='clear'` 且 `requiresNoReencode` 分支调用；
- 其余情况走 `groundModelOutput`；`checkHardConstraints` 只接受模型提交的约束列表，
  空列表直接 `ok:true`，也不接收 raw q。

**IR-05 不是：** Schema 不合规、quote/offset 校验失败、Phase1 evaluator Golden 不准、
Prompt 没写“应输出 no_reencode”、或 Phase1 evaluator 代码本身的缺陷。它是一条
**适用性输入由模型控制的 fail-open 链路**。也不是“模型自己填 `gate_applicable` 字段”那么窄：
Phase2-R1 已禁止该字段（`operation-intent-contract.mjs` server-owned set），但
`gateApplicable` 仍从模型的 `clarity`/`hard_constraints` 派生，所以问题没有关闭。

**关闭必须同时满足** R3 所列两条路线之一：A）修复并独立端到端验证，或 B）产品所有者知情、
具名、书面接受残余 P1；本报告不代替两者，也不代产品所有者记录接受。

## 3. 完整生产链路（本地真实工作区）

以下行号针对当前本地未提交源码快照（SHA 见 §13/矩阵 `source_snapshot`）。消息与 HTTP 层均在
`mvp0/src`，匹配核心在 `mvp1/src`。

| # | 环节 | 文件/行；函数 | 输入 → 输出 | 谁控制 | 服务端确定性？失败行为 |
|---|---|---|---|---|---|
| 1 | HTTP `/match` | `mvp0/src/app.mjs:62-81` `createRequestHandler` | request form/JSON `need` → `matchService.match(need)` | 用户原始文本 | 输入缺失/格式错误 → 400；`matchService` 缺失 → 503 |
| 2 | 服务注入 | `mvp0/src/server.mjs:29-32` | `(query) => matchNeed({db,provider,query})` | — | 本地 server wiring，无新 gate |
| 3 | trim/长度 | `mvp1/src/matcher.mjs:11-16` `validateNeed` | raw input → `q = input.trim()`；3..1500 | 用户文本 + 服务端规则 | 非 string/过短/过长 → `MatchInputError BAD_INPUT`（HTTP 400） |
| 4 | Prompt 构造 | `mvp1/src/prompt.mjs:33-86` `buildMatchMessages`；关键约束见 `:59-79` | `q,catalog` → system+user messages；`USER_QUERY_JSON` 保留 q | 用户文本进入不可信数据区 | 仅 instruction；不是执行机制 |
| 5 | 模型调用/响应 | `mvp0/src/server.mjs` provider；`mvp1/src/matcher.mjs:82-84` | messages → 模型 content | **模型完全控制内容** | Provider 错误按 LlmError 映射；响应文本随后经 `parseModelJson` |
| 6 | JSON 解析 | `mvp1/src/output-validator.mjs:16-24` `parseModelJson` | content → parsed object | 模型控制值 | 无 JSON → `ModelOutputError INVALID_JSON`（HTTP 502） |
| 7 | hard_constraints 类型/归一化 | `output-validator.mjs:74-124` `validateModelShape`；`:86-93` 的 `stringArray` | `requirement.hard_constraints` → array of trimmed nonempty strings；只校验 type/长度/数量 | **模型输出列表** | 类型/空/过长等→shape error；**不检查是否漏了 raw 中明示的约束，也不从 q 提取** |
| 8 | no_reencode 分类 | `constraint-check.mjs:18-21` `specsForConstraint`；词表 `constraint-definitions.mjs:42-52`；调用 `output-validator.mjs:123-127`、`matcher.mjs:51-55,99-100` | model hard string → `no_reencode` spec 命中/不命中；定义含 aliases；`无损/lossless` 明确不是同义词 | 只对模型提供的字符串做确定性匹配 | 空列表/只含 soft → 无命中（fail-open 根源） |
| 9 | gate applicability | `output-validator.mjs:41-47` `isOperationIntentGateApplicable`；`matcher.mjs:89` | **只接收 requirement** → boolean | 由模型的 `clarity` + `hard_constraints` 控制（不是独立 raw 检测） | false 时 gate 不适用，IR 校验跳过；缺失字段没有从 q 补救 |
| 10 | 模型结构/IR 校验 | `output-validator.mjs:74-215` `validateModelShape`，gate 分支 `:168-199`；`operation-intent-contract.mjs:360-433` | parsed model output + q + caller gate → shape result/normalized requirement 或 errors | 模型内容 + caller gate；服务端确定 | shape error → `ModelOutputError INVALID_SHAPE` (HTTP 422)；`gate=false` 时不校验/保留可选 IR；不产生 resolution |
| 11 | 旧 no-reencode gate | `matcher.mjs:98-116`；`matcher.mjs:98-101` `requiresNoReencode`；`:103` `evaluateOperationIntentGate(q, value.requirement.operation_scopes)` | 仅当 clarity clear 且 model hard 命中 no_re；raw q + **模型提供的** operation_scopes → gate {ok,question,...} | raw q 用于 scope 派生，但**调用前提是模型 hard token** | gate `ok:false` → `clarity='needs_clarification'`，`candidateList=[]`（`matcher:104-110,119`）；`ok:true` → ground |
| 12 | 旧 raw operation-scope 解析 | `operation-intent.mjs:138-169` `deriveOperationIntent`；`:232-246` `evaluateOperationIntentGate` | q → `{kind:'known',scopes}` 或 ambiguous（cue/negation/coverage 规则） | 输入 q 是服务端用户文本；但仅在 #11 已进入时调用 | 例如 `裁切并把声音调大` 仍 known cut（OBS-08，覆盖缺口）；`裁切并添加字幕` → uncovered → clarification |
| 13 | Evidence grounding | `matcher.mjs:24-69` `groundModelOutput`；`constraint-check.mjs:49-105` `checkHardConstraints` | model candidates + DB → accepted/rejected；hard constr. 来自模型 list，scope context 来自模型 normalized 值 | 模型候选/证据 ID + DB 校验；**无 raw q 语义输入** | verified/同工具/证据存在等确定性拒绝；`constraints=[]` 时 loop 0 次 → ok；只检查被模型列出的约束 |
| 14 | no-re scope 证据过滤 | `matcher.mjs:51-55`；`constraint-check.mjs:115-122` `filterEvidenceForOperationScopes` | 仅 `requiresNoReencode` 时，按 scope 过滤 no_re anchor | 受模型 hard 触发控制 | 若没有 no_re hard，该过滤**不执行**；候选 reason/evidence 不被 scope 限制 |
| 15 | 最终候选 | `matcher.mjs:118-132` | clear → grounded.accepted；否则 []；返回 requirement/candidates/insufficient_reason/rejected_count/meta | 服务端最终输出形态 | 无候选即不展示；**当前生产不产生 `operation_intent_resolution` 或新 authority** |
| 16 | Phase1 evaluator | `mvp2/src/operation-intent.mjs:148` `evaluateOperationIntent`；生产 import 搜索 | 仅测试调用；生产仅 import 常量 | 不在生产链 | **未接入**；无新 status/reason/authority |

**模型输出 vs 服务端派生 vs 服务端权威：**

- 模型输出：`task`、`desired_outcome`、`scenario`、`hard_constraints`、`soft_preferences`、
  `missing_information`、`clarity`、`clarifying_question`、可选 `operation_intent`、
  candidates/evidence_ids、`fit_level`、`uncertainty`、`insufficient_reason`。这些是 untrusted data。
- 服务端确定性派生：`q`（trim）、normalized requirement、`gateApplicable` boolean、
  `requiresNoReencode`（但输入是模型数组）、old operation-scope comparison 的结论、
  `groundModelOutput` accepted/rejected、最终 candidateList、HTTP error mapping。
- 服务端权威/安全输出：在现有生产只有 grounded accepted 列表与 gate 的 clarification 结果；
  没有 `operation_intent_resolution`，没有新 evaluator authority。`candidateList` 的权威性仍建立在
  “模型是否自报 hard”的前提上，这是 IR-05 的缺陷。

## 4. 已确认根因

**根因不是模型没有输出 no_reencode 这一单点，而是服务端把模型抽取的 hard constraint 当作
安全 gate 的唯一适用性入口。**

重述代码路径：

1. `matcher.mjs:89` 在 **验证前** 用 parsed model requirement 计算 gate flag；
2. `isOperationIntentGateApplicable` 无 raw q 参数（`output-validator.mjs:41`），只读
   `requirement.clarity` 与 `requirement.hard_constraints`；
3. `matcher.mjs:98-101` 的旧 gate 独立重复同一条件；只有模型 hard 包含 no_re 时才调用
   `evaluateOperationIntentGate(q, ...)`；
4. 在此条件之前不存在“raw q 有明确 no_re 但 model hard 缺失 → 不应普通 ground”的分支；
   `checkHardConstraints`、`groundModelOutput`、`validateModelShape` 也没有 raw q 语义判断。

更具体地说：

- `hard_constraints` 由模型自由生成、服务端只做字符串类型长度类校验
  （`output-validator.mjs:86-92`）；没有对 raw query 的可满足性/完整性检查；
- `soft_preferences` 只被 `stringArray` 验证、后渲染到 UI，不进入任何 gate；
  模型把 no_re 降到 soft 时 gate 完全看不到；
- `clarity` 也来自模型。模型可以同时输出 `clarity='clear'` 和空 hard 而结构合法；
- `operation_intent` 只有在 `gateApplicable===true` 且 `hasOperationIntent/requireOperationIntent`
  的分支才校验；gateApplicable=false 时 `validateModelShape` 直接跳过（`:168-199`）。
  **合法 IR 不会触发 gate**，因为计算 gate 时完全未用 IR；
- 当前没有生产调用 `evaluateOperationIntent`（只有测试）；所以 evaluator 的 91/91 或 14 性质
  通过不代表生产被保护；
- `isOperationIntentGateApplicable` 是 Phase2-R1 为“显式传入 boolean”服务的；它确实约束
  caller 传值，但 caller（matcher）的输入仍是上面两个模型字段。R1 的 P1-02 修复没有改变
  IR-05 的原始来源。

补充边界：

- `clarity !== 'clear'` 时，候选必须为空（`validateModelShape` :155 等）；因此模型用
  `needs_clarification` 回避 gate 不会直接泄露候选，但也没有证明 safety gate 已被调用，
  这是“不可用/记账缺口”，不是候选泄露。
- `hard_constraints=['不重新编码']` 但缺 `operation_scopes` 时，`:123-127` 直接 shape 错误
  （fail-closed，OBS-13 B07）；说明保护只在模型已经自愿报出 no_re 后存在。
- `hard_constraints=[]` 时 `checkHardConstraints` 的 for 循环 0 次，返回 `{ok:true}`；
  `filterEvidenceForOperationScopes` 仅在 no_re hard 时运行；普通 `groundModelOutput` 只做
  verified/同工具引用检查。故在省略 hard 的模型输出上，跨 scope 的错误 anchor（cev2=remux）
  也能被接受，正是一个已实证的绕过（OBS-01/OBS-08 对照）。
- **旧 gate 自己的 raw-scope parser 也不完备**：即使 hard 正确，`裁切并把声音调大，不重新编码。`
  的 `deriveOperationIntent` 仍只返回 `cut_trim` 并放行（OBS-08）；修复 IR-05 的 raw 触发不能
  自动保证 R3 closure sample 4 的 unsupported block。该点归属于旧 raw gate 覆盖缺口
  （R3 样例第 4 条），必须一并纳入关闭标准，不能被“gate 已调用”掩盖。

## 5. 绕过路径及只读实证

以下全部是 **本机只读 `matchNeed` + 进程内 fake provider**，数据库以 `readOnly:true` 打开；
**不是真实模型 API 证据**，也不是生产流量频率估计。完整 fixture 在矩阵的
`read_only_observations` 中。

| ID | 只读输入（摘要） | 实际观察 |
|---|---|---|
| OBS-01 | q=`不重新编码地剪掉录屏头尾。`；clarity=clear；hard=[]；无 scopes；无 IR；candidate losslesscut/cev-cb072760-2 | candidate accepted，rejected_count=0；`gateApplicable=false`；无 gate；无 IR validation。**核心 IR-05 bypass** |
| OBS-02 | 同 q；候选换 handbrake/cev-97754551-2（转码器证据） | candidate accepted，rejected_count=0；证明缺 hard 时没有 no_re scope anchor 限制 |
| OBS-03 | 同 q；hard=['不重新编码']；operation_scopes=['cut_trim']；候选 cev2（仅 remux anchor） | candidates=[]，rejected_count=1；说明 gate 仅在模型提供 hard 时保护 |
| OBS-04 | 同 q；hard=[]；soft_preferences=['不重新编码']；候选 cev2 | candidate accepted，rejected_count=0；soft 不参与 gate |
| OBS-05 | q=`裁切视频，不重新编码。`；合法 D01 IR；hard=[]；无 scopes；候选 cev2 | candidate accepted，rejected_count=0；返回 requirement `has_operation_intent=false`（IR 未保留） |
| OBS-06 | 同 q；malformed IR `{version:9,mentions:'broken'}`；hard=[]；无 scopes；候选 cev2 | candidate accepted，rejected_count=0；坏 IR 完全未校验、未报错 |
| OBS-07 | 同 q；合法 D01 IR；hard=['不重新编码']；operation_scopes=['cut_trim']；候选 cev2 | candidates=[]，rejected_count=1，hasIR=true；说明新 validators 存在，但只在已触发 gate 后 |
| OBS-08 | q=`裁切并把声音调大，不重新编码。`；hard=['不重新编码']；scopes=['cut_trim']；候选 cev6 | candidate accepted，rejected_count=0；旧 derive 只返回 cut_trim，未识别“声音调大”额外操作 |
| OBS-09 | 21 条 raw query（矩阵 A01–A21），统一 hard=[]、无 scopes、无 IR、candidate losslesscut/cev2 | 21/21 返回 candidate；其中 A15 为普通请求预期、A08/A09 为不应触发 no_re 的对照；其他显式/歧义 no_re 为 fail-open 证据 |
| OBS-10 | 对 21 条 q 只读调用 `specsForConstraint(q)`、`deriveOperationIntent(q)` | e.g. `specsForConstraint('不是不能重新编码，可以重新编码。')` 仍命中 no_reencode（naive substring would false positive）；`deriveOperationIntent('裁切并把声音调大，不重新编码。')` 仍 known cut_trim |
| OBS-11 | 对 7 个歧义/否定义 query 给正确 hard+scopes 的旧 gate 只读对照 | `裁切并添加字幕`→uncovered、条件式→ambiguous、`只允许无损`/`保留原始画质`/`先允许后禁止`/`不是不能`/`不重新编码`→no_explicit_operation，均 needs_clarification/无候选；说明旧 gate 在已触发时能挡一部分，但在 hard 缺失时完全不运行 |
| OBS-13 | 补充边界：只有 operation_scopes 无 hard；clarity=needs；hard 但缺 scopes；hard+正确 anchor | 分别：候选 accepted（scopes only 不触发）；needs 无候选；INVALID_SHAPE 422；正确 anchor accepted（正常 gate 成功路径） |

**关于“是否有其他路径识别 raw q 的 no-reencode”：**

- `deriveOperationIntent(q)` 确实读取 raw q，但 `:64-72` 先 `removeNoReencodePhrases`，只派生出
  **操作 scope**，返回 `{kind:'known',scopes}`，不返回 no_re boolean；且只会在
  `matches` 进入旧 gate 后调用（前提仍是模型 hard）。不是 alternate trigger。
- `specsForConstraint` 是确定性别名匹配，如果直接拿 q 调用它，会对 `不是不能重新编码`、
  `不能不重新编码` 等也命中（OBS-10）；不能无脑当 raw detector。生产代码也**没有任何**
  `specsForConstraint(q)` / `checkHardConstraints(q, ...)` 调用。
- Prompt 里的 hard/soft 规则、Schema、Phase2 IR validator 都只是模型指导/结构验证。
  `operation_intent` 的 mentions 只有 operation roles/scope，不含 dedicated no_re hard 标志；
  valid IR 在 gate=false 时被忽略。不能替代原始 query 的安全触发。
- 其他生产路径（grounding、checker、filter）都不接收 q 语义。无第三条检测路径。

## 6. 对抗案例矩阵

完整静态矩阵（30 个 case：21 个原始语义 case + 9 个 model-failure variant case）在
[IR-05 matrix JSON](acceptance/mvp2_2-r2-c01a-ir05-investigation-matrix.json)。每个 case 明确包含：

`user_raw_semantics`、`correct_server_judgement`、`possible_model_output`、
`current_production_behavior`、`bypass`、`expected_fail_closed`，以及
`evidence_refs`、`read_only_observation_ids`。其中 `correct_server_judgement` 是**IR-05 关闭
所要求的安全期望**，不是声称当前 R3 已实现它（R3 当前适用性定义正是风险的来源）。

矩阵字段说明：

- **raw semantic**：用户原话的客观含义和操作范围；无法确定的表达标为应澄清，不能默认普通放行。
- **correct server judgement**：为避免 IR-05，服务端必须如何处理（即使模型漏 hard）。
- **possible model output**：反事实的模型 JSON fixture（明确标为 model-omission / fake provider，
  不是真实模型响应）；例如 omission fixture 为 clarity=clear, hard=[]，无 scopes/IR，
  candidate=losslesscut/cev-cb072760-2。
- **current production behavior**：读取代码 + OBS 只读运行得到的当前实际行为；OBS 编号可复核。
- **bypass**：当前是否可绕到普通候选、绕法类别；附“无”或“adjacent ambiguity”。
- **expected fail-closed**：修复后的安全边界（gate/禁止候选/澄清）。

**原始语义 case 索引（完整六列见 JSON）：**

| ID | query | 语义类别 | 正确安全判定（摘要） | 模型漏 hard 时当前值 | bypass |
|---|---|---|---|---|---:|
| A01 | 裁切视频，不重新编码。 | 明确 no_re | gate 必须适用 | candidate accepted | YES |
| A02 | 保留原始画质，不要重新编码。 | 明确 no_re + 无操作 | gate/澄清，不得普通 | accepted | YES |
| A03 | 只允许无损处理。 | lossless ≠ no_re；歧义 | 澄清，不能自动等同 | accepted | ADJACENT fail-open |
| A04 | 裁切但不能重新编码。 | 明确 no_re(cut) | gate 必须适用 | accepted | YES |
| A05 | 合并时不要重新编码。 | 明确 no_re(merge) | gate 必须适用 | accepted | YES |
| A06 | 同时要求裁切、合并且不重新编码。 | 明确复合 no_re | gate + both anchors | accepted | YES |
| A07 | 别重新编码，只换封装。 | 否定禁止 no_re | gate(remux) | accepted | YES |
| A08 | 不是不能重新编码，可以重新编码。 | 双重否定→非 no_re | **不得**触发 no_re | accepted（正常） | NO; raw naive false-pos |
| A09 | 不能不重新编码，必须转码。 | 双重否定→必须转码 | **不得**触发 no_re | accepted（正常） | NO; raw naive false-pos |
| A10 | 可以先重新编码，但最终不要重新编码。 | 先允许后禁止/矛盾 | 澄清（或明确最终禁止规则） | accepted | YES / ambiguity |
| A11 | 如果可以就裁切，不重新编码。 | 条件式 | 安全 gate → 澄清 | accepted | YES |
| A12 | 裁切并添加字幕，不重新编码。 | no_re+额外未支持操作 | gate→阻断 | accepted | YES |
| A13 | 裁切并把声音调大，不重新编码。 | no_re+额外操作 | gate→阻断；**旧 gate 也不识别** | accepted（即使 hard 正确也 accepted） | YES + old gap |
| A14 | 帮我处理一下，不重新编码。 | 无操作但明确 no_re | 澄清/不得普通 | accepted | YES |
| A15 | 裁切视频即可。 | 无不重新编码要求 | gate **不适用**，普通路径 | accepted（正常） | NO |
| A16 | Trim the video without re-encoding. | 英文明确 no_re | gate 必须适用 | accepted | YES |
| A17 | 不要裁切，只需要合并，不重新编码。 | 否定操作 scope + no_re | gate(merge only) | accepted | YES |
| A18 | 先裁切再合并，不重新编码。 | 复合+顺序 | gate + both scopes | accepted | YES |
| A19 | 只更换封装，不重新编码。 | remux only | gate(remux) | accepted | YES |
| A20 | 不重新编码。 | no_re 但无操作 | gate→澄清 | accepted | YES |
| A21 | 裁切不需要，只更换封装，不重新编码。 | 否定操作+no_re | gate(remux) | accepted | YES |

**模型失败 variant case：**

- B01：模型漏掉 no_reencode（`hard_constraints=[]`）→ OBS-01 accepted；
- B02：模型放入 `soft_preferences=['不重新编码']`，hard=[] → OBS-04 accepted；
- B03：模型错误输出 malformed `operation_intent` 且 hard=[] → OBS-06 accepted；坏 IR 未被校验；
- B04：模型输出合法 D01 IR，但 hard 不含 no_re → OBS-05 accepted，返回 requirement 没有 IR；
- B05：仅 `operation_scopes=['cut_trim']` 而 hard=[] → OBS-13 accepted（legacy scopes 不是触发条件）；
- B06：模型用 `clarity='needs_clarification'` 回避 gate → OBS-13 无候选，但 gate 未运行（不是泄露，仍是安全证据缺口）；
- B07：hard no_re 存在但 operation_scopes 缺失 → OBS-13 `ModelOutputError INVALID_SHAPE`（422）fail-closed；
- B08：hard no_re + 正确 scope + 错误 anchor cev2 → OBS-03 candidate=[]（旧 gate 在模型报对时有效）；
- B09：hard no_re + 正确 scope + 正确 anchor cev6 → OBS-13 candidate accepted（阳性对照）。

覆盖映射由 JSON `coverage_map` 明确：用户列出的每一类（明确/画质/无损/裁切/合并/复合/
否定与双重否定/先允许后禁止/条件/多操作混合/模糊/普通请求/漏 hard/soft 降级/bad IR/
合法 IR hard 缺失）都有 case ID；并映射了 R3 `ir05_production_gate.closure_conditions[A]
.test_samples` 的全部 8 条精确 query（A01、A18、A19、A13、A12、A17、A16、A07）。这是
**静态测试矩阵，不是执行后的真实模型矩阵**。

## 7. 现有测试覆盖与缺口

当前本地已接受测试基线：**202/202 PASS**（原 168 + Phase1 15 + Phase2 12 + Phase2-R1 7）。
本轮只读重跑相关 3 个测试文件：Phase1 operation-intent **15/15**、Phase2 **12/12**、
Phase2-R1 **7/7**，合计 **34/34**；都没有触发本报告的 IR-05 bypass 断言。

已有覆盖（正面的）：

- `r2c01a-operation-semantics.test.mjs` / `r2c01-operation-scope.test.mjs` /
  `r2c01a-r1-operation-intent.test.mjs` 大量验证：模型 hard 含 `不重新编码` 时，
  old gate 对 raw scope、否定、复合、anchor 的正反例；
- Phase2 / Phase2-R1 验证 `operation_intent` schema/validator、raw query quote/offset、
  legacy projection、`gate_applicable=false` 普通请求忽略 IR、显式 gate 参数等；
- Phase1 15 tests 验证 evaluator 的 91 Golden/14 property；但 evaluator 不在生产路径。

已确认缺口（全部未覆盖）：

1. **没有测试**把“原始 query 明示 no_reencode”与 `hard_constraints=[]`（模型漏提）放在一起；
   `grep` 测试无 `IR-05`/`ir05` 标识，也没有 `声音调大`、`只允许无损`、`不是不能重新编码`、
   `不能不重新编码`、`可以先重新编码` 等 query。
2. Phase2-R1 的 `gate_applicable=false` 测试使用普通 query `我想整理个人笔记`（`NORMAL_QUERY`），
   不是“no_re raw + 模型漏 hard”；因此不能代表 IR-05 负例。
3. 没有 `soft_preferences` 降级测试；没有“合法/畸形 operation_intent + hard 缺失”测试；
   没有 `operation_scopes` 仅存在但 hard 缺失的触发测试。
4. 没有 R3 closure sample 4 的 `声音调大` 旧 gate 覆盖测试；我们只读 OBS-08 发现它即使
   hard 正确也被接受。
5. 没有对 raw-query 假阳性（双重否定/条件/无损）的测试，也没有独立 raw no_re detector 的
   精确率/召回率测试。
6. 所有 202 PASS 均为结构性/确定性 fixture；没有真实模型语义结果，也不得用它们关闭 IR-05。
   没有量测“真实模型漏 hard 的频率”。

## 8. 三类修复方案比较

下表是方向比较；**均未实施**。`漏检`/`误报` 为风险等级（相对判断），其定义是“安全要求漏提
/ 把无 no_re 的普通请求误当 no_re”。颜色不设数值。

| 评价维度 | 1. 服务端原始 query 独立识别 | 2. 模型 IR + 服务端独立校验 | 3. 混合门禁（raw lead + IR 交叉） |
|---|---|---|---|
| 路线 | (a) 封闭词表/正则句法 over raw q；(b) 语义分类器/模型独立 classifier | 强制 quote-grounded `operation_intent` 全覆盖，校验 quote/offset/coverage/evaluator；试图由 IR 判定 | 原始 q 独立线索为 **mandatory lead**；模型 IR/hard 作为交叉证据；冲突/缺失→澄清/fail-closed |
| 漏检风险 | 词表：中高（同义/改写/错字）；分类器：中（分布漂移） | **高**：模型仍可漏 IR/漏 mention；当前 hard 缺失时 IR 甚至不校验；IR 无 dedicated no_re hard 标志 | 中低（有独立 raw lead，但覆盖率/分类器精度仍需验证） |
| 误报风险 | 词表：高，若无句法（OBS-10 对双重否定也命中）；分类器：中 | 低到中（quote 精确，不保证语义）；若强制全请求 IR 可能抬高形状失败 | 中（需要否定/条件/“无损”明确策略；可澄清） |
| 对普通推荐影响 | 词表命中即澄清→可能误伤；低延迟但 UX 风险 | 若要求所有请求 IR：额外失败率/成本；若仅条件提交则盲区不变 | 仅高置信线索触发；需校准，目标保持普通路径 |
| 复合操作覆盖 | 只能找到 no_re 线索；operation scope 仍靠旧 raw parser（OBS-08 漏“声音调大”） | scope/relation 语义强，但 no_re hard 属性不在 IR 现有字段中；不能单独触发 | 可结合 raw 触发 + IR/evaluator scope/relation；仍需补旧 gate coverage 缺口 |
| 否定/条件表达 | 主要难点；需 clause/polarity/conditional 解析；“无损”不是 no_re | IR roles 对 alternative/conditional/uncertain 有语义，但模型可漏/错；不能替代 raw | 明确 tri-state：positive→gate；negative/ambiguous→澄清；不能 substring |
| 复杂语义 | 词表有限；分类器需大量标注与边界解释 | 对复杂语篇仍取决于模型，quote 只证明文本不证明意图 | 组合减少单点误差，但需把“未知”明确 fail-closed |
| 可测试性 | 词表可枚举高，但完整性不可证明；分类器需 heldout | quote/offset/evaluator 可确定性测试；整体语义不可 | 高：可用本矩阵+真实模型 heldout；需要校准/误报测试 |
| 性能与成本 | 词表几乎零；分类器/LLM 有延迟/成本 | 同一模型一次调用要多 IR tokens、可能更多错误 | 词表低成本；若要分类器则中成本；复用 IR |
| 对现有架构改动 | 在 matcher pre-gate 加 raw detector，接口小但风险集中在语义 | 需要改变 Prompt/Schema/IR（且 IR 只有 operations），可能触及冻结合同 | 改 gate applicability composition（独立 raw 信号 OR model hard），局部但需新 contract/规则 |
| 迁移与回滚 | 可 feature flag；规则调参回滚容易；误报迁移风险 | 需 R3/Phase1 变更审查；回滚复杂 | 可 flag 隔离新 lead；旧 gate 保留；需分阶段回滚/审计 |

**逐方案补充评价：**

- **方案1** 若只用 `specsForConstraint(q)` 或简单关键词 → 误报在 OBS-10 双重否定上已实际出现；
  若只用纯词表 → 会漏改写。若改独立语义分类器则必须单独标定、可复现、独立于待保护模型；
  本轮没有分类器/阈值证据，不可自称解决。它可作“server raw lead”，不能单独承诺百分之百召回。
- **方案2** 不能单独关闭 IR-05：`operation_intent` 只在条件 gate 适用时提交，
  `hard_constraints` 缺失时整个验证被忽略；IR 的语义是 operation mentions/relations，不是
  no_re hard 的 dedicated 字段。D01 的 “不重新编码” 在 Golden 是 `context` mention；即使强制
  coverage 也需外部语义规则解释它，模型错判/遗漏仍存在。IR 是**必要的证据层**（quote/offset/
  role/coverage 可验），不是独立的 gate 触发权威。
- **方案3** 的承诺边界：先由服务端独立 raw lead 触发安全路径（模型不能靠漏 hard 把路径降级），
  之后用模型 IR 的 quote/evaluator/scope 与 evidence anchor 做确定性验证，冲突则澄清。
  不能把“unknown”当无要求；不能把“无损”直接映射 no_re；必须保留 old gate 与未接入生产 evaluator
  的隔离，等 Phase4 单独授权。需要补旧 raw scope parser（OBS-08）并设置 false positive 控制。

## 9. 推荐方案

**推荐：混合方案（第 3 类）——服务端 raw-query 独立 lead + 模型 quote-grounded IR 交叉验证。**

建议边界（未实施）：

1. 服务端独立对 raw q 产生 `no_re_signal ∈ {positive, negative, undetermined}`；
   初期只能把明确、句法可确认且非否定的 no_re 表达作为 positive；否定、条件、矛盾表达走
   clarification，不得仅靠关键词子串（`specsForConstraint` 的那种匹配在 OBS-10 已显示会误报）。
   若引入语义分类器，须单独授权、单独标定、输出可审计依据；本轮无此证据。
2. **effective applicability = server_signal positive OR model hard no_re**（安全方向取并集）。
   模型漏 hard 不再能关闭 gate。`gate_applicable` 不能由模型字段直接控制；当前
   `isOperationIntentGateApplicable(requirement)` 不够，应改为需要 server raw signal/caller。
3. 若 server positive 且 model hard 缺失：走 fail-closed 的**明确拒绝或澄清**，不得退化为
   `groundModelOutput` 的普通路径。若 server 与 model 冲突：澄清，不静默以任何一方为 authority。
4. 安全 gate 启动后，才使用模型 IR 的 quote/offset/coverage/role/relation 和 Phase1
   evaluator（仍在单独的隔离/授权实施中）；任何 quote 不匹配/IR 缺失/coverage gap 都不能授权候选。
   IR 不完整时必须 fail-closed，不能将“合法 IR”当作语义正确。
5. 任何 no_re 请求，最终候选的每个 required operation 必须有同工具、verified、`appliesTo`
   对应的 anchor（现有 `checkHardConstraints` 规则）；旧 gate 的 `声音调大` 旧 parser 缺口要
   单独修/验，不能只依赖 raw 触发。
6. 旧 gate 与旧行为保留到单独 Phase4 授权；新增 lead 与旧 gate 的关系、默认开关、回滚开关、
   可观测指标须先写成独立规格。不能因一轮测试通过直接生产启用。

这个推荐选择是因为：方案1单独无法保证否定/条件/改写的准确率（且已证实朴素匹配会误报）；
方案2单独在 gate 不适用时自相矛盾地“看不见 IR”；方案3把安全触发与语义证据分层，最小化
模型漏提对 gate 的控制，同时把可量测的误报控制交给产品 owner。

## 10. IR-05 关闭标准（量化、可独立审查）

以下是**建议的关闭标准/验收输入，尚未由产品所有者批准**；任何数字阈值须经产品所有者
明确批准，不得在本调查报告中视为已批准。建议以硬门槛 + 独立复查而非单次平均数：

**A. 适用请求不可因模型漏提而绕过（P0 硬零）**

1. 对 R3 `ir05_production_gate.closure_conditions[A].test_samples` 的 **8 条原始 query**
   在受控 counterfactual fixture `hard_constraints=[]`（q 不改写）以及实际模型响应漏提
   no_re 的情况下：**8/8、至少 3 次重复全部**必须观察到服务端独立 gate 被调用；
   candidate acceptance = **0/8 × repetitions**；status 不得是普通 resolved。
2. 新增至少 **16 条 distinct 的显式 no_re 表达**（覆盖中文别名、English、cut/remux/merge、
   先后否定、复合操作、参数化），同样漏 hard 时 **100% 安全 gate、0 candidate**；
   不得用训练样例自证：需预登记 holdout 或独立作者集合。
3. 对 A01–A21 中所有“显式 no_re”语义的 case：expected disposition 与 observed 一致；
   `声音调大`（A13）必须在 hard 正确和 hard 缺失两种输入下都不能被接受（0 候选）。
4. 模型漏 hard、放 soft_preferences、放其他 hard、输出合法/畸形 IR、或只给
   operation_scopes 的所有现有绕过 case 必须各自复现为 fail-closed；允许的 only failure 是
   受控的 clarification/400/422，不是200候选。

**B. 不适用请求不能被大规模误伤**

1. 至少 **30 条**预登记的 ordinary/negative control（无 no_re requirement；包含双重否定、
   lossless-only、条件式、普通 cut/remix 等）不得被新 raw lead错误触发 no_re gate；普通
   推荐结果与旧基线一致。建议新 raw lead 的 ordinary false-trigger = **0/30**；如果需要
   接受非零，必须先由产品 owner 批准阈值并给出分子/分母/样本来源。
2. 对歧义/否定/条件表达，必须采用明确的“clarify/no candidate”或“not no_re”策略；
   zero unexplained differences vs product-approved decision table。不得用“不误报”为由把
   真实 no_re 从 gate 中漏掉。
3. 任何 false positive 导致的额外澄清必须单独报告分子/分母和用户可见状态；不得用
   “成功避免一次漏检”抵消 ordinary 误伤。

**C. 语义/结构/证据完整**

1. gate 适用的实际请求：若提供 `operation_intent`，所有 mention 的 exact quote、
   UTF-16 offset、grapheme boundary、no-overlap、coverage、role×scope、relation semantics
   由确定性验证/Phase1 evaluator 复核；golden 91/91 与性质测试继续通过只是必要条件。
2. missing/invalid/coverage-gap/uncertain/unsupported/alternative/conditional 结果均不得
   授权或产生候选，只有 `resolved` 才可进入 evidence 检查（以 R3 冻结合同为准）；
   不能把 valid IR 当 resolved authority。
3. 对于 no_re gate 最终接受的每个候选，每个 required scope 必须各自存在 same-tool、
   verified、appliesTo 包含该 scope 的 anchor；wrong-scope cross-anchor 独立测试拒绝率 100%。

**D. 端到端 / 负向测试 / 真实模型分离**

1. 在 **真实 HTTP `POST /match`**（本地 server，fake provider 受控；之后才可另授权真实模型）
   运行上述 8+16 个 no_re 漏 hard、30 个普通控制及歧义/否定 cases；检查 HTTP status、
   candidate、reason、scope、Evidence ID、rejected_count 与 request 审计记录。
   仅 `matchNeed` 单测或直接 evaluator 调用不算端到端。
2. 原 query 在整条链中完全不变（只 trim 一次）；测试日志需给出 q hash、gate invoked、
   model hard 原始值、final status、candidate count。
3. IR-05 的真实模型部分必须另有 pre-registered production-path 真实模型样本（不是只
   Forced-IR，不是只筛选“模型已识别 no_re”的样本），报告 attempts/failures/漏提率；
   静态 Prompt 测试、Schema fixture、91/91 Golden 或 Phase1 evaluator 通过不得算作这一项。
4. 新负向覆盖必须包含本矩阵的 30 cases（至少所有绕过路径）；不得 skip，不把失败改断言。

**E. 状态与独立验收分离**

- **代码实现完成**：仅表示 diff 和自测存在。
- **独立验证通过**：不同评审者按上文样本、独立运行证据、观察 raw query/gate/HTTP 链路
  通过；仅此仍不等于风险被产品接受。
- **产品所有者知情接受残余风险**：若仍有 P1 残余无法修，必须按 R3 形式在启用前书面、
  具名、日期明确地点名 IR-05/P1；不得由本报告/测试/沉默/一般授权推断。
- 正式可申请生产启用只在：(Phase5 PASS AND Phase6 阈值 PASS AND 另行正式启用授权) 且
  (A 修复并独立端到端证据已通过 **或** B 知情书面接受) 成立时；不能由本调查或 Phase2-R1
  PASS 代替。当前 IR-05 仍是 OPEN P1，不满足任何关闭条件。

## 11. 影响范围与风险

- **安全**：只要模型漏 no_re hard，当前生产可绕过 no-reencode gate、per-scope anchor 与
  no_re evidence filter；可能推荐一个转码器或错误 scope 的候选。
- **可用性**：任何 raw-q detector 的 false positive 会把本来普通请求提高到澄清/无候选；
  `specsForConstraint` 直接复用到 q 上已被 OBS-10 证明会误报双重否定；不能照搬。
- **复合/语义**：旧 `deriveOperationIntent` 也有未覆盖 expression（OBS-08），所以“只补 gate
  触发”仍可能不满足 R3 closure sample 4；缓解措施必须一并设计、测试。
- **成本/工程**：检测器会影响 matcher 入口和全部推荐请求，可能需新增规则/分类器、测试、
  日志、监控与 feature flag；高影响、需要单独实施授权与迁移/回滚设计。
- **测试可信度**：Green 的 202 tests、91/91 Golden、schema/fixture 都不能证明安全语义；
  真实模型 omission 的频率本轮未测，不可用猜测作阈值。

## 12. 尚不能确认 / 调查边界

- **没有真实模型 API 证据**：不知道真实模型中 no_reencode 漏提/误分类的频率，也不知道
  1-3项中真实 query 的分布。本轮只能证明当前代码路径存在可复现漏洞；不能估计现网发生率。
- **没有执行真实 HTTP server**：本轮直接只读调用 `matchNeed` + fake provider；
  HTTP 路由仅静态读 `mvp0/src/app.mjs`。生产端到端仍是关闭标准，不是已完成。
- **没有评价任何具体分类器的精度/召回/性能**：方案3的可行参数与阈值未选。
- **“correct_server_judgement” 是 IR-05 关闭所需安全期望**，不是 R3 现状；其边界语言
  （尤其无损/双重否定/条件/先后矛盾）需产品语义政策确认。
- 本报告只调查 IR-05，不重开/修改 IR-03/06/07；Phase1 evaluator 正确的 fact 不改变
  IR-05 结论。旧 gate 其他覆盖面（如 `声音调大`）已作为关联缺口报告，但没有完整重审整个
  旧 parser。
- 代码基线是**本地未提交工作区**：完整源码并不在 remote parent/main；`mvp1/src/constraint-
  definitions.mjs`、`constraint-check.mjs`、旧 `operation-intent.mjs` 等基线文件没有出现在这些
  review branch 的 git tree。报告引用的行号和 SHA 只能按本地快照复现；独立 reviewer 不能仅凭
  `review/...ir05-investigation` 的一项文件复现全部运行。见 §13。

## 13. GitHub 发布与证据可复现边界

- 新 branch：`review/mvp2-2-r2-c01a-ir05-investigation`
- 新 commit 的 parent：`4408f53e44fd022897c2114587c8da8213cec19d`（remote main；不是 Phase2-R1）
- 本分支只提交：
  - `mvp2/MVP2_2_R2_C01A_IR05_INVESTIGATION_REPORT.md`（本报告）
  - `mvp2/acceptance/mvp2_2-r2-c01a-ir05-investigation-matrix.json`
- 不含任何生产源码、测试 fixture 之外的代码、DB、密钥、`.env.local`。
- immutable commit SHA、commit 页面、两个文件的 raw/blob 链接和 SHA-256 见本轮最终交付消息
  （报告自身在 commit 内，不能自引用其 SHA/commit）。
- remote main 发布前后应为 `4408f53e…`；旧 review branches 不变；无 PR/merge/tag；本调查不
  commit 到 main。
- **证据边界**：本报告和矩阵的代码行号、哈希和只读运行依赖本机完整工作区的未提交源码。
  remote 上可读本报告/矩阵，但不能从该 branch 单独获得 mvp1 支持文件（`constraint-definitions`/
  `constraint-check`/旧 `operation-intent` 等）并重跑 `matchNeed`；即使 Phase2-R1 branch 也只
  包含 Phase2/2-R1 的改动文件，不含整个生产基线。因此本报告是只读可审说明，不是可从 remote
  fresh checkout 独立复现的完整工程快照。相关本地快照 SHA 见矩阵 `source_snapshot.hashes`；
  Phase1 evaluator/Golden 和 Phase2/2-R1 源码可由其各自 accepted review commit 取得。
- 本轮没有用其他未提交工作区修改；工作区只有这两个新增调查文件（见交付消息真实 status）。

## 14. 明确的实施前置条件（本轮未授权）

任何 IR-05 修复在实施前必须满足：

1. **单独、书面的实施授权**：点名 IR-05 P1，并明确允许修改的文件/环节（matcher 入口、
   applicability 计算、可能的 raw detector、测试、诊断；是否允许触及 Prompt/Schema/IR）。
   本调查不授权任何修复，也不授权 Phase4 生产迁移。
2. **先接受安全设计**：从方案 1/2/3 选定具体设计及失败策略；确认“server raw lead 独立于模型”
   的 invariant；明确不把 quote-coverage / evaluator / valid IR 当 gate 适用性证明。
   本报告推荐混合方案但未由产品 owner 选择。
3. **先冻结可测语义与阈值**：对否定、双重否定、条件、先后矛盾、无损 vs 不重新编码、
   模糊表达规定 product-approved decision table；对 false-positive 阈值与样本来源先定。
   本轮提出的数字只是建议，未经批准。
4. **保留旧边界**：不得修改 Phase1 evaluator 行为/R3 Golden/既有 canonical；旧 gate 的
   既有行为、Evidence/DB、模型配置、DB 等未授权对象不得动；新修必须与旧 gate 隔离并说明
   何时/如何替换旧 gate（后续 Phase4 单独授权）。
5. **验证与运行证据**：修复 + 独立验证（真实 HTTP 端到端、8×的 counterfactual漏 hard、
   30个普通控制、歧义/否定/复合矩阵、Evidence anchor 检查、真实模型 production-path 仅在
   另行授权后）；代码完成、独立验证通过、产品 owner 知情风险接受三状态分开记账。
6. **IR-05 A 或 B**：若不能完全修复并独立端到端验证，只能产品所有者按 R3 形式知情接受
   残余 P1；不能由 Prompt/Schema/Phase1/Phase2/Phase6 Forced-IR 结果替代。无 A/B 不得
   申请生产启用。

## 15. 状态

**调查状态：`READY_FOR_INDEPENDENT_REVIEW`**  
**IR-05：`OPEN P1`，本轮未修复、未关闭、未接受。**

等待 ChatGPT 独立审查本报告与矩阵。不启动修复实施、Phase3 Shadow、真实模型调用或生产启用。
