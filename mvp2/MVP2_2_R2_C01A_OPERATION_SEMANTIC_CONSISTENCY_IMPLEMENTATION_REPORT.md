# MAIsland Studio — MVP-2.2 R2-C-01A Operation Semantic Consistency Implementation Report

生成日期：2026-12-15（Asia/Shanghai）  
**最终状态：PASS**（A+C1+D 已按授权实施并验证；等待 Human 独立审查）

机器可读验收记录：[mvp2_2-r2-c01a-operation-semantic-consistency-implementation.json](acceptance/mvp2_2-r2-c01a-operation-semantic-consistency-implementation.json)。

**授权范围：** 仅实施经 Human 批准的 R2-C-01A A+C1+D；只改受控本地代码与测试。未实施 R2-C-02/R2-C-03，未改其他16项canonical或Excalidraw/VSCode多人协作逻辑，未改 DB/Evidence/anchor/Provider/模型配置/.env.local，未调用真实模型API，未commit/push/reset/clean/checkout/切分支/暂存。未引入新依赖、向量库或独立NLP服务。

**实施前基线：** HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`、branch `main`、工作区153条、staged 0；DB digest `9b78cf46…`、file sha `b23b8c3c…`、tools21/evidence89/linked84/verified89/candidate_events41/pending24/catalog84、integrity ok、FK0；R2-C-01的134条测试与I03 16条均通过。上述DB在实施和全部测试后逐字段未变（digest/file sha相同）。

## 1. 修改文件清单

| 文件 | 类型 | 说明 |
|---|---|---|
| `mvp1/src/operation-intent.mjs` | 新 | C1 raw-query 操作意图 gate：受控词表、歧义/否定/条件/未覆盖fail-closed、集合比较、clarification文案 |
| `mvp1/src/constraint-definitions.mjs` | 改 | no_reencode 的 Prompt rule/scope 文案改 `operation_scopes`；数组、全部操作、每scope证据、unknown+澄清 |
| `mvp1/src/prompt.mjs` | 改 | 输出示例和R2-C-01A规则改为array、列全/不遗漏、歧义不猜、rule7每scope证据 |
| `mvp1/src/match-output-schema.mjs` | 改 | `operation_scopes` 受控枚举数组 `minItems=1/maxItems=5`；保留旧 `operation_scope` 兼容字段 |
| `mvp1/src/output-validator.mjs` | 改 | 数组非空/枚举/去重/unknown-alone校验；no_reencode条件必填；旧单值归一化；双字段冲突拒绝 |
| `mvp1/src/constraint-check.mjs` | 改 | `operation_scopes` 的∀scope anchor检查；显式`missingScopes`；新增最终Evidence过滤helper |
| `mvp1/src/matcher.mjs` | 改 | 在`groundModelOutput`前调用raw-query gate；失败→needs_clarification/无候选；向checker传数组；最终evidence/reason过滤 |
| `mvp1/eval/run.mjs` | 改 | 第54行把`r.requirement.operation_scopes`传入`checkHardConstraints` context |
| `mvp1/tests/i03-hard-constraints.test.mjs` | 改 | CT-07/CT-08及I03 anchor的直接checker context迁为数组；原断言保留 |
| `mvp1/tests/match-output-schema.test.mjs` | 改 | 数组enum/缺失/空/非法/重复/unknown混用/双字段冲突/legacy归一化；新增1条测试（原文件共8条） |
| `mvp1/tests/r2c01-operation-scope.test.mjs` | 改 | 原17条矩阵迁到`operation_scopes`；missing改`INVALID_SHAPE`；原测过的anchor/KW/verified边界都保留 |
| `mvp1/tests/r2c01a-operation-semantics.test.mjs` | 新 | 20条A+C1+D回归：raw intent、双向错配、复合、全scope证据、混合过滤、schema/legacy、HTTP、16项兼容、E2E artifact重放 |

没有改数据库、Evidence、anchor、canonical 词表、Provider配置或`.env.local`；没有改旧历史 acceptance JSON（旧DeepSeek E2E artifact只读重放）。没有删除或弱化原有测试；旧134条在更新fixture后全部继续通过。新增20条新语义测试+1条schema测试，最终 **155条全部通过**。

## 2. `operation_scopes` 实现

- **字段：** `requirement.operation_scopes: string[]`。唯一枚举仍为 `OPERATION_SCOPES = ['cut_trim','remux','merge','other','unknown']`，由 `constraint-definitions.mjs` 导出；Prompt、JSON Schema、validator、checker/helper都引用/复用这个单一来源，没有第二个枚举。
- **数组规则：** 非空、元素必须string且在枚举中。**重复scope拒绝**（`validateOperationScopesValue`，明确选择拒绝而非静默去重），不是悄悄收起。`unknown`只能单个出现，不得与具体操作混用；`other`/`unknown` 无anchor，不能通过硬约束。
- **条件必填：** `hard_constraints` 经现有 `specsForConstraint` 归一后含 no_reencode（包括其别名）时，缺 `operation_scopes`/空/`null`/非法类型/非法枚举 → `INVALID_SHAPE`（HTTP层422）；仅在缺字段时加 `operation_scopes 必须...` 错误。没有no_reencode的普通请求不要求该字段，现有普通测试保持兼容。
- **复合：** `["cut_trim","merge"]` 合法；返回按 OPERATION_SCOPES 固定顺序规范化。集合比较不依赖顺序。
- **验证入口：** `validateModelShape` 是唯一进入 grounding 的模型输出校验；`output-validator.mjs:64-92` 完整处理以上。
- **Schema：** `match-output-schema.mjs:33-38` 添加数组 `items.enum`；不新增 `uniqueItems` 等手册声明 qwen 不支持的 keyword（已有回归保证）；去重等由服务端validator兜底。旧 `operation_scope` 作为兼容字段仍在 schema（仅用于读入归一化，见第6节）。 
- **checker：** `constraint-check.mjs:79-88`。不再找单个scope；`missingScopes = requiredScopes.filter(s => 没有任何 verified/同tool/同evidence_id 且 appliesTo 包含 s 的 anchor)`，只当 **每个 s** 都有证据才通过。少一个就 `operation_scope_mismatch` + `missingScopes`；完全无anchor则 `no_evidence`。未verified/错误工具/仅有词面还是不能过。

## 3. raw-query operation-intent gate（C1）

- 新纯模块 `mvp1/src/operation-intent.mjs`，**只接收 `validateNeed` 的原始trimmed query q**；不读取模型 `task`、`desired_outcome`、scenario、summary或改写文本。`matchNeed` 在 validateModelShape 成功后、`groundModelOutput` **之前**调用。只有当前 `hard_constraints` 经 `specsForConstraint` 命中 no_reencode 才启用（避免影响普通请求/旧E2E-17）。
- `deriveOperationIntent(q)`：NFKC+lowercase；去掉“不重新编码/不能转码/不想重新编码”等**否定型no_reencode短语**（避免把这些 `不` 误当操作否定）；再用封闭受控词表匹配 `cut_trim/remux/merge`（含中文常用动词与英文词界）。没有识别、出现否定/析取/条件/未覆盖动作 → `{kind:'ambiguous'}`。
- **否定**：操作cue前最近10字符的否定前缀（不/不要/不能/不是/禁止/别等）→ ambiguous；**析取/条件/不确定**（或/或者/还是/如果/的话/可能等）→ ambiguous；**词表未覆盖相关动作**（字幕/水印/调色/压缩/转码/格式转换等）→ ambiguous；**无具体操作**→ ambiguous。
- `evaluateOperationIntentGate(q, declaredScopes)` 用 `compareOperationScopes` 做**集合全等**：`missing`/`extra`都非空即失败。**不仅禁止缺失，也禁止模型多填未要求的操作**。失败时设置现有 `requirement.clarity='needs_clarification'`、`clarifying_question`（说明缺失/多出）与`candidates=[]`，`rejected_count`按模型候选数量计；不会调用checker，不把解析失败伪装成“证据不足”。证据缺一款仍由L3 checker负责；这是两类不同的失败。
- 原始 query 校验链路完整：`matchNeed` 只在门通过时调用 `groundModelOutput`。门失败时新gate不产生 accepted。模型生成task即使写了另一个操作，也不影响raw q判定（A3测试）。
- 词表只用于**操作完整性闸门**，不用于Evidence充分性：`deriveOperationIntent`不检查DB；硬约束通过仍必须经过canonical+verified+tool+Evidence-ID+anchor appliesTo。
- 对复杂/无法完整提取/只写“不重新编码”但无操作的输入，一律使用现有`needs_clarification`；不新增状态机。若模型原本就`clarity`非clear，不覆盖其澄清内容。 

## 4. 复合操作完整性验证

- 原 P1-02 的根因是单值 + 存在量词；现在 `operation_scopes` 表示完整集合、gate要求与raw query集合全等，checker对每个scope独立取anchor。
- 真实链路测试：query裁切+合并、模型只有cut_trim → L2 `operation_scope_incomplete`，clarification/no candidate；模型只有merge → 同样；模型`['cut_trim','merge']`且分别引cev6/cev7 → ACCEPTED；`['cut_trim','merge']`但只引cev6 → checkHardConstraints缺merge，候选被拒/无候选（`clarity`仍clear）。
- 具体测试 `R2C01A A4/A5/A6/A7/A8`；测试还验证scopes无序、缺任一/extra scope均不通过，`checkHardConstraints`直接返回`missingScopes`。
- 不引入逐操作型schema以外的复杂模型；无新表/新服务。 

## 5. 最终 Evidence 最小化（D）

- `filterEvidenceForOperationScopes(evidenceRows, requiredScopes)`（`constraint-check.mjs:115`）只针对 no_reencode anchors（有`appliesTo`）：若该anchor的`appliesTo`与任何一个必需scope都不相交，就从候选evidence中完全移除。其他canonical的Evidence/非anchor的通用支持不作修改；没有改DB或Evidence记录。
- `groundModelOutput`在 `checkHardConstraints` 通过后、构造 accepted 的瞬间调用（`matcher.mjs:51-54`），随后 `reason`、`evidence` 全部用**过滤后** rows（`map` 不再使用原始evidenceRows）。错误证据的 claim/quote 都不进入最终文本。
- 若一个scope只有错误anchor而无合格anchor，checker会在过滤前直接拒绝候选（A6/A7/A8）。过滤不会把缺失scope“洗”成一个通过。
- 端到端验证：cut + scope cut_trim + evidence `[cev2(remux),cev6(cut)]` → 候选保留，但最终evidence只有cev6，`reason`中含cev6.claim、不含cev2.claim/quote，序列化结果不含cev2 id；若compound缺merge证据→拒绝（A8）。真实DeepSeek R2C01-MERGE旧例中cev7+cev6的候选，新重放后仍在；正确positive证据保留。 
- 限制：机器可判定的适用性只针对`appliesTo` anchor；非anchor的通用相关性沿用原Prompt规则。模型自己`uncertainty`文字没有机器净化（本修复约束evidence/reason），列在残余风险。

## 6. 旧字段兼容策略

- 如果只有旧 `requirement.operation_scope`（值在枚举内）且没有`operation_scopes`：validator把它归一成 `[value]` 到 `requirement.operation_scopes`，不设置默认值。返回`requirement`只有canonical数组，不再以旧字段为权威。
- 如果两个字段都出现：必须是同一单值（`operation_scopes.length === 1 && operation_scopes[0] === operation_scope`）；不一致→`INVALID_SHAPE`。旧值不在枚举/类型错 → INVALID_SHAPE。
- **旧单值不能绕过raw gate**：归一的数组要照常经过 `evaluateOperationIntentGate(q, scopes)`；`legacy operation_scope=remux` 对裁切query → needs_clarification/no candidate（A12）。缺值不会被默认成remux/cut_trim。
- 旧 `1` 个scope的 cut/remux/merge 正例仍可接受；旧“不能转码”alias hard条件也仍触发`no_reencode`条件校验（alias`specsForConstraint`覆盖）。
- 有no_reencode但字段完全缺 / null / [] / 非法 / 重复 / `unknown`混合：INVALID_SHAPE 422，无候选。普通无no_reencode请求可省略scope。 
- 兼容测试：A10/A11/A12，以及schema测试的旧字段读入/冲突/归一化。

## 7. 测试覆盖及结果

**最终测试**
- `source scripts/env.sh && pnpm test` → **155/155 PASS**，fail0，skipped0，exit0（857.19ms）。
- `node --test mvp1/tests/r2c01a-operation-semantics.test.mjs` → **20/20 PASS**（250.48ms）。
- 旧 `r2c01-operation-scope.test.mjs` → **17/17 PASS**（149.31ms）。
- I03 `i03-hard-constraints.test.mjs` → **16/16 PASS**（85.51ms）。
- `match-output-schema.test.mjs` → **8/8 PASS**（含新增1条，共8条；67.18ms）。
- 旧134条全部保留/更新后继续通过；净增21条（新文件20+新增schema1）。没有删除或降低旧断言；CT-07/CT-08、旧anchor、schema与HTTP3条都仍通过。
- **HTTP fixture**：旧的3条（cut_trim+cev6展示；cut_trim+cev2不展示；非法scope 422）继续通过；新增A13（错scope→200 no candidate + clarification）与A14（完整compound[cut,merge]+两条anchor→200显示LosslessCut、两条证据）通过。全用实际`createRequestHandler→matchNeed`，fake provider，无外部请求。
- **matchNeed端到端**：A3/A4/A5/A6/A8/A9/A11/A12/A13/A14/A15/A18/A20都经`matchNeed`/HTTP，不仅checker。`checkHardConstraints`直接单测A7/A19验证∀scope证据与unknown/other/missing。
- **E2E-03/04/09回归**：A15验证三老query派生cut_trim后用cev6仍接受；A20读取旧DeepSeek E2E artifact，将旧`operation_scope`改为`operation_scopes:[...]`后经新链重放，3个case的候选工具与evidence ids全部与artifacts一致。原artifact未改写；本次未调用真实模型API。
- **其它16 canonical支持集与Excalidraw**：A16按此前独立审查的同一数据快照逐项断言16个support set，并逐项比对Excalidraw anchor，全部通过。17 vocab未变。
- **评测 runner**：`mvp1/eval/run.mjs:54` 已传 `{operation_scopes:r.requirement.operation_scopes||[]}`；A17断言源代码无旧无context调用，且新增上下文项存在于调用。 
- **mock eval smoke（不是质量指标）**：用临时复制runner+`MVP1_LLM_MODE=mock`运行22条（不调用API、不覆盖`mvp1/eval/latest-results.json`）；exit1、scored20只有6正确（确定性mock本来不是qwen质量）；scored need-22的1个hard violation在有无context下都为false，是mock自己推荐obsidian所致，不是context回归。原`latest-results.json` hash仍`bfaaaca6…`、generated_at仍2026-12-14T17:57:43Z。**没有真实qwen4-max更新分数可宣称**；固定集也无no_reencode条目；需另行授权做真实模型回归。

**业务场景对应（覆盖用户第9节1–25）：**
- 1-2 → A4；3-4 → A5；5 → A6；6 → A6/A7/A8；
- 7-10 → A2（并均经完整matchNeed检查）；11-12 → A8；13 → A6/A8；14 → A9/A18；
- 15-16 → A10；17 → A10（拒绝重复，policy已定）；18 → A12；19 → A11；
- 20-22 → A18/A9；23 → 更新后的CT-07/08 + A15/A20旧E2E与I03；24-25 → A16。
- 另外A1/A3/A7/A11/A16/A17/A19等为边界/兼容性支持。20个新增测试的完整名称见测试源。

## 8. 评测 runner 修复

- 唯一改动是在原第54行的 `checkHardConstraints(q.hard_constraints, c.evidence || [])` 加第三参数：`{ operation_scopes: r.requirement.operation_scopes || [] }`。
- 没有改`needs.json`的query、expected_outcome、acceptable_tool_ids或硬标签；没有为了通过而降低标准；没有生成新的质量结论。
- 测试A17为source-level回归（确认旧的没context调用已不存在）；全量155中其实验室夹具通过。 
- 真实模型固定推荐质量集本次**未重新运行**（无新增API授权；避免大量调用）。原`latest-results`保持原样（hash确认）；固定集没有no_reencode，不能评价本改动。以后加no_reencode固定条目时，context已正确传入，不再误计违规。

## 9. 其他 16 项 canonical 回归

- `CONSTRAINT_VOCABULARY` 17项/顺序未变；只有no_reencode的Prompt文案和anchor逻辑改用数组。
- A16 逐项比较16个 canonical 的tool支持集合与先前独立审查基线完全相同：免费17、开源17、跨平台3、macOS7、Windows8、Linux8、Android1、iOS1、Notebook1、Python1、SQL1、浏览器4、本地1、无需账号1、开放格式1、多人协作1。
- Excalidraw `multi_user_collaboration` anchors仍是 `ev-excalidraw-01/02`，逐项未改；其他I03 anchor无appliesTo。旧13词面匹配分支未改。
- 旧CT-I03 16条全部通过；旧R2C01 17条中scope assertions迁到数组后全部通过。 
- no_reencode之外约束仍不读取operation_scopes；其evidence/reason不经过D过滤（D only requiresNoReencode）；没有新增关键词fallback或默认行为。

## 10. 数据库与 Git 保护结果

- **DB**：实施前后逐表逐字段 digest 相同 `9b78cf46a552df1fb3d79e81571afc13175fbdbe48912cc59e56681359874b56`；文件sha `b23b8c3c1210c87a17cba53cb5432845b94092207da11df3a40666fbe080beef`；tools21、evidence89、linked84、verified89、candidate_events41、pending24、catalog84、integrity ok、FK0。没有写入/迁移/新增 Evidence/anchor；测试使用只读数据库或临时文件。
- **Git**：HEAD `98acba8a…`、branch `main`未变；staged0；未commit/push/reset/clean/checkout/切分支/暂存。实施前工作区153条→代码/测试后155条→交付后应157条（本次新增`operation-intent.mjs`与`r2c01a...test.mjs`，再加2个交付物）。原有4个tracked修改`.gitignore`、`04_DEVELOPMENT_STATUS.md`、`05_HANDOFF.md`、`package.json`原样保留；未新增staged。
- 只改12个代码/测试文件（10个既有、2个新）并加2个报告文件；`.env.local` mtime仍Dec 15 01:52:05 2026、size439；`mvp1/eval/latest-results.json`未覆盖（hash `bfaaaca6…`、generated_at仍2026-12-14）。未读/输出API Key；未修改Provider/config/模型配置。 
- 未自动启动R2-C-02/R2-C-03。

## 11. 残余风险

1. **C1是封闭词表，不是通用NLP**：未列出的同义词、复杂措辞会导致 needs_clarification（安全方向）而非推荐；真实用户表达的误澄清率未知，需要后续真实模型/真实请求采样评估；不能宣称覆盖所有语言。
2. **模型漏掉「不重新编码」hard token** 时gate不会触发；这是原有hard约束抽取的残余问题，不在本次范围。不得把本次修复表述成“所有模型遗漏都能自动修”。
3. **步骤特定约束/复合条件**：本方案对明确并列的多操作支持；若“不重新编码仅适用于某一步”的语义无法提取，会走澄清/拒绝，不自动证明部分步骤。后续如需逐步骤需要单独建模。
4. **D只过滤机器可判定的no_reencode anchor**：非anchorEvidence/模型uncertainty文本仍按原Prompt/模型行为；若产品要求全部证据仅与scope相关，需要另加evidence relevance策略或净化uncertainty。
5. **真实模型未回归**：Prompt/Schema已改，但没有调用真实 qwen4-max（按授权）；需另获授权做新prompt固定集/对抗集回归。旧20/20 qwen分数不算本改动后成绩。Mock smoke不能当质量证据（exit1、6/20只是mock自身差）。
6. **UI未展示operation_scopes**：结果JSON包含，HTML requirement面板仍只显示hard_constraints；用户可通过clarification知道出问题，但审计/可见性还有改进空间。
7. **历史E2E JSON保留旧单值字段**：未改写，只做离线迁移重放（A20）；未来比较须用新版本/新产物；不要把历史记录误读作R2C01A后的真实模型输出。

---

**最终状态：PASS — 授权范围内A+C1+D完成，155/155测试通过，I03 16/16，R2C01 17/17，新增20语义测试；DB/Evidence/其他16约束未变，Git保护符合要求。等待 Human 独立审查。** 
