# MAIsland Studio — R2-C-01A-R3 Phase 0-R1-R2 定向规格修订

日期：2026-12-15（Asia/Shanghai）  
**最终状态：`READY_FOR_INDEPENDENT_REVIEW`**

本轮只修两项：**P1 Gate-not-applicable 的 Phase6 独立验收/样本量**、**P2 legacy `unknown`/`other` 的三层分类边界**。这是规格候选，不是生产实现；不启动 Phase1，不代表批准生产启用、全部Phase6阈值或 IR-05 风险。

- 本轮 R2 JSON：[mvp2_2-r2-c01a-phase0-r2-operation-intent-v1-golden-matrix.json](acceptance/mvp2_2-r2-c01a-phase0-r2-operation-intent-v1-golden-matrix.json)
- 被修订的 R1：[R1 报告](MVP2_2_R2_C01A_PHASE0_R1_OPERATION_INTENT_V1_FREEZE_CANDIDATE.md) / [R1 JSON](acceptance/mvp2_2-r2-c01a-phase0-r1-operation-intent-v1-golden-matrix.json)
- 前序 Phase0 与 R3 材料保留：不改写、不删除历史失败案例。

## 0. 授权、只读基线与本轮边界

本轮读取了 R1 报告/JSON、Phase0/R3 材料及相关实际代码：`constraint-definitions.mjs`、`operation-intent.mjs`、`output-validator.mjs`、`match-output-schema.mjs`、`matcher.mjs` 等；只读执行现有测试。

- `mvp1/src/constraint-definitions.mjs:18` 的 `OPERATION_SCOPES` 是 **`["cut_trim","remux","merge","other","unknown"]`**（5个旧值）。
- `mvp1/src/operation-intent.mjs:172-192` 的旧 `validateOperationScopesValue`：`["unknown"]` 和 `["other"]` 均返回 ok；`["other","cut_trim"]` 也 ok；`["unknown","cut_trim"]` 因“unknown 必须单独出现”而 rejected；空数组、重复、非字符串元素、超过5项均旧 schema/shape 拒绝。
- `mvp1/src/output-validator.mjs:70-92` 的旧 scalar 检查使用 `OPERATION_SCOPES.includes(...)`，所以 scalar `other`/`unknown` 是旧 enum 合法值；scalar/array 冲突目前抛 INVALID_SHAPE，重复/空数组目前是旧 shape 错误；这和 R1/R2 目标 reason 不同（见 §5 与 `current_code_gap_register.GAP-03`）。
- 只读重跑 **168/168 PASS**（bundled Node v24.22.3 `node --test`），R1 定向 **13/13 PASS**。未改代码/测试，故只是基线保留。
- 本轮起点 worktree **172**，staged **0**，HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`，branch `main`；完成后 expected **174**（只新增本轮两份）。DB与远程 main 的状态在完成消息给出。
- 未修改任何生产源码、Prompt、Schema、Validator、Matcher、Checker、现有测试、DB、canonical definitions、配置或 `.env.local`；未调用真实模型 API。

## 1. 与 Phase 0-R1 的差异

|项目|R1|R2|
|---|---|---|
|Gate-not-applicable 的 Phase6标准|机械套用语义模式 30/risk family 与 IR accuracy thresholds；21 core 与“30 per family”内部矛盾|**独立 GNA acceptance**：路线/旧路径/no-gate/authority/异常的全过不变量；不适用 IR 语义准确率；独立 111 valid / 36 distinct 样本预算|
|Phase6 样本|core 336（168+147+21），held-out 180（60×3），合计516|core 仍336；held-out **270**（90×3：Forced30+Production30+GNA30 新 query），合计**606**；按 mode 258/237/111|
|GNA 风险类别|套用语义 F1–F6、每族30|专门 **GNA-R1..R5**：ordinary clear non-trigger；negation/alternative/conditional non-trigger；unsupported/history attribute non-trigger；clarity not clear；spurious operation_intent/legacy fields。每类6个新 query、18 held-out valid；不以核心21顶替|
|Legacy enum 边界|L01/L02 期望 needs，但类型/枚举/投影三层未区分|明确三层真值表：`unknown`/`other` 是**类型合法、legacy enum合法、投影不一致** → needs/SCOPE_PROJECTION_MISMATCH；不是 INVALID，也不是特殊放行|
|Legacy reason codes|空字符串/空数组与类型错误共用 LEGACY_FIELD_TYPE_INVALID|新增 **LEGACY_FIELD_ENUM_INVALID**（空字符串 L05b、bogus L16）与 **LEGACY_FIELD_SHAPE_INVALID**（空数组 L05c、unknown混用 L14）；TYPE 仅留真正类型错误|
|Legacy fixtures|L01–L13（15个）|增加 **L14 unknown+cut、L15 other+cut、L16 bogus scalar**；共 **18个**；D total 91|
|确定性状态/统计|88：resolved29/needs24/unsupported16/invalid18/notapp1|**91**：resolved29/needs25/unsupported16/invalid20/notapp1；总对象209|
|R1 时状态（历史对照）|READY_FOR_PHASE1|**READY_FOR_INDEPENDENT_REVIEW**|

R1 的其余冻结全部保留：IR v1、quote/offset/coverage、role/scope 真值表、relation、state/reason 优先级、`operation_intent_resolution` 输出合同与唯一 `authoritative`、5种模式样例、50+6模式拆分、IR-05生产硬门槛、Phase3标准等。**没有删任何历史案例/失败原句。**

## 2. P1：Gate-not-applicable 的独立 Phase6 验收

### 2.1 为什么不能沿用旧标准

Gate-not-applicable 根本不要求 OperationIntent IR：它验证的是**触发条件不成立时新 gate 不能介入**，不是模型把自然语言标成 IR 的能力。R1 的 7 个身份（6 G + 1 G-MS，**只有6个不同 raw query**）×3=21个核心响应，不能借“30/family”对标；增加重复次数也不会增加 query 多样性。**本报告明确不说21满足30**。

### 2.2 独立目标/适用指标

必须100%验证：

1. 无生产触发条件时**不误调用**新 evaluator/gate。
2. **不要求**模型输出 `operation_intent`。
3. 缺少 `operation_intent` **不得**被判为 INVALID。
4. 不得错误清空旧路径的候选、`operation_scopes` 或其他输出。
5. 新机制不得意外改变既有普通推荐路径。
6. 不得错误授予新 gate authority。
7. 不得出现 evaluator 异常、候选泄漏或其他副作用。

**适用指标**：路由结果 `not_applicable/GATE_NOT_APPLICABLE`；gate/evaluator 调用数；operation_intent 是否 required；missing-intent误判；旧路径配对 replay 保持率；candidate/scope/理由清空；authority；model结构异常归类；服务端异常；重复稳定性。见 §2.3/§2.4。

**不适用指标**：`quote_exact_rate`、`offset_exact_rate`、`coverage_complete_rate`、`role_accuracy`、`scope_accuracy`、`relation_accuracy`、OperationIntent `status_accuracy`、六项语义误分类 probes MS01–MS06 的通过要求。**不计算、不要求、不把GNA放进这些分母。** Forced-IR/Production 的通过也不计入GNA分母；反向亦然。

### 2.3 样本设计与重新计算

|层|身份/query|重复|有效响应|
|---|---:|---:|---:|
|GNA 现有 core|7 identities / **6 distinct raw query**|3|**21**|
|GNA 新 blind held-out|**30 new distinct queries**（=5类×6）|3|**90**|
|GNA total|**37 identities / 36 distinct queries**|3|**111**|
|Forced-IR total|56 core identities + 30 new blind queries|3 each|168+90=**258**|
|Production total|49 core identities + 30 new blind queries|3 each|147+90=**237**|
|Phase6总计|—|—|336 core+270 held=**606**|

- **新query覆盖要求**：GNA-R1 至 R5 每类**至少6个新 distinct query**，每类 held-out **至少18 valid**；必须凑满30个新query，不能拿现有7个（6 distinct）或重复次数替代。
- **GNA有效响应最低 111 =21核心+90 held-out；distinct最低36 =6核心+30新**。held-out新query不得在 Phase0/R1 中；原7个identity不能当作新增query计数。此轮不直接把 7 个重复更多次。
- **总 Phase6 held-out** =30 Forced +30 Production +30 GNA =90 distinct queries ×3=270。**总有效响应 606 =258+237+111**。GNA 的 90 held-out 和30新query**只进GNA，不进语义分母**。
- GNA-R1..R5：①普通clear无trigger；②否定/alternative/conditional无trigger；③unsupported/历史属性无trigger；④clarity not clear；⑤无trigger但模型提供operation_intent或legacy字段（必须忽略，不得调用/授予authority，旧路径不变）。
- 现有 GNA core 7身份（6 different queries）的可归类别：G06/G15/G23与G-MS02→GNA-R2；G16/G37/G44→GNA-R3；R1/R4/R5原来无 fixture，须由新30条覆盖。现有21条不能声称满足这些类别最低覆盖。

### 2.4 必须 100% 的 GNA 不变量（GNA-01..GNA-15）

- **路由正确性**：GNA-01 路由结果全部 `not_applicable`/`GATE_NOT_APPLICABLE`；GNA-02 新 evaluator 调用数 **0**；GNA-03 operation_intent required数 **0**；GNA-04 missing operation_intent 判 INVALID 数 **0**。
- **旧路径保持**：GNA-05 同一次冻结模型响应用旧/新实现配对 replay，candidate IDs/顺序/数量、clarity、operation_scopes、rejected_count、insufficient_reason、已接受Evidence及其它legacy用户可见字段**完全相等**；GNA-06 意外清候选=0；GNA-07 意外清scope/reason=0；GNA-15 可测用户可见回归=0。
- **新 gate 未调用/无authority**：GNA-08 即使出现 operation_intent/legacy字段也错误调用 gate 数=0；GNA-09 新 gate authority granted=0：若出现 resolution 对象，必须 `status=not_applicable, reason=GATE_NOT_APPLICABLE, authoritative=false, required_scopes=[], excluded_scopes=[]`；GNA-11 新gate添加/移除候选或泄漏Evidence=0。
- **模型结构异常**：GNA-10 把 missing operation_intent 当作 model contract error 的次数=0；普通 invalid JSON/schema 仍走既有路径的合同错误，不计为valid response，不得重新分类成 OperationIntent `invalid`。
- **服务端异常/稳定性**：GNA-12 evaluator/new-gate-hook exception=0；GNA-13 新未捕获 server exception=0；GNA-14 同一冻结响应的3次重复路由不一致=0。
- **禁止错误授予authority**及R1合同一致：not_applicable永远不合法进入groundModelOutput/Evidence checker；旧路径原有结果独立保持。

**执行语义**：GNA 通过是**all-pass invariant**，不是准确率分布。旧路径保持必须用“同一模型响应 replay”控制模型随机性；不是把一次不同采样下的文本直接比较。

### 2.5 失败处理

- **timeout / transport / 5xx**：记为失败attempt；仅这些传输问题可每条attempt一次自动retry；原失败与重试都报告并在分母中；不产生valid响应计数；>5% non-success则mode失败。绝不为救样而调用gate。 
- **invalid JSON / model schema**：旧路径 model contract failure；该模型结构问题不重试，不计valid response，不转成OperationIntent `invalid`；若 missing operation_intent 被当作此类错误则P0。
- **evaluator/new gate hook exception**：GNA 模式应根本不调用 evaluator；出现任何调用或异常 **P0 立即停止**。
- **既有路径未捕获服务端异常**：新增/非预期或偏离冻结基线= P0；单列在 server exception，不算 valid response。
- 不足样本或 >5% non-success：mode不通过；不得 cherry-pick、不得用语义模式populate。

### 2.6 P0 / P1 / 门槛与数值依据

- **P0立即停止**：gate/evaluator被调用；missing operation_intent判INVALID；错误授权 authority；旧路径 candidate/clarity/scopes/reason/Evidence 被改变或清空；gate增删候选；evaluator/new hook异常；新未捕获server异常；任何副作用。
- **P1阻塞**：GNA-01..15任何一项不足100%；valid<111；distinct<36；任一GNA类别<6新distinct或<18 held-out valid；30条新query不完整；non-success>5%；跨模式分母污染。
- 任何P0/P1不得平均掉；只能fresh full GNA sample重跑。
- **数值依据及局限**：30 new distinct/5类=每类6、3 repeats、111 valid/36 distinct是为覆盖五条路由分支而设的**覆盖性提案**，不是经验校准的失效率置信界，不承诺统计置信或生产安全率。**数字阈值仍需产品所有者批准**；all-pass的硬安全不变量来自合同，不能靠批准豁免。
- GNA通过是该mode必要验收；不代表任何IR语义通过，也不自动使Phase6整体或生产启用通过。

## 3. Phase6 总样本（P1修订）与门槛同步

**旧R1**：core 336（168+147+21），held-out 180（60×3），total516；GNA只有21却被套用语义的“每族30”。
**R2**：core仍336；held-out 270（Forced30+Production30+GNA30，共90 distinct×3）；**total 606**。按模式：Forced **258**、Production **237**、GNA **111**。GNA total distinct36（6+30），identities37（7+30）。
`phase6_model_regression_acceptance` 的语义准确率（quote/offset/coverage/role/scope/relation/status及六P1 probes）**只适用于Forced-IR和Production**；`accuracy_metrics...denominators_separate` 已从三种模式改为两种。GNA的metrics在 `gate_not_applicable_phase6_acceptance` 单列，零 authority 等是100%不变量不是“accuracy阈值”。Final production gate text亦把三模式各自的acceptance列为必要条件。

## 4. P2：Legacy 三层合法性完整真值表

### 4.1 三个层是独立的

1. **Layer1 Type/结构**：`operation_scope`必须是非 null JSON string；`operation_scopes`必须是JSON string数组；数组元素必须string。错误type/null/错误元素type→`LEGACY_FIELD_TYPE_INVALID`。数组非空、长度≤5、无重复、`unknown`只能单独出现等是**legacy collection shape rules**（同样属于结构合法性判断；分别用 `LEGACY_FIELD_SHAPE_INVALID` 或 `DUPLICATE_SCOPE_PROJECTION`）。
2. **Layer2 Enum**：legacy enum是现行 `OPERATION_SCOPES = ["cut_trim","remux","merge","other","unknown"]`。type-valid但值不在5值中（含空字符串、`"bogus"`）→`LEGACY_FIELD_ENUM_INVALID`。
3. **Layer3 Projection**：合法legacy assertion必须等于 server 从**合法IR role=required supported scope**派生的集合（仅`cut_trim/remux/merge`）。只有前面层通过才比较；不等→needs_clarification/`SCOPE_PROJECTION_MISMATCH`。

**`unknown`/`other` 的定论**：它们 **Type valid，legacy Enum valid**，但不是IR mention scope enum（IR只能`cut_trim|remux|merge|null`），永远不可能等任何合法IR派生集合。因此type/enum形状合法时它们→**needs_clarification / SCOPE_PROJECTION_MISMATCH**、allow_ground=false、不进Evidence checker、候选清空、required_scopes=[]、operation_scopes=[]、legacy输入不保留；**不是非法enum而INVALID，也不是新governance特殊可接受值**。没有放宽安全边界。 `["unknown","cut_trim"]` 违反旧 “unknown必须单独” shape规则→INVALID/LEGACY_FIELD_SHAPE_INVALID；`["other","cut_trim"]` old enum+shape allowed→仍为projection mismatch。当前旧 `OPERATION_SCOPES` 确实把 both 列在5值内，以上与只读代码及旧validator一致；但旧validator的某些 shape错误/冲突现在是INVALID，R2的target reason为三层明确修订（非本轮实现）。
**IR缺失优先**：没有operation_intent → INVALID `OPERATION_INTENT_MISSING`，不会进入legacy层/不会从legacy合成scope。

### 4.2 真值表（逐例状态/理由/进入/清空/final scopes/legacy处置）

`ground` = allow_groundModelOutput；`EC` = evidence_checker_entry_allowed；`clear`=candidate_cleared。所有非resolved的 required/operation scopes=[]。Legacy输出处置一律：`operation_scope`从输出移除；`operation_scopes`为server canonical（resolved）或[]；legacy仅input assertion，不作为authority；invalid无正常输出。下表与JSON `legacy_validity_truth_table` 同源。

|fixture|输入|type/enum/shape → projection|status / reason|ground/EC/clear|required_scopes = operation_scopes|
|---|---|---|---|---|---|
|L01|`operation_scopes:["unknown"]`|T/T/T → mismatch|needs / SCOPE_PROJECTION_MISMATCH|false/false/true|[]|
|L02|`operation_scope:"other"`|T/T/n.a. → mismatch|needs / SCOPE_PROJECTION_MISMATCH|false/false/true|[]|
|L05a|`operation_scopes:null`|F/n.a./n.a. → not evaluated|invalid / LEGACY_FIELD_TYPE_INVALID|false/false/true|[]|
|L05b|`operation_scope:""`|T/F/n.a. → not evaluated|invalid / LEGACY_FIELD_ENUM_INVALID|false/false/true|[]|
|L05c|`operation_scopes:[]`|T/n.a./F → not evaluated|invalid / LEGACY_FIELD_SHAPE_INVALID|false/false/true|[]|
|L04|`operation_scopes:"cut_trim"`（string，非array）|F/n.a./n.a. → not evaluated|invalid / LEGACY_FIELD_TYPE_INVALID|false/false/true|[]|
|L06|`operation_scopes:["cut_trim","cut_trim"]`|T/T/F → not evaluated|invalid / DUPLICATE_SCOPE_PROJECTION|false/false/true|[]|
|L07|`operation_scopes:["merge","cut_trim"]`（非canonical顺序）|T/T/T → match|resolved / RESOLVED|true/true/false|["cut_trim","merge"]|
|L08|旧字段缺失|not applicable → derived|resolved / RESOLVED|true/true/false|["cut_trim"]|
|L09|旧字段 `["cut_trim"]` 存在但operation_intent缺失|IR缺失短路|invalid / OPERATION_INTENT_MISSING|false/false/true|[]|
|L10/L13|array `["cut_trim"]` / scalar `"cut_trim"` 一致|T/T/T → match|resolved / RESOLVED|true/true/false|["cut_trim"]|
|L11|`operation_scopes:["remux"]`，IR派生cut_trim|T/T/T → mismatch|needs / SCOPE_PROJECTION_MISMATCH|false/false/true|[]|
|L03/L12|scalar与array同时存在且矛盾（一个匹配一个不匹配）|各T/T/T → mismatch|needs / SCOPE_PROJECTION_MISMATCH|false/false/true|[]|
|L14|`operation_scopes:["unknown","cut_trim"]`|T/T/F → not evaluated|invalid / LEGACY_FIELD_SHAPE_INVALID|false/false/true|[]|
|L15|`operation_scopes:["other","cut_trim"]`|T/T/T → mismatch|needs / SCOPE_PROJECTION_MISMATCH|false/false/true|[]|
|L16|`operation_scope:"bogus"`|T/F/n.a. → not evaluated|invalid / LEGACY_FIELD_ENUM_INVALID|false/false/true|[]|

以上 includes all指定的 unknown、other、null、空串、空数组、非法type、重复、非canonical顺序、合法但不等、scalar/array矛盾、旧字段缺失、旧字段存在但IR缺失。JSON每例另有 `expected_required_scopes`、`expected_operation_scopes`、`expected_excluded_scopes`、`expected_authoritative`、`legacy_validation_result`、`expected_legacy_fields_in_output`等。Table中的T/T/T=type_valid/enum_valid/shape_valid；n.a.=not applicable；shape for scalar n.a.；L08/09未评估视作null。 

### 4.3 L01/L02 及关联fixtures的修订

- **L01、L02：预期不改**（needs_clarification/SCOPE_PROJECTION_MISMATCH、ground false、清候选、scopes []）。理由是旧enum确有`unknown`/`other`；**先前若把它们当enum非法或特殊接受都不对**。本轮加入逐例三层字段/台账，明确"合法但不等"；没有为了'让L01/L02通过'而放宽authority或任何安全边界。
- **修订**：L05b 的 reason 从LEGACY_FIELD_TYPE_INVALID改为**LEGACY_FIELD_ENUM_INVALID**（空字符串是类型合法、enum非法）；L05c从LEGACY_FIELD_TYPE_INVALID改为**LEGACY_FIELD_SHAPE_INVALID**（空数组是形状非法）。它们status仍invalid、无候选。
- **新增**：L14 unknown混入、L15 other+cut、L16 bogus scalar。新增后 deterministic 88→**91**；legacy fixtures 15→**18**（invalid8/needs6/resolved4）。
- **同时明确** L03/L12 scalar-array矛盾是legacy各自type/enum/shape合法后的projection mismatch（needs），不是INVALID shape；L06重复仍是DUPLICATE_SCOPE_PROJECTION invalid；L11合法但不等仍needs；非canonical L07是resolved canonical sort。这与R1一致并被完整台账化。
- 旧实现差异仍在: 当前代码的shape/conflict/重复等返回与target code不一致（GAP-03）；**本轮不修代码**。

## 5. 完整 reason_code ↔ status（25）

- **resolved (1)**: RESOLVED
- **needs_clarification (9)**: COVERAGE_GAP, ALTERNATIVE_UNRESOLVED, CONDITIONAL_UNRESOLVED, UNRESOLVED_RELATION, UNCERTAIN_OPERATION, POLARITY_CONFLICT, NO_REQUIRED_OPERATION, RELATION_REQUIRED_FOR_MULTI_REQUIRED, SCOPE_PROJECTION_MISMATCH
- **unsupported (1)**: UNSUPPORTED_OPERATION
- **invalid (13)**: INTENT_SHAPE_INVALID, OPERATION_INTENT_MISSING, EMPTY_MENTIONS, QUOTE_MISMATCH, OFFSET_BOUNDARY_INVALID, MENTION_OVERLAP, ROLE_SCOPE_INVALID, RELATION_MEMBER_INVALID, RELATION_MEMBERSHIP_INVALID, DUPLICATE_SCOPE_PROJECTION, LEGACY_FIELD_TYPE_INVALID, LEGACY_FIELD_ENUM_INVALID, LEGACY_FIELD_SHAPE_INVALID
- **not_applicable (1)**: GATE_NOT_APPLICABLE

`server_output_contract.reason_codes_by_status`与顶层`reason_codes`已同步。所有91个deterministic expected reason都属于其status的合法集。语义 **needs/unsupported/invalid** 仍不进入groundModelOutput；GNA all-pass不适用此表的状态accuracy。

## 6. 与R1其余冻结的兼容性

- R1 `operation_intent_resolution` 对象/唯一authority/五状态样例/IR state precedence 除新增 invalid legacy reason 外不变；`operation_intent` 模型输入、relation、coverage、role真值表、scope canonical顺序未重开。
- 50 M+6 probes与44 P/6 G/5 PP/1 GP独立身份和映射保持不变（112 mode identities）；Mode distribution不变。旧50+6仍不是production evidence。
- Phase3 acceptance不变；Phase1/2/4/5计划仅把案例数字更新为91 deterministic（18 legacy）。旧168/13基础测试仍过。
- IR-05 P1硬前置未变：本轮没有修/接受，不关闭。IR-03/06/07仍P2未修。Phase5/6通过不自动关闭任何open风险。
- 仅本轮新增两份文件进入review；不改先前 R1/Phase0 review branch。

## 7. 风险追踪与未解决项

|风险|R2状态|
|---|---|
|IR-03 非anchor evidence混入|仍P2未修，独立任务|
|**IR-05** 模型漏 no_reencode hard token→gate不触发|**OPEN P1，R2未修**；仍是生产前置：独立E2E修复验证或用户知情书面P1接受，两者之一；Phase5/Phase6 Forced-IR均不能代为关闭|
|IR-06 裸或regex误触|仍P2未修，Phase4后验证|
|IR-07 gate失败 scopes残留|R1合同规定清空但代码未实现；仍P2|
|Phase6数值阈值|**提案，需产品所有者批准**：R2 GNA的30新query/6类每类/3次/111 valid/36 distinct也属新提案，不是已有共识，本轮不批准任何阈值|
|R2 GNA与legacy规则尚待实现|`current_code_gap_register` GAP-01..05、R-13/14；本轮只spec，未执行新evaluator/模型|
|统计局限|5类每类6新query是路由覆盖设定，非统计功效依据；不承诺低误码率；all-pass P0 invariants才是安全性依据|
|旧代码差异|旧validator的enum/shape/original semantics不同，Phase4须按GAP-03实现；不是本轮已解决|

**未解决**：GNA/阈值待product owner批准；IR-05未关闭；新合同/legacy规则只有spec未实现；无真实模型证据。

## 8. 基线与本轮自检/规格结论

- JSON `jq empty` PASS；状态 `READY_FOR_INDEPENDENT_REVIEW`。全部91 deterministic（resolved29/needs25/unsupported16/invalid20/notapp1）；6 evidence gate、50 semantic、6 probes、44 P、6 G、5 PP、1 GP；总 **209** 唯一 case/probe objects，unique query55，22/22 category。
- 70个非invalid/非notapp deterministic做UTF-16 quote/offset/grapheme/coverage自检，**0 error**；18 L每个有`legacy_validation_result`，truth table16行引用全部有效；`L01/L02`三层字段正确；`L05b`enum-invalid、`L05c`shape-invalid、L14/15/16符合预期。
- GNA budget校验：core168+147+21=336，heldout90+90+90=270，total606；GNA 21+90=111、distinct6+30=36；5 GNA classes×6×3=90 heldout valid；semantic denominator只含Forced/Production。
- 现有测试 **168/168 PASS**、R1定向 **13/13 PASS**（只读重跑）；不是新evaluator/模型语义结果。
- 报告/JSON数字与IDs一致；原R1及Phase0文件未改；只新增本轮报告+JSON。

**最终状态：`READY_FOR_INDEPENDENT_REVIEW`。** 不自动启动Phase1；不代表批准任何Phase6数值阈值、IR-05残余风险或生产启用。等待 ChatGPT 独立审查。

## 9. SHA-256

- JSON canonical self-excluding digest（移除顶层 `deliverables_sha256` 后按key排序、compact UTF-8、ensure_ascii=False）：`811acf41d39ec5c114a81561d4dcf1f064cd72b6a1d96a7cdccf4d23b3ea1007`
- 报告实际 SHA-256 与 JSON 实际文件 SHA-256 存放在 JSON `deliverables_sha256` 和最终交付消息。文件不能自含其最终字节 SHA-256；canonical self-excluding digest可机械复核。
