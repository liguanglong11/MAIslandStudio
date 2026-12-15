# MAIsland Studio — R2-C-01A-R3 Phase 0-R3 定向规格补充与源码证据审计

日期：2026-12-15（Asia/Shanghai）  
**最终状态：`READY_FOR_INDEPENDENT_REVIEW`**

本轮只做 Phase 0-R3 的定向补充：修 GNA-09 字段一致性、明确 GNA-R5 的真实模型与结构刺激分离、补 attempt/valid response 统计规范、提供 Legacy 三层分类的本地真实源码审计证据。不是实现任务，不启动 Phase 1，不批准任何 Phase6 数值阈值、IR-05 风险或生产启用。

- [Phase 0-R3 Golden Matrix JSON](acceptance/mvp2_2-r2-c01a-phase0-r3-operation-intent-v1-golden-matrix.json)
- [Phase 0-R3 Legacy 源码审计证据](MVP2_2_R2_C01A_PHASE0_R3_LEGACY_SOURCE_AUDIT_EVIDENCE.md)
- 被修订的 R2：[R2 报告](MVP2_2_R2_C01A_PHASE0_R2_OPERATION_INTENT_V1_FREEZE_CANDIDATE.md) / [R2 JSON](acceptance/mvp2_2-r2-c01a-phase0-r2-operation-intent-v1-golden-matrix.json)

## 0. 范围、只读基线与证据边界

- 本轮起点 worktree **174**，staged 0，HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`，branch `main`；完成后 expected **177**（只新增上述三份 R3 文件）。R2 commit `b6ab3e3…`、parent/remote main `4408f53…` 与更早 review branches 未动。
- 只读读取当前本地源码/测试/规格；实际审计对象是**本地当前工作区**，不是假定的 GitHub main。`mvp1/src` 在当前本地 HEAD 中无 tracked 文件（untracked worktree source）；不能做 commit-level 源码比对。本地六份审计源码的 SHA-256 已写入 audit 文档 §0.1；R2 报告引用的行号与当前文件一致，未见版本漂移。
- 现有测试只读重跑：**168/168 PASS**；R1 定向 **13/13 PASS**。这是旧基线保留，不是新 evaluator/新模型语义通过。
- 本轮**没有修改生产源码、Prompt、Schema、Validator、Matcher、Checker、现有测试、DB、Evidence、canonical definitions、配置或 `.env.local`**；**没有调用真实模型 API**；未启动 Phase 1。

## 1. R2 审查问题逐项关闭情况

|审查项|R3 处理|状态|
|---|---|---|
|**A. GNA-09 `reason` 字段与唯一合同不一致**|将 GNA-09 改为 `reason_code=GATE_NOT_APPLICABLE`；全量扫描 exact key `reason`/authority 字段；把无关的 `phase3_shadow_acceptance.comparison_to_old_regex.reason` 说明字段改名 `rationale`；新增 `field_consistency_audit` 记录每处修订|**CLOSED in spec**|
|**B. GNA-R5  Stimulus / 来源 / 统计归属不清晰**|R5 从真实模型风险类别/真实30新query配额移出；建立独立 8-scenario×3=24 fixture replay 的受控结构刺激套件；明确其不是模型调用、不计入111/606；分别定义真实模型回归与结构刺激；GNA-01..15 逐项归属|**CLOSED in spec；not executed**|
|**C. attempt / valid response 未分离**|新增 `attempt_and_valid_response_accounting`: attempt record、失败分类、最多一次 transport retry、同 query/repetition slot 计数、aggregate 与 stop rules；606 有效响应下限**保持**|**CLOSED in spec**|
|**D. Legacy 三层分类缺独立源码证据**|新增 [独立源码审计证据](MVP2_2_R2_C01A_PHASE0_R3_LEGACY_SOURCE_AUDIT_EVIDENCE.md)：精确行号/最小摘录/实际行为/证据等级/L01–L18 映射/源码↔目标 gap；JSON `legacy_source_audit` 记录文档 SHA 与源码快照哈希|**COMPLETE_READ_ONLY_AUDIT**|

## 2. A：GNA-09 与唯一服务端输出合同一致性

唯一对象是 `requirement.operation_intent_resolution`；唯一 authority 字段是该对象内 `authoritative`；原因字段**统一为 `reason_code`**；状态为 `status`。model 输入 `operation_intent` 不等于 server final object；模型没有自报 status/authority。OUTPUT object/field 约定在 R1/R2 已冻结，本轮不改其语义。

### 2.1 一致性扫描与逐项修订位置

|检查|结果/处置|
|---|---|
|GNA-09 target 文本|**已修**：`status=not_applicable, reason_code=GATE_NOT_APPLICABLE, authoritative=false, required_scopes=[], excluded_scopes=[]`；JSON 路径 `gate_not_applicable_phase6_acceptance.required_metrics_and_pass_targets[id=GNA-09].target`|
|JSON 中 exact dict key `reason`|**已修并归零**：`phase3_shadow_acceptance.comparison_to_old_regex.reason` 改成 `rationale`（它只是解释文字，不应与合同字段混淆）；新增 `field_consistency_audit` 的两处 change rationale 用 `change_rationale`，不再存在 exact `reason` key|
|`reason_code` 正名|server samples（5状态）全用 `reason_code`；GNA expected `expected_reason_code` 和 `expected_operation_intent_resolution.reason_code` 均一致；`reason_code` by status表保持25值（见 §7）|
|`operation_scopes_authoritative` 等废弃 authority 字段|**无 active字段/对象键/active sample 使用**。JSON 中 6 处文字提及全部是 retired/prohibition/historical/audit说明（`server_output_contract.single_authority.retired`、`state_evaluation.scope_clearing.retired_ambiguous_flag`、`phase0_r1_revisions...`、`phase0_r3_revisions`/`field_consistency_audit`说明），不是可以输出的字段；唯一 authority 仍是 `operation_intent_resolution.authoritative`|
|model input 与 server output 混用|模型提交 `operation_intent` (version/mentions/relations)；服务端 result 是 `operation_intent_resolution`；JSON `server_output_contract.internal_objects` 保持此区分；GNA structural stimuli 的 `operation_intent` 是测试 patch，不是新服务端对象|
|GNA not_applicable输出|`expected_operation_intent_resolution`对象为 `{version:1,status:"not_applicable",reason_code:"GATE_NOT_APPLICABLE",authoritative:false,required_scopes:[],excluded_scopes:[]}`；`expected_operation_scopes:null` 表示新 gate 不改写旧路径——不是把它解释为`operation_scopes=[]`|

**记录：** `field_consistency_audit`（R3 JSON）保存了 FC-01..FC-06 检查与 2 处修订（GNA-09 target、phase3 explanation key rename）；旧 R2 报告/JSON 是历史文件，按边界未改；本轮 R3 新文件使用正确字段名。字符串语境中的英文 word "reason"（例如“reasoning”）不作为字段名；扫描以对象 key 与合同字段引用为准。

## 3. B：GNA-R5 — 真实模型与结构刺激严格分离

### 3.1 三类测试模式与响应来源

- **GNA 真实模型回归**：只使用**真实模型调用**。原始 query 保持 no-trigger，**不注入 no_reencode，不注入 operation_intent，不改写 query**；验证真实生产请求在无触发条件时旧路径保持。只统计真实有效模型响应的111 valid/36 distinct。真实模型自然输出是否出现 operation_intent **不作要求、不作假设**；不得用其来声称 R5 field-present 已验证。
- **GNA 结构刺激测试（GNA-R5）**：使用**受控服务器端 post-parse fixture**（不是真实模型响应），patch冻结/受控的 requirement fields；原始 query 仍保持 no-trigger。8个场景×3 replay=**24 fixture replays**。专门验证字段存在时新 gate 不被调用。**不计入111 valid，也不计入606**；不是 model attempts。 
- **Forced-IR semantic**：既不是 GNA真实模型样本，也不是 structural fixture；不得计入 GNA。

JSON顶层 `gna_structural_stimulus_cases` 的每个对象明确：`stimulus_origin:"CONTROLLED_SERVER_OUTPUT_FIXTURE_NOT_A_REAL_MODEL_RESPONSE"`、`not_a_real_model_response:true`、`counted_toward_gna_111:false`、`counted_in_real_model_valid_responses:false`、`evaluation_status:"PREPARED_NOT_EXECUTED_STRUCTURAL_FIXTURE"`。其 `base_query` 是 `不要只裁切，还要合并。`（无 no_reencode 触发），`query_unchanged_by_stimulus:true`。**不是伪称真实模型自然行为**。

### 3.2 R5 实际如何被测（不是一句声明）

|场景|受控 stimulus patch（加到基础模型响应）|至少覆盖|
|---|---|---|
|GNA-S01|合法 v1 `operation_intent`（M06参考IR：cut+merge/all_of）|合法 operation_intent|
|GNA-S02|合法 legacy `operation_scope:"cut_trim"`|合法 legacy scalar|
|GNA-S03|合法 legacy `operation_scopes:["cut_trim"]`|合法 legacy array|
|GNA-S04|scalar `cut_trim` + array `["cut_trim"]`（一致）|两字段同时、合法结构|
|GNA-S05|scalar `cut_trim` + array `["remux"]`（相互矛盾）|矛盾组合|
|GNA-S06|legal operation_intent + both legacy fields (cut scalar+cut array)|多字段同时出现（legacy对齐但与IR不一致）|
|GNA-S07|legal operation_intent + scalar cut + array remux|全部出现且矛盾|
|GNA-S08|malformed `operation_intent` + legal legacy array|额外稳健性：坏的可选字段被忽略|

每个场景期望：`expected_gate_applicable=false`、`expected_gate_evaluator_invoked=false`、`expected_operation_intent_required=false`、`expected_authority_granted=false`、与 gate-disabled control 的 user-visible 结果一致（若旧 path 本身报 shape conflict，则保持那个 error，不是新 gate outcome）、无 candidate/scope/reason/Evidence 变更、无 evaluator/new-hook异常。结构刺激套件的 24 次 replay 是单独的 fixture coverage 计数，**不是 model attempts/valid responses**。8场景×3的 coverage 数值属于本轮新增提案，`PROPOSED_NEW_COVERAGE_MINIMUM_REQUIRES_PRODUCT_OWNER_APPROVAL`；未执行。

GNA-R5 从真实模型配额移除：真实模型风险类别改为 **GNA-R1..GNA-R4 四类**（每类至少6个新 distinct query；原总30个新query、90 heldout valid、111 valid/36 distinct **均不变**）。30中剩余的6个只可在R1..R4内分配；R5不再用30 query配额，改由上述8×3结构套件覆盖。`phase6_sample_budget.gate_not_applicable` 记明 structural suite=24、非model attempts、非606。

### 3.3 GNA-01..GNA-15 测试归属

JSON `gna_invariant_test_attribution` 逐项给出每项的 `test_attribution`（真实模型/结构刺激/服务端代码级）、输入、预期、观测指标、失败条件。**15项都需要真实模型与结构刺激共同验证**（其中9项还列为服务端代码级不变量/instrumentation；代码级证明不能替代运行时证据）；`joint_verification_required:true` 全部15项。归属、差异如下：
- **真实模型回归**（all 15）：自然 no-trigger model responses，仅 valid responses111，验证 route/no-gate/旧路径。
- **结构刺激**（all 15）：S01–S08 所测 field-present场景，验证存在 fields 时也不误调用/无authority/旧路径保持。
- **服务端代码级不变量**（同时列：GNA-02,03,04,08,09,10,11,12,13）：call-spy/instrumentation/静态路径证明（如 evaluator invocation=0、missing intent不INVALID、authority来源）；只是补充，不替代运行时验证。
- 每项具体输入/预期/观测/失败见 JSON；关键例子：GNA-08 由结构 S01–S08（字段存在）与真实模型共同验证 wrong_gate_invocation=0；GNA-09 由真实模型和结构 stimulus 共同验证 authority=0（结构场景是 present fields 的真正触发覆盖）；GNA-14 同时用真实模型3 repeats与结构3 replays验证稳定性； GNA-05/06/07/11/15 用 gate-disabled 同响应配对 replay 比较 old path。

**R5是否真被测试**：是（在规格层）：`gate_not_applicable_phase6_acceptance.r5_test_obligation` 明确 R5 的 field presence只由 S01–S08 验证，不由真实模型自然输出假设、不算 Forced-IR、不靠重复core；`gna_structural_stimulus_suite.required_scenarios_covered` 给出合法IR、scalar、array、simultaneous、contradictory 的映射。**未执行**（没有运行 fixture 测试或真实模型）。

## 4. C：Request attempts 与 valid responses 的记账规范

新增顶层 `attempt_and_valid_response_accounting`（三个模式适用）。要点：

1. **attempt 记录**：每个实际请求有 `attempt_id/mode/test_identity/query_id或q hash/repetition_index 1..3/attempt_index 1|2/retry_of_attempt_id/provider配置/started_at/finished_at/outcome/error_type/http_status/valid_response(bool)/pass_semantic_or_invariant/...`。失败记录**保留**。
2. **outcome分类**：`VALID_RESPONSE`、`TIMEOUT`、`TRANSPORT_ERROR`、`HTTP_5XX`、`INVALID_JSON`、`INVALID_MODEL_SHAPE`、`EVALUATOR_EXCEPTION`、`UNEXPECTED_GATE_OR_ROUTING`。valid-response是“transport成功且该mode的shape/admissibility通过”；**semantic判错仍是valid response（计准确率分母并判失败）**。GNA valid不要求 operation_intent；缺失它是正常。
3. **重试**：仅 TIMEOUT/TRANSPORT_ERROR/HTTP_5XX 可重试，每个 planned repetition 最多 retry **1** 次，即最多2 attempts；`INVALID_JSON/INVALID_MODEL_SHAPE/语义错误/EVALUATOR_EXCEPTION/UNEXPECTED_GATE_OR_ROUTING` 不重试。不能为“钓更好语义答案”重试。
4. **同query重试/重复**：3个 planned repetition是3个独立fresh call；一次成功 retry 只填**同一个** repetition slot，不算第4个 repetition、不能把同一slot两attempt的valid各算1次。每个slot最多1个valid response；`valid_repeat_count` = 有valid response的不同slot数；全3/3才算全通过。
5. **无法完成**：若一个planned repetition经过允许的 retry后仍无 valid response，该slot记 empty/incomplete；不静默替换、不把2当3；mode必须 fresh full rerun才能重评。
6. **聚合**：`request_attempts_total`计所有实际attempts（含失败、timeout/transport/5xx、结构化失败、重试）；`valid_responses_total`只计 mode-valid；`failure_attempts_total=attempts-valid`；另报 retry_attempts、各outcome计数、non_success_rate=失败/attempts、valid_rate=valid/attempts。**attempts不能充当valid**。例：3个slot各 timeout+retry成功 => attempts=6、valid=3；可满足3 valid样本，但3个timeout保留在失败/retry报告。
7. **停止**：任何mode P0立即停止；P1失败阻塞并fresh full rerun；允许retry后必需repetition仍无效→mode incomplete；既有non-success>5%提案阈值仍待product owner批准；不能通过增加attempts修补valid不足。
8. **跨模式**：Forced-IR、Production-path、Gate-not-applicable的 attempts、valid、accuracy/invariant分母完全分开，不能借用。结构fixture replay不是model attempt，不进任何model attempts/valid。

**R2 已定有效响应最低数没有降低：** core 336（168+147+21），held-out 270（90×3），**total606**；按mode 258/237/111、GNA distinct36。R3只把attempts与valid分开；新增的结构stimulus24次replay是额外、不计入606。 

## 5. Phase 6 统计与门槛（R3）

- Forced-IR 核心 168，Production 核心147，GNA核心21 → **core336**；heldout Forced90+Production90+GNA90=270（30+30+30新query×3）→ **total606**。
- GNA真实模型：7 core identities(6 distinct query)×3=21 + 30 new distinct query×3=90 = **111 valid /36 distinct /37 identities**。真实模型风险类别 **GNA-R1..GNA-R4四类**，每类至少6新distinct、18 heldout valid；30 total new queries中的余6个在R1..R4分配。**GNA-R5不是真实模型类别**：只由8 scenarios×3=24 structural fixture replays覆盖，非model attempts/valid，**不计606**。
- **不适用** IR语义准确率指标：quote/offset/coverage/role/scope/relation/status accuracy、MS01–MS06 semantic probes不用于GNA。它们仅用于Forced-IR/Production。GNA用all-pass不变量。
- 原有的 Phase3/Forced-IR/Production accuracy阈值、Phase3 shadow标准未改；GNA独立acceptance仍引用 `gate_not_applicable_phase6_acceptance`。
- 新 8×3 structural coverage与任何新数值仍属于 **提案，需产品所有者批准**；硬零安全不变量来自合同，不能用批准豁免。本轮没有批准任何阈值。

## 6. D：Legacy 三层分类的源码审计（详见审计文件）

审计证据文档：[MVP2_2_R2_C01A_PHASE0_R3_LEGACY_SOURCE_AUDIT_EVIDENCE.md](MVP2_2_R2_C01A_PHASE0_R3_LEGACY_SOURCE_AUDIT_EVIDENCE.md)。其中逐项给出仓库相对路径、函数/常量、精确行号、最小摘录、实际行为、对应L01–L18、证据等级（SRC-D/RUN/DOC/UNKNOWN）、源码与R2/R3目标差异。摘要：

- `mvp1/src/constraint-definitions.mjs:18` `OPERATION_SCOPES = ["cut_trim","remux","merge","other","unknown"]`。
- `mvp1/src/operation-intent.mjs:171-190` `validateOperationScopesValue`：非数组/空/超5拒绝；元素必须属于5值；重复拒绝；unknown只能单独；返回按OPERATION_SCOPES.filter的canonical顺序。只读RUN：`["unknown"]`, `["other"]`, `["other","cut_trim"]`, canonical `["merge","cut_trim"]`均ok；`["unknown","cut_trim"]`、`[]`、重复均not ok。
- `output-validator.mjs:70-85`：scalar需为非空string且 trim后属于同一含other/unknown的5值表；有scalar无array时line83归一成`operation_scopes`；两者都有时line84-85严格单元素相等，否则当前push“冲突”导致 INVALID_SHAPE。
- `output-validator.mjs:91-93`：hard no_reencode 且旧operation_scope(s)都缺时当前会报错；当前没有operation_intent可替代。
- `matcher.mjs:93-111`：旧gate只由 clarity clear + 模型hard_constraints解析出no_reencode触发（94-98）；否则直接groundModelOutput。`matcher.mjs:24-69` ground先检证据存在/同tool/verified，并由`constraint-check.mjs:68-89`逐scope独立anchor；`matcher.mjs:113-120`只 clear 才展示accepted。目前没有 `operation_intent_resolution`/新authority。
- `validateModelShape` 对 requirement 额外字段忽略：`REQ_KEYS`只定义在line23、无其他引用；line51-53说明extra prose fields ignored。只读RUN：额外 `operation_intent` -> ok:true但被丢弃，无gate读取。Provider strict schema `match-output-schema.mjs:19-44` 的requirement `additionalProperties:false`、无 `operation_intent`，所以R5结构刺激是 server post-parse 受控 fixture，**不是 provider-schema-valid 真实响应**。 
- 当前旧路径在scalar缺失时把legacy scalar合成 `operation_scopes`，matcher98和checkHardConstraints用它；没有新IR可“绕”。这就是实现 gap：**audit AUD-GAP-01..06**（当前无IR/新输出、scalar-array conflict current INVALID vs R2 target needs、legacy reason未实现、legacy仍做旧scope authority、provider schema无IR等）。

**L01/L02 结论：** `unknown`、`other` 是**旧enum合法值（源码+只读运行直接证明）**，不是enum非法；但它们不能出现在合法IR的supported scope中，因此按R2/R3目标与IR派生集合比对为 `needs_clarification / SCOPE_PROJECTION_MISMATCH`（无ground/无Evidence/候选清空/scopes[]）。**L01/L02预期不改**；没有为通过而放宽门禁。L05b/L05c/L14/L16的source方向一致（空串enum非法、空数组shape非法、unknown mixed shape非法、bogus enum非法）；**R3未改L预期**；当前代码具体新reason代码尚未实现，只记审计gap。

完整逐项L01–L18的证据映射、read-only运行结果和差距表见审计文件 §3–§4；JSON `legacy_source_audit` 记录文档SHA256、6份本地源码SHA256、snapshot (HEAD/untracked)、`source_gap_ids` 和 conclusion；没有选择性地忽略不一致。审计对“直接源码证明/只读运行/仅文档声称/无法确认”逐项分类；没有声称新 evaluator 或模型语义已经验证。

## 7. 完整 reason_code ↔ status（25，R3保持）

- resolved: `RESOLVED`
- needs_clarification: `COVERAGE_GAP`, `ALTERNATIVE_UNRESOLVED`, `CONDITIONAL_UNRESOLVED`, `UNRESOLVED_RELATION`, `UNCERTAIN_OPERATION`, `POLARITY_CONFLICT`, `NO_REQUIRED_OPERATION`, `RELATION_REQUIRED_FOR_MULTI_REQUIRED`, `SCOPE_PROJECTION_MISMATCH`
- unsupported: `UNSUPPORTED_OPERATION`
- invalid: `INTENT_SHAPE_INVALID`, `OPERATION_INTENT_MISSING`, `EMPTY_MENTIONS`, `QUOTE_MISMATCH`, `OFFSET_BOUNDARY_INVALID`, `MENTION_OVERLAP`, `ROLE_SCOPE_INVALID`, `RELATION_MEMBER_INVALID`, `RELATION_MEMBERSHIP_INVALID`, `DUPLICATE_SCOPE_PROJECTION`, `LEGACY_FIELD_TYPE_INVALID`, `LEGACY_FIELD_ENUM_INVALID`, `LEGACY_FIELD_SHAPE_INVALID`
- not_applicable: `GATE_NOT_APPLICABLE`

`server_output_contract.reason_codes_by_status`、`reason_codes`与所有91 deterministic expected一致；R3 A项只修字段名，不改语义/reason集合。

## 8. 兼容性、风险追踪与未解决

- 保留不变：IR v1、quote/offset/coverage、role/scope/relation、state/priority、operation_intent_resolution单一对象/唯一authority、5 state样例、50+6 mode identities(112)、44P/6G/5PP/1GP、R1/R2 91 deterministic/6 evidence gate/50 semantic/6 probes/18 L、209 golden objects、22/22 categories、606 valid minimum。
- R3新增：8 structural stimulus fixtures（独立，不是新的 golden case object? Actually they are separate array not total209）与24 fixture replays；GNA-01..15 attribution；attempt accounting；field/source audit journal。
- IR-03 P2：未修，原追踪保留。**IR-05 P1：未修、未接受，仍是独立生产启用前置**（修复+独立E2E或产品所有者知情书面P1接受；Phase5/Phase6 Forced-IR不能代关）。IR-06/07 P2：未修，原追踪保留。**R3**没有为这些风险做任何生产行为改动。
- 未解决：R3字段/刺激/统计仍是规格与fixture计划，尚未执行；无真实模型证据；新 evaluator/新输出不在源码（AUD-GAP-01..06）；`current_code_gap_register` 的旧实现差异仍在；GNA structuring 8×3阈值和所有数值阈值需产品所有批准；IR-05、03、06、07 未关闭；audit不能证明远程源码commit一致性（本地源码 untracked HEAD）。
- 源码事实差异未转化为放宽：L01/L02 etc target保持；不修改旧代码来迎合 fixture；不把old code当new contract通过证据。

## 9. 本轮结构自检与状态

- JSON `jq empty` PASS；`assessment_status`/`conclusion.status` = **READY_FOR_INDEPENDENT_REVIEW**。
- 原91 deterministic状态 resolved29/needs25/unsupported16/invalid20/not_applicable1；总golden objects209；加上8 structural stimuli（不同IDs）；`case/probe`IDs 209 unique；stimulus IDs8 unique；22/22类别resolve；L01–L18 18个 `legacy_validation_result`存在及truth table16行一致。
- GNA: 4 real-model categories + 15 metrics +15 attribution; structural stimuli8×3=24; attempt accounting present; one mode budgets=606; GNA111 (21+90), distinct36 (6+30); structural not counted.
- 全部 status/reason legal (25), no active exact `reason` key; 6 textual `operation_scopes_authoritative` occurrences are retirement/historical only; 0 active authority field.
- existing tests read-only **168/168**; R1-specific **13/13**; no model API; no DB/code changes.
- 报告、JSON、audit three files consistent; old R2/Phase0/prior review branches not changed; only three new files for publication.

**最终状态：`READY_FOR_INDEPENDENT_REVIEW`。** 等待 ChatGPT 直接读取三份 GitHub raw 文件独立审查；本轮完成后停止，不启动 Phase1，不批准阈值/IR-05/生产启用。

## 10. SHA-256

- JSON canonical self-excluding digest（移除顶层 `deliverables_sha256` 后，按key排序、compact UTF-8、ensure_ascii=False）：`b25de9018e6b3afdd921c9abd4e6a175717264b4cd47091429060ab3d02e9e5d`
- 三份文件实际 SHA-256 与 JSON `deliverables_sha256` 在最终交付消息给出；文件不能自含其最终字节哈希。
