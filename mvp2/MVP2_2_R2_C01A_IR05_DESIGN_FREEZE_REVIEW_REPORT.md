# MAIsland Studio — R2-C-01A IR-05 Design Freeze Review Report

日期：2026-12-16（Asia/Shanghai）  
阶段：**IR-05 Design Freeze（仅设计）**  
**本报告状态：`READY_FOR_INDEPENDENT_REVIEW`**  
**IR-05：仍 OPEN P1，未修复、未关闭；本阶段未授权生产实施。**

本报告是设计候选的自检说明，不是独立审查通过，不是产品所有者批准，不是生产授权。

## 1. 本阶段交付与状态

本阶段三份设计交付文件：

| 文件 | 行数 | SHA-256 |
|---|---:|---|
| `mvp2/MVP2_2_R2_C01A_IR05_DESIGN_FREEZE_CANDIDATE.md` | 528 | `ed9c8cbb4c688d9914a91732cf1b9c2f8896d1c94fefa97c02166261e84e18fb` |
| `mvp2/acceptance/mvp2_2-r2-c01a-ir05-design-freeze-matrix.json` | 1,502 | `cfb44e4f96f1aff055a5647e230bd21b43b83ac36d4effbcc3bc7e03591ddc9e` |
| `mvp2/MVP2_2_R2_C01A_IR05_DESIGN_FREEZE_REVIEW_REPORT.md`（本文件） | 本文件自身暂不列 hash | 发布交付消息给出 |

本报告没有修改上表的候选与矩阵。三个文件将作为独立 branch 的唯一新增文件。branch、commit SHA、parent SHA、远端 changed-files 和 main 前后核对见本轮最终交付消息。

**完成状态只能使用：`READY_FOR_INDEPENDENT_REVIEW`。**

## 2. 自检范围与结论

检查对象：

- 上游已接受的 R3 / Phase 1 / Phase 2 / Phase 2-R1；
- 已发布的 IR-05 只读调查报告与 30-case investigation matrix（commit 1bff90e）；
- 本阶段 candidate、decision matrix 与当前本地生产源码（只读，用于确认现状态）；
- 当前本地 git 状态。

结论：**设计候选覆盖 D1–D8；未发现需要判为 `NEEDS_REVISION` 或 `BLOCKED` 的自检缺口；但阈值/样本规模、raw detector 实现路线和本文列出的产品决策尚未批准。** 因而状态是等待独立审查，而不是已冻结/已修复。

## 3. D1–D8 覆盖核对

| 要求 | 已交付位置 | 自检结果 |
|---|---|---|
| D1 Raw Query Signal 契约 | candidate §4；matrix `raw_signal_contract` | 三态 strict semantics、reason codes、fields、span invariants、10类语义处理、非法 span → undetermined；明确 unknown/uncovered/无法判断 ≠ negative；明确不得直接 `specsForConstraint(q)` 当 detector |
| D2 Hybrid Gate 决策表 | candidate §5；matrix `hybrid_gate_decision_table`（9 rows）、`gate_required_operation_intent_matrix`（9 rows） | 3×3 raw×model hard 组合完整且不重复；只有 HG-05（raw negative + model hard missing）允许 ordinary；HG-02 raw positive/model missing 强制保护；IR missing/invalid/needs/unsupported/resolved/conflict 均定义 |
| D3 OperationIntent IR 语义契约 | candidate §6；matrix 的 IR matrix | 未改 IR v1 基础结构；roles/relations/嵌套/否定/unsupported/冲突/优先级；quote、结构、evaluator semantic、Evidence 与自然语言正确性分层 |
| D4 Scope 与 Evidence 安全边界 | candidate §7；matrix `scope_evidence_policy` | 逐 required scope verified same-tool anchor；excluded/unsupported/alternative/conditional；effective hard constraints；最终 evidence/reason 过滤位置；sample4 D17/D27 与 old parser gap |
| D5 现有架构兼容 | candidate §8 | 当前 matcher / output-validator / operation-intent-contract / operation-intent / constraint-check / prompt / groundModelOutput 的现状与拟议接口；明确 evaluator 未接入；server/model 信任边界 |
| D6 失败处理与状态机 | candidate §9；matrix `failure_state_table`（13 rows） | normal/明确 no_re/undetermined/model omission/IR missing/invalid/conflict/scope incomplete/no evidence/evidence mismatch/partial unsupported/model-server disagreement；所有失败 candidate NONE |
| D7 Golden Matrix 与验收标准 | candidate §10；matrix `sample_mappings`、`acceptance_criteria` | R3 8 条原句精确映射；16 新 holdout、30 ordinary controls；forced omission、soft downgrade、IR 状态、double negation、复合、per-scope evidence、HTTP E2E、false trigger、fail-closed coverage；测试层级分开；thresholds 标明继承/建议 |
| D8 迁移回滚残余风险 | candidate §11；matrix `residual_risks`、`product_owner_decisions` | 旧模型兼容、旧 gate 子集、无 DB/Evidence/Schema 迁移、历史请求不重写、禁止部分启用、rollback 不回 fail-open、残余风险、A/B 关闭证据 |

## 4. 结构与一致性自检（只读、可复算）

已完成且结果为通过：

- `jq empty` 对 design matrix → exit 0；JSON 合法。
- `hybrid_gate_decision_table` = **9** rows；`(raw_signal, model_hard_state)` 覆盖
  `positive|negative|undetermined` × `positive|missing|negative_or_conflicting` 的完整 3×3，无重复。
- 只有 **HG-05** 的 `ordinary_recommendation_allowed=true`；其他 8 row 的 ordinary 均为 false。
  HG-02 的 `gate_invoked=true`、ordinary=false、candidate 权限仅为下游条件。
- `gate_required_operation_intent_matrix` = 9 states；含 missing、shape invalid、needs、unsupported、
  resolved、raw-span-not-covered semantic conflict、uncovered action residual、evaluator unavailable、
  natural-language semantic misclassification。
- `sample_mappings.r3_ir05_closure_samples` = **8**；8 个 query 与 R3
  `ir05_production_gate.closure_conditions[A].test_samples` **逐字、顺序一致**。
- `sample_mappings.holdout_16` = **16**，均为 proposed、未执行；与 investigation matrix 的 query
  **无重复**；旧 `specsForConstraint` 仅命中 11/16 的 no_reencode，**5 条（H04/H05/H06/H12/H13）**依赖
  “再次编码/第二次编码/请勿重新编码/never encode”等新表达 → 这正是需要新 raw detector 的覆盖，
  也提醒不能把旧 keyword matcher 当 detector。
- `sample_mappings.ordinary_controls_30` = **30**，均为 proposed、未执行；无一条命中旧 spec 的
  `no_reencode`（8 条命中 free/open_source 等其他 canonical 词，属普通模型硬约束，与 no_re gate 无关）。
- `failure_state_table` = 13 rows；无 “non-resolved 却 candidate allowed” 的行。
- `acceptance_criteria` = 14 条；每条有 `provenance` / `status` / `threshold`；`PROPOSED` 条目
  均标 `PROPOSED_REQUIRES_PRODUCT_OWNER_APPROVAL`（或 Phase6 not authorized），没有被写成已批准数值。
- `product_owner_decisions` = 7 条（PD-01..07）；`residual_risks` 已列。
- design decision matrix 的成功路径没有声称 `valid IR` 或 `resolved` 等于 candidate permission；
  gate → evaluator → evidence 顺序在 candidate §3/§5.3/§7 多处一致。
- 没把 evaluation status `resolved` 写成 gate applicability；没把 Phase1 evaluator 写成已接入 production；
  没把 `specsForConstraint(q)` 写成可用 detector。
- 没新增 `operation_intent` 基础字段、role、relation；没改 `authoritative` 的定义。
- 没把未批准的数字写为正式冻结要求：`8` 来自 R3 原合同；
  `16/30/24/100%/0` 等扩展数字位于 `PROPOSED` 且需 owner 批准。
- 决策表中 HG-05 是唯一 ordinary path，满足“未识别不等于 negative”与“模型漏报后不得静默回落”的组合要求。

### 4.1 自检中特别确认的几个语义点

1. `undetermined + model hard missing` → `CLARIFY_UNDETERMINED`、gate_invoked=false、
   ordinary=false、hard_block=true、candidate NONE。未将未识别当 negative。
2. `raw positive + model hard missing` → `GATE_REQUIRED_MODEL_OMISSION`、gate_invoked=true、
   ordinary=false，进入 IR/evidence；无普通 fallback。
3. `raw negative + model hard positive` → gate_invoked=true，但 `CLARIFY_CONFLICT`，candidate NONE；
   既不是“模型一票通过”，也不是“服务器 raw 一票否决”。
4. `raw positive + model hard conflict` → gate_invoked=true 但 immediate clarify，candidate NONE；
   conflict 不能静默用 raw positive 直接出候选。
5. `negative/conflicting` model hard 在任何 raw 下都不会成为 ordinary path 的放行理由
   （HG-06/HG-09 block/clarify；HG-03 conflict）。
6. sample4 在 candidate 与 matrix 多处独立列出：
   - `uncovered_action_spans` 非空 → `SCOPE_CONFLICT_CLARIFY`，candidate NONE；
   - D17 → `unsupported/UNSUPPORTED_OPERATION`；D27 → `needs_clarification/COVERAGE_GAP`；
   - 明确“一 evidence anchor 不能 substitute 另一个 scope”及“不能只验 cut_trim”。
7. `excluded_scopes` 不进入 required_scopes；与 required 相交时 evaluator 的 `POLARITY_CONFLICT`/needs，
   不进入 Evidence。
8. `gate not required` 时 IR 忽略、evaluator 不调用，保持 Phase2-R1 已接受行为；
   与 gate required 时的 IR missing/invalid fail-closed 明确不同。

## 5. 与 R3 / Phase 1 / Phase 2-R1 的兼容性

### 5.1 R3 OperationIntent v1

- 本设计不改变 R3 的 `operation_intent` v1 对象结构、mentions/relations 字段、角色枚举、
  relation kind、`status`/`reason_code`/`authoritative`/required_scopes/excluded_scopes 输出契约或
  structural priority 的顺序。
- R3 的 8 条 `ir05_production_gate` closure samples 保持原 query 原样，未修改 R3 Golden Matrix 文件。
- 设计把 Hybrid Gate applicability 作为 **IR-05 独立 P1 的新安全边界**，不声称 R3 现有适用性
  predicate 本来这么规定。R3 `ir05_production_gate` 明确 IR-05 与 evaluator/Golden 独立；
  本设计符合该方向，但不修改 R3 数据。
- `status==='resolved'` 仍是唯一 `authoritative=true` 的来源；gate decision 不是新的 authoritative 字段。

### 5.2 Phase 1 Evaluator

- 设计保留 Phase1 的 evaluator 输入/输出与状态优先级（invalid → coverage gap → unsupported →
  alternative → conditional → unresolved → uncertain → polarity → no required → relation required →
  scope projection mismatch → resolved）。
- 明确 Phase1 **当前没有 production caller**；本设计只说明未来接入位置，未改其代码、未声称已接入。
- 未来 evaluator 只在 gate required 且 IR shape valid 后调用；gate false 不调用，不把可选 IR 变成权威。
- evaluator 的 `resolved` 只允许进入 evidence 层；evidence 未过仍无候选。

### 5.3 Phase 2 / Phase 2-R1 contract

- `operation-intent-contract`（shapes、quote/offset、ownership、legacy projections）保持原约定；
  gate flag 仍是 caller-supplied，但其来源由 server hybrid decision 决定，不再来自模型
  `requirement` 自身。
- `validateModelShape` 的 gate=false 可选 IR 忽略行为保留（Phase2-R1 已接受）；从 gate required
  进入的 missing/invalid IR 仍 fail-closed。
- `isOperationIntentGateApplicable(requirement)` 仅作为旧函数被标注为 superseded for gate，
  不作为新 gate 唯一来源。没有在本阶段删除/改动它。
- Phase2-R1 的普通 gate=false 测试 query（如 `我想整理个人笔记`）应归为 raw negative、model
  missing 的 ordinary 路径；本设计保持这一行为，但未改任何测试文件。
- 旧 gate 的触发集合必须被新 gate 的 gate-invoked 集合覆盖；旧 gate 未触发不能撤销新 gate 的
  protected 状态。旧 gate 与新 gate 的整合及生产切换需单独 Phase4 授权。

### 5.4 Prompt 兼容（明确开放项）

当前 Prompt 的 `operation_intent` 条件依赖模型自己输出的 hard no_reencode；在 `raw positive +
model hard missing` 时，模型可能没有输出 IR。设计对此选择是 **fail-closed**（`OPERATION_INTENT_MISSING`
→ no candidate），而不是普通推荐。若 Phase4 想在这类请求上取得 resolved 候选，需要单独授权修改
Prompt 合同（例如 clarity=clear 全量提供 operation_intent，或 server 提供另行要求），不能假设它
已经存在。此开放项已记入 candidate §11、PD-05。

## 6. 设计取舍

1. **安全并集 vs 信任模型投票。** 采用 raw positive 或 model hard positive 都触发；
   raw negative 与 model positive 冲突时澄清而非信任任一方。代价是部分可能实际不需要 no_re 的
   请求会被澄清；这是为拒绝模型漏报的 fail-open 所取的安全方向。不得以“模型多半是对的”放松。
2. **undetermined 严格 fail-closed。** 未识别/未覆盖/无法判断/无损歧义 → 澄清，而不是普通推荐。
   代价是 detector coverage 不足会造成可用性损失；因此 detector recall 必须经验证，且 false
   trigger rate 需量测。不要把该代价伪装成“negative”。
3. **negative 不是缺省值。** 只有完整覆盖下能肯定无 no_re 的请求才 ordinary；
   普通无 no_re 的 30 个控制样本是 proposed 验证，不得作为 unknown 的默认放行。
4. **quote/coverage/结构合格不等于语义正确。** 本设计不声称已解；引入 raw span 覆盖、uncovered
   action residual、per-scope evidence 与真实模型样本，但仍保留 Residual P1 risk。
5. **生成 candidate 只在一个终点：** gate required → evaluator resolved → per-scope evidence；
   或唯一 ordinary 组合 HG-05 + 正常 shape/evidence。任何 invalid/needs/unsupported/conflict/
   missing 都不产生候选。拒绝“部分候选 + 弱证据”的不安全折中。
6. **回滚是安全降级，不是恢复旧行为。** 把 OFF/旧逻辑当 fallback 会重开已证 IR-05；不采用。
   采用 SAFE_BLOCK 或停止受访请求，仍不允许普通候选。
7. **数值克制。** 只把 R3 的 8 条 closure samples 与继承回归当成 hard requirement；其余 16/30/24、
   0/100% 等都是 proposed。没有把它们假写成已审批的冻结标准。

## 7. 尚未解决 / 需要产品所有者决策

与 matrix `product_owner_decisions` 对应：

- **PD-01** raw detector 实现路线（确定性 grammar/lexicon vs 单独验证的语义分类器）、覆盖词表、
  性能预算、false positive 处理与可审计规则。design default：先 deterministic high-precision lead。
- **PD-02** 是否批准 proposed 的 16 条 holdout、30 条普通控制、24/24 forced omission/soft 强制测试、
  HTTP E2E/fail-closed coverage 等数量/阈值；未批准前这些不是正式冻结数字。
- **PD-03** 是否接受 `undetermined + model hard missing → clarification` 的可用性成本。
- **PD-04** `negative` 的正面建立条件与 quality-only/lossless 的产品解释。
- **PD-05** 是否在独立 Phase4 授权中调整 Prompt，使 IR obligation 与模型 hard 解耦；
  不调整则 raw-positive/hard-missing 只能 fail-closed block/澄清，不能自动恢复推荐。
- **PD-06** 选择 closure A（修复+独立端到端证据）或 B（具名书面残余接受）；
  本设计只为 A 提供候选，不代替 B。
- **PD-07** 是否/何时/怎样授权 Phase4 实施与 SAFE_BLOCK/ENFORCE 回滚模式。
- 其他技术未决：sample4 最终由 raw `uncovered_action_spans` 还是 future evaluator 的
  unsupported/coverage-gap 负第一责任；raw detector 的 closure 归纳与真实模型样本预算；
  exact S8 golden fixture（当前没有 deterministic ID 精确对应）需在 Phase4 验收前声明。
- **没有真实模型调用、没有实际 HTTP server 执行**；这两类证据尚未存在，不能由本设计/未来
  fixture 假称验证。
- 没有独立 reviewer 签署，没有产品 owner 批准记录，也没有 R3 closure_conditions 的 formal release。

## 8. 明确声明：本阶段没有实施生产代码

- 本阶段只新增三份设计文件；没有修改任何 production source、Prompt、Schema、Validator、Matcher、
  Phase1 evaluator、R3 Golden Matrix、Evidence、DB、`.env.local`，没有读取/输出密钥。
- 没有调用真实模型 API；没有启动 Shadow；没有启动 Phase 3/4/5/6；没有部署或启用生产逻辑；
  没有 commit/push main；没有 reset/clean/checkout/restore/stash；没有 PR/merge/tag；
  没有修改历史 review branches。
- 当前 local main HEAD 仍是 `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`；原工作区 187 → 本阶段
  3 个 untracked 新文件后 **190 entries**（已核对），staged 0。报告/矩阵/本文件外无新增。
- 本轮只读重跑现有完整测试：**202/202 PASS**（0 fail）；DB digest/file hash、integrity ok、FK 0
  与调查开始一致。测试 PASS 不关闭 IR-05；本阶段仍未运行真实模型/实际 HTTP server。
- 已接受历史基线：R3 `7f6fdc25...`、Phase1 `b46d80a4...`、Phase2 `7d80074b...`、
  Phase2-R1 `80a2a90e...`；remote main `4408f53e...` 为 design branch 唯一 parent。
- 最终发布验证（branch、commit、parent、changed files、main 前后）见最终交付消息。
  本 report 文件在 commit 内不能自引用自身 SHA；候选和矩阵 SHA-256 已列在 §1。
- 本设计、自检和未来独立审查通过都不等于 IR-05 closed；需要单独验证和 release record。
